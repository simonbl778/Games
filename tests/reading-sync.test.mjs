import test from 'node:test';
import assert from 'node:assert/strict';
import {ReadingSync} from '../docs/silbengenerator/reading-sync.js';
import {LearningHistory,buildSession} from '../docs/silbengenerator/learning-history.js';

const SUCCESS_KEY='silbengenerator.sync-success.v1';
const oldSuccess='2026-07-14T12:00:00.000Z';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function metadataStorage(initial){
 const values=new Map(initial===undefined?[]:[[SUCCESS_KEY,initial]]);
 return{values,writes:[],removals:[],failRead:false,failWrite:false,failRemove:false,
  getItem(key){if(this.failRead)throw Error('blocked');return values.get(key)??null;},
  setItem(key,value){if(this.failWrite)throw Error('quota');this.writes.push({key,value});values.set(key,value);},
  removeItem(key){if(this.failRemove)throw Error('blocked');this.removals.push(key);values.delete(key);}};
}
function fixture({storage,now=()=>Date.UTC(2026,6,14,13),status=true,history:providedHistory}={}){
 const events=new EventTarget(),calls=[],states=[],queued=[],remote=[],statusCalls=[],pairCalls=[],clearCalls=[];
 const emit=detail=>{const event=new Event('silben-sync');Object.assign(event,{detail});events.dispatchEvent(event);};
 const history=providedHistory||{pending:()=>[...queued],merge(sessions,{accepted}){remote.push(...sessions);for(let i=queued.length-1;i>=0;i--)if(accepted.includes(queued[i].id))queued.splice(i,1);return{ok:true};}};
 events.SilbenSync={status(token){statusCalls.push({token});if(status!==null)emit({token,type:'status',configured:status});},
  sync(token,json){calls.push({token,body:JSON.parse(json)});},
  configure(token,code){pairCalls.push({token,code});},clear(token){clearCalls.push({token});}};
 const sync=new ReadingSync({scope:events,history,storage,now,onState:state=>states.push(state)});
 const reply=(call,extra={})=>emit({token:call.token,type:'result',result:{serverId:'pi',sessions:call.body.sessions,accepted:call.body.sessions.map(s=>s.id),...extra}});
 return{sync,events,emit,history,calls,states,queued,remote,statusCalls,pairCalls,clearCalls,reply};
}
test('ohne native WLAN-Schnittstelle werden keine Lernstände gesendet',async()=>{
 const events=new EventTarget();let reads=0;
 const sync=new ReadingSync({scope:events,history:{pending(){reads++;return[];}}});
 assert.equal(await sync.check(),false);assert.equal(await sync.run(),false);assert.ok(reads>0);
});
test('Abgleich sendet nur vorgemerkte Übungen und ignoriert fremde Antworttokens',async()=>{
 const f=fixture();f.queued.push({id:'released'});await f.sync.check();const run=f.sync.run();
 assert.deepEqual(f.calls[0].body,{sessions:[{id:'released'}]});
 f.emit({token:f.calls[0].token+50,type:'error',code:'unreachable'});assert.equal(f.queued.length,1);
 f.reply(f.calls[0]);assert.equal(await run,true);assert.equal(f.queued.length,0);assert.equal(f.states.at(-1).code,'synced');
});
test('WLAN-Ausfall erhält die Freigabe und lässt einen späteren Versuch zu',async()=>{
 const f=fixture();f.queued.push({id:'keep'});await f.sync.check();let run=f.sync.run();
 f.emit({token:f.calls[0].token,type:'error',code:'wifi-required'});assert.equal(await run,false);assert.equal(f.queued.length,1);assert.equal(f.states.at(-1).code,'wifi-required');
 run=f.sync.run();f.reply(f.calls[1]);assert.equal(await run,true);assert.equal(f.queued.length,0);
});
test('während laufendem Abgleich neu freigegebene Übungen folgen im nächsten Batch',async()=>{
 const f=fixture();f.queued.push({id:'first'});await f.sync.check();const run=f.sync.run();f.queued.push({id:'second'});assert.equal(f.sync.run(),run);f.reply(f.calls[0]);
 await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(f.calls[1].body.sessions,[{id:'second'}]);f.reply(f.calls[1]);assert.equal(await run,true);assert.equal(f.calls.length,2);
});
test('fehlende Quittung oder Speicherfehler wird nicht als erfolgreicher Abgleich ausgegeben',async()=>{
 const f=fixture();f.queued.push({id:'keep'});await f.sync.check();let run=f.sync.run();f.reply(f.calls[0],{accepted:[]});assert.equal(await run,false);assert.equal(f.queued.length,1);
 f.history.merge=()=>({ok:false,error:'storage-write-failed'});run=f.sync.run();f.reply(f.calls[1]);assert.equal(await run,false);assert.equal(f.states.at(-1).code,'storage');assert.equal(f.queued.length,1);
});
test('Übertragungsbatches halten das native Größenlimit ein',async()=>{
 const f=fixture();for(let i=0;i<8;i++)f.queued.push({id:String(i),padding:'x'.repeat(350000)});await f.sync.check();const run=f.sync.run();
 assert.ok(f.calls[0].body.sessions.length<8);assert.ok(new TextEncoder().encode(JSON.stringify(f.calls[0].body)).length<2*1024*1024);
 f.reply(f.calls[0]);await new Promise(resolve=>setImmediate(resolve));f.reply(f.calls[1]);assert.equal(await run,true);assert.equal(f.queued.length,0);
});

test('ein gespeicherter Verbindungscode meldet nur bereit und keinen erfolgreichen Serverabgleich',async()=>{
 const storage=metadataStorage(oldSuccess);let clocks=0;
 const f=fixture({storage,now:()=>{clocks++;return Date.UTC(2026,6,14,13);}});
 await f.sync.check();const pairing=f.sync.configure('  test-code  ');
 assert.equal(f.states.at(-1).code,'pairing');assert.equal(f.states.at(-1).lastSuccessAt,oldSuccess);
 assert.equal(f.pairCalls[0].code,'test-code');
 f.emit({token:f.pairCalls[0].token,type:'configured',configured:true});assert.equal(await pairing,true);
 assert.equal(f.states.at(-1).code,'ready');assert.equal(f.states.at(-1).lastSuccessAt,null);
 assert.equal(storage.getItem(SUCCESS_KEY),null);assert.equal(f.calls.length,0);assert.equal(clocks,0);
 assert.ok(!f.states.some(state=>state.code==='synced'));
});

test('eine negative oder fehlerhafte Paarungsantwort wird niemals als bereit bestätigt',async()=>{
 const f=fixture();let pairing=f.sync.configure('test-code');
 f.emit({token:f.pairCalls[0].token,type:'configured',configured:false});assert.equal(await pairing,false);
 assert.equal(f.sync.configured,false);assert.equal(f.states.at(-1).code,'not-configured');
 pairing=f.sync.configure('test-code');f.emit({token:f.pairCalls[1].token,type:'configured'});
 await assert.rejects(pairing,{message:'invalid-data'});
 assert.equal(f.states.at(-1).code,'invalid-data');assert.ok(!f.states.some(state=>state.code==='ready'||state.code==='synced'));
});

test('erst der vollständig geleerte Abgleich meldet genau einmal Erfolg und setzt die Uhrzeit',async()=>{
 const storage=metadataStorage(oldSuccess);let time=Date.UTC(2026,6,14,13),clocks=0;
 const f=fixture({storage,now:()=>{clocks++;assert.equal(f.queued.length,0);return time;}});
 f.queued.push({id:'first'});await f.sync.check();const run=f.sync.run();f.queued.push({id:'second'});
 f.reply(f.calls[0]);await flush();
 assert.equal(f.calls.length,2);assert.equal(clocks,0);assert.equal(f.sync.lastSuccessAt,oldSuccess);
 assert.ok(!f.states.some(state=>state.code==='synced'));assert.equal(storage.getItem(SUCCESS_KEY),oldSuccess);
 time=Date.UTC(2026,6,14,14);f.reply(f.calls[1]);assert.equal(await run,true);
 assert.equal(clocks,1);assert.equal(f.sync.lastSuccessAt,'2026-07-14T14:00:00.000Z');
 assert.equal(f.states.filter(state=>state.code==='synced').length,1);assert.equal(f.states.at(-1).pending,0);
 assert.ok(f.states.every(state=>Object.hasOwn(state,'lastSuccessAt')));
 assert.deepEqual(storage.writes,[{key:SUCCESS_KEY,value:'2026-07-14T14:00:00.000Z'}]);
});

test('ein späterer Batchfehler zeigt keinen Gesamterfolg und behält die frühere bestätigte Uhrzeit',async()=>{
 const storage=metadataStorage(oldSuccess);let clocks=0;
 const f=fixture({storage,now:()=>{clocks++;return Date.UTC(2026,6,14,15);}});
 f.queued.push({id:'first'});await f.sync.check();const run=f.sync.run();f.queued.push({id:'second'});
 f.reply(f.calls[0]);await flush();f.emit({token:f.calls[1].token,type:'error',code:'wifi-required'});
 assert.equal(await run,false);assert.deepEqual(f.queued,[{id:'second'}]);
 assert.equal(f.states.at(-1).code,'wifi-required');assert.ok(!f.states.some(state=>state.code==='synced'));
 assert.equal(f.sync.lastSuccessAt,oldSuccess);assert.equal(storage.getItem(SUCCESS_KEY),oldSuccess);assert.equal(clocks,0);
});

test('die letzte Erfolgszeit übersteht einen Neustart, ein Statuscheck allein aktualisiert sie nicht',async()=>{
 const storage=metadataStorage(),first=fixture({storage});await first.sync.check();
 const run=first.sync.run();first.reply(first.calls[0],{sessions:[]});assert.equal(await run,true);
 assert.equal(first.sync.lastSuccessAt,'2026-07-14T13:00:00.000Z');
 let clocks=0;const second=fixture({storage,now:()=>{clocks++;return Date.UTC(2026,6,15,12);}});
 assert.equal(second.sync.lastSuccessAt,first.sync.lastSuccessAt);await second.sync.check();
 assert.equal(second.states.at(-1).code,'ready');assert.equal(second.states.at(-1).lastSuccessAt,first.sync.lastSuccessAt);
 assert.equal(clocks,0);assert.equal(storage.values.size,1);
});

test('erfolgreiches Trennen und bestätigter fehlender Code entfernen die alte Erfolgszeit',async()=>{
 for(const action of ['clear','check']){
  const storage=metadataStorage(oldSuccess),f=fixture({storage,status:action==='check'?false:true});
  if(action==='clear'){
   await f.sync.check();const clearing=f.sync.clear();
   f.emit({token:f.clearCalls[0].token,type:'configured',configured:false});assert.equal(await clearing,true);
  }else assert.equal(await f.sync.check(),false);
  assert.equal(f.states.at(-1).code,'not-configured');assert.equal(f.sync.lastSuccessAt,null);
  assert.equal(storage.getItem(SUCCESS_KEY),null);assert.equal(fixture({storage}).sync.lastSuccessAt,null);
 }
});

test('fehlerhafte Status- und Trennantworten verlieren keine historische Erfolgszeit',async()=>{
 const storage=metadataStorage(oldSuccess),f=fixture({storage,status:null});
 let checking=f.sync.check();f.emit({token:f.statusCalls[0].token,type:'status',configured:true});assert.equal(await checking,true);
 checking=f.sync.check();f.emit({token:f.statusCalls[1].token,type:'status',configured:'false'});assert.equal(await checking,false);
 assert.equal(f.sync.configured,true);assert.equal(f.sync.lastSuccessAt,oldSuccess);
 const clearing=f.sync.clear();f.emit({token:f.clearCalls[0].token,type:'configured',configured:true});
 await assert.rejects(clearing,{message:'invalid-data'});assert.equal(f.sync.configured,true);
 assert.equal(f.sync.lastSuccessAt,oldSuccess);assert.equal(storage.getItem(SUCCESS_KEY),oldSuccess);
});

test('Metadatenfehler verfälschen keinen echten Abgleich und speichern keine Zugangsdaten',async()=>{
 const storage=metadataStorage();storage.failWrite=true;
 const f=fixture({storage});await f.sync.check();const run=f.sync.run();f.reply(f.calls[0]);
 assert.equal(await run,true);assert.equal(f.states.at(-1).code,'synced');assert.equal(f.sync.lastSuccessAt,'2026-07-14T13:00:00.000Z');
 assert.equal(storage.values.size,0);assert.equal(fixture({storage}).sync.lastSuccessAt,null);
 for(const saved of ['invalid','{}','2026-02-30T12:00:00.000Z'])assert.equal(fixture({storage:metadataStorage(saved)}).sync.lastSuccessAt,null);
 const blocked=metadataStorage(oldSuccess);blocked.failRead=true;assert.equal(fixture({storage:blocked}).sync.lastSuccessAt,null);
 const fallback=metadataStorage(oldSuccess);fallback.failRemove=true;
 const paired=fixture({storage:fallback});const pairing=paired.sync.configure('test-code');
 paired.emit({token:paired.pairCalls[0].token,type:'configured',configured:true});assert.equal(await pairing,true);
 assert.equal(fixture({storage:fallback}).sync.lastSuccessAt,null);
 assert.deepEqual(fallback.writes,[{key:SUCCESS_KEY,value:''}]);
});

test('ohne expliziten Speicher wird optionaler Scope-Speicher genutzt und ein gesperrter Zugriff toleriert',async()=>{
 const storage=metadataStorage(oldSuccess),events=new EventTarget();events.localStorage=storage;
 const sync=new ReadingSync({scope:events,history:{pending:()=>[]}});
 assert.equal(sync.lastSuccessAt,oldSuccess);assert.equal(await sync.run(),false);
 const blocked=new EventTarget();Object.defineProperty(blocked,'localStorage',{get(){throw Error('blocked');}});
 assert.equal(new ReadingSync({scope:blocked,history:{pending:()=>[]}}).lastSuccessAt,null);
});

test('eine neue Paarung verwirft alte Statusantworten, auch nachträgliche Fehler dürfen sie nicht überschreiben',async()=>{
 const f=fixture({storage:metadataStorage(oldSuccess),status:null});const checking=f.sync.check(),old=f.statusCalls[0].token;
 const pairing=f.sync.configure('test-code');assert.equal(await checking,false);
 f.emit({token:old,type:'status',configured:false});assert.equal(f.states.at(-1).code,'pairing');assert.equal(f.sync.lastSuccessAt,oldSuccess);
 f.emit({token:f.pairCalls[0].token,type:'configured',configured:true});assert.equal(await pairing,true);
 const states=f.states.length;f.emit({token:old,type:'status',configured:false});f.emit({token:old,type:'error',code:'not-configured'});
 assert.equal(f.states.length,states);assert.equal(f.sync.configured,true);assert.equal(f.sync.lastSuccessAt,null);
});

test('nur die neueste Statusabfrage besitzt ihre Antwort und ein laufender Abgleich bleibt sichtbar',async()=>{
 const f=fixture({status:null});const first=f.sync.check(),second=f.sync.check();assert.equal(await first,false);
 f.emit({token:f.statusCalls[0].token,type:'status',configured:false});
 f.emit({token:f.statusCalls[1].token,type:'status',configured:true});assert.equal(await second,true);
 const checking=f.sync.check(),old=f.statusCalls[2].token;const run=f.sync.run();assert.equal(await checking,false);
 f.emit({token:old,type:'status',configured:false});assert.equal(f.states.at(-1).code,'syncing');assert.equal(f.sync.configured,true);
 f.reply(f.calls[0]);assert.equal(await run,true);
});

test('Paarung, Trennen und Abgleich werden während einer laufenden Paarung nicht vermischt',async()=>{
 const f=fixture();const pairing=f.sync.configure('test-code');
 await assert.rejects(f.sync.configure('another-code'),{message:'busy'});await assert.rejects(f.sync.clear(),{message:'busy'});
 assert.equal(await f.sync.run(),false);assert.equal(await f.sync.check(),false);
 assert.equal(f.calls.length,0);assert.equal(f.pairCalls.length,1);assert.equal(f.clearCalls.length,0);
 f.emit({token:f.pairCalls[0].token,type:'configured',configured:true});assert.equal(await pairing,true);
 const run=f.sync.run();await assert.rejects(f.sync.clear(),{message:'busy'});
 f.reply(f.calls[0]);assert.equal(await run,true);
});

test('fremde oder alte Abgleichantworten bestätigen keinen neuen Versuch',async()=>{
 const f=fixture({storage:metadataStorage(oldSuccess)});await f.sync.check();let run=f.sync.run();
 f.emit({token:f.calls[0].token,type:'error',code:'wifi-required'});assert.equal(await run,false);
 run=f.sync.run();f.reply(f.calls[0]);assert.equal(f.states.at(-1).code,'syncing');assert.equal(f.sync.lastSuccessAt,oldSuccess);
 f.emit({token:f.calls[1].token+1000,type:'result',result:{sessions:[],accepted:[]}});
 assert.equal(f.sync.lastSuccessAt,oldSuccess);f.reply(f.calls[1]);assert.equal(await run,true);
});

test('doppelte oder fehlende Quittungen und nicht entfernte Warteschlangen melden keinen Erfolg',async()=>{
 for(const invalid of ['duplicate','missing','queue','merge']){
  const f=fixture({storage:metadataStorage(oldSuccess)});f.queued.push({id:'first'},{id:'second'});await f.sync.check();
  if(invalid==='queue')f.history.merge=()=>({ok:true});
  if(invalid==='merge')f.history.merge=()=>undefined;
  const run=f.sync.run();f.reply(f.calls[0],{accepted:invalid==='duplicate'?['first','first']:invalid==='missing'?['first']:['first','second']});
  assert.equal(await run,false);assert.equal(f.queued.length,2);assert.equal(f.calls.length,1);
  assert.equal(f.states.at(-1).code,'invalid-data');assert.equal(f.sync.lastSuccessAt,oldSuccess);
  assert.ok(!f.states.some(state=>state.code==='synced'));
 }
});

test('echter Verlauf behält lokale Übungen und Freigaben bei WLAN- oder Validierungsfehlern',async()=>{
 const storage=metadataStorage(oldSuccess),history=new LearningHistory({storage});
 const session=number=>buildSession({reader:'luis',id:`00000000-0000-4000-8000-${String(number).padStart(12,'0')}`,
  startedAt:'2026-07-14T12:00:00.000Z',finishedAt:'2026-07-14T12:01:00.000Z',levelId:'a07',practiceMode:'words',
  tasks:[{syllables:['ist'],elapsedMs:1000,timed:true,source:'manual'}]});
 const local=session(1),released=session(2);history.save(local);history.save(released,{upload:true});
 const f=fixture({storage,history});await f.sync.check();let run=f.sync.run();
 assert.deepEqual(f.calls[0].body.sessions,[released]);f.emit({token:f.calls[0].token,type:'error',code:'wifi-required'});
 assert.equal(await run,false);assert.deepEqual(history.pending(),[released]);assert.equal(f.sync.lastSuccessAt,oldSuccess);
 run=f.sync.run();f.reply(f.calls[1],{sessions:[{...released,unexpected:'rejected'}]});assert.equal(await run,false);
 assert.equal(f.states.at(-1).code,'invalid-data');assert.deepEqual(history.pending(),[released]);assert.equal(history.list().length,2);
 run=f.sync.run();f.reply(f.calls[2],{sessions:[released,session(3)]});assert.equal(await run,true);
 assert.deepEqual(history.pending(),[]);assert.equal(history.list().length,3);assert.ok(history.list().some(item=>item.id===local.id));
 assert.equal(f.states.at(-1).code,'synced');assert.equal(f.sync.lastSuccessAt,'2026-07-14T13:00:00.000Z');
});
