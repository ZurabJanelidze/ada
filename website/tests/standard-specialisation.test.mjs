import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../tools/structure-lines.js',import.meta.url),'utf8');
const report=runInNewContext(source+'\nstructureReport');
const layout={content:true,count:6,lines:[{at:0},{steps:[[1,5]]}]};
function rows(change={}){
  return [
    {kind:'theorem',status:'ok',standard:true},
    {kind:'proof',status:'ok'},
    {kind:'comment',status:'idle'},
    {kind:'compute',status:'ok',standard:true,...change},
    {kind:'qed',status:'ok',standard:true},
    {kind:'prooflink',status:'ok'}
  ]
}

test('whole-manuscript specialisation is independent of the expression grades',()=>{
  for(const [change,grade] of [[{},'S'],[{saturation:[true]},'U'],[{uniformity:[true]},'N']]){
    for(const standard of [true,false]){
      const result=report(layout,rows({...change,standard}));
      assert.equal(result.standard,standard);
      assert.equal(result.structure,grade);
      assert.equal(result.structureLines[1].steps[0],grade);
    }
  }
});

test('partial inspection, a legacy result or a restored proof supplies no verdict',()=>{
  const unknown=(shape,records)=>assert.equal(Object.hasOwn(report(shape,records),'standard'),false);
  for(const change of [
    {standard:undefined},{status:'miss'},{status:'error'},{status:'open'},
    {provisional:true},{pending:true},{proofOpen:true},{dependencies:['1']},
    {structureIncomplete:true},{deferred:true},{searchDeferred:true},{restored:true}
  ]){
    // An earlier N can mask an unfinished step in the structural summary.
    unknown(layout,rows({...change,uniformity:[true]}));
  }
  unknown(layout,rows().slice(0,-1));
  unknown(layout,rows().map(({standard,...row})=>row));
  unknown({...layout,content:false},rows());
  unknown({...layout,incomplete:true},rows({standard:false}));
  unknown({...layout,lines:[{at:0},{steps:[[-1,5]]}]},rows());
  unknown({...layout,lines:[{at:-1},{steps:[[1,5]]}]},rows());
});
