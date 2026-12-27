import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function fixture(){
 const raw='local public manuscript',stamps=['1.1','1.2','1.3'];
 const proofStats={version:'current',kernel:'60',provenance:'publisher',complete:true,
   stamps,theorems:3,confirmed:3};
 const publication={raw,proofStats,id:'edition',latestId:'edition',adaProofs:stamps.slice(0,2),
   adaStrategies:{'1.1':{strategy:'Direct proof'}}};
 const calls=[],events=[];
 const ctx={URL,AbortController,setTimeout,clearTimeout,
   document:{currentScript:{src:'https://example.test/assets/milo-train.js?v=8'}},
   adaCheckerVersions:{60:'current'},localStorage:{setItem(){}},
   fetch:async path=>({ok:true,json:async()=>path.endsWith('/edition')?{publication}:{publications:[publication]}}),
   adaReadingModel:async()=>({verification:{claims:stamps.map((stamp,at)=>({stamp,at})),units:[],lines:['Theorem A','Theorem B','Theorem C']}}),
   Worker:class{
     constructor(url){events.push(url.pathname)}
     postMessage(message){calls.push(message);this.onmessage({data:{
       adaProofs:stamps,adaStrategies:{'1.1':{strategy:'General search'},'1.2':{strategy:'Unfold definition'},'1.3':{strategy:'General search'}}}})}
     terminate(){events.push('terminated')}
   }};
 ctx.window=ctx;
 for(const name of ['milo','milo-theorems','milo-train'])
   runInNewContext(readFileSync(new URL('../public/assets/'+name+'.js',import.meta.url),'utf8'),ctx);
 return {ctx,publication,calls,events};
}

test('training recovers only missing methods with verified credit from a large public manuscript',async()=>{
 const {ctx,calls,events}=fixture();
 const model=await ctx.adaMiloTrain.train();
 assert.deepEqual(events,['/assets/reader-origins.js','terminated']);
 assert.deepEqual([...calls[0].missing],['1.2']);
 assert.equal(calls[0].recoverProofOrigins,false);
 assert.equal(model.proofs,2);
 assert.deepEqual(Array.from(model.rows,r=>r[0]).sort(),['Direct proof','Unfold definition'])
});
test('a missing worker leaves indexed training intact and an empty credit list stays empty',async()=>{
 const {ctx,publication,calls}=fixture();
 ctx.Worker=class{constructor(){throw Error('Worker unavailable')}};
 const model=await ctx.adaMiloTrain.train();
 assert.equal(model.proofs,1);
 publication.adaProofs=[];
 await assert.rejects(ctx.adaMiloTrain.train(),/No current/);
 assert.equal(calls.length,0)
});
