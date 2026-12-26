import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {gzipSync} from 'node:zlib';
import checker from '../worker/checker.json' with {type:'json'};
import worker from '../worker/index.mjs';
import {fixturePython,makeEnv} from './backend-env.mjs';

const origin='https://lab.example';
const hash=text=>createHash('sha256').update(text).digest('hex');
const body='Theory 1 (Logic).\nTheorem 1.1. For any x we have x = x.\nLet x be arbitrary. QED.\n';
const original={title:'Logic',author:'A. Author',address:'Department of Mathematics',
  abstract:'A first theory.',msc:'03B05',acknowledgements:'Original credit.'};
const paper='// @cover v1 '+JSON.stringify(original)+'\n'+body;

async function fixture(t,raw=paper) {
  const env=makeEnv(), db=env.DB;
  t.after(()=>db.close());
  async function request(path,method='GET',data,cookie='',source=origin) {
    const response=await worker.fetch(new Request(origin+'/api/'+path,{
      method,headers:{Origin:source,'Content-Type':'application/json',Cookie:cookie},
      body:data && JSON.stringify(data)
    }),env);
    return {status:response.status,cookie:response.headers.get('set-cookie')?.split(';')[0],...await response.json()};
  }
  async function register(username) {
    const result=await request('register','POST',{username,password:'private local passphrase'});
    assert.equal(result.status,201,result.error);
    return result.cookie;
  }
  const owner=await register('owner');
  const {draft}=await request('drafts','POST',{title:'Working title',raw},owner);
  async function publish(d) {
    const proofStats={version:checker.version,sourceHash:hash(d.raw),axioms:0,
      theorems:1,confirmed:1,stamps:['1.1'],complete:true};
    const result=await request('publications','POST',{draftId:d.id,revision:d.revision,
      summary:'Legacy abstract',proofStats,python:fixturePython(d.raw)},owner);
    assert.equal(result.status,201,result.error);
    return result.publication;
  }
  const first=await publish(draft);
  const get=async(id=first.id)=>(await request('publications/'+id)).publication;
  const change=(data,cookie=owner,id=first.id)=>request('publications/'+id+'/cover','PUT',data,cookie);
  return {db,owner,request,register,draft,publish,first,get,change};
}

test('cover-only edit preserves the checked file, proof context, edition and private draft',async t=>{
  const before='\uFEFF// @imports []\r\n// @displays v1 {"entries":[],"enabled":true}\r\n';
  const suffix='// @proofs v1 {"keys":[],"codes":[],"edges":[]}\r\n'+body.replaceAll('\n','\r\n');
  const raw=before+'// @cover v1 '+JSON.stringify(original)+'\r\n'+suffix;
  const {db,owner,request,draft,first:{id},get,change}=await fixture(t,raw);
  // Model an independent report already available to inheriting theories.
  const gzip=gzipSync('verified').toString('base64');
  const report={...(await get()).proofStats,provenance:'library',complete:true,contextHash:hash(gzip),planHash:hash('plan')};
  db.prepare('UPDATE publications SET proof_stats=? WHERE id=?').bind(JSON.stringify(report),id).run();
  db.prepare('INSERT INTO publication_contexts VALUES (?,?,?,?,?,?,0,1,?)')
    .bind(id,report.version,report.sourceHash,'[]',report.planHash,report.contextHash,gzip).run();
  const checked=()=>db.prepare('SELECT * FROM publications WHERE id=?').bind(id).first();
  const snapshot=checked(),initial=await get();
  assert.deepEqual(initial.cover,original);
  assert.equal(initial.coverRevision,0);
  assert.equal(initial.raw,raw);
  const cover={title:'Revised title',author:'A. Author and B. Author',address:'University',
    abstract:'Summary.\n\nWith $x = x$.',msc:'03B10',acknowledgements:'AI assistance.\n// @proofs v1 {}\u2028Additional reading.'};
  const result=await change({coverRevision:0,cover});
  assert.equal(result.status,200,result.error);
  const p=await get();
  assert.deepEqual(result.publication,p);
  assert.equal(p.coverRevision,1);
  assert.deepEqual(p.cover,cover);
  assert.equal(p.title,cover.title);
  assert.equal(p.summary,cover.abstract);
  for(const key of ['id','latestId','version','author','publishedAt','parents','ancestors','proofStats'])
    assert.deepEqual(p[key],initial[key],key);
  const header=p.raw.slice(before.length,-suffix.length);
  assert.equal(p.raw,before+header+suffix);
  assert.match(header,/^\/\/ @cover v1 [^\r\n\u2028\u2029]+\r\n$/);
  assert.deepEqual(JSON.parse(header.slice('// @cover v1 '.length)),cover);
  assert.deepEqual(checked(),snapshot);
  assert.deepEqual((await request('drafts/'+draft.id,'GET',null,owner)).draft,draft);
  const context=await request('contexts/'+id);
  assert.equal(context.status,200,context.error);
  assert.equal(context.context.sourceHash,hash(raw));
  assert.equal(context.context.gzip,gzip);
  for(const query of ['','?map=1','?history=1']){
    const {publications}=await request('publications'+query);
    assert.equal(publications.length,1);
    const [listed]=publications;
    assert.equal(listed.title,cover.title);
    assert.equal(listed.summary,cover.abstract);
    assert.equal(listed.author,'owner');
    assert.equal(listed.version,'v1');
    assert(!('raw' in listed || 'cover' in listed || 'overlay' in listed));
  }
});

test('historical Boolean editions retain their original header through cover edits',async t=>{
  const {db,first:{id},get,change}=await fixture(t);
  const prefix='\uFEFF// @use ADA_Boolean\r\n// @imports []\r\n';
  db.prepare('UPDATE publications SET raw=?,use_boolean=1 WHERE id=?').bind(prefix+paper,id).run();
  assert.deepEqual((await get()).cover,original);
  const cover={...original,title:'Updated'};
  const result=await change({coverRevision:0,cover});
  assert.equal(result.status,200,result.error);
  const revised=await get();
  assert.deepEqual(revised.cover,cover);
  assert.ok(revised.raw.startsWith(prefix+'// @cover v1 '));
  assert.ok(revised.raw.endsWith(body));
  assert.equal(db.prepare('SELECT use_boolean FROM publications WHERE id=?').bind(id).first().use_boolean,1);
});

test('legacy cover insertion and generated acknowledgements preserve all other public fields',async t=>{
  const prefix='// @displays v1 {"entries":[],"enabled":true}\n';
  const rest='// @proofs v1 {}\n'+body;
  const {db,get,change,first:{id}}=await fixture(t,prefix+rest);
  assert.equal((await get()).raw,prefix+rest);
  db.prepare('INSERT INTO publication_covers (publication_id,cover) VALUES (?,?)')
    .bind(id,JSON.stringify({acknowledgements:'Further reading.'})).run();
  const item=await get();
  assert.equal(item.coverRevision,1);
  assert.deepEqual(item.cover,{title:'Working title',abstract:'Legacy abstract',author:'',address:'',msc:'',
    acknowledgements:'Further reading.'});
  assert.equal(item.raw,prefix+'// @cover v1 '+JSON.stringify(item.cover)+'\n'+rest);
  const result=await change({coverRevision:1,cover:{title:item.title,abstract:'',msc:'03B05'}});
  assert.equal(result.status,200,result.error);
  assert.equal(result.publication.summary,'');
  assert.equal(result.publication.cover.acknowledgements,'Further reading.');
  assert.equal(result.publication.cover.msc,'03B05');
  assert.equal(result.publication.coverRevision,2);
});

test('concurrent corrections conflict and selecting an earlier version corrects only that edition',async t=>{
  const {get,request,change,draft,publish,owner,first}=await fixture(t);
  const saved=await request('drafts/'+draft.id,'PUT',{...draft,raw:paper+'# New version\n'},owner);
  const newer=await publish(saved.draft);
  const results=await Promise.all(['Revised','Other title'].map(title=>change({coverRevision:0,cover:{title}})));
  assert.deepEqual(results.map(result=>result.status).sort(),[200,409]);
  const old=await get(),current=await get(newer.id);
  assert.equal(old.title,results.find(result=>result.status===200).publication.title);
  assert.equal(old.coverRevision,1);
  assert.equal(old.latestId,newer.id);
  assert.equal(current.raw,saved.draft.raw);
  assert.equal(current.coverRevision,0);
  assert.deepEqual(current.editions.map(e=>e.title),[original.title,old.title]);
  assert.deepEqual((await request('publications')).publications.map(p=>p.id),[newer.id]);
  assert.equal((await request('publications?map=1')).aliases[first.id],newer.id);
  assert.equal((await change({coverRevision:0,cover:original})).status,409);
  assert.deepEqual(await get(),old);
});

test('only the draft owner can edit, and only inert cover fields are accepted',async t=>{
  const {request,register,owner,change,first,get}=await fixture(t);
  const data={coverRevision:0,cover:{...original,title:'Edited'}};
  const path='publications/'+first.id+'/cover';
  assert.equal((await change(data,'')).status,401);
  assert.equal((await change(data,await register('someone_else'))).status,404);
  assert.equal((await request(path,'PUT',data,owner,'https://other.example')).status,403);
  assert.equal((await request(path,'POST',data,owner)).status,405);
  assert.equal((await change(data,owner,'missing')).status,404);
  for(const bad of [{...data,raw:'Theory 2.'},{...data,coverRevision:-1},{cover:original}]){
    assert.equal((await change(bad)).status,400);
  }
  for(const fields of [{title:''},{title:'A\nB'},{raw:'forged'},{source:body},{proofStats:{}},
    {abstract:null},{acknowledgements:123},{acknowledgements:'<script>bad()</script>'},
    {msc:'\\input{secret}'},{author:'invalid\0author'},{address:'a'.repeat(2001)},{acknowledgements:'x'.repeat(12001)}]){
    assert.equal((await change({...data,cover:{...data.cover,...fields}})).status,422);
  }
  assert.equal((await get()).coverRevision,0);
  assert.equal((await get()).raw,paper);
});

test('only the owner can request the latest published cover for a draft without changing it',async t=>{
  const {db,owner,request,register,draft,first,get,publish,change}=await fixture(t,body);
  const path='drafts/'+draft.id+'/cover';
  const read=(id=draft.id)=>request('drafts/'+id+'/cover','GET',null,owner);
  assert.equal((await request(path)).status,401);
  assert.equal((await request(path,'GET',null,await register('stranger'))).status,404);
  assert.equal((await read('unknown')).status,404);
  assert.equal((await request(path,'PUT',{},owner)).status,405);
  const other=await request('drafts','POST',{title:draft.title,raw:draft.raw},owner);
  const unpublished=await read(other.draft.id);
  assert.equal(unpublished.status,200);
  assert.equal(unpublished.publication,null);

  db.prepare('INSERT INTO publication_covers (publication_id,cover) VALUES (?,?)')
    .bind(first.id,JSON.stringify({acknowledgements:'Further reading.'})).run();
  const previous=await read();
  assert.equal(previous.status,200);
  assert.deepEqual(previous.publication,{id:first.id,version:'v1',adaGenerated:false,cover:(await get()).cover});
  assert.equal(previous.publication.cover.acknowledgements,'Further reading.');
  const saved=await request('drafts/'+draft.id,'PUT',{...draft,raw:paper},owner);
  const latest=await publish(saved.draft);
  assert.deepEqual((await read()).publication,{id:latest.id,version:'v2',adaGenerated:false,cover:original});
  const cover={...original,title:'Corrected title',acknowledgements:'New credit.'};
  assert.equal((await change({coverRevision:0,cover},owner,latest.id)).status,200);
  assert.equal((await change({coverRevision:1,cover:{title:'Former title'}})).status,200);
  assert.deepEqual((await read()).publication,{id:latest.id,version:'v2',adaGenerated:false,cover});
  assert.deepEqual((await request('drafts/'+draft.id,'GET',null,owner)).draft,saved.draft);
});
