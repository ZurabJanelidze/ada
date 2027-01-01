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
   'Conclude that Q(a) from P(a) by Axiom 1.2.'])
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
test('An equality supplied as a reason transports a previous fact in either clause order',()=>{
 for(const s of ['Since x=y, we get y=x.', 'We get y=x since x=y.',
   'Because x=y, we obtain y=x.', 'Since the fact that x=y, we get y=x.',
   'From x=y, we get y=x.', 'Then y=x from x=y.', 'Then y=x by x=y.']){
   const {lines,steps}=read(s);
   assert.deepEqual(lines,['Conclude that y=x by substitution with x=y'],s);
   assert.equal(steps[0].compound.justification.kind,'substitution',s)
 }
 assert.deepEqual(read('Since x=y, we get x = y.').lines,['Conclude that x = y from x=y']);
 assert.deepEqual(read('Since x=y, by substitution we get F(y).').lines,
   ['Conclude that F(y) from x=y by substitution'])
});
test('A stated equality is evidence for substitution, including with a leading From',()=>{
 for(const s of ['Since x=x, by substitution we get y=x.', 'Since x=x, we get y=x by substitution.',
   'By substitution we get y=x since x=x.', 'We get y=x by substitution in x=x.',
   'By substitution of y in x=x, we get y=x.', 'By substituting y for x in x=x, we get y=x.']){
   assert.match(symmetrySteps(s)[0],/^Conclude that y=x from x=x by substitution(?: with x=y| of y| of x with y)?$/,s)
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

// Exercise the entries displayed in Commands → Arguments using the actual
// parser. Expected commands are independent of the catalogue's examples.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const grammar=runInNewContext(['manuscript_syntax','leo_catalogue']
 .map(name=>readFileSync(new URL('../tools/'+name+'.js',import.meta.url),'utf8')).join('\n')+
 '\n({leoClauseForms,leoLabelForms,leoSentenceTemplates,leoBareTemplates,leoMethodTemplates})');
test('Every combination in the catalogue resolves to its stated roles and reason',()=>{
 for(const [order,sentence] of Object.entries(grammar.leoSentenceTemplates)){
   const goal=order.includes('goal'),reason=order.includes('reason'),assumption=order.includes('assume');
   const {lines}=read(sentence+(goal?' Prove Goal 1.':''));
   const expected=assumption?['Assume P(a)']:[];
   if(goal)expected.push('Goal Q(a)','Prove @5.0.2'+(reason?' by using @3':''));
   else if(!order.includes('conclude'))expected.push('conclude by @3');
   else if(order==='reason conclude reason')expected.push('conclude that Q(a) from P(a) by @3');
   else expected.push(reason?'conclude by @3: Q(a)':'Prove Q(a)');
   assert.deepEqual(lines,expected,sentence)
 }
});
test('Clause families read consistently alone and in a sentence, preserving the expression',()=>{
 for(const [role,,sample] of grammar.leoClauseForms){
   const reason=role==='reason',result=/^(To obtain|Yielding) /.test(sample);
   const sentence=result?'Now, substitute x for y in y=y, '+sample.toLowerCase()+'.':
     !reason?sample+'.':sample.includes('second y')?sample+' to obtain y=x.':sample+', we get Q(a).';
   const {lines,steps}=read(sentence.replace('Theorem 1.1','Axiom 1.2'));
   assert.equal(lines.length,1,sentence);
   if(reason||result){
     assert.equal(steps[0]?.compound.role,'conclude',sentence);
     assert.ok(steps[0].compound.reason,sentence);
     assert.match(lines[0],/^conclude /i,sentence)
   }else if(role==='assume')assert.match(lines[0],/^(Assume (?:P\(a\)|x)|Let x be arbitrary)$/,sentence);
   else if(role==='goal')assert.equal(lines[0],'Goal Q(a)',sentence);
   else assert.match(lines[0],/^(?:Conclude|Prove) (?:Q\(a\)|y=y)$/,sentence)
 }
 for(const [role,name] of grammar.leoLabelForms){
   const statement={assume:'Suppose P(a)',conclude:'We have Q(a)',goal:'Our goal is to prove Q(a)'}[role];
   for(const s of ['('+name+' 1) '+statement,statement+' ('+name+' 1)']){
     const {p,lines}=read(s+'.');
     assert.equal(lines.length,1,s);
     assert.equal(p.rows[4].paragraph.steps[1].mark?.role,name,s)
   }
 }
});
test('Bare citations bind before role continuation and keep labels and exact source ranges',()=>{
 for(const [, ...examples] of grammar.leoBareTemplates)for(const s of examples){
   for(const ref of ['Theorem 1.1','reflexivity of equality']){
     const sentence=s.replace('Theorem 1.1',ref);
     assert.deepEqual(symmetrySteps(sentence),['conclude by @2: y=y'],sentence);
     assert.deepEqual(symmetrySteps(sentence.replace('y=y', 'F(a,b)=F(a,b)')),['conclude by @2: F(a,b)=F(a,b)']);
     for(const labelled of ['(Conclusion 1) '+sentence,sentence.slice(0,-1)+' (Conclusion 1).',
       sentence.includes(', ')?sentence.replace(', ',', (Conclusion 1) '):sentence.replace('y=y','y=y (Conclusion 1)')]){
       const p=globalThis.ADAArgumentParser(symmetry+labelled+' QED.',[],{writer:'leo'});
       const step=p.rows[4].paragraph.steps[2],c=step.compound;
       assert.equal(step.mark?.role,'Conclusion',labelled);
       assert.equal(step.raw,labelled);
       assert.equal(step.raw.slice(c.bodyFrom,c.bodyTo),'y=y');
       assert.equal(step.raw.slice(c.reasonFrom,c.reasonTo),c.reason);
       assert.equal(c.justification.reference,ref)
     }
   }
 }
 for(const sentence of ['From Theorem 1.9, y=y.','y=y by Theorem 1.9.'])
   assert.match(symmetrySteps(sentence)[0],/^!citation-error /);
 for(const s of ['Suppose Q(a) from Axiom 1.2.', 'Suppose F(a by Axiom 1.2).',
   'Assume $x from Axiom 1.2$.','A map from X to Y.', '(Goal 1) Q(a) by Axiom 1.2.'])
   assert.equal(read(s).steps.length,0,s);
 assert.equal(read('Q(a) from Axiom 1.2.','ada').steps.length,0)
});
test('Directed substitution preserves instruction, source, term order and selected occurrence',()=>{
 for(const sentence of [...grammar.leoMethodTemplates.filter(([,s])=>!s.includes('first x')).map(([,s])=>s),
     'By replacement of the second occurrence of y with x in y=y, we have y=x.',
     'In y=y, substitute x for the second y to get y=x.',
     'From y=y, by substituting x for the second y we get y=x.',
     'Replace the second y in y=y by x to get y=x.',
     'Substitution of x for the second y in y=y gives y=x.',
     'Substitute x for the second y in y=y, giving y=x.',
     'We now substitute x for the second y in y=y to obtain y=x.',
     'Replace the second occurrence of y with x in y=y to obtain y=x.',
     'Substitute x for the 2nd y in y=y to get y=x.',
     'By substituting x for the second y in y=y, we obtain y=x.',
     'We get y=x by replacing the second y with x in y=y.']){
   assert.deepEqual(symmetrySteps('Applying Theorem 1.1, we get y=y. '+sentence),
     ['conclude by @2: y=y','Conclude that y=x from y=y by substitution of y with x at occurrence 2'],sentence)
 }
});

test('A conclusion may name the first occurrence in a reflexive source after the result',()=>{
 const sentence=grammar.leoMethodTemplates.find(([,s])=>s.includes('first x'))[1];
 assert.deepEqual(symmetrySteps(sentence),['Conclude that y=x from x=x by substitution of x with y at occurrence 1']);
 assert.deepEqual(read('We have x=x by reflexivity.').lines,['Conclude that x=x by reflexivity']);
 assert.deepEqual(read('We have x=x by reflexivity of equality.').lines,['Conclude that x=x by reflexivity']);
 assert.deepEqual(symmetrySteps('We have x=x by reflexivity of equality.'),['conclude by @2: x=x']);
 assert.deepEqual(symmetrySteps('Substitute x for the second y in y=y.'),
   ['Conclude from y=y by substitution of y with x at occurrence 2']);
});

test('A reason alone executes once and has no manuscript conclusion to print',()=>{
 for(const sentence of ['Substitute y in the place of the first x in x=x.',
   'From x=x, substitute y for the first x.', 'In x=x, replace the first x with y.',
   'By substituting y for the first x in x=x.', 'Replace the first x in x=x by y.']){
   const {lines,steps}=read('Suppose x=y. '+sentence);
   assert.deepEqual(lines,['Assume x=y','Conclude from x=x by substitution of x with y at occurrence 1'],sentence);
   const s=steps.at(-1),c=s.compound;
   assert.equal(s.raw,sentence);
   assert.ok(c.implicitConclusion&&c.bodyFrom===c.bodyTo);
   assert.equal(c.reason,sentence.slice(0,-1))
 }
 for(const lead of ['By','From','Using','By using','Apply','Applying','Use','Invoking','According to'])
   assert.deepEqual(read(lead+' Axiom 1.2.').lines,['conclude by @3'],lead);
 for(const lead of ['Cite','Citing','Repeating','Restate','By','From'])
   assert.deepEqual(read('(Assumption 1) Suppose P(a). '+lead+' Assumption 1.').lines,
     ['Assume P(a)','conclude from @5.1'],lead);
 assert.deepEqual(read('From P(a), by Axiom 1.2.').lines,['conclude from P(a) by @3']);
 assert.deepEqual(read('By Axiom 1.2 with x, y.').lines,['conclude by @3 with x and y']);
 assert.match(read('By Axiom 1.2, Axiom 1.9.').lines[0],/^!citation-error/);
 for(const sentence of ['By substitution.','By modus ponens.','By citation.','Substitute y for x.'])
   assert.match(read(sentence).lines[0],/^!citation-error/,sentence);
 assert.equal(read('Substitute y for the first x in x=x.','ada').steps.length,0)
});

test('Two top-level in clauses identify replacement, old term and source in that order',()=>{
 for(const s of ['Substitute x in y in y=z to obtain x=z.',
   'Then x=z by substituting x in y in y=z.', 'In y=z, substitute x in y to get x=z.']){
   const {lines,steps}=read(s);
   assert.deepEqual(lines,['Conclude that x=z from y=z by substitution exchanging x with y'],s);
   const {reason,justification}=steps[0].compound;
   assert.deepEqual(justification.terms.map(t=>reason.slice(t.from,t.to)),['x','y','y=z'])
 }
 assert.deepEqual(read('Substitute x in y in y=z.').lines,['Conclude from y=z by substitution exchanging x with y']);
 assert.deepEqual(read('Substitute F(x) in the first y in P(y,y).').lines,
   ['Conclude from P(y,y) by substitution of y with F(x) at occurrence 1']);
 assert.deepEqual(read('Substitute x in Axiom 1.2.').lines,['conclude by @3 with x'])
});

test('A disjunction just assumed can be the cited inference, without changing repetitions',()=>{
 for(const expression of ['P(a) or Q(b)','P(a) or Q(a)']){
   assert.deepEqual(read('If we assume '+expression+', then we get R(a) by '+expression+'.').lines,
     ['Assume '+expression,'Conclude by @5.1: R(a)']);
   assert.deepEqual(read('Suppose '+expression+'. Then '+expression+' by '+expression+'.').lines,
     ['Assume '+expression,'Conclude that '+expression+' from '+expression])
 }
});
test('Visual line breaks and alignment preserve the formal proof and its line numbers',()=>{
 const code=source=>{
   const model=ADAArgumentParser(source,[],{writer:'leo'});
   const {lines,numbers}=model.proofPlan(model.rows);
   return {lines,numbers}
 };
 const proof='Proof. Let x be arbitrary. Suppose F(x). Conclude F(x). So x=x. QED.';
 const ordinary='Theory 1 (Line breaks).\nTheorem 1.1. For any x, we have x=x.\n'+proof;
 const laidOut=ordinary.replace('Theorem','\u2003Theorem').replace('we have ','we have\u200a\u2003\u2003')
   .replace('Let x','\u2003Let x').replace(' Conclude','\u200a\u2003\u2003Conclude').replace(' QED','\u200aQED');
 assert.deepEqual(code(laidOut),code(ordinary))
});

function theoremPlan(statement,{writer='leo',heading='Theorem'}={}){
 const source=header.slice(0,header.lastIndexOf('Theorem'))+heading+' (Identity) 1.3. '+statement+'.';
 const parser=globalThis.ADAArgumentParser(source,[],{writer});
 const {rows,proofPlan}=parser,before=parser.commandAt(rows,3),plan=proofPlan(rows);
 assert.equal(rows.map(r=>r.line.text).join('\n'),source);
 assert.equal(plan.lines.length,4);
 assert.equal(plan.blocks.length,0);
 assert.equal(parser.commandAt(rows,3),before);
 return plan.lines.at(-1)
}
test('Leo reads the same premise and conclusion in a theorem and in a proof',()=>{
 for(const wording of [
   'Given P(a), we can conclude P(a)', 'Supposing that P(a), we obtain P(a)',
   'Assuming P(a), it follows that P(a)', 'We obtain P(a) by assuming P(a)',
   'We first suppose P(a) and then derive P(a)', 'Under the assumption that P(a), we infer P(a)',
   'From P(a) we can conclude P(a)'
 ]){
   const {steps}=read(wording+'.');
   assert.deepEqual(steps.map(s=>s.compound.role),['assume','conclude'],wording);
   assert.equal(theoremPlan(wording),'Theorem If we are given P(a) then P(a)',wording)
 }
 for(const heading of ['Theorem','Proposition','Lemma','Corollary']){
   assert.equal(theoremPlan('assuming P(a), we conclude P(a)',{heading}),
     heading+' If we are given P(a) then P(a)')
 }
 assert.equal(theoremPlan('Given R(a,b), P(a), we can conclude R(a,b)'),
   'Theorem If we are given R(a,b), P(a) then R(a,b)');
 assert.equal(theoremPlan('Given P(a); Q(a), we can conclude P(a); Q(a)'),
   'Theorem If we are given P(a), Q(a) then P(a), Q(a)');
 assert.equal(theoremPlan('We can conclude P(a) is true'),'Theorem P(a) is true\uFE01');
 assert.equal(theoremPlan('Let x be any, then x=x'),'Theorem For any x, we have x=x');
 assert.equal(theoremPlan('Assume x, F(), F(x), then F(x)'),'Theorem For any x, F(), If we are given F(x) then F(x)');
 assert.equal(theoremPlan('We have shown that P(a)'),'Theorem P(a)');
 assert.equal(theoremPlan('Given if P(a) then Q(a), we get Q(a)'),
   'Theorem If we are given (if P(a) then Q(a)) then Q(a)')
});
test('Theorem reading keeps evidence, explicit expressions and other writers separate',()=>{
 for(const statement of ['From P(a) we get P(a)','Given P(a), we cannot conclude Q(a)',
    '[[P[a]]:[Q[a]]]','If P(a) then Q(a)','For any x, if P(x) then Q(x)']){
   assert.equal(theoremPlan(statement),'Theorem '+statement)
 }
 assert.equal(theoremPlan('From Axiom 1.2 we can conclude Q(a)'),'theorem From @3 we can conclude Q(a)');
 assert.equal(theoremPlan('We obtain P(a) by assuming P(a)',{writer:'ada'}),'Theorem We obtain P(a) by assuming P(a)')
});

test('A named citation or closure checks one rule, in either clause order',()=>{
 for(const method of ['citation','closure']){
   for(const sentence of ['Then P(a) by '+method+'.','We have P(a) by '+method+'.',
       'By '+method+', P(a).','By '+method+', we conclude P(a).','Conclude P(a) by '+method+'.']){
     const {lines,steps}=read(sentence);
     assert.deepEqual(lines,['Conclude !'+method+' P(a)'],sentence);
     assert.equal(steps[0].compound.justification.kind,method)
   }
 }
 assert.deepEqual(read('Conclude nothing by citation.').lines,['Conclude !citation nothing']);
 assert.deepEqual(read('By closure, [[P[a]]:[P[a]]].').lines,['Conclude !closure [[P[a]]:[P[a]]]']);
 assert.deepEqual(read('Conclude [:] by citation.').lines,['Conclude !citation [:]']);
 assert.deepEqual(read('Then P(a) by using citation.').lines,['Prove P(a) by using citation']);
 assert.deepEqual(read('Then Q(a) by Axiom 1.2.').lines,['conclude by @3: Q(a)']);
});
