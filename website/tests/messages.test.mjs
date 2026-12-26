import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {makeEnv} from './backend-env.mjs';
import worker from '../worker/index.mjs';

const origin='https://lab.example', nonce=()=>crypto.randomUUID();
const question=(body='Could someone help me understand this step?')=>({body,nonce:nonce()});

function fixture(t,{enabled=true}={}) {
  const env=makeEnv(), db=env.DB;
  t.after(()=>db.close());
  function visitor(username) {
    const id=nonce(), token=crypto.randomUUID().replaceAll('-','').repeat(2);
    db.prepare('INSERT INTO accounts VALUES(?,?,?, ?,1,?)').bind(id,username,'','',new Date().toISOString()).run();
    db.prepare('INSERT INTO sessions VALUES(?,?,?)')
      .bind(createHash('sha256').update(token).digest('hex'),id,Math.floor(Date.now()/1000)+600).run();
    return {id,username,cookie:'__Host-ada='+token};
  }
  const ada=visitor('zurabjanelidze'), ann=visitor('ann'), bob=visitor('bob');
  // makeEnv runs migrations on an empty database. Only this fixture opts
  // into assigning an account created afterwards.
  if (enabled) db.prepare('INSERT INTO ada_inbox VALUES(1,?)').bind(ada.id).run();
  async function call(user,path='',data,expected=200,override={}) {
    const res=await worker.fetch(new Request(origin+'/api/messages'+path,{
      method:data?'POST':'GET',
      headers:{Origin:origin,'Content-Type':'application/json',Cookie:user?.cookie||''},
      ...(data?{body:JSON.stringify(data)}:{}),...override
    }), env);
    assert.match(res.headers.get('Cache-Control'),/private, no-store/);
    const result=await res.json();
    assert.equal(res.status,expected,result.error || JSON.stringify(result).slice(0,100));
    return result;
  }
  return {db,ada,ann,bob,call,visitor};
}

test('migration pins the existing identity exactly once and later registration cannot claim it',async t=>{
  const fresh=new DatabaseSync(':memory:');
  t.after(()=>fresh.close());
  const migration=name=>readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8');
  fresh.exec(migration('0001_library'));
  fresh.exec("INSERT INTO accounts VALUES('owner1','zurabjanelidze','x','x',1,'now')");
  fresh.exec(migration('0012_ada_messages'));
  fresh.exec("UPDATE accounts SET username='renamed' WHERE id='owner1'");
  fresh.exec("INSERT INTO accounts VALUES('owner2','zurabjanelidze','x','x',1,'now')");
  assert.equal(fresh.prepare('SELECT owner FROM ada_inbox').get().owner,'owner1');
  const {db,call,ada,ann}=fixture(t,{enabled:false});
  await call(ada,'?summary=1',null,503);
  await call(ann,'',question(),503);
  assert.equal(db.prepare('SELECT count(*) AS total FROM ada_messages').first('total'),0);
});

test('private two-way support shows the right unread badge and acknowledges only viewed messages',async t=>{
  const {call,ada,ann,bob}=fixture(t);
  const text='Proof: ∀x ∈ A\n<em>literal text</em> 😊';
  const start=await call(ann,'',{...question(text),expectedUserId:ann.id},201);
  const path='/'+start.threadId;
  const inbox=await call(ada);
  assert.equal(inbox.owner,true);
  assert.equal(inbox.unread,1);
  assert.equal(inbox.latestId,start.id);
  assert.equal(inbox.latestThreadId,start.threadId);
  assert.equal(inbox.threads[0].username,'ann');
  assert.equal(inbox.threads[0].subject,text);
  assert.equal(inbox.threads[0].preview,text);
  const detail=await call(ada,path);
  assert.equal(detail.thread.lastId,start.id);
  assert.equal(detail.thread.unread,1);
  assert.equal(detail.messages[0].fromOwner,false);
  assert.equal(detail.messages[0].body,text);
  assert.equal((await call(ada,'?summary=1')).unread,1,'opening a conversation is not an acknowledgement');
  const more=await call(ann,path,question('Another line.'),201);
  await call(ada,path+'/read',{lastId:start.id,expectedUserId:ada.id});
  await call(ada,path+'/read',{lastId:start.id});
  const second=await call(ada,'?summary=1');
  assert.equal(second.unread,1);
  assert.equal(second.latestId,more.id);
  assert.equal((await call(ada)).threads[0].unread,1);
  assert.equal((await call(ann)).unread,0);
  const answer=await call(ada,path,question('Check the preceding assumption.'),201);
  const badge=await call(ann,'?summary=1');
  assert.equal(badge.owner,false);
  assert.equal(badge.latestThreadId,start.threadId);
  assert.equal(badge.latestId,answer.id);
  assert.equal(badge.unread,1);
  assert.ok(!('threads' in badge));
  const exchange=await call(ann,path);
  assert.deepEqual(exchange.messages.map(m=>m.fromOwner),[false,false,true]);
  assert.deepEqual(exchange.messages.map(m=>m.id),[start.id,more.id,answer.id]);
  assert.equal(exchange.thread.unread,1);
  await call(ann,path+'/read',{lastId:answer.id});
  assert.equal((await call(ann)).unread,0);
  assert.equal((await call(ada)).unread,1,'only a recipient can acknowledge their messages');
  await call(ada,path+'/read',{lastId:answer.id});
  assert.equal((await call(ada,'?summary=1')).latestThreadId,null);
  assert.equal((await call(bob)).unread,0);
  assert.equal((await call(bob)).threads.length,0);
});

test('private endpoints enforce authentication, origin, recipient, account and conversation boundaries',async t=>{
  const {call,ada,ann,bob}=fixture(t);
  assert.deepEqual(await call(null,'?summary=1'),{user:null,unread:0});
  await call(null,'',null,401);
  await call(null,'',question(),401);
  await call(ann,'',question(),403,{headers:{Cookie:ann.cookie,Origin:'https://others.example','Content-Type':'application/json'}});
  await call(ann,'',question(),415,{headers:{Cookie:ann.cookie,Origin:origin,'Content-Type':'text/plain'}});
  await call(ann,'',question(),405,{method:'PUT'});
  await call(ann,'',{...question(),expectedUserId:bob.id},409);
  await call(ann,'',{...question(),recipient:bob.id},400);
  await call(ann,'',{...question(),fromOwner:true},400);
  const one=await call(ann,'',question(),201);
  const two=await call(bob,'',question(),201);
  const path='/'+one.threadId;
  await call(bob,path,null,404);
  await call(bob,path,question(),404);
  await call(ann,'?before='+two.id,null,404);
  await call(bob,path+'/read',{lastId:one.id},404);
  await call(ada,path+'/read',{lastId:two.id},404);
  await call(ada,path+'/read',{lastId:one.id,expectedUserId:ann.id},409);
  await call(ada,path,{...question(),expectedUserId:ann.id},409);
  const reply=await call(ada,path,question(),201);
  await call(ann,'/'+reply.id,question(),404);
  await call(ann,'/'+reply.id,null,404);
  assert.equal((await call(ada)).unread,2);
  assert.deepEqual((await call(bob)).threads.map(x=>x.id),[two.threadId]);
  assert.deepEqual((await call(ann)).threads.map(x=>x.id),[one.threadId]);
});

test('concurrent retries run once and a nonce cannot be reused for a different message or thread',async t=>{
  const {db,call,ada,ann,bob}=fixture(t);
  const data=question();
  const item=await call(ann,'',data,201);
  assert.deepEqual(await call(ann,'',data),item);
  await call(ann,'',{...data,body:'changed'},409);
  await call(ann,'/'+item.id,data,409);
  const other=await call(bob,'',data,201);
  assert.notEqual(item.id,other.id);
  const answer=question('A reply.');
  const result=await Promise.all([call(ada,'/'+item.id,answer,201),call(ada,'/'+item.id,answer)]);
  assert.deepEqual(result[0],result[1]);
  await call(ada,'/'+other.id,answer,409);
  assert.equal(db.prepare('SELECT count(*) AS total FROM ada_messages').first('total'),3);
  assert.equal((await call(ann)).unread,1);
});

test('messages enforce size, content, nonce format, rate and total conversation length',async t=>{
  const {db,call,ann,ada}=fixture(t);
  for(const data of [question('   '),question('a'.repeat(2001)),question('x\x00'),question('\ud800'),question(false),
    {body:'missing nonce'}, {...question(),nonce:'invalid'}]) {
    await call(ann,'',data,400);
  }
  const first=await call(ann,'',question('x'.repeat(2000)),201);
  for(let i=1;i<12;i++) await call(ann,'',question(),201);
  await call(ann,'',question(),429);
  const insert=db.prepare(`INSERT INTO ada_messages(id,thread_id,sender,recipient,nonce,body,created_at)
    VALUES(?,?,?,?,?,'placeholder','now')`);
  for(let i=1;i<199;i++) insert.bind(nonce(),first.threadId,ann.id,ada.id,nonce()).run();
  const last=question('last one');
  const saved=await call(ada,'/'+first.id,last,201);
  assert.deepEqual(await call(ada,'/'+first.id,last),saved);
  await call(ann,'/'+first.id,question(),409);
  assert.equal((await call(ann,'/'+first.id)).messages.length,200);
});

test('owner can test delivery, and thread cursors order by last activity even within one millisecond',async t=>{
  const {call,ada}=fixture(t);
  const ids=[];
  for(let i=0;i<33;i++) ids.push((await call(ada,'',question('Example '+i),201)).threadId);
  const last=await call(ada,'/'+ids[0],question('Latest reply'),201);
  const page=await call(ada);
  assert.equal(page.unread,34);
  assert.equal(page.threads.length,30);
  assert.equal(page.threads[0].id,ids[0]);
  assert.equal(page.threads[0].lastId,last.id);
  assert.equal(page.threads[0].preview,'Latest reply');
  const next=await call(ada,'?before='+page.next);
  assert.equal(next.next,null);
  assert.deepEqual([...page.threads,...next.threads].map(t=>t.id),[ids[0],...ids.slice(1).reverse()]);
  const detail=await call(ada,'/'+ids[0]);
  assert.deepEqual(detail.messages.map(m=>m.fromOwner),[false,true]);
  await call(ada,'/'+ids[0]+'/read',{lastId:last.id});
  assert.equal((await call(ada,'?summary=1')).unread,32);
});
