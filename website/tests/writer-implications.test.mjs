import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=['writer_profiles','writer_implications','writer_sentences'].map(name=>
  readFileSync(new URL('../tools/'+name+'.js',import.meta.url),'utf8')).join('\n');
const apply=runInNewContext(code+'\nwriterImplications',{
  active:{displays:{showSpecialisations:false,showPartNumbers:false}},
  displayName:x=>x,readerTex:x=>x,chosenSpans:()=>[]
});
const env={writer:'leo',firstOrder:['⇔','⇒','∧']};
const assume=raw=>({cmd:'assume',raw});
const conclude=raw=>({cmd:'conclude',raw});
function write({claim,steps},index,confirmed=true,edits=[]){
  const step=steps[index],raw=step.raw,from=raw.match(/^(?:\[[\d.]+\] )?/)[0].length;
  apply({claim:{clean:claim},steps,step,prev:steps[index-1],raw,from,body:raw.slice(from),confirmed},env,edits);
  return edits
}
function independent(){
  const decl='p, q, r, s, P(), Q(), R(), S()';
  return {
    claim:'Theorem For any '+decl+', we have ((P(p) ⇔ Q(q)) ∧ (R(r) ⇔ S(s))) ⇒ ((P(p) ∧ R(r)) ⇔ (Q(q) ∧ S(s)))',
    steps:[
      {...assume('Let '+decl+' be arbitrary.'),arbitrary:true},
      {...assume('[1.2] Assume (P(p) implies Q(q)) and (Q(q) implies P(p)) and (R(r) implies S(s)) and (S(s) implies R(r)).'),mark:{num:'1.2'}},
      assume('Assume P(p) and R(r).'),
      conclude('Conclude by [1.2]#1 and by [1.2]#3: Q(q) ∧ S(s).')
    ]
  }
}
test('the opening equivalences must agree with the whole antecedent',()=>{
  const proof=independent();
  const formulas=()=>Array.from(proof.steps[1].raw.matchAll(/\((\w\(\w\)) implies (\w\(\w\))\)/g),
    m=>({from:m.index,to:m.index+m[0].length,tex:m[1]+'\\Rightarrow '+m[2]}));
  const joined=write(proof,1,true,formulas()).filter(e=>e.tex);
  assert.deepEqual(joined.map(e=>e.tex),['P(p)\\Leftrightarrow Q(q)','R(r)\\Leftrightarrow S(s)']);
  proof.claim=proof.claim.replace('P(p) ⇔','P(p) ⇒');
  assert.deepEqual(write(proof,1,true,formulas()),formulas())
});
test('applying two equivalences requires the inputs, directions, confirmation and outputs to agree',()=>{
  const proof=independent(),changes=write(proof,3);
  assert.equal(changes[0].words,'Applying the two equivalences in ');
  assert.equal(changes.find(e=>e.tex).tex,'P(p)\\textrm{ and }R(r)');
  const start=proof.steps[3].raw.indexOf('[1.2]');
  assert.ok(changes.every(e=>e.to<=start||e.from>=start+'[1.2]#1'.length));
  assert.deepEqual(write(proof,3,false),[]);
  for(const [index,word,replacement] of [[2,'R(r)','S(s)'],[3,'#3','#4'],[3,'Q(q)','P(p)']]){
    const edit=independent();
    edit.steps[index].raw=edit.steps[index].raw.replace(word,replacement);
    assert.deepEqual(write(edit,3),[])
  }
});
test('only a confirmed unmarked direct chain may join two consecutive proof lines',()=>{
  const proof={
    claim:'Theorem For any X(), Y(), Z(), if (for any t, X(t) implies Y(t)), (for any t, Y(t) implies Z(t)) then (for any t, X(t) implies Z(t))',
    steps:[
      {...assume('[1.1] Let X(), Y(), Z() be such that (for any t, X(t) implies Y(t)), (for any t, Y(t) implies Z(t)).'),mark:{num:'1.1'}},
      assume('Let t be such that X(t).'),
      {...conclude('Conclude by [1.1]#4 with t: Y(t).'),tags:[{num:'1.1'}]},
      {...conclude('Conclude by [1.1]#5 with t: Z(t).'),tags:[{num:'1.1'}]}
    ]
  };
  assert.equal(write(proof,2).at(-1).words,',');
  assert.equal(write(proof,3)[0].words,'and hence by the second implication in ');
  assert.deepEqual(write(proof,2,false),[]);
  for(const detail of [{mark:{num:'1.4'}},{physical:2},{hidden:true},{raw:'Conclude by [1.1]#5 with u: Z(u).'}]){
    const changed=structuredClone(proof);
    Object.assign(changed.steps[3],detail);
    assert.deepEqual(write(changed,2),[]);
    assert.deepEqual(write(changed,3),[])
  }
});
