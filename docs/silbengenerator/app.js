import { DEFAULT_MAX_SYLLABLES } from './config.js';
import { getMinSyllables, validateMaxSyllables } from './generator.js';
import { availableWords } from './reading-generator.js';
import {TextReadingGenerator,normalizeReadingMaterial,textAvailability} from './reading-texts.js';
import {practicePlan} from './reading-plan.js';
import { renderChain,renderReadingCard } from './presentation.js';
import { normalizeReadingFont, readingHeightFactor, ensureReadingFont } from './typography.js';

import { LEVELS, getLevel, readSelection, saveSelection } from './curriculum.js';
import { PracticeSession, formatPracticeTime, formatReadingSpeed, rewardMilestones } from './practice.js';
import { RewardAudio } from './audio.js';
import { VideoReward } from './video-reward.js';
import {LearningHistory,buildSession} from './learning-history.js';
import {LearningUi} from './learning-ui.js';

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
const completedTasks=[],upcomingTasks=[],rewardedMilestones=new Set(),rewardQueue=[];
let deferredInstall = null;
let waitingWorker = null;
let updateRequested = false;
let resizeFrame;
let storage;
try { storage = window.localStorage; } catch { /* Optional. */ }
let profileId='';
try{profileId=storage?.getItem('silbengenerator.reader')||'';}catch{/* Optional preference. */}
function profileStorage(){
  if(!['luis','viola'].includes(profileId))return storage;
  return {getItem:key=>storage?.getItem(`${key}.${profileId}`)||storage?.getItem(key),setItem:(key,value)=>storage?.setItem(`${key}.${profileId}`,value)};
}
let selection = readSelection(profileStorage());
const learningHistory=new LearningHistory({storage});
const learningTasks=[];
let learningStarted=null,learningReader='',learningLevel='',learningMode='auto',pendingFinish=null;
let taskInterrupted=false;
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
try {
  if(localStorage.getItem('silbengenerator.reading-material.version')==='1')practiceMode=normalizeReadingMaterial(localStorage.getItem('silbengenerator.practice-mode'));
  else{
    localStorage.setItem('silbengenerator.practice-mode','auto');
    localStorage.setItem('silbengenerator.reading-material.version','1');
  }
}catch{/* Optional preferences; the new default remains automatic material. */}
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
  saveSelection(profileStorage(), selection);
}
function refreshWordAvailability() {
  const level=getLevel(selection.levelId);
  const empty=selection.syllables.length===0,words=availableWords(selection.levelId,selection.syllables,maximum);
  const texts=textAvailability(selection.levelId,selection.syllables,maximum);
  const needsWords=practiceMode==='words'||(level.part==='B'&&practiceMode!=='mixed');
  const unavailable=!empty&&!words.length;
  renderWordCatalog(words);
  $('word-selection-error').hidden=!unavailable;
  $('word-selection-error').textContent=needsWords
    ? 'Für diese Auswahl gibt es noch kein passendes Wort oder lesbaren Text. Wähle weitere Silben oder „Wörter und Silbenketten“.'
    : 'Noch kein passender Text für diese Auswahl. Wir üben kurze Silbenketten mit deinen gewählten Bausteinen.';
  $('word-selection-error').className=needsWords?'font-error':'level-help';
  $('word-selection-error').setAttribute('role',needsWords?'alert':'status');
  $('start-button').disabled=empty||(unavailable&&needsWords);
  $('word-help').hidden=!words.length;
  $('word-help').textContent=`${texts.sentences} passende Sätze · ${texts.stories} kleine Geschichten. Bilder werden nicht als gelesene Silben gezählt.`;
  const fallback='Wenn kein Text passt, üben wir passende Wörter; am Anfang auch kurze Silbenketten. Deine Auswahl bleibt verbindlich.';
  $('practice-mode-help').textContent=practiceMode==='sentences'
    ? `Kurze Sätze mit deinen ausgewählten Bausteinen. ${texts.sentences?'Jeder Satz wird einmal bestätigt.':fallback}`
    : practiceMode==='stories'
      ? `Kleine zusammenhängende Geschichten, Satz für Satz. ${texts.stories?'Der leise Hinweis zeigt, wo du gerade liest.':fallback}`
      : practiceMode==='words'?'Einzelne echte Wörter aus deiner Auswahl. Neue Buchstaben und Silben kommen weiterhin häufiger vor.'
      : practiceMode==='mixed'?'Echte Wörter und kurze Silbenketten, auch in höheren Stufen.'
      : texts.sentences?`Ab dem L-Kapitel kommen Sätze dazu, später kleine Geschichten. Neue Lerninhalte bleiben im Schwerpunkt. ${fallback}`
      : 'Die Übung wächst mit der Lernstufe: zuerst kurze Silben und Wörter, ab dem L-Kapitel passende Sätze und später kleine Geschichten.';
}
function renderWordCatalog(words) {
  const ordered=[...words].sort((a,b)=>wordCollator.compare(a.text,b.text));
  const texts = ordered.map(word => word.text);
  const label = texts.length === 1 ? '1 passendes Wort' : `${texts.length.toLocaleString('de-DE')} passende Wörter`;
  if ($('word-count-summary').textContent !== label) $('word-count-summary').textContent = label;
  $('word-count-limit').textContent = `${maximum===1?'bis zu 1 Silbe':`bis zu ${maximum} Silben`} pro Wort`;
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
  practiceMode=normalizeReadingMaterial(values.get('practice-mode'));
  try {localStorage.setItem('silbengenerator.practice-mode',practiceMode);}catch{/* Optional. */}
  readingFont = normalizeReadingFont(values.get('reading-font'));
  document.body.classList.toggle('cursive-reading', readingFont !== 'print');
  document.body.classList.toggle('la-reading', readingFont === 'la');
  document.body.classList.toggle('va-reading', readingFont === 'va');
  $('font-error').hidden = true;
  const plan=practicePlan(selection.levelId,maximum,practiceMode);
  const wordLimit=`Bis zu ${maximum} ${maximum===1?'Silbe':'Silben'} pro Wort`;
  $('selection-summary').textContent=['sentences','stories','auto'].includes(practiceMode)
    ? `${wordLimit}. Sätze dürfen insgesamt länger sein; Bilder zählen nicht mit.`
    : plan.onlyWords?`${wordLimit} – kurze echte Wörter bleiben dabei.`
    : `${plan.chainMaximum===1?'Einzelne Silben':`Kurze Ketten mit ${getMinSyllables(plan.chainMaximum)} bis ${plan.chainMaximum} Silben`}. ${wordLimit}.`;
  refreshWordAvailability();
}
updateSelection();
const learningUi=new LearningUi({history:learningHistory,storage,getSyllables:()=>selection.syllables,onSynced:()=>{
  if(readingGenerator&&!game.hidden)readingGenerator.syllableWeights=Object.fromEntries(learningUi.summary(learningReader).syllables.map(row=>[row.syllable,row.weight]));
},onReaderChange:reader=>{
  profileId=reader;selection=readSelection(profileStorage());levelSelect.value=selection.levelId;renderSyllableChoices();updateSelection();
}});
form.addEventListener('change', () => {
  updateSelection();
  // Warm the local font while the parent is choosing; report failures on Start.
  void ensureReadingFont(document.fonts, readingFont).then(scheduleFit).catch(() => {});
});

const isTextCard=chain=>chain?.kind==='sentence'||chain?.kind==='story';
function fitChain() {
  if(game.hidden||!chainText.textContent)return;
  const style=getComputedStyle(chainButton);
  const width=chainButton.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  const height=chainButton.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
  if(isTextCard(currentChain)){
    let size=Math.max(32,Math.min(readingFont==='print'?92:100,width/3.2,height/2.5));
    chainText.style.fontSize=`${Math.floor(size)}px`;
    while(size>28&&(chainText.scrollWidth>width||chainText.scrollHeight>height)){
      size=Math.max(28,size-2);chainText.style.fontSize=`${Math.floor(size)}px`;
    }
    return;
  }
  let size=Math.max(16,Math.min(readingFont==='print'?320:400,height/readingHeightFactor(readingFont)));
  chainText.style.fontSize=`${size}px`;
  const measured=chainText.getBoundingClientRect(),scale=Math.min(1,width/measured.width,height/measured.height);
  if(scale<1)chainText.style.fontSize=`${Math.floor(size*scale)}px`;
}

function scheduleFit() {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(fitChain);
}

function historyRecordCount(chain){return isTextCard(chain)?chain.tokens.filter(token=>token.kind==='word').length:1;}
function showNextChain() {
  const chain=upcomingTasks.pop()||readingGenerator.next(maximum);
  if(learningTasks.length+historyRecordCount(chain)>2000){finishPractice();return false;}
  showChain(chain);return true;
}
function nextRewards(previous,total){return rewardMilestones(previous,total).filter(milestone=>!rewardedMilestones.has(milestone));}
function showChain(chain){
  taskInterrupted=false;currentChain=chain;
  const text=isTextCard(chain);
  chainText.dataset.kind=chain.kind||(chain.isWord?'word':'syllables');
  chainText.dataset.syllableCount=String(chain.count);
  chainButton.classList.toggle('text-card',text);
  renderReadingCard(chainText,chain,colorOption.checked,readingFont);
  chainButton.setAttribute('aria-label',`${chain.text}. Antippen für die nächste Aufgabe.`);
  $('reading-label').textContent=text?'In deinem Tempo. Bilder zählen nicht mit.':'Du kannst dir Zeit lassen.';
  $('story-progress').hidden=!chain.story;
  $('story-progress').textContent=chain.story?`${chain.story.title} · ${chain.story.index} von ${chain.story.total}`:'';
  $('back-button').disabled=completedTasks.length===0;
  const preview=videoRewardEnabled&&nextRewards(session.count,session.count+chain.count).length>0;
  $('reward-preview').hidden=!preview;
  $('reading-area').classList.toggle('has-reward-preview',preview);
  fitChain();session.beginTask();updatePracticeHud();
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
  if(pendingFinish)return;
  if(!learningUi.reader){$('reader-error').hidden=false;form.querySelector('input[name="reader"]').focus();return;}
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
  saveSelection(profileStorage(), selection);
  session.start();
  learningStarted=new Date().toISOString();learningReader=learningUi.reader;learningLevel=selection.levelId;learningMode=['sentences','stories'].includes(practiceMode)?'words':practiceMode;learningTasks.length=0;
  completedTasks.length=0;upcomingTasks.length=0;rewardedMilestones.clear();rewardQueue.length=0;
  if (document.hidden) session.pause();
  readingGenerator = new TextReadingGenerator({levelId: selection.levelId, syllables: selection.syllables,practiceMode,syllableWeights:learningUi.weights()});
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
  $('limit-badge').textContent = `${maximum===1?'1 Silbe':`Bis zu ${maximum} Silben`} pro Wort`;
  document.body.classList.add('game-mode');
  showNextChain();
  chainButton.focus({ preventScroll: true });
});

function updatePracticeHud() {
  const state=session.snapshot();
  const values={'completed-count':String(state.count),'completed-label':state.count===1?'Silbe gelesen':'Silben gelesen',
    'elapsed-time':formatPracticeTime(state.elapsedMs),'practice-speed':isTextCard(currentChain)?'Sätze ohne Tempowertung':formatReadingSpeed(state.syllablesPerMinute)};
  for(const [id,value] of Object.entries(values))$(id).textContent=value;
}
function playNextReward(){
  const milestone=rewardQueue.shift();
  session.pause();reward.stop();
  if(!videoReward.show(milestone,{muted:!reward.enabled}))continueReading();
}
function advanceChain(){
  if(game.hidden||document.hidden||!session.active||session.since===null||videoReward.active||performance.now()-lastAdvance<220)return;
  const text=isTextCard(currentChain),parts=text?currentChain.tokens.filter(token=>token.kind==='word'):[currentChain];
  if(learningTasks.length+parts.length>2000){finishPractice();return;}
  lastAdvance=performance.now();
  const previous=session.count;session.complete(currentChain.count,{timed:!text});
  const elapsedMs=Math.min(86400000,Math.max(0,Math.round(session.tasks.at(-1)?.elapsedMs||0)));
  for(const part of parts)learningTasks.push({syllables:part.syllables.map(syllable=>syllable.toLowerCase()),
    elapsedMs:text?0:elapsedMs,timed:!text&&!taskInterrupted&&elapsedMs>=200&&elapsedMs<=10000,source:'manual'});
  completedTasks.push({chain:currentChain,records:parts.length});
  const milestones=videoRewardEnabled?nextRewards(previous,session.count):[];
  for(const milestone of milestones){rewardedMilestones.add(milestone);rewardQueue.push(milestone);}
  if(rewardQueue.length){$('reward-preview').hidden=true;playNextReward();}
  else{reward.play();showNextChain();}
  updatePracticeHud();
}
chainButton.addEventListener('click',advanceChain);
$('back-button').addEventListener('click',()=>{
  if(game.hidden||document.hidden||videoReward.active||!completedTasks.length||performance.now()-lastBack<220)return;
  if(!session.undo())return;
  const previous=completedTasks.pop();learningTasks.splice(-previous.records,previous.records);
  lastBack=performance.now();lastAdvance=lastBack;reward.stop();
  upcomingTasks.push(currentChain);showChain(previous.chain);
  updatePracticeHud();chainButton.focus({preventScroll:true});
});
function continueReading(){
  if(game.hidden||!session.active)return;
  if(rewardQueue.length){playNextReward();return;}
  if(!showNextChain())return;
  if(!document.hidden)session.resume();
  lastAdvance=performance.now();updatePracticeHud();chainButton.focus({preventScroll:true});
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { taskInterrupted=true;session.pause(); reward.stop();videoReward.suspend(); }
  else if (!game.hidden) {if(videoReward.active)videoReward.resume();else{session.resume();}}
  else void learningUi.sync.run();
  updatePracticeHud();
});
window.addEventListener('pagehide', () => { taskInterrupted=true;session.pause(); reward.stop();videoReward.suspend(); });
window.addEventListener('pageshow', () => { if (!game.hidden && !document.hidden) {if(videoReward.active)videoReward.resume();else{session.resume();}} });
function finishPractice(){
  if(game.hidden||pendingFinish)return;
  session.stop(); reward.stop(); clearInterval(clockInterval); clockInterval = null;
  videoReward.cancel();rewardQueue.length=0;
  $('practice-count').hidden = true; $('practice-clock').hidden = true;
  game.hidden = true;
  setup.hidden = false;
  $('settings-button').hidden = true;
  $('calm-badge').hidden = false;
  $('app-footer').hidden = false;
  document.body.classList.remove('game-mode');
  if(learningTasks.length){
    pendingFinish=buildSession({reader:learningReader,startedAt:learningStarted,finishedAt:new Date().toISOString(),levelId:learningLevel,practiceMode:learningMode,tasks:learningTasks});
    if(!pendingFinish){$('learning-status').textContent='Die Übung konnte nicht zusammengefasst werden. Die App bitte geöffnet lassen.';return;}
    $('finish-reader').value=learningReader;
    $('finish-summary').textContent=`${session.count} ${session.count===1?'Silbe':'Silben'} geschafft.`;
    $('finish-error').hidden=true;$('finish-dialog').showModal();
  }else{learningUi.render();void learningUi.sync.run();levelSelect.focus({preventScroll:true});}
}
function closeFinishedPractice(){
  pendingFinish=null;
  learningTasks.length=0;
  completedTasks.length=0;
  upcomingTasks.length=0;
  session.reset();
  $('finish-dialog').close();
}
function discardFinishedPractice(){
  if(!pendingFinish)return;
  closeFinishedPractice();
  $('learning-status').textContent='Diese Runde wurde nicht gespeichert.';
  levelSelect.focus({preventScroll:true});
}
function saveFinishedPractice(){
  if(!pendingFinish)return;
  const data={...pendingFinish,reader:$('finish-reader').value};
  const result=learningHistory.save(data,{upload:true});
  if(!result?.ok){$('finish-error').textContent='Speichern hat nicht geklappt. Bitte Speicherplatz prüfen. Deine Übung bleibt geöffnet; du kannst es erneut versuchen.';$('finish-error').hidden=false;return;}
  closeFinishedPractice();
  if(learningUi.reader!==data.reader){const input=form.querySelector(`input[name="reader"][value="${data.reader}"]`);input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));}
  learningUi.saved();levelSelect.focus({preventScroll:true});
}
$('settings-button').addEventListener('click',finishPractice);
$('finish-button').addEventListener('click',finishPractice);
$('finish-save').addEventListener('click',saveFinishedPractice);
$('finish-discard').addEventListener('click',discardFinishedPractice);
// A dismiss gesture is neither consent to save nor a decision to discard.
$('finish-dialog').addEventListener('cancel',event=>event.preventDefault());
setInterval(()=>{if(game.hidden&&!document.hidden)void learningUi.sync.run();},45000);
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
