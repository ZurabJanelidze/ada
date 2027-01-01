import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import worker from '../worker/index.mjs';
import {checkerVersion} from '../worker/checker-versions.mjs';
import {fixturePython, makeEnv} from './backend-env.mjs';

const origin='https://lab.example';
const hash=s=>createHash('sha256').update(s).digest('hex');
const title='Proofs';
function source(count=1) {
  return ['Theory 1 (A).','Formulators 1.1. Q(), a.','Axiom 1.2. Q(a).',
    ...Array.from({length:count},(_,i)=>'Theorem 1.'+(3+i)+'. Q(a).\nConclude Q(a). QED.')].join('\n');
}

// Based on the strict worker output for this manuscript. Use distinct keys
// and physical positions to exercise the storage format at scale.
function confirmation(i=0) {
  const n=String(4+2*i),p=String(5+2*i);
  const value='[Q[a]]',status='ok',uses=['2','3'],inheritedUses=[];
  return [hash('theorem '+i),{parents:null,
    uses:[['2',[1,0,'Formulators Q(), a',null]],['3',[2,0,'Axiom Q(a)',null]]],
    receipt:{
      commands:[[n,'Theorem Q(a)'],[p,'Proof !checking @'+n],[p+'.1','Conclude Q(a)'],
        [p+'.2','QED'],[p+'.0','Proof of @'+n+' by @'+p]],
      code:["theory.restate('[Q[a]]')","proof_"+p+" = ada.argument(theory, theme='fitch', auto_declare=True)",
        "proof_"+p+".restate('[Q[a]]')","proof_"+p+".end()\ntheory.conclude(proof_"+p+")",""],
      rows:[{kind:'theorem',value,status,uses,inheritedUses},{kind:'proof',value,status,uses,inheritedUses},
        {kind:'conclude',value,status},{kind:'qed',value,status,uses,inheritedUses},{kind:'prooflink',value:'',status}]
    }}];
}

async function workspace(t,raw=source()) {
  const env=makeEnv(),db=env.DB;
  t.after(()=>db.close());
  async function call(cookie,path,method='GET',data,status=200) {
    const response=await worker.fetch(new Request(origin+'/api/'+path,{
      method,headers:{Cookie:cookie||'',Origin:origin,'Content-Type':'application/json'},
      body:JSON.stringify(data)
    }),env);
    const result=await response.json();
    assert.equal(response.status,status,method+' '+path+' '+(result.error||''));
    if (path==='register'||path==='login') return response.headers.get('set-cookie').split(';')[0];
    if (path.includes('/confirmations')) assert.equal(response.headers.get('cache-control'),'private, no-store');
    return result;
  }
  const account=(username,action='register')=>call(null,action,'POST',
    {username,password:'proof by cases'},action==='register'?201:200);
  const cookie=await account('author');
  const {draft}=await call(cookie,'drafts','POST',{title,raw},201);
  const {id,revision}=draft;
  const data={sourceHash:hash(raw),revision,kernel:'60',version:checkerVersion('60'),format:1,entries:[confirmation()]};
  const path='drafts/'+id+'/confirmations';
  const put=(body=data,status=200)=>call(cookie,path,'PUT',body,status);
  const get=(kernel='60',version=1,status=200)=>call(cookie,path+'?revision='+version+'&kernel='+kernel,'GET',undefined,status);
  return {db,cookie,account,call,id,data,path,get,put};
}

test('only the owner can restore private confirmations across sessions, independently per kernel',async t=>{
  const {cookie,account,call,id,data,path,get,put}=await workspace(t);
  const other=await account('reader');
  for (const [auth,status] of [[null,401],[other,404]]) {
    await call(auth,path+'?revision=1&kernel=60','GET',undefined,status);
    await call(auth,path,'PUT',data,status);
  }
  assert.deepEqual(await get(),{id,...data,entries:[]});
  assert.deepEqual(await put(),{count:1});
  const second=await account('author','login');
  assert.deepEqual(await call(second,path+'?revision=1&kernel=60'),{id,...data});
  assert.deepEqual((await get('59')).entries,[]);
  const previous={...data,kernel:'59',version:checkerVersion('59')};
  await put(previous);
  await put({...data,entries:[]});
  assert.deepEqual((await get()).entries,[]);
  assert.deepEqual(await get('59'),{id,...previous});
  const {draft}=await call(cookie,'drafts/'+id);
  assert.equal(draft.raw,source());
  assert.equal(draft.revision,1);
  assert.ok(!JSON.stringify(draft).includes(data.entries[0][0]));
});

test('a v62 closure application is accepted only with its own kernel and certificate',async t=>{
  const {data,get,put}=await workspace(t);
  const current=structuredClone(data);
  current.kernel='62';current.version=checkerVersion('62');
  current.entries[0][1].receipt.code[3]='proof_5.end()\ntheory.conclude(proof_5, apply=True)';
  assert.deepEqual(await put(current),{count:1});
  assert.deepEqual((await get('62')).entries,current.entries);
  assert.deepEqual((await get('61')).entries,[]);
  await put({...current,kernel:'61',version:checkerVersion('61')},422);
  assert.deepEqual((await get('62')).entries,current.entries);
});

test('empty assumptions survive v63 receipts without becoming v62 confirmations',async t=>{
  const raw=source().replace('Theorem 1.3. Q(a).\nConclude',
    'Theorem 1.3. [:[Q[a]]].\nProof. Assume nothing. Conclude');
  const {data,get,put}=await workspace(t,raw);
  const current=structuredClone(data);
  current.kernel='63';current.version=checkerVersion('63');
  const value='[:[Q[a]]]', status='ok', {receipt}=current.entries[0][1];
  receipt.commands[0][1]='Theorem '+value;
  receipt.commands.splice(2,2,['5.1.0','Proof'],['5.1','Assume nothing'],
    ['5.2','Conclude Q(a)'],['5.3.1','QED'],['5.3','QED']);
  for(const i of [0,1,3])receipt.rows[i].value=value;
  receipt.rows.splice(2,1,{kind:'proof',value,status},{kind:'assume',value:'',status},
    {kind:'conclude',value:'[Q[a]]',status},{kind:'qed',value,status});
  receipt.code[0]="claim_4 = '[:[Q[a]]]'";
  receipt.code.splice(2,1,"proof_5_1_0 = ada.argument(proof_5, theme='fitch', auto_declare=True)",
    "proof_5_1_0.assume('')","proof_5_1_0.restate('[Q[a]]')",
    "proof_5_1_0.end()\nproof_5.conclude(proof_5_1_0)");
  assert.deepEqual(await put(current),{count:1});
  assert.deepEqual((await get('63')).entries,current.entries);
  assert.deepEqual((await get('62')).entries,[]);
  await put({...current,version:checkerVersion('62')},409);
  assert.deepEqual((await get('63')).entries,current.entries);
  assert.deepEqual((await get('64')).entries,[]);
  const latest={...current,kernel:'64',version:checkerVersion('64')};
  assert.deepEqual(await put(latest),{count:1});
  assert.deepEqual((await get('64')).entries,current.entries);
  await put({...latest,version:checkerVersion('63')},409);
});

test('the private cache neither satisfies the publication report nor appears in public results',async t=>{
  const {call,cookie,id,put,data}=await workspace(t);
  await put();
  const submission={draftId:id,revision:1,python:fixturePython(source())};
  await call(cookie,'publications','POST',submission,422);
  const proofStats={version:checkerVersion('53'),sourceHash:hash(source()),axioms:1,theorems:1,
    confirmed:1,stamps:['1.3'],complete:true};
  const {publication}=await call(cookie,'publications','POST',{...submission,proofStats},201);
  const published=await call(null,'publications/'+publication.id);
  assert.ok(!JSON.stringify(published).includes(data.entries[0][0]));
  assert.equal(published.publication.raw,source());
  await call(cookie,'publications/'+publication.id+'/confirmations','GET',undefined,404);
});

test('rejects stale hashes, unsupported checkers and malformed or unrelated proof data',async t=>{
  const {call,cookie,data,path,get,put}=await workspace(t);
  await put();
  await get('56',1,400);
  await call(cookie,path+'?kernel=60','GET',undefined,400);
  await call(cookie,path,'POST',data,405);
  await put({...data,sourceHash:hash(source()+' ')},409);
  await put({...data,version:checkerVersion('59')},409);
  await put({...data,kernel:'../60'},400);
  await put({...data,format:2},422);
  await put({...data,entries:[...data.entries,...data.entries]},422);
  for (const change of [
    entry=>entry[0]='x',
    (_,v)=>v.parents={},
    (_,v)=>v.uses.pop(),
    (_,v)=>v.uses[0][1][2]='Formulators R(), a',
    (_,v)=>v.uses[0][1][0]=0,
    (_,v,r)=>r.rows[0].status='error',
    (_,v,r)=>r.rows[0].extra='forged',
    (_,v,r)=>r.rows[0].inheritedUses=['Parent.4'],
    (_,v,r)=>r.rows[2].checkedSteps=[['eval','text']],
    (_,v,r)=>r.rows[2].publicationSteps=[['apply','X',[{evil:1}],[]]],
    (_,v,r)=>r.rows.pop(),
    (_,v,r)=>r.commands[0][1]='Theorem R(a)',
    (_,v,r)=>r.commands[1][0]='999',
    (_,v,r)=>r.code[2]='import os',
    (_,v,r)=>r.code[2]='proof_5.conclude(eval("x"))',
    (_,v,r)=>r.code[2]='theory_2 = ada.argument(theory, theme="fitch")',
    (_,v,r)=>r.code=[]
  ]) {
    const entry=confirmation();
    change(entry,entry[1],entry[1].receipt);
    await put({...data,entries:[entry]},422);
  }
  assert.deepEqual((await get()).entries,data.entries);
});

test('new revisions retire old results and a stale write cannot race a draft save',async t=>{
  const {call,cookie,id,data,db,get,put}=await workspace(t);
  await put();
  await call(cookie,'drafts/'+id,'PUT',{revision:1,title,raw:source()+'\n# edit'});
  await put(data,409);
  await get('60',1,409);
  assert.deepEqual((await get('60',2)).entries,[]);
  const batch=db.batch;
  db.batch=statements=>{
    db.prepare('UPDATE drafts SET revision=revision+1 WHERE id=?').bind(id).run();
    return batch(statements);
  };
  await put({...data,revision:2,sourceHash:hash(source()+'\n# edit')},409);
  assert.equal(db.prepare('SELECT count(*) AS n FROM draft_confirmations').first('n'),0);
  assert.deepEqual((await get('60',3)).entries,[]);
});

test('a changed checker, corrupted payload, or mismatched saved bytes gives no confirmation',async t=>{
  const {db,get,put}=await workspace(t);
  await put();
  db.prepare("UPDATE draft_confirmations SET version='old'").run();
  assert.deepEqual((await get()).entries,[]);
  await put();
  db.prepare("UPDATE draft_confirmations SET payload=replace(payload,'Q(a)','R(a)')").run();
  assert.deepEqual((await get()).entries,[]);
  await put();
  db.prepare("UPDATE draft_confirmations SET source_hash='bad'").run();
  assert.deepEqual((await get()).entries,[]);
});

test('multi-megabyte receipts round-trip, detect missing blocks and clean up on replacement and deletion',async t=>{
  const count=2700;
  const {db,id,data,get,put}=await workspace(t,source(count));
  const entries=Array.from({length:count},(_,i)=>confirmation(i));
  const large={...data,entries};
  assert.ok(Buffer.byteLength(JSON.stringify(large))>2_000_000);
  const parts=()=>db.prepare('SELECT count(*) AS n FROM workspace_source_parts').first('n');
  assert.deepEqual(await put(large),{count});
  assert.ok(parts()>1);
  assert.deepEqual((await get()).entries,entries);
  db.prepare('DELETE FROM workspace_source_parts WHERE part=1').run();
  assert.deepEqual((await get()).entries,[]);
  await put();
  assert.equal(parts(),0);
  await put(large);
  db.prepare('DELETE FROM drafts WHERE id=?').bind(id).run();
  assert.equal(parts(),0);
});
