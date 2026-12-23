const SUCCESS_KEY='silbengenerator.sync-success.v1';
const ERROR_CODES=new Set(['unsupported','not-configured','wifi-required','unreachable','pairing-invalid',
  'server-mismatch','invalid-data','storage','busy','interrupted']);
const errorCode=error=>ERROR_CODES.has(error?.message)?error.message:'unreachable';
let nextToken=0;

/** Optional Android LAN bridge. Browser play never sends learning data. */
export class ReadingSync {
  constructor({scope=globalThis,history,onState=()=>{},storage,now=()=>Date.now()}={}){
    this.scope=scope;this.events=scope.window||scope;this.bridge=this.events.SilbenSync;
    this.history=history;this.onState=onState;this.sequence=0;this.requests=new Map();
    this.configured=false;this.running=null;this.generation=0;this.again=false;this.pairing=false;this.statusSequence=0;
    this.now=now;this.storage=storage;
    if(storage===undefined){
      for(const source of [scope,this.events,globalThis]){
        try{if(source.localStorage){this.storage=source.localStorage;break;}}catch{/* Optional metadata storage. */}
      }
    }
    this.lastSuccessAt=null;
    try{
      const saved=this.storage?.getItem(SUCCESS_KEY);
      if(typeof saved==='string'&&Number.isFinite(Date.parse(saved))&&new Date(saved).toISOString()===saved)this.lastSuccessAt=saved;
    }catch{/* A missing timestamp never prevents practice or sync. */}
    this.listener=event=>{
      const detail=event.detail,request=this.requests.get(detail?.token);
      if(!request)return;
      this.requests.delete(detail.token);clearTimeout(request.timer);
      if(detail.type==='error')request.reject(new Error(ERROR_CODES.has(detail.code)?detail.code:'unreachable'));
      else if(detail.type===request.type)request.resolve(detail);
      else request.reject(new Error('invalid-data'));
    };
    this.events.addEventListener('silben-sync',this.listener);
  }
  emit(code){this.onState({code,configured:this.configured,supported:!!this.bridge,
    pending:this.history.pending().length,lastSuccessAt:this.lastSuccessAt});}
  resetSuccess(){
    this.lastSuccessAt=null;
    try{if(typeof this.storage?.removeItem==='function'){this.storage.removeItem(SUCCESS_KEY);return;}}catch{/* Try a tombstone if removal is blocked. */}
    try{this.storage?.setItem(SUCCESS_KEY,'');}catch{/* In-memory state still reflects the new pairing. */}
  }
  recordSuccess(){
    let stamp;
    try{stamp=new Date(this.now()).toISOString();}catch{return;}
    this.lastSuccessAt=stamp;
    try{this.storage?.setItem(SUCCESS_KEY,stamp);}catch{/* Metadata failure does not undo a successful history merge. */}
  }
  invalidateChecks(){
    this.statusSequence++;
    for(const [token,request] of this.requests){
      if(request.type!=='status')continue;
      this.requests.delete(token);clearTimeout(request.timer);request.reject(new Error('interrupted'));
    }
  }
  call(method,value,type){
    if(!this.bridge||typeof this.bridge[method]!=='function')return Promise.reject(new Error('unsupported'));
    const token=++nextToken;this.sequence=token;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.requests.delete(token);reject(new Error('unreachable'));},method==='sync'?45000:10000);
      this.requests.set(token,{resolve,reject,timer,type});
      try{if(value===undefined)this.bridge[method](token);else this.bridge[method](token,value);}
      catch{this.requests.delete(token);clearTimeout(timer);reject(new Error('unreachable'));}
    });
  }
  async check(){
    if(!this.bridge){this.emit('unsupported');return false;}
    if(this.pairing){this.emit('pairing');return false;}
    if(this.running)return this.configured;
    this.invalidateChecks();
    const generation=this.generation,status=++this.statusSequence;
    const current=()=>generation===this.generation&&status===this.statusSequence&&!this.pairing&&!this.running;
    try{
      const state=await this.call('status',undefined,'status');
      if(!current())return false;
      if(typeof state.configured!=='boolean')throw new Error('invalid-data');
      this.configured=state.configured;
      if(!this.configured)this.resetSuccess();
      this.emit(this.configured?'ready':'not-configured');return this.configured;
    }catch(error){if(current())this.emit(errorCode(error));return false;}
  }
  async configure(code){
    if(this.running||this.pairing)throw new Error('busy');
    const generation=++this.generation;this.invalidateChecks();this.pairing=true;this.emit('pairing');
    try{
      if(typeof code!=='string')throw new Error('pairing-invalid');
      const state=await this.call('configure',code.trim(),'configured');
      if(generation!==this.generation)return false;
      if(typeof state.configured!=='boolean')throw new Error('invalid-data');
      this.configured=state.configured;
      if(this.configured)this.resetSuccess();
      this.pairing=false;this.emit(this.configured?'ready':'not-configured');return this.configured;
    }catch(error){if(generation===this.generation){this.pairing=false;this.emit(errorCode(error));}throw error;}
    finally{if(generation===this.generation)this.pairing=false;}
  }
  async clear(){
    if(this.running||this.pairing)throw new Error('busy');
    const generation=++this.generation;this.invalidateChecks();this.pairing=true;this.emit('pairing');
    try{
      const state=await this.call('clear',undefined,'configured');
      if(generation!==this.generation)return false;
      if(state.configured!==false)throw new Error('invalid-data');
      this.configured=false;this.resetSuccess();this.pairing=false;this.emit('not-configured');return true;
    }catch(error){if(generation===this.generation){this.pairing=false;this.emit(errorCode(error));}throw error;}
    finally{if(generation===this.generation)this.pairing=false;}
  }
  run(){
    if(this.pairing){this.emit('pairing');return Promise.resolve(false);}
    if(this.running){this.again=true;return this.running;}
    if(!this.bridge||!this.configured){this.emit(this.bridge?'not-configured':'unsupported');return Promise.resolve(false);}
    this.invalidateChecks();
    const generation=this.generation;
    this.running=(async()=>{
      try{
        do{
          this.again=false;this.emit('syncing');
          const pending=[];
          for(const session of this.history.pending().slice(0,200)){
            if(new TextEncoder().encode(JSON.stringify({sessions:[...pending,session]})).length>2*1024*1024-1024)break;
            pending.push(session);
          }
          if(!pending.length&&this.history.pending().length)throw new Error('invalid-data');
          const sent=new Set(pending.map(session=>session.id));
          const response=await this.call('sync',JSON.stringify({sessions:pending}),'result');
          if(generation!==this.generation)return false;
          const result=response.result;
          if(!result||!Array.isArray(result.sessions)||!Array.isArray(result.accepted)||Array.from(result.accepted).some(id=>typeof id!=='string'))throw new Error('invalid-data');
          const accepted=[...new Set(result.accepted.filter(id=>sent.has(id)))];
          if(accepted.length!==sent.size)throw new Error('invalid-data');
          const merged=this.history.merge(result.sessions,{accepted});
          if(merged===false||merged?.ok===false)throw new Error(['storage-unavailable','storage-read-failed','storage-write-failed','capacity'].includes(merged?.error)?'storage':'invalid-data');
          // A server must acknowledge every sent record; do not loop forever
          // on an incomplete response or silently drop a consented record.
          if(merged!==true&&merged?.ok!==true||this.history.pending().some(session=>sent.has(session.id)))throw new Error('invalid-data');
        }while(this.again||this.history.pending().length>0);
        if(generation!==this.generation)return false;
        this.recordSuccess();this.emit('synced');return true;
      }catch(error){if(generation===this.generation)this.emit(errorCode(error));return false;}
      finally{this.running=null;}
    })();
    return this.running;
  }
}
