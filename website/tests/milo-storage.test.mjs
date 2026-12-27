import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const scripts = ['milo','milo-storage'].map(name =>
  readFileSync(new URL('../public/assets/'+name+'.js',import.meta.url),'utf8'));
const plain = value => JSON.parse(JSON.stringify(value));
const guest = {owner:null, revision:null, model:null};
function model(day=1) {
  return {version:1, trainedAt:new Date(Date.UTC(2026,0,day)).toISOString(), editions:1,
    proofs:1, strategies:1, skipped:0, failed:0, paired:0, pairs:[], validation:null,
    rows:[['Rule matching',1,Array.from({length:16},() => [1,0,0,0]),[]]]};
}

// A write only takes effect at transaction completion. Simulate a quota
// abort after the put request to check that old models survive failed saves.
function stores() {
  const local = new Map(), db = new Map();
  const state = {
    local, db,
    localStorage:{
      getItem(k) { if (state.blocked) throw Error(); return local.get(k) ?? null; },
      setItem(k,v) { if (state.full || state.blocked) throw Error(); local.set(k,v); },
      removeItem(k) { if (state.blocked) throw Error(); local.delete(k); },
    },
    indexedDB:{open() {
      if (state.disabled) throw Error();
      const open = {result:{close(){}, createObjectStore(){}, transaction() {
        const tx = {objectStore:() => ({
          get:k=>({result:db.get(k)}),
          put:(v,k)=>{tx.write=()=>db.set(k,structuredClone(v));return {};},
          delete:k=>{tx.write=()=>db.delete(k);return {};},
        })};
        queueMicrotask(() => {
          if (tx.write && state.abort) return tx.onabort({type:'abort'});
          tx.write?.();
          tx.oncomplete({type:'complete'});
        });
        return tx;
      }}};
      queueMicrotask(() => { open.onupgradeneeded(); open.onsuccess(); });
      return open;
    }},
  };
  return state;
}

function tab(state=stores(), getResponse=()=>Response.json(guest), overrides={}) {
  const events = new EventTarget(), requests = [];
  const ctx = {
    location:new URL('https://lab.example/milo.html'),
    addEventListener:events.addEventListener.bind(events),
    removeEventListener:events.removeEventListener.bind(events),
    localStorage:state.localStorage, indexedDB:state.indexedDB,
    fetch:async (url,opts) => {
      requests.push({url,...opts});
      return getResponse(opts);
    },
    ...overrides,
  };
  for (const code of scripts) runInNewContext(code,ctx);
  return {storage:ctx.adaMiloStorage, key:ctx.adaMilo.key, events, requests, state};
}

test('Account updates carry only the explicit model and the original revision',async () => {
  const state = stores(), owner = 'account-1', old = model();
  const {storage, key, requests} = tab(state,({method}) => Response.json(
    method==='GET' ? {owner,revision:null,model:null}
                   : {owner,revision:method==='PUT'?'rev2':null}));
  state.local.set(key,JSON.stringify(old));
  state.db.set(key,old);
  const snapshot = await storage.load();
  assert.deepEqual(plain(snapshot),{owner,revision:null,model:null,location:'account'});
  assert.equal(requests.length,1);
  const next = model(2), {signal} = new AbortController();
  next.theorems = {edges:1,proofs:1,editions:1,validation:null,
    rows:[['abcdef0123456789',1,Array.from({length:22},()=>[0,1,0,0])]]};
  const saved = await storage.save(snapshot,next,signal);
  assert.deepEqual(plain(saved),{owner,revision:'rev2',model:next,location:'account'});
  assert.deepEqual(plain(await storage.remove(saved)),plain(snapshot));
  assert.deepEqual(requests.map(r=>r.method),['GET','PUT','DELETE']);
  for (const r of requests) {
    assert.equal(r.url,'/api/milo');
    assert.equal(r.credentials,'same-origin');
    assert.equal(r.cache,'no-store');
  }
  assert.equal(requests[1].signal,signal);
  assert.deepEqual(JSON.parse(requests[1].body),{owner,revision:null,model:next});
  assert.deepEqual(JSON.parse(requests[2].body),{owner,revision:'rev2'});
  assert.deepEqual([...state.local],[[key,JSON.stringify(old)]]);
  assert.deepEqual([...state.db],[[key,old]]);
});

test('Sign-out, stale revisions and failed account writes never become guest writes',async () => {
  for (const status of [401,409,503]) {
    const {storage,state,requests} = tab(stores(),({method})=>method==='GET'
      ? Response.json({owner:'A',revision:'v1',model:model()}) : new Response(null,{status}));
    const snapshot = await storage.load();
    assert.deepEqual(plain(snapshot.model),model());
    await assert.rejects(storage.save(snapshot,model(2)),{status});
    await assert.rejects(storage.remove(snapshot),{status});
    assert.equal(state.local.size+state.db.size,0);
    assert.equal(requests.length,3);
  }
  const {storage,state} = tab(stores(),()=>{throw Error('offline');});
  await assert.rejects(storage.load(),/reach the Lab/);
  await assert.rejects(storage.save({owner:'A',revision:null},model()),/reach the Lab/);
  assert.equal(state.local.size+state.db.size,0);
});

test('Malformed, oversized, private and cancelled data never reach the server',async () => {
  const {storage,requests} = tab();
  const snapshot = {owner:'A',revision:'v1'};
  for (const m of [{...model(),proofs:99},{...model(),privateProof:'secret'},
      {...model(),validation:{size:1,hits:1,baseline:1,source:'secret'}},
      {...model(),extra:'x'.repeat(1500000)}]) {
    await assert.rejects(storage.save(snapshot,m),/invalid|large/);
  }
  await assert.rejects(storage.save(snapshot,model(),AbortSignal.abort()),{name:'AbortError'});
  assert.equal(requests.length,0);
});

test('Invalid account responses cannot fall back to a local guest model',async () => {
  for (const answer of [new Response('<html>'),Response.json({...guest,revision:'stale'}),
      Response.json({owner:'A',revision:'v1',model:{...model(),proofs:0}})]) {
    const {storage,state,key} = tab(stores(),()=>answer);
    state.local.set(key,JSON.stringify(model()));
    await assert.rejects(storage.load(),/invalid/);
  }
});

test('Guest models round-trip through the legacy key and survive account changes',async () => {
  let session = guest;
  const {storage,state,key,requests} = tab(stores(),()=>Response.json(session));
  state.local.set(key,JSON.stringify(model()));
  const first = await storage.load();
  assert.equal(first.location,'browser');
  assert.deepEqual(plain(first.model),model());
  const next = await storage.save(first,model(2));
  assert.deepEqual(JSON.parse(state.local.get(key)),model(2));
  await assert.rejects(storage.save(first,model(3)),{status:409});
  await assert.rejects(storage.remove(first),{status:409});
  session = {owner:'B',revision:null,model:null};
  assert.equal((await storage.load()).model,null);
  await assert.rejects(storage.save(next,model(4)),{status:409});
  assert.ok(requests.every(r=>r.method==='GET'&&!r.body));
  session = guest;
  assert.deepEqual(plain(await storage.remove(next)),{...guest,location:'none'});
  assert.equal(state.local.size+state.db.size,0);
});

test('Quota fallback commits before removing stale local data and survives retraining',async () => {
  const {storage,state,key} = tab();
  state.local.set(key,JSON.stringify(model()));
  const first = await storage.load();
  state.full = state.abort = true;
  await assert.rejects(storage.save(first,model(2)),/space/);
  assert.deepEqual(JSON.parse(state.local.get(key)),model());
  state.abort = false;
  const second = await storage.save(first,model(2));
  assert.equal(state.local.size,0);
  assert.deepEqual(plain(await tab(state).storage.load()),plain(second));
  state.full = false;
  const third = await storage.save(second,model(3));
  assert.deepEqual(plain((await tab(state).storage.load()).model),model(3));
  await storage.remove(third);
  assert.equal(state.db.size+state.local.size,0);
  assert.equal((await tab(state).storage.load()).model,null);
});

test('Clearing while localStorage is blocked cannot resurrect a previous model',async () => {
  const {storage,state,key} = tab();
  state.local.set(key,JSON.stringify(model()));
  state.blocked = true;
  const saved = await storage.save(await storage.load(),model(2));
  assert.deepEqual(plain((await storage.load()).model),model(2));
  await storage.remove(saved);
  state.blocked = false;
  const fresh = tab(state).storage;
  assert.equal((await fresh.load()).model,null);
  await fresh.save(await fresh.load(),model(3));
  assert.deepEqual(plain((await fresh.load()).model),model(3));
});

test('Static previews and standalone files work without a session service',async () => {
  for (const [location,reply] of [
    ['file:///editor.html',()=>{throw Error();}],
    ['http://localhost/',()=>new Response(null,{status:404})],
    ['http://127.0.0.1/',()=>new Response('<html>',{headers:{'Content-Type':'text/html'}})],
    ['http://localhost/',()=>{throw Error();}],
  ]) {
    const {storage,state,requests} = tab(stores(),reply,{location:new URL(location)});
    state.disabled = true;
    await storage.save(await storage.load(),model());
    assert.deepEqual(plain((await storage.load()).model),model());
    if (location.startsWith('file:')) assert.equal(requests.length,0);
    state.blocked = true;
    await assert.rejects(storage.save(await storage.load(),model()),/space/);
  }
});

test('Other tabs receive invalidations without model contents and can unsubscribe',async () => {
  const channels = new Set(), sent = [];
  class BroadcastChannel {
    constructor(name) { this.name=name; channels.add(this); }
    postMessage(value) {
      sent.push(value);
      for (const c of channels) if (c!==this&&c.name===this.name) c.onmessage?.({data:value});
    }
    close() { channels.delete(this); }
  }
  const shared = stores(), writer = tab(shared,undefined,{BroadcastChannel});
  const reader = tab(shared,undefined,{BroadcastChannel});
  let calls = 0;
  const unsubscribe = reader.storage.subscribe(()=>calls++);
  await writer.storage.save(await writer.storage.load(),model());
  assert.equal(calls,1);
  assert.deepEqual(sent,['changed']);
  reader.events.dispatchEvent(new Event('ada:signed-out'));
  new BroadcastChannel('ada-library-session').postMessage('signed-in');
  assert.equal(calls,3);
  unsubscribe();
  await writer.storage.remove(await writer.storage.load());
  reader.events.dispatchEvent(new Event('ada:signed-out'));
  assert.equal(calls,3);
});
