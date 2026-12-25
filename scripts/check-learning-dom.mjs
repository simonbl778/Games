// Actual application integration; microphone and WiFi are deterministic stand-ins.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(resolve(process.argv[2])).href);
const game=resolve(process.argv[3]||'docs/silbengenerator');
const {LearningHistory,validateSession,buildSession}=await import(pathToFileURL(resolve(game,'learning-history.js')).href);
const dom=new JSDOM(readFileSync(resolve(game,'index.html'),'utf8'),{url:'https://learning.invalid/silbengenerator/',pretendToBeVisual:true});
const {window}=dom,{document}=window,$=id=>document.getElementById(id);let now=0,hidden=false,wifi=false,remote=[],sent=[];
document.fonts={async load(){return[{}];},addEventListener(){}};
Object.defineProperty(document,'hidden',{get:()=>hidden,configurable:true});
window.matchMedia=()=>({matches:false});window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};
window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
window.HTMLMediaElement.prototype.play=()=>Promise.resolve();window.HTMLMediaElement.prototype.pause=()=>{};window.HTMLMediaElement.prototype.load=()=>{};
Object.defineProperties(window.HTMLElement.prototype,{clientWidth:{get:()=>1000},clientHeight:{get:()=>400}});
window.HTMLElement.prototype.getBoundingClientRect=()=>({width:200,height:120});
const emit=detail=>window.dispatchEvent(new window.CustomEvent('silben-sync',{detail}));
window.SilbenSync={status(token){emit({token,type:'status',configured:true});},sync(token,json){
 const body=JSON.parse(json);if(!wifi){emit({token,type:'error',code:'wifi-required'});return;}
 sent.push(...body.sessions);remote=[...new Map([...remote,...body.sessions].map(s=>[s.id,s])).values()];
 emit({token,type:'result',configured:true,result:{serverId:'test-pi',sessions:remote,accepted:body.sessions.map(s=>s.id)}});
}};
window.localStorage.setItem('silbengenerator.reading-material.version','1');window.localStorage.setItem('silbengenerator.practice-mode','words');window.localStorage.setItem('silbengenerator.maximum','2');
window.localStorage.setItem('silbengenerator.selection',JSON.stringify({levelId:'a04',syllables:['ma'],version:3}));
// Old explicit local-only history keeps its original privacy decision. New UI
// rounds always queue, so this earlier record must be seeded through the store.
const finishedYesterday=new Date();finishedYesterday.setDate(finishedYesterday.getDate()-1);
const historical=buildSession({reader:'luis',id:'00000000-0000-4000-8000-000000000010',
 startedAt:new Date(finishedYesterday.getTime()-1000).toISOString(),finishedAt:finishedYesterday.toISOString(),
 levelId:'a04',practiceMode:'words',tasks:[{syllables:['mi'],elapsedMs:1000,timed:true,source:'manual'}]});
assert.ok(historical);assert.equal(new LearningHistory({storage:window.localStorage}).save(historical,{upload:false}).ok,true);
const originals=new Map();for(const [name,value] of Object.entries({window,document,navigator:window.navigator,FormData:window.FormData,getComputedStyle:window.getComputedStyle.bind(window),matchMedia:window.matchMedia,requestAnimationFrame:window.requestAnimationFrame,cancelAnimationFrame:window.cancelAnimationFrame,screen:{orientation:{}},localStorage:window.localStorage,performance:{now:()=>now},setInterval:()=>1,clearInterval:()=>{}})){originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
try{
 await import(pathToFileURL(resolve(game,'app.js')).href+'?learning-integration');await flush();
 assert.deepEqual([...$('finish-dialog').querySelectorAll('button')].map(button=>button.id),['finish-save','finish-discard']);
 assert.equal($('finish-save').textContent.trim(),'Speichern');assert.equal($('finish-discard').textContent.trim(),'Nicht speichern');
 assert.equal($('finish-local'),null);assert.equal($('finish-upload'),null);
 $('setup-form').dispatchEvent(new window.Event('submit',{cancelable:true}));await flush();assert.equal($('game-screen').hidden,true,'Reader is mandatory before starting.');
 const choose=reader=>{const radio=document.querySelector(`input[name="reader"][value="${reader}"]`);radio.checked=true;radio.dispatchEvent(new window.Event('change',{bubbles:true}));};
 const start=async()=>{$('reward-sound').checked=false;$('reward-video-enabled').checked=false;$('setup-form').dispatchEvent(new window.Event('submit',{cancelable:true}));await flush();assert.equal($('game-screen').hidden,false);};
 const next=ms=>{now+=ms;$('chain-button').click();};
 choose('luis');await start();
 next(500);now+=250;$('back-button').click();next(1000);
 for(let i=1;i<50;i++)next(i===1?15000:500);
 next(600);hidden=true;document.dispatchEvent(new window.Event('visibilitychange'));now+=30000;hidden=false;document.dispatchEvent(new window.Event('visibilitychange'));next(700);
 $('finish-button').click();assert.equal($('finish-dialog').open,true);assert.match($('finish-summary').textContent,/104 Silben/);
 assert.equal(new LearningHistory({storage:window.localStorage}).list('luis').length,1,'A round is stored only when saved.');
 $('finish-save').click();$('finish-save').click();await flush();
 let history=new LearningHistory({storage:window.localStorage});const luis=history.list('luis').find(item=>item.id!==historical.id);
 assert.equal(history.list('luis').length,2);assert.equal(luis.tasks.length,52);assert.equal(luis.tasks.filter(t=>!t.timed).length,2,'Long task and background interruption excluded from speed.');
 assert.deepEqual(history.pending().map(item=>item.id),[luis.id]);assert.equal(sent.length,0,'Offline rounds wait on this phone.');
 assert.equal($('finish-dialog').open,false);assert.equal($('pi-settings').open,false,'Finishing offline must not open Raspberry settings.');
 assert.match($('learning-status').textContent,/gespeichert.*vorgemerkt/);
 assert.match($('learning-today').textContent,/104 Silben.*1 Stern/);$('statistics-button').click();assert.match($('statistics-total').textContent,/1 Lesestern/);
 assert.match($('statistics-total').textContent,/2 Lesetage/);
 const sameMonth=finishedYesterday.getMonth()===new Date().getMonth()&&finishedYesterday.getFullYear()===new Date().getFullYear();
 assert.equal(document.querySelectorAll('.calendar-stars').length,sameMonth?2:1,'Calendar keeps historical practice in its own month.');
 assert.match($('syllable-statistics-rows').textContent,/ma104/);$('statistics-close').click();
 // Preserve upstream's explicit trial-round discard and undecided Escape.
 const stored=()=>window.localStorage.getItem('silbengenerator.learning-history.v1');
 const before=stored(),preferences=()=>[...Array(window.localStorage.length)].map((_,index)=>window.localStorage.key(index))
   .filter(key=>key!=='silbengenerator.learning-history.v1').sort().map(key=>[key,window.localStorage.getItem(key)]);
 await start();for(let index=0;index<50;index++)next(600);$('finish-button').click();
 assert.match($('finish-summary').textContent,/100 Silben/);const beforeDiscardPreferences=preferences();
 $('finish-reader').value='viola';
 const cancel=new window.Event('cancel',{cancelable:true});$('finish-dialog').dispatchEvent(cancel);
 assert.ok(cancel.defaultPrevented&&$('finish-dialog').open);
 assert.equal(stored(),before,'Escape cannot save or discard a round implicitly.');
 assert.deepEqual(preferences(),beforeDiscardPreferences);
 $('finish-discard').click();$('finish-discard').click();await flush();
 assert.equal($('finish-dialog').open,false);assert.equal($('setup-screen').hidden,false);
 assert.match($('learning-status').textContent,/nicht gespeichert/);assert.match($('learning-today').textContent,/104 Silben.*1 Stern/);
 assert.equal(window.localStorage.getItem('silbengenerator.reader'),'luis');assert.equal(stored(),before);
 assert.deepEqual(preferences(),beforeDiscardPreferences);assert.equal(sent.length,0);
 $('finish-save').click();assert.equal(stored(),before,'A late save cannot revive a discarded round.');
 // A failed save can still be abandoned when the device storage is full.
 await start();next(700);$('settings-button').click();assert.equal($('finish-reader').value,'luis');
 const setItem=window.Storage.prototype.setItem,beforeFailedDiscardPreferences=preferences();
 window.Storage.prototype.setItem=()=>{throw new Error('full');};
 try{
  $('finish-save').click();assert.ok($('finish-dialog').open&&!$('finish-error').hidden);
  assert.equal(stored(),before);$('finish-discard').click();
 }finally{window.Storage.prototype.setItem=setItem;}
 assert.equal($('finish-dialog').open,false);assert.equal(stored(),before);assert.equal(sent.length,0);
 assert.deepEqual(preferences(),beforeFailedDiscardPreferences);
 choose('viola');await start();next(800);$('settings-button').click();assert.equal($('finish-reader').value,'viola');$('finish-save').click();await flush();await flush();
 history=new LearningHistory({storage:window.localStorage});const viola=history.list('viola')[0];
 assert.equal(history.list('viola').length,1);assert.equal(sent.length,0);assert.equal(history.pending().length,2);assert.equal(history.list('luis').length,2);
 assert.equal($('pi-settings').open,false);assert.equal($('sync-feedback').classList.contains('is-success'),false);
 assert.deepEqual(new LearningHistory({storage:window.localStorage}).pending().map(item=>item.id),[luis.id,viola.id],'Queued IDs survive reloading the store.');
 wifi=true;window.dispatchEvent(new window.Event('online'));await flush();await flush();
 history=new LearningHistory({storage:window.localStorage});assert.equal(history.pending().length,0);assert.equal(sent.length,2);
 assert.deepEqual(new Set(sent.map(item=>item.id)),new Set([luis.id,viola.id]));
 assert.equal(sent.find(item=>item.id===viola.id).tasks.length,1,'A following upload contains only its new round, no discarded scratch.');
 assert.equal($('pi-settings').open,false,'An automatic home-WLAN sync stays out of settings.');
 // Another phone's same-day work is merged exactly once and changes the stars.
 const other={...luis,id:'00000000-0000-4000-8000-000000000001',tasks:Array.from({length:48},()=>({...luis.tasks[0],syllables:['ma','ma']}))};assert.ok(validateSession(other));remote.push(other);
 $('pi-sync').click();await flush();await flush();$('pi-sync').click();await flush();await flush();
 choose('luis');assert.match($('learning-today').textContent,/200 Silben.*2 Sterne/);history=new LearningHistory({storage:window.localStorage});assert.equal(history.list('luis').length,3);
 assert.equal(sent.filter(item=>item.id===historical.id).length,0,'Remote sync must not authorize an old local-only session.');
 assert.equal(sent.filter(item=>item.id===luis.id).length,1);assert.equal(sent.filter(item=>item.id===viola.id).length,1);
 assert.ok(history.list().some(item=>item.id===historical.id));
 console.log('Actual app learning integration passed: required reader, undo, pause exclusion, one queued save, explicit discard, undecided Escape, discard after quota failure, automatic offline queue, historical local-only privacy, two profiles, shared deduplication, daily multi-stars and per-syllable statistics. WiFi is simulated.');
}finally{for(const[name,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}window.close();}
