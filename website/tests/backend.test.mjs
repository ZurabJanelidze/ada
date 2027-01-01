import checker from '../worker/checker.json' with { type: 'json' };
import { createHash } from 'node:crypto';
const report = (raw, counts={})=>({version:checker.version,sourceHash:createHash('sha256').update(raw).digest('hex'),
  axioms:0,theorems:0,confirmed:0,stamps:[],complete:true,...counts});
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import worker, {generatedSourceHash} from '../worker/index.mjs';
import { manuscriptDeclarations, proofFingerprint, publicationProofKeys } from '../worker/declarations.mjs';
import { fixtureImports, fixturePython, makeEnv } from './backend-env.mjs';

const origin = 'https://library.example';
const credentials = { username: 'Ada-Researcher', password: 'paper and pencil' };
const manuscript = 'Theory 7 (Finite lattices).\n# Section (Ordering):\nFormulators 7.1. P().\n';
// A minimal upload, independent of any archived edition or download.
const logicSource = 'Theory 1 (Logic).\nFormulators 1.1. Q().\n';

function client(t) {
  const env = makeEnv();
  t.after(() => env.DB.close());
  const call = async (path, { method, data, cookie, headers } = {}) => {
    const request = new Request(origin + '/api/' + path, {
      method: method || (data ? 'POST' : 'GET'),
      headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie || '', ...headers },
      body: data && JSON.stringify(data)
    });
    const response = await worker.fetch(request, env);
    const result = await response.json();
    assert.match(response.headers.get('cache-control'), /no-store/);
    const setCookie = response.headers.get('Set-Cookie');
    return { ...result, status: response.status, setCookie, cookie: setCookie?.split(';')[0] };
  };
  const register = async (username = credentials.username) => {
    const res = await call('register', { data: { ...credentials, username } });
    assert.equal(res.status, 201, res.error);
    return res.cookie;
  };
  const save = async (cookie, raw = manuscript, title = 'Finite lattices') => {
    const result = await call('drafts', { cookie, data: { raw, title } });
    assert.equal(result.status, 201, result.error);
    return result.draft;
  };
  const publish = (cookie, draft, extra = {}) => call('publications', {
    cookie, data: { draftId: draft.id, revision: draft.revision, summary: 'Order theory',
      proofStats: report(draft.raw), python: fixturePython(draft.raw), ...extra }
  });
  const remove = (cookie,id,ids) => call('publications/'+id, {
    cookie,method:'DELETE',data:ids ? {scope:'all',ids} : {scope:'version',ids:[id]}
  });
  return { call, register, save, publish, remove, env };
}

test('registration, password storage, origin checks, session invalidation and throttling', async t => {
  const { call, env } = client(t);
  assert.equal((await call('session')).user, null);
  assert.equal((await call('drafts')).status, 401);
  assert.equal((await call('register', { data: credentials, headers: { Origin: 'https://other.example' } })).status, 403);
  assert.equal((await call('register', { data: credentials, headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await call('register', { data: { ...credentials, password: 'short' } })).status, 400);
  const account = await call('register', { data: credentials });
  assert.equal(account.status, 201);
  assert.match(account.setCookie, /^__Host-ada=[a-f0-9]{64}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
  assert.equal(account.user.username, 'ada-researcher');
  assert.deepEqual(Object.keys(account.user).sort(), ['id', 'username']);
  const row = env.DB.prepare('SELECT * FROM accounts').first();
  assert.equal(row.verifier.length, 64);
  assert.equal(JSON.stringify(row).includes(credentials.password), false);
  assert.equal(account.cookie.includes(env.DB.prepare('SELECT digest FROM sessions').first().digest), false);
  assert.equal((await call('register', { data: { ...credentials, username: 'ada-researcher' } })).status, 409);
  assert.deepEqual((await call('session', account)).user, account.user);
  assert.equal((await call('logout', { cookie: account.cookie, data: {} })).status, 200);
  assert.equal((await call('session', account)).user, null);
  const signed = await call('login', { data: credentials });
  assert.equal(signed.status, 200);
  assert.deepEqual(signed.user, account.user);
  assert.notEqual(signed.cookie, account.cookie);
  env.DB.prepare('UPDATE sessions SET expires_at=0').run();
  assert.equal((await call('session', signed)).user, null);
  const wrong = await call('login', { data: { ...credentials, password: 'a different phrase' } });
  assert.equal(wrong.status, 401);
  assert.equal((await call('login', { data: { ...credentials, username: 'someone-else' } })).error, wrong.error);
  let attempt;
  for (let i = 0; i < 12; i++) attempt = await call('login', { data: { ...credentials, username: 'someone-else' } });
  assert.equal(attempt.status, 429);
});

test('private drafts, conditional updates and immutable public editions', async t => {
  const { call, register, save, publish } = client(t);
  const cookie = await register(), other = await register('another_author');
  const draft = await save(cookie);
  assert.equal(draft.revision, 1);
  const path = 'drafts/' + draft.id;
  assert.deepEqual((await call(path, { cookie })).draft, draft);
  assert.equal((await call('drafts', { cookie })).drafts[0].raw, undefined);
  assert.deepEqual((await call('drafts', { cookie: other })).drafts, []);
  assert.equal((await call(path, { cookie: other })).status, 404);
  assert.equal((await call(path, { method: 'PUT', data: draft, cookie: other })).status, 404);
  assert.equal((await publish(other, draft)).status, 404);
  assert.equal((await call('publications/' + draft.id)).status, 404);
  const first = await publish(cookie, draft, { author: 'counterfeit', parents: ['logic'], raw: 'forged' });
  assert.equal(first.status, 201, first.error);
  assert.deepEqual(first.publication.parents, []);
  assert.equal(first.publication.author, credentials.username.toLowerCase());
  assert.equal(first.publication.version, 'v1');
  assert.equal((await publish(cookie, draft)).status, 409);
  const catalog = await call('publications');
  assert.deepEqual(catalog.publications.map(item => item.id), [first.publication.id]);
  assert.equal(catalog.publications.some(x => 'draftId' in x || 'raw' in x || 'draft_id' in x), false);
  const updated = await call(path, { cookie, method: 'PUT', data: { ...draft, raw: manuscript + '# Revision\n' } });
  assert.equal(updated.draft.revision, 2);
  assert.equal((await call(path, { cookie, method: 'PUT', data: draft })).status, 409);
  assert.equal((await publish(cookie, draft)).status, 409);
  const next = await publish(cookie, updated.draft);
  assert.equal(next.publication.version, 'v2');
  assert.notEqual(next.publication.id, first.publication.id);
  assert.equal((await call('publications/' + first.publication.id)).publication.raw, manuscript);
  assert.equal((await call('publications/' + next.publication.id)).publication.raw, updated.draft.raw);
  assert.equal((await call('drafts', { cookie, data: { title: 'Oversized', raw: 'λ'.repeat(900001) } })).status, 413);
});

test('the saved cover supplies the publication metadata and history follows the draft', async t => {
  const { call, register, save, publish } = client(t);
  const cookie = await register();
  const cover = (title, abstract) => '// @cover v1 ' + JSON.stringify({ title, abstract }) + '\n' + manuscript;
  const abstract = 'Order and equality.\n\n' + 'A complete paragraph. '.repeat(70).trim();
  const draft = await save(cookie, cover('Order I', abstract));
  const first = (await publish(cookie, draft, { summary:'wrong', title:'wrong' })).publication;
  assert.equal(first.title, 'Order I');
  assert.equal(first.summary, abstract);
  const other = await save(cookie, cover('Order I', 'Separate project'));
  const separate=(await publish(cookie, other)).publication;
  const { draft: revised } = await call('drafts/' + draft.id, {
    cookie, method:'PUT', data:{...draft, raw:cover('Order II', '')}
  });
  const second = (await publish(cookie, revised)).publication;
  assert.equal(second.title, 'Order II');
  assert.equal(second.summary, '');
  const index = await call('publications');
  assert.deepEqual(index.publications.map(x=>x.id).sort(),[separate.id,second.id].sort());
  assert(index.publications.every(x=>x.latestId===x.id));
  const all = await call('publications?history=1');
  assert.equal(all.publications.length,3);
  assert.equal(all.publications.find(x=>x.id===first.id).latestId,second.id);
  assert(!JSON.stringify(all).includes(draft.id));
  for (const item of [first,second]) {
    const { publication:p } = await call('publications/' + item.id);
    assert.deepEqual(p.editions, [second,first].map(({id,title,version,publishedAt})=>({id,title,version,publishedAt,adaGenerated:false})));
    assert.equal(p.raw, item===first ? draft.raw : revised.raw);
    assert.equal(p.summary, item.summary);
    assert(!JSON.stringify(p).includes(draft.id));
  }
});

test('either private draft continues a single history and a stale publish cannot take the next edition', async t => {
  const { call, register, save, publish } = client(t);
  const cookie = await register();
  const options = data => call('publication-options', {cookie, data:{title:'Ordinals',...data}});
  const update = async draft => (await call('drafts/'+draft.id, {
    cookie, method:'PUT', data:{...draft,raw:draft.raw+'# Updated\n'}
  })).draft;
  const a = await save(cookie, manuscript, 'Ordinals');
  const first = (await publish(cookie, a, {continueFrom:null})).publication;
  const {draft:b} = await call('drafts', {cookie, data:{
    title:'Renamed theory', raw:manuscript+'# New draft\n', sourcePublicationId:first.id
  }});
  const preview = await options({title:'Renamed theory', draftId:b.id});
  assert.equal(preview.linked, null);
  assert.equal(preview.suggestedId, first.id);
  assert.deepEqual(preview.choices, [{id:first.id, title:'Ordinals', version:'v1',adaGenerated:false}]);
  assert.equal((await call('drafts/'+b.id+'/cover',{cookie})).publication.id, first.id);
  const second = (await publish(cookie,b,{continueFrom:first.id})).publication;
  assert.equal(second.version,'v2');
  for (const draft of [a,b]) {
    const view = await options({draftId:draft.id});
    assert.deepEqual(view.linked,{id:second.id, title:b.title, version:'v2',adaGenerated:false});
    assert.equal(view.choices.length,1);
    assert.equal((await call('drafts/'+draft.id+'/cover',{cookie})).publication.id,second.id);
  }
  const reopened = await options({title:'Another name',sourcePublicationId:first.id});
  assert.equal(reopened.suggestedId,second.id);
  const a2 = await update(a), b2 = await update(b);
  assert.equal((await publish(cookie,a2,{continueFrom:null})).status,409);
  assert.equal((await publish(cookie,a2,{continueFrom:first.id})).status,409);
  const third = (await publish(cookie,a2,{continueFrom:second.id})).publication;
  assert.equal(third.version,'v3');
  assert.equal((await publish(cookie,b2,{continueFrom:second.id})).status,409);
  const fourth = (await publish(cookie,b2)).publication; // an older client reopening the second draft
  assert.equal(fourth.version,'v4');
  const map = await call('publications?map=1');
  assert.deepEqual(map.publications.map(p=>p.id),[fourth.id]);
  assert.deepEqual(map.aliases,{[first.id]:fourth.id,[second.id]:fourth.id,[third.id]:fourth.id});
  for (const [p,draft] of [[first,a],[second,b],[third,a2],[fourth,b2]]) {
    const item = (await call('publications/'+p.id)).publication;
    assert.equal(item.raw,draft.raw);
    assert.equal(item.latestId,fourth.id);
    assert.deepEqual(item.editions.map(x=>x.id),[fourth.id,third.id,second.id,first.id]);
    assert(!JSON.stringify(item).includes(draft.id));
  }
});

test('version suggestions respect cover changes, ownership, explicit separate histories and ambiguous titles', async t => {
  const { call, register, save, publish } = client(t);
  const cookie = await register(), other = await register('other-author');
  const draft = await save(cookie);
  const first = (await publish(cookie,draft)).publication;
  const title = 'Clássical logic';
  const edited = await call('publications/'+first.id+'/cover',{cookie,method:'PUT',data:{cover:{title},coverRevision:0}});
  assert.equal(edited.status,200,edited.error);
  const options = (cookie,extra={}) => call('publication-options', {cookie,data:{title:'  CLA\u0301SSICAL   LOGIC ',...extra}});
  assert.equal((await options(null)).status,401);
  assert.equal((await options(other,{draftId:draft.id})).status,404);
  assert.equal((await options(cookie)).suggestedId,first.id);
  assert.deepEqual((await options(other,{sourcePublicationId:first.id})).choices,[]);
  const foreign = (await call('drafts',{cookie:other,data:{title,raw:manuscript,sourcePublicationId:first.id}})).draft;
  assert.equal((await options(other,{draftId:foreign.id})).suggestedId,null);
  assert.equal((await call('drafts/'+foreign.id+'/cover',{cookie:other})).publication,null);
  assert.equal((await publish(other,foreign,{continueFrom:first.id})).status,409);
  assert.equal((await publish(other,foreign)).publication.version,'v1');
  const independent = await save(cookie,manuscript,title);
  const separate = (await publish(cookie,independent,{continueFrom:null})).publication;
  assert.equal(separate.version,'v1');
  const review = await options(cookie);
  assert.equal(review.suggestedId,null);
  assert.equal(review.choices.length,2);
  assert.equal((await options(cookie,{sourcePublicationId:first.id})).suggestedId,first.id);
  const changed = (await call('drafts/'+draft.id,{method:'PUT',cookie,data:draft})).draft;
  assert.equal((await publish(cookie,changed,{continueFrom:separate.id})).status,409);
  const imported = await save(cookie,manuscript,title);
  const next = (await publish(cookie,imported,{continueFrom:separate.id})).publication;
  assert.equal(next.version,'v2');
  assert.equal((await options(cookie,{draftId:independent.id})).linked.id,next.id);
  assert.equal((await options(cookie,{draftId:draft.id})).linked.id,first.id);
});

function encoded(list, gzip = false) {
  const data = gzip ? { gzip: gzipSync(JSON.stringify(list)).toString('base64') } : list;
  return '// @imports ' + JSON.stringify(data) + '\n' + manuscript;
}

function asImport(item, alias) {
  const dependencies = fixtureImports(item.raw);
  const source = item.raw.replace(/^(?:\/\/ @[^\n]*\n)+/, '');
  return [...dependencies, { alias, source, publicationId: item.id, title: item.title, filename: alias + '.ada',
    inherited: true, parents: dependencies.map(dep => dep.alias) }];
}

test('Publish binds the checker, report and Python ZIP to the selected kernel without retagging old editions', async t=>{
  const {call,register,save,publish,env:{DB}}=client(t);
  const cookie=await register();
  const draft=await save(cookie);
  const first=(await publish(cookie,draft)).publication;
  const read=id=>DB.prepare(`SELECT p.proof_stats,a.checker_version,a.payload_hash
    FROM publications p JOIN publication_python a ON a.publication_id=p.id WHERE p.id=?`).bind(id).first();
  const original=read(first.id);
  assert.equal(JSON.parse(original.proof_stats).kernel,undefined);
  assert.equal(first.kernel,'53');
  assert.equal(original.checker_version,checker.kernels['53']);
  let current=draft;
  for (const kernel of ['55','54','53','57','58','59','60','61','62','63','64','65']){
    current=(await call('drafts/'+current.id,{cookie,method:'PUT',
      data:{...current,raw:current.raw+'# Revision '+kernel+'\n'}})).draft;
    const version=checker.kernels[kernel];
    const result=await publish(cookie,current,{proofStats:report(current.raw,{kernel,version}),
      python:{...fixturePython(current.raw),kernel}});
    assert.equal(result.status,201,result.error);
    const saved=read(result.publication.id);
    assert.equal(saved.checker_version,version);
    assert.equal(JSON.parse(saved.proof_stats).kernel,kernel);
    assert.equal(result.publication.kernel,kernel);
    assert.equal(result.publication.proofStats.version,version);
    assert.deepEqual(read(first.id),original);
  }
  const history=(await call('publications?history=1')).publications;
  assert.deepEqual(Object.fromEntries(history.map(p=>[p.version,p.kernel])),
    {v1:'53',v2:'55',v3:'54',v4:'53',v5:'57',v6:'58',v7:'59',v8:'60',v9:'61',v10:'62',v11:'63',v12:'64',v13:'65'});
  assert.deepEqual((await call('publications/'+first.id)).publication.proofStats,first.proofStats);
});

test('mixed checker and Python kernels cannot consume an edition',async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register(),draft=await save(cookie);
  const kernels=['55','57','58','59','60','61','62','63','64','65'];
  for (const [i,kernel] of kernels.entries()) {
    if (!i) continue;
    const previous=kernels[i-1];
    for (const [checkerKernel,pythonKernel] of [[previous,kernel],[kernel,previous]]) {
      const res=await publish(cookie,draft,{
        proofStats:report(draft.raw,{kernel,version:checker.kernels[checkerKernel]}),
        python:{...fixturePython(draft.raw),kernel:pythonKernel}});
      assert.equal(res.status,422,[kernel,checkerKernel,pythonKernel].join('/'));
    }
  }
  assert.deepEqual((await call('publications?history=1')).publications,[]);
  assert.equal((await publish(cookie,draft)).publication.version,'v1');
});

test('an invalid checker or Python kernel cannot consume an edition',async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register(),draft=await save(cookie);
  const current=checker.kernels['55'];
  for (const [proof,python] of [
    [{kernel:'54',version:current},{kernel:'54'}],
    [{kernel:'55'},{kernel:'55'}],
    [{version:current},{}],
    [{kernel:'55',version:current},{kernel:'54'}],
    [{kernel:'55',version:current},{}],
    [{kernel:'53'},{}],[{},{kernel:'53'}],
    ...['56','__proto__',53,null,false,{},['53']].map(kernel=>[{kernel},{kernel}]),
    [{kernel:'55',version:current},{kernel:'55',source:'untrusted runtime'}]
  ]) {
    const res=await publish(cookie,draft,{proofStats:report(draft.raw,proof),
      python:{...fixturePython(draft.raw),...python}});
    assert.equal(res.status,422,JSON.stringify(proof));
  }
  assert.deepEqual((await call('publications?history=1')).publications,[]);
  assert.equal((await publish(cookie,draft)).publication.version,'v1');
});

test('missing or executable Python payloads keep the draft private without consuming an edition', async t => {
  const {call, register, save, publish} = client(t);
  const cookie = await register(), draft = await save(cookie);
  const injected = fixturePython(draft.raw);
  injected.bodies[0] = injected.bodies[0].replace('theories =', 'import os\ntheories =');
  for (const python of [undefined, injected]) {
    const result = await publish(cookie, draft, {python});
    assert.equal(result.status, 422, result.error);
    assert.deepEqual((await call('publications?history=1')).publications, []);
    assert.deepEqual((await call('drafts/' + draft.id, {cookie})).draft, draft);
  }
  const result = await publish(cookie, draft);
  assert.equal(result.status, 201, result.error);
  assert.equal(result.publication.version, 'v1');
});

test('the catalogue starts empty and retired editions cannot enter new publications', async t => {
  const { call, register, save, publish, env } = client(t);
  const cookie = await register();
  assert.deepEqual((await call('publications')).publications, []);
  for (const path of ['theories/logic.html', 'data/logic.js', 'downloads/Logic_v11.ada',
    'downloads/Logic_v11.pdf', 'downloads/Logic_v11.zip']) {
    assert.equal((await env.ASSETS.fetch(origin + '/' + path)).status, 404, path);
  }
  const [valid] = asImport({ id: 'logic', title: 'Logic', raw: logicSource }, 'Logic');
  for (const id of ['logic', 'logic-v105', 'universe', 'category', 'form']) {
    assert.equal((await call('publications/' + id)).status, 404);
    // A missing edition cannot be recovered by title, by a valid body with the
    // wrong edition ID, or by an unpinned, no-longer-published snapshot.
    const retired = { ...valid, source: 'Theory 9 (' + id + ').\n', title: id, publicationId: id };
    for (const item of [retired, { ...valid, publicationId: id }, { ...retired, publicationId: undefined }]) {
      const draft = await save(cookie, encoded([item], true));
      assert.equal((await publish(cookie, draft)).status, 422, id);
      assert.deepEqual((await call('drafts/' + draft.id, { cookie })).draft, draft);
    }
  }
  assert.deepEqual((await call('publications')).publications, []);
});

test('an author can publish Logic and others can inherit the account edition with pinned ancestry', async t => {
  const { call, register, save, publish } = client(t);
  const owner = await register(), cookie = await register('another_author');
  const draft = await save(owner, logicSource, 'Logic');
  assert.deepEqual((await call('publications')).publications, []);
  const result = await publish(owner, draft);
  assert.equal(result.status, 201, result.error);
  const id = result.publication.id;
  assert.notEqual(id, 'logic');
  const logic = (await call('publications/' + id)).publication;
  assert.equal(logic.title, 'Logic');
  assert.equal(logic.author, credentials.username.toLowerCase());
  assert.equal(logic.version, 'v1');
  assert.ok(!logic.builtin);
  assert.equal(logic.raw, logicSource);
  assert.deepEqual(logic.ancestors, []);
  assert.deepEqual((await call('publications')).publications.map(p => p.id), [id]);
  assert.equal((await call('publications/logic')).status, 404);
  const [pinned] = asImport(logic, 'Logic');
  const submit = async (list, gzip = true) => publish(cookie, await save(cookie, encoded(list, gzip)));
  // Even the same manuscript cannot be pinned to the former built-in ID.
  assert.equal((await submit([{ ...pinned, publicationId: 'logic' }])).status, 422);
  const inferred = await submit([{ ...pinned, publicationId: undefined }], false);
  assert.equal(inferred.status, 201, inferred.error);
  assert.deepEqual(inferred.publication.parents, [id]);
  const first = await submit([pinned]);
  assert.equal(first.status, 201, first.error);
  assert.equal(first.publication.author, 'another_author');
  assert.deepEqual(first.publication.parents, [id]);
  const item = (await call('publications/' + first.publication.id)).publication;
  const list = asImport(item, 'Parent');
  list[0].alias = 'BaseLogic';
  list[1].parents = ['BaseLogic'];
  const next = await submit(list);
  assert.equal(next.status, 201, next.error);
  assert.deepEqual(next.publication.parents, [item.id]);
  assert.deepEqual(next.publication.ancestors, [id, item.id]);
  list[1].parents = [];
  assert.equal((await submit(list)).status, 422);
  list[1].parents = ['BaseLogic'];
  list[0].publicationId = 'logic-v105';
  assert.equal((await submit(list)).status, 422);
});

test('a diamond can bind an earlier prerequisite to an explicit edition of the same series', async t => {
  const {call,register,save,publish}=client(t);
  const owner=await register(), guest=await register('guest');
  const edition=async (title,raw,continueFrom=null)=>{
    const res=await publish(owner,await save(owner,raw,title),{continueFrom});
    assert.equal(res.status,201,res.error);
    return {...res.publication,raw};
  };
  const first=await edition('Logic',logicSource);
  const second=await edition('Logic',logicSource+'// New edition\n',first.id);
  const namesake=await edition('Logic',second.raw);
  const other=await edition('Other','Theory 2 (Other).\nFormulators 2.1. T().\n');
  const [old]=asImport(first,'Logic'), [current]=asImport(second,'Logic'), [shared]=asImport(other,'Other');
  const left=await edition('Left',encoded([old,shared]).replace(manuscript,'Theory 3 (Left).\n'));
  const right=await edition('Right',encoded([current]).replace(manuscript,'Theory 4 (Right).\n'));
  const pinned=asImport(left,'Left').at(-1), sibling=asImport(right,'Right').at(-1);
  const bound={...pinned,boundAncestors:[first.id,other.id]};
  const submit=async items=>publish(guest,await save(guest,encoded(items,true)));
  const accepted=await submit([current,shared,bound,sibling]);
  assert.equal(accepted.status,201,accepted.error);
  assert.deepEqual(accepted.publication.ancestors,[second.id,other.id,left.id,right.id]);
  assert.deepEqual(accepted.publication.parents,[left.id,right.id]);
  const parent=(await call('publications/'+left.id)).publication;
  assert.deepEqual(parent.ancestors,[first.id,other.id]);
  assert.equal(parent.raw,left.raw);
  // A descendant can import the resulting graph with the same binding.
  const combined=(await call('publications/'+accepted.publication.id)).publication;
  const descendant=await submit(asImport(combined,'Combined'));
  assert.equal(descendant.status,201,descendant.error);
  assert.deepEqual(descendant.publication.parents,[combined.id]);
  for (const invalid of [
    [current,shared,pinned], // implicit change
    [old,shared,bound], // no change
    [asImport(namesake,'Logic')[0],shared,bound], // identical text and title, unrelated history
    [current,shared,{...bound,publicationId:undefined}],
    [current,shared,{...bound,source:bound.source+'// Modified\n'}],
    [current,shared,{...bound,parents:['Other','Logic']}],
    [current,shared,{...bound,parents:['Logic','Logic']}],
    [current,shared,{...bound,parents:['Unknown','Other']}],
    [current,shared,{...bound,parents:['Logic']}],
    [current,shared,{...bound,parents:['Logic','Other','Unknown']}],
    ...[null,{},first.id,[],[first.id],[first.id,other.id,second.id],[first.id,first.id],
      [other.id,first.id],['unknown',other.id],[null,other.id]].map(boundAncestors=>
      [current,shared,{...bound,boundAncestors}])
  ]) {
    const result=await submit(invalid);
    assert.equal(result.status,422,JSON.stringify(invalid.at(-1)));
  }
});

test('only public source snapshots can be inherited across accounts', async t => {
  const { call, register, save, publish } = client(t);
  const owner = await register(), guest = await register('guest');
  const draft = await save(owner);
  const item = { alias: 'Finite', title: 'Finite lattices', source: manuscript, inherited: true, filename: 'finite.ada' };
  const submit = async (list, gzip = false) => publish(guest, await save(guest, encoded(list, gzip)));
  assert.equal((await submit([item])).status, 422);
  assert.equal((await submit([{ ...item, publicationId: draft.id }])).status, 422);
  const parent = (await publish(owner, draft)).publication;
  const pinned = { ...item, publicationId: parent.id };
  assert.equal((await submit([{ ...pinned, source: manuscript + 'Private change' }])).status, 422);
  assert.equal((await submit([{ ...pinned, publicationId: 'logic' }])).status, 422);
  assert.equal((await submit([{ ...pinned, inherited: false }])).status, 422);
  assert.equal((await submit([{ ...pinned, python: true }])).status, 422);
  assert.equal((await submit([{ ...pinned, parents: ['Unknown'] }])).status, 422);
  assert.equal((await submit([{ ...pinned, useBoolean: true }])).status, 422);
  const child = await submit([pinned], true);
  assert.equal(child.status, 201, child.error);
  assert.deepEqual(child.publication.parents, [parent.id]);
  const opened = (await call('publications/' + child.publication.id)).publication;
  const grandchild = await submit(asImport(opened, 'Child'), true);
  assert.equal(grandchild.status, 201, grandchild.error);
  assert.deepEqual(grandchild.publication.parents, [child.publication.id]);
  assert.deepEqual(grandchild.publication.ancestors, [parent.id, child.publication.id]);
});

test('grouped and legacy copies of the same text have distinct inherited identities',async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register(), displays={enabled:true,entries:[],groupedConjunction:true};
  const grouped='// @displays v1 '+JSON.stringify(displays)+'\n'+logicSource;
  const submit=async(raw,title)=>publish(cookie,await save(cookie,raw,title));
  const {publication:legacy}=await submit(logicSource,'Legacy');
  const {publication:current}=await submit(grouped,'Grouped');
  const hash=body=>createHash('sha256').update(body).digest('hex');
  const marked=hash('// @displays v1 {"groupedConjunction":true}\n'+logicSource);
  const fingerprint=async p=>(await call('publications/'+p.id)).publication.manuscriptHash;
  assert.equal(await fingerprint(legacy),hash(logicSource));
  assert.equal(await fingerprint(current),marked);
  const [item]=asImport({...current,raw:grouped},'Base');
  for(const invalid of [item,{...item,publicationId:legacy.id,displays},
      {...item,source:'// @displays v1 {"groupedConjunction":true}\n'+logicSource}]){
    assert.equal((await submit(encoded([invalid]),'Mismatch')).status,422);
  }
  const copy={...item,displays:{...displays,writer:'leo'}};
  const child=await submit(encoded([copy],true),'Child');
  assert.equal(child.status,201,child.error);
  assert.deepEqual(child.publication.parents,[current.id]);
  const modules=await call('publications/'+child.publication.id+'/python-imports');
  assert.deepEqual(modules.chain,[{id:current.id,manuscriptHash:marked},
    {id:child.publication.id,manuscriptHash:hash(manuscript)}]);
});

test('new publications reject the removed Boolean add-on and preserve private drafts',async t=>{
  const {call,register,save,publish,env:{DB}}=client(t);
  const cookie=await register(), draft=await save(cookie);
  const legacy=await save(cookie,'\uFEFF// @use ADA_Boolean\r\n'+manuscript);
  const rejected=async (d,extra)=>{
    const result=await publish(cookie,d,extra);
    assert.equal(result.status,422);
    assert.match(result.error,/Boolean add-on/);
  };
  await rejected(legacy);
  assert.deepEqual((await call('drafts/'+legacy.id,{cookie})).draft,legacy);
  for(const flag of [{boolean:true},{useBoolean:true}]){
    await rejected(draft,flag);
    await rejected(draft,{python:{...fixturePython(manuscript),...flag}});
  }
  assert.deepEqual((await call('publications')).publications,[]);
  const {publication}=await publish(cookie,draft,{python:{...fixturePython(manuscript),boolean:false}});
  const [item]=asImport({...publication,raw:manuscript},'Base');
  await rejected(await save(cookie,encoded([{...item,boolean:true}])));
  await rejected(await save(cookie,encoded([{...item,useBoolean:true}],true)));
  // Dropping the flag cannot make an old parent eligible for inheritance.
  DB.prepare('UPDATE publications SET use_boolean=1 WHERE id=?').bind(publication.id).run();
  assert.equal((await publish(cookie,await save(cookie,encoded([item])))).status,422);
});

test('reject malformed headers and non-theories at publication, keep drafts private', async t => {
  const { register, save, publish } = client(t);
  const cookie = await register();
  const commented = await save(cookie, '\tAn introductory comment.\n' + manuscript);
  assert.equal((await publish(cookie, commented)).status, 201);
  for (const raw of [
    'Argument 1.\nTheory 2.',
    '\tTheory 1 (Only a comment).\nArgument 1.',
    '// @imports {"gzip":"not valid"}\n' + manuscript,
    '// @imports []\n// @imports []\n' + manuscript,
    '// @proofs v1 []\n' + manuscript,
    '// @proofs v1 {}\n// @proofs v1 {}\n' + manuscript,
    manuscript + '// @proofs v1 {}\n',
    '// @use UnknownPython\n' + manuscript,
    '// @cover v1 {"author":"No title"}\n' + manuscript,
    manuscript + '\n<script>test</script>',
    manuscript + '\n\\input{external}',
    encoded([null]), encoded([{ inherited: true }])
  ]) {
    const result = await publish(cookie, await save(cookie, raw));
    assert.equal(result.status, 422, raw.slice(0, 60) + ' ' + result.error);
  }
});

test('the catalogue and map collapse editions and retain earlier pinned sources', async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register();
  let parent=await save(cookie,logicSource,'Logic');
  const origin=(await publish(cookie,parent)).publication;
  const src=(await call('publications/'+origin.id)).publication;
  const child=await save(cookie,encoded(asImport(src,'L')),'Sets');
  const sets1=(await publish(cookie,child)).publication;
  const {draft:revision}=await call('drafts/'+child.id,{cookie,method:'PUT',data:{...child,raw:child.raw+'# Version two\n'}});
  const sets2=(await publish(cookie,revision)).publication;
  let latest=origin;
  for(let i=2;i<=10;i++){
    const res=await call('drafts/'+parent.id,{cookie,method:'PUT',data:{...parent,title:'Basic Logic',raw:logicSource+'# Revision '+i+'\n'}});
    parent=res.draft;
    latest=(await publish(cookie,parent)).publication;
  }
  assert.equal(latest.version,'v10');
  for(const query of ['publications','publications?map=1']){
    const index=await call(query);
    assert.deepEqual(index.publications.map(x=>x.id).sort(),[sets2.id,latest.id].sort());
    assert.deepEqual(index.publications.find(x=>x.id===sets2.id).parents,[origin.id]);
    if(index.aliases){
      assert.equal(index.aliases[origin.id],latest.id);
      assert.equal(index.aliases[sets1.id],sets2.id);
    }
  }
  const old=(await call('publications/'+origin.id)).publication;
  assert.equal(old.raw,logicSource);
  assert.equal(old.latestId,latest.id);
  assert.equal(old.editions.length,10);
  const pinned=(await call('publications/'+sets2.id)).publication;
  assert.deepEqual(pinned.parents,[origin.id]);
  assert.deepEqual(pinned.ancestors,[origin.id]);
  assert.equal(pinned.raw,revision.raw);
});
test('deletion requires the publisher, same origin and the exact reviewed versions',async t=>{
  const {call,register,save,publish,remove}=client(t);
  const cookie=await register(), other=await register('another_author');
  const first=(await publish(cookie,await save(cookie))).publication;
  const unrelated=(await publish(cookie,await save(cookie))).publication; // Identical title and body.
  const path='publications/'+first.id;
  const request={cookie,method:'DELETE',data:{scope:'version',ids:[first.id]}};
  assert.equal((await remove(null,first.id)).status,401);
  assert.equal((await remove(other,first.id)).status,404);
  assert.equal((await remove(other,first.id,[first.id])).status,404);
  assert.equal((await call(path,{...request,headers:{Origin:'https://other.example'}})).status,403);
  assert.equal((await call(path,{...request,headers:{'Content-Type':'text/plain'}})).status,415);
  assert.equal((await call('publications',request)).status,405);
  assert.equal((await call('drafts/'+(await save(cookie)).id,request)).status,405);
  const second=(await publish(cookie,await save(cookie,manuscript,'Renamed'),{continueFrom:first.id})).publication;
  assert.equal((await remove(cookie,first.id,[first.id])).status,409,'new version since confirmation');
  for(const data of [{}, {scope:'all'}, {scope:'other',ids:[first.id]},
    {scope:'version',ids:[second.id]}, {scope:'version',ids:[first.id,second.id]},
    {scope:'all',ids:[first.id,first.id]}, {scope:'all',ids:[first.id,unrelated.id]}]){
    const denied=await call(path,{...request,data});
    assert([400,409].includes(denied.status),JSON.stringify(data));
  }
  assert.equal((await call('publications?history=1')).publications.length,3);
  const result=await remove(cookie,first.id,[first.id,second.id]);
  assert.equal(result.status,200,result.error);
  assert.deepEqual(result.deleted.sort(),[first.id,second.id].sort());
  assert.deepEqual((await call('publications?history=1')).publications.map(p=>p.id),[unrelated.id]);
  assert.equal((await remove(cookie,first.id)).status,404);
});

test('deleting an edition preserves private drafts, clears its files and never renumbers surviving editions',async t=>{
  const {call,register,save,publish,remove,env:{DB}}=client(t);
  const cookie=await register();
  const original=await save(cookie);
  const first=(await publish(cookie,original)).publication;
  const copy=async source=> (await call('drafts',{cookie,data:{
    title:'New title',raw:manuscript+'# Working copy\n',sourcePublicationId:source.id
  }})).draft;
  const revision=await copy(first);
  const second=(await publish(cookie,revision,{continueFrom:first.id})).publication;
  const privateCopy=await copy(second);
  const path='publications/'+second.id;
  assert.equal((await call(path+'/cover',{cookie,method:'PUT',data:{coverRevision:0,cover:{title:'Corrected'}}})).status,200);
  DB.prepare("INSERT INTO publication_contexts VALUES(?, 'v', 'hash', '[]', 'plan', 'digest', 0, 1, 'gzip')")
    .bind(second.id).run();
  const result=await remove(cookie,second.id);
  assert.equal(result.status,200,result.error);
  assert.deepEqual(result.deleted,[second.id]);
  for(const table of ['publication_contexts','publication_covers','publication_python','publication_python_parts']){
    assert.equal(DB.prepare('SELECT COUNT(*) AS n FROM '+table+' WHERE publication_id=?').bind(second.id).first('n'),0);
  }
  for(const url of [path,path+'/python.zip','contexts/'+second.id])assert.equal((await call(url)).status,404);
  const map=await call('publications?map=1');
  assert.deepEqual(map.publications.map(p=>p.id),[first.id]);
  assert.deepEqual(map.aliases,{});
  assert.equal((await call('publications/'+first.id)).publication.pythonReady,true);
  const options=await call('publication-options',{cookie,data:{draftId:original.id,title:original.title}});
  assert.equal(options.choices[0].nextVersion,'v3');
  const third=(await publish(cookie,revision,{continueFrom:first.id})).publication;
  assert.equal(third.version,'v3');
  assert.equal((await remove(cookie,first.id)).status,200);
  const remaining=(await call('publications/'+third.id)).publication;
  assert.equal(remaining.version,'v3');
  assert.deepEqual(remaining.editions.map(e=>e.id),[third.id]);
  assert.equal((await remove(cookie,third.id,[third.id])).status,200);
  for(const draft of [original,revision,privateCopy]){
    assert.deepEqual((await call('drafts/'+draft.id,{cookie})).draft,draft);
    assert.equal((await call('drafts/'+draft.id+'/cover',{cookie})).publication,null);
  }
  assert.deepEqual(DB.prepare('PRAGMA foreign_key_check').all().results,[]);
  assert.equal((await publish(cookie,original,{continueFrom:null})).publication.version,'v1');
});

test('historical and transitive dependencies block only the pinned editions and prevent partial deletion',async t=>{
  const {call,register,save,publish,remove}=client(t);
  const owner=await register(),other=await register('another_author');
  const base=(await publish(owner,await save(owner,logicSource,'Logic'))).publication;
  const newer=(await publish(owner,await save(owner,logicSource,'Basic Logic'),{continueFrom:base.id})).publication;
  const imports=async (item,alias)=>encoded(asImport((await call('publications/'+item.id)).publication,alias),true);
  const child=(await publish(other,await save(other,await imports(base,'Logic'),'Sets'))).publication;
  const revision=(await publish(other,await save(other,manuscript,'New sets'),{continueFrom:child.id})).publication;
  const grandchild=(await publish(owner,await save(owner,await imports(child,'Sets'),'Relations'))).publication;
  assert.deepEqual(grandchild.parents,[child.id]);
  assert.deepEqual(grandchild.ancestors,[base.id,child.id]);
  const blocked=await remove(owner,newer.id,[newer.id,base.id]);
  assert.equal(blocked.status,409);
  const pinned=await remove(other,child.id);
  assert.equal(pinned.status,409);
  assert.match(pinned.error,/Relations v1/);
  assert.equal((await remove(owner,grandchild.id)).status,200);
  const historical=await remove(owner,base.id);
  assert.equal(historical.status,409,'old Sets v1 still inherits this exact version');
  assert.match(historical.error,/Sets v1/);
  assert.equal((await remove(owner,newer.id)).status,200,'v2 was never inherited');
  assert.equal((await remove(other,revision.id,[revision.id,child.id])).status,200);
  assert.equal((await remove(owner,base.id)).status,200);
  assert.deepEqual((await call('publications?history=1')).publications,[]);
});

test('inheritance within one history protects a single version but allows deletion of the whole history',async t=>{
  const {call,register,save,publish,remove}=client(t);
  const cookie=await register();
  const base=(await publish(cookie,await save(cookie,logicSource,'Logic'))).publication;
  const parent=(await call('publications/'+base.id)).publication;
  const child=await save(cookie,encoded(asImport(parent,'Logic')),'Extended Logic');
  const extension=(await publish(cookie,child,{continueFrom:base.id})).publication;
  assert.equal(extension.version,'v2');
  assert.deepEqual(extension.parents,[base.id]);
  const blocked=await remove(cookie,base.id);
  assert.equal(blocked.status,409);
  assert.match(blocked.error,/Extended Logic v2/);
  const all=await remove(cookie,extension.id,[extension.id,base.id]);
  assert.equal(all.status,200,all.error);
  assert.deepEqual(all.deleted.sort(),[base.id,extension.id].sort());
  assert.deepEqual((await call('publications?history=1')).publications,[]);
  assert.deepEqual((await call('drafts/'+child.id,{cookie})).draft,child);
});

test('publication cannot commit a missing dependency deleted after the import check',async t=>{
  const {call,register,save,publish,remove,env:{DB}}=client(t);
  const cookie=await register();
  const base=(await publish(cookie,await save(cookie,logicSource,'Logic'))).publication;
  const parent=(await call('publications/'+base.id)).publication;
  const draft=await save(cookie,encoded(asImport(parent,'Logic')));
  // Interleave deletion immediately before the final publication and ZIP transaction.
  const commit=DB.batch;
  let deletion;
  DB.batch=async statements=>{
    DB.batch=commit;
    deletion=await remove(cookie,base.id);
    return commit(statements);
  };
  const child=await publish(cookie,draft);
  assert.equal(deletion.status,200,deletion.error);
  assert.equal(child.status,409,child.error);
  assert.equal(DB.prepare('SELECT COUNT(*) AS n FROM publication_python').first('n'),0);
  assert.deepEqual((await call('publications?history=1')).publications,[]);
  assert.deepEqual((await call('drafts/'+draft.id,{cookie})).draft,draft);
});

test('stored proof reports belong to one immutable edition and cannot claim library provenance',async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register();
  const raw='Theory 1 (L).\nTheorem 1.1. For any x we have x = x.\n'+
    'Let x be arbitrary. Let F() be such that F(x). Conclude F(x). We have shown x = x. We have shown that for any x, we have x = x. QED.\n'+
    'Lemma 1.2. Theorem 1.1.\n';
  const draft=await save(cookie,raw);
  const valid=report(raw,{theorems:2,confirmed:2,stamps:['1.1','1.2'],provenance:'library'});
  for(const invalid of [null,{...valid,confirmed:3},{...valid,stamps:['1.1','1.1']},
    {...valid,complete:false},{...valid,complete:undefined},{...valid,complete:'true'},
    {...valid,confirmed:1,stamps:['1.1']},{...valid,confirmed:0,stamps:[]},
    report(raw),{...valid,axioms:1},{...valid,theorems:1,confirmed:1,stamps:['1.1']},
    {...valid,stamps:['1.2','1.1']},{...valid,stamps:['1.1','1.3']},
    {...valid,version:'old'},{...valid,axioms:-1},{...valid,stamps:['<i>','1.2']}]){
      assert.equal((await publish(cookie,draft,{proofStats:invalid})).status,422);
  }
  assert.equal((await publish(cookie,draft,{proofStats:report(raw+'!')})).status,409);
  assert.equal((await call('publications')).publications.length,0);
  const {publication}=await publish(cookie,draft,{proofStats:valid});
  const summary=(await call('publications')).publications[0].proofStats;
  assert.deepEqual(summary,{version:checker.version,formulators:0,theoremFormulators:0,axioms:0,theorems:2,confirmed:2,provenance:'publisher'});
  const detail=(await call('publications/'+publication.id)).publication;
  const {complete,...stored}=valid;
  assert.deepEqual(detail.proofStats,{...stored,formulators:0,theoremFormulators:0,provenance:'publisher'});
});

test('only independent checks can supply a reusable context for an exact published edition',async t=>{
  const {call,register,save,publish,env:{DB}}=client(t);
  const hash=text=>createHash('sha256').update(text).digest('hex');
  const cookie=await register();
  const base=(await publish(cookie,await save(cookie))).publication;
  const imports=asImport({...base,raw:manuscript},'Base'), ancestors=[base.id];
  const raw='// @imports '+JSON.stringify(imports)+'\n// @cover v1 {"title":"Logic"}\n'+logicSource;
  const gzip=gzipSync(JSON.stringify({test:'context'})).toString('base64');
  const stats=report(raw,{provenance:'library',contextHash:hash(gzip),planHash:hash('plan')});
  const draft=await save(cookie,raw);
  const {publication}=await publish(cookie,draft,{proofStats:stats,context:{gzip}});
  const {id}=publication;
  const pinned='contexts/'+id, legacy='contexts?hash='+hash(logicSource);
  assert.equal(publication.proofStats.provenance,'publisher');
  assert.equal(publication.proofStats.contextHash,undefined);
  assert.equal((await call(pinned,{cookie,data:{gzip}})).status,405);
  assert.equal(DB.prepare('SELECT COUNT(*) AS n FROM publication_contexts').first('n'),0);
  for(const path of [pinned,legacy,'contexts/'+draft.id,'contexts?hash=invalid']){
    assert.equal((await call(path)).status,404);
  }

  // Simulate the trusted backfill writing chunks, then committing its report.
  const insert=DB.prepare(`INSERT INTO publication_contexts
    (publication_id,checker_version,source_hash,ancestors,plan_hash,payload_hash,part,parts,gzip)
    VALUES (?,?,?,?,?,?,?,2,?)`);
  const chunk=(i,text)=>insert.bind(id,stats.version,stats.sourceHash,JSON.stringify(ancestors),
    stats.planHash,stats.contextHash,i,text).run();
  chunk(1,gzip.slice(12));
  assert.equal((await call(pinned)).status,404);
  chunk(0,gzip.slice(0,12));
  assert.equal((await call(pinned)).status,404);
  const setStats=values=>DB.prepare('UPDATE publications SET proof_stats=? WHERE id=?')
    .bind(JSON.stringify({...stats,...values}),id).run();
  setStats();
  const expected={id,title:'Logic',ancestors,ancestorBodies:[{manuscriptHash:hash(manuscript),boolean:false}],
    manuscriptHash:hash(logicSource),boolean:false,
    version:checker.version,sourceHash:hash(raw),provenance:'library',
    planHash:stats.planHash,contextHash:stats.contextHash,gzip};
  for(const path of [pinned,legacy]) assert.deepEqual((await call(path)).context,expected);
  for(const path of [pinned+'?hash='+hash(logicSource),'contexts?hash='+hash(raw)]){
    assert.equal((await call(path)).status,404);
  }

  // Unpinned files cannot select between matching bodies, even if only one
  // of the publications has a context. The original ID still pins it.
  const duplicate=await publish(cookie,await save(cookie,raw));
  assert.equal(duplicate.status,201);
  assert.equal((await call(legacy)).status,404);
  assert.equal((await call('contexts/'+duplicate.publication.id)).status,404);
  assert.deepEqual((await call(pinned)).context,expected);
  for(const change of [{provenance:'publisher'},{version:'old'},{complete:false},{complete:undefined},
    {theorems:1},{sourceHash:hash('changed')},{planHash:hash('different')},{contextHash:hash('different')}]){
    setStats(change);
    assert.equal((await call(pinned)).status,404);
  }
  setStats();
  const setEdition=(text,ancestors)=>DB.prepare('UPDATE publications SET raw=?, ancestors=? WHERE id=?')
    .bind(text,JSON.stringify(ancestors),id).run();
  setEdition(raw+'# changed\n',ancestors);
  assert.equal((await call(pinned)).status,404);
  setEdition(raw,['other']);
  assert.equal((await call(pinned)).status,404);
  setEdition(raw,ancestors);
  DB.prepare('DELETE FROM publication_contexts WHERE part=1').run();
  assert.equal((await call(pinned)).status,404);
  chunk(1,'corrupt');
  assert.equal((await call(pinned)).status,404);
});

test('an incomplete update remains private and keeps the prior edition current',async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register();
  const original=await save(cookie);
  const first=(await publish(cookie,original)).publication;
  const raw='// @proofs v1 {"stamps":["7.2"]}\n'+manuscript+'Theorem 7.2. X.\n';
  const path='drafts/'+original.id;
  const {draft}=await call(path,{cookie,method:'PUT',data:{...original,raw}});
  for (const proofStats of [undefined, report(raw), report(raw,{theorems:1}), report(raw,{complete:false})]){
    const result=await publish(cookie,draft,{proofStats});
    assert.equal(result.status,422);
  }
  assert.deepEqual((await call(path,{cookie})).draft,draft);
  assert.deepEqual((await call('publications?history=1')).publications.map(p=>p.id),[first.id]);
  assert.equal((await call('publications/'+first.id)).publication.raw,original.raw);
});

test('saved proof metadata does not change inherited theory identity',async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register();
  const raw='// @cover v1 {"title":"Logic"}\n// @proofs v1 {"stamps":[]}\n'+logicSource;
  const parent=await publish(cookie,await save(cookie,raw));
  assert.equal(parent.status,201,parent.error);
  const item=(await call('publications/'+parent.publication.id)).publication;
  assert.equal(item.raw,raw);
  const child=await publish(cookie,await save(cookie,encoded(asImport(item,'Logic'),true)));
  assert.equal(child.status,201,child.error);
  assert.deepEqual(child.publication.parents,[item.id]);
});

test('server inventory uses canonical top-level claims, omitting comments and nested steps',()=>{
  const lines=[
    'Theory 5 (Example).', '// Theorem comment.', '\tTheorem 5.1. Comment.',
    'Axiom X.', 'Axiom-Definition Y.', 'Conjecture Z.',
    'Theorem 5.4. U.', 'Assume y. Conclude y. QED.',
    'Theorem-Definition 5.5. z = y.', 'Let t be arbitrary. We have shown t. QED.',
    'Lemma 5.6. X.', 'Proposition 5.7. Y.', 'Corollary 5.8. Z.',
    'Theory 6 (Next).', 'Conclusion T.', 'Conclude X.'
  ];
  assert.deepEqual(manuscriptDeclarations(lines.join('\n'),[]),{
    counts:{axioms:2,theorems:7},stamps:['5.4','5.5','5.6','5.7','5.8','6.1','6.2'],unfinished:false
  });
});

test('unfinished declarations and open proofs cannot be concealed by the report',async t=>{
  const {register,save,publish,call}=client(t);
  const cookie=await register();
  for(const tail of ['Theorem 7.2. Unfinished','Proof.\nAssume x.','Let x be arbitrary.']){
    const draft=await save(cookie,manuscript+tail);
    const result=await publish(cookie,draft);
    assert.equal(result.status,422,tail);
  }
  assert.deepEqual((await call('publications')).publications,[]);
});

test('published and catalogue formulator counts come from the local replay alone',async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register();
  const parent=(await publish(cookie,await save(cookie,logicSource,'Logic'))).publication;
  const raw=encoded(asImport((await call('publications/'+parent.id)).publication,'Logic'));
  const python=fixturePython(raw);
  python.bodies[0]+="imported_1.assume('[Q[]]')\n";
  python.bodies[1]=python.bodies[1].replace('theories =',
    "theory.assume('[Q[]][R[]][x][R[x]]')\ntheory.introduce('S[]', ('v',), 'R[v]')\ntheories =");
  const {publication}=await publish(cookie,await save(cookie,raw),{
    python,proofStats:report(raw,{formulators:500,theoremFormulators:400})
  });
  const map=(await call('publications?map=1')).publications;
  for(const entry of [publication,map.find(p=>p.id===publication.id),
                        (await call('publications/'+publication.id)).publication]){
    assert.equal(entry.proofStats.formulators,2);
    assert.equal(entry.proofStats.theoremFormulators,1);
  }
});

test('catalogue deductions come from the local replay and ignore inherited steps and supplied totals',async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register();
  const parent=(await publish(cookie,await save(cookie,logicSource,'Logic'))).publication;
  const raw=encoded(asImport((await call('publications/'+parent.id)).publication,'Logic'));
  const python=fixturePython(raw);
  python.bodies[0]+="imported_1.conclude('P')\n";
  python.bodies[1]=python.bodies[1].replace('theories =', "theory.conclude('Q')\ntheory.conclude('R')\ntheories =");
  const {publication}=await publish(cookie,await save(cookie,raw),{
    python,proofStats:report(raw,{deductions:500}),deductions:500
  });
  assert.equal(publication.deductions,2);
  const list=(await call('publications')).publications;
  assert.equal(list.find(p=>p.id===parent.id).deductions,0);
  assert.equal(list.find(p=>p.id===publication.id).deductions,2);
  assert.equal((await call('publications/'+publication.id)).publication.deductions,2);
});

test('a saved ZIP is delivered verbatim and a missing inherited body cannot be substituted',async t=>{
  const {env,call,register,save,publish}=client(t);
  const owner=await register(),other=await register('another_author');
  const draft=await save(owner,logicSource,'Logic');
  const get=id=>worker.fetch(new Request(origin+'/api/publications/'+id+'/python.zip'),env);
  assert.equal((await get(draft.id)).status,404);
  const {id}= (await publish(owner,draft)).publication;
  const url='publications/'+id;
  const parent=(await call(url)).publication;
  assert.equal(parent.pythonReady,true);
  const parts=env.DB.prepare('SELECT data FROM publication_python_parts WHERE publication_id=? ORDER BY part').bind(id).all().results;
  assert(parts.length>1);
  const actual=await get(id);
  assert.equal(actual.headers.get('Content-Type'),'application/zip');
  assert.match(actual.headers.get('Content-Disposition'),/attachment; filename="Logic_v1_Python.zip"/);
  assert.deepEqual(Buffer.from(await actual.arrayBuffer()),Buffer.from(parts.map(p=>p.data).join(''),'base64'));
  const raw=encoded(asImport(parent,'Logic'));
  const python=fixturePython(raw);
  python.bodies[0]=null;
  const child=await save(other,raw);
  assert.equal((await publish(other,child,{python})).status,422);
  assert.equal((await publish(owner,await save(owner,raw),{python})).status,422);
  const own=await publish(owner,await save(owner,raw));
  assert.equal(own.status,201,own.error);
  assert.equal((await get(own.publication.id)).status,200);
  env.DB.prepare('DELETE FROM publication_python_parts WHERE publication_id=? AND part=0').bind(id).run();
  assert.equal((await get(id)).status,404);
  assert.equal((await call(url)).publication.pythonReady,false);
  assert.equal((await get(own.publication.id)).status,200,'child ZIP must be self-contained');
});

test('a failed ZIP write rolls back the publication and edition number',async t=>{
  const {env,call,register,save,publish}=client(t);
  const owner=await register(),draft=await save(owner);
  env.DB.prepare(`CREATE TRIGGER interrupt_part BEFORE INSERT ON publication_python_parts
      WHEN NEW.part=1 BEGIN SELECT RAISE(ABORT,'test storage failure'); END`).run();
  const interrupted=await publish(owner,draft);
  assert.equal(interrupted.status,500);
  assert.equal((await call('publications?history=1')).publications.length,0);
  assert.equal(env.DB.prepare('SELECT COUNT(*) AS n FROM publication_python').first().n,0);
  env.DB.prepare('DROP TRIGGER interrupt_part').run();
  const retry=await publish(owner,draft);
  assert.equal(retry.publication.version,'v1');
});

// Exact saved units include both ordinary and theorem-definition proofs.
const generatedBody=[
  'Theory 1 (Origins).',
  'Formulators 1.1. P(), Q(), R(), S(), M(,), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem-Definition 1.4 (square). Square(x) = M(x,x).',
  'Introduce Square(x) = M(x,x). QED.',
  'Theorem 1.5 (direct). Q(a).',
  'Then Q(a). QED.'
].join('\n');
const originStats=raw=>report(raw,{axioms:2,theorems:2,confirmed:2,stamps:['1.4','1.5']});
function originRaw({context='m4xsyx.4ekh4f',codes='----cc',generated='----11',overrides={},body=generatedBody}={}) {
  const keys=['mt6jlx.1g9pwix','50amtm.18wj8k','eiu4b7.xxfjl3','w3it6x.1dzvhgx','s0ofne.47ea06','1ulmpiv.hkv2uf'];
  const edges=[[2,5],[3,5]], seal=proofFingerprint([context,keys,codes,edges]);
  const originSeal=proofFingerprint([seal,generated]);
  const record={context,keys,codes,edges,seal,generated,originSeal,...overrides};
  return '// @proofs v1 '+JSON.stringify(record)+'\n'+body;
}

test('automatic proof attribution stays on the exact published edition, including after cover corrections',async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register();
  const draft=await save(cookie,originRaw());
  assert.equal(Object.hasOwn(draft,'adaGenerated'),false);
  const result=await publish(cookie,draft,{proofStats:originStats(draft.raw)});
  assert.equal(result.status,201,result.error);
  const {id,adaGenerated}=result.publication;
  assert.equal(adaGenerated,true);
  const path='publications/'+id;
  const edit=await call(path+'/cover',{cookie,method:'PUT',data:{coverRevision:0,cover:{title:'A new title'}}});
  assert.equal(edit.publication.adaGenerated,true);
  assert.ok(edit.publication.raw.endsWith(draft.raw));
  assert.equal((await call('drafts/'+draft.id+'/cover',{cookie})).publication.adaGenerated,true);
  assert.equal((await call('drafts/'+draft.id,{cookie})).publishedOrigins,true);
  const options=await call('publication-options',{cookie,data:{draftId:draft.id,title:'A new title'}});
  assert.equal(options.linked.adaGenerated,true);
  assert.equal(options.choices[0].adaGenerated,true);
  for (const list of ['publications','publications?map=1','publications?history=1']) {
    const [published]=(await call(list)).publications;
    assert.equal(published.adaGenerated,true);
    assert.equal(published.raw,undefined);
    assert.equal(published.proofStats.sourceHash,undefined);
    assert.equal(published.ada_source_hash,undefined);
  }
  const raw=originRaw({generated:'----01'});
  const next=(await call('drafts/'+draft.id,{cookie,method:'PUT',data:{...draft,raw}})).draft;
  assert.equal((await call('drafts/'+draft.id,{cookie})).publishedOrigins,false);
  const mixed=await publish(cookie,next,{proofStats:{...originStats(raw),adaGenerated:true},adaGenerated:true});
  assert.equal(mixed.publication.adaGenerated,false,'a manual naming proof excludes the edition');
  const old=(await call(path)).publication;
  assert.equal(old.adaGenerated,true);
  assert.deepEqual(old.editions.map(e=>e.adaGenerated),[false,true]);
  assert.equal((await call('publications?map=1')).publications[0].adaGenerated,false);
});

test('publication badge counts only local proofs, regardless of the inherited edition’s badge',async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register();
  for(const parentGenerated of [false,true]){
    const raw=originRaw({generated:parentGenerated?'----11':'----01'});
    const parent=await publish(cookie,await save(cookie,raw,'Parent'),{proofStats:originStats(raw)});
    assert.equal(parent.publication.adaGenerated,parentGenerated);
    const imports=asImport({...parent.publication,raw},'Parent');
    const body='Theory 2 (Child).\nTheorem 2.1. Q(a).\nConclude by Parent.direct: Q(a). QED.';
    const {context,keys}=publicationProofKeys(body,imports),codes='-c',edges=[];
    const generated=parentGenerated?'-0':'-1',seal=proofFingerprint([context,keys,codes,edges]);
    const record={context,keys,codes,edges,seal,generated,originSeal:proofFingerprint([seal,generated])};
    const source='// @imports '+JSON.stringify(imports)+'\n// @proofs v1 '+JSON.stringify(record)+'\n'+body;
    const proofStats=report(source,{theorems:1,confirmed:1,stamps:['2.1']});
    const child=await publish(cookie,await save(cookie,source,'Child'),{proofStats});
    assert.equal(child.status,201,child.error);
    assert.equal(child.publication.adaGenerated,!parentGenerated);
    const {publication}=await call('publications/'+child.publication.id);
    assert.equal(publication.adaGenerated,!parentGenerated);
    assert.equal(publication.proofStats.theorems,1);
  }
});

test('an editor checksum alone cannot attribute missing, altered or stale proofs',async()=>{
  const raw=originRaw(),stats=originStats(raw);
  assert.equal(await generatedSourceHash(raw,stats),stats.sourceHash);
  for (const broken of [
    originRaw({generated:'----10'}),originRaw({generated:'----11-'}),originRaw({generated:'1---11'}),
    originRaw({context:'prior'}),originRaw({codes:'----rc'}),originRaw({overrides:{seal:'stale'}}),
    originRaw({overrides:{originSeal:'bad'}}),originRaw({overrides:{generated:undefined}}),
    originRaw({body:generatedBody.replace('Then Q(a)','Then S(a)')}),
    generatedBody
  ]) assert.equal(await generatedSourceHash(broken,originStats(broken)),'');
  for (const invalid of [{stamps:['1.5','1.4']},{theorems:1,confirmed:1,stamps:['1.4']},
      {theorems:0,confirmed:0,stamps:[]},{sourceHash:'0'.repeat(64)}]) {
    assert.equal(await generatedSourceHash(raw,{...stats,...invalid}),'');
  }
});

async function updateWorkflow(t,raw=originRaw()) {
  const api=client(t);
  const {register,save,publish,call}=api, cookie=await register();
  let draft=await save(cookie,raw,'Origins');
  const first=await publish(cookie,draft,{proofStats:originStats(raw)});
  assert.equal(first.status,201,first.error);
  const {id}=first.publication,path='publications/'+id;
  const inspect=async()=> (await call(path)).publication;
  const edit=async source=>{
    const r=await call('drafts/'+draft.id,{cookie,method:'PUT',data:{...draft,raw:source}});
    assert.equal(r.status,200,r.error);
    draft=r.draft;
    return r;
  };
  const review=(raw,owner=cookie)=>call(path+'/update-options',{cookie:owner,data:{raw}});
  const apply=(base,opts={},owner=cookie)=>call(path,{cookie:owner,method:'PUT',data:{
    draftId:draft.id,revision:draft.revision,expectedSourceHash:base.sourceHash,coverRevision:base.coverRevision,
    python:fixturePython(draft.raw),proofStats:originStats(draft.raw),...opts}});
  return {...api,cookie,id,path,inspect,edit,review,apply};
}

test('Update replaces the certificate and replay together only after a matching check',async t=>{
  const {raw}=loggedOrigin();
  const {id,inspect,edit,review,apply,env:{DB}}=await updateWorkflow(t,raw);
  const snapshot=()=>DB.prepare(`SELECT proof_stats,checker_version,payload_hash
    FROM publications p JOIN publication_python a ON a.publication_id=p.id WHERE p.id=?`).bind(id).first();
  const before=snapshot();
  const revised=raw+'\n# Proof revision';
  await edit(revised);
  const options=await review(revised);
  const kernel='55',version=checker.kernels[kernel],proofStats={...originStats(revised),kernel,version};
  assert.equal((await apply(options,{proofStats,python:{...fixturePython(revised),kernel:'54'}})).status,422);
  assert.deepEqual(snapshot(),before);
  const updated=await apply(options,{proofStats,python:{...fixturePython(revised),kernel}});
  assert.equal(updated.status,200,updated.error);
  const after=await inspect();
  assert.equal(after.kernel,kernel);
  assert.equal(after.proofStats.version,version);
  assert.equal(after.adaGenerated,true);
  assert.equal(snapshot().checker_version,version);
  assert.notEqual(snapshot().payload_hash,before.payload_hash);
});

test('a checker upgrade preserves published attribution without authorising an old proof report',async t=>{
  const {raw,item}=loggedOrigin();
  const {id,inspect,call,edit,review,apply,env:{DB}}=await updateWorkflow(t,raw);
  const version=createHash('sha256').update('earlier checker').digest('hex');
  const before=await inspect();
  DB.prepare("UPDATE publications SET proof_stats=json_set(proof_stats,'$.version',?) WHERE id=?")
    .bind(version,id).run();
  for (const path of ['publications','publications?map=1','publications?history=1']) {
    const entry=(await call(path)).publications.find(p=>p.id===id);
    assert.equal(entry.adaGenerated,true,path);
    assert.equal(entry.proofStats.version,version);
    assert.equal(entry.adaProofs,undefined);
  }
  const after=await inspect();
  assert.equal(after.adaGenerated,true);
  assert.equal(after.editions[0].adaGenerated,true);
  assert.deepEqual(after.adaProofs,['1.4','1.5']);
  assert.deepEqual(after.adaStrategies['1.5'],item);
  assert.deepEqual(after.proofStats,{...before.proofStats,version});
  const revised=raw+'\n# Note';
  await edit(revised);
  assert.equal((await apply(await review(revised),{proofStats:{...originStats(revised),version}})).status,422);
  assert.deepEqual(await inspect(),after);
});

test('an earlier checker preserves only individually credited proofs from a matching report',async t=>{
  const {id,inspect,call,env:{DB}}=await updateWorkflow(t,originRaw({generated:'----10'}));
  const report=JSON.parse(DB.prepare('SELECT proof_stats FROM publications WHERE id=?').bind(id).first('proof_stats'));
  report.version=createHash('sha256').update('prior build').digest('hex');
  const setReport=change=>DB.prepare('UPDATE publications SET proof_stats=? WHERE id=?')
    .bind(JSON.stringify({...report,...change}),id).run();
  setReport({});
  const partial=await inspect();
  assert.deepEqual(partial.adaProofs,['1.4']);
  assert.equal(partial.adaGenerated,false);
  assert.equal((await call('publications')).publications[0].adaGenerated,false);
  for (const change of [{version:'g'.repeat(64)},{confirmed:1},{provenance:'library'},
      {complete:false},{stamps:['1.4','1.4']},{sourceHash:'0'.repeat(64)}]) {
    setReport(change);
    assert.deepEqual((await inspect()).adaProofs,[]);
  }
});

test('the reader and catalogue both require a completed library report for proof badges',async t=>{
  const {id,inspect,call,env:{DB}}=await updateWorkflow(t);
  DB.prepare(`UPDATE publications SET proof_stats=json_set(proof_stats,'$.provenance','library')
    WHERE id=?`).bind(id).run();
  const incomplete=await inspect();
  assert.deepEqual(incomplete.adaProofs,[]);
  assert.equal(incomplete.adaGenerated,false);
  assert.equal((await call('publications')).publications[0].adaGenerated,false);
  DB.prepare(`UPDATE publications SET proof_stats=json_set(proof_stats,'$.complete',json('true'))
    WHERE id=?`).bind(id).run();
  assert.deepEqual((await inspect()).adaProofs,['1.4','1.5']);
  assert.equal((await call('publications')).publications[0].adaGenerated,true);
});

test('in-place updates keep the public link, history, date, child and exact embedded imports',async t=>{
  const {cookie,id,inspect,edit,review,apply,call,save,publish,env:{DB}}=await updateWorkflow(t);
  const before=await inspect();
  const old=asImport(before,'Origins');
  const child=(await publish(cookie,await save(cookie,encoded(old,true),'Dependent'))).publication;
  assert.deepEqual(child.parents,[id]);
  const raw='// @displays v1 {"entries":[],"enabled":true,"definitionParagraphs":true}\n'+
    generatedBody.replace('Theorem 1.5','// Another comment\nTheorem 1.5')+
    '\nLemma 1.6. P(a).\nConclude by Axiom 1.2. QED.';
  const options=await review(raw);
  assert.equal(options.allowed,true,options.reason||options.error);
  await edit(raw);
  const proofStats=report(raw,{axioms:2,theorems:3,confirmed:3,stamps:['1.4','1.5','1.6']});
  const res=await apply(options,{proofStats,adaProofs:proofStats.stamps,adaGenerated:true});
  assert.equal(res.status,200,res.error);
  const changed=await inspect();
  assert.equal(changed.id,id);
  assert.equal(changed.version,'v1');
  assert.equal(changed.editions.length,1);
  assert.equal(changed.publishedAt,before.publishedAt);
  assert.equal(changed.raw,raw);
  assert.equal(changed.updated,true);
  assert.deepEqual(changed.previousManuscriptHashes,[before.manuscriptHash]);
  assert.deepEqual(changed.adaProofs,['1.4','1.5']);
  assert.equal(changed.adaGenerated,false);
  assert.equal(changed.pythonReady,true);
  assert.equal(DB.prepare('SELECT source_hash FROM publication_python WHERE publication_id=?').bind(id).first('source_hash'),report(raw).sourceHash);
  assert.equal((await call('publications/'+child.id)).publication.raw,encoded(old,true));
  // Both the older and refreshed exact sources are published by this ID.
  for(const imports of [old,asImport(changed,'Origins')]) {
    const r=await publish(cookie,await save(cookie,encoded(imports),'New child'));
    assert.equal(r.status,201,r.error);
    assert.deepEqual(r.publication.ancestors,[id]);
  }
  const fake=[{...old[0],source:old[0].source+'\n// local'}];
  assert.equal((await publish(cookie,await save(cookie,encoded(fake)))).status,422);
  const history=(await call('publications?history=1')).publications;
  const base=history.find(p=>p.id===id);
  assert.equal(base.manuscriptHash,changed.manuscriptHash);
  assert.deepEqual(base.previousManuscriptHashes,[before.manuscriptHash]);
  assert.equal(base.proofStats.editionState,undefined);
  assert.deepEqual(history.find(p=>p.id===child.id).parents,[id]);
});

test('automatic proof saves update only the existing private revision and leave public credit alone',async t=>{
  const {cookie,call,inspect,register}=await updateWorkflow(t,originRaw({generated:'----10'}));
  const before=await inspect();
  const [draft]=(await call('drafts',{cookie})).drafts;
  const path='drafts/'+draft.id, auto=path+'?autosave=1';
  const data={...draft,raw:originRaw()};
  assert.equal((await call('drafts?autosave=1',{cookie,data})).status,400);
  assert.equal((await call(auto,{method:'PUT',data})).status,401);
  assert.equal((await call(auto,{cookie:await register('another_author'),method:'PUT',data})).status,404);
  const result=await call(auto,{cookie,method:'PUT',data});
  assert.equal(result.status,200,result.error);
  assert.equal(result.credited,undefined);
  assert.equal(result.draft.revision,draft.revision+1);
  assert.equal(result.draft.raw,data.raw);
  assert.equal((await call(auto,{cookie,method:'PUT',data})).status,409);
  assert.deepEqual((await call(path,{cookie})).draft,result.draft);
  assert.deepEqual(await inspect(),before);
  assert.equal((await call('drafts',{cookie})).drafts.length,1);
  const manual=await call(path,{cookie,method:'PUT',data:result.draft});
  assert.equal(manual.credited?.id,before.id);
});

test('publication saves and recovery snapshots identify the current checkers',async t=>{
  const {call,register}=client(t);
  const cookie=await register();
  const data={title:'Finite lattices',raw:manuscript};
  const normal=await call('drafts',{cookie,data});
  assert.equal(normal.status,201,normal.error);
  assert.equal(normal.checkerVersions,undefined);
  const created=await call('drafts',{cookie,data:{...data,forPublication:true}});
  assert.equal(created.status,201,created.error);
  assert.deepEqual(created.checkerVersions,checker.kernels);
  const path='drafts/'+created.draft.id;
  const update={cookie,method:'PUT',data:{...created.draft,forPublication:true}};
  const saved=await call(path,update);
  assert.equal(saved.status,200,saved.error);
  assert.deepEqual(saved.checkerVersions,checker.kernels);
  const recovered=await call(path+'?snapshot=1',{cookie});
  assert.deepEqual(recovered.draft,saved.draft);
  assert.equal(recovered.published,false);
  assert.deepEqual(recovered.checkerVersions,checker.kernels);
  const stale=await call(path,update);
  assert.equal(stale.status,409);
  assert.equal(stale.checkerVersions,undefined);
  assert.equal((await call(path,{cookie})).checkerVersions,undefined);
  const manual=await call(path,{cookie,method:'PUT',data:saved.draft});
  assert.equal(manual.status,200,manual.error);
  assert.equal(manual.checkerVersions,undefined);
  const auto=await call(path+'?autosave=1',{cookie,method:'PUT',data:{...manual.draft,forPublication:true}});
  assert.equal(auto.status,200,auto.error);
  assert.equal(auto.checkerVersions,undefined);
});

test('publication saves keep the exact revision private and defer recognition of public proof credit',async t=>{
  const {cookie,call,inspect}=await updateWorkflow(t,originRaw({generated:'----10'}));
  const before=await inspect();
  const [draft]=(await call('drafts',{cookie})).drafts;
  const data={title:draft.title,revision:draft.revision,raw:originRaw(),forPublication:true};
  const path='drafts/'+draft.id;
  const saved=await call(path,{cookie,method:'PUT',data});
  assert.equal(saved.status,200,saved.error);
  assert.equal(saved.credited,undefined);
  assert.equal(saved.draft.raw,data.raw);
  assert.equal(saved.draft.revision,draft.revision+1);
  assert.equal((await call(path,{cookie,method:'PUT',data})).status,409);
  const copy=await call('drafts',{cookie,data:{...data,sourcePublicationId:before.id}});
  assert.equal(copy.status,201,copy.error);
  assert.equal(copy.credited,undefined);
  assert.equal(copy.draft.raw,data.raw);
  assert.deepEqual(await inspect(),before);
  const manual=await call(path,{cookie,method:'PUT',data:saved.draft});
  assert.equal(manual.credited?.id,before.id);
});

test('only the changed proof loses credit, identical saved proofs earn public credit without replacing content',async t=>{
  const {cookie,path,id,inspect,edit,review,apply,call}=await updateWorkflow(t,originRaw({generated:'----10'}));
  const before=await inspect();
  assert.deepEqual(before.adaProofs,['1.4']);
  const saved=await edit(originRaw());
  assert.equal(saved.credited?.id,id);
  const credited=await inspect();
  assert.equal(credited.raw,before.raw);
  assert.equal(credited.adaGenerated,true);
  assert.deepEqual(credited.adaProofs,['1.4','1.5']);
  assert.equal((await call('publications')).publications[0].adaGenerated,true);
  const raw=generatedBody.replace('Then Q(a).','Conclude by Axiom 1.3 with a: Q(a).');
  await edit(raw);
  assert.equal((await inspect()).adaGenerated,true);
  const updated=await apply(await review(raw));
  assert.equal(updated.status,200,updated.error);
  assert.deepEqual(updated.publication.adaProofs,['1.4']);
  assert.equal(updated.publication.adaGenerated,false);
  assert.equal((await call(path)).publication.editions.length,1);
  await edit(originRaw());
  assert.equal((await inspect()).adaGenerated,false,'different draft proof must stay private');
  const restored=await apply(await review(originRaw()));
  assert.equal(restored.status,200,restored.error);
  assert.equal(restored.publication.adaGenerated,true);
  assert.deepEqual(restored.publication.adaProofs,['1.4','1.5']);
  assert.deepEqual((await call('drafts/'+saved.draft.id,{cookie})).adaProofs,restored.publication.adaProofs);
});

test('Update revalidates declarations and ownership, refuses stale writes, and rolls back failed downloads',async t=>{
  const {cookie,path,id,inspect,edit,review,apply,register,call,save,env:{DB}}=await updateWorkflow(t);
  const other=await register('other_author');
  const raw=generatedBody+'\n// revised';
  const original=await inspect(), options=await review(raw);
  assert.equal((await review(raw,other)).status,404);
  const foreign=await save(other,raw);
  assert.equal((await apply(options,{draftId:foreign.id,revision:1,proofStats:originStats(raw)},other)).status,404);
  for(const source of [generatedBody.replace('1.2. P(a)','1.2. Q(a)'),
    generatedBody.replace('(direct). Q(a)','(direct). P(a)'),generatedBody.replace('1.5','1.7')]){
    assert.equal((await review(source)).allowed,false);
    await edit(source);
    assert.equal((await apply(options)).status,422);
  }
  await edit(raw);
  assert.equal((await apply(options,{proofStats:{...originStats(raw),complete:false}})).status,422);
  assert.equal((await apply(options,{python:null})).status,422);
  assert.equal((await apply(options,{revision:1})).status,409);
  assert.deepEqual(await inspect(),original);
  const cover={...original.cover,title:'Latest title'};
  assert.equal((await call(path+'/cover',{cookie,method:'PUT',data:{coverRevision:0,cover}})).status,200);
  assert.equal((await apply(options)).status,409);
  const again=await review(raw);
  DB.prepare("CREATE TRIGGER fail_change BEFORE INSERT ON publication_python_parts BEGIN SELECT RAISE(ABORT,'disk full'); END").run();
  assert.equal((await apply(again)).status,500);
  DB.prepare('DROP TRIGGER fail_change').run();
  const unchanged=await inspect();
  assert.equal(unchanged.proofStats.sourceHash,original.proofStats.sourceHash);
  assert.equal(unchanged.pythonReady,true);
  const ok=await apply(again);
  assert.equal(ok.status,200,ok.error);
  assert.equal(ok.publication.title,cover.title);
  assert.equal((await apply(again)).status,409);
  // Reuse the public ID, not the old proof or archive source hash.
  assert.equal((await inspect()).proofStats.sourceHash,report(raw).sourceHash);
  assert.equal(DB.prepare('SELECT count(*) AS n FROM publication_python WHERE publication_id=?').bind(id).first('n'),1);
});

test('an edition binding must match the original lineage for the exact source snapshot',async t=>{
  const {cookie,edit,review,apply,save,publish}=await updateWorkflow(t);
  const base=async (raw,continueFrom=null)=>{
    const response=await publish(cookie,await save(cookie,raw,'Base'),{continueFrom});
    assert.equal(response.status,201,response.error);
    return asImport({...response.publication,raw},'Base')[0];
  };
  const a=await base('Theory 1 (Base).\n');
  const b=await base(a.source+'// Revision\n',a.publicationId);
  const update=async (item,comment)=>{
    const raw='// @imports '+JSON.stringify([item])+'\n'+generatedBody+'\n// '+comment;
    const options=await review(raw);
    assert.equal(options.allowed,true,options.reason||options.error);
    await edit(raw);
    const result=await apply(options);
    assert.equal(result.status,200,result.error);
    return asImport(result.publication,'Parent').at(-1);
  };
  const earlier=await update(a,'First source');
  const latest=await update(b,'Second source');
  const bind=async (item,from,to)=>publish(cookie,await save(cookie,
    encoded([to,{...item,boundAncestors:[from.publicationId]}])));
  assert.equal((await bind(earlier,a,b)).status,201);
  assert.equal((await bind(latest,b,a)).status,201);
  assert.equal((await bind(earlier,b,a)).status,422);
  assert.equal((await bind(latest,a,b)).status,422);
});

test('adding prerequisites preserves pinned children, validates expanded imports and prevents indirect cycles',async t=>{
  const {cookie,id,inspect,edit,review,apply,save,publish,call}=await updateWorkflow(t);
  const previous=await inspect();
  const oldList=asImport(previous,'Parent');
  const child=(await publish(cookie,await save(cookie,encoded(oldList),'Child'))).publication;
  const rawOf=async p=>(await call('publications/'+p.id)).publication;
  const base=await rawOf((await publish(cookie,await save(cookie,logicSource,'First'))).publication);
  const first=asImport(base,'First');
  const compose=list=>'// @imports '+JSON.stringify(list)+'\n'+generatedBody;
  const added=compose(first);
  const opt=await review(added);
  assert.equal(opt.allowed,true,opt.reason);
  await edit(added);
  const changed=await apply(opt);
  assert.equal(changed.status,200,changed.error);
  assert.deepEqual(changed.publication.ancestors,[base.id]);
  assert.deepEqual(changed.publication.parents,[base.id]);
  assert.deepEqual(changed.publication.previousSources,[{ancestors:[],hashes:[previous.manuscriptHash]}]);
  const oldChild=await rawOf(child);
  const flat=asImport(changed.publication,'Parent');
  const leaf=asImport(oldChild,'Child').at(-1);
  for(const items of [oldList,[...flat,{...leaf,parents:['First','Parent']}],asImport(oldChild,'Child')]){
    const r=await publish(cookie,await save(cookie,encoded(items),'Dependent'));
    assert.equal(r.status,201,r.error);
  }
  assert.equal((await review(generatedBody)).allowed,false);
  // A child that references the old closure cannot be added above its own base.
  const cyclic=compose([...flat,{...leaf,parents:['First','Parent']}]);
  assert.equal((await review(cyclic)).allowed,false);
  const cycleThroughParent=await call('publications/'+base.id+'/update-options',{cookie,
    data:{raw:'// @imports '+JSON.stringify(asImport(oldChild,'Child'))+'\n'+logicSource}});
  assert.equal(cycleThroughParent.allowed,false);
  assert.match(cycleThroughParent.reason,/itself/);
  assert.deepEqual((await inspect()).parents,[base.id]);
  assert.deepEqual((await rawOf(child)).parents,[id]);
});

test('an update from another owned working copy retains the original series and blocks a stale race',async t=>{
  const {cookie,id,path,inspect,review,apply,env:{DB},call,publish,edit}=await updateWorkflow(t);
  const raw=generatedBody+'\n// changed by a different working copy';
  const other=(await call('drafts',{cookie,data:{sourcePublicationId:id,raw,title:'Other copy'}})).draft;
  const opt=await review(raw);
  const opts={draftId:other.id,revision:other.revision,proofStats:originStats(raw)};
  const batch=DB.batch;
  const old=await inspect();
  DB.batch=statements=>{
    DB.batch=batch;
    // Simulate a private edit between the review and the guarded SQL write.
    DB.prepare('UPDATE drafts SET revision=revision+1 WHERE id=?').bind(other.id).run();
    return batch(statements);
  };
  const lost=await apply(opt,opts);
  assert.equal(lost.status,409,lost.error);
  assert.deepEqual(await inspect(),old);
  const good=await apply(opt,{...opts,revision:other.revision+1});
  assert.equal(good.status,200,good.error);
  assert.equal(good.publication.id,id);
  assert.equal(good.publication.raw,raw);
  const original=(await edit(generatedBody.replace('(direct). Q(a)','(direct). P(a)'))).draft;
  const next=await publish(cookie,original,{continueFrom:id,proofStats:originStats(original.raw)});
  assert.equal(next.status,201,next.error);
  assert.equal(next.publication.version,'v2');
  assert.equal((await call(path)).publication.editions.length,2);
  assert.equal((await review(raw)).status,409);
});

function loggedOrigin(codes='----cc') {
  const saved=JSON.parse(originRaw({codes}).split('\n')[0].slice('// @proofs v1 '.length));
  const item={version:'v22',strategy:'Joint specialisation',deductions:3,depthSum:4,
    tree:[{strategy:'Joint specialisation',children:[{strategy:'Rule matching',children:[]}]}],
    engine:'anna',engineVersion:3,searchMillis:37.125,
    milo:[['Rule matching'],['Joint specialisation','Parameter lifting']],contributors:3};
  const strategies=[{unit:5,...item}];
  const raw=originRaw({codes,overrides:{strategies,strategySeal:proofFingerprint([saved.seal,strategies])}});
  return {raw,item};
}

test('strategy records follow only the same public proof through Save and Update',async t=>{
  const {raw,item}=loggedOrigin();
  const {edit,apply,review,inspect,call}=await updateWorkflow(t,originRaw({generated:'----10'}));
  assert.deepEqual((await inspect()).adaStrategies,{'1.4':{automatic:'naming'}});
  await edit(raw);
  const credited=await inspect();
  assert.equal(credited.adaGenerated,true);
  assert.deepEqual(credited.adaStrategies['1.5'],item);
  assert.equal(credited.raw.includes('Joint specialisation'),false);
  assert.equal((await call('publications')).publications[0].adaStrategies,undefined);
  const commented=generatedBody+'\n# Explanation';
  await edit(commented);
  const kept=await apply(await review(commented));
  assert.equal(kept.status,200,kept.error);
  assert.deepEqual(kept.publication.adaStrategies['1.5'],item);
  const changed=commented.replace('Then Q(a).','Conclude by Axiom 1.3 with a: Q(a).');
  await edit(changed);
  const result=await apply(await review(changed));
  assert.equal(result.status,200,result.error);
  assert.equal(result.publication.adaGenerated,false);
  assert.equal(result.publication.adaStrategies['1.5'],undefined);
});

test('an earlier identical manuscript repairs a missing origin and methods after an inheritance change',async t=>{
  const {raw,item}=loggedOrigin();
  const {env:{DB},cookie,id,call,inspect,edit}=await updateWorkflow(t,raw);
  assert.deepEqual((await inspect()).adaStrategies['1.5'],item);
  // Model two older editions of the same series. The newer editor lost
  // one generated flag and every strategy while resolving new imports.
  DB.prepare("UPDATE publications SET ancestors='[\"old\"]' WHERE id=?").bind(id).run();
  const later=originRaw({generated:'----10'});
  const next=(await edit(later)).draft;
  const stats={...originStats(later),provenance:'publisher',editionState:{adaProofs:['1.4']}};
  DB.prepare(`INSERT INTO publications(id,draft_id,revision,edition,author,title,raw,
      manuscript_hash,use_boolean,parents,ancestors,summary,published_at,proof_stats,ada_source_hash)
    SELECT 'later',draft_id,?,2,author,title,?,manuscript_hash,use_boolean,parents,'[]',summary,
      published_at,?,'' FROM publications WHERE id=?`).bind(next.revision,later,JSON.stringify(stats),id).run();
  const overview=(await call('publications')).publications[0];
  assert.equal(overview.id,'later');
  assert.equal(overview.adaGenerated,true);
  const current=(await call('publications/later')).publication;
  assert.equal(current.raw,later);
  assert.deepEqual(current.adaProofs,['1.4','1.5']);
  assert.deepEqual(current.adaStrategies['1.5'],item);
  const active=await call('drafts/'+next.id,{cookie});
  assert.equal(active.publishedOrigins,true);
  assert.deepEqual(active.adaStrategies['1.5'],item);
  assert.equal(DB.prepare("SELECT ada_source_hash FROM publications WHERE id='later'").first('ada_source_hash'),'');
  DB.prepare("UPDATE publications SET proof_stats=json_remove(proof_stats,'$.editionState.adaStrategies') WHERE id=?")
    .bind(id).run();
  const legacy=(await call('publications/later')).publication;
  assert.deepEqual(legacy.previousLog,{id,sourceHash:originStats(raw).sourceHash});
  assert.deepEqual(legacy.adaProofs,['1.4','1.5']);
  assert.equal(legacy.raw,later);
});

test('credit-only Save restores the exact linked copy and its method without borrowing a verdict',async t=>{
  for(const code of ['u','r']){
    const {raw,item}=loggedOrigin('----c'+code);
    const {edit,inspect,call,cookie,id}=await updateWorkflow(t,originRaw({generated:'----10'}));
    const saved=await edit(raw);
    assert.deepEqual(saved.credited,{id,adaGenerated:true,sameManuscript:true});
    const read=()=>call('drafts/'+saved.draft.id,{cookie});
    const draft=await read(),publicCopy=await inspect();
    assert.equal(draft.publishedId,id);
    assert.equal(draft.publishedOrigins,true);
    assert.deepEqual(draft.adaProofs,['1.4','1.5']);
    assert.deepEqual(draft.adaStrategies['1.5'],item);
    assert.equal(draft.draft.raw,raw);
    assert.equal(publicCopy.raw,originRaw({generated:'----10'}));
    assert.equal(publicCopy.proofStats.confirmed,2);
    await edit(raw+'\n# Private note');
    assert.equal((await read()).publishedOrigins,false);
    assert.equal((await inspect()).raw,publicCopy.raw);
    await edit(publicCopy.raw);
    assert.equal((await read()).publishedOrigins,true);
  }
});

test('Update recovers the same older deductions across comments but never a replaced proof',async t=>{
  const {raw,item}=loggedOrigin();
  const {id,edit,call,publish,cookie}=await updateWorkflow(t,raw);
  // An old editor preserved the proofs, lost one origin and all methods,
  // then added a comment. The full manuscript hashes no longer agree.
  const later=originRaw({generated:'----10'})+'\n# Comment in the second edition';
  const next=await edit(later);
  const second=await publish(cookie,next.draft,{continueFrom:id,proofStats:originStats(later)});
  assert.equal(second.status,201,second.error);
  assert.equal(second.publication.adaGenerated,false);
  const path='publications/'+second.publication.id;
  const update=async source=>{
    const opts=await call(path+'/update-options',{cookie,data:{raw:source}});
    assert.equal(opts.allowed,true,opts.reason);
    const {draft}=await edit(source);
    const result=await call(path,{cookie,method:'PUT',data:{
      draftId:draft.id,revision:draft.revision,expectedSourceHash:opts.sourceHash,
      coverRevision:opts.coverRevision,proofStats:originStats(source),python:fixturePython(source)
    }});
    assert.equal(result.status,200,result.error);
    return result.publication;
  };
  const changed=later.replace('Then Q(a).','Conclude by Axiom 1.3 with a: Q(a).');
  const manual=await update(changed);
  assert.deepEqual(manual.adaProofs,['1.4']);
  assert.equal(manual.adaStrategies['1.5'],undefined);
  const restored=await update(later+'\n# Another comment');
  assert.deepEqual(restored.adaProofs,['1.4','1.5']);
  assert.deepEqual(restored.adaStrategies['1.5'],item);
  assert.equal(restored.adaGenerated,true);
  assert.equal((await call('publications')).publications[0].adaGenerated,true);
  assert.equal(restored.version,'v2');
  assert.equal(restored.id,second.publication.id);
});

test('a numbered prerequisite change can update a theory while its old descendants keep their exact chain',async t=>{
  const {cookie,save,publish,call,inspect,review,edit,apply}=await updateWorkflow(t);
  const source=async p=>(await call('publications/'+p.id)).publication;
  const older=await source((await publish(cookie,await save(cookie,logicSource,'Base'))).publication);
  const first=asImport(older,'Base');
  const compose=list=>'// @imports '+JSON.stringify(list)+'\n'+generatedBody;
  const before=compose(first),initial=await review(before);
  await edit(before);
  assert.equal((await apply(initial)).status,200);
  const old=await inspect(),embedded=asImport(old,'Middle');
  const newer=await source((await publish(cookie,await save(cookie,logicSource+'# Revised\n','Base'),
    {continueFrom:older.id})).publication);
  const second=asImport(newer,'Base');
  const submit=async items=>publish(cookie,await save(cookie,encoded(items,true),'Child'));
  const child=await submit(embedded);
  assert.equal(child.status,201,child.error);
  assert.deepEqual(child.publication.ancestors,[older.id,old.id]);
  const wrong=await submit([...second,embedded.at(-1)]);
  assert.equal(wrong.status,422);
  assert.match(wrong.error,/prerequisites of Middle/);
  const namesake=await source((await publish(cookie,await save(cookie,newer.raw,'Base'))).publication);
  assert.equal((await review(compose(asImport(namesake,'Base')))).allowed,false);
  assert.equal((await review(compose(asImport(newer,'Other')))).allowed,false);
  const changed=compose(second),options=await review(changed);
  assert.equal(options.allowed,true,options.reason);
  assert.equal((await review(changed.replace('1.2. P(a)','1.2. Q(a)'))).allowed,false);
  await edit(changed);
  const result=await apply(options);
  assert.equal(result.status,200,result.error);
  const fresh=result.publication;
  assert.equal(fresh.id,old.id);
  assert.equal(fresh.version,old.version);
  assert.equal(fresh.publishedAt,old.publishedAt);
  assert.deepEqual(fresh.ancestors,[newer.id]);
  assert.deepEqual((await source(child.publication)).ancestors,[older.id,old.id]);
  for(const list of [embedded,asImport(fresh,'Middle'),asImport(await source(child.publication),'Child')]){
    const next=await submit(list);
    assert.equal(next.status,201,next.error);
    assert.deepEqual(next.publication.ancestors,list.map(item=>item.publicationId))
  }
  const forged=await submit([{...first[0],source:newer.raw},embedded.at(-1)]);
  assert.equal(forged.status,422);
});

test('opening an edition never decompresses inherited sources for proof badges',async t=>{
  const {id,path,call,env:{DB}}=await updateWorkflow(t,loggedOrigin().raw);
  const packed=gzipSync(JSON.stringify([{source:'# Inherited work.\n'.repeat(50000)}])).toString('base64');
  const raw='// @imports '+JSON.stringify({gzip:packed})+'\n'+loggedOrigin().raw;
  const stats={...originStats(raw),provenance:'publisher'};
  const decompressor=globalThis.DecompressionStream;
  let attempts=0;
  t.mock.method(globalThis,'DecompressionStream',class extends decompressor {
    constructor(...args){attempts++;super(...args)}
  });
  for(const index of [null,[],['1.5'],stats.stamps]){
    const state=index?{editionState:{adaProofs:index}}:{};
    DB.prepare('UPDATE publications SET raw=?,proof_stats=?,ada_source_hash=? WHERE id=?')
      .bind(raw,JSON.stringify({...stats,...state}),index===stats.stamps?stats.sourceHash:'',id).run();
    const {status,publication}=await call(path);
    assert.equal(status,200);
    assert.equal(publication.raw,raw);
    assert.deepEqual(publication.adaProofs,index||[]);
    assert.equal(!!publication.recoverProofOrigins,index===null);
    assert.equal(publication.adaGenerated,index===stats.stamps);
    assert.equal(attempts,0);
  }
  DB.prepare("UPDATE publications SET proof_stats=?,ada_source_hash='' WHERE id=?")
    .bind(JSON.stringify({...stats,sourceHash:'0'.repeat(64)}),id).run();
  const stale=(await call(path)).publication;
  assert.deepEqual(stale.adaProofs,[]);
  assert.equal(stale.recoverProofOrigins,undefined);
});

import {ADAExtend} from '../worker/extend.mjs';

test('a checked extension is an outward citation held only by A, never an import', async t=>{
  const {call,register,save,publish}=client(t);
  const cookie=await register();
  const raw='Theory 1 (Source).\nFormulators 1.1. P(), Q().\nAxiom 1.2. For any t, if P(t) then Q(t).\nTheorem 1.3 (First). For any x, if P(x) then Q(x).\nLet x be such that P(x). Conclude by Axiom 1.2 with x: Q(x). We have shown that for any x, if P(x) then Q(x). QED.\n';
  async function edition(text,title){
    const d=await save(cookie,text,title);
    const {counts,stamps}=manuscriptDeclarations(text,[]);
    return publish(cookie,d,{proofStats:report(text,{...counts,stamps,confirmed:stamps.length})})
  }
  const b=await edition(raw,'Source');
  assert.equal(b.status,201,b.error);
  const base=b.publication;
  const ext=ADAExtend.compile({source:raw,publicationId:base.id,title:'Source',version:base.version,number:'1.1'});
  const receiving='Theory 1 (Receiver).\n'+ext.text+'\n';
  assert.equal(ext.assumptions,1);
  assert.deepEqual(ext.parameters,['P()','Q()']);
  assert.match(ext.text,/by \[1\.1\.1\]#3/);
  const a=await edition(receiving,'Receiver');
  assert.equal(a.status,201,a.error);
  for(const p of [a.publication,(await call('publications/'+a.publication.id)).publication,
      (await call('publications?map=1')).publications.find(p=>p.id===a.publication.id)]){
    assert.deepEqual(p.extends,[base.id]);
    assert.deepEqual(p.parents,[]);
    assert.deepEqual(p.ancestors,[]);
    assert.equal(p.proofStats.axioms,0);
  }
  const untouched=(await call('publications/'+base.id)).publication;
  assert.equal(untouched.raw,raw);
  assert.equal(untouched.extends,undefined);
  const wrong=await edition(receiving.replace('QVar(x)','PVar(x)'),'Mismatched result');
  assert.equal(wrong.status,422);
  assert.match(wrong.error,/extension marker/);
  const missing=await edition(receiving.replace(base.id,'missing-publication'),'Missing source');
  assert.equal(missing.status,422);
  assert.match(missing.error,/extension source/);
});

test('backwards extension abstracts definitions and existing proofs',()=>{
  const b='Theory 1.\nFormulators 1.1. P(), Q().\nTheorem-Definition 1.2. D(x) = P(x).\nIntroduce D(x) = P(x). QED.\nTheorem 1.3. For any x, if P(x), Q(x) then P(x).\nLet x be such that P(x), Q(x). Conclude P(x). We have shown that for any x, if P(x), Q(x) then P(x). QED.\nTheorem 1.4. For any y, if P(y), Q(y) then P(y).\nLet y be such that P(y), Q(y). Conclude by Theorem 1.3 with y: P(y). We have shown that for any y, if P(y), Q(y) then P(y). QED.';
  const opts={source:b,number:'1.1'};
  const a=ADAExtend.compile({...opts,target:'all'});
  assert.match(a.text,/if \(for any x, we have DVar\(x\) = PVar\(x\)\)/);
  assert.match(a.text,/Conclude by \[1\.1\.4\] with y/);
  assert.match(a.text,/Conclude \(for any x, .* and \(for any y,/);
  assert.doesNotMatch(a.text,/^Formulators|^Axiom|^# Extends/m);
  assert.doesNotMatch(ADAExtend.compile({...opts,target:'1.3'}).text,/for any y/);
  assert.throws(()=>ADAExtend.compile({...opts,target:'1.9'}),/existing conclusion/);
  assert.throws(()=>ADAExtend.inspect(b.slice(0,-4)),/Finish/);
  assert.throws(()=>ADAExtend.inspect(b+'\nTheory 2.'),/single/);
});
