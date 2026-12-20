import test from 'node:test';
import assert from 'node:assert/strict';
import { TOPICS, createTasks, MathsSession, MATH_ROUND_LENGTH } from '../docs/blitzblickzahlen/maths.js';

const validEquation = parts => parts[1] === '+' ? parts[0] + parts[2] === parts[4] : parts[0] - parts[2] === parts[4];

test('alle erzeugten Aufgaben sind eindeutig lösbar, rechnerisch richtig und bleiben bis 5 bzw. 10', () => {
  for (const max of [5, 10]) for (const { id: topic } of TOPICS) {
    if (topic === 'bonds' && max === 5) continue;
    const tasks = createTasks({ topic, max });
    assert.ok(tasks.length > 1);
    assert.equal(new Set(tasks.map(task => task.id)).size, tasks.length);
    for (const task of tasks) {
      assert.equal(task.parts.filter(value => value === null).length, 1);
      assert.ok(validEquation(task.parts.map(value => value === null ? task.answer : value)), task.id);
      assert.ok(task.answer >= 0 && task.answer <= max, task.id);
      for (const value of [task.a, task.b, task.total, ...task.parts.filter(value => typeof value === 'number')]) assert.ok(Number.isInteger(value) && value >= 0 && value <= max, task.id);
      if (task.given) assert.ok(validEquation(task.given), task.id);
      if (task.family) for (const parts of task.family) assert.ok(validEquation(parts.map(value => value === null ? task.answer : value)), task.id);
    }
  }
});

test('Zahlenhäuser können auf jede Zahl von 3 bis 10 begrenzt werden; Null ist ein gültiger Teil', () => {
  for (let target = 3; target <= 10; target += 1) {
    const tasks = createTasks({ topic: 'split', max: 10, target });
    assert.equal(tasks.length, target + 1);
    assert.ok(tasks.every(task => task.total === target));
    assert.ok(tasks.some(task => task.answer === 0));
    assert.ok(tasks.some(task => task.a === 0));
  }
  assert.throws(() => createTasks({ topic: 'split', max: 5, target: 6 }), RangeError);
  assert.throws(() => createTasks({ topic: 'split', target: 2 }), RangeError);
});

test('verliebte Zahlen ergeben immer 10; Umkehr-, Tausch- und Maueraufgaben enthalten die beabsichtigten Beziehungen', () => {
  assert.ok(createTasks({ topic: 'bonds' }).every(task => task.total === 10 && task.answer === 10 - task.a));
  assert.throws(() => createTasks({ topic: 'bonds', max: 5 }), RangeError);
  for (const task of createTasks({ topic: 'swap' })) assert.deepEqual(task.parts.slice(0, 3), [task.b, '+', task.a]);
  for (const task of createTasks({ topic: 'inverse' })) assert.deepEqual(task.parts, [task.total, '−', task.b, '=', null]);
  assert.deepEqual(new Set(createTasks({ topic: 'wall' }).map(task => task.blank)), new Set(['top', 'left', 'right']));
  assert.throws(() => createTasks({ topic: 'invalid' }), RangeError);
  assert.throws(() => createTasks({ max: 20 }), RangeError);
});

test('Rechenrunden zählen zehn gelöste Aufgaben; Fehler erfordern einen neuen Versuch ohne Punkteverlust', () => {
  const session = new MathsSession();
  assert.equal(MATH_ROUND_LENGTH, 10);
  for (let index = 0; index < 10; index += 1) {
    const task = session.next(() => 0);
    const wrong = session.answer((task.answer + 1) % 11);
    assert.equal(wrong.correct, false); assert.equal(session.solved, index);
    assert.equal(session.awaitingAnswer, true); assert.throws(() => session.next());
    const right = session.answer(task.answer);
    assert.equal(right.finished, index === 9); assert.equal(session.solved, index + 1);
    assert.throws(() => session.answer(task.answer));
  }
  assert.equal(session.errors, 10); assert.equal(session.firstTry, 0);
  assert.throws(() => session.next());
});

test('neue Aufgaben wiederholen nie direkt die vorige, auch nach Fehlern oder bei konstantem Zufall', () => {
  for (const draw of [0, .45, 1 - Number.EPSILON]) {
    const session = new MathsSession({ topic: 'mix' });
    let previous;
    for (let index = 0; index < 10; index += 1) {
      const task = session.next(() => draw); assert.notEqual(task.id, previous);
      session.answer((task.answer + 1) % 11); session.answer(task.answer);
      previous = task.id;
    }
  }
});

test('Fehler und langsam gelöste Aufgaben bekommen mehr Gewicht, Hilfe und Korrekturversuche verfälschen keine Zeiten', () => {
  const session = new MathsSession({ topic: 'plus' });
  const fast = session.next(() => 0); session.answer(fast.answer, { responseMs: 1000 });
  const slow = session.next(() => .99); session.answer(slow.answer, { responseMs: 5000 });
  assert.equal(session.weights.get(fast.id), 1); assert.equal(session.weights.get(slow.id), 3);
  const tricky = session.next(() => .45); session.answer((tricky.answer + 1) % 11, { responseMs: 4000 });
  assert.ok(session.weights.get(tricky.id) > 1); session.answer(tricky.answer, { responseMs: 10000 });
  assert.deepEqual(session.stats.get(tricky.id).times, [4000]);
  const helped = session.next(() => .6); session.markHelp(); session.answer(helped.answer, { responseMs: 20000 });
  assert.deepEqual(session.stats.get(helped.id).times, []);
  const fresh = new MathsSession({ topic: 'plus' }); assert.ok([...fresh.weights.values()].every(weight => weight === 1));
});

test('Zeiten werden nur mit derselben Aufgabenart verglichen; ungültige Antworten verändern nichts', () => {
  const session = new MathsSession({ topic: 'mix' });
  const plus = session.tasks.find(task => task.topic === 'plus');
  const wall = session.tasks.find(task => task.topic === 'wall');
  session.stats.get(plus.id).times.push(1000); session.stats.get(wall.id).times.push(10000);
  assert.equal(session.weights.get(wall.id), 1);
  const task = session.next(() => 0);
  for (const value of [-1, 11, NaN, 1.5, '2']) assert.throws(() => session.answer(value), RangeError);
  assert.throws(() => session.answer(task.answer, { responseMs: -1 }), RangeError);
  assert.equal(session.attempts, 0); assert.equal(session.awaitingAnswer, true);
});

test('im gemischten Pool werden Aufgabenarten trotz verschiedener Poolgrößen zunächst gleich häufig gezogen', () => {
  const counts = new Map();
  for (let index = 0; index < 900; index += 1) {
    const session = new MathsSession({ topic: 'mix' });
    const task = session.next(() => (index + .5) / 900);
    counts.set(task.topic, (counts.get(task.topic) || 0) + 1);
  }
  assert.equal(counts.size, 9); assert.ok([...counts.values()].every(count => count === 100));
});
