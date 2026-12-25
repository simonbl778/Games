// DOM integration, not a browser/device test. Optional QA dependency:
// npm install --prefix /tmp/silben-dom-qa jsdom@26.1.0
// node scripts/check-practice-dom.mjs /tmp/silben-dom-qa/node_modules/jsdom/lib/api.js [APK-assets-directory]
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {JSDOM}=await import(pathToFileURL(resolve(process.argv[2])).href);
const game=resolve(process.argv[3]||'docs/silbengenerator');
const nativeMode=process.argv.includes('--native');
let now=0,hidden=false,sounds=0,videoPlays=0,intervals=[],windows=[];
class AudioContext {
 constructor(){this.state='running';this.currentTime=0;this.destination={};}
 createOscillator(){sounds++;return {type:'',frequency:{setValueAtTime(){}},connect(){},start(){},stop(){},disconnect(){}};}
 createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}
}
const originals=new Map();
function global(name,value){if(!originals.has(name))originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});}
async function open(saved,mode){
 const dom=new JSDOM(readFileSync(resolve(game,'index.html'),'utf8'),{url:'https://reading.invalid/silbengenerator/',pretendToBeVisual:true});windows.push(dom.window);
 const {window}=dom;const {document}=window;
 const style=document.createElement('style');style.textContent=readFileSync(resolve(game,'styles.css'),'utf8');document.head.append(style);
 Object.defineProperty(document,'hidden',{get:()=>hidden,configurable:true});
 document.fonts={async load(){return [{}];},addEventListener(){}};
 window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new window.Event('close'));};
 window.HTMLMediaElement.prototype.play=function(){videoPlays++;this.dispatchEvent(new window.Event('playing'));return Promise.resolve();};
 window.HTMLMediaElement.prototype.pause=function(){};
 window.HTMLMediaElement.prototype.load=function(){};
 if(nativeMode){
  window.nativeRewardVisible=false;window.nativeRewardToken=0;
  window.SilbenReward={
   play(token,muted,syllables){videoPlays++;window.nativeRewardVisible=true;window.nativeRewardToken=token;window.nativeRewardMuted=muted;window.nativeRewardSyllables=syllables;},
   pause(){},resume(){},stop(token){if(token===window.nativeRewardToken)window.nativeRewardVisible=false;}
  };
 }
 window.matchMedia=()=>({matches:false});window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};
 Object.defineProperties(window.HTMLElement.prototype,{clientWidth:{get:()=>1000},clientHeight:{get:()=>400}});
 window.HTMLElement.prototype.getBoundingClientRect=()=>({width:200,height:120,left:0,right:200,top:0,bottom:120});
 window.localStorage.setItem('silbengenerator.reading-material.version','1');
 window.localStorage.setItem('silbengenerator.reader','luis');
 if(saved)window.localStorage.setItem('silbengenerator.selection',saved);
 if(mode)window.localStorage.setItem('silbengenerator.practice-mode',mode);
 for(const [name,value] of Object.entries({window,document,navigator:window.navigator,FormData:window.FormData,getComputedStyle:window.getComputedStyle.bind(window),matchMedia:window.matchMedia,requestAnimationFrame:window.requestAnimationFrame,cancelAnimationFrame:window.cancelAnimationFrame,screen:{orientation:{}},localStorage:window.localStorage,performance:{now:()=>now},AudioContext,setInterval:callback=>{intervals.push(callback);return intervals.length;},clearInterval:()=>{}}))global(name,value);
 await import(pathToFileURL(resolve(game,'app.js')).href+'?qa='+windows.length);
 return {window,document,$:id=>document.getElementById(id)};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const rewardVisible=view=>view.window.nativeRewardVisible||view.$('reward-dialog').open;
function videoEvent(view,state){
 if(view.window.nativeRewardVisible)view.window.dispatchEvent(new view.window.CustomEvent('silben-video',{detail:{token:view.window.nativeRewardToken,state}}));
 else view.$('reward-video').dispatchEvent(new view.window.Event(state));
}
function skipReward(view){if(view.window.nativeRewardVisible)videoEvent(view,'ended');else view.$('close-reward').click();}
function endRound(view){
 view.$('settings-button').click();
 if(view.$('finish-dialog').open)view.$('finish-discard').click();
 assert.equal(view.window.localStorage.getItem('silbengenerator.learning-history.v1'),null);
}
const originalRandom=Math.random;
try{
 Math.random=()=>0.75;
 const {LEVELS}=await import(pathToFileURL(resolve(game,'curriculum.js')).href);
 const {WORDS}=await import(pathToFileURL(resolve(game,'words.js')).href);
 const byWord=new Map(WORDS.map(word=>[word.text,word]));
 const {availableWords}=await import(pathToFileURL(resolve(game,'reading-generator.js')).href);
 const oldDefaults=LEVELS.find(level=>level.id==='a04').syllables.filter(s=>!['am','im','um','om'].includes(s));
 const migrated=await open(JSON.stringify({levelId:'a04',syllables:oldDefaults}));
 for(const part of ['am','im','um','om'])assert.equal(migrated.document.querySelector(`[name="known-syllable"][value="${part}"]`).checked,true);
 const catalogView=await open(JSON.stringify({levelId:'a04',syllables:LEVELS.find(level=>level.id==='a04').syllables,version:2}));
 const catalogWords=()=>[...catalogView.$('word-list').children].map(item=>item.textContent);
 assert.equal(catalogView.$('word-count-summary').textContent,'11 passende Wörter');
 assert.deepEqual(catalogWords(),['am','im','Mama','Mami','Mia','Mimi','Mio','Momo','Oma','Omi','um']);
 const mamaRow=()=>[...catalogView.$('word-list').children].find(item=>item.textContent==='Mama');
 assert.deepEqual([...mamaRow().children].map(span=>span.textContent),['Ma','ma']);
 assert.equal(mamaRow().classList.contains('alternating-syllables'),true);
 catalogView.$('alternate-colors').checked=false;catalogView.$('alternate-colors').dispatchEvent(new catalogView.window.Event('change',{bubbles:true}));
 assert.equal(mamaRow().children.length,0);assert.equal(mamaRow().textContent,'Mama');
 catalogView.$('alternate-colors').checked=true;catalogView.$('alternate-colors').dispatchEvent(new catalogView.window.Event('change',{bubbles:true}));
 assert.deepEqual([...mamaRow().children].map(span=>span.textContent),['Ma','ma']);
 catalogView.$('word-list-details').querySelector('summary').click();
 assert.equal(catalogView.$('word-list-details').open,true);
 const maxOne=catalogView.document.querySelector('[name="max-syllables"][value="1"]');maxOne.checked=true;maxOne.dispatchEvent(new catalogView.window.Event('change',{bubbles:true}));
 assert.equal(catalogView.$('word-count-summary').textContent,'3 passende Wörter');assert.equal(catalogView.$('word-count-limit').textContent,'bis zu 1 Silbe pro Wort');
 assert.deepEqual(catalogWords(),['am','im','um']);assert.equal(catalogView.$('word-list-details').open,true);
 for(const input of catalogView.document.querySelectorAll('[name="known-syllable"]'))input.checked=input.value==='um';
 catalogView.$('syllable-options').dispatchEvent(new catalogView.window.Event('change',{bubbles:true}));
 assert.equal(catalogView.$('word-count-summary').textContent,'1 passendes Wort');assert.deepEqual(catalogWords(),['um']);
 catalogView.$('select-no-syllables').click();assert.equal(catalogView.$('word-count-summary').textContent,'0 passende Wörter');
 assert.deepEqual(catalogWords(),[]);assert.equal(catalogView.$('word-list').hidden,true);assert.equal(catalogView.$('word-list-empty').hidden,false);
 let view=await open();const {$,window}=view;
 assert.equal($('level-select').options.length,41);
 $('level-select').value='a06';$('level-select').dispatchEvent(new window.Event('change',{bubbles:true}));
 for(const input of view.document.querySelectorAll('[name="known-syllable"]'))input.checked=['ma','me'].includes(input.value);
 $('syllable-options').dispatchEvent(new window.Event('change',{bubbles:true}));
 const saved=window.localStorage.getItem('silbengenerator.selection.luis');assert.deepEqual(JSON.parse(saved),{levelId:'a06',syllables:['ma','me'],version:4});
 $('select-no-syllables').click();assert.equal($('start-button').disabled,true);assert.equal($('selection-error').hidden,false);
 $('practice-mode').value='words';$('practice-mode').dispatchEvent(new window.Event('change',{bubbles:true}));
 view.document.querySelector('[name="known-syllable"][value="e"]').checked=true;
 $('syllable-options').dispatchEvent(new window.Event('change',{bubbles:true}));
 assert.equal($('start-button').disabled,true);assert.equal($('word-selection-error').hidden,false);
 view.document.querySelector('[name="known-syllable"][value="ma"]').checked=true;
 $('syllable-options').dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal($('start-button').disabled,false);
 $('practice-mode').value='auto';$('practice-mode').dispatchEvent(new window.Event('change',{bubbles:true}));
 view.document.querySelector('[name="reading-font"][value="va"]').checked=true;
 $('setup-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await flush();
 assert.equal($('game-screen').hidden,false);assert.equal($('completed-count').textContent,'0');assert.equal($('elapsed-time').textContent,'00:00');assert.equal(sounds,0);
 assert.equal($('practice-speed').textContent,'— Silben/min');
 assert.ok($('chain-text').querySelectorAll('line').length===3);
 const firstCount=Number($('chain-text').dataset.syllableCount);assert.ok(firstCount>=1&&firstCount<=2);
 now=1000;$('chain-button').click();assert.equal($('completed-count').textContent,String(firstCount));assert.equal(sounds,3);
 const secondCount=Number($('chain-text').dataset.syllableCount);
 assert.equal($('completed-label').textContent,firstCount===1?'Silbe gelesen':'Silben gelesen');assert.equal($('practice-speed').textContent,`ca. ${firstCount*60} Silben/min`);
 $('chain-button').click();assert.equal($('completed-count').textContent,String(firstCount));assert.equal(sounds,3);
 now=65000;intervals.at(-1)();assert.equal($('elapsed-time').textContent,'01:05');
 hidden=true;view.document.dispatchEvent(new window.Event('visibilitychange'));now+=60000;intervals.at(-1)();assert.equal($('elapsed-time').textContent,'01:05');
 hidden=false;view.document.dispatchEvent(new window.Event('visibilitychange'));now+=2000;intervals.at(-1)();assert.equal($('elapsed-time').textContent,'01:07');
 assert.equal($('practice-speed').textContent,`ca. ${firstCount*60} Silben/min`,'Only completed tasks enter the rate.');
 $('chain-button').click();assert.equal($('completed-count').textContent,String(firstCount+secondCount));assert.equal($('practice-speed').textContent,`ca. ${Math.round((firstCount+secondCount)*60000/67000)} Silben/min`);
 endRound(view);assert.equal($('practice-clock').hidden,true);assert.equal($('setup-screen').hidden,false);
 const persisted=window.localStorage.getItem('silbengenerator.selection.luis');
 view=await open(persisted);assert.equal(view.$('level-select').value,'a06');assert.deepEqual([...view.document.querySelectorAll('[name="known-syllable"]:checked')].map(n=>n.value),['ma','e']);
 assert.equal(view.$('practice-count').hidden,true);
 let readyFont,query;
 view.document.fonts.load=value=>{query=value;return new Promise(resolve=>{readyFont=resolve;});};
 view.$('setup-form').dispatchEvent(new view.window.Event('submit',{bubbles:true,cancelable:true}));
 assert.equal(query,'400 48px "FibelNord"');assert.equal(view.$('game-screen').hidden,true);assert.equal(view.$('start-button').disabled,true);
 readyFont([{}]);await flush();
 assert.equal(view.$('completed-count').textContent,'0');assert.equal(view.$('elapsed-time').textContent,'00:00');assert.equal(view.$('chain-text').querySelector('svg'),null);
 endRound(view);
 view.document.fonts.load=async()=>[{}];
 // Reproduce the reported one-syllable Mumm bug through the actual setup form.
 view.$('level-select').value='a04';view.$('level-select').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 for(const input of view.document.querySelectorAll('[name="known-syllable"]'))input.checked=input.value==='mu';
 view.$('syllable-options').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 const one=view.document.querySelector('[name="max-syllables"][value="1"]');one.checked=true;one.dispatchEvent(new view.window.Event('change',{bubbles:true}));
 assert.equal(view.$('start-button').disabled,false);assert.equal(view.$('word-selection-error').hidden,false);
 view.$('practice-mode').value='words';view.$('practice-mode').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 assert.equal(view.$('start-button').disabled,true);
 view.$('setup-form').dispatchEvent(new view.window.Event('submit',{bubbles:true,cancelable:true}));await flush();
 assert.equal(view.$('game-screen').hidden,true);
 view.document.querySelector('[name="known-syllable"][value="um"]').checked=true;
 view.$('syllable-options').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 assert.equal(view.$('start-button').disabled,false);
 view.$('practice-mode').value='auto';view.$('practice-mode').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 view.$('setup-form').dispatchEvent(new view.window.Event('submit',{bubbles:true,cancelable:true}));await flush();
 for(let i=0;i<16;i++){
  const node=view.$('chain-text');assert.ok(!/mm/i.test(node.textContent));
  assert.ok(['mu','um'].includes(node.textContent.toLowerCase()));
  if(node.dataset.kind==='word')assert.equal(node.textContent,'um');
  now+=300;view.$('chain-button').click();
 }
 endRound(view);
 // Exercise the actual app event path, not just the generator, for every stage and maximum.
 view.$('reward-video-enabled').checked=false;
 for(const level of LEVELS.filter(level=>level.number>=4))for(let maximum=1;maximum<=5;maximum++){
  const doc=view.document,w=view.window,$=view.$;
  $('level-select').value=level.id;$('level-select').dispatchEvent(new w.Event('change',{bubbles:true}));
  const option=doc.querySelector(`[name="max-syllables"][value="${maximum}"]`);option.checked=true;option.dispatchEvent(new w.Event('change',{bubbles:true}));
  const matching=availableWords(level.id,level.syllables,maximum).map(word=>word.text).sort(new Intl.Collator('de',{sensitivity:'accent'}).compare);
  assert.deepEqual([...$('word-list').children].map(item=>item.textContent),matching);
  assert.equal($('word-count-summary').textContent,matching.length===1?'1 passendes Wort':`${matching.length.toLocaleString('de-DE')} passende Wörter`);
  assert.equal(new Set(matching.map(word=>word.toLowerCase())).size,matching.length);
  assert.ok(matching.every(word=>!/mm/i.test(word)));
  for(const item of $('word-list').children){
   const word=byWord.get(item.textContent);
   assert.deepEqual([...item.children].map(span=>span.textContent),word.syllables);
  }
  if(level.id==='b21'&&maximum>=2){
   const listed=[...$('word-list').children].map(item=>item.textContent);
   assert.ok(listed.indexOf('Ole')<listed.indexOf('Öle'));assert.ok(listed.indexOf('Öle')<listed.indexOf('Oma'));
  }
  assert.equal($('start-button').disabled,false);
  $('setup-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await flush();
  assert.equal($('game-screen').hidden,false);
  assert.equal($('completed-count').textContent,'0');
  const isText=()=>['sentence','story'].includes($('chain-text').dataset.kind);
  assert.equal($('practice-speed').textContent,isText()?'Sätze ohne Tempowertung':'— Silben/min');
  let gap=0,total=0,recent=[];
  for(let i=0;i<12;i++){
   const node=$('chain-text');
   assert.ok(!/mm/i.test(node.textContent),`${level.title}: ${node.textContent}`);
   const text=isText();
   if(text){
    gap=0;
    for(const element of node.querySelectorAll('.reading-word')){
     const word=WORDS.find(word=>word.text.toLowerCase()===element.textContent.toLowerCase());assert.ok(word);
     assert.ok(word.count<=maximum);assert.ok(word.syllables.every(part=>level.syllables.includes(part.toLowerCase())));
    }
   }else if(node.dataset.kind==='word'){
    gap=0;const word=WORDS.find(word=>word.text===node.textContent);assert.ok(word);
    assert.ok(word.syllables.every(part=>level.syllables.includes(part.toLowerCase())));
   }else gap++;
   assert.ok(gap<4,`${level.title}, maximum ${maximum}: too many random chains`);
   const syllables=Number(node.dataset.syllableCount);total+=syllables;
   if(!text)recent=[...recent,syllables].slice(-5);
   now+=300;$('chain-button').click();
   assert.equal($('completed-count').textContent,String(total));
   const rate=recent.length?`ca. ${Math.round(recent.reduce((sum,count)=>sum+count,0)*200/recent.length).toLocaleString('de-DE')} Silben/min`:'— Silben/min';
   assert.equal($('practice-speed').textContent,isText()?'Sätze ohne Tempowertung':rate);
   assert.equal($('completed-label').textContent,total===1?'Silbe gelesen':'Silben gelesen');
  }
  assert.equal($('completed-count').textContent,String(total));
  endRound(view);
 }
 view.$('reward-video-enabled').checked=true;
 // Practice mode changes the actual session and survives reopening.
 view.$('level-select').value='a08';view.$('level-select').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 view.$('practice-mode').value='words';view.$('practice-mode').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 view.$('setup-form').dispatchEvent(new view.window.Event('submit',{bubbles:true,cancelable:true}));await flush();
 for(let i=0;i<20;i++){assert.equal(view.$('chain-text').dataset.kind,'word');now+=300;view.$('chain-button').click();}
 endRound(view);
 const storedMode=view.window.localStorage.getItem('silbengenerator.practice-mode');assert.equal(storedMode,'words');
 view=await open(view.window.localStorage.getItem('silbengenerator.selection.luis'),storedMode);assert.equal(view.$('practice-mode').value,'words');
 view.$('practice-mode').value='mixed';view.$('practice-mode').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 view.$('level-select').value='b01';view.$('level-select').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 const five=view.document.querySelector('[name="max-syllables"][value="5"]');five.checked=true;five.dispatchEvent(new view.window.Event('change',{bubbles:true}));
 view.$('setup-form').dispatchEvent(new view.window.Event('submit',{bubbles:true,cancelable:true}));await flush();
 let mixedChain=false;
 for(let i=0;i<20;i++){if(view.$('chain-text').dataset.kind==='syllables'){mixedChain=true;assert.ok(Number(view.$('chain-text').dataset.syllableCount)<=3);}now+=300;view.$('chain-button').click();}
 assert.ok(mixedChain);endRound(view);
 // The reward follows the visible syllable total, even if a chain crosses 67 or 100.
 view.$('level-select').value='a01';view.$('level-select').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 for(const input of view.document.querySelectorAll('[name="known-syllable"]'))input.checked=input.value==='mu';
 view.$('syllable-options').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 const playsBefore=videoPlays,targets=[67,100,167,200,267,300],shown=[];
 view.$('setup-form').dispatchEvent(new view.window.Event('submit',{bubbles:true,cancelable:true}));await flush();
 let total=0;
 assert.equal(view.$('back-button').disabled,true);
 for(let task=0;task<150;task++){
  const previous=total;total+=Number(view.$('chain-text').dataset.syllableCount);
  const target=targets.find(value=>value>previous&&value<=total);
  assert.equal(view.$('reward-preview').hidden,target===undefined,'The photo appears on precisely the task before the video.');
  assert.equal(view.$('reading-area').classList.contains('has-reward-preview'),target!==undefined);
  if(target!==undefined)assert.equal(view.window.getComputedStyle(view.$('chain-button')).paddingTop,'88px','The photo has its own space above the reading text.');
  now+=1000;view.$('chain-button').click();
  assert.equal(view.$('completed-count').textContent,String(total));
  assert.equal(rewardVisible(view),target!==undefined);
  if(target===undefined)continue;
  shown.push(target);assert.equal(view.$('reward-title').textContent,`${target} Silben geschafft!`);
  assert.equal(view.$('reward-preview').hidden,true);
  view.$('back-button').click();assert.equal(view.$('completed-count').textContent,String(total),'Back cannot undo a task during the video.');
  if(target===67){
   assert.equal(total,68,'67 is crossed by a two-syllable task');assert.equal(task+1,34);
   const pausedTime=view.$('elapsed-time').textContent,pausedSpeed=view.$('practice-speed').textContent;
   now+=5000;intervals.at(-1)();view.$('chain-button').click();
   assert.equal(view.$('completed-count').textContent,String(total));assert.equal(view.$('elapsed-time').textContent,pausedTime);assert.equal(view.$('practice-speed').textContent,pausedSpeed);
   hidden=true;view.document.dispatchEvent(new view.window.Event('visibilitychange'));now+=60000;
   hidden=false;view.document.dispatchEvent(new view.window.Event('visibilitychange'));view.window.dispatchEvent(new view.window.Event('pageshow'));
   now+=5000;intervals.at(-1)();assert.equal(view.$('elapsed-time').textContent,pausedTime);
  }
  if(target===100)skipReward(view);
  else {videoEvent(view,target===167?'error':'ended');if(nativeMode&&target===167)videoEvent(view,'ended');}
  assert.equal(rewardVisible(view),false);
  videoEvent(view,'ended');
  assert.equal(view.$('completed-count').textContent,String(total),'video events never confirm another reading task');
 }
 assert.deepEqual(shown,targets);assert.equal(videoPlays,playsBefore+targets.length+1+(nativeMode?1:0));
 assert.equal(view.$('elapsed-time').textContent,'02:30');assert.equal(view.$('practice-speed').textContent,'ca. 120 Silben/min');
 endRound(view);view.$('reward-sound').checked=false;
 view.$('setup-form').dispatchEvent(new view.window.Event('submit',{bubbles:true,cancelable:true}));await flush();
 assert.equal(view.$('completed-count').textContent,'0');
 for(let i=0;i<34;i++){now+=1000;view.$('chain-button').click();}
 assert.equal(rewardVisible(view),true);assert.equal(view.$('reward-title').textContent,'67 Silben geschafft!');assert.equal(view.$('reward-video').muted,true);
 videoEvent(view,'error');if(nativeMode)videoEvent(view,'ended');assert.equal(rewardVisible(view),false);
 endRound(view);view.$('reward-video-enabled').checked=false;
 const withoutVideo=videoPlays;
 view.$('setup-form').dispatchEvent(new view.window.Event('submit',{bubbles:true,cancelable:true}));await flush();
 for(let i=0;i<101;i++){assert.equal(view.$('reward-preview').hidden,true);now+=1000;view.$('chain-button').click();}
 assert.equal(videoPlays,withoutVideo);assert.equal(rewardVisible(view),false);assert.equal(view.$('completed-count').textContent,'202');
 endRound(view);view.$('reward-video-enabled').checked=true;
 // Exact hits behave the same as crossings, and restarting resets all rewards.
 const single=view.document.querySelector('[name="max-syllables"][value="1"]');single.checked=true;single.dispatchEvent(new view.window.Event('change',{bubbles:true}));
 view.$('setup-form').dispatchEvent(new view.window.Event('submit',{bubbles:true,cancelable:true}));await flush();
 for(let i=0;i<67;i++){assert.equal(view.$('reward-preview').hidden,i!==66);now+=1000;view.$('chain-button').click();}
 assert.equal(rewardVisible(view),true);assert.equal(view.$('completed-count').textContent,'67');
 assert.equal(view.$('reward-title').textContent,'67 Silben geschafft!');skipReward(view);
 for(let i=67;i<100;i++){now+=1000;view.$('chain-button').click();}
 assert.equal(rewardVisible(view),true);assert.equal(view.$('completed-count').textContent,'100');
 assert.equal(view.$('reward-title').textContent,'100 Silben geschafft!');skipReward(view);
 const rewardedPlays=videoPlays;
 view.$('back-button').click();assert.equal(view.$('completed-count').textContent,'99');assert.equal(view.$('reward-preview').hidden,true);
 now+=1000;view.$('chain-button').click();assert.equal(view.$('completed-count').textContent,'100');assert.equal(rewardVisible(view),false);assert.equal(videoPlays,rewardedPlays,'Undo/redo does not replay a rewarded milestone.');
 endRound(view);
 // Undo restores the exact former word and the exact following task, with no extra random draw.
 view.$('level-select').value='a08';view.$('level-select').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 view.$('practice-mode').value='words';view.$('practice-mode').dispatchEvent(new view.window.Event('change',{bubbles:true}));
 view.$('setup-form').dispatchEvent(new view.window.Event('submit',{bubbles:true,cancelable:true}));await flush();
 const firstWord=view.$('chain-text').textContent,firstSyllables=Number(view.$('chain-text').dataset.syllableCount);
 assert.equal(view.$('back-button').disabled,true);now+=1000;view.$('chain-button').click();
 const secondWord=view.$('chain-text').textContent,secondSyllables=Number(view.$('chain-text').dataset.syllableCount);
 now+=1000;view.$('chain-button').click();const thirdWord=view.$('chain-text').textContent;
 const beforeBackTime=view.$('elapsed-time').textContent;
 view.$('back-button').click();assert.equal(view.$('chain-text').textContent,secondWord);assert.equal(view.$('completed-count').textContent,String(firstSyllables));assert.equal(view.$('elapsed-time').textContent,beforeBackTime);
 view.$('back-button').click();assert.equal(view.$('completed-count').textContent,String(firstSyllables),'Double taps on back are ignored.');
 now+=250;view.$('back-button').click();assert.equal(view.$('chain-text').textContent,firstWord);assert.equal(view.$('completed-count').textContent,'0');assert.equal(view.$('back-button').disabled,true);assert.equal(view.$('practice-speed').textContent,'— Silben/min');
 now+=1000;view.$('chain-button').click();assert.equal(view.$('chain-text').textContent,secondWord);assert.equal(view.$('completed-count').textContent,String(firstSyllables));
 now+=1000;view.$('chain-button').click();assert.equal(view.$('chain-text').textContent,thirdWord);assert.equal(view.$('completed-count').textContent,String(firstSyllables+secondSyllables));
 endRound(view);
 console.log(`${nativeMode?'Native bridge':'Web'} mode`);
 console.log('Actual app DOM passed: chapter/word/font behavior, 67/100/167/200/267/300-syllable milestones and crossings, warning photo before the correct task, native bridge auto-start or web playback, background pause, exact undo/redo, syllable refunds, no repeated milestone, skip/error/mute. Player hardware is mocked.');
}finally{
 Math.random=originalRandom;
 for(const window of windows)window.close();
 for(const [name,descriptor] of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
}
