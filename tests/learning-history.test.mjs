import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {READERS,validateSession,buildSession,aggregateHistory,LearningHistory} from '../docs/silbengenerator/learning-history.js';

const id=number=>`00000000-0000-4000-8000-${number.toString(16).padStart(12,'0')}`;
const task=(syllables=['ma'],elapsedMs=1000,timed=true,source='manual')=>({syllables,elapsedMs,timed,source});
const session=(number=1,changes={})=>({version:1,id:id(number),reader:'luis',startedAt:'2026-07-14T12:00:00.000Z',
  finishedAt:'2026-07-14T12:10:00.000Z',day:'2026-07-14',levelId:'a04',practiceMode:'words',tasks:[task()],...changes});
function memory(initial){
  const map=new Map(initial===undefined?[]:[['test',initial]]);
  return {map,writes:0,failRead:false,failWrite:false,
    getItem(key){if(this.failRead)throw Error('unavailable');return this.map.get(key)??null;},
    setItem(key,value){if(this.failWrite)throw Error('quota');this.writes++;this.map.set(key,value);}};
}
const history=storage=>new LearningHistory({storage,key:'test'});

test('only the two fixed readers are available and session validation produces an independent copy',()=>{
  assert.deepEqual(READERS,[{id:'luis',name:'Luis'},{id:'viola',name:'Viola'}]);
  const input=session(1,{id:'ABCDEFAB-0000-4000-8000-000000000001',startedAt:'2026-07-14T12:00:00Z'});
  const output=validateSession(input);
  assert.equal(output.id,'abcdefab-0000-4000-8000-000000000001');assert.equal(output.startedAt,'2026-07-14T12:00:00Z');
  output.tasks[0].syllables[0]='mi';assert.equal(input.tasks[0].syllables[0],'ma');
});

test('the strict session schema rejects unknown fields, invalid readers, time ranges, syllables and timing claims',()=>{
  const invalid=[
    {...session(),transcript:'not retained'},session(1,{version:2}),session(1,{reader:'other'}),session(1,{id:'not-a-uuid'}),
    session(1,{levelId:''}),session(1,{levelId:'a\n04'}),session(1,{levelId:'a'.repeat(65)}),session(1,{practiceMode:'random'}),
    session(1,{startedAt:'2026-07-14T12:11:00.000Z'}),session(1,{finishedAt:undefined}),
    session(1,{finishedAt:'2026-02-30T12:10:00.000Z'}),session(1,{day:'2026-02-30'}),
    session(1,{tasks:[{...task(),heard:'not retained'}]}),session(1,{tasks:[task(['Ma'])]}),
    session(1,{tasks:[task(['a'.repeat(25)])]}),session(1,{tasks:[task(['ma mi'])]}),session(1,{tasks:[task([])]}),
    session(1,{tasks:[task(Array(6).fill('ma'))]}),session(1,{tasks:[task(['ma'],-1,false)]}),
    session(1,{tasks:[task(['ma'],86400001,false)]}),session(1,{tasks:[task(['ma'],1.5,false)]}),
    session(1,{tasks:[task(['ma'],199,true)]}),session(1,{tasks:[task(['ma'],10001,true)]}),
    session(1,{tasks:[task(['ma'],1000,'true')]}),session(1,{tasks:[task(['ma'],1000,true,'speech')]}),
    session(1,{tasks:[]}),session(1,{tasks:Array(1)}),session(1,{tasks:[task(Array(1))]})
  ];
  for(const candidate of invalid)assert.equal(validateSession(candidate),null);
  assert.ok(validateSession(session(1,{tasks:[task(['ä','ö','ü','ß'],200,true)]})));
  assert.ok(validateSession(session(1,{tasks:[task(['ma'],10000,true),task(['ma'],86400000,false)]})));
  assert.ok(validateSession(session(1,{tasks:Array.from({length:2000},()=>task())})));
  assert.equal(validateSession(session(1,{tasks:Array.from({length:2001},()=>task())})),null);
  assert.ok(validateSession(session(1,{startedAt:'2026-07-14T12:00:00.123456Z'})));
  assert.equal(validateSession(session(1,{startedAt:'2026-07-14T12:00:00.123456Z',finishedAt:'2026-07-14T12:00:00.123455Z'})),null);
});

test('building a completed session normalizes syllables and excludes distractions from timing without losing counts',()=>{
  const built=buildSession({reader:'viola',startedAt:Date.parse('2026-07-14T12:00:00Z'),finishedAt:new Date('2026-07-14T12:10:00Z'),
    levelId:'a04',practiceMode:'mixed',id:id(2),tasks:[task(['Ma','MA'],10001,true,'auto'),task(['MI'],10000,true)]});
  assert.equal(built.reader,'viola');assert.deepEqual(built.tasks[0],task(['ma','ma'],10001,false,'auto'));
  assert.equal(built.tasks[1].timed,true);assert.ok(validateSession(built));
  const aggregate=aggregateHistory([built],'viola');assert.equal(aggregate.totalSyllables,3);
  assert.equal(aggregate.syllables.find(part=>part.syllable==='ma').timedCount,0);
  assert.equal(buildSession({reader:'luis',startedAt:Date.now(),levelId:'a04',practiceMode:'words',tasks:[task()]}),null);
  const random=buildSession({reader:'luis',startedAt:0,finishedAt:1000,levelId:'a04',practiceMode:'words',tasks:[task()]});
  assert.match(random.id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('the finish device local day is captured once and remains stable across receiving timezones',()=>{
  const moduleUrl=new URL('../docs/silbengenerator/learning-history.js',import.meta.url).href;
  const script=`import {buildSession} from ${JSON.stringify(moduleUrl)};
    process.stdout.write(JSON.stringify(buildSession({reader:'luis',id:${JSON.stringify(id(1))},
    startedAt:'2026-07-14T20:00:00Z',finishedAt:'2026-07-14T20:30:00Z',levelId:'a04',practiceMode:'words',
    tasks:[{syllables:['ma'],elapsedMs:1000,timed:true,source:'manual'}]})));`;
  const result=spawnSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8',env:{...process.env,TZ:'Pacific/Kiritimati'}});
  assert.equal(result.status,0,result.stderr);const built=JSON.parse(result.stdout);
  assert.equal(built.day,'2026-07-15');assert.equal(validateSession(built).day,'2026-07-15');
  assert.equal(aggregateHistory([built],'luis').days[0].day,'2026-07-15');
});

test('daily stars combine confirmed syllables across sessions, deduplicate immutable IDs and permit several stars',()=>{
  const tasks=count=>Array.from({length:count},()=>task(['ma'],12000,false));
  const sessions=[session(1,{day:'2026-07-15',tasks:tasks(60)}),session(2,{day:'2026-07-15',tasks:tasks(170)}),
    session(3,{day:'2026-07-14',tasks:tasks(99)}),session(4,{reader:'viola',tasks:tasks(200)})];
  const result=aggregateHistory([...sessions,sessions[0]],'luis');
  assert.equal(result.totalSessions,3);assert.equal(result.totalSyllables,329);
  assert.deepEqual(result.days,[{day:'2026-07-14',syllables:99,stars:0,sessions:1},{day:'2026-07-15',syllables:230,stars:2,sessions:2}]);
  assert.equal(aggregateHistory(sessions,'viola').totalSyllables,200);
  assert.equal(aggregateHistory(sessions,'unknown').totalSyllables,0);
});

test('repeated syllables get their own occurrences and equal task shares; pace waits for three timed samples',()=>{
  const first=session(1,{tasks:[task(['ma','ma'],1000),task(['mi'],12000,false),task(['mi'],300)]});
  let result=aggregateHistory([first],'luis');let ma=result.syllables.find(part=>part.syllable==='ma');
  assert.equal(ma.count,2);assert.equal(ma.timedCount,2);assert.equal(ma.averageMs,null);
  result=aggregateHistory([first,session(2,{tasks:[task(['ma','mi'],2000)]})],'luis');
  ma=result.syllables.find(part=>part.syllable==='ma');
  assert.equal(ma.count,3);assert.equal(ma.timedCount,3);assert.equal(ma.averageMs,2000/3);
  const mi=result.syllables.find(part=>part.syllable==='mi');assert.equal(mi.count,3);assert.equal(mi.timedCount,2);assert.equal(mi.averageMs,null);
});

test('familiarity labels are cautious, German sorted, and slow or sparse practice receives bounded emphasis',()=>{
  const tasks=[task(['ä','a','ö','o','ß'],1000),task(['ü','zu'],1000),
    ...Array.from({length:6},()=>task(['lang'],6000)),...Array.from({length:6},()=>task(['kurz'],300)),
    ...Array.from({length:60},()=>task(['alt'],300))];
  const result=aggregateHistory([session(1,{tasks})],'luis');
  assert.deepEqual(result.syllables.map(part=>part.syllable).filter(part=>['a','ä','o','ö','ß','ü','zu'].includes(part)),['a','ä','o','ö','ß','ü','zu']);
  const part=value=>result.syllables.find(item=>item.syllable===value);
  assert.equal(part('a').status,'Noch kennenlernen');assert.equal(part('lang').status,'Wird vertrauter');
  assert.equal(part('alt').status,'Schon oft geübt');assert.ok(part('lang').weight>part('kurz').weight);
  assert.ok(part('a').weight>part('alt').weight);assert.ok(result.syllables.every(item=>item.weight>=0.75&&item.weight<=2));
});

test('saving is atomic and upload authorization requires literal explicit true',()=>{
  const storage=memory(),store=history(storage),local=session(1),authorized=session(2);
  assert.deepEqual(store.save(local),{ok:true});assert.deepEqual(store.pending(),[]);
  store.save(session(3),{upload:'true'});assert.deepEqual(store.pending(),[]);
  const writes=storage.writes;assert.deepEqual(store.save(authorized,{upload:true}),{ok:true});assert.equal(storage.writes,writes+1);
  assert.deepEqual(store.pending().map(item=>item.id),[authorized.id]);
  const reopened=history(storage);assert.equal(reopened.list('luis').length,3);assert.equal(reopened.list('viola').length,0);
  assert.deepEqual(reopened.pending().map(item=>item.id),[authorized.id]);
  const copy=reopened.list();copy[0].tasks[0].syllables[0]='mi';assert.equal(reopened.list()[0].tasks[0].syllables[0],'ma');
});

test('storage quota failures do not report saved data or a pending upload',()=>{
  const storage=memory(),store=history(storage);storage.failWrite=true;
  assert.deepEqual(store.save(session(),{upload:true}),{ok:false,error:'storage-write-failed'});
  assert.equal(store.error,'storage-write-failed');assert.deepEqual(store.list(),[]);assert.deepEqual(store.pending(),[]);
  assert.equal(storage.map.size,0);storage.failWrite=false;assert.deepEqual(store.save(session()),{ok:true});assert.equal(store.error,null);
});

test('unreadable, corrupt or unknown stored data stays visible and is never silently overwritten',()=>{
  for(const raw of ['{','',JSON.stringify({version:2,sessions:[],pending:[]}),
    JSON.stringify({version:1,sessions:[{...session(),heard:'not retained'}],pending:[]}),
    JSON.stringify({version:1,sessions:[session(),session()],pending:[]}),
    JSON.stringify({version:1,sessions:[session()],pending:[id(2)]})]){
    const storage=memory(raw),store=history(storage);
    assert.ok(store.error);assert.deepEqual(store.list(),[]);assert.equal(store.save(session(2)).ok,false);
    assert.equal(store.merge([]).ok,false);assert.equal(storage.map.get('test'),raw);assert.equal(storage.writes,0);
  }
  const storage=memory();storage.failRead=true;const store=history(storage);
  assert.equal(store.error,'storage-read-failed');assert.equal(store.save(session()).ok,false);
  assert.equal(new LearningHistory({storage:null}).error,'storage-unavailable');
});

test('duplicate sessions are idempotent but conflicting immutable IDs fail without changing data or acknowledgements',()=>{
  const storage=memory(),store=history(storage);store.save(session(),{upload:true});
  assert.equal(store.save(session(),{upload:true}).ok,true);assert.equal(store.list().length,1);assert.equal(store.pending().length,1);
  const raw=storage.map.get('test');const conflict=session(1,{reader:'viola'});
  assert.equal(store.save(conflict).error,'session-conflict');
  assert.equal(store.merge([session(2),conflict],{accepted:[id(1)]}).error,'session-conflict');
  assert.equal(storage.map.get('test'),raw);assert.equal(store.pending().length,1);assert.equal(store.list().length,1);
});

test('merging two phones shares only authorized sessions and never queues downloaded or local-only sessions',()=>{
  const a=history(memory()),b=history(memory());
  a.save(session(1));a.save(session(2),{upload:true});b.save(session(3,{reader:'viola'}),{upload:true});
  const remote=[...a.pending(),...b.pending()];
  assert.equal(a.merge(remote,{accepted:[id(2),id(1),id(99)]}).ok,true);
  assert.equal(b.merge(remote,{accepted:[id(3)]}).ok,true);
  assert.equal(a.list().length,3);assert.equal(b.list().length,2);assert.deepEqual(a.pending(),[]);assert.deepEqual(b.pending(),[]);
  assert.equal(a.merge(remote,{accepted:[id(2)]}).ok,true);assert.equal(a.list().length,3);
  assert.equal(aggregateHistory(b.list(),'luis').totalSessions,1);
  assert.ok(!b.list().some(item=>item.id===id(1)));
});

test('failed remote validation and quota failures retain pending consent and all local history',()=>{
  const storage=memory(),store=history(storage);store.save(session(),{upload:true});const raw=storage.map.get('test');
  assert.equal(store.merge([session(2),{...session(3),audio:'not retained'}],{accepted:[id(1)]}).error,'invalid-remote');
  assert.equal(store.merge([session(2)],{accepted:['invalid']}).error,'invalid-acknowledgement');
  storage.failWrite=true;assert.equal(store.merge([session(1),session(2)],{accepted:[id(1)]}).error,'storage-write-failed');
  assert.equal(storage.map.get('test'),raw);assert.equal(store.pending().length,1);assert.equal(store.list().length,1);
});

test('an acknowledgement clears consent only when the matching immutable record is returned',()=>{
  const store=history(memory());store.save(session(1),{upload:true});store.save(session(2));
  assert.equal(store.merge([session(3)],{accepted:[id(1),id(2),id(99)]}).error,'invalid-acknowledgement');
  assert.deepEqual(store.pending().map(item=>item.id),[id(1)]);
  assert.equal(store.list().length,2);
  assert.equal(store.merge([session(1)],{accepted:[id(1)]}).ok,true);assert.deepEqual(store.pending(),[]);
  assert.equal(store.list().length,2);
});

test('mutations reread storage so a second store does not overwrite another tab completed session',()=>{
  const storage=memory(),a=history(storage),b=history(storage);
  a.save(session(1),{upload:true});b.save(session(2));
  assert.deepEqual(a.list().map(item=>item.id),[id(1),id(2)]);assert.deepEqual(b.pending().map(item=>item.id),[id(1)]);
});

test('session count and serialized byte limits fail explicitly without truncating or overwriting data',()=>{
  const sessions=Array.from({length:20000},(_,index)=>session(index+1));
  const raw=JSON.stringify({version:1,sessions,pending:[]});const storage=memory(raw),store=history(storage);
  assert.equal(store.error,null);assert.equal(store.save(session(20001)).error,'capacity');assert.equal(storage.map.get('test'),raw);
  assert.equal(store.merge([...sessions,session(20001)]).error,'capacity');
  const oversized=' '.repeat(8*1024*1024+1),blockedStorage=memory(oversized),blocked=history(blockedStorage);
  assert.equal(blocked.error,'capacity');assert.equal(blocked.save(session()).ok,false);assert.equal(blockedStorage.map.get('test'),oversized);
  const largeTask=task(Array(5).fill('ä'.repeat(24)),1000,true);
  const largeSessions=Array.from({length:20},(_,index)=>session(index+1,{tasks:Array(2000).fill(largeTask)}));
  const emptyStorage=memory(),empty=history(emptyStorage);
  assert.equal(empty.merge(largeSessions).error,'capacity');assert.equal(emptyStorage.writes,0);
});
