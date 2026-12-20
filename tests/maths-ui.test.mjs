import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { MathsSession, TOPICS, MATH_ROUND_LENGTH } from '../docs/blitzblickzahlen/maths.js';

function fixture(saved = null) {
  let now = 0, nextId = 1;
  const scheduled = new Map(), nodes = new Map(), sounds = [], screens = [];
  class Node {
    constructor() {
      this.children = []; this.handlers = new Map(); this.hidden = false; this.disabled = false;
      this.textContent = ''; this.dataset = {}; this.attributes = new Map();
      this.style = { setProperty(name, value) { this[name] = value; } };
      const classes = new Set();
      this.classList = { add: value => classes.add(value), remove: value => classes.delete(value), contains: value => classes.has(value) };
    }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = [...children]; }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    focus() { document.activeElement = this; }
    addEventListener(name, callback) {
      if (!this.handlers.has(name)) this.handlers.set(name, []);
      this.handlers.get(name).push(callback);
    }
    dispatch(name, extra = {}) { for (const callback of this.handlers.get(name) || []) callback({ target: this, preventDefault() {}, ...extra }); }
    click() { if (!this.disabled) this.dispatch('click'); }
    showModal() { this.open = true; }
    close() { this.open = false; }
  }
  const html = readFileSync(new URL('../docs/blitzblickzahlen/index.html', import.meta.url), 'utf8');
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) nodes.set(id, new Node());
  const get = id => { assert.ok(nodes.has(id), `Actual app HTML must contain #${id}`); return nodes.get(id); };
  const document = new Node(); document.getElementById = get; document.createElement = () => new Node(); document.hidden = false;
  const window = new Node();
  class ObservedSession extends MathsSession { next(random = () => 0) { return super.next(random); } }
  const schedule = (callback, delay) => { const id = nextId++; scheduled.set(id, { at: now + delay, callback }); return id; };
  const context = vm.createContext({ document, window, localStorage: { getItem: () => saved === null ? null : JSON.stringify(saved), setItem() {} },
    performance: { now: () => now }, setTimeout: schedule, clearTimeout: id => scheduled.delete(id),
    requestAnimationFrame: callback => schedule(callback, 16), cancelAnimationFrame: id => scheduled.delete(id),
    TOPICS, MathsSession: ObservedSession, MATH_ROUND_LENGTH,
  });
  const source = readFileSync(new URL('../docs/blitzblickzahlen/maths-ui.js', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replace('export function ', 'function ');
  vm.runInContext(source, context);
  const audio = { enabled: true, unlock() {}, stop() {}, play(kind) { sounds.push(kind); } };
  const controller = vm.runInContext('createMathsController', context)({ audio, onScreen: screen => screens.push(screen), onHome: () => controller.hide(), onToggleSound: () => { audio.enabled = !audio.enabled; } });
  const advance = duration => {
    const end = now + duration;
    let loops = 0;
    while (true) {
      const entry = [...scheduled].filter(([, task]) => task.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!entry) break;
      assert.ok(++loops < 1000); scheduled.delete(entry[0]); now = entry[1].at; entry[1].callback();
    }
    now = end;
  };
  const key = value => get('math-keypad').children.find(button => button.dataset.mathAnswer === String(value));
  return { get, window, controller, advance, sounds, screens, key,
    start() { controller.showSetup(); get('math-setup-form').dispatch('submit'); advance(16); },
    topic(id) { get('math-topics').children.find(button => button.dataset.topic === id).click(); },
    correct() { key(controller.session.current.answer).click(); },
  };
}

test('alle Rechenmodi nutzen direkt bis 10; auch eine alte Auswahl bis 5 wird migriert', () => {
  const ui = fixture({ topic: 'split', max: 5, target: 4 }); ui.start();
  for (let value = 0; value <= 10; value += 1) { assert.equal(ui.key(value).hidden, false); assert.equal(ui.key(value).disabled, false); }
  assert.ok(ui.controller.session.tasks.every(task => task.total === 4)); // Keep the selected roof number.
  ui.controller.showSetup(); ui.topic('bonds');
  assert.equal(ui.get('math-options').hidden, true);
  ui.get('math-setup-form').dispatch('submit'); ui.advance(16);
  assert.equal(ui.key(10).hidden, false); assert.equal(ui.controller.session.current.total, 10);
  ui.controller.showSetup(); ui.topic('plus'); ui.get('math-setup-form').dispatch('submit');
  assert.ok(ui.controller.session.tasks.some(task => task.total === 10));
  const html = readFileSync(new URL('../docs/blitzblickzahlen/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /math-range-|range-options/);
});

test('jede Aufgabenart hat ein eigenes lokales Bild und eine vollständige zugängliche Bezeichnung', () => {
  const ui = fixture();
  for (const button of ui.get('math-topics').children) {
    assert.equal(button.attributes.get('aria-label'), TOPICS.find(topic => topic.id === button.dataset.topic).title);
    assert.equal(button.children[0].src, `./icons/activities/${button.dataset.topic}.svg`);
    const svg = readFileSync(new URL('../docs/blitzblickzahlen/' + button.children[0].src, import.meta.url), 'utf8');
    assert.match(svg, /<svg/); assert.doesNotMatch(svg, /https?:\/\/(?!www.w3.org)/);
  }
});

test('Hinweise öffnen getrennt von der Auswahl und werden beim Verlassen geschlossen', () => {
  const ui = fixture(); ui.controller.showSetup(); ui.get('math-info-button').click();
  assert.equal(ui.get('math-info-dialog').open, true);
  ui.get('math-info-close').click(); assert.equal(ui.get('math-info-dialog').open, false);
  ui.get('math-info-button').click(); ui.controller.hide(); assert.equal(ui.get('math-info-dialog').open, false);
});

test('eine falsche Antwort zeigt die Korrektur und Hilfe, dann bleibt dieselbe Aufgabe zum erneuten Lösen', () => {
  const ui = fixture(); ui.start(); const session = ui.controller.session, task = session.current;
  const wrong = task.answer === 0 ? 1 : 0;
  ui.key(wrong).click(); ui.key(wrong).click();
  assert.equal(session.errors, 1); assert.equal(session.solved, 0);
  assert.ok(ui.get('math-feedback-copy').textContent.includes(task.solution));
  assert.equal(ui.get('math-feedback-icon').textContent, '👎'); assert.deepEqual(ui.sounds, ['wrong']);
  assert.equal(ui.get('math-task').hidden, true); assert.equal(ui.get('math-help').hidden, true);
  ui.advance(2000);
  assert.equal(session.current.id, task.id); assert.equal(ui.get('math-help').hidden, false);
  assert.equal(ui.get('math-task').hidden, false); assert.equal(ui.get('math-board').classList.contains('has-help'), true);
  ui.correct(); assert.equal(session.solved, 1); assert.equal(session.firstTry, 0);
  ui.advance(766); assert.notEqual(session.current.id, task.id);
  assert.equal(ui.get('math-help').hidden, true); assert.equal(ui.get('math-feedback').hidden, true);
  assert.equal(ui.get('math-board').classList.contains('has-help'), false);
});

test('zehn gelöste Aufgaben führen genau einmal zur Belohnung und eine neue Runde verwirft die alten Lerndaten', () => {
  const ui = fixture(); ui.start();
  for (let index = 0; index < 10; index += 1) { ui.correct(); ui.advance(766); }
  assert.equal(ui.get('math-win-screen').hidden, false); assert.equal(ui.get('math-game-screen').hidden, true);
  assert.equal(ui.get('math-progress').attributes.get('aria-valuenow'), '10');
  assert.equal(ui.get('math-progress-fill').style.width, '100%'); assert.equal(ui.sounds.filter(sound => sound === 'win').length, 1);
  assert.equal(ui.controller.session.firstTry, 10);
  ui.get('math-replay-button').click(); ui.advance(16);
  assert.equal(ui.get('math-win-screen').hidden, true); assert.equal(ui.controller.session.solved, 0);
  assert.ok([...ui.controller.session.stats.values()].every(stat => stat.times.length === 0));
});

test('die Rechenzeit enthält keine Pause, Rückmeldung oder Wartezeit vor der nächsten Aufgabe', () => {
  const ui = fixture(); ui.start(); const session = ui.controller.session, first = session.current;
  ui.advance(400); ui.window.dispatch('blitzblickpause'); ui.advance(60000);
  assert.equal(ui.get('math-task').hidden, true); assert.equal(ui.key(0).disabled, true);
  ui.get('math-resume-button').click(); ui.advance(16); ui.advance(600); ui.correct();
  assert.deepEqual(session.stats.get(first.id).times, [1000]);
  ui.advance(766); const second = session.current;
  ui.advance(500); ui.correct(); assert.deepEqual(session.stats.get(second.id).times, [500]);
});

test('Punktehilfen bleiben nach einer Pause erhalten; Beenden während einer Rückmeldung stoppt alle Folgerunden', () => {
  const ui = fixture(); ui.start();
  ui.get('math-help-button').click(); assert.equal(ui.get('math-help').hidden, false);
  const cells = ui.get('math-help-frame').children;
  assert.equal(cells.length, 10); assert.equal(cells.filter(cell => cell.classList.contains('filled')).length, ui.controller.session.current.total);
  ui.window.dispatch('blitzblickpause'); ui.get('math-resume-button').click(); ui.advance(16);
  assert.equal(ui.get('math-help').hidden, false);
  ui.correct(); ui.controller.showSetup(); ui.advance(5000);
  assert.equal(ui.controller.session, null); assert.equal(ui.get('math-setup-screen').hidden, false); assert.equal(ui.get('math-game-screen').hidden, true);
});
