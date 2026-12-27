import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const asset=name=>readFileSync(new URL('../public/assets/'+name+'.js',import.meta.url),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));

// Run the exact public reader without a browser. Its iframe normally loads
// KaTeX, the editor modules, then readPublication and its message listener.
async function verification(raw){
  const template=JSON.parse(asset('reader-model').match(/^  const template=(.*);$/m)[1]);
  const ctx={window:{addEventListener(){}},Blob,Response,TextDecoder,TextEncoder,DecompressionStream,atob,btoa,URL};
  for(const [,attrs,body] of template.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))
    if(!attrs.includes('text/plain'))runInNewContext(body,ctx);
  const doc=await ctx.readPublication({raw,ancestors:[]},ctx.ADAEditorModules);
  return plain(doc.verification)
}

function fixture(){
  const store=new Map(),items=new Map(),reads=[];
  const ctx={window:{adaCheckerVersions:{60:'current'},adaReadingModel:async raw=>{
    reads.push(raw);return {verification:raw}
  }},AbortController,setTimeout,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}};
  for(const name of ['milo','milo-theorems','milo-train'])runInNewContext(asset(name),ctx);
  ctx.fetch=async(path,options)=>{
    assert.equal(options.credentials,'omit');
    const id=path.split('/').at(-1);
    return {ok:true,json:async()=>id==='publications'?{publications:[...items.values()]}:{publication:items.get(id)}}
  };
  function edition(id,v){
    const stamps=v.claims.map(c=>c.stamp);
    const proofStats={version:'current',kernel:'60',provenance:'library',complete:true,
      stamps,theorems:stamps.length,confirmed:stamps.length};
    const item={id,title:id,latestId:id,proofStats,raw:structuredClone(v)};
    items.set(id,item);
    return item
  }
  return {m:ctx.adaMilo,t:ctx.adaMiloTrain,edition,store,reads}
}

const parent=['Theory 1 (Parents).','Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4 (initial). P(a).','Conclude by Axiom 1.2: P(a). QED.',
  'Theorem 1.5 (lifting). For any x, if P(x) then Q(x).',
  'Let x be such that P(x). Conclude by Axiom 1.3 with x: Q(x). QED.',
  'Theorem-Definition 1.6 (marker). Mark(x) = P(x).','Introduce Mark(x) = P(x). QED.'].join('\n');
const imports=[{source:parent,title:'Parents',filename:'Parents.ada',alias:'Earlier',inherited:true}];
const child=await verification(['// @imports '+JSON.stringify(imports),
  'Theory 2 (Child).','Theorem 2.1 (starting input). P(a).','Conclude by Earlier.initial: P(a). QED.',
  'Lemma 2.2 (joint). P(a) and Q(a).',
  'Conclude by starting input: P(a). Conclude by Earlier.lifting with a: Q(a).',
  'Conclude by Earlier.lifting with a: Q(a). Conclude P(a) and Q(a). QED.',
  'Corollary 2.3. Q(a).','Conclude by joint#2: Q(a). QED.'].join('\n'));

test('The reader resolves paragraph links, local titles and reordered inherited proof groups',()=>{
  const {t,m}=fixture();
  const input=m.theoremKey('Theorem P(a)'),lift=m.theoremKey('Theorem For any x, if P(x) then Q(x)');
  const both=m.theoremKey('Lemma P(a) and Q(a)');
  const rows=t.dependencies(child);
  assert.deepEqual(plain(rows.map(r=>r.keys)),[[input],[input,lift],[both]]);
  assert.deepEqual(plain(rows.map(r=>r.available)),[[input,lift],[input,lift],[input,lift,both]]);
  for(const [i,c] of child.claims.entries())
    assert.deepEqual(rows[i].features,m.theoremFeatures(child.lines[c.at]));
  // Repeated uses of lifting count once. Citing the conjunction itself
  // does not turn its prerequisites into direct citations.
  assert.equal(rows[2].keys.length,1)
});

test('Only reachable theorem headings count, even for explicit proofs and named import calls',()=>{
  const {m,t}=fixture();
  const v={
    imports:[{alias:'A',numbers:['1','2','3','4.1','5'],names:{apply:'1'},
      lines:['Lemma P(a)','Axiom T','Introduce !claim F(a) = a','Lemma X = Y','Theorem V(a,b)'],
      proofs:[[[0],true],[[2],true],[[3],true],[[4],false]]}],
    lines:['Theory: One','Introduce !claim Z(a) = P(a)','Theorem P(a) and Q(a)','Proof','Conclude by $A.apply: P(a)',
      'QED','Theory: Two','Inherit @1','Proof','Conclude by @3#1','QED','Lemma Q(a)',
      'Proof of @12 by @9','Theory: Separate','Theorem P(a,b,c)','Conclude by $apply: P(a)'],
    numbers:['1','2','3','4','4.1','4.2','7','8','9','9.1','9.2','12','13','14','15','16'],
    claims:[{stamp:'1.1',at:1},{stamp:'1.2',at:2},{stamp:'2.1',at:11},{stamp:'3.1',at:14}],
    units:[{at:[0]},{stamp:'1.1',at:[1]},{stamp:'1.2',at:[2,3,4,5],refs:['2','3','4','4.1','12']},
      {at:[6]},{at:[7],refs:['1']},{stamp:'2.1',at:[11,8,9,10,12],refs:['3','12','9']},
      {at:[13]},{stamp:'3.1',at:[14,15],refs:['3','12']}]
  };
  const input=m.theoremKey('Lemma P(a)'),joint=m.theoremKey(v.lines[2]);
  const rows=t.dependencies(v);
  assert.deepEqual(plain(rows.map(r=>r.keys)),[[input],[joint],[input]]);
  assert.deepEqual(plain(rows.map(r=>r.available)),[[input],[input,joint],[input]]);
  v.lines[4]='Conclude [@A.1] and [[$apply]] and @A.2 and @A.3 and @A.4.1 and @A.5';
  v.claims[2].paragraph={closed:false};
  v.lines[15]='Conclude [@A.1]';
  assert.deepEqual(plain(t.dependencies(v)),[])
});

test('Checked handwritten proofs alone train and validate a model without saving source names',async()=>{
  const {m,t,edition,store,reads}=fixture();
  const one=edition('private-first',child);
  edition('private-second',child).adaProofs=[];
  assert.deepEqual(plain(await t.examples(one,one.id)),[]);
  assert.equal(reads.length,0);
  const progress=[],model=await t.train(p=>progress.push(p));
  assert.equal(reads.length,2);
  assert.equal(model.proofs,0);
  assert.equal(model.editions,2);
  assert.equal(model.validation,null);
  assert.equal(model.theorems.editions,2);
  assert.equal(model.theorems.proofs,6);
  assert.equal(model.theorems.edges,8);
  assert.equal(model.theorems.validation.size,6);
  assert.equal(model.theorems.validation.hits,6);
  assert.equal(progress.at(-1).dependencies,8);
  assert.equal(progress.at(-1).theoremProofs,6);
  assert.deepEqual(m.load(),model);
  assert.doesNotMatch(store.get(m.key),/private-|Earlier|Parents|lifting|@|available|P\(a\)/)
});

test('The strategy and theorem models share the same edition and claim inventory checks',async()=>{
  const {t,edition}=fixture(),add=id=>edition(id,child);
  add('stale').proofStats.version='old';
  add('older').latestId='newer';
  add('unchecked').proofStats.confirmed--;
  add('incomplete').proofStats.complete=false;
  add('wrong').raw.claims[0].stamp='different';
  add('duplicate').proofStats.stamps[1]='2.1';
  add('unfinished').raw.unfinished=true;
  add('boolean').raw.boolean=true;
  await assert.rejects(t.train(),/No current/);
  const mixed=add('mixed');
  mixed.adaProofs=['2.1'];
  mixed.adaStrategies={'2.1':{strategy:'Rule matching'}};
  add('handwritten');
  const model=await t.train();
  assert.equal(model.editions,2);
  assert.equal(model.skipped,7);
  assert.equal(model.failed,0);
  assert.equal(model.theorems.edges,8);
  assert.equal(model.proofs,1);
  assert.equal(model.validation,null);
  assert.equal(model.rows[0][0],'Rule matching')
});
