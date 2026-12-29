import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../public/assets/argument-parser.js';

const header='Theory 1 (Reading).\nFormulators 1.1. a, P(), Q().\nAxiom 1.2. If P(a) then Q(a).\nTheorem 1.3. If P(a) then Q(a).\n';
function read(sentence,writer='leo'){
 const text=header+'Proof. '+sentence+' QED.';
 const p=globalThis.ADAArgumentParser(text,[],{writer});
 const plan=p.proofPlan(p.rows);
 const steps=p.rows[4].paragraph?.steps||[];
 for(const s of steps)assert.equal(text.slice(s.from,s.to),s.raw,sentence);
 const lines=plan.lines.slice(5,-2).map(s=>s.trim().replace(/\uFE01$/,''));
 return {lines,steps:steps.filter(s=>s.compound),p}
}
test('Every order of assumption, conclusion and reason gives the same checked lines',()=>{
 for(const sentence of [
   'Assuming that P(a), we get Q(a) by Axiom 1.2.',
   'Assuming P(a), by Axiom 1.2 we deduce Q(a).',
   'We get Q(a) by assuming P(a) since Axiom 1.2.',
   'We infer Q(a) by Axiom 1.2 under the hypothesis that P(a).',
   'By Axiom 1.2, we have Q(a) on the assumption that P(a).',
   'By Axiom 1.2, supposing that P(a), it follows that Q(a).',
   'If we assume P(a), then we get Q(a) using Axiom 1.2.',
   'Given P(a), the conclusion is that Q(a) in view of Axiom 1.2.',
   'Under the assumption of P(a), this yields Q(a) by applying Axiom 1.2.',
   'Taking P(a) as given, we can infer Q(a) as a consequence of Axiom 1.2.',
   'Suppose that P(a); we therefore conclude that Q(a) by Axiom 1.2.'
 ]){
   const {lines,steps}=read(sentence);
   assert.deepEqual(lines,['Assume P(a)','conclude by @3: Q(a)'],sentence);
   assert.deepEqual(steps.map(s=>s.compound.role),['assume','conclude'],sentence);
   assert.deepEqual(steps.map(s=>s.raw.slice(s.compound.bodyFrom,s.compound.bodyTo)),['P(a)','Q(a)']);
   assert.equal(steps[1].compound.justification.reference,'Axiom 1.2')
 }
});
test('A named goal and its request refer to the same statement in either order',()=>{
 for(const s of [
   'Assuming P(a) our goal is to prove Q(a) (Goal 1).',
   'Supposing that P(a), (Goal 1) we wish to establish that Q(a).',
   '(Goal 1) Our goal is to prove Q(a) based on an assumption P(a).',
   '(Goal 1) We want to show Q(a) under the assumption that P(a).',
   '(Goal 1) To prove Q(a), suppose that P(a).',
   'Assume P(a), we would like to demonstrate Q(a).',
   'We try to prove Q(a) by assuming P(a).'
 ]){
   const {lines,steps}=read(s+' Prove Goal 1.');
   assert.deepEqual(lines,['Assume P(a)','Goal Q(a)','Prove @5.0.2'],s);
   assert.deepEqual(steps.map(s=>s.compound.role),['assume','goal'])
 }
 assert.deepEqual(read('Assuming P(a), our goal is to prove Q(a) by Axiom 1.2. Prove Goal 1.').lines,
   ['Assume P(a)','Goal Q(a)','Prove @5.0.2 by using @3'])
});
test('Explicit replacements, simultaneous inputs and search hints remain distinct',()=>{
 for(const sentence of [
   'By substituting a for x in Axiom 1.2, we obtain Q(a).',
   'We obtain Q(a) by replacing x by a in Axiom 1.2.',
   'Then Q(a) by the substitution x := a in Axiom 1.2.',
   'It follows that Q(a) by Axiom 1.2 with x = a.'
 ])assert.deepEqual(read(sentence).lines,['conclude by @3 with a for x: Q(a)'],sentence);
 assert.deepEqual(read('By replacing x and y with F(a,b) and d respectively in Axiom 1.2, we get Q(a).').lines,
   ['conclude by @3 with F(a,b) for x and d for y: Q(a)']);
 assert.deepEqual(read('Assuming P(a), we get Q(a) by modus ponens.').lines,
   ['Assume P(a)','prove Q(a) by using application of inference']);
 assert.match(read('We get Q(a) by substituting a for x.').lines[0],/^!citation-error .*substitution/);
 assert.match(read('Assuming P(a), we get Q(a) by Axiom 1.9.').lines[1],/^!citation-error/)
});
test('A reason never creates an assumption or resolves a future reference',()=>{
 for(const s of ['From Assumption 1 by Axiom 1.2, we get Q(a).','Since Assumption 1, we get Q(a) by Axiom 1.2.']){
   assert.match(read(s).lines[0],/^!citation-error/,s);
   assert.deepEqual(read('(Assumption 1) Assume P(a). '+s).lines,
     ['Assume P(a)','conclude that Q(a) from @5.1 by @3'],s)
 }
 assert.deepEqual(read('Since P(a), we have Q(a) by Axiom 1.2.').lines,['conclude that Q(a) from P(a) by @3']);
 assert.deepEqual(read('We get Q(a) since P(a).').lines,['Conclude that Q(a) from P(a)']);
 assert.deepEqual(read('We get Q(a) by assuming P(a) since [1.9.1].').lines.slice(1).map(s=>s.split(' ')[0]),['!citation-error']);
});
test('No accidental splits of quantified formulas, nested prose or native commands',()=>{
 for(const s of ['Suppose that if P(a), then Q(a).','Assume for any x, we have P(x).',
   'Assume (if P(a) then Q(a)).','Suppose P(assuming x, we get y).','Assume $P(x), we get Q(x)$.',
   'Assume {{[P[we get Q(a)]]}}.','We have shown that if P(a) then Q(a).','Conclude by Axiom 1.2: Q(a).',
   'Conclude that Q(a) from P(a) by Axiom 1.2.','We have P(a) by citation.'])
   assert.equal(read(s).steps.length,0,s);
 assert.equal(read('Assuming P(a), we get Q(a).','ada').steps.length,0);
 assert.deepEqual(read('Assuming P(a), we get Q(a).').lines,['Assume P(a)','Prove Q(a)']);
 assert.deepEqual(read('Assuming P(a) then Q(a).').lines,['Assume P(a)','Prove Q(a)']);
 assert.deepEqual(read('Assuming that for any x, we have P(x), we get Q(a).').lines,
   ['Assume for any x, we have P(x)','Prove Q(a)'])
});
