import test from 'node:test';
import assert from 'node:assert/strict';
import {VideoReward} from '../docs/silbengenerator/video-reward.js';

function fixture(native=false){
 class Element extends EventTarget{constructor(){super();this.hidden=false;this.open=false;this.textContent='';}focus(){}showModal(){this.open=true;}close(){this.open=false;this.dispatchEvent(new Event('close'));}}
 const dialog=new Element(),video=new Element(),title=new Element(),status=new Element(),playButton=new Element(),closeButton=new Element();
 let finishes=0,plays=0,paused=false,play=()=>Promise.resolve();
 video.currentTime=3;video.ended=false;
 video.play=()=>{plays++;paused=false;return play();};video.pause=()=>{paused=true;};
 let next=0;const timers=new Map();const scope={setTimeout(fn){timers.set(++next,fn);return next;},clearTimeout(id){timers.delete(id);}};
 const events=new EventTarget(),commands=[];scope.window=events;video.load=()=>{};
 if(native)events.SilbenReward=Object.fromEntries(['play','pause','resume','stop'].map(name=>[name,(...args)=>commands.push([name,...args])]));
 const reward=new VideoReward({dialog,video,title,status,playButton,closeButton,scope,onFinish(){finishes++;}});
 const emit=(state,token=reward.nativeToken)=>{const event=new Event('silben-video');event.detail={state,token};events.dispatchEvent(event);};
 return {reward,dialog,video,title,status,playButton,closeButton,timers,commands,emit,get finishes(){return finishes;},get plays(){return plays;},get paused(){return paused;},setPlay(fn){play=fn;}};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('ein Clip pro Meilenstein, mit Originalton, danach einmal weiterlesen',()=>{
 const f=fixture();assert.equal(f.reward.show(100),true);assert.equal(f.video.currentTime,0);assert.equal(f.video.muted,false);
 assert.equal(f.dialog.open,true);assert.equal(f.title.textContent,'100 Silben geschafft!');assert.equal(f.plays,1);
 f.video.dispatchEvent(new Event('playing'));assert.equal(f.playButton.hidden,true);
 f.video.dispatchEvent(new Event('ended'));f.video.dispatchEvent(new Event('ended'));f.closeButton.dispatchEvent(new Event('click'));
 assert.equal(f.finishes,1);assert.equal(f.dialog.open,false);assert.equal(f.paused,true);assert.equal(f.timers.size,0);
 f.reward.show(200,{muted:true});assert.equal(f.video.muted,true);assert.equal(f.title.textContent,'200 Silben geschafft!');
 f.closeButton.dispatchEvent(new Event('click'));assert.equal(f.finishes,2);
});
test('Hintergrund stoppt Video und Wartefrist, Rueckkehr setzt nur den Clip fort',()=>{
 const f=fixture();f.reward.show(100);f.reward.suspend();assert.equal(f.paused,true);assert.equal(f.timers.size,0);
 f.video.dispatchEvent(new Event('ended'));assert.equal(f.finishes,0);assert.equal(f.reward.active,true);
 f.video.dispatchEvent(new Event('playing'));assert.equal(f.paused,true);
 f.reward.resume();assert.equal(f.plays,2);assert.equal(f.finishes,0);assert.equal(f.timers.size,1);
 f.reward.suspend();f.video.ended=true;f.reward.resume();assert.equal(f.finishes,1);
});
test('blockiertes Autoplay bietet einen direkten Startknopf; erneuter Tap spielt',async()=>{
 const f=fixture();f.setPlay(()=>Promise.reject(new Error('gesture required')));f.reward.show(100);await flush();
 assert.equal(f.playButton.hidden,false);assert.equal(f.reward.active,true);assert.equal(f.timers.size,0);
 f.setPlay(()=>Promise.resolve());f.playButton.dispatchEvent(new Event('click'));f.video.dispatchEvent(new Event('playing'));
 assert.equal(f.plays,2);assert.equal(f.playButton.hidden,true);assert.equal(f.finishes,0);
});
test('Fehler und haengende Dateien lassen das Kind weiterueben',()=>{
 const f=fixture();f.reward.show(100);f.video.dispatchEvent(new Event('error'));assert.equal(f.finishes,1);
 f.reward.show(200);const timeout=[...f.timers.values()][0];timeout();assert.equal(f.finishes,2);assert.equal(f.reward.active,false);
 f.reward.show(300);const event=new Event('cancel',{cancelable:true});f.dialog.dispatchEvent(event);assert.equal(event.defaultPrevented,true);assert.equal(f.finishes,3);
 f.reward.show(400);f.dialog.close();assert.equal(f.finishes,4);
});
test('Abbruch verwirft verzoegerte Play-Antworten und erzeugt keine neue Aufgabe',async()=>{
 const f=fixture();let reject;f.setPlay(()=>new Promise((resolve,no)=>{reject=no;}));f.reward.show(100);
 f.reward.cancel();reject(new Error('late rejection'));await flush();assert.equal(f.finishes,0);assert.equal(f.playButton.hidden,true);assert.equal(f.timers.size,0);
 f.dialog.showModal=()=>{throw new Error('dialog unsupported');};assert.equal(f.reward.show(100),false);assert.equal(f.reward.active,false);
});
test('ein nicht unterstuetzter Decoder setzt die Uebung automatisch fort',async()=>{
 const f=fixture();f.setPlay(()=>Promise.reject(new DOMException('unsupported','NotSupportedError')));
 f.reward.show(100);await flush();assert.equal(f.finishes,1);assert.equal(f.reward.active,false);
});
test('Android spielt automatisch ueber den nativen Player, ohne HTML-Videostart oder zweiten Tap',()=>{
 const f=fixture(true);assert.equal(f.reward.show(67),true);assert.equal(f.plays,0);assert.equal(f.dialog.open,false);
 assert.deepEqual(f.commands,[['play',1,false,67]]);assert.equal(f.playButton.hidden,true);
 f.video.dispatchEvent(new Event('error'));assert.equal(f.finishes,0,'Ein WebView-Ladefehler darf den nativen Clip nicht abbrechen.');
 f.emit('ended');assert.equal(f.finishes,1);assert.equal(f.reward.active,false);
 f.reward.show(100,{muted:true});assert.deepEqual(f.commands.at(-1),['play',2,true,100]);
 f.emit('ended',1);assert.equal(f.finishes,1,'Spaete Ereignisse aus einem alten Clip werden ignoriert.');
 f.emit('ended',2);assert.equal(f.finishes,2);
});
test('nativer Clip pausiert im Hintergrund und beendet die Aufgabe erst nach Rueckkehr',()=>{
 const f=fixture(true);f.reward.show(67);f.reward.suspend();assert.deepEqual(f.commands.at(-1),['pause',1]);
 f.reward.resume();assert.deepEqual(f.commands.at(-1),['play',1,false,67]);
 f.reward.suspend();f.emit('ended');assert.equal(f.finishes,0);f.reward.resume();assert.equal(f.finishes,1);
});
test('nativer Fehler versucht automatisch das lokale HTML-Video; Abbruch stoppt beide Wege',()=>{
 const f=fixture(true);f.reward.show(67);f.emit('error');assert.equal(f.dialog.open,true);assert.equal(f.plays,1);
 assert.equal(f.playButton.hidden,true);assert.equal(f.finishes,0);f.video.dispatchEvent(new Event('ended'));assert.equal(f.finishes,1);
 f.reward.show(100);f.reward.cancel();assert.deepEqual(f.commands.at(-1),['stop',2]);f.emit('ended');assert.equal(f.finishes,1);
});
test('ein abgebrochener mobiler Play-Aufruf wird automatisch erneut versucht',async()=>{
 const f=fixture();f.setPlay(()=>Promise.reject(new DOMException('interrupted','AbortError')));f.reward.show(67);await flush();
 assert.equal(f.playButton.hidden,true);assert.equal(f.reward.active,true);
 f.setPlay(()=>Promise.resolve());const retry=[...f.timers.values()][0];retry();await flush();assert.equal(f.plays,2);assert.equal(f.playButton.hidden,true);
});
