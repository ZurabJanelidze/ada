import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../public/assets/argument-complexity.js';
import '../public/assets/argument-graph.js';
import '../public/assets/argument-parser.js';
import '../public/assets/argument-model.js';
import '../public/assets/argument-loader.js';

const {units,format,apply}=globalThis.ADAArgumentComplexity;
const {ArgumentGraph}=globalThis.ADAArgumentGraph;
const build=globalThis.ADAArgumentModel.build;

test('root, slots, bare immediate declarations, nested pins and reserved tokens agree with ADA',()=>{
  for(const [text,value] of [
    ['',1],['A very long name',1],['P[]',2],['[x][y]',4],['[x][x]',3],['[x][x][x[]]',6],
    ['[x][[x][y]]',6],['[a][P[]]',5],['F[x][G[x]]',4],['[x][y]:[P[x][y]]',8],
    ['[x][[]][![]][:[]][@[]][[]:[]][[]%[]]',16],
    ['@[]',2],['@[![P[]][a]]',6],['@[![P[a]]:[P[a]]]',6],
    ['@[![P[]][a]@[![P[a]]:[P[a]]]:[[P[a]]:[P[a]]]]',16]
  ])assert.equal(units(text),value,text);
  assert.equal(format(2),'0.02');
  assert.equal(units('['.repeat(5000)+'x'+']'.repeat(5000)),5001);
  for(const text of [']','[x',null])assert.throws(()=>units(text));
});

test('one declaration per heading and one cost per branch, independent of folds and imported books',()=>{
  const model=build([
    {id:'x',title:'Main',role:'root',source:`Theory 1.
# Section (First):
Formulators 1.1. P(), a.
## Subsection (Rules):
Axiom 1.2. P(a).
Theorem 1.3. P(a).
Conclude P(a). QED.`},
    {id:'y',title:'User',role:'inheritor',imports:['x'],source:'Theory 2.\nAxiom 2.1. P(a).'}
  ]);
  const g=new ArgumentGraph(model).project();
  const declarations=g.order.filter(n=>n.declaration&&n.docId==='x');
  assert.equal(declarations.length,3);
  const main=model.plans.find(p=>p.id==='x');
  assert.ok(main.lines.includes('Proof !checking @6'));
  const inherited=model.plans.find(p=>p.id==='y').imports[0];
  assert.ok(inherited.lines.includes('Theorem P(a)'));
  assert.ok(!inherited.lines.some(s=>s.includes('Proof')||s.includes('Conclude')));
  apply(g,'x',{theoryUnits:13,values:{
    '3':[5,null,[2,1],false],'5':[3,null,[2],false],'6':[3,4,[2],false],
    '7.1':[3,4,[2],false]
  }});
  apply(g,'y',{theoryUnits:1500,values:{'2':[3,null,[2],false]}});
  const first=g.order.find(n=>n.label==='First');
  const rules=g.order.find(n=>n.label==='Rules');
  assert.equal(g.nodes.get(g.root).complexityUnits,13);
  assert.equal(first.complexityUnits,15);
  assert.equal(rules.complexityUnits,10);
  assert.deepEqual(declarations.map(n=>n.proofUnits),[null,null,4]);
  assert.deepEqual(declarations.map(n=>n.complexityUnits),[5,3,7]);
  assert.deepEqual(declarations[0].components.map(id=>g.nodes.get(id).complexityUnits),[2,1]);
  g.fold(true,true);g.project();g.fold(false,true);g.project();
  assert.equal(first.complexityUnits,15);
  assert.equal(g.nodes.get(g.root).complexityUnits,13);
});

test('unknown proof totals remain distinct from axioms and measured zero',()=>{
  const g=new ArgumentGraph(build([{id:'d',source:'Theory 1.\n# Section (Start):\nTheorem 1.1. P(a).'}]));
  apply(g,'d',{theoryUnits:null,values:{3:[3,null,[2],true]}});
  const claim=g.order.find(n=>n.declaration);
  assert.ok(claim.proofPending);
  assert.equal(claim.statementUnits,3);
  assert.equal(claim.complexityUnits,null);
  assert.equal(g.nodes.get(claim.parent).complexityUnits,null);
});

test('quantified variables are local, paired iff and conjunction components keep separate addresses',()=>{
  const model=build([{id:'x',source:`Theory 1.
Formulators 1.1. P(), Q().
Theorem 1.2. P(a).
Assume ∀(x)(P(x)). Assume a, (P(a) ⇔ Q(a)). Conclude P(a) ∧ Q(a). Assume R(), S(), b, R(b) ⇔ S(b), R(b). QED.`}]);
  const parts=num=>model.nodes.filter(n=>n.component&&n.address===num);
  assert.equal(parts('4.1').length,0);
  assert.equal(parts('4.2').length,3);
  assert.equal(parts('4.3').length,2);
  assert.equal(parts('4.4').length,6);
});

test('only replay operations from the saved proof header enter the measurement plan',async()=>{
  const replayLines={'4.1':[['restate','[P[a]]']]};
  const {documents}=await ADAArgumentLoader.local('// @proofs v1 '+JSON.stringify({codes:['ok'],replayLines})+
    '\nTheory 1.\nAxiom 1.1. P(a).\nTheorem 1.2. P(a).\nThe proof is easy.');
  const [plan]=build(documents).plans;
  assert.deepEqual(plan.replayLines,replayLines);
  assert.equal(plan.codes,undefined);
});

test('a quantified right side of iff stays intact and replacement parameters stay local',()=>{
  const model=build([{id:'x',source:`Theory 1.
Formulators 1.1. P(), Q(,), replacement in () of () into () satisfying (), j.
Theorem 1.2. P(j).
Assume P(replacement in (j) of (u) into (v) satisfying (Q(u,v))). Conclude P(j) iff there is some a, b such that Q(a,b). QED.`}]);
  const parts=num=>model.nodes.filter(n=>n.component&&n.address===num);
  assert.ok(model.nodes.some(n=>n.address==='4.1'));
  assert.equal(parts('4.1').length,0);
  assert.equal(parts('4.2').length,2);
  assert.ok(parts('4.2').every(n=>n.text.includes('some a, b')));
});

const {proofDepths,scores}=globalThis.ADAArgumentComplexity;
const claim=(docId,address)=>({declaration:true,docId,address});
const proof=units=>[2,units,[],units===null];

test('depth follows repeated uses and shared premises across alias namespaces as books arrive',()=>{
  const main={id:'m',imports:[{alias:'P',id:'base'},{alias:'Unused',id:'u'}]};
  const base={id:'base',imports:[{alias:'P',id:'older'}]};
  const [a,b,c,d]=['2','3','4','5'].map(n=>claim('m',n));
  const depths=proofDepths({order:[a,b,c,d]},['m','base','older','u']);
  const local=scores(main,{values:{2:proof(3),3:proof(4),4:proof(5),5:proof(6)},
    citations:{2:[],3:['P.2','P.2'],4:['2','P.2'],5:['3','4','4']}});
  assert.deepEqual(local.uses[3],[[1,'2'],[1,'2']]);
  depths.receive(main,local);
  assert.deepEqual([...depths.needed],['base']);
  assert.equal(a.depthUnits,3n);
  assert.equal(d.depthUnits,null);
  assert.equal(d.substantialityUnits,null);
  assert.equal(d.depthPending,true);
  depths.receive(base,scores(base,{values:{2:proof(6),3:proof(10)},citations:{2:['P.2'],3:['P.3']}}));
  assert.deepEqual([...depths.needed],['older']);
  const old={id:'older'};
  const changed=depths.receive(old,scores(old,{values:{2:proof(4)},citations:{2:[]}}));
  assert.deepEqual([...changed],['m']);
  assert.deepEqual([a,b,c,d].map(n=>n.depthUnits),[3n,24n,18n,66n]);
  assert.deepEqual([a,b,c,d].map(n=>n.substantialityUnits),[9n,96n,90n,396n]);
  assert.equal(d.depthPending,false);
  assert.equal(depths.needed.size,0);
});

test('missing and cyclic dependencies prevent partial scores without affecting independent proofs',()=>{
  const order=['1','2','3','4','5','6','7','8','9'].map(n=>claim('x',n));
  const plan={id:'x',imports:[{id:'z',alias:'Missing'}]},depths=proofDepths({order},['x','z']);
  depths.receive({id:'z'},null);
  depths.receive(plan,scores(plan,{values:Object.fromEntries(order.map(n=>[n.address,proof(n.address==='4'?null:7)])),
    citations:{1:['2'],2:['1'],3:['1','5'],4:[],5:[],6:['4'],7:['Typo.5'],8:['Missing.5'],9:['91']}}));
  assert.deepEqual(order.map(n=>n.depthUnits),[null,null,null,null,7n,null,null,null,null]);
  assert.deepEqual(order.map(n=>n.substantialityUnits),[null,null,null,null,49n,null,null,null,null]);
  assert.ok(!order.some(n=>n.depthPending));
});

test('deep chains use exact hundredths without recursion or expanding the citation tree',()=>{
  const values={},citations={},plan={id:'x'};
  for(let i=1;i<=12000;i++){
    values[i]=proof(1);
    citations[i]=i===1?[]:[String(i-1),String(i-1)];
  }
  const last=claim('x','12000');
  proofDepths({order:[last]},['x']).receive(plan,scores(plan,{values,citations}));
  assert.equal(last.depthUnits,2n**12000n-1n);
  assert.equal(last.substantialityUnits,2n**12000n-1n);
});

test('substantiality multiplies proof complexity by depth, preserving all four decimal places',()=>{
  const plan={id:'x'},order=[claim('x','1'),claim('x','2')];
  const depths=proofDepths({order},['x']);
  const score=(a,b)=>scores(plan,{values:{1:proof(a),2:proof(b)},citations:{1:[],2:['1','1']}});
  depths.receive(plan,score(20,30));
  assert.equal(order[0].substantialityUnits,400n);  // 0.20 × 0.20
  assert.equal(order[1].depthUnits,70n);
  assert.equal(order[1].substantialityUnits,2100n); // 0.70 × 0.30
  depths.receive(plan,score(21,28));
  assert.equal(order[1].depthUnits,70n);
  assert.equal(order[1].substantialityUnits,1960n);
  depths.receive(plan,score(1,1));
  assert.equal(order[1].substantialityUnits,3n);    // 0.03 × 0.01
});
