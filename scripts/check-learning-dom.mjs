// Actual application integration; microphone and WiFi are deterministic stand-ins.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(resolve(process.argv[2])).href);
const game=resolve(process.argv[3]||'docs/silbengenerator');
const {LearningHistory,validateSession}=await import(pathToFileURL(resolve(game,'learning-history.js')).href);
const dom=new JSDOM(readFileSync(resolve(game,'index.html'),'utf8'),{url:'https://learning.invalid/silbengenerator/',pretendToBeVisual:true});
const {window}=dom,{document}=window,$=id=>document.getElementById(id);let now=0,hidden=false,remote=[],sent=[];
document.fonts={async load(){return[{}];},addEventListener(){}};
Object.defineProperty(document,'hidden',{get:()=>hidden,configurable:true});
window.matchMedia=()=>({matches:false});window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};
window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
window.HTMLMediaElement.prototype.play=()=>Promise.resolve();window.HTMLMediaElement.prototype.pause=()=>{};window.HTMLMediaElement.prototype.load=()=>{};
Object.defineProperties(window.HTMLElement.prototype,{clientWidth:{get:()=>1000},clientHeight:{get:()=>400}});
window.HTMLElement.prototype.getBoundingClientRect=()=>({width:200,height:120});
const emit=detail=>window.dispatchEvent(new window.CustomEvent('silben-sync',{detail}));
window.SilbenSync={status(token){emit({token,type:'status',configured:true});},sync(token,json){const body=JSON.parse(json);sent.push(...body.sessions);remote=[...new Map([...remote,...body.sessions].map(s=>[s.id,s])).values()];emit({token,type:'result',configured:true,result:{serverId:'test-pi',sessions:remote,accepted:body.sessions.map(s=>s.id)}});}};
window.localStorage.setItem('silbengenerator.practice-mode','words');window.localStorage.setItem('silbengenerator.maximum','2');
window.localStorage.setItem('silbengenerator.selection',JSON.stringify({levelId:'a04',syllables:['ma'],version:3}));
const originals=new Map();for(const [name,value] of Object.entries({window,document,navigator:window.navigator,FormData:window.FormData,getComputedStyle:window.getComputedStyle.bind(window),matchMedia:window.matchMedia,requestAnimationFrame:window.requestAnimationFrame,cancelAnimationFrame:window.cancelAnimationFrame,screen:{orientation:{}},localStorage:window.localStorage,performance:{now:()=>now},setInterval:()=>1,clearInterval:()=>{}})){originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
try{
 await import(pathToFileURL(resolve(game,'app.js')).href+'?learning-integration');await flush();
 $('setup-form').dispatchEvent(new window.Event('submit',{cancelable:true}));await flush();assert.equal($('game-screen').hidden,true,'Reader is mandatory before starting.');
 const choose=reader=>{const radio=document.querySelector(`input[name="reader"][value="${reader}"]`);radio.checked=true;radio.dispatchEvent(new window.Event('change',{bubbles:true}));};
 const start=async()=>{$('reward-sound').checked=false;$('reward-video-enabled').checked=false;$('setup-form').dispatchEvent(new window.Event('submit',{cancelable:true}));await flush();assert.equal($('game-screen').hidden,false);};
 const next=ms=>{now+=ms;$('chain-button').click();};
 choose('luis');await start();
 next(500);now+=250;$('back-button').click();next(1000);
 for(let i=1;i<50;i++)next(i===1?15000:500);
 next(600);hidden=true;document.dispatchEvent(new window.Event('visibilitychange'));now+=30000;hidden=false;document.dispatchEvent(new window.Event('visibilitychange'));next(700);
 $('finish-button').click();assert.equal($('finish-dialog').open,true);assert.match($('finish-summary').textContent,/104 Silben/);assert.equal(sent.length,0,'Finish cannot send before consent.');$('finish-local').click();await flush();
 let history=new LearningHistory({storage:window.localStorage});const luis=history.list('luis');assert.equal(luis.length,1);assert.equal(luis[0].tasks.length,52);assert.equal(luis[0].tasks.filter(t=>!t.timed).length,2,'Long task and background interruption excluded from speed.');assert.equal(history.pending().length,0);assert.equal(sent.length,0,'Local-only practice is never uploaded.');
 assert.match($('learning-today').textContent,/104 Silben.*1 Stern/);$('statistics-button').click();assert.match($('statistics-total').textContent,/1 Lesestern/);assert.equal(document.querySelectorAll('.calendar-stars').length,1);assert.match($('syllable-statistics-rows').textContent,/ma104/);$('statistics-close').click();
 // Finishing without saving must leave the previous history and reader intact.
 const stored=()=>window.localStorage.getItem('silbengenerator.learning-history.v1');
 const before=stored();
 await start();for(let i=0;i<50;i++)next(600);$('finish-button').click();
 assert.match($('finish-summary').textContent,/100 Silben/);
 $('finish-reader').value='viola';
 const cancel=new window.Event('cancel',{cancelable:true});
 $('finish-dialog').dispatchEvent(cancel);
 assert.ok(cancel.defaultPrevented&&$('finish-dialog').open);
 assert.equal(stored(),before,'Escape cannot save a round implicitly.');
 $('finish-discard').click();await flush();
 assert.equal($('finish-dialog').open,false);
 assert.equal($('setup-screen').hidden,false);
 assert.match($('learning-status').textContent,/nicht gespeichert/);
 assert.match($('learning-today').textContent,/104 Silben.*1 Stern/);
 assert.equal(window.localStorage.getItem('silbengenerator.reader'),'luis');
 assert.equal(stored(),before);assert.equal(sent.length,0);
 $('finish-upload').click();$('finish-local').click();
 assert.equal(stored(),before,'Discarded rounds cannot be saved by a late click.');
 // A failed save can also be abandoned, even when local storage is full.
 await start();next(700);$('settings-button').click();
 assert.equal($('finish-reader').value,'luis');
 const setItem=window.Storage.prototype.setItem;
 window.Storage.prototype.setItem=()=>{throw new Error('full');};
 try{
   $('finish-upload').click();assert.ok($('finish-dialog').open&&!$('finish-error').hidden);
   $('finish-discard').click();
 }finally{window.Storage.prototype.setItem=setItem;}
 assert.equal($('finish-dialog').open,false);assert.equal(stored(),before);assert.equal(sent.length,0);
 choose('viola');await start();next(800);$('settings-button').click();assert.equal($('finish-reader').value,'viola');$('finish-upload').click();await flush();await flush();
 assert.equal(sent[0].tasks.length,1,'A following upload contains only the new round.');
 history=new LearningHistory({storage:window.localStorage});assert.equal(history.list('viola').length,1);assert.equal(sent.length,1);assert.equal(sent[0].reader,'viola');assert.equal(history.pending().length,0);assert.equal(history.list('luis').length,1);
 // Another phone's same-day work is merged exactly once and changes the stars.
 const other={...luis[0],id:'00000000-0000-4000-8000-000000000001',tasks:Array.from({length:48},()=>({...luis[0].tasks[0],syllables:['ma','ma']}))};assert.ok(validateSession(other));remote.push(other);
 $('pi-sync').click();await flush();await flush();$('pi-sync').click();await flush();await flush();
 choose('luis');assert.match($('learning-today').textContent,/200 Silben.*2 Sterne/);history=new LearningHistory({storage:window.localStorage});assert.equal(history.list('luis').length,2);assert.equal(sent.filter(s=>s.reader==='luis').length,0,'Remote sync must not authorize the local-only Luis session.');
 console.log('Actual app learning integration passed: required reader, undo, pause exclusion, explicit save, discard, storage failure, two profiles, shared deduplication, daily multi-stars and per-syllable statistics. WiFi is simulated.');
}finally{for(const[name,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}window.close();}
