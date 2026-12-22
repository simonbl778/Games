import {assessReading} from './speech-assessment.js';

const RETRY_DELAY_MS=700;
const CORRECT_DELAY_MS=200;
const MAX_ENGINE_FAILURES=3;
const UNAVAILABLE=new Set(['android-too-old','offline-unavailable','language-unavailable']);
const ENGINE_ERRORS=new Set(['busy','audio','recognizer-error']);
const NATIVE_ERRORS=new Set([...UNAVAILABLE,...ENGINE_ERRORS,'permission-denied','no-match','timeout','interrupted']);
const ASSESSMENT_REASONS=new Set(['not-fluent','unclear','different-word','incomplete','unsupported']);
let nextToken=0;

function fingerprint(chain){
  return JSON.stringify([chain?.isWord,chain?.text,chain?.count,chain?.syllables]);
}
function delay(value){return Number.isFinite(value)&&value>0?Math.min(value,60000):0;}
function heardWord(detail){
  const top=Array.isArray(detail.alternatives)?detail.alternatives[0]:undefined;
  return typeof top==='string'?Array.from(top.trim()).slice(0,160).join(''):'';
}

/** Optional, strictly on-device reading sessions. Only final native results are assessed. */
export class AutoReading {
  constructor({scope=globalThis,onState=()=>{},onCorrect=()=>{},onMismatch=()=>{},onObservation=()=>{}}={}){
    this.scope=scope;this.events=scope.window||scope;
    this.document=scope.document||this.events.document;
    const timerScope=typeof scope.setTimeout==='function'?scope:this.events;
    this.setTimer=(timerScope.setTimeout||globalThis.setTimeout).bind(timerScope);
    this.clearTimer=(timerScope.clearTimeout||globalThis.clearTimeout).bind(timerScope);
    Object.assign(this,{onState,onCorrect,onMismatch,onObservation});
    this.mode=undefined;this.chain=null;this.visible=true;this.paused=false;
    this.enabled=false;this.available=false;this.availabilityKnown=false;
    this.availabilityRequested=false;
    this.availabilityReason='android-app-required';this.generation=0;
    this.task=null;this.timer=null;this.nativeListening=false;
    this.accepted=false;this.delivered=false;this.engineFailures=0;this.delayMs=0;
    this.pageHidden=Boolean(this.document?.hidden||this.document?.visibilityState==='hidden');
    this.handleEvent=event=>this.receive(event.detail);
    this.handleVisibility=()=>{
      const hidden=Boolean(this.document?.hidden||this.document?.visibilityState==='hidden');
      if(hidden===this.pageHidden)return;
      this.pageHidden=hidden;this.cancel();this.discardPendingAcceptance();
      this.drive();
    };
    this.events.addEventListener?.('silben-speech',this.handleEvent);
    this.document?.addEventListener?.('visibilitychange',this.handleVisibility);
    this.state=null;this.emit('off','disabled');
  }

  get backend(){
    const native=this.events.SilbenSpeech;
    return ['check','start','stop'].every(name=>typeof native?.[name]==='function')?native:null;
  }
  eligible(){return this.mode==='words'&&this.chain?.isWord===true;}
  contextUnchanged(){return this.eligible()&&fingerprint(this.chain)===this.chainFingerprint;}
  active(){return this.visible&&!this.pageHidden&&!this.paused;}
  canRun(){return this.enabled&&this.contextUnchanged()&&this.active();}

  // Observer callbacks may synchronously advance, undo, hide or disable a task.
  canContinue(task){
    if(this.task!==task||task.generation!==this.generation)return false;
    if(this.canRun())return true;
    this.cancel();this.discardPendingAcceptance();this.drive();return false;
  }

  /** Every configure call is a new task, even if undo restores the same object. */
  configure({mode,chain,visible=true,paused=false,delayMs=0}={}){
    this.cancel();
    Object.assign(this,{mode,chain,visible:visible===true,paused:paused===true,delayMs:delay(delayMs)});
    this.chainFingerprint=fingerprint(chain);
    this.accepted=false;this.delivered=false;this.engineFailures=0;
    if(!this.eligible())this.enabled=false;
    this.drive();
    return this.state;
  }

  setEnabled(value){
    this.cancel();this.discardPendingAcceptance();this.engineFailures=0;
    if(value!==true)this.availabilityRequested=false;
    this.enabled=value===true&&this.contextUnchanged()&&this.active();
    this.drive();
    return this.state;
  }

  /** Capability discovery never starts recognition or requests microphone permission. */
  checkAvailability(){
    // Native checks supersede recognition. Do not disturb a live or scheduled session.
    if(this.enabled&&(this.task?.kind==='start'||this.timer!==null||this.accepted))return this.state;
    if(this.task?.kind==='check')return this.state;
    this.cancel();this.availabilityRequested=true;this.drive();
    return this.state;
  }

  pause(){
    this.paused=true;this.cancel();this.discardPendingAcceptance();this.drive();
    return this.state;
  }
  resume(){
    if(!this.paused)return this.state;
    this.paused=false;this.cancel();this.drive();
    return this.state;
  }
  disable(){return this.setEnabled(false);}

  destroy(){
    this.disable();
    this.events.removeEventListener?.('silben-speech',this.handleEvent);
    this.document?.removeEventListener?.('visibilitychange',this.handleVisibility);
  }

  emit(phase,reason){
    const state=Object.freeze({enabled:this.enabled,available:this.available,
      checking:this.task?.kind==='check',listening:this.nativeListening,phase,reason});
    if(this.state&&Object.keys(state).every(key=>state[key]===this.state[key]))return;
    this.state=state;this.onState(state);
  }

  cancel(){
    this.generation++;
    if(this.timer!==null){this.clearTimer(this.timer);this.timer=null;}
    const old=this.task;this.task=null;this.nativeListening=false;
    if(old){try{old.backend.stop(old.token);}catch{/* Cancellation is best effort. */}}
  }
  discardPendingAcceptance(){if(!this.delivered)this.accepted=false;}

  schedule(callback,milliseconds){
    const generation=this.generation;
    const timer=this.setTimer(()=>{
      if(this.timer===timer)this.timer=null;
      if(generation!==this.generation)return;
      if(!this.contextUnchanged()||!this.active()){this.cancel();this.discardPendingAcceptance();this.drive();return;}
      callback();
    },milliseconds);
    this.timer=timer;
  }

  drive(){
    const eligible=this.contextUnchanged();
    if(!eligible)this.enabled=false;
    // A quick manual advance may cancel an optional capability check. Finish it
    // with a fresh token when visible, without ever starting the microphone.
    if(this.availabilityRequested&&this.active()){this.beginCheck();return;}
    if(!eligible){
      this.emit('off',this.mode==='words'?'word-required':'words-only');return;
    }
    if(!this.active()){
      this.emit('off',this.paused?'paused':'hidden');return;
    }
    if(!this.enabled){
      this.emit(this.availabilityKnown&&!this.available?'unsupported':'off',
        this.availabilityKnown&&!this.available?this.availabilityReason:'disabled');return;
    }
    if(!this.backend){this.unavailable('android-app-required');return;}
    if(!this.availabilityKnown){this.beginCheck();return;}
    if(!this.available){this.unavailable(this.availabilityReason);return;}
    if(this.accepted){this.emit('accepted','correct');return;}
    const generation=this.generation;
    this.emit('starting',this.delayMs?'settling':'starting');
    if(generation!==this.generation)return;
    if(this.delayMs)this.schedule(()=>this.beginStart(),this.delayMs);
    else this.beginStart();
  }

  beginCheck(){
    const backend=this.backend;
    if(!backend){this.unavailable('android-app-required');return;}
    this.availabilityRequested=true;
    const task={token:++nextToken,kind:'check',generation:this.generation,backend};
    this.task=task;this.emit('checking','checking');
    if(this.task!==task)return;
    try{backend.check(task.token);}catch{if(this.task===task)this.unavailable('offline-unavailable');}
  }

  beginStart(){
    if(!this.canRun()){this.drive();return;}
    const backend=this.backend;
    if(!backend){this.unavailable('android-app-required');return;}
    const task={token:++nextToken,kind:'start',generation:this.generation,backend};
    this.task=task;this.emit('starting','starting');
    if(this.task!==task)return;
    try{backend.start(task.token);}catch{if(this.task===task)this.fail('recognizer-error',true);}
  }

  unavailable(reason){
    this.cancel();this.discardPendingAcceptance();
    this.available=false;this.availabilityKnown=true;this.availabilityReason=reason;
    this.availabilityRequested=false;
    this.enabled=false;this.emit('unsupported',reason);
  }

  receive(detail){
    const task=this.task;
    if(!task||!detail||detail.token!==task.token||task.generation!==this.generation)return;
    if(task.kind==='check'){
      if(detail.type!=='availability')return;
      this.cancel();this.availabilityRequested=false;this.availabilityKnown=true;
      this.available=detail.available===true;
      this.availabilityReason=this.available?'supported':UNAVAILABLE.has(detail.reason)?detail.reason:'offline-unavailable';
      if(!this.available){this.unavailable(this.availabilityReason);return;}
      this.drive();return;
    }
    if(!this.canRun()){this.cancel();this.discardPendingAcceptance();this.drive();return;}
    if(task.resultReceived)return;
    if(detail.type==='ready'||detail.type==='begin'){
      if(task.endReceived)return;
      this.nativeListening=true;this.emit('listening','listening');return;
    }
    if(detail.type==='end'){
      task.endReceived=true;this.nativeListening=false;
      this.emit('evaluating','processing');return;
    }
    if(detail.type==='partial')return;
    if(detail.type==='error'){this.fail(detail.code,detail.retryable===true);return;}
    if(detail.type!=='result'||detail.isFinal===false||detail.final===false)return;
    task.resultReceived=true;task.endReceived=true;this.nativeListening=false;
    this.emit('evaluating','processing');
    if(!this.canContinue(task))return;
    const chain=this.chain;
    let assessment;
    try{assessment=assessReading(chain,detail);}
    catch{assessment={kind:'uncertain',reason:'unclear'};}
    const kind=['correct','retry','uncertain'].includes(assessment?.kind)?assessment.kind:'uncertain';
    const reason=kind==='correct'?'match':ASSESSMENT_REASONS.has(assessment?.reason)?assessment.reason:'unclear';
    this.onObservation(Object.freeze({chain,heard:heardWord(detail),kind,reason}));
    if(!this.canContinue(task))return;
    this.engineFailures=0;
    if(kind==='correct'){this.accept();return;}
    const index=assessment?.syllableIndex;
    const mismatch=kind==='retry'&&Number.isInteger(index)&&index>=0&&index<chain.syllables?.length;
    this.retry(reason,RETRY_DELAY_MS,mismatch?()=>this.onMismatch(chain,index):null);
  }

  accept(){
    this.cancel();this.accepted=true;
    const generation=this.generation,chain=this.chain;
    this.emit('accepted','correct');
    if(generation!==this.generation||!this.canRun())return;
    this.schedule(()=>{
      if(!this.enabled||!this.accepted||this.delivered)return;
      this.delivered=true;this.onCorrect(chain);
    },CORRECT_DELAY_MS);
  }

  retry(reason,milliseconds,onMismatch=null){
    this.cancel();this.discardPendingAcceptance();
    if(!this.canRun()){this.drive();return;}
    const generation=this.generation;
    this.emit('retrying',reason);
    if(generation!==this.generation)return;
    onMismatch?.();
    if(generation!==this.generation)return;
    this.schedule(()=>this.beginStart(),milliseconds);
  }

  fail(code,retryable){
    const reason=NATIVE_ERRORS.has(code)?code:'recognizer-error';
    if(UNAVAILABLE.has(reason)){this.unavailable(reason);return;}
    if(reason==='permission-denied'){
      this.cancel();this.discardPendingAcceptance();this.enabled=false;this.emit('error',reason);return;
    }
    if(reason==='no-match'||reason==='timeout'||reason==='interrupted'){
      this.engineFailures=0;
      this.retry(reason,RETRY_DELAY_MS);return;
    }
    if(retryable&&ENGINE_ERRORS.has(reason)&&++this.engineFailures<MAX_ENGINE_FAILURES){
      this.retry(reason,1000*this.engineFailures);return;
    }
    this.cancel();this.discardPendingAcceptance();this.enabled=false;this.emit('error',reason);
  }
}
