import test from 'node:test';
import assert from 'node:assert/strict';
import { manuscriptDeclarations, publicationProofKeys, proofFingerprint } from '../worker/declarations.mjs';

// The beginning of the Basic Logic search manuscript. Its saved
// v14 header gives independent expected keys for the root and first proof.
const source = [
  'Theory 1 (Basic Logic).',
  '# Section (Fundamental laws):',
  '## Subsection (Equality):',
  'Theorem (reflexivity of equality) 1.1. For any x we have x = x.',
  'Let u be arbitrary. Let v() be such that v(u). Conclude v(u). We have shown u = u. ' +
    'We have shown that for any u, we have u = u. Conclude for any x, we have x = x. QED.'
].join('\n');
const parent = {
  title:'Basic Logic', source, filename:'Parent.ada', publicationId:'parent',
  inherited:true, parents:[], alias:'Base'
};
const child = [
  'Theory 2 (Child).',
  'Theorem-Definition 2.1 (self equality). Same(x) = (x = x).',
  'Introduce Same(x) = (x = x). QED.',
  'Theorem (copied) 2.2. For any x we have x = x.',
  'Conclude as in Base.Theorem 1.1. QED.'
].join('\n');

test('the proof plan agrees with the saved v14 record and detects a changed proof', () => {
  const plan = publicationProofKeys(source);
  assert.deepEqual(plan, {
    context:'m4xsyx.4ekh4f',
    keys:['mt6jlx.1g9pwix','100f8sa.1eaef1u'],
    claims:[{unit:1, stamp:'1.1', naming:false}]
  });
  assert.deepEqual(publicationProofKeys(source.replace('Basic Logic','Renamed')), plan);
  const changed = publicationProofKeys(source.replace('Conclude v(u).','Conclude v(x).'));
  assert.notEqual(changed.keys[1], plan.keys[1]);
});

test('the v16 editor and worker agree on a child edition with a naming proof and an inherited citation', () => {
  // Recorded by running the standalone editor on this parent and child.
  const plan = publicationProofKeys(child, [parent], {definitionParagraphs:true});
  assert.deepEqual(plan, {
    context:'3jsovf.9xwt7x',
    keys:['19s2k7k.1ec5ip6','1dvdngg.qiz7eq','oyx6uu.14f21sg'],
    claims:[{unit:1, stamp:'2.1', naming:true}, {unit:2, stamp:'2.2', naming:false}]
  });
  assert.equal(proofFingerprint([plan.context,plan.keys,'-cc',[]]), '1v3lztz.1nygdf1');
  const newer = publicationProofKeys(child, [{...parent, publicationId:'newer'}]);
  assert.notEqual(newer.context, plan.context);
  const edited = publicationProofKeys(child, [{...parent, source:source.replace('v(u).','v(x).')}]);
  assert.notEqual(edited.context, plan.context);
});

test('the lightweight declaration inventory skips imported manuscripts and retains local numbering', () => {
  const imports = [{alias:'Base', get source() { assert.fail('unexpected import read'); }}];
  assert.deepEqual(manuscriptDeclarations(child, imports), {
    counts:{axioms:0, theorems:2}, stamps:['2.1','2.2'], unfinished:false
  });
});

test('all four result headings retain their proof obligations before and after proof generation', () => {
  const headings = [
    'Lemma (identity) 1.1. For any x we have x = x.',
    'Proposition 1.2 (first copy). For any x we have x = x.',
    'Theorem 1.3. For any x we have x = x.',
    'Corollary 1.4. For any x we have x = x.'
  ];
  const proofs = [
    source.split('\n').at(-1),
    'Conclude as in Lemma 1.1. QED.',
    'Conclude as in Proposition 1.2. QED.',
    'Conclude as in Theorem 1.3. QED.'
  ];
  const raw = lines => ['Theory 1 (Four results).', ...lines].join('\n');
  const bare = raw(headings);
  const written = raw(headings.flatMap((heading,i) => [heading, proofs[i]]));
  const stamps = ['1.1','1.2','1.3','1.4'];
  const claims = stamps.map((stamp,i) => ({unit:i+1, stamp, naming:false}));
  const before = publicationProofKeys(bare), after = publicationProofKeys(written);
  for (const text of [bare, written]) {
    assert.deepEqual(manuscriptDeclarations(text, []), {
      counts:{axioms:0, theorems:4}, stamps, unfinished:false
    });
  }
  assert.deepEqual(before.claims, claims);
  assert.deepEqual(after.claims, claims);
  for (const {unit} of claims) assert.notEqual(before.keys[unit], after.keys[unit]);
});

test('an implicit legacy naming proof cannot be attributed to a saved search', () => {
  const compact = child.split('\n').slice(0,2).join('\n');
  assert.throws(() => publicationProofKeys(compact), /expanded theorem-definitions/);
  assert.deepEqual(manuscriptDeclarations(compact).stamps, ['2.1']);
});

test('comment text cannot start a separate proof or detach the final QED', () => {
  const keys = body => publicationProofKeys([
    'Theory 1.', 'Formulators 1.1. P.', 'Axiom 1.2. P.', 'Theorem 1.3. P.',
    body, 'Theorem 1.4. P.', 'Conclude P. QED.'
  ].join('\n')).keys;
  const ordinary = keys('\tA remark.\nConclude P. QED.');
  for (const word of ['Proof', 'Argument', 'Prove', 'Compute']) {
    assert.deepEqual(keys('\t'+word+' plan.\nConclude P. QED.'), ordinary);
  }
  for (const finish of ['The proof is easy.', 'The rest is easy.']) {
    // Blank and comment rows can assign different physical step addresses.
    // Neither may create a sixth unit or affect the following theorem.
    const blank = keys(finish+'\n\nQED.');
    const commented = keys(finish+'\n# Original.\nQED.');
    assert.equal(commented.length, 5);
    assert.equal(commented[4], blank[4]);
    for (const remark of ['# End note.', '// Another note.', '\tQED.']) {
      assert.deepEqual(keys(finish+'\n'+remark+'\nQED.'), commented);
    }
  }
});

test('an implicit premise recovers exactly the declared input order used in a proof header', () => {
  const key = premise => publicationProofKeys([
    'Theory 1 (Inputs).',
    'Theorem 1.1. For any x, F() if F(x) then F(x).',
    'Assume '+premise+'. Conclude F(x). QED.'
  ].join('\n')).keys[1];
  assert.equal(key('we are given F(x)'), key('x, F(), we are given F(x)'));
  assert.notEqual(key('we are given x=y'), key('x, F(), we are given x=y'));
});
