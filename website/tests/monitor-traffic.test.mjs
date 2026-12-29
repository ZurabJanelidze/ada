import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
const script=readFileSync(new URL('../tools/performance_traffic.js',import.meta.url),'utf8');
function lab({timing=true,offline=false}={}){
 const calls=[];
 let deliver;
 const location=new URL(offline?'file:///editor/index.html':'https://lab.invalid/editor/');
 const original=(input,init)=>new Promise((resolve,reject)=>calls.push({input,init,resolve,reject}));
 const env={location,fetch:original,Request,URL,URLSearchParams,TextEncoder,Uint8Array,Blob,ArrayBuffer};
 if(timing){
   env.PerformanceResourceTiming=class{get encodedBodySize(){return 0}};
   env.PerformanceObserver=class{
     constructor(fn){deliver=fn}
     observe(options){assert.equal(options.entryTypes[0],'resource')}
   }
 }
 runInNewContext(script,{...env,window:env});
 const snap=()=>({...env.adaLabTraffic.snapshot()});
 return {env,calls,snap,original,entries(...values){
   deliver({getEntries:()=>values.map(v=>({name:location.origin+'/api/drafts',initiatorType:'fetch',...v}))})
 }}
}
test('counts only Lab calls, preserves fetch and excludes response headers, cache hits and unrelated assets',async()=>{
 const {env,calls,entries,snap}=lab();
 const body='a'.repeat(32767)+'🟣'+'β∧η'.repeat(28000);
 const options={body,method:'POST'};
 const outgoing=env.fetch('/api/workspace?write',options);
 assert.equal(calls[0].init,options);
 const incoming=env.fetch(new URL('/api/contexts',env.location));
 env.fetch('https://elsewhere.invalid/api/user',options);
 env.fetch('/assets/engine.js');
 const bytes=Buffer.byteLength(body);
 assert.deepEqual(snap(),{requests:2,pending:2,failed:0,offline:false,sent:bytes,received:0,unmeasured:0});
 const reply=new Response('{"ok":true}',{headers:{'content-length':'11'}});
 calls[1].resolve(reply);
 assert.equal(await incoming,reply);
 assert.equal(reply.bodyUsed,false);
 assert.equal((await reply.json()).ok,true);
 assert.equal(snap().unmeasured,1);
 entries({encodedBodySize:11,transferSize:311},{encodedBodySize:200,transferSize:0},
   {name:'https://elsewhere.invalid/api/user',encodedBodySize:77,transferSize:377},
   {name:'https://lab.invalid/assets/engine.js',encodedBodySize:99,transferSize:399});
 calls[0].resolve(new Response(null,{status:503}));
 await outgoing;
 assert.deepEqual(snap(),{requests:2,pending:0,failed:1,offline:false,sent:bytes,received:11,unmeasured:0});
 const failed=env.fetch('/api/failed');
 calls[4].reject(new Error('unreachable'));
 await assert.rejects(failed,/unreachable/);
 assert.equal(snap().failed,2);
 assert.equal(snap().pending,0)
});
test('without timing, uses Content-Length and reports missing sizes without reading streams',async()=>{
 const {env,calls,snap}=lab({timing:false});
 const request=new Request('https://lab.invalid/api/save',{method:'POST',body:'private'});
 const jobs=[env.fetch(request),env.fetch('/api/save',{method:'POST',body:new Uint8Array(10).subarray(4)}),
             env.fetch('/api/asset',{method:'POST',body:new Blob(['π'])})];
 calls[0].resolve(new Response('unmeasured'));
 calls[1].resolve(new Response('known',{headers:{'content-length':'5'}}));
 calls[2].resolve(new Response(null,{status:204}));
 const [first]=await Promise.all(jobs);
 assert.equal(request.bodyUsed,false);
 assert.equal(first.bodyUsed,false);
 assert.deepEqual(snap(),{requests:3,pending:0,failed:0,offline:false,sent:8,received:5,unmeasured:2})
});
test('local build leaves fetch alone and reports offline',()=>{
 const {env,snap,original}=lab({offline:true});
 assert.equal(env.fetch,original);
 assert.deepEqual(snap(),{requests:0,pending:0,failed:0,offline:true,sent:0,received:0,unmeasured:0})
});
