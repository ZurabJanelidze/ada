import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function fixture(){
  const store=new Map(), requests=[];
  const ctx={AbortController,setTimeout,window:{adaCheckerVersion:'current'},
    localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}};
  for(const name of ['milo','milo-train'])
    runInNewContext(readFileSync(new URL('../public/assets/'+name+'.js',import.meta.url),'utf8'),ctx);
  ctx.window.adaReadingModel=async raw=>({verification:raw});
  const items=new Map();
  function add(id,label,line){
    const stamp='stamp-'+id;
    const proofStats={theorems:1,confirmed:1,version:'current',provenance:'publisher',stamps:[stamp]};
    const record={strategy:label,tree:[{strategy:label,children:[1,2].map(()=>({strategy:'Equality substitution',children:[]}))}]};
    const p={id,latestId:id,title:'private-token-'+id,raw:{claims:[{stamp,at:0}],lines:[line]},proofStats,
      adaProofs:[stamp],adaStrategies:{[stamp]:record}};
    items.set(id,p);
    return p
  }
  ctx.fetch=async(path,options)=>{
    requests.push(path);
    assert.equal(options.credentials,'omit');
    const data=path==='/api/publications'?{publications:[...items.values()]}:{publication:items.get(path.split('/').at(-1))};
    return {ok:true,json:async()=>data}
  };
  return {model:ctx.adaMilo,trainer:ctx.adaMiloTrain,ctx,add,store,requests}
}
const first='Theorem For any a, b, if HiddenLink(a,b) then HiddenLink(b,a)';
const second='Theorem There exists p such that (p = f(g(p)))';
test('Goal features ignore all names, heading types and addresses',()=>{
  const {model:m}=fixture();
  assert.deepEqual(m.shape(first),m.shape('Lemma For any x, y, if LongerName(x,y) then LongerName(y,x)'));
  assert.deepEqual(m.shape('Prove @Family.5'),m.shape('Prove @X.678'));
  assert.notDeepEqual(m.shape(first),m.shape(second));
  assert.equal(m.allowed.size,233)
});
test('Milo offers the shared catalogue of methods and partners to every policy',async()=>{
  const {model:m,trainer:t,add}=fixture();
  const joins='Joining premises in local scopes',strengthen='Strengthening an induction predicate';
  assert.deepEqual([...m.allowed].slice(222),[joins,'Specialising derived rules',
    'Structured premises under alternatives','Transport through local equations',strengthen,
    'Inferring intermediate terms','Unfolding definitions during forward search',
    'Lifting predicate arguments','Inferring witnesses from shared conditions',
    'Closing relations under local assumptions',
    'Unfolding terms for schematic rules']);
  add('one',strengthen,first);
  add('two',joins,first);
  const shared=add('three','Rule matching',first);
  shared.adaStrategies['stamp-three'].tree[0].children=[strengthen,joins].map(strategy=>({strategy,children:[]}));
  const model=await t.train();
  assert.equal(model.proofs,3);
  const rank=m.predictor(m.load().rows);
  const vector=m.shape(first),sharedRanking=rank(vector);
  assert.equal(sharedRanking.length,3);
  const methods=sharedRanking.map(row=>row[0]);
  assert.ok(methods.includes(strengthen)&&methods.includes(joins));
  const pair=sharedRanking.find(row=>row[0]==='Rule matching');
  assert.ok([strengthen,joins].includes(pair[1]));
  for(const engine of ['anna','cole','leo','lisa','jake','iris']){
    assert.deepEqual(rank(vector,engine),sharedRanking);
  }
});
test('The classifier changes its ranking with the goal and learns distinct co-occurrences',async()=>{
  const {model:m,trainer:t,add,requests,store}=fixture();
  for(let i=0;i<6;i++)add(String(i),i%2?'Rule matching':'Fold definition',i%2?first:second);
  const a=await t.train();
  assert.equal(a.proofs,6);
  assert.equal(a.paired,6);
  assert.equal(a.pairs[0].count,3);
  assert.equal(a.validation.hits,6);
  assert.equal(a.validation.size,6);
  const rank=m.predictor(m.load().rows);
  assert.equal(rank(m.shape(first))[0].join('/'),'Rule matching/Equality substitution');
  assert.equal(rank(m.shape(second))[0][0],'Fold definition');
  assert.equal(requests.length,7);
  assert.doesNotMatch(store.get(m.key),/HiddenLink|private-token|stamp-|Theorem|children|@/);
  m.clear();
  assert.equal(m.load(),null)
});
test('Incomplete, older, uncredited or mismatched declarations never enter the model',async()=>{
  const {model:m,trainer:t,add,requests}=fixture(),make=id=>add(id,'Rule matching',first);
  make('old').latestId='ok';
  make('incomplete').proofStats.complete=false;
  make('unconfirmed').proofStats.confirmed=0;
  make('stale').proofStats.version='other';
  make('unchecked').proofStats.provenance='library';
  make('handwritten').adaProofs=[];
  make('unknown').adaStrategies['stamp-unknown'].strategy='fake';
  make('wrong').raw.claims[0].stamp='stamp-ok';
  make('empty').adaStrategies={};
  make('ok');
  const result=await t.train();
  assert.equal(result.proofs,1);
  assert.equal(result.skipped,8);
  assert.equal(result.validation,null);
  assert.ok(!requests.includes('/api/publications/old'));
  assert.equal(m.load().strategies,1)
});
test('Holding a theory out prevents training on its own strategy',async()=>{
  const {trainer:t,add}=fixture();
  add('first','Fold definition',first);
  add('second','Rule matching',second);
  const m=await t.train();
  assert.equal(m.validation.hits,0);
  assert.equal(m.validation.baseline,0)
});
test('Milo uses the checker build for each edition and accepts unmarked v53 records',async()=>{
  const {trainer:t,ctx,add,requests}=fixture();
  ctx.window.adaCheckerVersions={'53':'current','54':'check-54','55':'check-55','57':'check-57','58':'check-58','59':'check-59','60':'check-60'};
  function edition(id,kernel,version){
    const item=add(id,'Rule matching',first);
    item.kernel=kernel;
    Object.assign(item.proofStats,{kernel,version});
    return item
  }
  add('legacy','Rule matching',first);
  edition('alternate','54','check-54');
  edition('prior','55','check-55');
  edition('previous','57','check-57');
  edition('fs','58','check-58');
  edition('arguments','59','check-59');
  edition('latest','60','check-60');
  edition('stale','55','current');
  edition('incorrect','54','check-55');
  edition('mismatch','54','check-54').kernel='55';
  const model=await t.train();
  assert.equal(model.proofs,7);
  assert.equal(model.skipped,3);
  assert.equal(requests.length,8);
});
test('A cancelled, empty or failed training run preserves the previous model',async()=>{
  const {model:m,trainer:t,ctx,add,store}=fixture();
  const p=add('first','Joining premises in local scopes',first);
  const a=await t.train(),before=store.get(m.key);
  assert.equal(m.predictor(a.rows)(m.shape(first),'leo')[0][0],'Joining premises in local scopes');
  const control=new AbortController();
  await assert.rejects(t.train(()=>control.abort(),control.signal));
  p.adaProofs=[];
  await assert.rejects(t.train(),/No current/);
  ctx.fetch=async()=>({ok:false});
  await assert.rejects(t.train(),/catalogue/);
  assert.equal(store.get(m.key),before);
  a.rows[0][0]='Unknown';
  store.set(m.key,JSON.stringify(a));
  assert.equal(m.load(),null)
});
