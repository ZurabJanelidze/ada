// Check both generated parsers against the source that the editor saves.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import '../public/assets/argument-parser.js';
import {draftProofCommands,publicationStatements,manuscriptDeclarations} from '../worker/declarations.mjs';

const leo={writer:'leo',enabled:true,entries:[]};
const commands=(text,imports=[])=>draftProofCommands(text,imports,leo,'65').units.flatMap(u=>u.commands.map(v=>v[1]));
const sample=[
 'Theory (Order).',
 'Formulators. P(), a.',
 'Section (First).',
 'Axiom (Private). P(a).',
 'Subsection (Inside).',
 'Theorem (Original). P(a).',
 'Proof. By Axiom A.1, P(a). QED.',
 'Subsection (Other).',
 'Theorem. P(a).',
 'Proof. By Theorem A1.1, P(a). QED.',
 'End Subsection.',
 'Theorem. P(a).',
 'Proof. By A2.1, P(a). QED.',
 'Section (Second).',
 'Subsection (Again).',
 'Theorem. P(a).',
 'Proof. By Theorem A.2, P(a). QED.',
 'End Section.'
].join('\n');
const visible=text=>publicationStatements(text,[],leo).map(r=>r.visible);

test('letters, subsection counters and unnumbered names are independent of internal stamps',()=>{
 assert.deepEqual(visible(sample),['','1','A.1','A1.1','A2.1','A.2','B1.1']);
 const extra=sample.replace('Theorem (Original).','Axiom. P(a).\nTheorem (Original).');
 assert.deepEqual(visible(extra),['','1','A.1','A1.1','A1.2','A2.1','A.2','B1.1']);
 const many=['Theory Alphabet.',...Array.from({length:28},(_,i)=>'Section (Part '+i+').\nAxiom. P.')];
 assert.deepEqual(visible(many.join('\n')).slice(-3),['Z.1','AA.1','AB.1']);
 assert.deepEqual(manuscriptDeclarations(sample,[]).stamps,['1.3','1.4','1.5','1.6']);
 const plan=commands(sample);
 assert.equal(plan[0],'Theory !named Order');
 assert.deepEqual(plan.filter(x=>/^(?:End )?(?:Section|Subsection)\b/.test(x)),['Section First','Subsection Inside',
   'Subsection Other','End Subsection','Section Second','Subsection Again','End Section']);
 for(const number of [4,6,9,12])assert.ok(plan.includes('conclude by @'+number+': P(a)'));
});

test('section commands are first-class rows and old headings have the same plan',()=>{
 const legacy=sample.replace(/^(Section|Subsection) (.+)\.$/gm,(_,kind,title)=>
   (kind==='Section'?'# ':'## ')+kind+' '+title+':').replace(/^End /gm,'# End ');
 const plan=commands(sample);
 assert.deepEqual(commands(legacy),plan);
 assert.deepEqual(visible(legacy),visible(sample));
 const model=globalThis.ADAArgumentParser(sample,[],leo);
 assert.deepEqual(model.rows.filter(r=>r.sectionBoundary).map(r=>r.cmd),
   ['section','subsection','subsection','end subsection','section','subsection','end section']);
 assert.ok(model.rows.filter(r=>r.sectionBoundary).every(r=>!r.waiting&&!r.comment&&!r.depth&&!r.stamp));
 assert.equal(model.rows[2].end,12);
 assert.equal(model.rows[4].end,6);
 assert.equal(model.rows[7].end,10);
 const notes=commands('Theory Order.\n\tSection (Not a scope).\n# Plain prose.\nSection (A nested (title)).\nEnd Section.');
 assert.deepEqual(notes,['Theory !named Order','Section A nested (title)','End Section']);
});

test('same-file siblings use the actual theory name and external sources the selected alias',()=>{
 const left='Theory Left.\nSection (First).\nSubsection (More).\nTheorem A1.1. a = a.\nProof. By reflexivity, a = a. QED.';
 const right=['Theory (Right).','Inherit Theory Parent.','Section (Other).','Subsection (More).',
   ...['Left.A1.1','Theorem Left.A1.1','Left.Theorem A1.1'].map(s=>'Theorem. a = a.\nProof. By '+s+', a = a. QED.')].join('\n');
 const local=commands('Theory Parent.\nFormulators. a.\n'+left.replace('Left.','Left.\nInherit Theory Parent.')+'\n'+right);
 assert.equal(local.filter(s=>s==='Inherit @1').length,2);
 assert.equal(local.filter(s=>s==='conclude by @7: a = a').length,3);
 const external=commands(right.replace('Inherit Theory Parent.','Extract from Theory Left.'),
   [{source:left,title:'Left',alias:'DifferentAlias',displays:leo}]);
 assert.equal(external[1],'Extract from Theory DifferentAlias');
 assert.equal(external.filter(s=>s==='conclude by @DifferentAlias.4: a = a').length,3);
 assert.ok(commands(right).some(x=>x.startsWith('!citation-error')));
});

test('named proof links, search hints and duplicate local captions retain their references',()=>{
 const text=['Theory (Logic).','Section (First).','Subsection (Steps).','Argument A1.1 (Identity).',
   'Assume nothing. Conclude nothing. QED.','Theorem (Identity) A1.2. [:].',
   'Proof of Theorem A1.2 by Argument A1.1.','Section (Next).','Theorem B.1. [:].',
   'Proof. Then [:] by using Theorem A1.2. QED.'].join('\n');
 const lines=commands(text);
 assert.ok(lines.includes('Proof of @5 by @4'),lines);
 assert.ok(lines.some(line=>line.endsWith('by using @5')),lines);
 const legacy=commands('Theory 4 (Legacy).\n# Section (Old):\nAxiom 4.1. P.\nTheorem 4.2. P.\nProof. By Axiom 4.1, P. QED.');
 assert.ok(!legacy.some(s=>s.startsWith('Section ')||s.includes('!named')));
 assert.ok(legacy.includes('conclude by @3: P'));
});

test('generated @ addresses use public labels and hide discharged premises from suggestions',()=>{
 const left=['Theory Left.','Inherit Theory Parent.','Section (First).','Subsection (More).',
    'Axiom. P(x).','Theorem. P(x).','Proof. By Axiom A1.1, P(x). QED.',
    'Section (Second).','Theorem. P(x).','Proof. By Theorem A1.2, P(x). QED.'].join('\n');
 const right=['Theory Right.','Inherit Theory Parent.','Section (First).','Subsection (More).',
    'Theorem. P(x).','Proof. By Left.A1.2, P(x). QED.'].join('\n');
 const source=['Theory Parent.','Formulators. P(), x.',left,right].join('\n');
 function menu(model,i){
   const group=model.rows[i].paragraph;
   const rows=model.stepContext(model.rows,group);
   const choices=model.citationOptions(rows,group.steps[0].index);
   return Object.fromEntries(choices.map(o=>[o.ref,model.numbers.citation(o,o.qualified)]))
 }
 const model=globalThis.ADAArgumentParser(source,[],leo);
 assert.deepEqual(menu(model,8),{'@7':'Axiom A1.1'});
 assert.deepEqual(menu(model,11),{'@8':'Theorem A1.2'});
 assert.deepEqual(menu(model,17),{'@8':'Left.Theorem A1.2','@11':'Left.Theorem B.1'});
 const external=globalThis.ADAArgumentParser(right,[{source:left,title:'Left',alias:'L',displays:leo}],leo);
 assert.deepEqual(menu(external,5),{'@L.6':'L.Theorem A1.2','@L.9':'L.Theorem B.1'});
});

test('both readers and the import payload preserve scope boundaries and printable names',async()=>{
 for(const asset of ['reader-model','reader-display']){
   const js=readFileSync(new URL('../public/assets/'+asset+'.js',import.meta.url),'utf8');
   const template=JSON.parse(js.match(/^  const template=(.*);$/m)[1]);
   const ctx={addEventListener(){},Blob,Response,TextDecoder,TextEncoder,DecompressionStream,atob,btoa,URL};
   ctx.window=ctx;
   for(const [,attrs,body] of template.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))
     if(!attrs.includes('text/plain'))runInNewContext(body,ctx);
   const model=await ctx.readPublication({raw:'// @displays v1 '+JSON.stringify(leo)+'\n'+sample,ancestors:[],kernel:'65'},ctx.ADAEditorModules);
   assert.equal(model.blocks.find(b=>b.kind==='chapter').label,'Theory');
   assert.equal(model.rows[0].line,'Theory (Order).');
   assert.equal(model.rows[5].line,'Theorem (Original) A1.1. P(a).');
   assert.equal(model.rows[15].line,'Theorem B1.1. P(a).');
   const markers=lines=>Array.from(lines.filter(s=>/^(?:End )?(?:Section|Subsection)\b/.test(s)||s.startsWith('Theory !')));
   assert.deepEqual(markers(model.verification.lines),markers(commands(sample)));
   assert.deepEqual(markers(model.verification.exportItem.lines),markers(commands(sample)));
   assert.equal(model.verification.exportItem.names.Private,undefined);
   assert.equal(model.verification.exportItem.labels[4],undefined);
   assert.equal(model.verification.exportItem.names.Original,'6');
   assert.ok(model.verification.exportItem.lines.includes('conclude by @6: P(a)'));
 }
 const model=globalThis.ADAArgumentParser(sample,[],leo);
 assert.equal(model.numbers.heading(model.rows[4]),'A1');
 assert.equal(model.numbers.heading(model.rows[14]),'B1');
 assert.ok(model.proofPlan(model.rows).lines.includes('conclude by @6: P(a)'));
});
