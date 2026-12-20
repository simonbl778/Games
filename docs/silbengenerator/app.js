import { DEFAULT_MAX_SYLLABLES } from './config.js';
import { getMinSyllables, validateMaxSyllables } from './generator.js';
import { ReadingGenerator, availableWords } from './reading-generator.js';
import {normalizePracticeMode,practicePlan} from './reading-plan.js';
import { renderChain } from './presentation.js';
import { normalizeReadingFont, readingHeightFactor, ensureReadingFont } from './typography.js';

import { LEVELS, getLevel, readSelection, saveSelection } from './curriculum.js';
import { PracticeSession, formatPracticeTime, formatReadingSpeed, rewardMilestone } from './practice.js';
import { RewardAudio } from './audio.js';
import { VideoReward } from './video-reward.js';

const $ = (id) => document.getElementById(id);
const setup = $('setup-screen');
const game = $('game-screen');
const form = $('setup-form');
const chainButton = $('chain-button');
const chainText = $('chain-text');
const colorOption = $('alternate-colors');
const wordCollator = new Intl.Collator('de', {usage: 'sort', sensitivity: 'accent'});
let wordListSignature = null;
let maximum = DEFAULT_MAX_SYLLABLES;
let readingFont = 'print';
let practiceMode = 'auto';
let starting = false;
let readingGenerator;
let currentChain;
const completedTasks=[],upcomingTasks=[],rewardedMilestones=new Set();
let deferredInstall = null;
let waitingWorker = null;
let updateRequested = false;
let resizeFrame;
let storage;
try { storage = window.localStorage; } catch { /* Optional. */ }
let selection = readSelection(storage);
const session = new PracticeSession();
const reward = new RewardAudio();
let videoRewardEnabled=true;
const videoReward=new VideoReward({dialog:$('reward-dialog'),video:$('reward-video'),title:$('reward-title'),status:$('reward-status'),playButton:$('play-reward'),closeButton:$('close-reward'),onFinish:continueReading});
const levelSelect = $('level-select');
let clockInterval = null;
let lastAdvance = -Infinity;
let lastBack = -Infinity;


try {
  const saved = localStorage.getItem('silbengenerator.maximum');
  if (saved !== null) maximum = validateMaxSyllables(Number(saved));
} catch { /* Reading works when browser storage is unavailable. */ }
try {practiceMode=normalizePracticeMode(localStorage.getItem('silbengenerator.practice-mode'));}catch{/* Optional. */}
$('practice-mode').value=practiceMode;

for (const part of ['', 'A', 'B']) {
  const group = part ? document.createElement('optgroup') : levelSelect;
  if (part) group.label = `Arbeitsheft Teil ${part}`;
  for (const level of LEVELS.filter(level => level.part === part)) {
    const option = document.createElement('option');
    option.value = level.id;
    option.textContent = level.number ? `${level.number}. ${level.title}` : level.title;
    group.append(option);
  }
  if (part) levelSelect.append(group);
}
levelSelect.value = selection.levelId;
function renderSyllableChoices() {
  const level = getLevel(selection.levelId);
  const chosen = new Set(selection.syllables);
  $('syllable-options').replaceChildren(...level.syllables.map(syllable => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox'; input.name = 'known-syllable'; input.value = syllable; input.checked = chosen.has(syllable);
    const text = document.createElement('span'); text.textContent = syllable;
    label.append(input, text); return label;
  }));
  $('level-help').textContent = level.number ? `Neu: ${level.introduction} · Vorherige Stufen sind enthalten.${level.focusUnits?.length?' Die aktuellen Lerninhalte kommen häufiger vor.':''}${level.number>=7?' Passende Wort- und Endsilben sind mit ausgewählt.':''}` : 'Deine vertrauten Silben aus der bisherigen Version.';
  refreshSelectedSyllables();
}
function refreshSelectedSyllables() {
  selection.syllables = [...form.querySelectorAll('input[name="known-syllable"]:checked')].map(input => input.value);
  $('selected-count').textContent = `(${selection.syllables.length})`;
  $('selection-error').hidden = selection.syllables.length > 0;
  refreshWordAvailability();
  $('syllable-preview').replaceChildren(...selection.syllables.slice(0, 8).map(syllable => {
    const tile = document.createElement('span'); tile.textContent = syllable; return tile;
  }));
  if (selection.syllables.length > 8) {
    const more = document.createElement('span'); more.textContent = `+${selection.syllables.length - 8}`; $('syllable-preview').append(more);
  }
  saveSelection(storage, selection);
}
function refreshWordAvailability() {
  const plan=practicePlan(selection.levelId,maximum,practiceMode);
  const interval = plan.interval;
  const empty = selection.syllables.length === 0;
  const words = availableWords(selection.levelId, selection.syllables, maximum);
  const unavailable = !empty && words.length === 0;
  renderWordCatalog(words);
  $('word-selection-error').hidden = !unavailable;
  $('word-selection-error').textContent=plan.onlyWords
    ? 'Für diese Auswahl gibt es noch kein passendes Wort im Spielwortschatz. Wähle weitere Silben oder „Wörter und Silbenketten“.'
    : 'Für diese Auswahl gibt es noch kein passendes Wort im Spielwortschatz. Wir üben kurze Silbenketten mit deinen gewählten Bausteinen.';
  $('word-selection-error').className=plan.onlyWords?'font-error':'level-help';
  $('word-selection-error').setAttribute('role',plan.onlyWords?'alert':'status');
  $('start-button').disabled = empty || (unavailable&&plan.onlyWords);
  $('word-help').hidden = !interval||words.length===0;
  const pattern=plan.pattern;
  const share=pattern.filter(Boolean).length;
  const promise=plan.onlyWords ? 'Jede Aufgabe ist ein echtes Wort.' : share===4 ? 'Mindestens vier von je fünf Aufgaben sind echte Wörter.'
    : share===2 ? 'Mindestens zwei von je drei Aufgaben sind echte Wörter.'
    : 'Spätestens jede zweite Aufgabe ist ein echtes Wort.';
  $('word-help').textContent = interval
    ? `${promise} Kurze Wörter kommen häufiger vor; die aktuellen Lerninhalte bleiben im Schwerpunkt.`
    : '';
  $('practice-mode-help').textContent=practiceMode==='words'
    ? 'Echte Wörter aus deiner Auswahl. Neue Buchstaben und Silben kommen weiterhin häufiger vor.'
    : practiceMode==='mixed' ? 'Kurze Silbenketten ergänzen die Wortübungen, auch in höheren Stufen.'
    : plan.onlyWords ? 'Ab Teil B sind echte Wörter der Standard. Bei Bedarf kannst du Silbenketten zusätzlich wählen.'
    : 'Die Übung wächst mit der Lernstufe: mehr echte Wörter, kurze Silbenketten und bekannte Inhalte zum Wiederholen.';
}
function renderWordCatalog(words) {
  const ordered=[...words].sort((a,b)=>wordCollator.compare(a.text,b.text));
  const texts = ordered.map(word => word.text);
  const label = texts.length === 1 ? '1 passendes Wort' : `${texts.length.toLocaleString('de-DE')} passende Wörter`;
  if ($('word-count-summary').textContent !== label) $('word-count-summary').textContent = label;
  $('word-count-limit').textContent = maximum === 1 ? 'bis zu 1 Silbe' : `bis zu ${maximum} Silben`;
  $('word-list-empty').hidden = texts.length > 0;
  $('word-list').hidden = texts.length === 0;
  const signature = `${colorOption.checked}:`+texts.join('|');
  if (signature === wordListSignature) return;
  wordListSignature = signature;
  $('word-list').replaceChildren(...ordered.map(word => {
    const item = document.createElement('li');
    renderChain(item,word,colorOption.checked);
    return item;
  }));
  $('word-list').scrollTop = 0;
}
levelSelect.addEventListener('change', () => {
  selection = { levelId: levelSelect.value, syllables: [...getLevel(levelSelect.value).syllables] };
  renderSyllableChoices();
});
$('syllable-options').addEventListener('change', refreshSelectedSyllables);
for (const [id, checked] of [['select-all-syllables', true], ['select-no-syllables', false]]) {
  $(id).addEventListener('click', () => {
    for (const input of form.querySelectorAll('input[name="known-syllable"]')) input.checked = checked;
    refreshSelectedSyllables();
  });
}
renderSyllableChoices();
const initialChoice = form.querySelector(`input[value="${maximum}"]`);
if (initialChoice) initialChoice.checked = true;
form.querySelector('input[name="reading-font"][value="print"]').checked = true;
colorOption.checked = true;

function updateSelection() {
  const values = new FormData(form);
  maximum = validateMaxSyllables(Number(values.get('max-syllables')));
  practiceMode=normalizePracticeMode(values.get('practice-mode'));
  try {localStorage.setItem('silbengenerator.practice-mode',practiceMode);}catch{/* Optional. */}
  readingFont = normalizeReadingFont(values.get('reading-font'));
  document.body.classList.toggle('cursive-reading', readingFont !== 'print');
  document.body.classList.toggle('la-reading', readingFont === 'la');
  document.body.classList.toggle('va-reading', readingFont === 'va');
  $('font-error').hidden = true;
  const plan=practicePlan(selection.levelId,maximum,practiceMode);
  const wordLimit=`Wörter bis zu ${maximum} ${maximum===1?'Silbe':'Silben'}`;
  $('selection-summary').textContent=plan.onlyWords?`Echte Wörter bis zu ${maximum} ${maximum===1?'Silbe':'Silben'} – kurze Wörter bleiben dabei.`
    : `${plan.chainMaximum===1?'Einzelne Silben':`Kurze Ketten mit ${getMinSyllables(plan.chainMaximum)} bis ${plan.chainMaximum} Silben`}. ${wordLimit}.`;
  refreshWordAvailability();
}
updateSelection();
form.addEventListener('change', () => {
  updateSelection();
  // Warm the local font while the parent is choosing; report failures on Start.
  void ensureReadingFont(document.fonts, readingFont).then(scheduleFit).catch(() => {});
});

function fitChain() {
  if (game.hidden || !chainText.textContent) return;
  const style = getComputedStyle(chainButton);
  const width = chainButton.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const height = chainButton.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  let size = Math.max(16, Math.min(readingFont === 'print' ? 320 : 400, height / readingHeightFactor(readingFont)));
  chainText.style.fontSize = `${size}px`;
  const measured = chainText.getBoundingClientRect();
  const scale = Math.min(1, width / measured.width, height / measured.height);
  if (scale < 1) {
    size *= scale;
    chainText.style.fontSize = `${Math.floor(size)}px`;
  }
}

function scheduleFit() {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(fitChain);
}

function showNextChain() {
  showChain(upcomingTasks.pop()||readingGenerator.next(maximum));
}
function showChain(chain){
  currentChain = chain;
  chainText.dataset.kind = chain.isWord ? 'word' : 'syllables';
  chainText.dataset.syllableCount = String(chain.count);
  renderChain(chainText, chain, colorOption.checked, readingFont);
  chainButton.setAttribute('aria-label', `${chain.text}. Antippen für die nächste Aufgabe.`);
  $('back-button').disabled=completedTasks.length===0;
  const milestone=rewardMilestone(session.count,session.count+chain.count);
  const preview=videoRewardEnabled&&milestone!==null&&!rewardedMilestones.has(milestone);
  $('reward-preview').hidden=!preview;
  $('reading-area').classList.toggle('has-reward-preview',preview);
  fitChain();
  session.beginTask();
}

async function enterLandscape() {
  // Fullscreen must be requested directly from a user gesture.
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
  } catch { /* Embedded browsers may refuse fullscreen. */ }
  try {
    await screen.orientation?.lock?.('landscape');
  } catch { /* The visible portrait hint explains manual rotation. */ }
  scheduleFit();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (starting || !game.hidden) return;
  updateSelection();
  if ($('start-button').disabled) return;
  reward.enabled = $('reward-sound').checked;
  videoRewardEnabled=$('reward-video-enabled').checked;
  videoReward.cancel();
  videoReward.prepare();
  reward.unlock();
  starting = true;
  const inputs = [...form.querySelectorAll('input, select, button')];
  inputs.forEach((input) => { input.disabled = true; });
  $('start-button').disabled = true;
  $('start-button').setAttribute('aria-busy', 'true');
  // Preserve the browser's direct user gesture before awaiting the local font.
  void enterLandscape();
  try {
    await ensureReadingFont(document.fonts, readingFont);
  } catch {
    $('font-error').hidden = false;
    return;
  } finally {
    starting = false;
    inputs.forEach((input) => { input.disabled = false; });
    refreshWordAvailability();
    $('start-button').removeAttribute('aria-busy');
  }
  try { localStorage.setItem('silbengenerator.maximum', String(maximum)); } catch { /* Optional. */ }
  saveSelection(storage, selection);
  session.start();
  completedTasks.length=0;upcomingTasks.length=0;rewardedMilestones.clear();
  if (document.hidden) session.pause();
  readingGenerator = new ReadingGenerator({levelId: selection.levelId, syllables: selection.syllables,practiceMode});
  lastAdvance = -Infinity;
  lastBack = -Infinity;
  clockInterval = setInterval(updatePracticeHud, 250);
  $('practice-count').hidden = false; $('practice-clock').hidden = false;
  updatePracticeHud();
  setup.hidden = true;
  game.hidden = false;
  $('settings-button').hidden = false;
  $('calm-badge').hidden = true;
  $('app-footer').hidden = true;
  $('limit-badge').textContent = maximum === 1 ? '1 Silbe' : `Bis zu ${maximum} Silben`;
  document.body.classList.add('game-mode');
  showNextChain();
  chainButton.focus({ preventScroll: true });
});

function updatePracticeHud() {
  const state = session.snapshot();
  const values = { 'completed-count': String(state.count), 'completed-label': state.count === 1 ? 'Silbe gelesen' : 'Silben gelesen', 'elapsed-time': formatPracticeTime(state.elapsedMs), 'practice-speed': formatReadingSpeed(state.syllablesPerMinute) };
  for (const [id, value] of Object.entries(values)) if ($(id).textContent !== value) $(id).textContent = value;
}
chainButton.addEventListener('click', () => {
  if (game.hidden || document.hidden || !session.active || session.since===null || videoReward.active || performance.now() - lastAdvance < 220) return;
  lastAdvance = performance.now();
  const previous=session.count;
  session.complete(currentChain.count);
  completedTasks.push(currentChain);
  const milestone=rewardMilestone(previous,session.count);
  if(videoRewardEnabled&&milestone!==null&&!rewardedMilestones.has(milestone)){
    rewardedMilestones.add(milestone);
    $('reward-preview').hidden=true;
    session.pause();reward.stop();
    if(!videoReward.show(milestone,{muted:!reward.enabled}))continueReading();
  }else{reward.play();showNextChain();}
  updatePracticeHud();
});
$('back-button').addEventListener('click',()=>{
  if(game.hidden||document.hidden||videoReward.active||!completedTasks.length||performance.now()-lastBack<220)return;
  if(!session.undo())return;
  lastBack=performance.now();lastAdvance=lastBack;reward.stop();
  upcomingTasks.push(currentChain);showChain(completedTasks.pop());
  updatePracticeHud();chainButton.focus({preventScroll:true});
});
function continueReading(){
  if(game.hidden||!session.active)return;
  showNextChain();
  if(!document.hidden)session.resume();
  lastAdvance=performance.now();
  updatePracticeHud();chainButton.focus({preventScroll:true});
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { session.pause(); reward.stop();videoReward.suspend(); }
  else if (!game.hidden) {if(videoReward.active)videoReward.resume();else session.resume();}
  updatePracticeHud();
});
window.addEventListener('pagehide', () => { session.pause(); reward.stop();videoReward.suspend(); });
window.addEventListener('pageshow', () => { if (!game.hidden && !document.hidden) {if(videoReward.active)videoReward.resume();else session.resume();} });
$('settings-button').addEventListener('click', () => {
  session.stop(); reward.stop(); clearInterval(clockInterval); clockInterval = null;
  videoReward.cancel();
  $('practice-count').hidden = true; $('practice-clock').hidden = true;
  game.hidden = true;
  setup.hidden = false;
  $('settings-button').hidden = true;
  $('calm-badge').hidden = false;
  $('app-footer').hidden = false;
  document.body.classList.remove('game-mode');
  levelSelect.focus({ preventScroll: true });
});
$('fullscreen-button').addEventListener('click', () => {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else {
    void enterLandscape();
  }
});
document.addEventListener('fullscreenchange', () => {
  const label = document.fullscreenElement ? 'Vollbild beenden' : 'Vollbild';
  $('fullscreen-button').querySelector('span').textContent = label;
  $('fullscreen-button').setAttribute('aria-label', label);
  scheduleFit();
});
window.addEventListener('resize', scheduleFit);
window.visualViewport?.addEventListener('resize', scheduleFit);
document.fonts?.addEventListener?.('loadingdone', scheduleFit);
if ('ResizeObserver' in window) new ResizeObserver(scheduleFit).observe(chainButton);

const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
if (standalone()) $('install-button').hidden = true;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstall = event;
});
window.addEventListener('appinstalled', () => {
  deferredInstall = null;
  $('install-button').hidden = true;
  $('install-dialog').close();
});
$('install-button').addEventListener('click', async () => {
  if (deferredInstall) {
    const prompt = deferredInstall;
    deferredInstall = null;
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch { $('install-dialog').showModal(); }
  } else {
    $('install-dialog').showModal();
  }
});
$('close-install').addEventListener('click', () => $('install-dialog').close());
$('install-dialog').addEventListener('click', (event) => {
  if (event.target !== $('install-dialog')) return;
  const box = event.target.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) event.target.close();
});

function offerUpdate(worker) {
  waitingWorker = worker;
  $('update-notice').hidden = false;
}
$('update-button').addEventListener('click', () => {
  if (!waitingWorker) return;
  updateRequested = true;
  $('update-button').disabled = true;
  waitingWorker.postMessage({ type: 'ACTIVATE_UPDATE' });
});

async function registerOffline() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  try {
    const registration = await navigator.serviceWorker.register('./service-worker.js', { scope: './', updateViaCache: 'none' });
    if (registration.waiting) offerUpdate(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(registration.waiting || worker);
      });
    });
    const ready = await navigator.serviceWorker.ready;
    ready.active?.postMessage({ type: 'OFFLINE_STATUS' });
    navigator.serviceWorker.controller?.postMessage({ type: 'OFFLINE_STATUS' });
  } catch { $('offline-status').textContent = 'Online spielbar'; }
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'OFFLINE_READY') $('offline-status').textContent = 'Offline bereit';
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updateRequested) window.location.reload();
    else navigator.serviceWorker.controller?.postMessage({ type: 'OFFLINE_STATUS' });
  });
}
void registerOffline();
