import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker, {proofDetails} from '../worker/index.mjs';
import {publicationProofKeys, proofFingerprint} from '../worker/declarations.mjs';
import checker from '../worker/checker.json' with {type:'json'};
import {fixturePython, makeEnv} from './backend-env.mjs';

const origin='https://lab.example';
const title='Large manuscript';
const body='Theory 1 (Logic).\nFormulators 1.1. P().\n';
const hash=raw=>createHash('sha256').update(raw).digest('hex');
function submission({id,revision,raw}) {
  return {draftId:id,revision,python:fixturePython(raw),
    proofStats:{version:checker.version,sourceHash:hash(raw),axioms:0,theorems:0,
      confirmed:0,stamps:[],complete:true}};
}

// Count accesses to the inherited library instead of relying on timings.
// Each full origin plan reads manuscript.imports once.
async function priorMethods(source,stamps,{proofs,editionState,adaGenerated=false}={}) {
  let reads=0;
  const manuscript={body:source,proofs,get imports(){reads++;return []}};
  const raw=proofs?'// @proofs v1 '+JSON.stringify(proofs)+'\n'+source:source;
  const proof_stats=JSON.stringify({provenance:'publisher',version:checker.version,sourceHash:hash(raw),
    theorems:stamps.length,confirmed:stamps.length,stamps,editionState});
  const details=await proofDetails(null,{edition:1,manuscript,raw,proof_stats,adaGenerated},true);
  return {...details,reads};
}

const theorem='Theorem 1.3. P(a).\nConclude P(a). QED.';
const named=body+'Theorem-Definition 1.2 (self equality). Same(x) = (x = x).\n'+
  'Introduce Same(x) = (x = x). QED.\n'+theorem;

test('indexed proof credit reads no inherited plans unless a source log or missing naming record requires it',async()=>{
  const stamps=['1.2','1.3'], naming={automatic:'naming'};
  assert.deepEqual(await priorMethods(body+'Axiom 1.2. P(a).\n'+theorem,['1.3'],{adaGenerated:true}),
    {adaProofs:['1.3'],adaStrategies:{},reads:0});
  const editionState={adaProofs:['1.2'],adaStrategies:{'1.2':naming}};
  assert.deepEqual(await priorMethods(named,stamps,{editionState}),{...editionState,reads:0});
  assert.deepEqual(await priorMethods(named,stamps,{editionState:{adaProofs:['1.2']}}),
    {...editionState,reads:1});
});

test('legacy credit and methods share one plan and a validated source log wins over the index',async()=>{
  const {context,keys}=publicationProofKeys(named);
  const codes='--cc',generated='--11',edges=[],seal=proofFingerprint([context,keys,codes,edges]);
  const item={version:'v13',strategy:'Direct proof',deductions:1,depthSum:1};
  const strategies=[{unit:3,...item}];
  const proofs={context,keys,codes,edges,seal,generated,originSeal:proofFingerprint([seal,generated]),
    strategies,strategySeal:proofFingerprint([seal,strategies])};
  const adaProofs=['1.2','1.3'],adaStrategies={'1.2':{automatic:'naming'},'1.3':item};
  const editionState={adaProofs,adaStrategies:{...adaStrategies,'1.3':{...item,strategy:'Rule matching'}}};
  for(const options of [{proofs},{proofs,editionState}])
    assert.deepEqual(await priorMethods(named,adaProofs,options),{adaProofs,adaStrategies,reads:1});
  assert.deepEqual(await priorMethods(named,adaProofs,{proofs:{...proofs,strategySeal:'stale'},editionState}),
    {...editionState,reads:1});
});

function fixture(t) {
  const env=makeEnv();
  t.after(()=>env.DB.close());
  async function call(cookie,path,method='GET',data,status=200) {
    const response=await worker.fetch(new Request(origin+'/api/'+path,{
      method,headers:{Cookie:cookie||'',Origin:origin,'Content-Type':'application/json'},
      body:JSON.stringify(data)
    }),env);
    const result=await response.json();
    assert.equal(response.status,status,method+' '+path+' '+(result.error||''));
    if (path==='register'||path==='login') result.cookie=response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  const credentials=username=>({username,password:'proof by cases'});
  const register=username=>call(null,'register','POST',credentials(username),201);
  async function owner() {
    // In this fresh test DB the schema is installed before any users exist.
    // Simulate the migration pinning an existing account by ID, then sign in again.
    const account=await register('ZurabJanelidze');
    assert.notEqual(account.user.maxSourceBytes,null);
    env.DB.prepare('INSERT INTO workspace_unlimited(owner) VALUES (?)').bind(account.user.id).run();
    return call(null,'login','POST',credentials(account.user.username));
  }
  return {call,register,owner,db:env.DB};
}

test('the migration pins only the existing owner and leaves inline content untouched',t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const migration=name=>readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8');
  db.exec(migration('0001_library'));
  db.exec("INSERT INTO accounts VALUES ('a','zurabjanelidze','x','x',1,'now'),('b','another','x','x',1,'now')");
  db.prepare("INSERT INTO drafts VALUES ('old','b','Logic',?,1,'now')").run(body);
  db.exec(migration('0017_workspace_sources'));
  assert.deepEqual(db.prepare('SELECT owner FROM workspace_unlimited').all().map(row=>row.owner),['a']);
  assert.equal(db.prepare('SELECT raw FROM drafts').get().raw,body);
});

test('only the authenticated account pinned by the migration has no source cap',async t=>{
  const {call,register,owner:signIn,db}=fixture(t);
  const owner=await signIn();
  assert.equal(owner.user.maxSourceBytes,null);
  db.prepare('UPDATE accounts SET username=? WHERE id=?').bind('renamed',owner.user.id).run();
  const other=await register('zurabjanelidze');
  assert.equal((await call(owner.cookie,'session')).user.maxSourceBytes,null);
  assert.notEqual((await call(other.cookie,'session')).user.maxSourceBytes,null);
  const raw='λ'.repeat(900_000);
  await call(other.cookie,'drafts','POST',{title,raw},201);
  await call(other.cookie,'drafts','POST',{title,raw:raw+'x',user:owner.user,
    username:owner.user.username,owner:owner.user.id,maxSourceBytes:null},413);
  assert.equal((await call(other.cookie,'drafts')).drafts.length,1);
});

test('a failed block write rolls back and deletion keeps blocks still used by a draft',async t=>{
  const {call,owner,db}=fixture(t);
  const {cookie}=await owner();
  const raw='\uFEFF'+body+'# '+'x'.repeat(2_100_000);
  const {draft}=await call(cookie,'drafts','POST',{title,raw},201);
  const path='drafts/'+draft.id;
  const {publication}=await call(cookie,'publications','POST',submission(draft),201);
  await call(cookie,'publications/'+publication.id,'DELETE',{scope:'version',ids:[publication.id]});
  assert.equal(hash((await call(cookie,path)).draft.raw),hash(raw));
  db.prepare(`CREATE TRIGGER fail_write BEFORE INSERT ON workspace_source_parts
    WHEN NEW.part=1 BEGIN SELECT RAISE(ABORT,'test storage failure'); END`).run();
  await call(cookie,path,'PUT',{title,raw:raw+'y',revision:1},500);
  const {draft:restored}=await call(cookie,path);
  assert.equal(restored.revision,1);
  assert.equal(hash(restored.raw),hash(raw));
  assert.equal(db.prepare('SELECT count(DISTINCT source) AS n FROM workspace_source_parts').first('n'),1);
});

test('over 10 MiB survives saving, publication, revision checks, updates and cover edits',async t=>{
  const {call,register,owner,db}=fixture(t);
  const {cookie}=await owner();
  const other=await register('another_author');
  // Astral symbols exercise surrogate-pair boundaries. Keep the checker inventory small.
  const raw='// @cover v1 '+JSON.stringify({title,author:'A. Author'})+'\r\n'+body+
    '# '+'𝒳λ→'.repeat(1_200_000)+'\r\n';
  assert.ok(Buffer.byteLength(raw)>10*1024*1024);
  const {draft}=await call(cookie,'drafts','POST',{title,raw,forPublication:true},201);
  const path='drafts/'+draft.id;
  const parts=()=>db.prepare('SELECT count(*) AS n FROM workspace_source_parts').first('n');
  assert.ok(parts()>1);
  assert.ok(db.prepare('SELECT max(length(CAST(data AS BLOB))) AS size FROM workspace_source_parts').first('size')<2_000_000);
  const marker=db.prepare('SELECT raw FROM drafts WHERE id=?').bind(draft.id).first('raw');
  assert.ok(Buffer.byteLength(marker)<2_000_000);
  assert.equal(hash(draft.raw),hash(raw));
  await call(other.cookie,path,'GET',undefined,404);
  // Even the actual storage marker must be treated as literal text if submitted by a client.
  const {draft:copy}=await call(other.cookie,'drafts','POST',{title,raw:marker},201);
  assert.equal(hash((await call(other.cookie,'drafts/'+copy.id)).draft.raw),hash(marker));
  await call(other.cookie,'drafts/'+copy.id,'PUT',{title,raw:body,revision:1});
  assert.equal(hash((await call(cookie,path)).draft.raw),hash(raw));
  const {publication}=await call(cookie,'publications','POST',submission(draft),201);
  const published='publications/'+publication.id;
  const read=async()=> (await call(null,published)).publication;
  assert.equal(hash((await read()).raw),hash(raw));
  assert.equal((await call(cookie,path)).publishedId,publication.id);
  assert.equal((await call(cookie,path+'/cover')).publication.cover.author,'A. Author');

  const revised=raw+'# Revision 2\n';
  const {draft:next}=await call(cookie,path+'?autosave=1','PUT',{title,raw:revised,revision:1});
  assert.equal(next.revision,2);
  await call(cookie,path,'PUT',{title,raw:revised+'# Stale\n',revision:1},409);
  await call(cookie,'publications','POST',submission(draft),409);
  assert.equal(hash((await call(cookie,path+'?snapshot=1')).draft.raw),hash(revised));
  assert.equal(hash((await read()).raw),hash(raw));
  const review=await call(cookie,published+'/update-options','POST',{raw:revised});
  assert.equal(review.allowed,true,review.reason);
  assert.equal(review.sourceHash,hash(raw));
  const {publication:updated}=await call(cookie,published,'PUT',{...submission(next),
    expectedSourceHash:review.sourceHash,coverRevision:review.coverRevision});
  assert.equal(updated.version,'v1');
  assert.equal(hash(updated.raw),hash(revised));
  assert.equal(updated.proofStats.sourceHash,hash(revised));
  const {publication:covered}=await call(cookie,published+'/cover','PUT',{
    coverRevision:updated.coverRevision,cover:{title:'Corrected title'}});
  assert.equal(covered.title,'Corrected title');
  assert.equal(covered.proofStats.sourceHash,hash(revised));
  assert.ok(covered.raw.endsWith(revised.slice(revised.indexOf('\r\n'))));

  // Switching to inline storage must preserve the published snapshot until deletion.
  const {draft:small}=await call(cookie,path,'PUT',{title,raw:body,revision:2});
  const {publication:second}=await call(cookie,'publications','POST',submission(small),201);
  assert.equal(second.version,'v2');
  assert.equal(hash((await read()).raw),hash(covered.raw));
  await call(cookie,published,'DELETE',{scope:'version',ids:[publication.id]});
  assert.equal(parts(),0);
  assert.equal((await call(null,'publications/'+second.id)).publication.raw,body);
});
