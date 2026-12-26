// Check the commands used to verify publications as well as the editor UI.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicationProofKeys} from '../worker/declarations.mjs';

const theory='Theory 1 (Hints).\nFormulators 1.1. a, P(), Q().\n'+
  'Axiom 1.2 (Forward). If P(a) then Q(a).\nTheorem 1.3. If P(a) then Q(a).\n';
const key=proof=>publicationProofKeys(theory+proof).keys.at(-1);
const plain='Assume P(a). Then Q(a). QED.';
test('announcing a goal leaves proof addresses and dependencies intact',()=>{
  for(const lead of ['We want to show','We want to show that','We will show','We will show that']){
    assert.equal(key(lead+' Q(a).\n'+plain),key(plain));
    assert.equal(key('Assume P(a). '+lead+' Q(a) by Unavailable. Then Q(a). QED.'),key(plain));
  }
});
test('only an unhinted search for the announced goal in the same argument inherits a hint',()=>{
  for(const hint of ['application of inference','application of Forward','citation']){
    const note='We will show Q(a) by '+hint+'.';
    const requested='Assume P(a). Then Q(a) by '+hint+'. QED.';
    assert.notEqual(key(requested),key(plain));
    assert.equal(key('Assume P(a).\n'+note+'\nThen Q(a). QED.'),key(requested));
    assert.equal(key(note+' '+plain),key(plain));
    assert.equal(key('Assume P(a). '+note.replace('Q(a)','P(a)')+' Then Q(a). QED.'),key(plain));
    assert.equal(key(requested.replace('Then','We want to show Q(a) by closure of argument. Then')),key(requested));
  }
});
