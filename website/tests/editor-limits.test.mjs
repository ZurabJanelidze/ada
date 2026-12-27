import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../tools/editor_limits.js',import.meta.url),'utf8');
function editor(){
 const host={queued:true,ready:true,running:null,tokenQuery:null,started:0,
   store:{proofSeconds:36000},$:()=>({}),limit:{setAttribute(){}},insertToggle:{setAttribute(){}},
   busy(){},summary(){},dispatchCheck(){host.started++;host.queued=false}};
 vm.runInNewContext(source,host);
 return host
}
function pending(host){
 let release;
 const work=new Promise(resolve=>{release=resolve});
 host.prepareInheritance=()=>work;
 return async()=>{
   if(host.prepareInheritance()===work)host.prepareInheritance=()=>null;
   release();
   await work
 }
}

test('queued requests have no deadline until the current imports are ready',async()=>{
 const h=editor(),first=pending(h);
 h.performCheck();h.performCheck();
 assert.equal(h.started,0);
 const second=pending(h);h.performCheck();
 await first();
 assert.equal(h.started,0);
 await second();
 assert.equal(h.started,1)
});

test('finishing inheritance cannot revive a cancelled check or run on a busy worker',async()=>{
 for(const change of [{queued:false},{ready:false},{running:{}},{tokenQuery:{}}]){
   const h=editor(),finish=pending(h);
   h.performCheck();Object.assign(h,change);
   await finish();
   assert.equal(h.started,0)
 }
});

test('an editor without inheritance starts immediately and retains the automatic cap',()=>{
 const h=editor();
 h.performCheck();
 assert.equal(h.started,1);
 assert.equal(h.store.proofSeconds,36000);
 assert.equal(h.store.seconds,600)
});
