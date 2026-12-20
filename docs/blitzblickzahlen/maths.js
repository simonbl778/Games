// Original, generated exercises following the topics in the supplied contents photo.
// All operands, intermediate values and answers stay in the selected number range.
export const MATH_ROUND_LENGTH = 10;
export const TOPICS = Object.freeze([
  { id: 'split', title: 'Zahlenhäuser', example: '5 = 2 + ?', description: 'Zerlege eine Zahl in zwei Teile.', pages: '3–13' },
  { id: 'bonds', title: 'Verliebte Zahlen', example: '7 + ? = 10', description: 'Welche zwei Zahlen ergeben zusammen 10?', pages: '12' },
  { id: 'plus', title: 'Plusaufgaben', example: '3 + 2 = ?', description: 'Wie viele sind es zusammen?', pages: '14–21' },
  { id: 'swap', title: 'Tauschaufgaben', example: '2 + 3 · 3 + 2', description: 'Vertausche die beiden Zahlen. Die Summe bleibt gleich.', pages: '22–25' },
  { id: 'fill', title: 'Ergänzen', example: '3 + ? = 8', description: 'Welche Zahl fehlt bis zum Ergebnis?', pages: '26–27' },
  { id: 'wall', title: 'Rechenmauern', example: 'Unten + unten', description: 'Zwei Nachbarsteine ergeben den Stein darüber.', pages: '28' },
  { id: 'minus', title: 'Minusaufgaben', example: '8 − 3 = ?', description: 'Nimm etwas weg. Wie viel bleibt übrig?', pages: '30–37' },
  { id: 'inverse', title: 'Umkehraufgaben', example: '3 + 2 · 5 − 2', description: 'Plus und Minus gehören zusammen.', pages: '38–40' },
  { id: 'family', title: 'Aufgabenfamilien', example: '2, 3 und 5', description: 'Zwei Plus- und zwei Minusaufgaben aus drei Zahlen.', pages: '42–43' },
  { id: 'mix', title: 'Bunt gemischt', example: 'Von allem etwas', description: 'Übe alle diese Aufgabenarten durcheinander.', pages: '45' },
]);

const equation = (parts) => parts.map(value => value === null ? '?' : value).join(' ');
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

function makeTask(topic, a, b, variation = 0) {
  const total = a + b;
  let parts, answer, given = null, family = null, blank = 'top';
  let hint = 'Zähle die beiden Teile zusammen.';
  if (topic === 'split' || topic === 'bonds' || topic === 'fill') {
    parts = [a, '+', null, '=', total]; answer = b;
    hint = `Starte bei ${a}. Wie viele fehlen noch bis ${total}?`;
  } else if (topic === 'minus') {
    parts = [total, '−', b, '=', null]; answer = a;
    hint = `Von ${total} Punkten werden ${b} durchgestrichen. Zähle die übrigen Punkte.`;
  } else if (topic === 'inverse') {
    given = [a, '+', b, '=', total]; parts = [total, '−', b, '=', null]; answer = a;
    hint = `Wenn du von der Summe ${total} den Teil ${b} wegnimmst, bleibt der andere Teil.`;
  } else if (topic === 'wall') {
    blank = ['top', 'left', 'right'][variation];
    answer = blank === 'top' ? total : blank === 'left' ? a : b;
    parts = [blank === 'left' ? null : a, '+', blank === 'right' ? null : b, '=', blank === 'top' ? null : total];
    hint = blank === 'top' ? 'Zähle die beiden unteren Steine zusammen.' : 'Oben steht die Summe. Welcher Teil fehlt unten?';
  } else if (topic === 'family') {
    family = [[a, '+', b, '=', total], [b, '+', a, '=', total], [total, '−', a, '=', b], [total, '−', b, '=', a]];
    answer = family[variation][4];
    family[variation] = [...family[variation]]; family[variation][4] = null;
    parts = family[variation];
    hint = 'Suche die passende Plus- oder Minusaufgabe in der Familie. Die gleichen drei Zahlen helfen dir.';
  } else {
    parts = topic === 'swap' ? [b, '+', a, '=', null] : [a, '+', b, '=', null]; answer = total;
    if (topic === 'swap') {
      given = [a, '+', b, '=', total];
      hint = 'Nur die Reihenfolge der beiden Teile ändert sich. Zusammen sind es gleich viele.';
    }
  }
  const solved = parts.map(value => value === null ? answer : value);
  return Object.freeze({ id: `${topic}:${a}:${b}:${variation}`, topic, a, b, total, parts, answer, given, family, blank,
    prompt: equation(parts), solution: equation(solved), hint });
}

export function createTasks({ topic = 'split', max = 10, target = null } = {}) {
  if (![5, 10].includes(max)) throw new RangeError('Zahlenraum: 5 oder 10.');
  if (!TOPICS.some(item => item.id === topic)) throw new RangeError('Unbekannte Aufgabenart.');
  if (target !== null && (!Number.isInteger(target) || target < 3 || target > max || topic !== 'split')) throw new RangeError('Ungültige Zahl für das Zahlenhaus.');
  if (topic === 'bonds' && max !== 10) throw new RangeError('Verliebte Zahlen ergänzen immer bis 10.');
  const types = topic === 'mix' ? TOPICS.filter(item => item.id !== 'mix' && (max === 10 || item.id !== 'bonds')).map(item => item.id) : [topic];
  const tasks = [];
  for (const type of types) {
    for (let total = 0; total <= max; total += 1) {
      if (type === 'split' && (total < 3 || target !== null && total !== target)) continue;
      if (type === 'bonds' && total !== 10) continue;
      for (let a = 0; a <= total; a += 1) {
        const variations = type === 'wall' ? 3 : type === 'family' ? 4 : 1;
        for (let variation = 0; variation < variations; variation += 1) tasks.push(makeTask(type, a, total - a, variation));
      }
    }
  }
  return tasks;
}

export class MathsSession {
  constructor(options = {}) {
    this.tasks = createTasks(options);
    this.stats = new Map(this.tasks.map(task => [task.id, { mistakes: 0, times: [] }]));
    this.solved = 0; this.firstTry = 0; this.errors = 0; this.attempts = 0;
    this.current = null; this.awaitingAnswer = false;
    this.roundErrors = 0; this.helped = false;
  }

  get finished() { return this.solved >= MATH_ROUND_LENGTH; }

  get weights() {
    // Compare times only within the same task type, in linear time for mixed pools.
    const groups = new Map();
    for (const task of this.tasks) {
      const times = this.stats.get(task.id).times;
      if (!times.length) continue;
      const group = groups.get(task.topic) || { sum: 0, count: 0 };
      group.sum += mean(times); group.count += 1; groups.set(task.topic, group);
    }
    return new Map(this.tasks.map(task => {
      const stat = this.stats.get(task.id), group = groups.get(task.topic);
      const own = stat.times.length ? mean(stat.times) : null;
      const reference = own !== null && group.count > 1 ? (group.sum - own) / (group.count - 1) : null;
      const factor = reference !== null ? 1 + Math.min(2, Math.max(0, own / reference - 1)) : 1;
      return [task.id, Math.min(5, (1 + Math.min(4, stat.mistakes) * .5) * factor)];
    }));
  }

  next(random = Math.random) {
    if (this.finished || this.awaitingAnswer) throw new Error('Keine neue Aufgabe möglich.');
    const draw = random();
    if (!Number.isFinite(draw) || draw < 0 || draw >= 1) throw new RangeError('Ungültiger Zufallswert.');
    // Equalize topic frequency in the mixed mode despite different pool sizes.
    const counts = new Map();
    for (const task of this.tasks) counts.set(task.topic, (counts.get(task.topic) || 0) + 1);
    const weights = this.weights;
    const candidates = this.tasks.filter(task => task.id !== this.current?.id).map(task => ({ task, weight: weights.get(task.id) / counts.get(task.topic) }));
    let remaining = draw * candidates.reduce((sum, item) => sum + item.weight, 0);
    this.current = candidates[candidates.length - 1].task;
    for (const item of candidates) {
      remaining -= item.weight;
      if (remaining < 0) { this.current = item.task; break; }
    }
    this.awaitingAnswer = true; this.roundErrors = 0; this.helped = false;
    return this.current;
  }

  markHelp() { if (this.awaitingAnswer) this.helped = true; }

  answer(value, { responseMs } = {}) {
    if (!this.awaitingAnswer || this.finished) throw new Error('Keine offene Aufgabe.');
    if (!Number.isInteger(value) || value < 0 || value > 10) throw new RangeError('Antwort: 0 bis 10.');
    if (responseMs !== undefined && (!Number.isFinite(responseMs) || responseMs < 0)) throw new RangeError('Ungültige Lösungszeit.');
    const stat = this.stats.get(this.current.id);
    if (this.roundErrors === 0 && responseMs !== undefined && !this.helped) {
      stat.times.push(Math.max(100, Math.min(30000, responseMs)));
      if (stat.times.length > 5) stat.times.shift();
    }
    this.attempts += 1;
    const correct = value === this.current.answer;
    if (!correct) {
      this.errors += 1; this.roundErrors += 1; stat.mistakes += 1;
    } else {
      this.solved += 1;
      if (this.roundErrors === 0) { this.firstTry += 1; stat.mistakes = Math.max(0, stat.mistakes - .5); }
      this.awaitingAnswer = false;
    }
    return { correct, expected: this.current.answer, solution: this.current.solution, solved: this.solved, finished: this.finished };
  }
}
