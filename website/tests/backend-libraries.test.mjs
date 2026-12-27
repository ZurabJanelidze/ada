import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import worker from '../worker/index.mjs';
import checker from '../worker/checker.json' with {type:'json'};
import {fixturePython, makeEnv} from './backend-env.mjs';

const origin='https://lab.example';
const logic='Theory 1 (Logic).\nFormulators 1.1. P().\n';
const collection={name:'Foundations',description:'Logic and sets',isPublic:true,publicationIds:[]};

async function fixture(t) {
  const env=makeEnv();
  t.after(()=>env.DB.close());
  async function call(who,path='libraries',method='GET',data,status=200,headers={}) {
    const res=await worker.fetch(new Request(origin+'/api/'+path,{
      method, headers:{Cookie:who?.cookie||'',Origin:origin,'Content-Type':'application/json',...headers},
      body:JSON.stringify(data)
    }),env);
    assert.match(res.headers.get('cache-control'),/private, no-store/);
    const result=await res.json();
    if (status!==null) assert.equal(res.status,status,method+' '+path+' '+(result.error||''));
    if (path==='register') return {...result.user,cookie:res.headers.get('set-cookie').split(';')[0]};
    return status===null ? res.status : result;
  }
  const register=name=>call(null,'register','POST',{username:name,password:'proof by cases'},201);
  const alice=await register('alice'), bob=await register('bob');
  const save=async (who,title,raw=logic)=>(await call(who,'drafts','POST',{raw,title},201)).draft;
  async function publish(who,draft,continueFrom=null) {
    const {id,raw,revision}=draft;
    return (await call(who,'publications','POST',{
      draftId:id,revision,continueFrom,python:fixturePython(raw),
      proofStats:{version:checker.version,sourceHash:createHash('sha256').update(raw).digest('hex'),
        axioms:0,theorems:0,confirmed:0,stamps:[],complete:true}
    },201)).publication;
  }
  const create=async (who,data)=>(await call(who,'libraries','POST',data,201)).id;
  const get=async (who,id)=>(await call(who)).libraries.find(item=>item.id===id);
  const remove=(who,id,status=200)=>call(who,'publications/'+id,'DELETE',{scope:'version',ids:[id]},status);
  return {alice,bob,call,save,publish,create,get,remove};
}

test('libraries start private, can be made public, and belong only to their creator',async t=>{
  const {alice,bob,call,create,get}=await fixture(t);
  const id=await create(alice,{name:'Reading list'}), path='libraries/'+id;
  const mine=await call(alice);
  assert.deepEqual(mine.user,{id:alice.id,username:'alice'});
  assert.deepEqual(mine.libraries,[{id,name:'Reading list',description:'',isPublic:false,owner:'alice',
    mine:true,revision:1,publicationIds:[]}]);
  assert.deepEqual(await call(null),{user:null,libraries:[]});
  assert.deepEqual((await call(bob)).libraries,[]);
  const edit={...collection,revision:1};
  await call(bob,path,'PUT',edit,404);
  await call(bob,path,'DELETE',{revision:1},404);
  assert.deepEqual(await call(alice,path,'PUT',edit),{id});
  const publicEntry={...collection,id,owner:'alice',mine:false,revision:2};
  assert.deepEqual(await call(null),{user:null,libraries:[publicEntry]});
  assert.deepEqual(await get(bob,id),publicEntry);
  await call(bob,path,'PUT',{...edit,revision:2},404);
  await call(bob,path,'DELETE',{revision:2},404);
  const other=await create(bob,collection);
  assert.notEqual(id,other);
  await call(alice,path,'PUT',{...edit,isPublic:false,revision:2});
  assert.deepEqual((await call(bob)).libraries.map(x=>x.id),[other]);
  assert.equal(await get(null,id),undefined);
  assert.deepEqual(await call(alice,path,'DELETE',{revision:3}),{id});
  assert.equal(await get(alice,id),undefined);
  assert.equal((await get(bob,other)).mine,true);
});

test('library writes enforce session, origin, account, field types and limits',async t=>{
  const {alice,bob,call,create}=await fixture(t);
  await call(null,'libraries','POST',collection,401);
  await call(alice,'libraries','POST',collection,403,{Origin:'https://elsewhere.example'});
  await call(alice,'libraries','POST',collection,415,{'Content-Type':'text/plain'});
  await call(alice,'libraries','POST',{...collection,expectedUserId:bob.id},409);
  for (const invalid of [{owner:bob.id},{name:'  '},{name:'x'.repeat(121)},{description:'x'.repeat(1001)},
    {publicationIds:'logic'},{publicationIds:Array(1001).fill('logic')},{isPublic:'false'}]) {
    await call(alice,'libraries','POST',{...collection,...invalid},400);
  }
  assert.deepEqual((await call(alice)).libraries,[]);
  const id=await create(alice,{...collection,name:'x'.repeat(120),description:'x'.repeat(1000),expectedUserId:alice.id});
  await call(null,'libraries/'+id,'PUT',{...collection,revision:1},401);
  await call(null,'libraries/'+id,'DELETE',{revision:1},401);
  await call(alice,'libraries/'+id,'PUT',{...collection,revision:1,expectedUserId:bob.id},409);
  await call(alice,'libraries/'+id,'DELETE',{revision:1,expectedUserId:bob.id},409);
});

test('private drafts and unknown editions cannot be added, and rejected or stale edits are atomic',async t=>{
  const {alice,bob,call,create,get,save,publish}=await fixture(t);
  const draft=await save(bob,'Private notes'), pub=await publish(bob,await save(bob,'Logic'));
  const original=await publish(alice,await save(alice,'Principles'));
  const id=await create(alice,{...collection,publicationIds:[original.id]}), path='libraries/'+id;
  const initial=await get(alice,id);
  await call(bob,path,'PUT',{...collection,revision:1},404);
  for (const bad of [draft.id,crypto.randomUUID(),(await save(alice,'My notes')).id]) {
    const data={...collection,name:'Changes',publicationIds:[pub.id,bad]};
    await call(alice,'libraries','POST',data,422);
    await call(alice,path,'PUT',{...data,revision:1},422);
  }
  assert.deepEqual((await call(alice)).libraries,[initial]);
  const choices=[{...collection,name:'Logic',publicationIds:[pub.id]},
    {...collection,name:'Reading',isPublic:false}];
  const results=await Promise.all(choices.map(data=>call(alice,path,'PUT',{...data,revision:1},null)));
  assert.deepEqual([...results].sort(),[200,409]);
  await call(alice,path,'DELETE',{revision:1},409);
  assert.deepEqual(await get(alice,id),{...initial,...choices[results.indexOf(200)],revision:2});
});

test('libraries follow a theory across drafts and titles, deduplicate editions, and forget removed histories',async t=>{
  const {alice,bob,call,save,publish,create,get,remove}=await fixture(t);
  const draft=await save(bob,'Logic'), first=await publish(bob,draft);
  const unrelated=await publish(bob,await save(bob,'Logic'));
  const id=await create(alice,{...collection,publicationIds:[first.id]});
  const members=async key=>(await get(null,key)).publicationIds;
  assert.deepEqual(await members(id),[first.id]);
  const latest=await publish(bob,await save(bob,'Renamed logic'),first.id);
  assert.deepEqual(await members(id),[latest.id]);
  const second=await create(alice,{...collection,name:'Other',publicationIds:[first.id,latest.id,first.id,unrelated.id]});
  assert.deepEqual(await members(second),[latest.id,unrelated.id]);
  assert.ok(!JSON.stringify(await call(null)).includes(draft.id));
  await remove(bob,latest.id);
  assert.deepEqual(await members(id),[first.id]);
  const later=await publish(bob,await save(bob,'New edition'),first.id);
  await call(bob,'publications/'+later.id,'DELETE',{scope:'all',ids:[later.id,first.id]});
  assert.deepEqual(await members(id),[]);
  assert.deepEqual(await members(second),[unrelated.id]);
  await publish(bob,draft);
  assert.deepEqual(await members(id),[]);
});

test('inheritance crosses libraries and pins exact editions independently of curation',async t=>{
  const {alice,bob,call,save,publish,create,get,remove}=await fixture(t);
  const base=await publish(bob,await save(bob,'Logic'));
  const foundations=await create(alice,{...collection,publicationIds:[base.id]});
  await remove(alice,base.id,404);
  const imports=[{alias:'Logic',publicationId:base.id,title:base.title,source:logic,filename:'Logic.ada',
    inherited:true,parents:[]}];
  const raw='// @imports '+JSON.stringify(imports)+'\nTheory 2 (Sets).\nFormulators 2.1. Q().\n';
  const child=await publish(alice,await save(alice,'Sets',raw));
  const sets=await create(bob,{name:'Set theory',publicationIds:[child.id]});
  const next=await publish(bob,await save(bob,'Logic II'),base.id);
  assert.deepEqual((await get(null,foundations)).publicationIds,[next.id]);
  assert.deepEqual((await get(bob,sets)).publicationIds,[child.id]);
  const catalogue=await call(null,'publications?map=1');
  await call(alice,'libraries/'+foundations,'DELETE',{revision:1});
  await call(bob,'libraries/'+sets,'PUT',{...collection,publicationIds:[],revision:1});
  assert.deepEqual((await get(null,sets)).publicationIds,[]);
  assert.deepEqual(await call(null,'publications?map=1'),catalogue);
  const {publication}=await call(null,'publications/'+child.id);
  assert.deepEqual(publication.parents,[base.id]);
  assert.deepEqual(publication.ancestors,[base.id]);
  assert.equal(publication.author,'alice');
  assert.equal(publication.raw,raw);
  await remove(bob,base.id,409);
  await remove(bob,next.id);
});
