import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const model = {trainedAt:'2026-12-27T10:00:00Z', proofs:2, editions:1, strategies:1, paired:0, pairs:[]};
const account = {owner:'A',revision:null,model:null};
const guest = {owner:null,revision:null,model:null};
const tick = () => new Promise(resolve=>setImmediate(resolve));

async function page(behavior={}) {
  const nodes = {};
  function get(key) {
    if (!nodes[key]) nodes[key] = {
      addEventListener(name,handler){this[name]=handler},
      focus(){},toggleAttribute(){},removeAttribute(){},
      tBodies:[{replaceChildren(){}}]
    };
    return nodes[key];
  }
  const calls = {trained:0, saves:[], loaded:0};
  const ctx = {AbortController,addEventListener(){},document:{getElementById:get},adaMilo:{},
    adaMiloTrain:{async fitCatalogue(progress,signal){
      calls.trained++;
      return behavior.fit?.(signal) || model;
    }},
    adaMiloStorage:{
      subscribe(fn){calls.notify=fn},
      async load(){calls.loaded++;return behavior.load?.() || account},
      async save(snapshot,value) {
        calls.saves.push([snapshot,value]);
        return behavior.save?.(snapshot,value) || {...snapshot,model:value,revision:'next'};
      }
    }};
  ctx.window=ctx;
  runInNewContext(read('public/assets/milo-page.js'),ctx);
  await tick();
  return {el:key=>get('milo'+key),calls};
}

test('a transient account save failure keeps the model for retry without another training pass', async()=>{
  let offline = true;
  const {el,calls}=await page({save(){if(offline)throw Error('Temporarily unavailable')}});
  await el('Train').click();
  assert.equal(el('Retry').textContent,'Retry saving');
  assert.equal(el('Retry').hidden,false);
  assert.equal(el('Clear').hidden,true);
  offline=false;
  await el('Retry').click();
  assert.equal(calls.trained,1);
  assert.deepEqual(calls.saves,[[account,model],[account,model]]);
  assert.equal(el('Retry').hidden,true);
  assert.match(el('Notice').textContent,/saved to your ADA account/);
  assert.match(el('RemoveScope').textContent,/all devices/);
});

test('an unreadable account does not start training in anonymous mode',async()=>{
  let offline = true;
  const {el,calls}=await page({load(){if(offline)throw Error('Connection interrupted')}});
  assert.equal(el('Train').disabled,true);
  assert.equal(el('Retry').textContent,'Retry loading');
  offline=false;
  await el('Retry').click();
  assert.equal(el('Train').disabled,false);
  assert.equal(calls.trained,0);
  assert.match(el('Location').textContent,/account stores/);
});

test('a rejected stale revision refreshes the view with an explanation and never resubmits',async()=>{
  let state=account;
  const {el,calls}=await page({load:()=>state,save(){
    state=guest;
    throw Object.assign(Error('Conflict'),{status:409});
  }});
  await el('Train').click();
  assert.match(el('Notice').textContent,/changed/);
  assert.equal(el('Retry').hidden,true);
  assert.equal(el('SignIn').hidden,false);
  assert.match(el('Location').textContent,/stays in this browser/);
  assert.equal(calls.saves.length,1);
  assert.equal(calls.loaded,2);
});

test('a session change before training completes prevents an upload to either account',async()=>{
  const done=Promise.withResolvers();
  let state=account;
  const {el,calls}=await page({load:()=>state,fit:()=>done.promise});
  const job=el('Train').click();
  state={...account,owner:'B',model,revision:'B1'};
  calls.notify();
  done.resolve(model);
  await job;
  assert.equal(calls.saves.length,0);
  assert.match(el('Notice').textContent,/did not save/);
  assert.equal(el('Train').textContent,'Retrain Milo');
});

test('cancelling a training run never replaces the previous model',async()=>{
  const done=Promise.withResolvers();
  const {el,calls}=await page({load:()=>({...account,model,revision:'v1'}),fit:()=>done.promise});
  const job=el('Train').click();
  el('Cancel').click();
  done.resolve(model);
  await job;
  assert.equal(calls.saves.length,0);
  assert.equal(el('Train').textContent,'Retrain Milo');
  assert.match(el('Notice').textContent,/cancelled/);
});

test('the editor ignores late model loads and clears suggestions on sign-out',async()=>{
  const first=Promise.withResolvers();
  let load=()=>first.promise,notify;
  const ctx={window:{addEventListener(){}},refreshMiloPicker(){},miloEnabled:()=>true,
    adaMiloStorage:{load:()=>load(),subscribe(fn){notify=fn}}};
  runInNewContext(read('tools/editor_milo.js'),ctx);
  load=async()=>({...account,model});
  await notify();
  first.resolve({...account,owner:'Old',model:{trainedAt:'old'}});
  await tick();
  assert.equal(ctx.currentMilo(),model);
  load=async()=>guest;
  const next=notify();
  assert.equal(ctx.currentMilo(),null);
  await next;
  assert.equal(ctx.miloReady(),false);
});

test('only completed sign-ins notify other tabs and no account data is broadcast',async()=>{
  const messages=[],events=[];
  const ctx={location:{protocol:'https:'},window:{dispatchEvent:e=>events.push(e.type)},Event,
    BroadcastChannel:class {
      constructor(name){this.name=name}
      postMessage(message){messages.push([this.name,message])}
      close(){}
    },
    fetch:async (path,options)=>Response.json(path==='/api/google'&&!JSON.parse(options.body).username
      ? {needsUsername:true} : {user:{id:'private'}})};
  runInNewContext(read('public/assets/cloud-editor.js'),ctx);
  const {api}=ctx.window.ADACloud;
  await api('session');
  await api('google','POST',{credential:'example'});
  assert.equal(messages.length,0);
  for(const route of ['login','register','google'])await api(route,'POST',{username:'sample'});
  assert.deepEqual(events,Array(3).fill('ada:signed-in'));
  assert.deepEqual(messages,Array(3).fill(['ada-library-session','signed-in']));
});
