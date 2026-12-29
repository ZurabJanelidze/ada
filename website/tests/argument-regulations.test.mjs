import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/assets/argument-parser.js';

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
 return (proof,writer='leo')=>ctx.readPublication({
   raw:'// @displays v1 '+JSON.stringify({writer,enabled:true,entries:[]})+'\n'+root+proof,
   ancestors:[]},ctx.ADAEditorModules);
};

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
 assert.equal(commands('Assume P(p). Assume Q(q). Thus P(p). QED.').filter(s=>s==='Proof').length,2)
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

test('Leo reads “This shows that” as a checked subargument conclusion, preserving the manuscript',()=>{
 const start='Proof. \\subproof Suppose P(p). Conclude P(p).\n',claim='if P(p) then P(p).';
 const expected=read(start+'We have shown that '+claim+' QED.');
 for(const lead of ['This shows that ','This shows that: ','This  shows  that ']){
   const proof=start+lead+claim+' QED.',p=read(proof),step=p.rows[4].steps[0];
   assert.deepEqual(p.lines,expected.lines);
   assert.deepEqual(p.numbers,expected.numbers);
   assert.equal(step.raw,lead+claim);
   assert.equal(step.cmd,'conclude');assert.ok(step.close&&step.closesMarker);
   assert.equal(step.closeLabel,'This shows that');
   assert.ok(!p.isSearch(step.cmd));
   assert.deepEqual(p.rows[3].argumentDepths,[1,2]);
   assert.deepEqual(p.rows[4].argumentDepths,[1]);
   assert.ok(p.lines.includes('QED !shown if P(p) then P(p)'))
 }
 for(const dots of ['...', ' …', ' ….']){
   const p=read(start+'This shows that'+dots+' QED.');
   assert.ok(p.rows[4].steps[0].fill&&p.rows[4].steps[0].close);
   assert.deepEqual(p.lines,read(start+'This proves ... QED.').lines)
 }
 assert.deepEqual(commands('Assume P(p). Conclude P(p). This shows that '+claim+' QED.'),
   commands('Assume P(p). Conclude P(p). We have shown that '+claim+' QED.'));
 assert.ok(commands('This shows that... QED.').some(s=>s.includes('no open subproof')));
 assert.ok(commands('Assume P(p). This shows that P(p). QED.').every(s=>!/^Prove /.test(s)));
 assert.ok(commands('Proof. Assume P(p). This shows that P(p). QED.').includes('Conclude P(p)'));
 assert.ok(commands('Proof. Assume P(p). This implies that P(p). QED.').includes('Prove P(p)'));
 assert.ok(!read(start+'This shows that '+claim+' QED.','ada').lines.some(s=>s.includes('!shown')))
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
 assert.equal(p.lines[5],'Assume P(p); (Q(q); (P(q); Q(p))); P(p)\uFE01');
 assert.equal(p.rows[8].steps[0].n,p.rows[3].steps[0].n);
 assert.deepEqual(p.numbers.slice(5,7),['4.1','4.2']);
 assert.ok(!p.rows[3].paragraph.steps.some(s=>s.waiting));
 assert.ok(commands('Assume:\n-- P(p).\nThen P(p). QED.').some(s=>/hyphen/.test(s)));
 const list=read('Assume P(p),\nQ(q).\nConclude P(p). QED.'),inline=read('Assume P(p), Q(q). Conclude P(p). QED.');
 assert.deepEqual(list.lines,inline.lines);assert.deepEqual(list.numbers,inline.numbers)
});
test('re-reading every offered phrasing recovers exact checker inputs, numbers and references',()=>{
 const display=reader('reader-display'),verify=reader('reader-model');
 return (async()=>{
   for(const proof of ['Assume P(p). Conclude P(p). QED.',
      'Proof. \\subproof Suppose P(p). Conclude P(p). This shows that if P(p) then P(p). QED.',
      'Assume P(p). \\+ Consider Q(q). Then Q(q). \\- Hence P(p). QED.',
      '[1.2.1] Assume P(p). Conclude by [1.2.1]: P(p). QED.',
      'Assume P(p). Notice P(p) by citation. QED.',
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
