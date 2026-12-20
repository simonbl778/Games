import { TOPICS, MathsSession, MATH_ROUND_LENGTH } from './maths.js';

export function createMathsController({ audio, onScreen, onHome, onToggleSound }) {
  const $ = id => document.getElementById(id);
  const node = (tag, className = '', text) => {
    const element = document.createElement(tag); element.className = className;
    if (text !== undefined) element.textContent = String(text);
    return element;
  };
  let settings = { topic: 'split', target: null };
  try {
    const saved = JSON.parse(localStorage.getItem('blitzblickzahlen.mathSettings'));
    if (saved && TOPICS.some(topic => topic.id === saved.topic)) {
      // Older versions saved max=5. The visible game now always uses 0–10.
      settings = { topic: saved.topic, target: saved.target };
      if (settings.topic !== 'split' || !Number.isInteger(settings.target) || settings.target < 3 || settings.target > 10) settings.target = null;
    }
  } catch { /* Settings are optional; session data is never persisted. */ }
  let session = null, phase = 'setup', timer, animation, startedAt = null, elapsed = 0, resumeAction;
  const keys = [];
  const cancel = () => { clearTimeout(timer); cancelAnimationFrame(animation); };
  const stopClock = () => { if (startedAt !== null) { elapsed += Math.max(0, performance.now() - startedAt); startedAt = null; } };
  const startClock = () => { if (startedAt === null) startedAt = performance.now(); };
  const enableKeys = enabled => {
    for (const key of keys) key.disabled = !enabled;
  };
  const topicTitle = id => TOPICS.find(topic => topic.id === id).title;

  for (const topic of TOPICS) {
    const button = node('button', 'math-topic-option'); button.type = 'button'; button.dataset.topic = topic.id;
    button.setAttribute('aria-label', topic.title);
    const picture = node('img', 'topic-picture'); picture.src = `./icons/activities/${topic.id}.svg`; picture.alt = ''; picture.setAttribute('aria-hidden', 'true');
    const shortNames = { split: 'Häuser', bonds: '10er-Paare', plus: 'Plus', swap: 'Tauschen', fill: 'Ergänzen', wall: 'Mauern', minus: 'Minus', inverse: 'Umkehren', family: 'Familien', mix: 'Gemischt' };
    button.append(picture, node('strong', '', shortNames[topic.id]));
    button.addEventListener('click', () => {
      settings.topic = topic.id; settings.target = null;
      updateSelection();
    });
    $('math-topics').append(button);
  }
  $('math-topics').setAttribute('role', 'group'); $('math-topics').setAttribute('aria-label', 'Aufgabenart');
  for (const value of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 10]) {
    const button = node('button', '', value); button.type = 'button'; button.dataset.mathAnswer = String(value); button.disabled = true;
    button.addEventListener('click', () => answer(value)); keys.push(button); $('math-keypad').append(button);
  }
  $('math-keypad').append(node('span', 'keypad-decoration', '✦'));

  function updateSelection() {
    for (const button of $('math-topics').children) {
      button.setAttribute('aria-pressed', String(button.dataset.topic === settings.topic));
    }
    $('math-options').hidden = settings.topic !== 'split';
    const select = $('math-target'); select.replaceChildren();
    const all = node('option', '', 'Gemischt'); all.value = ''; select.append(all);
    for (let value = 3; value <= 10; value += 1) {
      const option = node('option', '', value); option.value = String(value); select.append(option);
    }
    select.value = settings.target === null ? '' : String(settings.target);
    const topic = TOPICS.find(item => item.id === settings.topic);
    $('math-selection-summary').textContent = topic.description;
  }
  updateSelection();
  $('math-target').addEventListener('change', () => { settings.target = $('math-target').value === '' ? null : Number($('math-target').value); });

  function expression(parts, className = '') {
    const line = node('div', `math-equation ${className}`);
    for (const part of parts) {
      const token = node('span', part === null ? 'math-unknown' : typeof part === 'number' ? 'math-number' : 'math-operator', part === null ? '?' : part);
      if (part === null) token.setAttribute('aria-label', 'gesuchte Zahl');
      line.append(token);
    }
    return line;
  }

  function renderTask() {
    const task = session.current;
    const container = $('math-task'); container.replaceChildren();
    $('math-topic-badge').textContent = topicTitle(task.topic);
    $('math-question-title').textContent = task.topic === 'wall' ? 'Welche Zahl fehlt im Stein?' : task.topic === 'split' ? 'Welche Zahl fehlt im Haus?' : 'Welche Zahl fehlt?';
    if (task.topic === 'split') {
      const house = node('div', 'number-house');
      const roof = node('div', 'house-roof', task.total); roof.setAttribute('aria-label', `Zahl im Dach: ${task.total}`);
      const rooms = node('div', 'house-rooms');
      rooms.append(node('span', '', task.a), node('span', 'math-unknown', '?')); house.append(roof, rooms);
      container.append(house, expression(task.parts, 'small-equation'));
    } else if (task.topic === 'wall') {
      const wall = node('div', 'number-wall');
      const top = node('div', 'wall-top'), bottom = node('div', 'wall-bottom');
      const stone = (value, blank) => node('span', `wall-stone${blank ? ' math-unknown' : ''}`, blank ? '?' : value);
      top.append(stone(task.total, task.blank === 'top')); bottom.append(stone(task.a, task.blank === 'left'), stone(task.b, task.blank === 'right'));
      wall.append(top, bottom); container.append(wall);
    } else if (task.family) {
      const family = node('div', 'task-family');
      for (const parts of task.family) family.append(expression(parts, parts.includes(null) ? 'family-question' : 'family-given'));
      container.append(family);
    } else {
      if (task.given) container.append(node('p', 'given-label', task.topic === 'swap' ? 'Die Tauschaufgabe hilft dir:' : 'Die Plusaufgabe hilft dir:'), expression(task.given, 'given-equation'));
      container.append(expression(task.parts));
      if (task.topic === 'bonds') container.append(node('p', 'bonds-caption', 'Zusammen sind wir 10.'));
    }
  }

  function renderHelp() {
    const task = session.current;
    $('math-help-copy').textContent = task.hint;
    const dots = $('math-help-frame'); dots.replaceChildren();
    const subtract = task.parts[1] === '−';
    const removed = subtract ? task.parts[2] : 0;
    for (let index = 0; index < 10; index += 1) {
      const cell = node('span', 'math-dot-cell');
      if (index < task.total) {
        const second = index >= task.a;
        cell.classList.add('filled');
        if (subtract && index >= task.total - removed) cell.classList.add('crossed');
        else if (!subtract && second) cell.classList.add('second-part');
      }
      dots.append(cell);
    }
    dots.setAttribute('role', 'img');
    dots.setAttribute('aria-label', subtract ? `${task.total} Punkte, davon ${removed} durchgestrichen.` : `${task.a} schwarze und ${task.b} goldene Punkte, von oben links zeilenweise gefüllt.`);
    $('math-help').hidden = false; $('math-help-button').setAttribute('aria-expanded', 'true');
    $('math-board').classList.add('has-help');
    $('math-help-label').textContent = 'Hilfe ausblenden';
  }
  function resetHelp() {
    $('math-help').hidden = true; $('math-board').classList.remove('has-help'); $('math-help-button').setAttribute('aria-expanded', 'false'); $('math-help-label').textContent = 'Punktehilfe';
  }
  $('math-help-button').addEventListener('click', () => {
    if (phase !== 'question') return;
    if (!$('math-help').hidden) resetHelp();
    else { session.markHelp(); renderHelp(); }
  });

  function updateProgress() {
    $('math-solved-count').textContent = String(session.solved);
    $('math-progress').setAttribute('aria-valuenow', String(session.solved));
    $('math-progress-fill').style.width = `${session.solved / MATH_ROUND_LENGTH * 100}%`;
  }
  function ask({ retry = false, restoreHelp = false } = {}) {
    cancel(); phase = 'question';
    $('math-task').hidden = false; $('math-help-button').hidden = false; $('math-pause').hidden = true; $('math-feedback').hidden = true;
    $('math-task-area').className = 'math-task-area';
    renderTask();
    if (retry || restoreHelp) { session.markHelp(); renderHelp(); }
    enableKeys(true); $('math-keypad-hint').textContent = retry ? 'Probiere es noch einmal. Du schaffst das!' : 'Tippe auf die fehlende Zahl.';
    $('math-question-title').focus({ preventScroll: true });
    animation = requestAnimationFrame(startClock);
  }
  function next() {
    session.next(); elapsed = 0; startedAt = null; resetHelp(); ask();
  }
  function start() {
    cancel(); audio.stop(); audio.unlock();
    session = new MathsSession({ ...settings, max: 10 }); phase = 'question';
    $('math-setup-screen').hidden = true; $('math-game-screen').hidden = false; $('math-win-screen').hidden = true;
    $('math-confetti').replaceChildren(); onScreen({ playing: true });
    updateSound(); updateProgress(); next();
  }
  $('math-setup-form').addEventListener('submit', event => {
    event.preventDefault();
    try { localStorage.setItem('blitzblickzahlen.mathSettings', JSON.stringify(settings)); } catch { /* Optional. */ }
    start();
  });

  function answer(value) {
    if (phase !== 'question') return;
    stopClock(); cancel(); enableKeys(false);
    const result = session.answer(value, { responseMs: elapsed });
    phase = result.correct ? 'correct' : 'incorrect'; updateProgress();
    $('math-task').hidden = true; $('math-help').hidden = true; $('math-board').classList.remove('has-help');
    $('math-feedback').hidden = false; $('math-task-area').className = `math-task-area ${phase}`;
    $('math-feedback-icon').textContent = result.correct ? '☺' : '👎';
    $('math-feedback-copy').textContent = result.correct ? 'Prima gerechnet!' : `Schau: ${result.solution}`;
    $('math-keypad-hint').textContent = result.correct ? 'Die nächste Aufgabe kommt gleich.' : 'Wir üben gemeinsam weiter.';
    audio.play(result.correct ? 'correct' : 'wrong');
    timer = setTimeout(result.correct ? (result.finished ? celebrate : next) : () => ask({ retry: true }), result.correct ? 750 : 2000);
  }
  document.addEventListener('keydown', event => {
    if (phase !== 'question' || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    const value = /^[0-9]$/.test(event.key) ? Number(event.key) : null;
    if (value !== null) { event.preventDefault(); answer(value); }
  });

  function celebrate() {
    cancel(); stopClock(); phase = 'win';
    $('math-game-screen').hidden = true; $('math-win-screen').hidden = false; onScreen({ playing: false });
    $('math-win-summary').textContent = `${topicTitle(settings.topic)} · ${session.firstTry} gleich beim ersten Versuch.`;
    const confetti = $('math-confetti'); confetti.replaceChildren();
    for (let index = 0; index < 28; index += 1) {
      const piece = node('i'); piece.style.setProperty('--x', `${index * 37 % 100}%`);
      piece.style.setProperty('--color', ['#315c4c', '#ecd88c', '#c07a58'][index % 3]);
      piece.style.setProperty('--duration', `${2 + index % 4 * .2}s`); piece.style.setProperty('--delay', `${index % 7 * .1}s`); confetti.append(piece);
    }
    audio.play('win'); $('math-win-title').focus({ preventScroll: true });
  }
  function hide() {
    cancel(); stopClock(); phase = 'setup'; session = null; resumeAction = null; enableKeys(false); audio.stop();
    for (const id of ['math-setup-screen', 'math-game-screen', 'math-win-screen']) $(id).hidden = true;
    $('math-confetti').replaceChildren();
    if ($('math-info-dialog').open) $('math-info-dialog').close();
  }
  function showSetup() {
    hide(); $('math-setup-screen').hidden = false; onScreen({ playing: false });
    $('math-welcome-title').focus({ preventScroll: true });
  }
  function pause() {
    if (!['question', 'correct', 'incorrect'].includes(phase)) return;
    const previous = phase, showingHelp = !$('math-help').hidden; stopClock(); cancel(); audio.stop();
    resumeAction = previous === 'correct' ? (session.finished ? celebrate : next) : () => ask({ retry: previous === 'incorrect' || session.roundErrors > 0, restoreHelp: showingHelp });
    phase = 'paused'; enableKeys(false);
    $('math-task').hidden = true; $('math-help-button').hidden = true; $('math-help').hidden = true; $('math-feedback').hidden = true;
    $('math-board').classList.remove('has-help');
    $('math-question-title').textContent = 'Wir warten auf dich.'; $('math-pause').hidden = false;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide', pause); window.addEventListener('blitzblickpause', pause);
  $('math-resume-button').addEventListener('click', () => { audio.unlock(); resumeAction?.(); });
  function updateSound() {
    $('math-sound-button').textContent = audio.enabled ? '♪ Ton an' : '♪ Ton aus';
    $('math-sound-button').setAttribute('aria-pressed', String(audio.enabled));
  }
  $('math-sound-button').addEventListener('click', () => { onToggleSound(); updateSound(); });
  $('math-replay-button').addEventListener('click', start);
  $('math-choose-button').addEventListener('click', showSetup);
  $('math-home-button').addEventListener('click', onHome); $('math-win-home-button').addEventListener('click', onHome);
  $('math-info-button').addEventListener('click', () => $('math-info-dialog').showModal());
  $('math-info-close').addEventListener('click', () => $('math-info-dialog').close());
  return { showSetup, hide, updateSound, get session() { return session; } };
}
