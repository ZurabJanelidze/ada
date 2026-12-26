// The publication worker independently parses saved manuscripts, including
// plain text imports with the displayed Step labels rather than stored ids.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicationProofKeys} from '../worker/declarations.mjs';

const claim='Theory 1 (Nested).\nFormulators 1.1. a, P().\nTheorem 1.2. If P(a) then P(a).\n';
const key=proof=>publicationProofKeys(claim+proof).keys.at(-1);
const complete=ref=>key('[1.2.1] We prove Outer. [1.2.2] Assume P(a).\n'+
  '# Part: Repetition\nWe prove Inner. Conclude P(a).\n'+
  'This completes the proof of '+ref+'. Conclude as in Outer. QED.');

test('named exits and the corresponding ancestor steps have the same checked commands',()=>{
  for(const ref of ['Outer','Step 1','Step 1.1','[1.2.1]','[1.2.2]','Argument 1.2.1','Assumption 1.2.2'])
    assert.equal(complete(ref),complete('Outer'),ref);
  assert.equal(complete('Inner'),complete('Step 1.2'));
  assert.notEqual(complete('Outer'),complete('Inner'));
  assert.notEqual(complete('Outer'),complete('Step 5'));
});

test('proof-local comments and paragraph breaks leave a named proof unchanged',()=>{
  const lines=['We prove Identity.','Assume P(a).','Conclude P(a).','Next, Conclude as in Identity. QED.'];
  const body=lines.join(' ');
  assert.equal(key(body),key(lines.join('\n\n')));
  assert.equal(key(body),key(['# Part: Identity',...lines.slice(0,2),'# Subpart: Conclusion',...lines.slice(2)].join('\n')));
  assert.equal(key(body),key(body.replaceAll('Identity','Any other name')));
});
