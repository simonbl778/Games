import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../docs/silbengenerator/service-worker.js',import.meta.url),'utf8');
const listeners=new Map();
const context=vm.createContext({URL,Request,Response,self:{registration:{scope:'https://reading.invalid/silbengenerator/'},location:{origin:'https://reading.invalid'},addEventListener:(name,fn)=>listeners.set(name,fn)},caches:{open:async()=>({match:async()=>new Response('0123456789',{headers:{'Content-Type':'video/mp4'}})})}});
vm.runInContext(source,context);
test('der Offline-Cache enthaelt den lokalen Clip und alle benoetigten Dateien',()=>{
 assert.match(source,/'\.\/video-reward\.js'/);assert.match(source,/'\.\/media\/six-seven\.mp4'/);
 const clip=readFileSync(new URL('../docs/silbengenerator/media/six-seven.mp4',import.meta.url));
 assert.equal(clip.toString('ascii',4,8),'ftyp');assert.ok(clip.indexOf('moov')<clip.indexOf('mdat'),'MP4 metadata before media for fast start');
 assert.ok(clip.length<1500000,'A short reward should remain small enough for offline installation.');
});
test('gecachte Videos liefern echte Byte-Teilantworten, auch am Dateiende',async()=>{
 for(const [range,text,contentRange] of [['bytes=0-3','0123','bytes 0-3/10'],['bytes=5-','56789','bytes 5-9/10'],['bytes=-3','789','bytes 7-9/10'],['bytes=8-99','89','bytes 8-9/10'],['bytes=-99','0123456789','bytes 0-9/10']]){
  const response=await context.rangedResponse(new Response('0123456789',{headers:{'Content-Type':'video/mp4'}}),range);
  assert.equal(response.status,206);assert.equal(response.headers.get('Content-Range'),contentRange);assert.equal(response.headers.get('Content-Length'),String(text.length));assert.equal(response.headers.get('Content-Type'),'video/mp4');assert.equal(await response.text(),text);
 }
 for(const range of ['bytes=10-','bytes=6-3','bytes=-0','bytes=-','bytes=0-1,4-5','nonsense']){
  const response=await context.rangedResponse(new Response('0123456789'),range);assert.equal(response.status,416);assert.equal(response.headers.get('Content-Range'),'bytes */10');
 }
});
test('der tatsaechliche Offline-Fetchpfad beachtet die Range-Anfrage',async()=>{
 let result;listeners.get('fetch')({request:new Request('https://reading.invalid/silbengenerator/media/six-seven.mp4',{headers:{Range:'bytes=2-4'}}),respondWith:value=>{result=value;}});
 const response=await result;assert.equal(response.status,206);assert.equal(await response.text(),'234');
});
