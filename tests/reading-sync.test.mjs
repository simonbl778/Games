import test from 'node:test';
import assert from 'node:assert/strict';
import {ReadingSync} from '../docs/silbengenerator/reading-sync.js';

function fixture(){
 const events=new EventTarget(),calls=[],states=[],queued=[],remote=[];
 const emit=detail=>{const event=new Event('silben-sync');Object.assign(event,{detail});events.dispatchEvent(event);};
 const history={pending:()=>[...queued],merge(sessions,{accepted}){remote.push(...sessions);for(let i=queued.length-1;i>=0;i--)if(accepted.includes(queued[i].id))queued.splice(i,1);return{ok:true};}};
 events.SilbenSync={status(token){emit({token,type:'status',configured:true});},sync(token,json){calls.push({token,body:JSON.parse(json)});}};
 const sync=new ReadingSync({scope:events,history,onState:state=>states.push(state)});
 const reply=(call,extra={})=>emit({token:call.token,type:'result',result:{serverId:'pi',sessions:call.body.sessions,accepted:call.body.sessions.map(s=>s.id),...extra}});
 return{sync,events,emit,history,calls,states,queued,remote,reply};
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
