// Actual application regression: completed rounds persist and queue offline.
// Native WLAN responses are simulated; no Pi, pairing code or microphone is used.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {JSDOM,VirtualConsole}=await import(pathToFileURL(resolve(process.argv[2])).href);
const game=resolve(process.argv[3]||'docs/silbengenerator');
const {LearningHistory,validateSession}=await import(pathToFileURL(resolve(game,'learning-history.js')).href);
const HISTORY_KEY='silbengenerator.learning-history.v1';
const originals=new Map(),windows=[],appErrors=[];
const RealDate=Date,base=RealDate.UTC(2026,6,15,12);let wallElapsed=0;
class TestDate extends RealDate{
  constructor(...args){super(...(args.length?args:[base+wallElapsed]));}
  static now(){return base+wallElapsed;}
}
const flush=async()=>{await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));};
const legacy={version:1,id:'00000000-0000-4000-8000-000000000001',reader:'luis',
  startedAt:'2026-07-13T10:00:00.000Z',finishedAt:'2026-07-13T10:01:00.000Z',day:'2026-07-13',
  levelId:'a04',practiceMode:'words',tasks:[{syllables:['ma','ma'],elapsedMs:1000,timed:true,source:'manual'}]};
assert.ok(validateSession(legacy));

// A persistent shared server stand-in: primary-key identity survives response loss.
const server={mode:'wifi-required',records:new Map(),calls:[],insertions:0,acknowledged:[],
  exchange(body){
    this.calls.push({mode:this.mode,body:structuredClone(body)});
    if(this.mode==='wifi-required'||this.mode==='unreachable')return{type:'error',code:this.mode};
    for(const value of body.sessions){
      assert.ok(validateSession(value),'The app sends only valid immutable sessions');
      const previous=this.records.get(value.id);
      if(previous)assert.deepEqual(value,previous,'A retry cannot change the completed session');
      else{this.records.set(value.id,structuredClone(value));this.insertions++;}
    }
    if(this.mode==='lost-response')return{type:'error',code:'unreachable'};
    const accepted=body.sessions.map(value=>value.id);this.acknowledged.push(...accepted);
    return{type:'result',configured:true,result:{serverId:'00000000-0000-4000-8000-999999999999',
      sessions:[...this.records.values()],accepted}};
  }
};

async function open(snapshot=null){
  const console=new VirtualConsole();console.on('jsdomError',error=>appErrors.push(error.message));
  const dom=new JSDOM(readFileSync(resolve(game,'index.html'),'utf8'),{url:'https://auto-queue.invalid/silbengenerator/',pretendToBeVisual:true,virtualConsole:console});
  const {window}=dom,{document}=window,$=id=>document.getElementById(id);windows.push(window);
  let now=0,hidden=false,nextTimer=0,quota=false;
  const timers=new Map(),intervals=[],scrolls=[],writes=[];
  document.fonts={async load(){return[{}];},addEventListener(){}};
  Object.defineProperty(document,'hidden',{get:()=>hidden,configurable:true});
  window.matchMedia=()=>({matches:false});window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};
  window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
  window.HTMLMediaElement.prototype.play=()=>Promise.resolve();window.HTMLMediaElement.prototype.pause=()=>{};window.HTMLMediaElement.prototype.load=()=>{};
  window.HTMLElement.prototype.scrollIntoView=function(){scrolls.push(this.id);};
  Object.defineProperties(window.HTMLElement.prototype,{clientWidth:{get:()=>1000},clientHeight:{get:()=>400}});
  window.HTMLElement.prototype.getBoundingClientRect=()=>({width:200,height:120});
  if(snapshot){
    for(const[key,value]of Object.entries(snapshot))window.localStorage.setItem(key,value);
  }else{
    window.localStorage.setItem('silbengenerator.reading-material.version','1');window.localStorage.setItem('silbengenerator.practice-mode','words');window.localStorage.setItem('silbengenerator.maximum','2');
    window.localStorage.setItem('silbengenerator.selection',JSON.stringify({levelId:'a04',syllables:['ma'],version:3}));
    window.localStorage.setItem(HISTORY_KEY,JSON.stringify({version:1,sessions:[legacy],pending:[]}));
  }
  const setItem=window.Storage.prototype.setItem;
  window.Storage.prototype.setItem=function(key,value){
    if(key===HISTORY_KEY){
      writes.push(JSON.parse(value));
      if(quota)throw new window.DOMException('Simulated full local storage','QuotaExceededError');
    }
    return setItem.call(this,key,value);
  };
  const emit=detail=>window.dispatchEvent(new window.CustomEvent('silben-sync',{detail}));
  window.SilbenSync={
    status(token){emit({token,type:'status',configured:true});},
    sync(token,json){emit({token,...server.exchange(JSON.parse(json))});}
  };
  const globals={window,document,navigator:window.navigator,FormData:window.FormData,getComputedStyle:window.getComputedStyle.bind(window),
    matchMedia:window.matchMedia,requestAnimationFrame:window.requestAnimationFrame,cancelAnimationFrame:window.cancelAnimationFrame,
    screen:{orientation:{}},localStorage:window.localStorage,performance:{now:()=>now},Date:TestDate,Event:window.Event,
    setTimeout:(callback,delay)=>{const id=++nextTimer;timers.set(id,{callback,delay});return id;},clearTimeout:id=>timers.delete(id),
    setInterval:(callback,delay)=>{intervals.push({callback,delay});return intervals.length;},clearInterval:()=>{}};
  for(const[name,value]of Object.entries(globals)){
    if(!originals.has(name))originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name));
    Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});
  }
  await import(pathToFileURL(resolve(game,'app.js')).href+'?auto-queue='+windows.length);await flush();
  const choose=reader=>{const radio=document.querySelector(`input[name="reader"][value="${reader}"]`);radio.checked=true;radio.dispatchEvent(new window.Event('change',{bubbles:true}));};
  const tick=milliseconds=>{now+=milliseconds;wallElapsed+=milliseconds;};
  const history=()=>new LearningHistory({storage:window.localStorage});
  return{window,document,$,scrolls,writes,intervals,history,choose,tick,
    quota:value=>{quota=value;},
    snapshot:()=>Object.fromEntries(Array.from({length:window.localStorage.length},(_,index)=>{
      const key=window.localStorage.key(index);return[key,window.localStorage.getItem(key)];})),
    async start(reader){
      if(reader)choose(reader);
      $('reward-sound').checked=false;$('reward-video-enabled').checked=false;
      $('setup-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await flush();
      assert.equal($('game-screen').hidden,false,'A new reader round starts through the actual form');
    },
    next(milliseconds=500){tick(milliseconds);$('chain-button').click();},
    finish(){ $('finish-button').click();assert.equal($('finish-dialog').open,true); },
    cancel(){return $('finish-dialog').dispatchEvent(new window.Event('cancel',{cancelable:true}));},
    hide(value){hidden=value;document.dispatchEvent(new window.Event('visibilitychange'));},
    close(){window.close();}
  };
}

function quiet(view){
  assert.equal(view.$('pi-settings').open,false,'Saving and automatic retries must not open Raspberry settings');
  assert.equal(view.scrolls.includes('sync-feedback'),false,'Automatic queue handling must not scroll to Raspberry feedback');
  assert.notEqual(view.document.activeElement.id,'sync-feedback');
}
function noFalseSuccess(view){
  assert.equal(view.$('sync-feedback').classList.contains('is-success'),false,'An offline queue is not an acknowledged sync');
  assert.doesNotMatch(view.$('sync-feedback-title').textContent,/Erfolgreich abgeglichen/);
}

try{
  const first=await open();
  assert.equal(first.$('finish-local'),null);assert.equal(first.$('finish-upload'),null);
  assert.equal(first.$('finish-dialog').querySelectorAll('button').length,2);
  assert.equal(first.$('finish-save').textContent.trim(),'Speichern');
  assert.equal(first.$('finish-discard').textContent.trim(),'Nicht speichern');
  assert.deepEqual(first.history().pending(),[],'An older explicit local-only record must not become queued at startup');
  await first.start('luis');first.next();first.next(600);first.tick(250);first.$('back-button').click();
  assert.equal(first.$('completed-count').textContent,'2','Undo removes the previous confirmed task');
  for(let index=0;index<49;index++)first.next();
  first.finish();assert.match(first.$('finish-summary').textContent,/100 Silben/);
  first.$('finish-reader').value='viola';
  const beforeDecision=first.window.localStorage.getItem(HISTORY_KEY);
  assert.equal(first.cancel(),false);await flush();
  assert.equal(first.$('finish-dialog').open,true,'Escape leaves the save/discard decision open');
  assert.equal(first.window.localStorage.getItem(HISTORY_KEY),beforeDecision);assert.deepEqual(first.history().pending(),[]);
  first.$('finish-save').click();first.$('finish-save').click();first.cancel();await flush();
  assert.equal(first.$('finish-dialog').open,false);
  let records=first.history().list('viola');assert.equal(records.length,1);assert.equal(records[0].tasks.length,50);
  assert.equal(first.history().list('luis').length,1,'Only the legacy record belongs to Luis after finish-reader correction');
  assert.equal(first.document.querySelector('input[name="reader"]:checked').value,'viola');
  assert.match(first.$('learning-today').textContent,/100 Silben.*1 Stern/,'The local star updates while away from home');
  assert.equal(first.history().pending().length,1);assert.deepEqual(first.history().pending().map(value=>value.id),[records[0].id]);
  noFalseSuccess(first);quiet(first);

  // Escape cannot make the decision; the one save option always queues.
  await first.start();first.next(800);first.finish();assert.equal(first.cancel(),false);await flush();
  assert.equal(first.$('finish-dialog').open,true);assert.equal(first.history().pending().length,1);
  first.$('finish-save').click();await flush();
  assert.equal(first.$('finish-dialog').open,false);assert.equal(first.history().list('viola').length,2);
  assert.equal(first.history().pending().length,2);assert.match(first.$('learning-today').textContent,/102 Silben.*1 Stern/);
  const queued=first.history().pending(),queuedIds=queued.map(value=>value.id).sort();
  assert.equal(new Set(queuedIds).size,2);noFalseSuccess(first);quiet(first);
  // The independent discard action changes neither saved data nor reader choice.
  await first.start();first.next(700);first.finish();first.$('finish-reader').value='luis';
  const beforeDiscard=first.window.localStorage.getItem(HISTORY_KEY),readerBeforeDiscard=first.window.localStorage.getItem('silbengenerator.reader');
  const callsBeforeDiscard=server.calls.length,starsBeforeDiscard=first.$('learning-today').textContent;
  first.$('finish-discard').click();await flush();
  assert.equal(first.$('finish-dialog').open,false);assert.equal(first.window.localStorage.getItem(HISTORY_KEY),beforeDiscard);
  assert.equal(first.window.localStorage.getItem('silbengenerator.reader'),readerBeforeDiscard);
  assert.equal(first.document.querySelector('input[name="reader"]:checked').value,'viola');
  assert.equal(first.$('learning-today').textContent,starsBeforeDiscard);assert.equal(first.history().pending().length,2);
  assert.ok(server.calls.slice(callsBeforeDiscard).every(call=>call.body.sessions.every(value=>queuedIds.includes(value.id))));
  const persisted=first.snapshot();first.close();

  // A genuinely new DOM storage instance reopens the serialized offline queue.
  server.mode='unreachable';const reopened=await open(persisted);
  assert.deepEqual(reopened.history().pending().map(value=>value.id).sort(),queuedIds);
  assert.deepEqual(reopened.history().list('viola'),queued);
  assert.match(reopened.$('learning-today').textContent,/102 Silben.*1 Stern/);noFalseSuccess(reopened);quiet(reopened);
  assert.deepEqual(server.calls.at(-1).body.sessions.map(value=>value.id).sort(),queuedIds);

  // The server commits, but the reply is lost. No ACK means the local queue stays.
  server.mode='lost-response';reopened.window.dispatchEvent(new reopened.window.Event('online'));await flush();
  assert.equal(server.records.size,2);assert.equal(server.insertions,2);
  assert.deepEqual(reopened.history().pending().map(value=>value.id).sort(),queuedIds);
  assert.match(reopened.$('learning-today').textContent,/102 Silben.*1 Stern/);noFalseSuccess(reopened);quiet(reopened);
  const lost=server.calls.at(-1).body.sessions;

  // Returning home and resuming the app retries those exact immutable IDs.
  server.mode='available';reopened.hide(true);reopened.hide(false);await flush();
  assert.deepEqual(server.calls.at(-1).body.sessions,lost);
  assert.equal(reopened.history().pending().length,0);assert.equal(server.records.size,2);assert.equal(server.insertions,2);
  assert.deepEqual(server.acknowledged.sort(),queuedIds,'The delivered ACK drains each queued record once');
  assert.equal(reopened.history().list().length,3);assert.match(reopened.$('learning-today').textContent,/102 Silben.*1 Stern/);
  assert.equal(reopened.$('sync-feedback').classList.contains('is-success'),true);quiet(reopened);
  reopened.$('pi-sync').click();await flush();
  assert.deepEqual(server.calls.at(-1).body.sessions,[],'An explicit later sync cannot resend acknowledged rounds');
  assert.equal(server.insertions,2);assert.equal(reopened.history().list('viola').length,2);
  assert.match(reopened.$('learning-today').textContent,/102 Silben.*1 Stern/);
  const afterHome=reopened.snapshot();reopened.close();

  // A failed local write still permits an explicit discard without any mutation.
  server.mode='wifi-required';const quota=await open(afterHome);await quota.start();quota.next(900);quota.finish();
  quota.$('finish-reader').value='luis';
  const before=quota.window.localStorage.getItem(HISTORY_KEY),failedAttempt=quota.writes.length;
  const readerBeforeFailure=quota.window.localStorage.getItem('silbengenerator.reader'),starsBeforeFailure=quota.$('learning-today').textContent;
  quota.quota(true);quota.$('finish-save').click();
  assert.equal(quota.$('finish-dialog').open,true);assert.equal(quota.$('finish-error').hidden,false);
  assert.equal(quota.window.localStorage.getItem(HISTORY_KEY),before);assert.equal(quota.history().pending().length,0);
  quota.cancel();assert.equal(quota.$('finish-dialog').open,true,'Cancel cannot discard a failed save');
  assert.equal(quota.window.localStorage.getItem(HISTORY_KEY),before);assert.equal(quota.writes.length,failedAttempt+1);
  const discardedId=quota.writes.at(-1).sessions.at(-1).id;
  quota.$('finish-discard').click();await flush();
  assert.equal(quota.$('finish-dialog').open,false);assert.equal(quota.window.localStorage.getItem(HISTORY_KEY),before);
  assert.equal(quota.window.localStorage.getItem('silbengenerator.reader'),readerBeforeFailure);
  assert.equal(quota.$('learning-today').textContent,starsBeforeFailure);assert.equal(quota.writes.length,failedAttempt+1);
  assert.equal(quota.history().pending().length,0);

  // A later round can retry its failed save without changing its new session ID.
  quota.quota(false);await quota.start();quota.next(900);quota.finish();
  const attempt=quota.writes.length;quota.quota(true);quota.$('finish-save').click();
  assert.equal(quota.$('finish-dialog').open,true);assert.equal(quota.$('finish-error').hidden,false);
  quota.cancel();assert.equal(quota.$('finish-dialog').open,true);assert.equal(quota.writes.length,attempt+1);
  quota.quota(false);quota.$('finish-save').click();quota.$('finish-save').click();await flush();
  assert.equal(quota.$('finish-dialog').open,false);assert.equal(quota.history().list('viola').length,3);
  assert.equal(quota.history().pending().length,1);assert.match(quota.$('learning-today').textContent,/104 Silben.*1 Stern/);
  const recovered=quota.history().pending()[0],proposals=quota.writes.slice(attempt).map(value=>value.sessions.at(-1).id);
  assert.equal(proposals.length,2);assert.ok(proposals.every(id=>id===recovered.id),'Storage retries retain the completed round ID');
  assert.notEqual(recovered.id,discardedId);assert.equal(quota.history().list().some(value=>value.id===discardedId),false);
  noFalseSuccess(quota);quiet(quota);const finalSnapshot=quota.snapshot();quota.close();

  // Opening the app at home drains the recovered persisted record automatically.
  server.mode='available';const atHome=await open(finalSnapshot);
  assert.deepEqual(atHome.history().pending(),[]);assert.equal(atHome.history().list('viola').length,3);
  assert.equal(server.records.size,3);assert.equal(server.insertions,3);
  assert.equal(server.records.has(recovered.id),true);assert.match(atHome.$('learning-today').textContent,/104 Silben.*1 Stern/);
  assert.equal(atHome.$('sync-feedback').classList.contains('is-success'),true);quiet(atHome);
  assert.ok(server.calls.every(call=>call.body.sessions.every(value=>value.id!==legacy.id)),
    'No sync attempt may include a historical explicit local-only round');
  assert.ok(server.calls.every(call=>call.body.sessions.every(value=>value.id!==discardedId)),
    'A failed-save round explicitly discarded later must never enter an upload');
  assert.equal(atHome.history().list('luis').length,1);assert.deepEqual(atHome.history().list('luis')[0],legacy);
  assert.deepEqual(appErrors,[],'No uncaught actual-app event handler errors');
  console.log('Auto-queue DOM passed: one save option queues future rounds offline, Escape leaves the decision open, discard never persists or queues even after quota failure, reader correction/undo survive, reopened queues retry idempotently at home, and historical local-only rounds never upload. Native WLAN is simulated.');
}finally{
  for(const window of windows)window.close();
  for(const[name,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
}
