import test from 'node:test';
import assert from 'node:assert/strict';
import {manuscriptDeclarations, publicationStatements, publicationProofKeys,
        structureShape} from '../worker/declarations.mjs';
import {editionChanges} from '../worker/edition-changes.mjs';

const base = [
  'Theory 1 (Reservations).',
  'Formulators 1.1. P(), R(,).',
  '# Reserve: () is a group, () acts on ().',
  'Theorem-Definition 1.2 (group). G is a group = P(G).',
  'Introduce G is a group = P(G). QED.',
  'Theorem-Definition 1.3. x acts on y = R(x,y).',
  'Introduce (x) acts on (y) = R(x,y). QED.'
].join('\n');
const explicit = base.replaceAll('G is a group','(G) is a group')
                     .replace('x acts on y','(x) acts on (y)');

test('reserve carries no axiom, proof, structure value or statement number',()=>{
  assert.deepEqual(manuscriptDeclarations(base),{
    counts:{axioms:0,theorems:2}, stamps:['1.2','1.3'], unfinished:false
  });
  assert.equal(structureShape(base).lines[2],null);
  assert.deepEqual(publicationStatements(base).slice(-2).map(r=>r.text),
    ['(G) is a group = P(G)','(x) acts on (y) = R(x,y)']);
  assert.deepEqual(publicationProofKeys(base),publicationProofKeys(explicit));
});

test('Reserve works with each comment marker, an optional full stop and the original shorthand',()=>{
  const expected=publicationStatements(explicit);
  for(const marker of ['# ','// ','\t','']){
    const source=base.replace('# Reserve:',marker+'Reserve:').replace('acts on ().','acts on ()');
    assert.deepEqual(publicationStatements(source),expected);
    assert.equal(structureShape(source).lines[2],null);
  }
});

test('an ordinary comment mentioning Reserve does not supply inputs',()=>{
  const prose=base.replace('# Reserve:', '# Example of Reserve:');
  assert.deepEqual(publicationStatements(prose).slice(-2).map(r=>r.text),
    ['G is a group = P(G)','x acts on y = R(x,y)']);
});

test('updates compare slot positions, including a change to only the reservation',()=>{
  const old={body:explicit.replace(/^# Reserve:.*\n/m,'')};
  assert.equal(editionChanges(old,{body:base}).compatible,true);
  const changed=base.replace('() is a group','G is a ()');
  assert.equal(editionChanges({body:base},{body:changed}).compatible,false);
  assert.notDeepEqual(publicationProofKeys(base),publicationProofKeys(changed));
});

test('reservations apply only forwards, within a root, with explicit inputs taking priority',()=>{
  const lines=base.split('\n');
  const reserve=lines.splice(2,1)[0];
  const before=publicationStatements([...lines,reserve].join('\n'));
  assert.equal(before.at(-2).text,'G is a group = P(G)');
  const separate=publicationStatements(base+'\nTheory 2 (Other).\nTheorem-Definition 2.1. H is a group = P(H).');
  assert.equal(separate.at(-1).text,'H is a group = P(H)');
  const overlap=explicit.replace('() is a group,','() is a group, G is a (),');
  assert.deepEqual(publicationStatements(overlap),publicationStatements(explicit));
});
