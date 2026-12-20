import test from 'node:test';
import assert from 'node:assert/strict';
import {AutoReading} from '../docs/silbengenerator/auto-reading.js';

const word=()=>({text:'Mama',syllables:['Ma','ma'],count:2,isWord:true});
const correct={alternatives:['Mama'],confidences:[0.96],speechDurationMs:1200,longestPauseMs:120,timingReliable:true};

function harness({native=true,mode='words',chain=word(),visible=true,paused=false}={}){
  let now=0,nextTimer=0;
  const timers=new Map(),calls=[],states=[],correctCalls=[],mismatches=[];
  const events=new EventTarget(),document=new EventTarget();
  document.hidden=false;document.visibilityState='visible';
  const scope={window:events,document,
    setTimeout(callback,milliseconds){const id=++nextTimer;timers.set(id,{callback,at:now+milliseconds});return id;},
    clearTimeout(id){timers.delete(id);}};
  if(native)events.SilbenSpeech={
    check(token){calls.push({action:'check',token});},
    start(token){calls.push({action:'start',token});},
    stop(token){calls.push({action:'stop',token});}
  };
  const controller=new AutoReading({scope,onState:state=>states.push(state),
    onCorrect:chain=>{calls.push({action:'correct'});correctCalls.push(chain);},
    onMismatch:(chain,index)=>mismatches.push({chain,index})});
  controller.configure({mode,chain,visible,paused});
  const last=action=>calls.filter(call=>call.action===action).at(-1)?.token;
  const count=action=>calls.filter(call=>call.action===action).length;
  const send=(detail,token=last('start'))=>events.dispatchEvent(Object.assign(new Event('silben-speech'),{detail:{token,...detail}}));
  const available=()=>{
    controller.checkAvailability();
    send({type:'availability',available:true,reason:'supported'},last('check'));
  };
  const enable=()=>{available();controller.setEnabled(true);return last('start');};
  const tick=milliseconds=>{
    const until=now+milliseconds;
    for(let iterations=0;iterations<1000;iterations++){
      const due=[...timers.entries()].filter(([,timer])=>timer.at<=until).sort((a,b)=>a[1].at-b[1].at||a[0]-b[0])[0];
      if(!due){now=until;return;}
      const [id,timer]=due;timers.delete(id);now=timer.at;timer.callback();
    }
    assert.fail('Unexpected timer loop');
  };
  const hidden=value=>{
    document.hidden=value;document.visibilityState=value?'hidden':'visible';document.dispatchEvent(new Event('visibilitychange'));
  };
  return {controller,scope,events,document,calls,states,correctCalls,mismatches,chain,last,count,send,available,enable,tick,hidden,timers};
}

test('default is off, and capability discovery never starts a microphone',()=>{
  const h=harness();
  assert.equal(h.controller.state.enabled,false);assert.equal(h.count('check'),0);assert.equal(h.count('start'),0);
  h.available();assert.equal(h.controller.state.available,true);assert.equal(h.controller.state.enabled,false);
  assert.equal(h.count('start'),0);
  h.controller.setEnabled(true);assert.equal(h.count('start'),1);assert.equal(h.controller.state.phase,'starting');
  h.send({type:'ready'});assert.equal(h.controller.state.listening,true);
  const checks=h.count('check');h.controller.checkAvailability();assert.equal(h.count('check'),checks);
  assert.deepEqual(Object.keys(h.controller.state).sort(),['available','checking','enabled','listening','phase','reason']);
});

test('enabling can discover capability first, but starts only after a supported reply',()=>{
  const h=harness();h.controller.setEnabled(true);
  assert.equal(h.controller.state.checking,true);assert.equal(h.count('start'),0);
  h.send({type:'availability',available:true,reason:'supported'},h.last('check'));
  assert.equal(h.count('start'),1);
});

test('manual advance or hiding during an off-state capability check resumes it with a fresh token',()=>{
  const h=harness();h.controller.checkAvailability();const old=h.last('check');
  h.controller.configure({mode:'words',chain:word()});const replacement=h.last('check');assert.notEqual(replacement,old);
  h.send({type:'availability',available:true,reason:'supported'},old);assert.equal(h.controller.state.checking,true);
  h.hidden(true);h.send({type:'availability',available:true,reason:'supported'},replacement);
  assert.equal(h.controller.state.checking,false);h.hidden(false);const foreground=h.last('check');assert.notEqual(foreground,replacement);
  h.send({type:'availability',available:true,reason:'supported'},foreground);
  assert.equal(h.controller.state.available,true);assert.equal(h.controller.state.enabled,false);assert.equal(h.count('start'),0);
  h.controller.checkAvailability();const canceled=h.last('check');h.controller.disable();
  h.send({type:'availability',available:true,reason:'supported'},canceled);h.tick(1000);
  assert.equal(h.controller.state.checking,false);assert.equal(h.count('check'),4);
});

test('only an explicit words mode and a strict real-word flag can opt in',()=>{
  for(const mode of [undefined,null,'mixed','random','automatic','stage','WORDS']){
    const h=harness();h.controller.configure({mode,chain:h.chain});h.available();h.controller.setEnabled(true);
    assert.equal(h.controller.state.enabled,false,String(mode));assert.equal(h.count('start'),0,String(mode));
  }
  for(const isWord of [false,undefined,1,'true']){
    const h=harness({chain:{...word(),isWord}});h.available();h.controller.setEnabled(true);
    assert.equal(h.controller.state.enabled,false);assert.equal(h.count('start'),0);
  }
  for(const options of [{visible:false},{paused:true}]){
    const h=harness(options);h.available();h.controller.setEnabled(true);assert.equal(h.count('start'),0);
    assert.equal(h.controller.state.enabled,false);
  }
});

test('switching into mixed mode clears opt-in even when that task happens to be a word',()=>{
  const h=harness();const old=h.enable();h.controller.configure({mode:'mixed',chain:word()});
  assert.equal(h.controller.state.enabled,false);assert.ok(h.calls.some(call=>call.action==='stop'&&call.token===old));
  h.controller.configure({mode:'words',chain:word()});h.tick(5000);assert.equal(h.count('start'),1);
});

test('a browser has no fallback recognizer and reports the app requirement',()=>{
  const h=harness({native:false});let browserCalls=0;
  h.events.SpeechRecognition=class{constructor(){browserCalls++;}};
  h.events.webkitSpeechRecognition=h.events.SpeechRecognition;
  h.controller.checkAvailability();h.controller.setEnabled(true);
  assert.equal(h.controller.state.reason,'android-app-required');assert.equal(h.controller.state.enabled,false);
  assert.equal(h.controller.state.available,false);assert.equal(browserCalls,0);assert.equal(h.count('start'),0);
});

test('partials are never graded, and acceptance stops recognition before its once-only callback',()=>{
  const h=harness();const token=h.enable();
  h.send({type:'partial',...correct});h.tick(5000);
  assert.equal(h.correctCalls.length,0);assert.equal(h.mismatches.length,0);assert.equal(h.count('start'),1);
  h.send({type:'result',...correct});
  assert.equal(h.controller.state.phase,'accepted');assert.equal(h.controller.state.listening,false);
  assert.equal(h.correctCalls.length,0);assert.equal(h.calls.at(-1).action,'stop');assert.equal(h.calls.at(-1).token,token);
  h.send({type:'result',...correct},token);h.tick(199);assert.equal(h.correctCalls.length,0);
  h.tick(1);assert.deepEqual(h.correctCalls,[h.chain]);h.tick(10000);assert.equal(h.correctCalls.length,1);
  assert.equal(h.calls.at(-1).action,'correct');
  h.controller.pause();h.controller.resume();h.controller.setEnabled(true);h.tick(5000);
  assert.equal(h.count('start'),1,'A delivered current word cannot be graded twice.');
});

test('a justified wrong syllable is marked once and retried after a gentle delay',()=>{
  const h=harness();h.enable();
  h.send({type:'result',...correct,alternatives:['Moma']});
  assert.deepEqual(h.mismatches,[{chain:h.chain,index:0}]);assert.equal(h.controller.state.reason,'different-word');
  assert.equal(h.correctCalls.length,0);assert.equal(h.calls.at(-1).action,'stop');
  h.tick(699);assert.equal(h.count('start'),1);h.tick(1);assert.equal(h.count('start'),2);
  h.send({type:'result',...correct,alternatives:['Mamo']});assert.equal(h.mismatches.at(-1).index,1);
});

test('unclear or slow final readings retry without marking an invented syllable',()=>{
  const h=harness();h.enable();
  h.send({type:'result',alternatives:[],confidences:[],speechDurationMs:0,longestPauseMs:0,timingReliable:false});
  assert.equal(h.controller.state.phase,'retrying');assert.equal(h.mismatches.length,0);
  h.tick(700);h.send({type:'result',...correct,longestPauseMs:1500});
  assert.equal(h.controller.state.reason,'not-fluent');assert.equal(h.mismatches.length,0);
  h.tick(700);assert.equal(h.count('start'),3);assert.equal(h.correctCalls.length,0);
});

test('no-match and timeout remain gentle and do not exhaust an attempt limit',()=>{
  const h=harness();h.enable();
  for(let attempt=0;attempt<12;attempt++){
    h.send({type:'error',code:attempt%2?'no-match':'timeout',retryable:true});
    assert.equal(h.controller.state.enabled,true);assert.equal(h.controller.state.phase,'retrying');h.tick(700);
  }
  assert.equal(h.count('start'),13);assert.equal(h.mismatches.length,0);
});

test('stale final, error, and availability events cannot affect a replacement task',()=>{
  const h=harness();const old=h.enable();const oldCheck=h.last('check');
  h.controller.configure({mode:'words',chain:word()});const current=h.last('start');assert.notEqual(current,old);
  h.send({type:'result',...correct},old);h.send({type:'error',code:'permission-denied'},old);
  h.send({type:'availability',available:false,reason:'offline-unavailable'},oldCheck);
  h.tick(1000);assert.equal(h.controller.state.enabled,true);assert.equal(h.correctCalls.length,0);
  h.send({type:'result',...correct},current);h.tick(200);assert.equal(h.correctCalls.length,1);
});

test('undo with the same chain object invalidates pending acceptance and old native tokens',()=>{
  const h=harness();const old=h.enable();h.send({type:'result',...correct},old);
  h.controller.configure({mode:'words',chain:h.chain});const fresh=h.last('start');assert.notEqual(fresh,old);
  h.tick(200);assert.equal(h.correctCalls.length,0);
  h.send({type:'result',...correct},old);h.send({type:'result',...correct},fresh);h.tick(200);
  assert.equal(h.correctCalls.length,1);
  h.controller.configure({mode:'words',chain:h.chain});h.send({type:'result',...correct});h.tick(200);
  assert.equal(h.correctCalls.length,2,'A restored task is independently assessable.');
});

test('advance, disable, pause, or page hiding cancels delayed correct callbacks',()=>{
  for(const action of ['configure','disable','pause','hide']){
    const h=harness();h.enable();h.send({type:'result',...correct});
    if(action==='configure')h.controller.configure({mode:'words',chain:word()});
    else if(action==='hide')h.hidden(true);else h.controller[action]();
    h.tick(200);assert.equal(h.correctCalls.length,0,action);
  }
});

test('hidden and reward pauses stop immediately, preserve opt-in, and resume with fresh tokens',()=>{
  const h=harness();const old=h.enable();h.hidden(true);
  assert.equal(h.controller.state.enabled,true);assert.equal(h.controller.state.reason,'hidden');
  assert.equal(h.calls.at(-1).action,'stop');assert.equal(h.calls.at(-1).token,old);
  h.send({type:'ready'},old);h.send({type:'result',...correct},old);h.tick(1000);assert.equal(h.count('start'),1);
  h.controller.pause();h.hidden(false);h.tick(1000);assert.equal(h.count('start'),1);
  h.controller.resume();const fresh=h.last('start');assert.notEqual(fresh,old);assert.equal(h.count('start'),2);
  h.controller.resume();assert.equal(h.count('start'),2,'Duplicate foreground notifications do not restart recognition.');
  h.send({type:'result',...correct},fresh);h.tick(200);assert.equal(h.correctCalls.length,1);
});

test('late permission callbacks cannot resurrect a paused or disabled session',()=>{
  const h=harness();const permissionToken=h.enable();h.controller.pause();
  h.send({type:'ready'},permissionToken);h.send({type:'result',...correct},permissionToken);h.tick(5000);
  assert.equal(h.controller.state.listening,false);assert.equal(h.count('start'),1);assert.equal(h.correctCalls.length,0);
  h.controller.resume();const resumed=h.last('start');h.controller.disable();
  h.send({type:'ready'},resumed);h.send({type:'result',...correct},resumed);h.tick(5000);
  assert.equal(h.controller.state.enabled,false);assert.equal(h.count('start'),2);assert.equal(h.correctCalls.length,0);
});

test('configure delay prevents reward chimes from reaching the next recognition session',()=>{
  const h=harness();const old=h.enable();
  h.controller.configure({mode:'words',chain:word(),delayMs:650});
  assert.equal(h.controller.state.reason,'settling');assert.equal(h.calls.at(-1).action,'stop');
  h.send({type:'result',...correct},old);h.tick(649);assert.equal(h.count('start'),1);
  h.tick(1);assert.equal(h.count('start'),2);assert.equal(h.correctCalls.length,0);
  h.controller.configure({mode:'words',chain:word(),delayMs:650});h.tick(200);h.controller.disable();h.tick(1000);
  assert.equal(h.count('start'),2,'Turning off also cancels a chime delay.');
});

test('a final or retry timer rechecks externally mutated word context before grading or starting',()=>{
  for(const mutate of [chain=>{chain.isWord=false;},chain=>{chain.text='Mami';},chain=>{chain.syllables[0]='Mo';}]){
    const h=harness();h.enable();mutate(h.chain);h.send({type:'result',...correct});h.tick(1000);
    assert.equal(h.controller.state.enabled,false);assert.equal(h.correctCalls.length,0);assert.equal(h.count('start'),1);
  }
  const h=harness();h.enable();h.send({type:'error',code:'no-match',retryable:true});h.chain.isWord=false;h.tick(700);
  assert.equal(h.count('start'),1);assert.equal(h.controller.state.enabled,false);
});

test('permission denial and unavailable native language/backend stop without nag loops',()=>{
  for(const code of ['permission-denied','android-too-old','offline-unavailable','language-unavailable']){
    const h=harness();h.enable();h.send({type:'error',code,retryable:true});h.tick(60000);
    assert.equal(h.controller.state.enabled,false,code);assert.equal(h.controller.state.reason,code);
    assert.equal(h.count('start'),1);assert.equal(h.correctCalls.length,0);
    assert.equal(h.controller.state.available,code==='permission-denied');
  }
  const h=harness();h.enable();h.send({type:'error',code:'permission-denied'});h.controller.setEnabled(true);
  assert.equal(h.count('start'),2,'Only a fresh explicit opt-in can retry a denied permission.');
});

test('busy, audio, and engine failures back off and stop after repeated failures',()=>{
  const h=harness();h.enable();
  h.send({type:'error',code:'busy',retryable:true});h.tick(999);assert.equal(h.count('start'),1);
  h.tick(1);assert.equal(h.count('start'),2);
  h.send({type:'error',code:'audio',retryable:true});h.tick(1999);assert.equal(h.count('start'),2);
  h.tick(1);assert.equal(h.count('start'),3);
  h.send({type:'error',code:'recognizer-error',retryable:true});h.tick(60000);
  assert.equal(h.controller.state.enabled,false);assert.equal(h.controller.state.phase,'error');assert.equal(h.count('start'),3);
});

test('an interrupted session retries once the foreground remains active',()=>{
  const h=harness();const old=h.enable();h.send({type:'error',code:'interrupted',retryable:true});
  h.tick(700);assert.equal(h.count('start'),2);assert.notEqual(h.last('start'),old);
  h.send({type:'result',...correct},old);h.tick(200);assert.equal(h.correctCalls.length,0);
});

test('state callbacks contain stable codes and never transcripts or untrusted native error text',()=>{
  const h=harness();h.enable();
  h.send({type:'partial',alternatives:['private spoken content'],confidences:[0.9]});
  h.send({type:'error',code:'private spoken content',retryable:true});
  assert.equal(h.controller.state.reason,'recognizer-error');
  assert.ok(h.states.every(state=>!JSON.stringify(state).includes('private spoken content')));
  const other=harness();other.controller.checkAvailability();
  other.send({type:'availability',available:false,reason:'private spoken content'},other.last('check'));
  assert.equal(other.controller.state.reason,'offline-unavailable');
});

test('destroy stops recognition, cancels timers, and removes native/visibility listeners',()=>{
  const h=harness();const old=h.enable();h.controller.destroy();
  h.send({type:'result',...correct},old);h.hidden(true);h.hidden(false);h.tick(5000);
  assert.equal(h.count('start'),1);assert.equal(h.correctCalls.length,0);assert.equal(h.controller.state.enabled,false);
  assert.equal(h.timers.size,0);
});
