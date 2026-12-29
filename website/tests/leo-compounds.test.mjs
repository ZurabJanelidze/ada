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

test('Sequencing and modal verbs compose with the assumption and conclusion cues',()=>{
 for(const lead of ['Assume','We can assume we are given','We first suppose we have any',
      'First, suppose we have','Let us first assume that','We may first suppose that we are given']){
   for(const [end,command] of [['then','Prove'],['then derive','Prove'],['then deduce that','Prove'],
     ['then conclude','Prove'],['we then conclude that','Prove'],['then we can conclude that','Prove'],
     ['then our goal is to prove','Goal']]){
     const sentence=lead+' x and '+end+' x=x.';
     const {lines,steps}=read(sentence);
     assert.deepEqual(lines,['Assume x',command+' x=x'],sentence);
     assert.deepEqual(steps.map(s=>s.raw.slice(s.compound.bodyFrom,s.compound.bodyTo)),['x','x=x'],sentence)
   }
 }
 assert.deepEqual(read('We first suppose we have any x.').lines,['Assume x']);
 assert.deepEqual(read('We can assume we are given x.').lines,['Assume x']);
 assert.deepEqual(read('We first suppose P(a) and then derive Q(a) by Axiom 1.2.').lines,
   ['Assume P(a)','conclude by @3: Q(a)']);
 assert.deepEqual(read('We conclude Q(a) by first assuming P(a) and using Axiom 1.2.').lines,
   ['Assume P(a)','conclude by @3: Q(a)']);
 for(const sentence of ['We can assume P(a) and Q(a).','We first suppose that if P(a), then Q(a).',
     'We can assume that for any x, we have P(x).']){
   const {lines}=read(sentence);
   assert.equal(lines.length,1,sentence);
   assert.match(lines[0],/^Assume /,sentence)
 }
});

const symmetry='Theory 1 (Equality).\nTheorem (reflexivity of equality) 1.1. For any x, x=x.\nProof. Assume x. Assume F(), F(x). Conclude F(x). QED.\nTheorem 1.2. For any x, y, if x=y then y=x.\nProof. Suppose x=y. ';
function symmetrySteps(sentence){
 const p=globalThis.ADAArgumentParser(symmetry+sentence+' QED.',[],{writer:'leo'});
 return p.proofPlan(p.rows).lines.slice(-2-sentence.split('. ').length,-2).map(s=>s.replace(/\ufe01$/,''))
}
test('A stated equality is evidence for substitution, including with a leading From',()=>{
 for(const s of ['Since x=x, by substitution we get y=x.', 'Since x=x, we get y=x by substitution.',
   'By substitution we get y=x since x=x.', 'We get y=x by substitution in x=x.',
   'By substitution of y in x=x, we get y=x.', 'By substituting y for x in x=x, we get y=x.']){
   assert.match(symmetrySteps(s)[0],/^Conclude that y=x from x=x by substitution(?: with x=y| of y)?$/,s)
 }
 assert.deepEqual(symmetrySteps('We clearly have  y=y. From  y=y, by substitution we get y=x.').map(s=>s.toLowerCase()),
   ['prove y=y','conclude that y=x from y=y by substitution']);
 assert.deepEqual(symmetrySteps('We clearly have y=y by reflexivity of equality. By substitution we get y=x.'),
   ['conclude by @2: y=y','Conclude that y=x by substitution'])
});
test('A typo suggests a unique earlier result without lending its proof',()=>{
 const [line]=symmetrySteps('We clearly have  y=y by reflexvitiy of equality.');
 assert.match(line,/^!citation-error .*Did you mean “reflexivity of equality”\?$/);
 assert.doesNotMatch(line,/@2/);
 assert.doesNotMatch(symmetrySteps('We clearly have y=y by symmetry of equality.')[0],/Did you mean|@2/)
});

test('A hypothetical premise is different from an assertion used as evidence',()=>{
 for(const cue of ['we can conclude','we can deduce that','one could infer','we may derive']){
   const s='Let x be any. From F(x) '+cue+' F(x). Therefore, x=x.';
   const {lines,steps}=read(s);
   assert.equal(lines[0],'Let x be arbitrary',s);
   assert.equal(lines[1],'Assume F(x)',s);
   assert.equal(lines[2],cue==='we can conclude'?'Conclude F(x)':'Prove F(x)',s);
   assert.equal(lines[3],'Prove x=x',s);
   assert.deepEqual(steps.map(s=>s.compound.role),['assume','conclude']);
 }
 for(const s of ['From F(x) we get F(x).','Since F(x), we can conclude F(x).',
   'From Axiom 1.2 we can conclude Q(a).','From Step 3, we can conclude Q(a).',
   'From P(a), we can conclude Q(a) by Axiom 1.2.',
   'From x=x, by substitution we get y=x.']){
   assert.ok(!read(s).lines.some(l=>l.startsWith('Assume ')),s)
 }
 for(const lead of ['Then conclude','We then conclude that','Then we can conclude']){
   assert.deepEqual(read('Suppose x. '+lead+' x=x.').lines,['Assume x','Prove x=x'],lead)
 }
 assert.deepEqual(read('Assume x and then directly conclude x=x.').lines,['Assume x','Conclude x=x']);
 assert.deepEqual(read('Assume x. Conclude x=x.').lines,['Assume x','Conclude x=x']);
 assert.deepEqual(read('Assume x. This shows that x=x.').lines,['Assume x','Conclude x=x'])
});
