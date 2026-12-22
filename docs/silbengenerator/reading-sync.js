/** Optional Android LAN bridge. Browser play never sends learning data. */
export class ReadingSync {
  constructor({scope=globalThis,history,onState=()=>{}}={}){
    this.scope=scope;this.events=scope.window||scope;this.bridge=this.events.SilbenSync;
    this.history=history;this.onState=onState;this.sequence=0;this.requests=new Map();
    this.configured=false;this.running=null;this.generation=0;this.again=false;
    this.listener=event=>{
      const detail=event.detail,request=this.requests.get(detail?.token);
      if(!request)return;
      this.requests.delete(detail.token);clearTimeout(request.timer);
      if(detail.type==='error')request.reject(new Error(detail.code||'unreachable'));
      else if(detail.type===request.type)request.resolve(detail);
      else request.reject(new Error('invalid-data'));
    };
    this.events.addEventListener('silben-sync',this.listener);
  }
  emit(code){this.onState({code,configured:this.configured,supported:!!this.bridge,pending:this.history.pending().length});}
  call(method,value,type){
    if(!this.bridge||typeof this.bridge[method]!=='function')return Promise.reject(new Error('unsupported'));
    const token=++this.sequence;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.requests.delete(token);reject(new Error('unreachable'));},method==='sync'?45000:10000);
      this.requests.set(token,{resolve,reject,timer,type});
      try{if(value===undefined)this.bridge[method](token);else this.bridge[method](token,value);}
      catch{this.requests.delete(token);clearTimeout(timer);reject(new Error('unreachable'));}
    });
  }
  async check(){
    if(!this.bridge){this.emit('unsupported');return false;}
    try{const state=await this.call('status',undefined,'status');this.configured=state.configured===true;this.emit(this.configured?'ready':'not-configured');return this.configured;}
    catch(error){this.emit(error.message);return false;}
  }
  async configure(code){
    if(this.running)throw new Error('busy');
    const state=await this.call('configure',code.trim(),'configured');
    this.configured=state.configured===true;this.generation++;this.emit('ready');
    return this.configured;
  }
  async clear(){
    if(this.running)throw new Error('busy');
    await this.call('clear',undefined,'configured');this.generation++;this.configured=false;this.emit('not-configured');
  }
  run(){
    if(this.running){this.again=true;return this.running;}
    if(!this.bridge||!this.configured){this.emit(this.bridge?'not-configured':'unsupported');return Promise.resolve(false);}
    const generation=this.generation;
    this.running=(async()=>{
      let success=false;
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
          if(!result||!Array.isArray(result.sessions)||!Array.isArray(result.accepted)||result.accepted.some(id=>typeof id!=='string'))throw new Error('invalid-data');
          const accepted=result.accepted.filter(id=>sent.has(id));
          const merged=this.history.merge(result.sessions,{accepted});
          if(merged===false||merged?.ok===false)throw new Error(['storage-unavailable','storage-read-failed','storage-write-failed','capacity'].includes(merged?.error)?'storage':'invalid-data');
          // A server must acknowledge every sent record; do not loop forever
          // on an incomplete response or silently drop a consented record.
          if(accepted.length!==sent.size)throw new Error('invalid-data');
          success=true;this.emit('synced');
        }while(this.again||this.history.pending().length>0);
        return success;
      }catch(error){this.emit(error.message);return false;}
      finally{this.running=null;}
    })();
    return this.running;
  }
}
