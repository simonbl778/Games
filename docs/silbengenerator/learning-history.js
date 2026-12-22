/** Confirmed, completed practice only. This module never retains speech or audio. */
export const READERS=Object.freeze([
  Object.freeze({id:'luis',name:'Luis'}),Object.freeze({id:'viola',name:'Viola'})
]);
const READER_IDS=new Set(READERS.map(reader=>reader.id));
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PART=/^[a-zäöüß]{1,24}$/u;
const SESSION_KEYS=['version','id','reader','startedAt','finishedAt','day','levelId','practiceMode','tasks'];
const TASK_KEYS=['syllables','elapsedMs','timed','source'];
const MODES=new Set(['auto','words','mixed']);
const MAX_SESSIONS=20000,MAX_TASKS=2000,MAX_BYTES=8*1024*1024;
const DEFAULT_KEY='silbengenerator.learning-history.v1';
const collator=new Intl.Collator('de',{sensitivity:'variant'});

function exactKeys(value,keys){
  return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
}
function timestamp(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value))return null;
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return null;
  const canonical=date.toISOString();
  // Date can silently roll an impossible day into the following month.
  return !canonical.startsWith('0000-')&&canonical.slice(0,19)===value.slice(0,19)?value:null;
}
const timeKey=value=>value.replace(/(?:\.(\d{1,6}))?Z$/,(_,fraction='')=>`.${fraction.padEnd(6,'0')}Z`);
function validDay(value){
  return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
    Number.isFinite(Date.parse(`${value}T00:00:00.000Z`))&&new Date(`${value}T00:00:00.000Z`).toISOString().slice(0,10)===value;
}
function localDay(date){
  return `${String(date.getFullYear()).padStart(4,'0')}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
function uuid(){
  if(typeof globalThis.crypto?.randomUUID==='function')return globalThis.crypto.randomUUID();
  const bytes=new Uint8Array(16);
  if(typeof globalThis.crypto?.getRandomValues==='function')globalThis.crypto.getRandomValues(bytes);
  else for(let index=0;index<bytes.length;index++)bytes[index]=Math.floor(Math.random()*256);
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
function normalizedTask(value){
  if(!exactKeys(value,TASK_KEYS)||!Array.isArray(value.syllables)||value.syllables.length<1||value.syllables.length>5||
    Array.from(value.syllables).some(part=>typeof part!=='string'||!PART.test(part))||
    !Number.isInteger(value.elapsedMs)||value.elapsedMs<0||value.elapsedMs>86400000||
    typeof value.timed!=='boolean'||(value.timed&&(value.elapsedMs<200||value.elapsedMs>10000))||
    !['manual','auto'].includes(value.source))return null;
  return {syllables:[...value.syllables],elapsedMs:value.elapsedMs,timed:value.timed,source:value.source};
}

/** Strict wire schema: unexpected fields, including transcripts, are rejected. */
export function validateSession(value){
  if(!exactKeys(value,SESSION_KEYS)||value.version!==1||typeof value.id!=='string'||!UUID.test(value.id)||
    !READER_IDS.has(value.reader)||typeof value.levelId!=='string'||value.levelId.length<1||value.levelId.length>64||
    !value.levelId.trim()||/[\u0000-\u001f\ud800-\udfff]/u.test(value.levelId)||!MODES.has(value.practiceMode)||
    !Array.isArray(value.tasks)||value.tasks.length<1||value.tasks.length>MAX_TASKS||!validDay(value.day))return null;
  const startedAt=timestamp(value.startedAt),finishedAt=timestamp(value.finishedAt);
  if(!startedAt||!finishedAt||timeKey(finishedAt)<timeKey(startedAt))return null;
  const tasks=Array.from(value.tasks,normalizedTask);
  if(tasks.some(task=>task===null))return null;
  return {version:1,id:value.id.toLowerCase(),reader:value.reader,startedAt,finishedAt,
    day:value.day,levelId:value.levelId,practiceMode:value.practiceMode,tasks};
}

/** Capture the finishing device's local day once; receiving phones preserve it. */
export function buildSession({reader,startedAt,finishedAt,levelId,practiceMode,tasks,id}={}){
  try{
    const start=new Date(startedAt),finish=new Date(finishedAt);
    if(!Number.isFinite(start.getTime())||!Number.isFinite(finish.getTime())||!Array.isArray(tasks))return null;
    return validateSession({version:1,id:id===undefined?uuid():id,reader,
      startedAt:start.toISOString(),finishedAt:finish.toISOString(),day:localDay(finish),levelId,practiceMode,
      tasks:tasks.map(task=>{
        if(!exactKeys(task,TASK_KEYS)||!Array.isArray(task.syllables)||typeof task.timed!=='boolean')return null;
        return {...task,syllables:task.syllables.map(part=>typeof part==='string'?part.toLowerCase().normalize('NFC'):part),
          timed:task.timed&&task.elapsedMs>=200&&task.elapsedMs<=10000};
      })});
  }catch{return null;}
}

/** Clicks estimate familiarity and pace, never pronunciation or reading accuracy. */
export function aggregateHistory(sessions,reader){
  const empty={totalSyllables:0,totalSessions:0,days:[],syllables:[]};
  if(!Array.isArray(sessions)||!READER_IDS.has(reader))return empty;
  if(sessions.length>MAX_SESSIONS)throw new RangeError('Zu viele Übungseinheiten.');
  const seen=new Set(),days=new Map(),parts=new Map();
  let totalSyllables=0,totalSessions=0;
  for(const candidate of sessions){
    const session=validateSession(candidate);
    if(!session||session.reader!==reader||seen.has(session.id))continue;
    seen.add(session.id);totalSessions++;
    const day=days.get(session.day)||{day:session.day,syllables:0,stars:0,sessions:0};
    day.sessions++;
    for(const task of session.tasks){
      totalSyllables+=task.syllables.length;day.syllables+=task.syllables.length;
      for(const syllable of task.syllables){
        const part=parts.get(syllable)||{syllable,count:0,timedCount:0,totalMs:0};
        part.count++;
        if(task.timed){part.timedCount++;part.totalMs+=task.elapsedMs/task.syllables.length;}
        parts.set(syllable,part);
      }
    }
    day.stars=Math.floor(day.syllables/100);days.set(session.day,day);
  }
  const syllables=[...parts.values()].map(({syllable,count,timedCount,totalMs})=>{
    const averageMs=timedCount>=3?totalMs/timedCount:null;
    const base=count<5?1.5:count<20?1.2:count<50?1:0.75;
    const pace=averageMs===null?0:Math.min(0.5,Math.max(0,(averageMs-600)/2400));
    return {syllable,count,timedCount,averageMs,
      status:count<5?'Noch kennenlernen':count<20?'Wird vertrauter':'Schon oft geübt',
      weight:Math.min(2,Math.max(0.75,base+pace))};
  }).sort((a,b)=>collator.compare(a.syllable,b.syllable));
  return {totalSyllables,totalSessions,days:[...days.values()].sort((a,b)=>a.day.localeCompare(b.day)),syllables};
}

const bytes=text=>new TextEncoder().encode(text).length;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

/** One local write commits both immutable sessions and explicit upload consent. */
export class LearningHistory {
  constructor({storage,key=DEFAULT_KEY}={}){
    this.error=null;this.key=key;
    try{this.storage=storage===undefined?globalThis.localStorage:storage;}catch{this.storage=null;}
    this.read();
  }
  fail(error){this.error=error;return {ok:false,error};}
  read(){
    if(typeof this.storage?.getItem!=='function'||typeof this.storage?.setItem!=='function'){
      this.fail('storage-unavailable');return null;
    }
    let raw;
    try{raw=this.storage.getItem(this.key);}catch{this.fail('storage-read-failed');return null;}
    if(raw===null)return {version:1,sessions:[],pending:[]};
    try{
      if(typeof raw!=='string'||raw.length>MAX_BYTES||bytes(raw)>MAX_BYTES){this.fail('capacity');return null;}
      const state=JSON.parse(raw);
      if(!exactKeys(state,['version','sessions','pending'])||state.version!==1||!Array.isArray(state.sessions)||
        !Array.isArray(state.pending)){this.fail('invalid-storage');return null;}
      if(state.sessions.length>MAX_SESSIONS||state.pending.length>MAX_SESSIONS){this.fail('capacity');return null;}
      const sessions=Array.from(state.sessions,validateSession),ids=new Set();
      for(const session of sessions){
        if(!session||ids.has(session.id)){this.fail('invalid-storage');return null;}
        ids.add(session.id);
      }
      const pending=[],seen=new Set();
      for(const id of state.pending){
        if(typeof id!=='string'||!UUID.test(id)||!ids.has(id.toLowerCase())||seen.has(id.toLowerCase())){
          this.fail('invalid-storage');return null;
        }
        pending.push(id.toLowerCase());seen.add(id.toLowerCase());
      }
      return {version:1,sessions,pending};
    }catch{this.fail('invalid-storage');return null;}
  }
  write(state){
    if(state.sessions.length>MAX_SESSIONS)return this.fail('capacity');
    let raw;
    try{raw=JSON.stringify(state);if(bytes(raw)>MAX_BYTES)return this.fail('capacity');}
    catch{return this.fail('invalid-session');}
    try{this.storage.setItem(this.key,raw);}catch{return this.fail('storage-write-failed');}
    this.error=null;return {ok:true};
  }
  list(reader){
    const state=this.read();
    return state?state.sessions.filter(session=>reader===undefined||session.reader===reader):[];
  }
  pending(){
    const state=this.read();if(!state)return [];
    const pending=new Set(state.pending);return state.sessions.filter(session=>pending.has(session.id));
  }
  save(value,{upload=false}={}){
    const session=validateSession(value);if(!session)return this.fail('invalid-session');
    const state=this.read();if(!state)return {ok:false,error:this.error};
    const existing=state.sessions.find(item=>item.id===session.id);
    if(existing&&!same(existing,session))return this.fail('session-conflict');
    if(!existing)state.sessions.push(session);
    if(upload===true&&!state.pending.includes(session.id))state.pending.push(session.id);
    return this.write(state);
  }
  merge(remoteSessions,{accepted=[]}={}){
    if(!Array.isArray(remoteSessions)||!Array.isArray(accepted))return this.fail('invalid-remote');
    if(remoteSessions.length>MAX_SESSIONS||accepted.length>MAX_SESSIONS)return this.fail('capacity');
    const incoming=Array.from(remoteSessions,validateSession);
    if(incoming.some(session=>session===null))return this.fail('invalid-remote');
    if(Array.from(accepted).some(id=>typeof id!=='string'||!UUID.test(id)))return this.fail('invalid-acknowledgement');
    const state=this.read();if(!state)return {ok:false,error:this.error};
    const sessions=new Map(state.sessions.map(session=>[session.id,session]));
    const acknowledgements=new Set(accepted.map(id=>id.toLowerCase()));
    const returned=new Set(incoming.map(session=>session.id));
    if(state.pending.some(id=>acknowledgements.has(id)&&!returned.has(id)))return this.fail('invalid-acknowledgement');
    for(const session of incoming){
      const existing=sessions.get(session.id);
      if(existing&&!same(existing,session))return this.fail('session-conflict');
      sessions.set(session.id,session);
    }
    if(sessions.size>MAX_SESSIONS)return this.fail('capacity');
    state.sessions=[...sessions.values()];
    // Unknown or local-only IDs cannot create consent or delete local history.
    state.pending=state.pending.filter(id=>!acknowledgements.has(id));
    return this.write(state);
  }
}
