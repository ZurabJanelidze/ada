import test from 'node:test';
import assert from 'node:assert/strict';
import { editionChanges } from '../worker/edition-changes.mjs';
import { manuscriptDeclarations, publicationStatements } from '../worker/declarations.mjs';

const source = [
  'Theory 1 (Test).',
  '# Section (First):',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2 (input). P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4 (output). Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem-Definition 1.5. R(x) = Q(x).',
  'Introduce R(x) = Q(x). QED.'
].join('\n');
const original = {body:source};
const accepted = (after,before=original) =>
  assert.deepEqual(editionChanges(before,after), {compatible:true,reason:''});
function denied(after, expected, before=original) {
  const {compatible,reason} = editionChanges(before,after);
  assert.equal(compatible,false);
  assert.match(reason, /Publish a new edition/);
  assert.match(reason, expected);
}

test('updates follow declarations across comments, proof edits and presentation changes', () => {
  accepted({body:source.replace('(Test)','(New title)').replace('(First)','(Revised)')
    .replace('Axiom 1.2','\tNote\n# Annotations\n// Axiom comment\nAxiom 1.2')
    .replace('Conclude by Axiom 1.3 with a: Q(a). QED.', 'Assume P(a).\nConclude Q(a).\nQED.'),
    cover:{title:'New cover'}, displays:{enabled:true, numberSections:true, entries:[]}, proofs:{}});
  accepted({body:source.replace('Theorem 1.4 (output).','Theorem (output) 1.4.')});
  accepted({body:source.replace('P(a).\nAxiom', 'P(a).\nThis means that the input holds.\nAxiom')});
});

test('updating the same edition cannot reinterpret an existing conjunction',()=>{
  const legacy={body:source.replace('P(a).','P(a) ∧ Q(a).')};
  const grouped={...legacy,displays:{groupedConjunction:true}};
  denied(grouped,/∧/,legacy);
  denied(legacy,/∧/,grouped);
  accepted({...grouped,displays:{...grouped.displays,writer:'anna'}},grouped);
  accepted({...legacy,displays:{groupedConjunction:false}},legacy)
});

test('all declaration kinds can be added without changing prior numbers', () => {
  for (const name of ['Theorem','Lemma','Proposition','Corollary']) {
    accepted({body:source+'\n'+name+' 1.6. Q(a).\nConclude by Theorem 1.4. QED.'});
  }
  for (const item of ['Axiom 1.6. Q(a).','Formulators 1.6. S().','Axiom-Definition 1.6. S(x) = P(x).',
    'Conjecture 1.6. P(a).','Notation 1.6. S().']) {
    accepted({body:source+'\n'+item});
  }
  accepted({body:source+'\nTheorem-Definition 1.6. S(x) = R(x).\nIntroduce S(x) = R(x). QED.'});
  const tail = '\nTheory 2 (Next).\nInherit Theory 1.\nLemma 2.1. R(a).';
  accepted({body:source+tail});
  accepted({body:source+'\nLemma 1.6. Q(a).'+tail}, {body:source+tail});
  accepted({body:source+'\nFormulators 1.6. New().\nAxiom 1.7. New(a).'+tail}, {body:source+tail});
  denied({body:source+tail.replace('Inherit Theory 1.\n','')},/Inheritance/,{body:source+tail});
});

test('statements and citation targets are protected, including the oldest declaration spellings', () => {
  for (const [a,b,expected] of [
    ['P(), Q(), a.', 'P(), Q(), b.', /Formulators 1.1/],
    ['(input). P(a).', '(input). Q(a).', /Axiom 1.2/],
    ['(output). Q(a).', '(output). P(a).', /Theorem 1.4/],
    ['(output)', '(other)', /Theorem 1.4/],
    ['Theorem 1.4','Lemma 1.4',/Theorem 1.4/],
    ['R(x) = Q(x)', 'R(x) = P(x)', /Theorem-Definition 1.5/],
    ['Axiom 1.2 (input). P(a).\n','', /1.2/]
  ]) denied({body:source.replace(a,b)},expected);
  denied({body:source.split('\n').slice(0,-2).join('\n')}, /1.5/);
  for (const command of ['Assume','Definition','Axiom-Definition','Notation','Conjecture']) {
    const body='Theory 1 (T).\n'+command+' 1.1. X.';
    denied({body:body.replace('X.','Y.')}, /1.1/, {body});
  }
});

test('duplicates cannot hide a moved, renumbered or replaced declaration', () => {
  denied({body:source+'\nTheorem 1.4 (output). Q(a).'}, /duplicate/);
  denied({body:source+'\nAxiom 1.2. Q(a).'}, /duplicate/);
  denied({body:source+'\nFormulators 1.6. B().\nAxiom 1.6. B(a).'}, /duplicate/);
  denied({body:source.replace('(input). P(a).','(input). Q(a).')+'\nAxiom 1.6 (input). P(a).'}, /Axiom 1.2/);
  denied({body:source.replace('Axiom 1.2 (input). P(a).\n','')+'\nAxiom 1.6 (input). P(a).'}, /1.2/);
  denied({body:source.replace('Theorem 1.4 (output).','Axiom 1.4. P(a).\nTheorem 1.5 (output).')},/1.4/);
});

test('canonical, typed and displayed numbering remain stable', () => {
  denied({body:source.replace('Theory 1','Theory 2')}, /renumbered/);
  denied({body:source.replace('Axiom 1.2','Axiom 1.9')}, /renumbered/);
  denied({body:source.replace('Theorem 1.4','Lemma 1.4. P(a).\nTheorem 1.5')}, /1.4/);
  denied({body:source, displays:{showTheoryNumbers:false}}, /renumbered/);
  const displays={numberSections:true,nestItemNumbers:true};
  denied({body:source,displays}, /renumbered/);
  accepted({body:source.replace('(First)', '(Notes)'),displays}, {body:source,displays});
  denied({body:source.replace('Theorem 1.4', '# Section (Next):\nTheorem 1.4'),displays},
    /renumbered/, {body:source,displays});
});

test('changing the theory prefix explains renumbering without alleging a deletion', () => {
  const hidden = {body:source, displays:{showTheoryNumbers:false,numberSections:true,nestItemNumbers:true}};
  denied(original, /shows the theory number.*renumbered/, hidden);
  denied(hidden, /hides the theory number.*renumbered/);
  accepted({...original,displays:{showTheoryNumbers:true}});
  accepted({...hidden,body:source+'\nAxiom 1.6. Q(a).'},hidden);
});

test('proofs written inline can move to a paragraph only if the result stays identical', () => {
  const prefix='Theory 1 (T).\nAxiom 1.1. P(a).\nTheorem 1.2. ';
  const before={body:prefix+'P(a).\nConclude by Axiom 1.1. QED.'};
  for (const inline of ['P(a) by Axiom 1.1.', 'By Axiom 1.1: P(a).', 'P(a). The proof is easy.']) {
    accepted({body:prefix+inline},before);
    denied({body:prefix+inline.replace('P(a)','P(b)')},/1.2/,before);
  }
  denied({body:prefix+'By Axiom 1.1.'},/1.2/,before);
});

test('margin references follow the same declaration across comment insertions', () => {
  const body='Theory 1 (T).\nAxiom 1.1. P(a).\nAxiom 1.2. P(b).\nLemma 1.3. @3.';
  const shifted=body.replace('Axiom 1.1', '// heading\nAxiom 1.1');
  accepted({body:shifted.replace('@3','@4')}, {body});
  denied({body:shifted}, /1.3/, {body});
});

test('a refreshed parent may shift addresses without changing the cited result', () => {
  const source='Theory 1 (Base).\nAxiom 1.1. P(a).\nAxiom 1.2. Q(a).';
  const updated=source.replace('Axiom 1.1','// Proof note\nAxiom 1.1');
  const item=(source,alias='Base')=>({source,alias,title:'Base',inherited:true,publicationId:'parent'});
  const child='Theory 2 (Child).\nTheorem 2.1. @Base.3.';
  const before={body:child,imports:[item(source)]};
  accepted({body:child.replace('@Base.3','@Base.4'),imports:[item(updated)]},before);
  denied({body:child,imports:[item(updated)]}, /2.1/,before);
  const explicit={body:child.replace('@Base.3','Q(a) by Base.Axiom 1.2'),imports:[item(source)]};
  accepted({body:child.replace('@Base.3.', 'Q(a).\nConclude by Base.Axiom 1.2. QED.'),
    imports:[item(updated)]},explicit);
});

test('an import inserted before an existing parent cannot redirect a citation', () => {
  const source='Theory 1 (Base).\nAxiom 1.1. P(a).';
  const first={source,alias:'Base',title:'Base',publicationId:'old'};
  const extra={source:source.replace('P(a)','Q(a)'),alias:'Extra',title:'Extra',publicationId:'new'};
  const body='Theory 2 (Child).\nLemma 2.1. @Base.2.';
  const before={body,imports:[first]};
  const after={body,imports:[extra,first]};
  accepted(after,before);
  denied({...after,body:body.replace('@Base','@Extra')},/2.1/,before);
  denied({...after,imports:[{...extra,alias:'Base'},{...first,alias:'Extra'}]},/2.1/,before);

  // Legacy files may have no publicationId. Resolve their ID using the
  // validated ordered ancestors, or use the local alias for offline callers.
  const legacy={body,imports:[{...first,publicationId:undefined}]};
  accepted({body,imports:[extra,...legacy.imports]},legacy);
  accepted({...after,ancestors:['new','old']},{...legacy,ancestors:['old']});
  denied({...after,ancestors:['old','new']},/2.1/,{...legacy,ancestors:['old']});
});

test('numbered claims need no inherited rows for citations confined to proof paragraphs', () => {
  const imports=[{alias:'Base',get source(){assert.fail('unnecessary inherited scan');}}];
  const body='Theory 2 (Child).\n# Section (First):\nTheorem (result) 2.1. P(a).\n'+
    'Conclude by Base.Axiom 1.1. QED.';
  const scans=new Map();
  assert.deepEqual(manuscriptDeclarations(body,imports,scans).stamps,['2.1']);
  const displays={numberSections:true,nestItemNumbers:true};
  for(const cache of [undefined,scans]){
    const claim=publicationStatements(body,imports,displays,[],cache).at(-1);
    assert.equal(claim.text,'P(a)');
    assert.equal(claim.visible,'2.1.1');
  }
});

test('a cached inventory cannot conceal inherited notation, named citations or inline proof changes', () => {
  const parent='Theory 1 (Base).\nFormulators 1.1. () likes ().\nAxiom 1.2 (example). (P) likes Q.';
  const imports=[{alias:'Base',source:parent,publicationId:'parent'}];
  const child=line=>'Theory 2 (Child).\nTheorem '+line+'.';
  const scans=new Map();
  for(const [line,expected] of [['(P) likes Q','(P) likes Q'],['(example)','(example)'],
      ['2.1. P(a) from Base.Axiom 1.2','P(a)'],['2.1. @Base.3','@#edition:parent#1.2']]){
    const body=child(line);
    manuscriptDeclarations(body,imports,scans);
    assert.equal(publicationStatements(body,imports,{},[],scans).at(-1).text,expected);
  }
  const before={body:child('2.1. P(a) by Base.Axiom 1.2'),imports};
  const after={body:child('2.1. P(a) from Base.Axiom 1.2'),imports:[{...imports[0]}]};
  assert.equal(editionChanges(before,after,scans).compatible,true);
  denied({...after,body:after.body.replace('P(a)','P(b)')},/2.1/,before);
  const unnumbered={body:child('(P) likes Q'),imports};
  denied({...unnumbered,imports:[{...imports[0],source:parent.replace('likes','knows')}]},/2.1/,unnumbered);
});
