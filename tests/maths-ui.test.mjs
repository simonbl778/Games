import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { MathsSession, TOPICS, MATH_ROUND_LENGTH } from '../docs/blitzblickzahlen/maths.js';

function fixture() {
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
  }
  const html = readFileSync(new URL('../docs/blitzblickzahlen/index.html', import.meta.url), 'utf8');
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) nodes.set(id, new Node());
  const get = id => { assert.ok(nodes.has(id), `Actual app HTML must contain #${id}`); return nodes.get(id); };
  const document = new Node(); document.getElementById = get; document.createElement = () => new Node(); document.hidden = false;
  const window = new Node();
  class ObservedSession extends MathsSession { next(random = () => 0) { return super.next(random); } }
  const schedule = (callback, delay) => { const id = nextId++; scheduled.set(id, { at: now + delay, callback }); return id; };
  const context = vm.createContext({ document, window, localStorage: { getItem: () => null, setItem() {} },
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

test('die neue Rechenauswahl begrenzt bis 5, zeigt die Null und setzt verliebte Zahlen auf 10', () => {
  const ui = fixture(); ui.start();
  assert.ok(ui.key(0)); assert.equal(ui.key(0).disabled, false);
  assert.equal(ui.key(6).hidden, true); assert.equal(ui.key(10).disabled, true);
  ui.controller.showSetup(); ui.topic('bonds');
  assert.equal(ui.get('math-range-5').disabled, true);
  assert.equal(ui.get('math-range-10').attributes.get('aria-pressed'), 'true');
  ui.get('math-setup-form').dispatch('submit'); ui.advance(16);
  assert.equal(ui.key(10).hidden, false); assert.equal(ui.controller.session.current.total, 10);
});

test('eine falsche Antwort zeigt die Korrektur und Hilfe, dann bleibt dieselbe Aufgabe zum erneuten Lösen', () => {
  const ui = fixture(); ui.start(); const session = ui.controller.session, task = session.current;
  const wrong = task.answer === 0 ? 1 : 0;
  ui.key(wrong).click(); ui.key(wrong).click();
  assert.equal(session.errors, 1); assert.equal(session.solved, 0);
  assert.ok(ui.get('math-feedback-copy').textContent.includes(task.solution));
  assert.equal(ui.get('math-feedback-icon').textContent, '👎'); assert.deepEqual(ui.sounds, ['wrong']);
  ui.advance(2000);
  assert.equal(session.current.id, task.id); assert.equal(ui.get('math-help').hidden, false);
  ui.correct(); assert.equal(session.solved, 1); assert.equal(session.firstTry, 0);
  ui.advance(766); assert.notEqual(session.current.id, task.id);
  assert.equal(ui.get('math-help').hidden, true); assert.equal(ui.get('math-feedback').hidden, true);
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
