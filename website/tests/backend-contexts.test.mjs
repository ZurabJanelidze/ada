import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';

const script = readFileSync(new URL('../public/assets/contexts.js',import.meta.url),'utf8');
const hash = text => createHash('sha256').update(text).digest('hex');
const version = hash('current checker');
const parent = {inherited:true,publicationId:'logic',source:'Theory 1 (Logic).\n',alias:'Base'};
const child = {inherited:true,publicationId:'sets',source:'Theory 2 (Sets).\n',alias:'Sets'};
const plan = {planHash:hash('plan'),gzip:gzipSync('{"test":true}').toString('base64')};
const record = {
  id:'sets',title:'Sets',manuscriptHash:hash(child.source),boolean:false,
  ancestors:['logic'],ancestorBodies:[{manuscriptHash:hash(parent.source),boolean:false}],
  version,provenance:'library',sourceHash:hash('raw'),...plan,contextHash:hash(plan.gzip)
};
const result = length => [{...plan,length}];

function browser(lookup=()=>null) {
  const requests = [];
  const page = {
    location:{protocol:'https:'},adaCheckerVersion:version,crypto,TextEncoder,AbortController,
    setTimeout,clearTimeout,
    async fetch(url,options) {
      requests.push({url,options});
      const context = await lookup(url,options);
      return {ok:!!context,json:async()=>({context})};
    }
  };
  page.window = page;
  runInNewContext(script,page);
  const {resolve,remember} = page.adaContexts;
  return {page,requests,remember,resolve:async(...args)=>structuredClone(await resolve(...args))};
}

test('browser keeps verified editions by ordered sources, IDs, Boolean mode and checker build',async()=>{
  const {page,requests,remember,resolve} = browser();
  page.indexedDB = {open(){throw Error('No storage in private mode');}};
  await remember([parent],false,plan);
  await remember([parent,child],false,plan);
  const changed = {...parent,source:parent.source.replace('\n','\r\n'),alias:'AnotherName'};
  assert.deepEqual(await resolve([changed,child],false),result(2));
  assert.deepEqual(await resolve([parent,{...child,python:true}],false),result(1));
  assert.deepEqual(requests,[]);
  assert.deepEqual(await resolve([parent,{...child,publicationId:'new-edition'}],false),result(1));
  assert.deepEqual(await resolve([{...parent,source:'edited'},child],false),[]);
  assert.deepEqual(await resolve([child,parent],false),[]);
  assert.deepEqual(await resolve([parent],true),[]);
  page.adaCheckerVersion = hash('updated checker');
  assert.deepEqual(await resolve([parent],false),[]);
});

test('resolver fetches only public edition IDs or normalized body digests, never document data',async()=>{
  const {requests,resolve} = browser(()=>record);
  assert.deepEqual(await resolve([parent,child],false),result(2));
  assert.deepEqual(await resolve([parent,child],false),result(2));
  assert.equal(requests.length,1);
  assert.equal(requests[0].url,'/api/contexts/sets');
  assert.equal(requests[0].options.body,undefined);
  assert.equal(requests[0].options.credentials,'omit');
  assert.equal(requests[0].options.redirect,'error');
  const legacy = {...child,publicationId:undefined,source:'\uFEFF'+child.source.replace('\n','\r\n')};
  assert.deepEqual(await resolve([parent,legacy],false),result(2));
  assert.equal(requests[1].url,'/api/contexts?hash='+hash(child.source));
  assert.deepEqual(await resolve([parent,legacy],false),result(2));
  assert.equal(requests.length,3,'body-only matches must still be unambiguous');
});

test('untrusted metadata, mismatched lineage, stale or corrupted snapshots fall back to source',async()=>{
  for (const change of [{id:'other'},{provenance:'publisher'},{version:'old'},{ancestors:['wrong']},
    {ancestorBodies:[{manuscriptHash:hash('changed'),boolean:false}]},{boolean:true},
    {manuscriptHash:hash('changed')},{planHash:'invalid'},{gzip:plan.gzip+'AAAA'}]) {
    const {resolve} = browser(url=>url.endsWith('/sets')?{...record,...change}:null);
    assert.deepEqual(await resolve([parent,child],false),[],JSON.stringify(change));
  }
  const {resolve,requests} = browser(()=>record);
  for (const change of [{python:true},{inherited:false},{inherited:undefined},{branch:'1'},
    {publicationId:'not/an/id'},{source:null}]) {
    assert.deepEqual(await resolve([{...parent,...change,context:plan},child],false),[]);
  }
  assert.deepEqual(requests,[]);
});

test('unavailable, aborted and stalled requests leave verification free to continue',async()=>{
  const offline = browser(()=>{throw Error('offline');});
  await offline.remember([parent],false,plan);
  assert.deepEqual(await offline.resolve([parent,child],false),result(1));
  const {page,resolve,requests} = browser(()=>new Promise(()=>{}));
  const controller = new AbortController();
  const pending = resolve([parent],false,{signal:controller.signal});
  controller.abort();
  assert.deepEqual(await pending,[]);
  assert.deepEqual(requests,[]);
  page.setTimeout = fn=>setTimeout(fn,50);
  assert.deepEqual(await resolve([parent],false),[]);
  assert.equal(requests[0].options.signal.aborted,true);
});

test('publication snapshots stay on the selected kernel and checker build',async()=>{
  const {page,remember,resolve}=browser();
  page.adaCheckerVersions={'53':version,'54':version,'55':version,'57':version,'58':version,'59':version,'60':version,'61':version,'62':version,'63':version,'64':version};
  page.location.protocol='file:';
  await remember([parent],false,plan);
  assert.deepEqual(await resolve([parent],false),result(1));
  assert.deepEqual(await resolve([parent],false,{kernel:'54'}),[]);
  assert.deepEqual(await resolve([parent],false,{kernel:'55'}),[]);
  await remember([parent],false,{...plan,kernel:'54'},{kernel:'55'});
  await remember([parent],false,plan,{kernel:'55'});
  await remember([parent],false,{...plan,kernel:'55',version:hash('stale')},{kernel:'55'});
  assert.deepEqual(await resolve([parent],false,{kernel:'55'}),[]);
  await remember([parent],false,{...plan,kernel:'55'},{kernel:'55',sessionOnly:true});
  assert.deepEqual(await resolve([parent],false,{kernel:'55'}),[{...plan,kernel:'55',length:1}]);
  assert.deepEqual(await resolve([parent],false,{kernel:'55',forPython:true}),[]);
  await remember([parent],false,{...plan,kernel:'55'},{kernel:'57'});
  assert.deepEqual(await resolve([parent],false,{kernel:'57'}),[]);
  await remember([parent],false,{...plan,kernel:'57'},{kernel:'57'});
  assert.deepEqual(await resolve([parent],false,{kernel:'57',forPython:true}),[{...plan,kernel:'57',length:1}]);
  assert.deepEqual(await resolve([parent],false,{kernel:'55',forPython:true}),[]);
  await remember([parent],false,{...plan,kernel:'54'},{kernel:'54'});
  assert.deepEqual(await resolve([parent],false,{kernel:'54',forPython:true}),[{...plan,kernel:'54',length:1}]);
  page.adaCheckerVersions['54']=hash('newer build');
  assert.deepEqual(await resolve([parent],false,{kernel:'54'}),[]);
  assert.deepEqual(await resolve([parent],false,{kernel:54}),[]);
  assert.deepEqual(await resolve([parent],false),result(1));
  await remember([parent],false,{...plan,kernel:'57'},{kernel:'58'});
  assert.deepEqual(await resolve([parent],false,{kernel:'58'}),[]);
  await remember([parent],false,{...plan,kernel:'58'},{kernel:'58'});
  assert.deepEqual(await resolve([parent],false,{kernel:'58',forPython:true}),[{...plan,kernel:'58',length:1}]);
  await remember([parent],false,{...plan,kernel:'58'},{kernel:'59'});
  assert.deepEqual(await resolve([parent],false,{kernel:'59'}),[]);
  await remember([parent],false,{...plan,kernel:'59'},{kernel:'59'});
  assert.deepEqual(await resolve([parent],false,{kernel:'59',forPython:true}),[{...plan,kernel:'59',length:1}]);
  await remember([parent],false,{...plan,kernel:'59'},{kernel:'60'});
  assert.deepEqual(await resolve([parent],false,{kernel:'60'}),[]);
  await remember([parent],false,{...plan,kernel:'60'},{kernel:'60'});
  assert.deepEqual(await resolve([parent],false,{kernel:'60',forPython:true}),[{...plan,kernel:'60',length:1}]);
  await remember([parent],false,{...plan,kernel:'60'},{kernel:'61'});
  assert.deepEqual(await resolve([parent],false,{kernel:'61'}),[]);
  await remember([parent],false,{...plan,kernel:'61'},{kernel:'61'});
  assert.deepEqual(await resolve([parent],false,{kernel:'61',forPython:true}),[{...plan,kernel:'61',length:1}]);
  await remember([parent],false,{...plan,kernel:'61'},{kernel:'62'});
  assert.deepEqual(await resolve([parent],false,{kernel:'62'}),[]);
  await remember([parent],false,{...plan,kernel:'62'},{kernel:'62'});
  assert.deepEqual(await resolve([parent],false,{kernel:'62',forPython:true}),[{...plan,kernel:'62',length:1}]);
  await remember([parent],false,{...plan,kernel:'62'},{kernel:'63'});
  assert.deepEqual(await resolve([parent],false,{kernel:'63'}),[]);
  await remember([parent],false,{...plan,kernel:'63'},{kernel:'63'});
  assert.deepEqual(await resolve([parent],false,{kernel:'63',forPython:true}),[{...plan,kernel:'63',length:1}]);
  await remember([parent],false,{...plan,kernel:'63'},{kernel:'64'});
  assert.deepEqual(await resolve([parent],false,{kernel:'64'}),[]);
  await remember([parent],false,{...plan,kernel:'64'},{kernel:'64'});
  assert.deepEqual(await resolve([parent],false,{kernel:'64',forPython:true}),[{...plan,kernel:'64',length:1}]);
});

test('unmarked network contexts are legacy only, even if the digest matches',async()=>{
  let active=record;
  const {page,resolve}=browser(()=>active);
  page.adaCheckerVersions={'53':version,'54':version,'55':version,'57':version,'58':version,'59':version,'60':version,'61':version,'62':version,'63':version,'64':version};
  const get=kernel=>resolve([parent,child],false,{kernel,forPython:true});
  assert.deepEqual(await get('55'),[]);
  active={...record,kernel:'54'};
  assert.deepEqual(await get('55'),[]);
  assert.deepEqual(await get('53'),[]);
  assert.deepEqual(await get('54'),[{...plan,kernel:'54',length:2}]);
  active={...record,kernel:'55'};
  assert.deepEqual(await get('55'),[{...plan,kernel:'55',length:2}]);
  assert.deepEqual(await get('57'),[]);
  active={...record,kernel:'57'};
  assert.deepEqual(await get('57'),[{...plan,kernel:'57',length:2}]);
  assert.deepEqual(await get('58'),[]);
  active={...record,kernel:'58'};
  assert.deepEqual(await get('58'),[{...plan,kernel:'58',length:2}]);
  assert.deepEqual(await get('59'),[]);
  active={...record,kernel:'59'};
  assert.deepEqual(await get('59'),[{...plan,kernel:'59',length:2}]);
  assert.deepEqual(await get('60'),[]);
  active={...record,kernel:'60'};
  assert.deepEqual(await get('60'),[{...plan,kernel:'60',length:2}]);
  assert.deepEqual(await get('61'),[]);
  active={...record,kernel:'61'};
  assert.deepEqual(await get('61'),[{...plan,kernel:'61',length:2}]);
  assert.deepEqual(await get('62'),[]);
  active={...record,kernel:'62'};
  assert.deepEqual(await get('62'),[{...plan,kernel:'62',length:2}]);
  assert.deepEqual(await get('63'),[]);
  active={...record,kernel:'63'};
  assert.deepEqual(await get('63'),[{...plan,kernel:'63',length:2}]);
  assert.deepEqual(await get('64'),[]);
  active={...record,kernel:'64'};
  assert.deepEqual(await get('64'),[{...plan,kernel:'64',length:2}]);
  assert.deepEqual(await get('62'),[{...plan,kernel:'62',length:2}]);
  assert.deepEqual(await get('61'),[{...plan,kernel:'61',length:2}]);
});

test('a changed conjunction grammar invalidates the saved proof context, a changed writer does not',async()=>{
  const {remember,resolve} = browser();
  const modern = {...parent,displays:{writer:'leo',groupedConjunction:true}};
  await remember([modern],false,plan);
  assert.deepEqual(await resolve([parent],false),[]);
  assert.deepEqual(await resolve([{...modern,displays:{writer:'ada',groupedConjunction:true}}],false),result(1));
});
