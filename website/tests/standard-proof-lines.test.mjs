import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {inspectStructure} from '../tools/structure-scan.mjs';

const python=process.env.ADA_PYTHON||(existsSync('/opt/anaconda3/bin/python')?'/opt/anaconda3/bin/python':'python3');
const source=readFileSync(new URL('../tools/structure-lines.js',import.meta.url),'utf8');
const report=runInNewContext(source+'\nstructureReport');

test('v61 ignores goal annotations when grading a proof but still inspects real statements',async()=>{
  const scan=(verb,kernel='61')=>inspectStructure([
    '// @displays v1 {"enabled":true,"writer":"leo","entries":[]}',
    'Theory 1 (Units).',
    'Formulators 1.1. P(), Q(), a, M(,).',
    'Theorem 1.2. If P(a) then P(a).',
    'Proof. Assume P(a). '+verb+' M(Q(a),Q()). Conclude P(a). QED.'
  ].join('\n'),python,tmpdir(),kernel);
  const aim=await scan('Our goal is');
  assert.equal(aim.saturationBadge,'S0I0');
  assert.equal(aim.structure,'S');
  assert.equal((await scan('Our goal is','62')).saturationBadge,'S0I0');
  assert.equal((await scan('Our goal is','63')).saturationBadge,'S0I0');
  assert.equal((await scan('Our goal is','64')).saturationBadge,'S0I0');
  assert.equal((await scan('Goal','60')).structure,'N');
  assert.equal((await scan('Assume')).structure,'N');
});

test('v57 locates repeated and permuted specialisations in otherwise saturated proofs',async()=>{
  const raw=[
    'Theory 1 (Replacements).',
    'Formulators 1.1. a, b, V(,), d.',
    'Axiom 1.2. For any F(,,), F(a,b,d).',
    'Theorem 1.3. V(a,d).',
    'Conclude by Axiom 1.2 with (u,v,w) ↦ (V(u,w)): V(a,d). QED.',
    'Theorem 1.4. V(a,a).',
    'Conclude by Axiom 1.2 with (u,v,w) ↦ (V(u,u)): V(a,a). QED.',
    'Theorem 1.5. V(b,a).',
    'Conclude by Axiom 1.2 with (u,v,w) ↦ (V(v,u)): V(b,a). QED.'
  ].join('\n');
  const scan=text=>inspectStructure(text,python,tmpdir(),'57');
  const complete=await scan(raw);
  assert.equal(complete.structure,'S');
  assert.equal(complete.standard,false);
  const partial=await scan(raw+'\nTheorem 1.6. V(b,b).');
  assert.equal(partial.standard,undefined);
  assert.equal(partial.structureLines.at(-1).standard,undefined);
  for(const {structureLines:lines} of [complete,partial]){
    assert.deepEqual([lines[4].standard,lines[6].standard,lines[8].standard],[true,false,false]);
    assert.deepEqual([lines[3].standard,lines[5].standard,lines[7].standard],[true,true,true])
  }
});

test('physical lines cover implicit closures, skip notes and exclude uninspected commands',()=>{
  const shape={content:true,count:8,lines:[{at:0},null,{steps:[[1,3],null,[4,4]]},{steps:[[5,7]]}]};
  const ok={status:'ok',kind:'compute',standard:true};
  const rows=[
    {...ok,kind:'theorem'},{status:'ok',kind:'proof'},{status:'idle',kind:'comment'},
    ok,ok,ok,{...ok,kind:'qed',standard:false},{status:'ok',kind:'prooflink'}
  ];
  const lines=report(shape,rows).structureLines;
  assert.equal(lines[1],null);
  assert.equal(lines[2].standard,true);
  assert.equal(lines[3].standard,false);
  for(const change of [
    {standard:undefined},{pending:true},{restored:true},{provisional:true},{dependencies:['1']},
    {deferred:true},{structureIncomplete:true},{searchDeferred:true},{proofOpen:true},{status:'error'}
  ]){
    const partial=report(shape,rows.with(4,{...ok,standard:false,...change}));
    assert.equal(partial.standard,undefined);
    assert.equal(partial.structureLines[2].standard,undefined);
    assert.equal(partial.structureLines[3].standard,false)
  }
  const legacy=report(shape,rows.map(({standard,...row})=>row));
  assert.equal(legacy.standard,undefined);
  assert.ok(!legacy.structureLines.some(line=>line&&'standard' in line))
});

for(const version of ['58','59','60','61','62','63','64','65'])test('v'+version+' reads both named and positional argument maps',async()=>{
  const scan=(rule,template,goal,kernel=version)=>inspectStructure([
    'Theory 1 (Free slots).',
    'Formulators 1.1. a, b, V(,), d, T(,,).',
    'Axiom 1.2. For any '+rule+'.',
    'Theorem 1.3. '+goal+'.',
    'Conclude by Axiom 1.2 with '+template+': '+goal+'. QED.'
  ].join('\n'),python,tmpdir(),kernel);
  const rule='F(,,), F(a,b,d)';
  const plain=await scan(rule,'T(,,)','T(a,b,d)');
  const named=await scan(rule,'(u,v,w) ↦ (T(u,v,w))','T(a,b,d)');
  const diagonal=await scan('F(), F(a)','V(,)','V(a,a)');
  const prefix=await scan(rule,'V(,)','V(a,b)');
  for(const proof of [plain,named,diagonal,prefix])assert.equal(proof.structure,'S');
  if(['60','61','62','63','64','65'].includes(version)){
    assert.deepEqual([plain,named,diagonal,prefix].map(r=>r.saturationBadge),
      ['S3I0','S3I0','S2','S2I1']);
    for(const r of [plain,named,diagonal,prefix]){
      assert.equal(r.saturationBadge,r.structureLines.at(-1).saturationBadge);
      assert.equal(r.freeSlots,undefined);
      assert.equal(r.standard,undefined)
    }
    return
  }
  assert.deepEqual([plain.standard,plain.freeSlots],[true,true]);
  assert.deepEqual([named.standard,named.freeSlots],[true,false]);
  assert.equal(named.structureLines.at(-1).freeSlots,false);
  assert.deepEqual([diagonal.standard,diagonal.freeSlots],[false,true]);
  assert.deepEqual([prefix.standard,prefix.freeSlots],[true,false]);
  assert.equal((await scan(rule,'T(,,)','T(a,b,d)','57')).freeSlots,undefined);
});
