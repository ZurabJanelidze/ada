import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/assets/argument-parser.js';
import {draftProofCommands} from '../worker/declarations.mjs';

const root='Theory 1 (Reading).\nFormulators 1.1. P(), Q(), p, q.\nTheorem 1.2. If P(p) then P(p).\n';
function read(proof,writer='leo',heading=root){
 const model=globalThis.ADAArgumentParser(heading+proof,[],{writer});
 return {...model,...model.proofPlan(model.rows)}
}
function commands(s){
 return read(s).lines.slice(3,-1).map(s=>s.trim().replace(/\uFE01$/,''))
}
function wording(source,style){
 const js=readFileSync(new URL('../tools/leo_rewrite.js',import.meta.url),'utf8');
 const p=read(source);
 const write=runInNewContext(js+'\nleoWriteStep',{isProofStep:p.isSearch});
 let raw=root+source;
 for(const s of p.rows[3].paragraph.steps.slice().reverse())
   raw=raw.slice(0,s.from)+write(s,style)+raw.slice(s.to);
 return raw.slice(root.length)
}
const reader=asset=>{
 const js=readFileSync(new URL('../public/assets/'+asset+'.js',import.meta.url),'utf8');
 const template=JSON.parse(js.match(/^  const template=(.*);$/m)[1]);
 const ctx={addEventListener(){},Blob,Response,TextDecoder,TextEncoder,DecompressionStream,atob,btoa,URL};
 ctx.window=ctx;
 for(const [,attrs,body] of template.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))
   if(!attrs.includes('text/plain'))runInNewContext(body,ctx);
 return (proof,writer='leo',options={},kernel)=>ctx.readPublication({
   raw:'// @displays v1 '+JSON.stringify({writer,enabled:true,entries:[],...options})+'\n'+root+proof,
   ancestors:[],kernel},ctx.ADAEditorModules);
};

test('publication and private receipts read explicit rules under the selected kernel',async()=>{
 const verify=reader('reader-model');
 for(const kernel of ['53','63','64','65']){
   const explicit=Number(kernel)>=64;
   const proof='Proof. Assume P(p). Then P(p) by citation. QED.';
   const expected=explicit?'Conclude !citation P(p)':'Prove P(p) by using citation';
   const model=await verify(proof,'leo',{},kernel);
   const commands=draftProofCommands(root+proof,[],{writer:'leo'},kernel).units.flatMap(u=>u.commands.map(v=>v[1]));
   assert.ok(model.verification.lines.includes(expected),kernel+' reader '+model.verification.lines);
   assert.ok(commands.includes(expected),kernel+' receipt '+commands);
   const closure=await verify('Proof. Assume P(p). Then P(p) by closure. QED.','leo',{},kernel);
   assert.equal(closure.verification.lines.includes('Conclude !closure P(p)'),explicit);
   const hint=await verify('Proof. Assume P(p). Then P(p) by using citation. QED.','leo',{},kernel);
   assert.ok(hint.verification.lines.includes('Prove P(p) by using citation'),kernel+' explicit hint');
 }
});

test('Leo keeps an entry until the role changes, including across full stops',()=>{
 for(const start of ['Assume','Suppose','Consider','Case','Let']){
   const p=commands(start+' P(p). Q(q). Conclude P(p). Q(q). QED.');
   assert.deepEqual(p.filter(s=>/^(?:Assume|Conclude)\b/.test(s)),
     ['Assume P(p)','Assume Q(q)','Conclude P(p)','Conclude Q(q)'],start)
 }
 for(const start of ['Then','Notice','Therefore','Hence','This','We','It','So','Conclude']){
   const result=commands('Assume P(p). '+start+' P(p). QED.');
   assert.ok(result.includes((start==='Conclude'?'Conclude':'Prove')+' P(p)'),result.join(' / '))
 }
 assert.ok(commands('assume P(p). Then P(p). QED.').some(s=>s.includes('capital letter')));
 assert.ok(commands('Assume P(p). then Q(q). QED.').includes('Assume Q(q)'));
 assert.deepEqual(commands('Assume P(p). Assume Q(q). Thus P(p). QED.'),
   ['Proof','Assume P(p)','Assume Q(q)','Conclude P(p)','QED'])
});

test('Leo keeps separate levels on the same line, never inside text or mathematics',()=>{
 const proof=['Proof. Assume P(p). \\+ Case 1: Q(q). \\+ Assume P(p). Thus P(p).',
   '# A literal \\+ and \\- in the comment.',
   '\\- Conclude Q(q). ∴ Therefore P(p). QED.'].join('\n');
 const p=read(proof);
 assert.deepEqual(p.rows[3].argumentDepths,[1,2,3]);
 assert.equal(p.rows[4].argumentDepths,undefined);
 assert.deepEqual(p.rows[5].argumentDepths,[2,1]);
 assert.ok(p.rows.slice(0,3).every(r=>!r.argumentDepths));
 assert.deepEqual(p.lines.slice(3,-1),['Proof','Assume P(p)','Proof','Assume Q(q)','Proof','Assume P(p)',
   'Conclude P(p)','','QED','Conclude Q(q)','QED','Prove P(p)','QED']);
 assert.ok(commands('\\- Conclude P(p). QED.').some(s=>/depth 1/.test(s)));
 for(const writer of ['ada','anna','jake','tess','cole','lisa','iris','']){
   assert.ok(read(proof,writer).rows.every(r=>!r.argumentDepths&&!r.argumentMarkers))
 }
 assert.ok(!read('Assume P(\\+). Conclude [P[∴]]. QED.').rows[3].argumentMarkers)
});

test('the subargument layout follows nested markers across paragraphs without changing verification',async()=>{
 const proof=['Proof. Assume P(p). \\subproof Suppose Q(q). \\+ Assume P(p).',
   'Conclude P(p).\u200a\\- Conclude Q(q).','Conclude Q(q). \\qed Conclude P(p). QED.'].join('\n');
 const display=reader('reader-display'),verify=reader('reader-model');
 const enabled=await display(proof),inline=await display(proof,'leo',{indentSubarguments:false});
 const body=model=>Array.from(model.blocks).filter(b=>b.kind==='proof');
 assert.deepEqual(body(enabled).map(b=>b.proofDepth),[0,2,1]);
 assert.ok(body(inline).every(b=>b.proofDepth==null));
 assert.equal(JSON.stringify(body(enabled).map(b=>b.runs)),JSON.stringify(body(inline).map(b=>b.runs)));
 const expected=JSON.stringify((await verify(proof)).verification);
 for(const model of [enabled,inline,await verify(proof,'leo',{indentSubarguments:false})])
   assert.equal(JSON.stringify(model.verification),expected)
});

test('long commands enter and leave exactly one level and retain their spelling',()=>{
 const proof='Proof. Assume P(p). \\subproof Case 1: Q(q). \\+ Assume P(p). Thus P(p).\n\\qed Conclude Q(q). \\- Therefore P(p). QED.';
 const long=read(proof),short=read(proof.replace('\\subproof','\\+').replace('\\qed','\\-'));
 assert.deepEqual(long.lines,short.lines);
 assert.deepEqual(long.numbers,short.numbers);
 assert.deepEqual(long.rows[3].argumentDepths,[1,2,3]);
 assert.deepEqual(long.rows[4].argumentDepths,[2,1]);
 assert.ok(long.rows[3].steps.some(s=>s.argumentMarker==='open'&&s.raw==='\\subproof'));
 assert.ok(long.rows[4].steps.some(s=>s.argumentMarker==='close'&&s.raw==='\\qed'));
 assert.ok(commands('\\qed Conclude P(p). QED.').some(s=>/depth 1/.test(s)));
 assert.deepEqual(commands('\\subproof Assume P(p). Thus P(p). \\qed Then P(p). QED.'),
   commands('\\+ Assume P(p). Thus P(p). \\- Then P(p). QED.'));
 for(const lit of ['# \\subproof \\qed','Assume P(\\qed).','Assume $\\qed$ and {{\\subproof}}.',
   'Assume \\qedhere \\subproofs \\qed1 \\subproof_ \\\\subproof \\\\qed.'])
   assert.ok(!read('Assume P(p).\n'+lit+'\nThen P(p). QED.').rows[4].argumentMarkers,lit);
 assert.ok(read(proof,'ada').rows.every(r=>!r.argumentMarkers))
});

const recaps=['This shows','This proves','We have shown'].flatMap(s=>[s,s+' that']);
test('Leo reads verbal recaps as ordinary conclusions at the current depth',()=>{
 for(const depth of [1,2]){
   const start='Proof. '+(depth===2?'\\subproof ':'')+'Suppose P(p). Conclude P(p).\n';
   const end=depth===2?'\n\\qed QED.':' QED.';
   const reference=start+'Conclude P(p).'+end;
   for(const lead of [...recaps,'This shows that:','This  shows  that']){
     const sentence=lead+' P(p).',proof=start+sentence+end,p=read(proof),step=p.rows[4].steps[0];
     assert.deepEqual(commands(proof),commands(reference),proof);
     assert.deepEqual(p.numbers,read(reference).numbers,proof);
     assert.equal(step.raw,sentence);
     assert.equal(step.cmd,'conclude');
     assert.ok(!step.open&&!step.close&&!step.closesMarker&&!step.fill&&!step.malformed&&!p.isSearch(step.cmd));
     assert.deepEqual(p.rows[4].argumentDepths,[depth]);
     if(depth===2)assert.deepEqual(p.rows[5].argumentDepths,[1])
   }
 }
 assert.ok(commands('Proof. Assume P(p). This implies that P(p). QED.').includes('Prove P(p)'));
 assert.ok(!read('Proof. \\subproof Suppose P(p). Conclude P(p).\nThis shows that if P(p) then P(p). QED.','ada').lines.some(s=>s.includes('!shown')))
});
test('Leo requests the missing conclusion instead of filling dots or closing a scope',()=>{
 for(const lead of recaps)for(const dots of ['...', ' …', ' ….']){
   const sentence=lead+dots;
   const p=read('Proof. \\subproof Suppose P(p). Conclude P(p).\n'+sentence+'\n\\qed QED.');
   const step=p.rows[4].steps[0];
   assert.equal(step.raw,sentence);
   assert.match(step.malformed,/State the conclusion/,sentence);
   assert.ok(!step.fill&&!step.open&&!step.close&&!step.closesMarker,sentence);
   assert.match(p.lines[p.numbers.indexOf(step.n)],/^!citation-error State the conclusion/,sentence);
   assert.deepEqual(p.rows[4].argumentDepths,[2]);
   assert.deepEqual(p.rows[5].argumentDepths,[1]);
   assert.ok(!p.lines.some(s=>s.includes('!shown')||/^Prove /.test(s)))
 }
 assert.ok(commands('This shows that... QED.').some(s=>s.includes('State the conclusion')))
});
test('Leo does not infer depth changes from assumptions, Next, or Now let',()=>{
 const steps=['Assume P(p).','Let x be arbitrary.','Assume Q(q).','Next, Conclude Q(q).',
   'Now let y be arbitrary.','Conclude P(p).'];
 for(const depth of [1,2]){
   const prefix=depth===2?'Proof. \\subproof ':'Proof. ';
   const suffix=depth===2?'\n\\qed QED.':' QED.';
   const proof=prefix+steps.join('\n')+suffix,p=read(proof);
   const ordinary=proof.replace('Next, Conclude','Conclude').replace('Now let','Let');
   assert.deepEqual(commands(proof),commands(ordinary));
   assert.deepEqual(p.numbers,read(ordinary).numbers);
   assert.equal(commands(proof).filter(s=>s==='Proof').length,depth);
   assert.equal(commands(proof).filter(s=>s==='QED').length,depth);
   for(const row of p.rows.slice(4,3+steps.length)){
     assert.deepEqual(row.argumentDepths,[depth]);
     assert.ok(row.steps.every(s=>!s.open&&!s.close&&!s.exits&&!s.malformed),row.line.text)
   }
 }
});
test('an explicit exit and “This shows that” leave the enclosing subargument open',()=>{
 const start='Proof. \\subproof \\subproof Suppose P(p). Conclude P(p). \\qed ';
 const end='if P(p) then P(p). \\qed QED.';
 const p=read(start+'This shows that '+end),reference=read(start+'Conclude '+end);
 assert.deepEqual(p.lines,reference.lines);
 assert.deepEqual(p.numbers,reference.numbers);
 assert.deepEqual(p.rows[3].argumentDepths,[1,2,3,2,1]);
 assert.ok(!p.rows[3].steps.find(s=>s.raw.startsWith('This shows that')).close)
});

test('physical lists share one checker address and preserve the nested statement',()=>{
 const p=read('Assume:\n- P(p)\n- Q(q)\n-- P(q)\n--- Q(p)\n- P(p).\nConclude P(p). QED.');
 assert.equal(p.lines[4],'Assume P(p); (Q(q); (P(q); Q(p))); P(p)\uFE01');
 assert.equal(p.rows[8].steps[0].n,p.rows[3].steps[0].n);
 assert.deepEqual(p.numbers.slice(4,6),['4.1','4.2']);
 assert.ok(!p.rows[3].paragraph.steps.some(s=>s.waiting));
 assert.ok(commands('Assume:\n-- P(p).\nThen P(p). QED.').some(s=>/hyphen/.test(s)));
 const list=read('Assume P(p),\nQ(q).\nConclude P(p). QED.'),inline=read('Assume P(p), Q(q). Conclude P(p). QED.');
 assert.deepEqual(list.lines,inline.lines);assert.deepEqual(list.numbers,inline.numbers)
});
test('Leo records goal expressions and only a separate Prove request runs search',()=>{
 for(const phrase of ['Our goal is to prove that','We wish to establish','We want to show that',
     'We would like to prove','Let us try to derive','Goal:']){
   const sentence='(Goal 1) '+phrase+' P(p).';
   const p=read('Proof. Assume P(p). '+sentence+' Prove Goal 1. QED.');
   const step=p.rows[3].steps[2],k=p.numbers.indexOf(step.n);
   assert.equal(step.raw,sentence);
   assert.equal(step.cmd,'goal');assert.ok(!p.isSearch(step.cmd));
   assert.equal(p.stepDisplay(p.rows,step),'Goal 1');
   assert.equal(p.lines[k].trim().replace(/^Goal: /,'Goal '),'Goal P(p)');
   assert.equal(p.lines[k+1],'Prove @'+step.n);
   assert.equal(p.stepDisplay(p.rows,p.rows[3].steps[3]),'Conclusion 1')
 }
 const list=read('Proof. We would like to show:\n- P(p)\n- Q(q).\nProve Goal 1. QED.');
 assert.ok(list.lines.includes('Goal P(p); Q(q)\uFE01'));
 const hint=commands('Proof. We want to show that P(p) by citation. Prove Goal 1. QED.');
 assert.deepEqual(hint,['Proof','Goal P(p)','Prove @4.0.2 by using citation','QED']);
 assert.ok(!commands('Proof. Assume P(goal).\n# We want to try Q(q).\nConclude P(goal). QED.').some(t=>/^Goal /.test(t)));
 assert.ok(!read('We want to show P(p). Then P(p). QED.','ada').lines.some(t=>/^Goal /.test(t)))
});
test('Goal labels are proof-local, independently numbered, and respect subargument scope',()=>{
 const p=read('Proof. We wish to prove Q(q). (Assumption 1) Assume P(p). We want P(p) (Goal 1). '+
   '\\subproof (Goal 2) Q(q). Prove Goal 1. \\qed (Conclusion 1) Prove Goal 1. QED.');
 const g=p.rows[3].paragraph,goals=g.steps.filter(s=>s.cmd==='goal');
 assert.deepEqual(goals.map(step=>p.stepDisplay(p.rows,step)),['','Goal 1','Goal 2']);
 assert.deepEqual(p.lines.filter(t=>/^Prove /.test(t)),Array(2).fill('Prove @'+goals[1].n));
 assert.equal(p.stepByLabel(p.rows,goals[1],'Assumption 1').cmd,'assume');
 assert.equal(p.stepByLabel(p.rows,goals[1],'Conclusion 1').cmd,'prove');
 for(const invalid of ['Prove Goal 1. Our goal is P(p).','\\subproof Our goal is P(p). \\qed Prove Goal 1.',
      'Our goal is P(p). Prove Goal 2.'])
   assert.ok(commands('Proof. '+invalid+' QED.').some(line=>line.startsWith('!citation-error')),invalid);
 const bracketed=commands('Proof. [1.2.0.2] Our goal is P(p). Prove [1.2.0.2]. QED.');
 assert.deepEqual(bracketed,['Proof','Goal P(p)','Prove @4.0.2','QED'])
});
test('re-reading every offered phrasing recovers exact checker inputs, numbers and references',()=>{
 const display=reader('reader-display'),verify=reader('reader-model');
 return (async()=>{
   for(const proof of ['Assume P(p). Conclude P(p). QED.',
      'Proof. \\subproof Suppose P(p). Conclude P(p). \\qed This shows that if P(p) then P(p). QED.',
      'Assume P(p). \\+ Consider Q(q). Then Q(q). \\- Hence P(p). QED.',
      '[1.2.1] Assume P(p). Conclude by [1.2.1]: P(p). QED.',
      'Assume P(p). Notice P(p) by citation. QED.',
      'Proof. Assume P(p). (Goal 1) We want to show P(p). Prove Goal 1. QED.',
      '(Assumption 1) Assume P(p). (Conclusion 1) Conclude by Assumption 1: P(p). QED.',
      'Proof. Assume:\n- P(p)\n- Q(q).\nWe conclude that P(p). QED.']){
     const before=read(proof),expected=await verify(proof);
     for(const style of ['leo','concise','explicit']){
       const written=wording(proof,style),after=read(written);
       assert.deepEqual(after.lines,before.lines,written);
       assert.deepEqual(after.numbers,before.numbers,written);
       for(const readBack of [verify,display]){
         const actual=await readBack(written);
         for(const key of ['lines','numbers'])assert.deepEqual(Array.from(actual.verification[key]),Array.from(expected.verification[key]),written);
         assert.equal(actual.verification.unfinished,false)
       }
     }
   }
 })()
});

test('Leo reads round role labels on either side of a proof line without adding steps',()=>{
 for(const line of [
   (formula,role)=>'('+role+') '+formula+'.',
   (formula,role)=>formula+' ('+role+').',
   (formula,role)=>formula+'. ('+role+')'
 ]){
   const proof=['Proof. '+line('P(p)','Assumption'),line('P(p)','Goal'),line('P(p)','Conclusion')+' QED.'].join('\n');
   const p=read(proof),steps=p.rows[3].paragraph.steps.filter(s=>s.mark);
   assert.deepEqual(commands(proof),['Proof','Assume P(p)','Goal P(p)','Conclude P(p)','QED']);
   assert.deepEqual(steps.map(s=>p.stepDisplay(p.rows,s)),['Assumption 1','Goal 1','Conclusion 1']);
   for(const s of steps){
     assert.equal(s.raw,(root+proof).slice(s.from,s.to));
     assert.ok(!s.waiting&&!s.malformed)
   }
 }
 // The label before a second sentence is its prefix, even for two
 // consecutive assumptions. Parentheses inside mathematics stay intact.
 const p=read('Proof. Suppose P(p). (Assumption) Q(q). Conclude P(p). (Conclusion) QED.');
 const steps=p.rows[3].steps;
 assert.equal(steps[1].mark,null);
 assert.equal(steps[2].mark.role,'Assumption');
 assert.equal(steps[3].mark.role,'Conclusion');
 assert.equal(steps[4].cmd,'qed');
 assert.ok(!read('Proof. Assume P(Goal). Conclude P(Goal). QED.').rows[3].steps.some(s=>s.mark))
});

test('empty brackets in raw ADA proof expressions never mark or cite a step',()=>{
 for(const writer of ['leo','','ada']){
   for(const expr of ['[]','[]:[p]','[p]:[]','[]:[]','[][p]:[p]','P[]','[[]]','[P[p]]:[]']){
     const p=read('Proof. Assume '+expr+'. Conclude '+expr+'. QED.',writer);
     const lines=p.lines.slice(3,-1).map(s=>s.trim()).filter(s=>s!=='Proof'&&s!=='QED');
     assert.deepEqual(lines,['Assume '+expr,'Conclude '+expr],writer+' '+expr);
     assert.ok(!p.rows[3].steps.some(s=>s.mark||s.tags?.length),writer+' '+expr)
   }
 }
});

test('explicit and stored labels can cite an assumption containing [a]:[]',()=>{
 const heading='Theory 1.\nFormulators 1.1. a.\nTheorem 1.2. If [a]:[] then [a]:[].\n';
 for(const proof of [
   'Proof. (Assumption 1) Assume [a]:[]. Conclude as in Assumption 1. QED.',
   'Proof. [1.2.1] Assume [a]:[]. Conclude as in [1.2.1]. QED.'
 ]){
   const p=read(proof,'leo',heading);
   const lines=p.lines.slice(3,-1).map(s=>s.trim().replace(/^conclude /,'Conclude '));
   assert.deepEqual(lines,['Proof','Assume [a]:[]','Conclude as in @4.1','QED']);
   assert.deepEqual(p.rows[3].steps.filter(s=>s.mark).map(s=>s.mark.num),['1.2.1'])
 }
});

test('Leo keeps proof wording in prose and typesets the individual expressions inside reasons',async()=>{
 const display=reader('reader-display');
 // Mark exactly which substrings may participate in display math.
 const examples=[
   'Suppose $F(x)$ is true.',
   'Then $P(p)$ is true.',
   'Then $y=x$ by substituting $y$ in the place of the first $x$ in $x=x$.',
   'Substitute $y$ in the place of the first $x$ in $x=x$ to obtain $y=x$.',
   'Substitute $y$ in the place of the first $x$ in $x=x$.',
   'From $x=x$, substitute $y$ for the first $x$.',
   'Citing Assumption 1.',
   'Substitute $x$ in $y$ in $y=z$ to obtain $x=z$.',
   'Substitute $x$ in $y$ in $y=z$.',
   'Use $y=z$ to substitute $y$ in $z$ in $x=y$ to obtain $x=z$.',
   'Now, substitute $x$ in the place of the second $y$ in $y=y$ to obtain $y=x$.',
   'We get $y=x$ by replacing the first $x$ with $y$ in $x=x$.',
   'Since $x=x$, we get $y=x$ by substitution.',
   'Since $F(y)$ is true, we obtain $F(x)$ by $x=y$.',
   'But $F(x)$ is the same as $x=z$.',
   'From $x=x$, by substitution we get $y=x$.',
   'Since $P(p)$, we obtain $P(p)$ by Assumption 1.',
   'By Assumption 1, $x=y$.',
   'By Assumption 1, it follows that $x=y$.',
   'By Assumption 1, we obtain $x=y$.',
   'It follows from Assumption 1 that $x=y$.',
   'Then $x=x$ by reflexivity of equality.',
   'We have $P(p)$ since $P(p)$.',
   'Assuming $P(p)$, we get $Q(q)$ by substitution.',
   '(Conclusion 1) Then $y=x$ by substitution.',
   'Then $y=x$ by citation.',
   'Then $y=x$ by using application of inference.',
   'This shows that $y=x$.'
 ];
 for(const renderAll of [false,true])for(const expected of examples){
   const sentence=expected.replaceAll('$','');
   const {blocks}=await display('Proof. Suppose x=y. '+sentence+' QED.','leo',{renderAll});
   // Automatic typesetting may attach a final punctuation mark to a formula.
   const shown=blocks.flatMap(b=>b.runs||[]).map(r=>r.tex?'$'+r.tex+'$':r.text||'').join('')
     .replace(/([.,])\$/g,(_,mark)=>'$'+mark);
   assert.ok(shown.includes(expected),shown)
 }
});

test('Local definitions preserve names, grouping, slots and ordinary assumptions',()=>{
 for(const [sentence,result] of [
   ['Let F() be x=().','Introduce F(u) = x=u'],
   ['Define F() = (u=()).','Introduce F(v) = u=v'],
   ['Define F() = G().','Introduce F(u) = G(u)'],
   ['Define F(,) = (()=()).','Introduce F(u,v) = u=v'],
   ['Define F(a,b) = (a=b).','Introduce F(a,b) = a=b'],
   ['Consider F(t)= (t=z).','Introduce F(t) = t=z'],
   ['Since F(y) is true, we obtain F(x) by x=y.','Conclude that F(x) from F(y) by substitution with x=y'],
   ['But F(x) is the same as x=z.','Conclude that x=z from F(x) by definition'],
 ]){
   const lines=commands('Proof. Suppose x=y and y=z. '+sentence+' QED.');
   assert.ok(lines.includes(result),sentence+' '+lines.join(' / '))
 }
 for(const sentence of ['Let F() be arbitrary.','Let x be any.','Consider F(x)=y.','Consider P(p).']){
   const step=read('Proof. '+sentence+' QED.').rows[3].steps[1];
   assert.equal(step.cmd,'assume',sentence)
 }
 for(const sentence of ['Define F(t,t) = (t=x).','Define F(,) = x=().','Define F() = x.']){
   const step=read('Proof. '+sentence+' QED.').rows[3].steps[1];
   assert.ok(step.malformed,sentence)
 }
});

test('Compound prose stays in manuscript order and has matching publication and editor proof plans',async()=>{
 const verify=reader('reader-model'),display=reader('reader-display');
 for(const proof of [
   'Proof. We get P(p) by assuming P(p) since Assumption 1. QED.',
   'Proof. Assuming P(p), our goal is to prove P(p) (Goal 1). Prove Goal 1. QED.'
 ]){
   const editor=read(proof),checked=await verify(proof),book=await display(proof);
   for(const model of [checked,book]){
     assert.deepEqual(Array.from(model.verification.numbers),editor.numbers);
     assert.deepEqual(Array.from(model.verification.lines).slice(4),editor.lines.slice(4));
     assert.deepEqual(Array.from(model.rows[3].fragments),editor.rows[3].steps.map(s=>s.raw))
   }
   if(proof.includes('since')){
     const runs=book.blocks.flatMap(b=>b.runs||[]),words=runs.map(r=>r.text||r.tex||'').join('');
     assert.ok(words.indexOf('We get')>=0&&words.indexOf('We get')<words.indexOf('by assuming')&&words.indexOf('by assuming')<words.indexOf('since'),words);
     assert.ok(runs.some(r=>r.reasonFor===editor.rows[3].steps[2].n),JSON.stringify(runs).slice(-1050))
   }
 }
});

test('an unfinished argument leaves the following declarations in their own theory',()=>{
 for(const writer of ['leo','','ada']){
   for(const body of ['', '\n', '\n# Section (Next):', '\nProof.', '\nProof. Assume P(p).', '\nAssume P(p).']){
     const source=['Theory 1 (Drafts).','Formulators 1.1. P(), p.',
       'Argument 1.2 (Draft).'+body,
       'Theorem 1.3. If P(p) then P(p).','Proof. Assume P(p). Conclude P(p). QED.',
       'Theorem 1.4. If P(p) then P(p).','Proof.','Assume P(p). Conclude P(p). QED.',
       'Theorem 1.5. If P(p) then P(p).','Proof. Assume P(p).','Conclude P(p). QED.'].join('\n');
     const p=globalThis.ADAArgumentParser(source,[],{writer}),rows=p.rows;
     const claims=rows.filter(r=>r.cmd==='theorem'),draft=rows[2];
     assert.deepEqual(claims.map(r=>[r.stamp,r.depth]),[['1.3',0],['1.4',0],['1.5',0]],source);
     assert.ok(claims.every(r=>r.proofGroup?.closed));
     assert.ok(draft.emptyArgument||draft.argumentBody?.interrupted);
     assert.ok(!draft.argumentBody?.closed);
     const plan=p.proofPlan(rows);
     assert.equal(plan.lines[plan.map[2].at],'');
     let depth=0;
     for(const text of plan.lines){
       if(/^Theorem\b/.test(text))assert.equal(depth,0,plan.lines.join('\n'));
       if(text.trim()==='Proof')depth++;
       if(text.trim()==='QED')depth--;
       assert.ok(depth>=0)
     }
     assert.equal(depth,0)
   }
 }
});

test('an interrupted paragraph yields to the next top-level declaration',()=>{
 for(const writer of ['leo','']){
   for(const declaration of ['Argument.', 'Argument 1.3.', 'Formulators 1.3. q.', 'Notation 1.3. q.']){
     const source=['Theory 1 (Scopes).','Formulators 1.1. p, P().','Argument 1.2.',
       'Proof. Assume P(p).',declaration,'Theorem 1.4. If P(p) then P(p).',
       'Proof. Assume P(p). Conclude P(p). QED.'].join('\n');
     const {rows}=globalThis.ADAArgumentParser(source,[],{writer});
     assert.equal(rows[2].argumentBody?.interrupted,true,source);
     assert.deepEqual(rows.slice(4,6).map(r=>[r.stamp,r.depth]),[['1.3',0],['1.4',0]],source);
     assert.ok(rows[5].proofGroup?.closed)
   }
 }
});

test('proof links accept “is given by” and keep both citation ranges separate from the wording',()=>{
 const source=['Theory 1 (Links).','Formulators 1.1. P(), a.','Axiom 1.2. P(a).',
   'Argument 1.3 (Identity).','Proof. Assume P(a). Conclude P(a). QED.',
   'Theorem 1.4 (Result is given). If P(a) then P(a).',''].join('\n');
 for(const writer of ['leo','','ada']){
   for(const [title,connector,argument] of [
     ['Theorem 1.4','by','Argument 1.3'],
     ['Theorem 1.4','is given by','Argument 1.3'],
     ['Theorem 1.4','IS  GIVEN  BY','Identity'],
     ['Result is given','by','Identity'],
     ['Result is given','is given by','Identity']
   ]){
     const link='Proof of '+title+' '+connector+' '+argument+'.';
     const p=read(link,writer,source);
     assert.equal(p.rows.at(-1).cmd,'prooflink');
     assert.equal(p.lines.at(-1),'Proof of @5 by @4',link);
     const sites=p.referenceSites(p.rows,p.rows.length-1);
     assert.deepEqual(sites.map(s=>link.slice(s.from,s.to)),[title,argument],link)
   }
   assert.match(read('Proof of Theorem 1.4 is given by Argument 1.9.',writer,source).lines.at(-1),/^!link-error /)
 }
});

test('a completed argument keeps its private addresses and genuine nested commands retain their scope',()=>{
 const source=['Theory 1 (Scopes).','Argument 1.1.', 'Proof. Assume P(p). Conclude P(p). QED.',
   'Theorem 1.2. P(p).','Proof 1.3.','Proof 1.3.1.','Conclude 1.3.1.1. P(p).','QED.',
   'Conclude 1.3.2. P(p).','QED.','Proof of Theorem 1.2 by Argument 1.3.', 'Theorem 1.4. P(p).'].join('\n');
 for(const writer of ['leo','']){
   const {rows}=globalThis.ADAArgumentParser(source,[],{writer});
   assert.ok(rows[1].argumentBody.closed);
   assert.equal(rows[2].n,'2.1');
   assert.deepEqual(rows.slice(4,10).map(r=>r.depth),[0,1,2,2,1,1]);
   assert.equal(rows.at(-1).stamp,'1.4');
   assert.equal(rows.at(-1).depth,0)
 }
});

test('stamps saved on paragraph openers add neither steps nor theory declarations',async()=>{
 for(const writer of ['leo','','ada']){
   const proof=['Proof. Assume P(p).','Conclude P(p). QED.',
     'Theorem 1.3. If P(p) then P(p).','Proof. Assume P(p). Conclude P(p). QED.',
     'Theorem 1.4. If P(p) then P(p).','Proof.','Assume P(p). Conclude P(p). QED.'].join('\n');
   const stored=proof.replace('Proof.', 'Proof 1.3.').replace('Proof.', 'Proof 1.3.2.')
     .replace('Proof.', 'Proof 1.3.2.2.');
   const actual=read(stored,writer),clean=read(proof,writer);
   assert.deepEqual(actual.lines,clean.lines);
   assert.deepEqual(actual.numbers,clean.numbers);
   for(const r of actual.rows)for(const s of r.steps||[])
     assert.equal((root+stored).slice(s.from,s.to),s.raw);
   const book=await reader('reader-display')(stored,writer);
   assert.equal(Array.from(book.rows,r=>r.line).join('\n'),root+proof);
   assert.equal(book.verification.claims.length,3);
   assert.ok(book.verification.claims.every(c=>c.paragraph))
 }
});

test('separate child proof commands inside a numbered argument are not stale openings',()=>{
 const source=['Theory 1.','Argument 1.1.','Proof 1.1.1.',
   'Assume P(a).','Conclude P(a).','QED.','QED.','Theorem 1.2. If P(a) then P(a).'].join('\n');
 for(const writer of ['leo','']){
   const {rows}=globalThis.ADAArgumentParser(source,[],{writer});
   assert.equal(rows[2].cmd,'proof');
   assert.deepEqual(rows.map(r=>r.depth),[0,0,1,2,2,2,1,0]);
   assert.equal(rows[1].end,6);
   assert.equal(rows[2].end,5)
 }
});

test('visual bullets supply comma boundaries without adding proof steps or changing source',()=>{
 const prefix='Theory 1 (Lists).\nFormulators 1.1. P(,), Q(), R(), a, b.\n';
 const soft='\u200a',tab='\u2003',dash=soft+tab+'- ';
 for(const end of [soft+'then'+soft+tab+tab+'D.',soft+'then'+dash+'D.',dash+'then D.']){
   const claim='Theorem 1.2. If'+dash+'A'+dash+'B'+dash+'C'+end;
   assert.equal(read(claim,'leo',prefix).lines.at(-1),'Theorem If A, B, C then D')
 }
 const grouped='Theorem 1.2. If'+dash+'P(a,b), Q(a)'+dash+'R(b)'+soft+'then R(b).';
 assert.equal(read(grouped,'leo',prefix).lines.at(-1),'Theorem If (P(a,b), Q(a)), R(b) then R(b)');
 const premises=dash+'P(a,b)'+dash+'Q(a)'+dash+'R(b)';
 const proof='\nProof. Assume'+premises+'.'+soft+'Then'+dash+'P(a,b) by citation. QED.';
 const inline='If P(a,b), Q(a), R(b) then P(a,b).';
 const reference='Theorem 1.2. '+inline+'\nProof. Assume P(a,b), Q(a), R(b). Then P(a,b) by citation. QED.';
 const base=read(reference,'leo',prefix);
 for(const suffix of [soft+'then'+soft+tab+tab+'P(a,b).',', then'+dash+'P(a,b).',
    soft+'then:'+dash+'P(a,b).',dash+'then P(a,b).',', then P(a,b).']){
   const text='Theorem 1.2. If'+premises+suffix+proof;
   const p=read(text,'leo',prefix);
   assert.deepEqual(p.lines,base.lines);
   assert.deepEqual(p.numbers,base.numbers);
   assert.equal(p.rows.map(r=>r.line.text).join('\n'),prefix+text);
   for(const step of p.rows.at(-1).steps)
     assert.equal((prefix+text).slice(step.from,step.to),step.raw);
   const units=raw=>draftProofCommands(prefix+raw,[],{writer:'leo'},'64').units;
   assert.deepEqual(units(text).map(u=>u.commands),units(reference).map(u=>u.commands))
 }
 for(const kind of ['Axiom','Theorem','Proposition','Lemma','Corollary','Definition','Conjecture']){
   const claim=kind+' 1.2. ';
   assert.deepEqual(read(claim+'If:'+premises+soft+'then'+dash+'P(a,b).','leo',prefix).lines,
     read(claim+inline,'leo',prefix).lines,kind)
 }
});

test('only a dash with space at a top-level soft break can start a list',()=>{
 const prefix='Theory 1 (Literal).\n',soft='\u200a';
 for(const text of ['[r'+soft+'- s]', 'F(x'+soft+'- y)', 'x'+soft+'-y', 'x - y', 'x'+soft+'− y']){
   const p=read('Axiom 1.1. '+text+'.','leo',prefix);
   const inline=read('Axiom 1.1. '+text.replaceAll(soft,' ')+'.','leo',prefix);
   assert.deepEqual(p.lines,inline.lines,text)
 }
 assert.deepEqual(read('Theorem 1.1.'+soft+'- P(a).','leo',prefix).lines,
    read('Theorem 1.1. P(a).','leo',prefix).lines);
 assert.deepEqual(commands('Proof. Assume'+soft+'- P(p). Then'+soft+'- P(p) by citation. QED.'),
    commands('Proof. Assume P(p). Then P(p) by citation. QED.'))
});

test('a Shift+Enter continuation on a numbered proof bullet belongs to the same premise list',()=>{
 const text='Assume\n- P(p)\u200a- Q(q).\nConclude P(p). QED.';
 assert.deepEqual(commands(text),commands('Assume P(p), Q(q). Conclude P(p). QED.'))
});
