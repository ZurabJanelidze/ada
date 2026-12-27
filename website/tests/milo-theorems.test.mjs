import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../public/assets/milo.js';
import '../public/assets/milo-theorems.js';

const {theoremKey:key,theoremFeatures:features,theoremPredictor:predict,theoremOperators:ops,
  theoremOverlap:overlap,valid}=globalThis.adaMilo;
const {fit}=globalThis.adaMiloTrainTheorems;
const rule='Theorem For any x, if P(x) then Q(x)',input='Theorem P(a)';
const conclusion='Theorem For any z, if F(z) and G(z) then H(z) iff K(z)';
function row(goal,used,offered){
  return {features:features(goal),keys:[key(used)],available:offered.map(key),
    context:offered.map(line=>overlap(ops(goal),ops(line)))}
}
test('Labels, variable names and numbering can change while repeated arguments stay distinct',()=>{
  assert.equal(key(rule),key('Lemma @5 For any z, if X(z) then Y(z)'));
  assert.notEqual(key(rule),key('Theorem For any x, if P(x) then P(x)'));
  assert.notEqual(key(rule),key('Theorem For any x, if P(x) then Q(y)'));
  assert.notEqual(key('Lemma U or V'),key('Lemma U and V'))
});
test('Theorems with equal citation frequency change order with the goal',async()=>{
  const group=[row(input,input,[input,rule]),row(conclusion,rule,[input,rule])];
  const graph=await fit([group,structuredClone(group)]);
  const rank=predict(graph);
  const scope=[['Previous.11',input],['2',rule]];
  assert.equal(rank(input,scope)[0],'Previous.11');
  assert.equal(rank(conclusion,scope)[0],'2');
  assert.deepEqual(rank(conclusion,[['33',input]]),['33']);
  assert.deepEqual(rank(conclusion,[]),[]);
  assert.deepEqual(rank(input,[['2','Theorem Y(b)'],['3','Theorem P(b)']]),['3'])
});
test('Learned overlap can suggest an unseen pattern without seeing held-out citations',async()=>{
  const unique='Lemma For any t, F(t,t)';
  const a=[row('Theorem P(b)',input,[input,rule,'Lemma X(b,b)'])];
  const b=[row('Theorem F(b)',unique,[unique])];
  const graph=await fit([a,b]);
  assert.deepEqual(graph.validation,{size:2,hits:1,baseline:0});
  const one=await fit([a]);
  assert.equal(one.validation,null);
  assert.deepEqual(predict(one)('Theorem F(c)',[['2',unique],['3','Lemma For any t, Z(t,t)']]),['2']);
  assert.deepEqual(predict(one)('Theorem F(c)',[['3','Lemma For any t, Z(t,t)']]),[]);
  const abort=new AbortController();abort.abort();
  await assert.rejects(fit([a],abort.signal),{name:'AbortError'})
});
test('Invalid counts, malformed keys and inconsistent held-out totals fail validation',async()=>{
  const graph=await fit([[row(input,input,[input,rule])]]);
  const model={version:1,trainedAt:new Date().toISOString(),editions:1,failed:0,skipped:0,proofs:0,
    paired:0,strategies:0,rows:[],pairs:[],validation:null,theorems:graph};
  assert.equal(valid(model),true);
  for(const change of [g=>g.edges++,g=>g.rows.push(g.rows[0]),g=>g.rows[0][0]='@title.7',
    g=>g.overlap.pop(),g=>g.overlap[0][1]=-1,g=>g.rows[0][2][0][0]++,
    g=>g.validation={size:2,hits:2,baseline:1}]){
    const copy=structuredClone(model);
    change(copy.theorems);
    assert.equal(valid(copy),false)
  }
});
