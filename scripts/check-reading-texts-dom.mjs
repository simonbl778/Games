// Actual application integration. Native video and WLAN are deterministic stand-ins.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(resolve(process.argv[2])).href);
const game=resolve(process.argv[3]||'docs/silbengenerator');
const {getLevel}=await import(pathToFileURL(resolve(game,'curriculum.js')).href);
const {LearningHistory,validateSession,aggregateHistory}=await import(pathToFileURL(resolve(game,'learning-history.js')).href);
const originals=new Map(),windows=[],originalRandom=Math.random;
const flush=async()=>{await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));};
async function open({mode='sentences',levelId='a08',maximum=2,font='print',marker=true,syllables,snapshot=null,video=false}={}){
 const dom=new JSDOM(readFileSync(resolve(game,'index.html'),'utf8'),{url:'https://texts.invalid/silbengenerator/',pretendToBeVisual:true});
 const {window}=dom,{document}=window,$=id=>document.getElementById(id);windows.push(window);let now=0,wifi=false,activeVideo=false;
 const videoCalls=[],sent=[],remote=new Map();
 const style=document.createElement('style');style.textContent=readFileSync(resolve(game,'styles.css'),'utf8');document.head.append(style);
 document.fonts={async load(){return[{}];},addEventListener(){}};
 Object.defineProperty(document,'hidden',{value:false,configurable:true});
 window.matchMedia=()=>({matches:false});window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};
 window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
 window.HTMLMediaElement.prototype.play=()=>Promise.resolve();window.HTMLMediaElement.prototype.pause=()=>{};window.HTMLMediaElement.prototype.load=()=>{};
 Object.defineProperties(window.HTMLElement.prototype,{clientWidth:{get:()=>1000},clientHeight:{get:()=>420}});
 window.HTMLElement.prototype.getBoundingClientRect=()=>({width:200,height:120});
 window.SilbenReward={play(token,muted,milestone){activeVideo=token;videoCalls.push(milestone);},pause(){},stop(token){if(token===activeVideo)activeVideo=false;}};
 const emit=detail=>window.dispatchEvent(new window.CustomEvent('silben-sync',{detail}));
 window.SilbenSync={status(token){emit({token,type:'status',configured:true});},sync(token,json){
  if(!wifi){emit({token,type:'error',code:'wifi-required'});return;}
  const sessions=JSON.parse(json).sessions;
  for(const session of sessions){assert.ok(validateSession(session));sent.push(session.id);remote.set(session.id,session);}
  emit({token,type:'result',result:{sessions:[...remote.values()],accepted:sessions.map(session=>session.id)}});
 }};
 if(snapshot)for(const[key,value]of Object.entries(snapshot))window.localStorage.setItem(key,value);
 else{
  window.localStorage.setItem('silbengenerator.reader','luis');window.localStorage.setItem('silbengenerator.practice-mode',mode);
  window.localStorage.setItem('silbengenerator.maximum',String(maximum));
  window.localStorage.setItem('silbengenerator.selection.luis',JSON.stringify({levelId,syllables:syllables||getLevel(levelId).syllables,version:4}));
  if(marker)window.localStorage.setItem('silbengenerator.reading-material.version','1');
 }
 const globals={window,document,navigator:window.navigator,FormData:window.FormData,getComputedStyle:window.getComputedStyle.bind(window),
  matchMedia:window.matchMedia,requestAnimationFrame:window.requestAnimationFrame,cancelAnimationFrame:window.cancelAnimationFrame,
  screen:{orientation:{}},localStorage:window.localStorage,performance:{now:()=>now},setInterval:()=>1,clearInterval:()=>{}};
 for(const[name,value]of Object.entries(globals)){
  if(!originals.has(name))originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name));
  Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});
 }
 await import(pathToFileURL(resolve(game,'app.js')).href+'?text-dom='+windows.length);await flush();
 document.querySelector(`[name="reading-font"][value="${font}"]`).checked=true;
 document.querySelector(`[name="reading-font"][value="${font}"]`).dispatchEvent(new window.Event('change',{bubbles:true}));
 const view={window,document,$,videoCalls,sent,
  history:()=>new LearningHistory({storage:window.localStorage}),
  snapshot:()=>Object.fromEntries(Array.from({length:window.localStorage.length},(_,index)=>{const key=window.localStorage.key(index);return[key,window.localStorage.getItem(key)];})),
  async start(){$('reward-sound').checked=false;$('reward-video-enabled').checked=video;$('setup-form').dispatchEvent(new window.Event('submit',{cancelable:true}));await flush();assert.equal($('game-screen').hidden,false);},
  next(ms=500){now+=ms;$('chain-button').click();},back(){now+=250;$('back-button').click();},
  endVideo(){window.dispatchEvent(new window.CustomEvent('silben-video',{detail:{token:activeVideo,state:'ended'}}));},
  get videoActive(){return !!activeVideo;},online(){wifi=true;window.dispatchEvent(new window.Event('online'));}
 };
 return view;
}
try{
 Math.random=()=>0;
 // Upgrade resets the old microphone-related word choice once, preserving chapter/max/subset.
 const migrated=await open({mode:'words',levelId:'a07',maximum:2,syllables:['ma'],marker:false});
 assert.equal(migrated.$('practice-mode').value,'auto');assert.equal(migrated.$('level-select').value,'a07');
 assert.equal(migrated.document.querySelector('[name="max-syllables"]:checked').value,'2');
 assert.deepEqual([...migrated.document.querySelectorAll('[name="known-syllable"]:checked')].map(input=>input.value),['ma']);
 assert.equal(migrated.window.localStorage.getItem('silbengenerator.reading-material.version'),'1');
 migrated.$('practice-mode').value='words';migrated.$('practice-mode').dispatchEvent(new migrated.window.Event('change',{bubbles:true}));
 const reopened=await open({snapshot:migrated.snapshot()});assert.equal(reopened.$('practice-mode').value,'words');
 assert.equal(reopened.$('auto-reading'),null);assert.equal(reopened.$('speech-diagnostics'),null);
 assert.deepEqual([...reopened.$('practice-mode').options].map(option=>option.value),['auto','words','sentences','stories','mixed']);

 // Max2 permits a longer whole sentence. One confirmation/undo is a whole card.
 const long=await open({syllables:['ma','malt','mit','ti','mo']});await long.start();
 for(let safety=0;Number(long.$('chain-text').dataset.syllableCount)<=5&&safety<30;safety++)long.next();
 const count=Number(long.$('chain-text').dataset.syllableCount),before=Number(long.$('completed-count').textContent);
 assert.ok(count>5);assert.match(long.$('limit-badge').textContent,/2 Silben pro Wort/);
 assert.ok([...long.$('chain-text').querySelectorAll('.reading-word')].every(word=>Number(word.dataset.syllableCount)<=2));
 assert.match(long.$('practice-speed').textContent,/ohne Tempowertung/);
 const card=long.$('chain-text').innerHTML;long.next();const following=long.$('chain-text').innerHTML;
 long.$('chain-button').click();assert.equal(Number(long.$('completed-count').textContent),before+count,'Double click cannot count the next sentence');
 long.back();assert.equal(long.$('chain-text').innerHTML,card);assert.equal(Number(long.$('completed-count').textContent),before);
 long.next();assert.equal(long.$('chain-text').innerHTML,following);assert.equal(Number(long.$('completed-count').textContent),before+count);
 long.$('finish-button').click();long.$('finish-save').click();await flush();
 const saved=long.history().list()[0];assert.ok(validateSession(saved));assert.equal(saved.practiceMode,'words');
 assert.ok(saved.tasks.every(task=>task.syllables.length<=2&&task.elapsedMs===0&&!task.timed&&task.source==='manual'));
 assert.equal(saved.tasks.flatMap(task=>task.syllables).length,before+count);assert.equal(long.history().pending().length,1);
 long.online();await flush();assert.equal(long.history().pending().length,0);assert.deepEqual(long.sent,[saved.id]);

 // Picture nouns are accessible context only; both print and school scripts preserve word boundaries.
 for(const font of ['print','la','va']){
  const view=await open({levelId:'a07',font,syllables:['mi','ma','o','i','im','am','ist']});await view.start();
  const seen=[];
  for(let safety=0;!view.$('chain-text').querySelector('.reading-picture')&&safety<15;safety++){seen.push(view.$('chain-text').textContent);view.next();}
  const picture=view.$('chain-text').querySelector('.reading-picture');assert.ok(picture,`${font}: ${view.$('practice-mode').value}: ${seen.join(' / ')}`);assert.ok(picture.getAttribute('aria-label'));
  const words=[...view.$('chain-text').querySelectorAll('.reading-word')],printed=words.reduce((sum,word)=>sum+Number(word.dataset.syllableCount),0);
  assert.equal(printed,Number(view.$('chain-text').dataset.syllableCount));assert.equal(picture.querySelector('svg').getAttribute('aria-hidden'),'true');
  assert.equal(view.window.getComputedStyle(view.$('chain-text')).whiteSpace,'normal');
  if(font!=='print')for(const word of words)assert.equal(word.querySelectorAll('.school-script-guides line').length,3);
  const previous=Number(view.$('completed-count').textContent);view.next();assert.equal(Number(view.$('completed-count').textContent),previous+printed);
  view.back();assert.equal(view.$('chain-text').querySelector('.reading-picture').dataset.picture,picture.dataset.picture);
  view.$('finish-button').click();view.$('finish-discard').click();assert.equal(view.history().list().length,0);
 }

 // Story cursor and exact following card survive undo without consuming the generator again.
 const story=await open({mode:'stories'});await story.start();assert.match(story.$('story-progress').textContent,/1 von 4/);
 story.next();assert.match(story.$('story-progress').textContent,/2 von 4/);story.next();
 const third=story.$('chain-text').textContent;story.back();assert.match(story.$('story-progress').textContent,/2 von 4/);
 story.next();assert.equal(story.$('chain-text').textContent,third);assert.match(story.$('story-progress').textContent,/3 von 4/);
 story.$('finish-button').click();story.$('finish-save').click();await flush();
 assert.equal(story.history().list()[0].tasks.length,5,'Undo pops every printed-word record of that card');

 const rewards=await open({mode:'sentences',video:true});await rewards.start();let total=0;
 while(total<105){
  const cardCount=Number(rewards.$('chain-text').dataset.syllableCount),target=[67,100].find(value=>value>total&&value<=total+cardCount);
  assert.equal(rewards.$('reward-preview').hidden,target===undefined);rewards.next();total+=cardCount;
  assert.equal(Number(rewards.$('completed-count').textContent),total);
  if(target!==undefined){
   assert.equal(rewards.videoActive,true);assert.equal(rewards.videoCalls.at(-1),target);
   rewards.$('chain-button').click();assert.equal(Number(rewards.$('completed-count').textContent),total);
   rewards.endVideo();assert.equal(rewards.videoActive,false);
  }
 }
 assert.deepEqual(rewards.videoCalls,[67,100]);rewards.$('finish-button').click();rewards.$('finish-discard').click();

 // At the wire's2000-record limit, finish before a grouped sentence could overflow it.
 const capacity=await open({mode:'stories'});await capacity.start();
 for(let safety=0;!capacity.$('game-screen').hidden&&safety<1100;safety++)capacity.next();
 assert.equal(capacity.$('finish-dialog').open,true);const confirmed=Number(capacity.$('completed-count').textContent);
 capacity.$('finish-save').click();await flush();const bounded=capacity.history().list()[0];
 assert.ok(validateSession(bounded));assert.ok(bounded.tasks.length<=2000&&bounded.tasks.length>1988);
 assert.equal(aggregateHistory([bounded],'luis').totalSyllables,confirmed);
 console.log('Reading text DOM passed: one-time material upgrade, per-word max2 with longer sentences, printed-only counts, grouped undo, story continuity, all fonts, picture0-credit, rewards, wire-compatible saved words, offline sync and safe capacity finish.');
}finally{
 Math.random=originalRandom;for(const window of windows)window.close();
 for(const[name,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
}
