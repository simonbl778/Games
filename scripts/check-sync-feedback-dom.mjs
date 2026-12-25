// Actual HTML and app integration. Native WiFi and timeouts are deterministic stand-ins.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(resolve(process.argv[2])).href);
const game=resolve(process.argv[3]||'docs/silbengenerator');
const {LearningHistory}=await import(pathToFileURL(resolve(game,'learning-history.js')).href);
const originals=new Map(),windows=[];
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const session=index=>({version:1,id:`00000000-0000-4000-8000-${String(index).padStart(12,'0')}`,
  reader:'luis',startedAt:'2026-03-01T10:00:00.000Z',finishedAt:'2026-03-01T10:01:00.000Z',day:'2026-03-01',
  levelId:'a04',practiceMode:'words',tasks:[{syllables:['ma','ma'],elapsedMs:1200,timed:true,source:'manual'}]});

async function open({native=true,configured=false,sessions=[],pending=sessions.map(value=>value.id),stamp=null}={}){
  const dom=new JSDOM(readFileSync(resolve(game,'index.html'),'utf8'),{url:'https://sync-feedback.invalid/',pretendToBeVisual:true});
  const {window}=dom,{document}=window,$=id=>document.getElementById(id);windows.push(window);
  const style=document.createElement('style');style.textContent=readFileSync(resolve(game,'styles.css'),'utf8');document.head.append(style);
  document.fonts={async load(){return[{}];},addEventListener(){}};
  window.matchMedia=()=>({matches:false});window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};
  window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
  window.HTMLMediaElement.prototype.play=()=>Promise.resolve();window.HTMLMediaElement.prototype.pause=()=>{};window.HTMLMediaElement.prototype.load=()=>{};
  const scrolls=[];window.HTMLElement.prototype.scrollIntoView=function(){scrolls.push(this.id);};
  Object.defineProperties(window.HTMLElement.prototype,{clientWidth:{get:()=>1000},clientHeight:{get:()=>400}});
  window.HTMLElement.prototype.getBoundingClientRect=()=>({width:200,height:120});
  window.localStorage.setItem('silbengenerator.reading-material.version','1');window.localStorage.setItem('silbengenerator.practice-mode','words');window.localStorage.setItem('silbengenerator.reader','luis');
  window.localStorage.setItem('silbengenerator.maximum','2');
  window.localStorage.setItem('silbengenerator.selection',JSON.stringify({levelId:'a04',syllables:['ma'],version:3}));
  window.localStorage.setItem('silbengenerator.learning-history.v1',JSON.stringify({version:1,sessions,pending}));
  if(stamp)window.localStorage.setItem('silbengenerator.sync-success.v1',stamp);
  const calls=[],intervals=[],timers=new Map();let sequence=0;
  const emit=detail=>window.dispatchEvent(new window.CustomEvent('silben-sync',{detail}));
  if(native)window.SilbenSync={
    status(token){emit({token,type:'status',configured});},
    configure(token,value){calls.push({method:'configure',token,value});},
    clear(token){calls.push({method:'clear',token});},
    sync(token,value){calls.push({method:'sync',token,body:JSON.parse(value)});}
  };
  const globals={window,document,navigator:window.navigator,FormData:window.FormData,getComputedStyle:window.getComputedStyle.bind(window),
    matchMedia:window.matchMedia,requestAnimationFrame:window.requestAnimationFrame,cancelAnimationFrame:window.cancelAnimationFrame,
    screen:{orientation:{}},localStorage:window.localStorage,performance:{now:()=>0},
    setTimeout:(callback,delay)=>{const id=++sequence;timers.set(id,{callback,delay});return id;},clearTimeout:id=>timers.delete(id),
    setInterval:(callback,delay)=>{intervals.push({callback,delay});return intervals.length;},clearInterval:()=>{}};
  for(const[name,value]of Object.entries(globals)){
    if(!originals.has(name))originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name));
    Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});
  }
  await import(pathToFileURL(resolve(game,'app.js')).href+'?sync-feedback='+windows.length);await flush();
  const last=method=>calls.filter(call=>call.method===method).at(-1);
  const reply=(call,detail)=>emit({token:call.token,...detail});
  const result=(call,remote=call.body.sessions)=>reply(call,{type:'result',configured:true,
    result:{serverId:'00000000-0000-4000-8000-999999999999',sessions:remote,accepted:call.body.sessions.map(value=>value.id)}});
  return{window,document,$,calls,scrolls,intervals,last,reply,result,
    history:()=>new LearningHistory({storage:window.localStorage}),timers};
}

try{
  const browser=await open({native:false});
  assert.match(browser.$('sync-feedback-title').textContent,/Nur in der Android-App verfügbar/);
  assert.match(browser.$('sync-status').textContent,/Android-App \(APK\).*Browser.*Web-App/);
  assert.match(browser.$('sync-badge').textContent,/Android-App/);
  for(const id of ['pi-code','pi-connect','pi-sync','pi-disconnect'])assert.equal(browser.$(id).disabled,true,id);
  assert.ok(browser.$('pi-connect').parentElement.compareDocumentPosition(browser.$('sync-feedback'))&browser.window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(browser.window.getComputedStyle(browser.$('sync-feedback')).fontSize,'14px');
  assert.match(browser.$('pi-code-help').textContent,/gesamten Code einschließlich SILBEN1:/);
  assert.equal(browser.scrolls.length,0);assert.equal(browser.$('pi-settings').open,false);

  const manual=await open({sessions:[session(1)]}),code='SILBEN1:example-for-local-test';
  manual.$('pi-settings').open=true;manual.$('pi-code').value=code;manual.$('pi-connect').click();
  assert.equal(manual.$('pi-connect').disabled,true);assert.equal(manual.$('pi-code').disabled,true);
  assert.match(manual.$('sync-feedback-title').textContent,/Code|Verbindungscode/);
  manual.reply(manual.last('configure'),{type:'configured',configured:true});await flush();
  assert.equal(manual.$('pi-code').value,'','Only an accepted code clears the input');
  assert.match(manual.$('sync-feedback-title').textContent,/Abgleich läuft/);
  assert.equal(manual.$('sync-feedback').classList.contains('is-success'),false,'Code storage is not a network confirmation');
  assert.match(manual.$('sync-last-success').textContent,/Noch kein erfolgreicher/);
  manual.reply(manual.last('sync'),{type:'error',code:'unreachable'});await flush();
  assert.match(manual.$('sync-feedback-title').textContent,/! Abgleich fehlgeschlagen/);
  assert.equal(manual.$('sync-feedback').getAttribute('role'),'alert');
  assert.equal(manual.$('sync-feedback').classList.contains('is-error'),true);
  assert.match(manual.$('sync-status').textContent,/nicht erreichbar.*Silbenserver/);
  assert.match(manual.$('sync-pending').textContent,/1 vorgemerkte Übung wartet/);
  assert.equal(manual.history().pending().length,1);
  assert.equal(manual.document.activeElement,manual.$('sync-feedback'));assert.deepEqual(manual.scrolls,['sync-feedback']);
  assert.equal(manual.$('sync-feedback').textContent.includes(code),false);

  manual.$('pi-sync').click();manual.result(manual.last('sync'));await flush();
  assert.equal(manual.$('sync-feedback').classList.contains('is-success'),true);
  assert.match(manual.$('sync-feedback-title').textContent,/✓ Erfolgreich abgeglichen/);
  assert.equal(manual.$('sync-feedback').getAttribute('role'),'status');
  assert.match(manual.$('sync-last-success').textContent,/Letzter erfolgreicher Abgleich: \d{2}\.\d{2}\.\d{4}.*\d{2}:\d{2}/);
  assert.equal(manual.history().pending().length,0);assert.equal(manual.scrolls.length,2);
  const stamp=manual.window.localStorage.getItem('silbengenerator.sync-success.v1');
  assert.ok(Number.isFinite(Date.parse(stamp)));assert.equal(manual.$('sync-last-success-summary').hidden,false);
  manual.$('pi-settings').open=false;assert.match(manual.$('sync-badge').textContent,/✓ Abgeglichen/);
  assert.notEqual(manual.window.getComputedStyle(manual.$('sync-last-success-summary')).display,'none');
  const priorText=manual.$('sync-last-success').textContent;
  manual.$('pi-settings').open=true;manual.$('pi-code').value='example-invalid-code';manual.$('pi-connect').click();
  manual.reply(manual.last('configure'),{type:'error',code:'pairing-invalid'});await flush();
  assert.equal(manual.$('pi-code').value,'example-invalid-code');assert.match(manual.$('sync-status').textContent,/SILBEN1:/);
  assert.equal(manual.$('sync-last-success').textContent,priorText,'An invalid new code retains historical success');
  assert.equal(manual.$('sync-feedback').classList.contains('is-success'),false);
  assert.equal(manual.window.localStorage.getItem('silbengenerator.learning-history.v1').includes(code),false);
  for(const [failure,help]of [['server-mismatch',/Server oder Zertifikat/],['invalid-data',/App und Silbenserver-Version/],
    ['storage',/freien Speicherplatz/],['wifi-required',/WLAN deines Raspberry/]]){
    manual.$('pi-sync').click();manual.reply(manual.last('sync'),{type:'error',code:failure});await flush();
    assert.match(manual.$('sync-feedback-title').textContent,/Abgleich fehlgeschlagen/);
    assert.match(manual.$('sync-status').textContent,help);assert.equal(manual.$('sync-feedback').getAttribute('role'),'alert');
    assert.equal(manual.$('sync-last-success').textContent,priorText);
  }

  const automatic=await open({configured:true,sessions:[session(2)],stamp});
  assert.match(automatic.$('sync-feedback-title').textContent,/Abgleich läuft/);
  automatic.reply(automatic.last('sync'),{type:'error',code:'wifi-required'});await flush();
  assert.match(automatic.$('sync-status').textContent,/WLAN deines Raspberry/);
  assert.equal(automatic.$('pi-settings').open,false);assert.equal(automatic.scrolls.length,0);
  assert.equal(automatic.window.localStorage.getItem('silbengenerator.sync-success.v1'),stamp);
  automatic.intervals.find(value=>value.delay===45000).callback();await flush();
  automatic.result(automatic.last('sync'));await flush();
  assert.equal(automatic.$('sync-feedback').classList.contains('is-success'),true);
  assert.equal(automatic.scrolls.length,0);assert.equal(automatic.$('pi-settings').open,false,'Automatic success never opens the panel');

  const batches=await open({configured:true,sessions:Array.from({length:201},(_,index)=>session(index+10))});
  const first=batches.last('sync');assert.equal(first.body.sessions.length,200);batches.result(first);await flush();
  assert.equal(batches.history().pending().length,1);assert.equal(batches.$('sync-feedback').classList.contains('is-success'),false);
  assert.match(batches.$('sync-pending').textContent,/1 vorgemerkte Übung wartet/);
  const second=batches.last('sync');assert.equal(second.body.sessions.length,1);
  batches.result(second,[...first.body.sessions,...second.body.sessions]);await flush();
  assert.equal(batches.$('sync-feedback').classList.contains('is-success'),true);assert.equal(batches.scrolls.length,0);

  const unconfirmed=await open();unconfirmed.$('pi-code').value=code;unconfirmed.$('pi-connect').click();
  unconfirmed.reply(unconfirmed.last('configure'),{type:'configured',configured:false});await flush();
  assert.equal(unconfirmed.$('pi-code').value,code);assert.equal(unconfirmed.$('sync-feedback').classList.contains('is-success'),false);
  assert.equal(unconfirmed.last('sync'),undefined);assert.match(unconfirmed.$('sync-feedback-title').textContent,/Noch kein Verbindungscode/);
  const reading=await open({configured:true});reading.$('game-screen').hidden=false;
  reading.reply(reading.last('sync'),{type:'error',code:'unreachable'});await flush();
  assert.equal(reading.scrolls.length,0);assert.equal(reading.$('pi-settings').open,false);
  const callsWhileReading=reading.calls.length;reading.intervals.find(value=>value.delay===45000).callback();
  assert.equal(reading.calls.length,callsWhileReading,'The periodic setup sync does not start while reading');
  console.log('Sync feedback DOM passed: code-only stays neutral, manual failures/success are revealed below controls, complete queue success is dated, automatic sync stays quiet, and unsupported browsers explain disabled controls. Native WiFi is simulated.');
}finally{
  for(const window of windows)window.close();
  for(const[name,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
}
