// Actual app integration with deterministic native speech/video events, not a device microphone test.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(resolve(process.argv[2])).href);
const game=resolve(process.argv[3]||'docs/silbengenerator');
const originals=new Map(),windows=[];let now=0,hidden=false,nextTimer=0,timers=new Map(),intervals=[],chimes=0;
function global(name,value){if(!originals.has(name))originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});}
function tick(ms){
 const until=now+ms;
 for(let safety=0;safety<10000;safety++){
  const pending=[...timers].filter(([,timer])=>timer.at<=until).sort((a,b)=>a[1].at-b[1].at||a[0]-b[0])[0];
  if(!pending)break;timers.delete(pending[0]);now=pending[1].at;pending[1].callback();
 }
 now=until;for(const callback of intervals)callback();
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
class AudioContext{
 constructor(){this.state='running';this.currentTime=0;this.destination={};}
 createOscillator(){chimes++;return{frequency:{setValueAtTime(){}},connect(){},start(){},stop(){},disconnect(){}};}
 createGain(){return{gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}
}
async function open({mode='words',levelId='a04',native=true,available=true}={}){
 const dom=new JSDOM(readFileSync(resolve(game,'index.html'),'utf8'),{url:'https://reading.invalid/silbengenerator/',pretendToBeVisual:true});
 const {window}=dom,{document}=window;windows.push(window);
 const $=id=>document.getElementById(id);const style=document.createElement('style');style.textContent=readFileSync(resolve(game,'styles.css'),'utf8');document.head.append(style);
 Object.defineProperty(document,'hidden',{get:()=>hidden,configurable:true});document.fonts={async load(){return[{}];},addEventListener(){}};
 window.matchMedia=()=>({matches:false});window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};
 Object.defineProperties(window.HTMLElement.prototype,{clientWidth:{get:()=>1000},clientHeight:{get:()=>400}});
 window.HTMLElement.prototype.getBoundingClientRect=()=>({width:200,height:120,left:0,right:200,top:0,bottom:120});
 window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new window.Event('close'));};
 window.HTMLMediaElement.prototype.play=()=>Promise.resolve();window.HTMLMediaElement.prototype.pause=()=>{};window.HTMLMediaElement.prototype.load=()=>{};
 window.localStorage.setItem('silbengenerator.practice-mode',mode);window.localStorage.setItem('silbengenerator.maximum','2');
 window.localStorage.setItem('silbengenerator.selection',JSON.stringify({levelId,syllables:['ma'],version:3}));
 const speech={calls:[],active:null,available};
 const emit=detail=>window.dispatchEvent(new window.CustomEvent('silben-speech',{detail}));
 if(native)window.SilbenSpeech={
  check(token){speech.calls.push(['check',token,now]);emit({token,type:'availability',available:speech.available,reason:speech.available?'supported':'language-unavailable'});},
  start(token){speech.calls.push(['start',token,now]);speech.active=token;emit({token,type:'ready'});},
  stop(token){speech.calls.push(['stop',token,now]);if(speech.active===token)speech.active=null;}
 };
 const video={plays:0,token:0,active:false};window.SilbenReward={play(token){video.plays++;video.token=token;video.active=true;},pause(){},stop(token){if(token===video.token)video.active=false;}};
 for(const [name,value] of Object.entries({window,document,navigator:window.navigator,FormData:window.FormData,getComputedStyle:window.getComputedStyle.bind(window),matchMedia:window.matchMedia,requestAnimationFrame:window.requestAnimationFrame,cancelAnimationFrame:window.cancelAnimationFrame,screen:{orientation:{}},localStorage:window.localStorage,performance:{now:()=>now},AudioContext,setTimeout:(callback,delay=0)=>{timers.set(++nextTimer,{callback,at:now+delay});return nextTimer;},clearTimeout:id=>timers.delete(id),setInterval:callback=>{intervals.push(callback);return intervals.length;},clearInterval:()=>{}}))global(name,value);
 await import(pathToFileURL(resolve(game,'app.js')).href+'?speech-qa='+windows.length);
 const view={window,document,$,speech,video,emit,
  async start(){ document.querySelector('input[name="reader"][value="luis"]').checked=true;$('setup-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await flush();assert.equal($('game-screen').hidden,false);},
  toggle(checked){$('auto-reading').checked=checked;$('auto-reading').dispatchEvent(new window.Event('change',{bubbles:true}));},
  result(text,extra={},token=speech.active){emit({token,type:'result',alternatives:[text],confidences:[.99],speechDurationMs:900,longestPauseMs:100,timingReliable:true,...extra});},
  endVideo(){window.dispatchEvent(new window.CustomEvent('silben-video',{detail:{token:video.token,state:'ended'}}));},
  finish(){ $('settings-button').click();if($('finish-dialog').open)$('finish-local').click();tick(1000);}
 };
 return view;
}
try{
 // Both modes that can contain random chains must refuse microphone opt-in.
 for(const [mode,levelId] of [['mixed','a04'],['auto','b01']]){
  const v=await open({mode,levelId});await v.start();assert.equal(v.$('auto-reading').disabled,true);
  v.toggle(true);tick(1000);assert.ok(v.speech.calls.every(call=>call[0]!=='start'));assert.equal(v.$('auto-reading').checked,false);v.finish();
 }
 const v=await open();await v.start();assert.equal(v.$('chain-text').textContent,'Mama');assert.equal(v.$('auto-reading').disabled,false);assert.equal(v.$('auto-reading').checked,false);
 assert.ok(v.speech.calls.every(call=>call[0]!=='start'),'Capability discovery must not capture audio.');
 v.toggle(true);assert.equal(v.$('reading-area').classList.contains('speech-preparing'),true);assert.equal(v.window.getComputedStyle(v.$('chain-text')).visibility,'hidden');tick(649);assert.equal(v.speech.active,null);tick(1);assert.ok(v.speech.active);assert.equal(v.$('auto-reading').checked,true);assert.equal(v.window.getComputedStyle(v.$('chain-text')).visibility,'visible');
 assert.equal(v.$('reading-area').classList.contains('speech-preparing'),false);
 const first=v.speech.active;
 v.emit({token:first,type:'partial',alternatives:['Mama'],confidences:[.99]});tick(300);assert.equal(v.$('completed-count').textContent,'0');
 const soundsBefore=chimes;
 v.result('Mami');assert.equal(v.$('completed-count').textContent,'0');
 assert.equal(v.$('chain-text').querySelector('[data-syllable="0"]').classList.contains('speech-retry'),false);
 assert.equal(v.$('chain-text').querySelector('[data-syllable="1"]').classList.contains('speech-retry'),true);
 tick(500);assert.equal(v.$('chain-text').querySelector('.speech-retry'),null);tick(200);assert.ok(v.speech.active&&v.speech.active!==first);
 v.result('Mami',{confidences:[.2]});assert.equal(v.$('chain-text').querySelector('.speech-retry'),null);assert.equal(chimes,soundsBefore);tick(700);
 const accepted=v.speech.active;v.emit({token:accepted,type:'end'});assert.equal(v.$('speech-indicator').classList.contains('is-listening'),false);assert.match(v.$('auto-reading-status').textContent,/geprüft/);v.result('Mama',{confidences:[],speechDurationMs:0,longestPauseMs:0,timingReliable:false});assert.match(v.$('speech-last-heard').textContent,/Mama/);assert.match(v.$('speech-last-result').textContent,/passt/);assert.equal(v.speech.active,null,'Capture stops before sound or advance.');tick(199);assert.equal(v.$('completed-count').textContent,'0');tick(1);assert.equal(v.$('completed-count').textContent,'2');
 tick(650);v.result('Mama',{},accepted);tick(250);assert.equal(v.$('completed-count').textContent,'2','A duplicate old result never counts another word.');
 v.result('Mama');v.$('chain-button').click();assert.equal(v.$('completed-count').textContent,'4');tick(300);assert.equal(v.$('completed-count').textContent,'4','Manual confirmation cancels pending automatic confirmation.');
 v.$('back-button').click();assert.equal(v.$('completed-count').textContent,'2');tick(650);
 v.result('Mama',{},accepted);tick(250);assert.equal(v.$('completed-count').textContent,'2','Undo of the same word does not revive an old result.');
 v.result('Mama');tick(200);assert.equal(v.$('completed-count').textContent,'4');
 while(Number(v.$('completed-count').textContent)<66){tick(1000);v.$('chain-button').click();}
 tick(650);assert.equal(v.$('reward-preview').hidden,false);v.result('Mama');tick(200);assert.equal(v.$('completed-count').textContent,'68');assert.equal(v.video.plays,1);assert.equal(v.speech.active,null);
 const startsBeforeVideo=v.speech.calls.filter(call=>call[0]==='start').length;tick(6000);assert.equal(v.speech.calls.filter(call=>call[0]==='start').length,startsBeforeVideo);assert.equal(v.$('completed-count').textContent,'68');
 v.endVideo();tick(650);assert.ok(v.speech.active,'Listening resumes after the clip and its echo have finished.');
 const hiddenToken=v.speech.active;hidden=true;v.document.dispatchEvent(new v.window.Event('visibilitychange'));tick(20000);assert.equal(v.speech.active,null);
 hidden=false;v.document.dispatchEvent(new v.window.Event('visibilitychange'));tick(650);assert.ok(v.speech.active&&v.speech.active!==hiddenToken);
 v.result('Mama',{},hiddenToken);tick(250);assert.equal(v.$('completed-count').textContent,'68');
 for(let i=0;i<8;i++){v.emit({token:v.speech.active,type:'error',code:'no-match',retryable:true});assert.match(v.$('speech-last-heard').textContent,/Kein Erkennungstext/);tick(700);assert.ok(v.speech.active);assert.equal(v.$('auto-reading').checked,true);}
 v.toggle(false);assert.equal(v.$('speech-last-result').textContent,'');assert.equal(v.$('reading-area').classList.contains('speech-preparing'),false);const stopped=v.speech.calls.filter(call=>call[0]==='start').length;v.result('Mama',{},hiddenToken);tick(3000);assert.equal(v.$('completed-count').textContent,'68');assert.equal(v.speech.calls.filter(call=>call[0]==='start').length,stopped);
 v.toggle(true);tick(650);v.emit({token:v.speech.active,type:'error',code:'permission-denied',retryable:false});tick(3000);assert.equal(v.$('auto-reading').checked,false);assert.equal(v.speech.active,null);assert.match(v.$('auto-reading-status').textContent,/Mikrofon/);
 v.toggle(true);tick(650);const beforeModeChange=v.speech.active;
 v.$('practice-mode').value='mixed';v.$('practice-mode').dispatchEvent(new v.window.Event('change',{bubbles:true}));
 assert.equal(v.$('auto-reading').disabled,true);assert.equal(v.$('auto-reading').checked,false);assert.equal(v.speech.active,null);
 v.result('Mama',{},beforeModeChange);tick(500);assert.equal(v.$('completed-count').textContent,'68');
 v.finish();
 const browser=await open({native:false});await browser.start();assert.equal(browser.$('auto-reading').disabled,true);assert.match(browser.$('auto-reading-status').textContent,/Android-App/);tick(1000);browser.$('chain-button').click();assert.equal(browser.$('completed-count').textContent,'2');browser.finish();
 const unavailable=await open({available:false});await unavailable.start();assert.equal(unavailable.$('auto-reading').disabled,true);assert.match(unavailable.$('auto-reading-status').textContent,/Offline-Sprachdaten/);unavailable.finish();
 // A font/start finishing in the background must not strand availability or the next listen.
 const background=await open();let finishFont;background.document.fonts.load=()=>new Promise(resolve=>{finishFont=resolve;});
 background.document.querySelector('input[name="reader"][value="luis"]').checked=true;
 background.$('setup-form').dispatchEvent(new background.window.Event('submit',{bubbles:true,cancelable:true}));
 hidden=true;background.document.dispatchEvent(new background.window.Event('visibilitychange'));finishFont([{}]);await flush();
 assert.equal(background.$('game-screen').hidden,false);assert.equal(background.speech.active,null);
 hidden=false;background.document.dispatchEvent(new background.window.Event('visibilitychange'));tick(650);
 assert.equal(background.$('auto-reading').disabled,false);background.toggle(true);tick(650);assert.ok(background.speech.active);background.finish();
 console.log('Actual app Auto-Bewertung DOM passed: strict words-only opt-in, permission-free check, complete final words, cautious syllable feedback, retries, exactly-once counts, manual/undo, video/sound pause, background, denied permission and unsupported fallback. Native microphone is simulated.');
}finally{
 for(const window of windows)window.close();
 for(const [name,descriptor] of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
}
