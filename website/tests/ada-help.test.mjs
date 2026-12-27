import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as pause} from 'node:timers/promises';
import '../public/assets/ada-help/search.js';
import '../public/assets/ada-help/casual.js';
import '../public/assets/ada-help/platform.js';
import '../public/assets/ada-help/technical.js';
import '../public/assets/ada-help/explain.js';
import '../public/assets/ada-help/voice.js';

const {AdaHelpSearch:search,AdaSources:sources,AdaVoice:voice}=globalThis;
const clean=s=>s.trim().toLowerCase().normalize('NFKC').replace(/[’‘]/g,"'").replace(/[.!?]+$/,'');
function validateOptions(branches){
  let depth=0;
  for(const [label,response,more] of branches){
    assert.ok(label?.trim()&&response?.trim());
    depth=Math.max(depth,1+(more ? validateOptions(more) : 0));
  }
  return depth;
}

test('ten levels each rotate through ten phrasings',()=>{
  const phrases=new Set();
  for(let i=0;i<10;i++){
    const level=Array.from({length:10},()=>voice.say((i+.5)/10));
    assert.equal(new Set(level).size,10);
    assert.ok(level.every(line=>line.endsWith(':')));
    level.forEach(line=>phrases.add(line));
  }
  assert.equal(phrases.size,100);
  assert.equal(voice.say(1),'Okay so you want to know:');
  assert.equal(voice.say(.5),'I think you want to know:');
});

test('each of 40,000 entries supplies 100 distinct sentence keys and a complete answer',async t=>{
  const roots=new Set();
  let total=0;
  for(const kind of search.topics){
    const answers=new Set();
    let count=0;
    for(const item of sources[kind]()){
      assert.ok(item.q.trim() && item.a.trim());
      assert.ok(!roots.has(clean(item.q)),'Repeated question '+item.q);
      roots.add(clean(item.q));
      answers.add(item.a);
      if(kind==='explain')assert.ok(!item.replies?.length);
      else{
        assert.ok(item.replies?.length>=2,item.q);
        assert.ok(validateOptions(item.replies)>=2,item.q);
      }
      const keys=search.keys(item);
      assert.equal(keys[0],item.q);
      assert.equal(keys.length,100,item.q);
      assert.equal(new Set(keys.map(clean)).size,100,item.q);
      total+=keys.length;
      if(++count%100===0)await pause(10);
    }
    assert.equal(count,10000);
    assert.equal(answers.size,count,kind+' introductory answers');
    t.diagnostic(kind+' — '+count+' questions and '+answers.size+' answers');
  }
  assert.equal(total,4000000);
});

test('the same engine handles free text, spelling errors, multiword keys and help requests',async()=>{
  const engine=await search.build(sources,()=>pause(8));
  assert.equal(engine.count,40000);
  for(const [text,kind,answer] of [
    ['How are you?', 'casual', /chat/i],
    ['How do you feel today?', 'casual', /mood/i],
    ['Hello!', 'casual', /hello/i],
    ['How do I publish a theory?', 'platform', /publish/i],
    ['How do I run proof search?', 'platform', /proof search time/i],
    ['How do I set the proof search time?', 'platform', /Proof search time slider/],
    ['Does each theorem get its own time limit?', 'platform', /one time limit for the whole batch/i],
    ['What does Find proof do?', 'platform', /Find proof/],
    ['How does Jake work?', 'platform', /saturated proofs/i],
    ['How does Iris work?', 'platform', /equality and disjunction/i],
    ['How does Tess work?', 'platform', /simultaneous rewriting/i],
    ['Which engine uses simultaneous rewriting?', 'platform', /Tess requires kernel v60/i],
    ['How do I train Milo?', 'platform', /separate training page/],
    ['How do I confirm a single proof?', 'platform', /Confirm/],
    ['How do I prove the next line?', 'platform', /Then/],
    ['How do I jump to the next unproved result?', 'platform', /arrows beside Proof output/i],
    ['How do I find the next non-ADA generated proof?', 'platform', /No A beside Proof output/i],
    ['How do I find the next unbadged proof?', 'platform', /Next proof without \[ADA\] credit in the reader/i],
    ['Where do I see your reply?', 'platform', /Messages/],
    ['How do I write a proof?', 'technical', /Conclude by/],
    ['What is a formulator?', 'technical', /pattern/],
    ['How do I start a theory?', 'technical', /Theory 1/],
    ['What does S2I1A mean?', 'explain', /I1 means arguments stay in order/i],
    ['What is ADA?', 'explain', /Assembler of Deductive Arguments/],
    ['What is a theory?', 'explain', /vocabulary/]
  ]){
    const result=engine.nearest(text);
    assert.equal(result.kind,kind,text);
    assert.equal(result.score,1,text);
    assert.equal(clean(result.key),clean(text));
    assert.match(result.a,answer);
  }
  for(const kind of search.topics){
    const card=sources[kind]().next().value;
    const query=search.keys(card).at(-1);
    const result=engine.nearest(query);
    assert.equal(result.a,card.a,query);
    assert.equal(result.key,query);
  }
  const typo=engine.nearest('How do I pulbish a theory?');
  assert.equal(typo.kind,'platform');
  assert.ok(typo.score>.6 && typo.score<1);
  assert.match(typo.a,/publish/i);
  for(const text of ['Can I talk to a person?', 'Could I contact Prof. Janelidze?',
    'I want to report a bug.', 'Please get back to me', 'qsxwrrg zxcvbn']){
    const result=engine.nearest(text);
    assert.ok(result.handoff,text);
    assert.doesNotMatch(result.key+" "+result.a,/@sun|mailto:|janelidze|privately/i);
    assert.match(result.a,/get back to you/i);
  }
  assert.ok(engine.nearest('qsxwrrg zxcvbn').score<.2);
});

// The hosted site loads the same five files in a classic web worker.
// Run its entry point with the browser messaging primitives in a clean realm.
test('the browser worker loads all four banks and sends a cloneable tree',async()=>{
  const {readFileSync}=await import('node:fs');
  const {createContext,runInContext}=await import('node:vm');
  const context=createContext({performance});
  const load=name=>runInContext(readFileSync(new URL('../public/assets/ada-help/'+name,import.meta.url),'utf8'),context,{filename:name});
  context.importScripts=(...files)=>files.forEach(load);
  context.self=context;
  let message;
  context.postMessage=value=>{message=structuredClone(value)};
  load('worker.js');
  await context.onmessage({data:{id:21,text:'How do I write a proof?'}});
  assert.equal(message.id,21);
  assert.equal(message.result.kind,'technical');
  assert.ok(message.result.replies[0][2].length);
});
