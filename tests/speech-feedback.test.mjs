import test from 'node:test';
import assert from 'node:assert/strict';
import { renderChain } from '../docs/silbengenerator/presentation.js';
import { markSyllableRetry } from '../docs/silbengenerator/speech-feedback.js';

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

// Small DOM double with real parent/move semantics, so SVG ordering and cleanup are observable.
class TestElement {
  constructor(document, localName, namespaceURI = HTML_NAMESPACE) {
    Object.assign(this, { ownerDocument: document, localName, namespaceURI, attributes: {},
      style: {}, children: [], parentNode: null, value: '' });
    const classes = () => new Set(this.className.split(/\s+/).filter(Boolean));
    const update = (operation) => {
      const current = classes();
      operation(current);
      this.className = [...current].join(' ');
    };
    this.classList = {
      contains: (name) => classes().has(name),
      add: (name) => update((current) => current.add(name)),
      remove: (name) => update((current) => current.delete(name)),
      toggle: (name, on) => update((current) => on ? current.add(name) : current.delete(name)),
    };
  }
  get className() { return this.attributes.class || ''; }
  set className(value) { this.attributes.class = value; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...children) {
    for (const child of children) {
      child.remove();
      child.parentNode = this;
      this.children.push(child);
    }
  }
  insertBefore(child, reference) {
    if (reference === null) return this.append(child);
    assert.equal(reference.parentNode, this, 'insertBefore reference must belong to its parent');
    child.remove();
    child.parentNode = this;
    this.children.splice(this.children.indexOf(reference), 0, child);
  }
  remove() {
    if (!this.parentNode) return;
    const siblings = this.parentNode.children;
    siblings.splice(siblings.indexOf(this), 1);
    this.parentNode = null;
  }
  replaceChildren(...children) {
    for (const child of [...this.children]) child.remove();
    this.value = '';
    this.append(...children);
  }
  set textContent(value) { this.replaceChildren(); this.value = value; }
  get textContent() { return this.children.length ? this.children.map((node) => node.textContent).join('') : this.value; }
  querySelectorAll(selector) {
    const match = /^\[data-syllable="(\d+)"\]$/.exec(selector);
    assert.ok(match, `Unsupported test selector: ${selector}`);
    return descendants(this).filter((node) => node.getAttribute('data-syllable') === match[1]);
  }
}

function textElement() {
  const document = {
    createElement: (name) => new TestElement(document, name),
    createElementNS: (namespace, name) => new TestElement(document, name, namespace),
  };
  return document.createElement('div');
}
function descendants(element) {
  return element.children.flatMap((child) => [child, ...descendants(child)]);
}
function drawingPaths(element) {
  return descendants(element).filter((node) => node.localName === 'path' && node.getAttribute('data-syllable') !== null);
}
function wrappers(element) {
  return descendants(element).filter((node) => node.classList.contains('speech-retry-svg'));
}
function snapshot(element, omitWrappers = false) {
  const children = element.children.flatMap((child) => omitWrappers && child.classList.contains('speech-retry-svg')
    ? child.children : [child]);
  return { tag: element.localName, namespace: element.namespaceURI, attributes: { ...element.attributes },
    style: { ...element.style }, value: element.value, children: children.map((child) => snapshot(child, omitWrappers)) };
}

const chain = { text: 'Momimuio', syllables: ['mo', 'mi', 'mu', 'i', 'o'] };

for (const colored of [false, true]) {
  test(`Druckschrift: Rückmeldung betrifft nur die ausgewählte Silbe, Farben ${colored ? 'an' : 'aus'}`, () => {
    const element = textElement();
    renderChain(element, chain, colored, 'print', true);
    assert.equal(element.textContent, chain.text);
    assert.deepEqual(element.children.map((span) => span.textContent), ['Mo', 'mi', 'mu', 'i', 'o']);
    assert.deepEqual(element.children.map((span) => span.getAttribute('data-syllable')), ['0', '1', '2', '3', '4']);
    assert.equal(element.classList.contains('alternating-syllables'), colored);
    assert.ok(element.children.every((span) => span.style.color === undefined && span.getAttribute('fill') === null));
    const before = snapshot(element);
    const clean = markSyllableRetry(element, 1);
    assert.deepEqual(element.children.map((span) => span.classList.contains('speech-retry')), [false, true, false, false, false]);
    assert.equal(element.classList.contains('speech-retry'), false);
    assert.equal(element.textContent, chain.text);
    clean();
    clean();
    assert.deepEqual(snapshot(element), before);
  });
}

test('Druckschrift ohne Rückmeldungsoption bleibt bei ausgeschalteten Farben unverzierter Text', () => {
  const element = textElement();
  renderChain(element, chain, false, 'print');
  assert.equal(element.textContent, chain.text);
  assert.equal(element.children.length, 0);
  const before = snapshot(element);
  markSyllableRetry(element, 1)();
  assert.deepEqual(snapshot(element), before);
});

for (const font of ['la', 'va']) {
  for (const colored of [false, true]) {
    for (const sample of [
      { text: 'uio', syllables: ['u', 'i', 'o'] },
      { text: 'Schüle', syllables: ['schü', 'le'] },
    ]) {
      test(`${font}, ${sample.text}, Farben ${colored ? 'an' : 'aus'}: nur zugehörige Buchstaben und Verbindungsstücke bewegen sich`, () => {
        const element = textElement();
        renderChain(element, sample, colored, font, true);
        const paths = drawingPaths(element);
        const attributes = paths.map((path) => ({ ...path.attributes }));
        const selected = paths.filter((path) => path.getAttribute('data-syllable') === '1');
        assert.ok(selected.some((path) => path.getAttribute('data-part') === 'letter'));
        assert.ok(selected.some((path) => path.getAttribute('data-part') === 'connection-end'));
        if (sample.text === 'Schüle') assert.ok(selected.some((path) => path.getAttribute('clip-path')));
        const parent = paths[0].parentNode;
        const originalChildren = [...parent.children];
        const before = snapshot(element);
        const clean = markSyllableRetry(element, 1);
        assert.equal(wrappers(element).length, selected.length);
        assert.deepEqual(drawingPaths(element), paths, 'Zeichenreihenfolge bleibt auch während der Rückmeldung gleich');
        assert.deepEqual(paths.map((path) => ({ ...path.attributes })), attributes, 'Konturen, Positionen, Farben und Clipping bleiben unverändert');
        assert.deepEqual(snapshot(element, true), before, 'nur zusätzliche Gruppen ändern die Baumstruktur');
        for (const path of paths) {
          if (selected.includes(path)) {
            assert.equal(path.parentNode.namespaceURI, SVG_NAMESPACE);
            assert.equal(path.parentNode.localName, 'g');
            assert.equal(path.parentNode.className, 'speech-retry-svg');
            assert.deepEqual(path.parentNode.children, [path]);
            assert.equal(path.parentNode.parentNode, parent);
          } else {
            assert.equal(path.parentNode, parent);
          }
          assert.equal(path.classList.contains('speech-retry'), false);
        }
        assert.equal(parent.getAttribute('transform'), 'scale(1 -1)');
        clean();
        clean();
        assert.deepEqual(parent.children, originalChildren);
        assert.deepEqual(snapshot(element), before);
      });
    }
  }
}

for (const font of ['print', 'la', 'va']) {
  test(`${font}: ungültige oder fehlende Silben lösen keine Wortbewegung aus`, () => {
    const element = textElement();
    renderChain(element, chain, true, font, true);
    const before = snapshot(element);
    for (const index of [-1, 0.5, NaN, Infinity, '1', null, undefined, 999]) {
      const clean = markSyllableRetry(element, index);
      assert.equal(typeof clean, 'function');
      clean();
      clean();
      assert.deepEqual(snapshot(element), before);
    }
    assert.doesNotThrow(() => markSyllableRetry(null, 0)());
    assert.doesNotThrow(() => markSyllableRetry(textElement(), 0)());
  });

  test(`${font}: überlappende Aufrufe teilen die Markierung bis zum letzten Aufräumen`, () => {
    const element = textElement();
    renderChain(element, chain, true, font, true);
    const before = snapshot(element);
    const first = markSyllableRetry(element, 1);
    const marked = snapshot(element);
    const second = markSyllableRetry(element, 1);
    assert.deepEqual(snapshot(element), marked);
    first();
    first();
    assert.deepEqual(snapshot(element), marked);
    second();
    assert.deepEqual(snapshot(element), before);
  });

  test(`${font}: spätes Aufräumen eines ersetzten Worts berührt die neue Rückmeldung nicht`, () => {
    const element = textElement();
    renderChain(element, chain, true, font, true);
    const staleCleanup = markSyllableRetry(element, 1);
    renderChain(element, { text: 'Mimu', syllables: ['mi', 'mu'] }, false, font, true);
    const before = snapshot(element);
    const newCleanup = markSyllableRetry(element, 0);
    const marked = snapshot(element);
    staleCleanup();
    staleCleanup();
    assert.deepEqual(snapshot(element), marked);
    newCleanup();
    assert.deepEqual(snapshot(element), before);
  });
}

test('eine bereits vorhandene Druckschrift-Markierung gehört nicht der Aufräumfunktion', () => {
  const element = textElement();
  renderChain(element, chain, false, 'print', true);
  element.children[1].classList.add('speech-retry');
  const before = snapshot(element);
  markSyllableRetry(element, 1)();
  assert.deepEqual(snapshot(element), before);
});
