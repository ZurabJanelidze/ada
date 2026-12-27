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

test('free slots and standard specialisation are independent including hidden proof commands',()=>{
  const checked=rows().map(r=>'standard' in r?{...r,freeSlots:true}:r);
  for(const standard of [true,false]){
    for(const freeSlots of [true,false]){
      const result=report(layout,checked.with(4,{...checked[4],standard,freeSlots}));
      assert.equal(result.freeSlots,freeSlots);
      assert.equal(result.standard,standard);
      // A whole-document pass is compact. Otherwise proofs retain local evidence.
      if(!freeSlots){
        assert.equal(result.structureLines[0].freeSlots,true);
        assert.equal(result.structureLines[1].freeSlots,false);
      }
    }
  }
  for(const change of [{freeSlots:undefined},{restored:true},{pending:true},{status:'error'}]){
    const result=report(layout,checked.with(3,{...checked[3],...change}));
    assert.equal(result.freeSlots,undefined);
    assert.equal(result.structureLines[1].freeSlots,undefined);
  }
  const legacy=report(layout,rows());
  assert.equal(legacy.freeSlots,undefined);
  assert.ok(legacy.structureLines.every(line=>!('freeSlots' in line)));
});

test('proof index uses the strongest I qualifier for each proof and leaves unfinished proofs ungraded',()=>{
  const ui=readFileSync(new URL('../tools/editor_structure.js',import.meta.url),'utf8');
  const badges=readFileSync(new URL('../public/assets/structure-badge.js',import.meta.url),'utf8');
  const window={};
  runInNewContext(badges,{window,URL,document:{currentScript:{src:'https://lab.example/assets/structure-badge.js'}}});
  const index=runInNewContext(ui.slice(ui.indexOf('function structureProofs('),
    ui.indexOf('function showStructureReport('))+'\nstructureProofs',{window,unitHasWrittenProof:()=>true});
  const units=[0,2,4,6,8].map((claim,index)=>({index,claim,body:[claim+1],rows:[claim,claim+1]}));
  const view={layout:{units,meta:Array.from({length:10},()=>({}))}};
  const ok={value:'S',saturationBadge:'S0I0'};
  const mixed=index({structureLines:[
    ok,{...ok,saturationBadge:'S2I1'},ok,{...ok,saturationBadge:'S2'},
    {...ok,saturationBadge:'S3I2'},ok,ok,{value:'?'},ok,{value:'U',saturationBadge:'I2'}
  ]},view);
  assert.deepEqual(Array.from(mixed.codes,entry=>[...entry]),[[0,'S2I1'],[1,'S2'],[2,'S0I0'],[4,'I2']]);
  assert.deepEqual([...mixed.nonstandard],[2,8]);
  assert.deepEqual([...mixed.unsaturated],[8]);
  assert.equal(mixed.unknown.nonstandard,1);
  const legacy=index({standard:true,freeSlots:true,structureLines:Array(10).fill({value:'S'})},view);
  assert.equal(legacy.unknown.nonstandard,5);
  assert.equal(legacy.nonstandard.size,0);
});
