import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {proofFingerprint} from '../worker/declarations.mjs';
import {readStrategies} from '../worker/strategy-validation.mjs';

const leo={unit:0,version:'v22',strategy:'Rule matching',deductions:1,depthSum:1};
const anna={...leo,unit:1,tree:[{strategy:'Rule matching',children:[]}],engine:'anna'};
const anna2={...anna,engineVersion:2};
const anna3={...anna,engineVersion:3};
const anna4={...anna,engineVersion:4};
const cole={...anna,engine:'cole',engineVersion:1};
const lisa={...anna,engine:'lisa',engineVersion:1};
const jake={...anna,engine:'jake',engineVersion:1};
const iris={...anna,engine:'iris',engineVersion:1};
const iris2={...iris,engineVersion:2};
const tess={...anna,engine:'tess',engineVersion:1};
function read(strategies,states=['confirmed','confirmed'],signed=strategies){
  const view={states},seal='sample';
  readStrategies(view,{strategies,seal,strategySeal:proofFingerprint([seal,signed])});
  return view.strategies;
}
test('The same strategy can carry distinct engine histories',()=>{
  assert.deepEqual([...read([leo,anna]).values()].map(r=>r.engine??'leo'),['leo','anna']);
  assert.deepEqual([...read([leo,anna],['confirmed','review']).keys()],[0]);
  assert.equal(read([leo]).get(0).version,'v22');
});
test('Leo and all four versions of Anna preserve their signed histories together',()=>{
  const entries=[leo,anna,{...anna2,unit:2},{...anna3,unit:3},{...anna4,unit:4}];
  const restored=read(entries,entries.map(()=>'confirmed'));
  assert.deepEqual(Array.from(restored,([unit,item])=>({unit,...item})),entries);
  assert.equal(restored.get(2).version,'v22');
  assert.equal(restored.get(2).engineVersion,2);
  assert.equal(restored.get(3).engineVersion,3);
  assert.equal(restored.get(4).engineVersion,4);
});
test('Cole v1 survives replay and mixed teams can retain the full strategy tree',()=>{
  const ctx={verifiedResult:r=>r.status==='ok'};
  runInNewContext(readFileSync(new URL('../tools/editor_strategies.js',import.meta.url),'utf8'),ctx);
  const joining='Joining premises in local scopes';
  const tree=[{strategy:'Premise completion',children:[{strategy:joining,children:[]}]}];
  const entries=[{...leo,strategy:tree[0].strategy,tree,contributors:2},{...cole,strategy:joining}];
  const restored=read(entries);
  assert.deepEqual(Array.from(restored,([unit,item])=>({unit,...item})),entries);
  assert.equal(ctx.strategyEngineLabel(restored.get(1)),'Cole v1');
  assert.equal(read([leo,cole],undefined,[leo,anna3]),undefined);
  for(const engineVersion of [undefined,0,2,3,'1',null])
    assert.equal(read([leo,{...cole,engineVersion}]),undefined);
  assert.equal(read([leo,{...cole,version:'v21'}]),undefined);
});

test('Lisa v1 remains distinct from Cole v1 in the signed search record',()=>{
  const entries=[leo,cole,{...lisa,unit:2,searchMillis:111}];
  const states=entries.map(()=>'confirmed');
  const restored=read(entries,states);
  assert.deepEqual(Array.from(restored,([unit,item])=>({unit,...item})),entries);
  assert.equal(read([leo,lisa],undefined,[leo,cole]),undefined);
  for(const engineVersion of [undefined,0,2,'1',null])
    assert.equal(read([leo,{...lisa,engineVersion}]),undefined);
  assert.equal(read([leo,{...lisa,version:'v21'}]),undefined);
});

test('Jake v1 survives replay and a changed engine invalidates its signed record',()=>{
  const entries=[leo,lisa,{...jake,unit:2,searchMillis:42}];
  const restored=read(entries,entries.map(()=>'confirmed'));
  assert.deepEqual(Array.from(restored,([unit,item])=>({unit,...item})),entries);
  assert.equal(read([leo,jake],undefined,[leo,lisa]),undefined);
  for(const engineVersion of [undefined,0,2,'1',null])
    assert.equal(read([leo,{...jake,engineVersion}]),undefined);
  assert.equal(read([leo,{...jake,version:'v21'}]),undefined);
});

test('Iris preserves its own method and can contribute a subproof to another engine',()=>{
  const ctx={verifiedResult:r=>r.status==='ok'};
  runInNewContext(readFileSync(new URL('../tools/editor_strategies.js',import.meta.url),'utf8'),ctx);
  const strategy='Compressed logical expressions',tree=[{strategy,children:[]}];
  const record={...iris,strategy,tree};
  const current={...iris2,strategy,tree};
  const mixed=[{...record,unit:0},current];
  const restored=read(mixed);
  for(const [unit,entry] of mixed.entries()){
    const saved=ctx.selectedStrategy({status:'ok',economy:{engine:'iris',engineVersion:entry.engineVersion,
      selected_count:1,selected_depth:1,strategy,strategy_tree:tree}});
    assert.equal(ctx.strategyEngineLabel(saved),'Iris v'+entry.engineVersion);
    assert.deepEqual({unit,...JSON.parse(JSON.stringify(saved))},entry);
    assert.deepEqual({unit,...restored.get(unit)},entry)
  }
  assert.equal(read([leo,current],undefined,[leo,record]),undefined);
  assert.equal(read([leo,record],undefined,[leo,current]),undefined);
  for(const engineVersion of [undefined,0,3,'1','2',null])
    assert.equal(read([leo,{...current,engineVersion}]),undefined);
  const team={...jake,tree:[{strategy:jake.strategy,children:tree}],contributors:2};
  for(const item of [record,team])assert.deepEqual({unit:1,...read([leo,item]).get(1)},item);
  for(const item of [{...record,engine:'jake'},{...current,engine:'jake'},
                     {...record,version:'v21'},{...record,milo:[[strategy]]},{...jake,tree}])
    assert.equal(read([leo,item]),undefined);
  assert.equal(read([leo,record],undefined,[leo,iris]),undefined);
});

test('Tess v1 credits joint specialisation and keeps older records sealed under their own engines',()=>{
  const ctx={proofFingerprint,headerJSON:JSON.stringify,verifiedResult:r=>r.status==='ok'};
  runInNewContext(readFileSync(new URL('../tools/editor_strategies.js',import.meta.url),'utf8'),ctx);
  const strategy='Joint specialisation',tree=[{strategy,children:[]}];
  const saved=ctx.selectedStrategy({status:'ok',economy:{
    engine:'tess',engineVersion:1,strategy,strategy_tree:tree,
    selected_count:1,selected_depth:1,searchMillis:7.75
  }});
  assert.equal(ctx.strategyEngineLabel(saved),'Tess v1');
  const prior={...leo,strategy,tree};
  const view={states:['confirmed','confirmed'],strategies:new Map([[0,prior],[1,saved]])};
  const packed=JSON.parse(JSON.stringify(ctx.packStrategies(view,{seal:'sample'})));
  const restored={states:view.states};
  readStrategies(restored,packed);
  const current={...tess,strategy,tree,searchMillis:7.75};
  assert.deepEqual(Array.from(restored.strategies,([unit,item])=>({unit,...item})),[prior,current]);
  assert.equal(ctx.strategyEngineLabel(restored.strategies.get(0)),'Leo v22');
  assert.equal(read([prior,{...current,engine:'jake'}],undefined,packed.strategies),undefined);
  for(const engineVersion of [undefined,0,2,'1',null])
    assert.equal(read([prior,{...current,engineVersion}]),undefined);
  assert.equal(read([prior,{...current,version:'v21'}]),undefined);
  assert.equal(read([prior,{...current,strategy:'Compressed logical expressions'}]),undefined);
});

test('Current policies share the catalogue for primary methods, trees and advice',()=>{
  const ctx={verifiedResult:r=>r.status==='ok'};
  runInNewContext(readFileSync(new URL('../tools/editor_strategies.js',import.meta.url),'utf8'),ctx);
  const methods=runInNewContext('[...sharedStrategies]',ctx);
  assert.equal(methods.length,233);
  for(const strategy of methods){
    const tree=[{strategy,children:anna.tree}],milo=[[strategy==='Direct proof'?'Rule matching':'Direct proof',strategy]];
    for(const [source,label] of [[leo,'Leo v22'],[anna4,'Anna v4'],[cole,'Cole v1'],[lisa,'Lisa v1'],[jake,'Jake v1'],[iris,'Iris v1'],[iris2,'Iris v2']]){
      const entry={...source,strategy,tree,milo};
      const restored=read([entry]).get(entry.unit);
      assert.deepEqual({unit:entry.unit,...restored},entry);
      const saved=ctx.selectedStrategy({status:'ok',economy:{engine:source.engine??'leo',
        engineVersion:source.engineVersion,selected_count:1,selected_depth:1,strategy,
        strategy_tree:tree,milo}});
      assert.equal(ctx.strategyEngineLabel(saved),label);
      assert.deepEqual(JSON.parse(JSON.stringify(saved)),restored)
    }
  }
});

test('Historical Anna versions retain their original strategy bounds',()=>{
  const joining='Joining premises in local scopes';
  assert.equal(read([{...anna3,strategy:joining}]).get(1).strategy,joining);
  for(const strategy of [joining,'Strengthening an induction predicate']){
    const tree=[{strategy,children:anna.tree}],milo=[['Direct proof',strategy]];
    for(const older of strategy===joining?[anna,anna2]:[anna,anna2,anna3]){
      assert.equal(read([{...older,strategy}]),undefined);
      assert.equal(read([{...older,tree}]),undefined);
      assert.equal(read([{...older,milo}]),undefined)
    }
    const nested=[{strategy:'Premise completion',children:tree}];
    const team={...anna2,strategy:nested[0].strategy,tree:nested,contributors:2};
    assert.deepEqual(read([team]).get(1).tree,nested)
  }
});
test('Changing engine metadata invalidates its seal, never a proof verdict',()=>{
  const states=['confirmed','confirmed'];
  assert.equal(read([leo,{...anna,engine:'unlisted'}],states),undefined);
  assert.equal(read([leo,{...anna,version:'v21'}],states),undefined);
  const {engine,...old}=anna;
  assert.equal(read([leo,old],states,[leo,anna]),undefined);
  assert.equal(read([leo,anna],states,[leo,anna2]),undefined);
  assert.equal(read([leo,anna2],states,[leo,anna]),undefined);
  assert.equal(read([leo,anna3],states,[leo,anna2]),undefined);
  assert.equal(read([leo,anna4],states,[leo,anna3]),undefined);
  assert.equal(read([{...leo,engineVersion:2},anna],states),undefined);
  for(const engineVersion of [1,5,'2','3','4',null])
    assert.equal(read([leo,{...anna,engineVersion}],states),undefined);
  assert.deepEqual(states,['confirmed','confirmed']);
});

test('Old and new certificates coexist and the seal includes search time and Milo advice',()=>{
  const timed={...leo,searchMillis:0};
  const milo=[['Rule matching','Equality substitution'],['Joining premises in local scopes'],['Direct proof']];
  const advised={...anna3,searchMillis:37.125,milo};
  for (const entries of [[timed,advised],[leo,advised],[timed,anna3]]) {
    const restored=read(entries);
    assert.deepEqual(Array.from(restored,([unit,item])=>({unit,...item})),entries);
  }
  const signed=[timed,advised];
  for(const changed of [{...advised,searchMillis:37},{...advised,milo:milo.slice(1)},anna3])
    assert.equal(read([timed,changed],undefined,signed),undefined);
});

test('Only contributing workers count, and the saved count belongs to the proof certificate',()=>{
  const ctx={proofFingerprint,verifiedResult:r=>r.status==='ok',headerJSON:JSON.stringify};
  runInNewContext(readFileSync(new URL('../tools/editor_strategies.js',import.meta.url),'utf8'),ctx);
  const economy={strategy:'Rule matching',selected_count:1,selected_depth:1,searchMillis:4.25,
    engine:'anna',engineVersion:3,milo:[['Rule matching']]};
  const observe=contributors=>ctx.selectedStrategy({status:'ok',economy:{...economy,contributors}});
  for(const count of [undefined,0,1,2.5,9,NaN,Infinity,'3',null,true])
    assert.equal(Object.hasOwn(observe(count),'contributors'),false);
  for(const contributors of [2,3,8]){
    const view={states:['confirmed','dependent'],generated:new Set([1]),strategies:new Map([[1,observe(contributors)]])};
    const data=ctx.packStrategies(view,{seal:'sample',generated:'01',keys:['a','b']});
    const saved=JSON.parse(JSON.stringify(data));
    const reopened={states:view.states,generated:view.generated};
    readStrategies(reopened,saved);
    assert.deepEqual({unit:1,...reopened.strategies.get(1)},
      {...anna3,searchMillis:4.25,milo:[['Rule matching']],contributors});
    assert.deepEqual(reopened.states,['confirmed','dependent']);
    const changed={...saved.strategies[0],contributors:contributors===2?3:2};
    assert.equal(read([changed],undefined,saved.strategies),undefined);
    delete changed.contributors;
    assert.equal(read([changed],undefined,saved.strategies),undefined);
  }
});

test('Malformed certificate fields are rejected without changing a verification state',()=>{
  const states=['confirmed','confirmed'];
  for(const searchMillis of [-1,NaN,Infinity,86400001,'500',null,true])
    assert.equal(read([{...leo,searchMillis}],states),undefined);
  for(const contributors of [-1,0,1,2.25,9,NaN,Infinity,'2',null,true])
    assert.equal(read([{...leo,contributors}],states),undefined);
  for(const milo of [null,1,[],[[]],['Direct proof'],[['unknown']],
    [['Rule matching','Rule matching']],[['Rule matching','Direct proof','Backward inference']],
    [['Joining premises in local scopes','unknown']],Array(4).fill(['Direct proof'])])
    assert.equal(read([{...leo,milo}],states),undefined);
  assert.deepEqual(states,['confirmed','confirmed']);
});

test('The compact editor path seals only the observed strategy and keeps advice separate',()=>{
  const ctx={proofFingerprint,verifiedResult:r=>r.status==='ok',headerJSON:JSON.stringify};
  runInNewContext(readFileSync(new URL('../tools/editor_strategies.js',import.meta.url),'utf8'),ctx);
  const milo=[['Witness selection'],['Direct proof'],['Equality substitution'],['Rule matching']];
  const economy={strategy:'Rule matching',selected_count:1,selected_depth:1,searchMillis:.125,engine:'leo',milo};
  const result={status:'ok',economy},row={steps:[{step:{easy:true},result}]};
  const item=ctx.compactStrategy(row);
  assert.deepEqual([...ctx.strategyNames(item)],['Rule matching']);
  const view={states:['confirmed'],strategies:new Map([[0,item]])};
  const record=ctx.packStrategies(view,{seal:'sample'});
  const restored={states:['confirmed']};
  readStrategies(restored,JSON.parse(JSON.stringify(record)));
  assert.deepEqual({unit:0,...restored.strategies.get(0)},
    {...leo,tree:anna.tree,searchMillis:.125,milo:milo.slice(0,3)});
  // A short header may drop a redundant one-node trace.
  ctx.headerJSON=data=>({length:data.strategies[0].tree?2000001:500});
  const compact=JSON.parse(JSON.stringify(ctx.packStrategies(view,{seal:'sample'})));
  const reopened={states:['confirmed']};
  readStrategies(reopened,compact);
  assert.deepEqual({unit:0,...reopened.strategies.get(0)},{...leo,searchMillis:.125,milo:milo.slice(0,3)});
  for(const change of [{hintMode:true},{similarMode:true},{reusedProof:true},{proofMode:'existing'},
    {status:'miss'},{economy:undefined}])
    assert.equal(ctx.selectedStrategy({...result,...change}),null);
});
