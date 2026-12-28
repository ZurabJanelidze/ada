import test from 'node:test';
import assert from 'node:assert/strict';
import {splitGraph,splitBodies,rewriteDependent,rewriteDependents,identityReferences} from '../worker/split-core.mjs';

const source=[
  'Theory 3 (Original).',
  '# Section (Foundations):',
  '## Subsection (Tools):',
  'Formulators 3.1. P(), a.',
  'Axiom 3.2 (first). P(a).',
  '# End Subsection.',
  '# Section (Consequences):',
  'Axiom (side) 3.3. P(a).',
  'Theorem 3.4 (repeat). P(a).',
  '[3.4.1] Conclude by first#1: P(a). Conclude by Axiom 3.2#1: P(a). Conclude by [3.4.1]: P(a). QED.',
  'Theorem (again) 3.5. P(a).',
  'Conclude by @9#2: P(a). QED.'
].join('\n');
const aliases={a:'Base',b:'Later'};
const parts=[{id:'a',title:'Base'},{id:'b',title:'Later'}];
const plan={parts,assignments:{'3.1':'a','3.2':'a','3.3':'b','3.4':'b','3.5':'b'}};

test('nested results own their proofs and prerequisites point towards users exactly once',()=>{
  const {nodes,edges}=splitGraph({body:source});
  const section=nodes.find(n=>n.kind==='section'),subsection=nodes.find(n=>n.kind==='subsection');
  assert.equal(section.label,'Foundations');
  assert.equal(section.parent,null);
  assert.equal(subsection.parent,section.id);
  assert.equal(nodes.find(n=>n.id==='3.1').parent,subsection.id);
  assert.deepEqual(nodes.filter(n=>n.kind==='result').map(n=>n.id),Object.keys(plan.assignments));
  assert.deepEqual(edges.map(e=>e.from+'>'+e.to).sort(),
    ['3.1>3.2','3.1>3.3','3.1>3.4','3.1>3.5','3.2>3.4','3.4>3.5']);
});

test('new bodies retain balanced sections, both heading styles, selected components and private step numbers',()=>{
  const replay=[['restate','[P[a]]']];
  const book={body:source,proofs:{verified:true,replayLines:{'10.3':replay,'12.1.0':replay}},
    displays:{enabled:true,dependence:{obsolete:true},implicitPremises:[{theory:'3',enabled:true}]}};
  const result=splitBodies(book,plan,aliases);
  const {a,b}=result.parts;
  assert.equal(a.body,source.split('\n').slice(0,6).join('\n').replace('Original','Base'));
  assert.equal(b.body,[
    'Theory 3 (Later).',
    '# Section (Consequences):',
    'Axiom (side) 3.1. P(a).',
    'Theorem 3.2 (repeat). P(a).',
    '[3.2.1] Conclude by Base.first#1: P(a). Conclude by Base.Axiom 3.2#1: P(a). Conclude by [3.2.1]: P(a). QED.',
    'Theorem (again) 3.3. P(a).',
    'Conclude by @4#2: P(a). QED.'
  ].join('\n'));
  assert.deepEqual(result.references[9],{partId:'b',number:'4',stamp:'3.2',oldStamp:'3.4'});
  assert.equal(a.proofs,undefined);
  assert.deepEqual(b.proofs,{replayLines:{'5.3':replay,'7.1.0':replay}});
  assert.deepEqual(b.displays,{enabled:true,implicitPremises:book.displays.implicitPremises});
  assert.equal(book.body,source);
});

test('citations to the old snapshot use stamps even if another result now occupies the old address',()=>{
  const changed=source.replace('Axiom (side)', '# Added after the dependent was published.\nAxiom (side)');
  const {references}=splitBodies({body:changed},plan,aliases);
  assert.equal(references[9].oldStamp,'3.3');
  const saved=['Theory 4 (A child).','# Original.Axiom 3.2 and @Original.9 stay in prose.',
    'Theorem 4.1. P(a).',
    'Conclude by Original.Axiom 3.2#1: P(a). Conclude by Original.repeat: P(a). Conclude by @Original.9: P(a). QED.'
  ].join('\n');
  const child={body:saved,imports:[{alias:'Original',source}],displays:{implicitPremises:[{theory:'Original.3',enabled:true}]}};
  const revised=rewriteDependent(child,'Original',references,aliases);
  assert.equal(revised.body,saved.replace('by Original.Axiom','by Base.Axiom').replace('by Original.repeat','by Later.repeat')
    .replace('by @Original.9','by @Later.5'));
  assert.deepEqual(revised.displays.implicitPremises,[{theory:'Base.3',enabled:true},{theory:'Later.3',enabled:true}]);
  assert.equal(child.body,saved);
});

test('a grandchild can cite a split theory and a renumbered intermediary in the same original scope',()=>{
  const mid={alias:'Child',source:'Theory 4.\nAxiom 4.1 (extra). P(a).'};
  const updated={source:mid.source.replace('Axiom','# Newly added prose.\nAxiom')};
  const body='Theory 5.\nTheorem 5.1. P(a).\nConclude by @Child.2: P(a). Conclude by repeat: P(a). QED.';
  const {references}=splitBodies({body:source},plan,aliases);
  const next=rewriteDependents({body,imports:[{alias:'Original',source},mid]},[
    {alias:'Original',references,aliases},
    {alias:'Child',references:identityReferences(updated),aliases:{mid:'Child'}}
  ]);
  assert.equal(next.body,body.replace('@Child.2','@Child.3').replace('by repeat','by Later.repeat'));
});

test('explicit Proof blocks, completed arguments and detached links travel with their respective claims',()=>{
  const body=['Theory 1.','Axiom 1.1. P.','Theorem 1.2. P.','Proof.','Conclude by Axiom 1.1: P.','QED.',
    'Theorem 1.4. P.','Proof of Theorem 1.4 by Argument 1.3.'].join('\n');
  const assignments={'1.1':'a','1.2':'b','1.4':'b'};
  const {nodes,edges}=splitGraph({body});
  assert.deepEqual(nodes.map(n=>n.id),Object.keys(assignments));
  assert.ok(edges.some(e=>e.from==='1.2'&&e.to==='1.4'));
  const result=splitBodies({body},{parts,assignments},aliases);
  assert.match(result.parts.b.body,/Proof\.\nConclude by Base.Axiom 1.1: P\.\nQED\./);
  assert.match(result.parts.b.body,/Proof of Theorem 1.3 by Argument 1.2\./);
});

test('multiline paragraphs retain local marks, rule names, raw selectors and prose without synthetic self-citations',()=>{
  const body=['Theory 1.','# @rule repeat','Axiom 1.1. P.','Theorem 1.2. P.',
    '[1.2.1] Let x be arbitrary.','# Explanation of Axiom 1.1 and @3.',
    'Conclude by $repeat#1: P. QED.','Theorem 1.3. P.','The proof is easy. QED.'].join('\n');
  const assignments={'1.1':'a','1.2':'b','1.3':'b'};
  const result=splitBodies({body},{parts,assignments},aliases);
  assert.match(result.parts.a.body,/# @rule repeat\nAxiom/);
  assert.match(result.parts.b.body,/\[1\.1\.1\] Let x be arbitrary\.\n# Explanation of Axiom 1\.1 and @3\./);
  assert.match(result.parts.b.body,/by @Base\.3#1: P/);
  assert.match(result.parts.b.body,/The proof is easy\. QED\./);
});

test('an imported formulator never becomes a local prerequisite merely through repeated use',()=>{
  const book={body:'Theory 3.\nAxiom 3.1. P(a).\nAxiom 3.2. P(a).',
    imports:[{alias:'Base',source:'Theory 2.\nFormulators 2.1. P(), a.'}]};
  assert.deepEqual(splitGraph(book).edges,[]);
});

test('part metadata cannot insert commands into a declaration and unresolved citations stop the split',()=>{
  const unsafe=[{id:'a',title:'Base).\nAxiom 3.5. Bad.\n# [spam] ('},parts[1]];
  const {parts:result}=splitBodies({body:source},{...plan,parts:unsafe},aliases);
  const rows=globalThis.ADAArgumentParser(result.a.body,[],{}).rows;
  assert.deepEqual(rows.map(r=>r.cmd).filter(Boolean),['theory','notation','axiom']);
  assert.throws(()=>splitGraph({body:source.replace('by Axiom 3.2#1','by Axiom 3.8#1')}),/Line 10/);
  assert.throws(()=>splitBodies({body:source},{parts,assignments:{}},aliases),/Unassigned/);
  assert.throws(()=>splitGraph({body:'Theory 1.\nTheory 2.'}),/one complete theory/);
});

test('a newly local number cannot silently shadow a previously unqualified imported citation',()=>{
  const book={imports:[{alias:'Prior',source:'Theory 1.\nAxiom 1.1. Q.'}],
    body:'Theory 1.\nFormulators 1.1. P.\nAxiom 1.2. P.\nTheorem 1.3. Q.\nConclude by Axiom 1.1: Q. QED.'};
  const assignments={'1.1':'a','1.2':'b','1.3':'b'};
  const {b}=splitBodies(book,{parts,assignments},aliases).parts;
  assert.match(b.body,/Conclude by Prior\.Axiom 1\.1/);
  assert.deepEqual(b.lineMap,[0,2,3,4]);
});
