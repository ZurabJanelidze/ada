import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import worker from '../worker/index.mjs';
import {makeEnv} from './backend-env.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const predictor = read('public/assets/milo.js');
const browser = {};
runInNewContext(predictor, browser);
const origin = 'https://lab.example';
const empty = {owner:null, revision:null, model:null};
const stamp = '2026-12-26T17:30:05.000Z';
const hist = n => Array.from({length:n}, () => [0,1,0,0]);

function model() {
  return {
    version:1, trainedAt:stamp, proofs:2, editions:2, skipped:1, failed:0, strategies:2, paired:1,
    validation:{size:2, hits:2, baseline:1},
    rows:[['Direct proof',1,hist(16),[['Fold definition',1]]],['Fold definition',1,hist(16),[]]],
    pairs:[{first:'Direct proof',second:'Fold definition',count:1}],
    theorems:{editions:1,proofs:1,edges:1,validation:{size:1,hits:1,baseline:0},
      rows:[['0123456789abcdef',1,hist(22)]],
      overlap:Array.from({length:17}, (_,i) => i===0 ? [1,3] : [0,0])}
  };
}

function fixture(t) {
  const env = makeEnv();
  const db = env.DB;
  t.after(() => db.close());
  const user = name => {
    const id = crypto.randomUUID();
    const token = id.replaceAll('-', '').repeat(2);
    db.prepare('INSERT INTO accounts VALUES(?,?,?,?,1,?)').bind(id,name,'','',stamp).run();
    db.prepare('INSERT INTO sessions VALUES(?,?,?)')
      .bind(createHash('sha256').update(token).digest('hex'),id,Math.floor(Date.now()/1000)+600).run();
    return {id, cookie:'__Host-ada=' + token};
  };
  const ada = user('ada'), bob = user('bob');
  async function request(user, method='GET', data, expected=200, headers={}) {
    const response = await worker.fetch(new Request(origin + '/api/milo', {
      method, headers:{Origin:origin,'Content-Type':'application/json',Cookie:user?.cookie || '',...headers},
      body:typeof data==='string' || data instanceof Uint8Array ? data : JSON.stringify(data)
    }), env);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    const result = await response.json();
    const statuses = Array.isArray(expected) ? expected : [expected];
    assert.ok(statuses.includes(response.status), response.status + ' ' + (result.error || 'unexpected response'));
    if (response.status >= 400) assert.deepEqual(Object.keys(result), ['error']);
    return result;
  }
  return {db, ada, bob, request};
}

test('standalone worker validation is current with the browser strategy and graph catalogue', () => {
  const generator = fileURLToPath(new URL('../tools/build_milo_validation.py', import.meta.url));
  const generated = execFileSync('python3', ['-BI', '-c',
    "import runpy,sys;print(runpy.run_path(sys.argv[1])['validation'](sys.stdin.read()))", generator],
    {input:predictor,encoding:'utf8'});
  assert.ok(read('worker/milo-model.mjs').includes(generated));
  assert.equal(browser.adaMilo.valid(model()), true);
});

test('private account state, model updates, logout, expiry and account deletion', async t => {
  const {request,db,ada,bob} = fixture(t);
  const owner = ada.id;
  assert.deepEqual(await request(), empty);
  assert.deepEqual(await request(ada), {...empty,owner});
  await request(null,'PUT',{owner,revision:null,model:model()},401);
  await request(null,'DELETE',{owner,revision:null},401);
  const first = await request(ada,'PUT',{owner,revision:null,model:model()});
  assert.deepEqual(Object.keys(first).sort(), ['owner','revision']);
  assert.equal(first.owner, owner);
  assert.ok(typeof first.revision === 'string' && first.revision);
  assert.deepEqual(await request(ada), {...first,model:model()});
  assert.deepEqual(await request(bob), {...empty,owner:bob.id});
  assert.deepEqual(await request(), empty);
  await request(bob,'PUT',{...first,model:model()},409);
  await request(bob,'DELETE',first,409);
  await request(bob,'PUT',{...first,owner:bob.id,model:model()},409);
  await request(bob,'DELETE',{...first,owner:bob.id},409);
  const legacy = model();
  delete legacy.theorems;
  const second = await request(ada,'PUT',{...first,model:legacy});
  assert.notEqual(second.revision, first.revision);
  const bobRecord = await request(bob,'PUT',{owner:bob.id,revision:null,model:model()});
  assert.deepEqual(await request(ada), {...second,model:legacy});
  assert.deepEqual(await request(bob), {...bobRecord,model:model()});
  db.prepare('UPDATE sessions SET expires_at=0 WHERE owner=?').bind(owner).run();
  assert.deepEqual(await request(ada), empty);
  await request(ada,'DELETE',second,401);
  db.prepare('DELETE FROM accounts WHERE id=?').bind(owner).run();
  assert.equal(db.prepare('SELECT count(*) AS n FROM milo_models').first('n'), 1);
  assert.deepEqual(await request(bob), {...bobRecord,model:model()});
});

test('only one writer wins, including create and update races, stale deletes and recreation', async t => {
  const {request,ada,db} = fixture(t);
  async function race(payload) {
    const save = () => request(ada,'PUT',payload,[200,409]);
    const outcomes = await Promise.all([save(),save()]);
    assert.equal(outcomes.filter(r=>r.error).length,1);
    return outcomes.find(r=>r.revision);
  }
  const fresh = {owner:ada.id,revision:null};
  assert.deepEqual(await request(ada,'DELETE',fresh), fresh);
  const create = {...fresh,model:model()};
  const one = await race(create);
  await request(ada,'DELETE',fresh,409);
  const prior = {...one,model:model()};
  const next = await race(prior);
  assert.notEqual(one.revision,next.revision);
  await request(ada,'DELETE',one,409);
  assert.deepEqual(await request(ada), {...next,model:model()});
  assert.deepEqual(await request(ada,'DELETE',next), fresh);
  assert.deepEqual(await request(ada), {...empty,owner:ada.id});
  await request(ada,'DELETE',next,409);
  await request(ada,'PUT',{...next,model:model()},409);
  const current = await request(ada,'PUT',create);
  assert.notEqual(current.revision,next.revision);
  await request(ada,'DELETE',next,409);
  assert.deepEqual(await request(ada), {...current,model:model()});
  assert.equal(db.prepare('SELECT count(*) AS n FROM milo_models').first('n'), 1);
});

test('invalid models, unsupported text fields and malformed counts never replace private data', async t => {
  const {request,ada} = fixture(t);
  const saved = await request(ada,'PUT',{owner:ada.id,revision:null,model:model()});
  const privateText = 'sensitive draft title';
  const failures = [
    m=>m.version++,m=>m.proofs++,m=>m.rows[0][0]=privateText,m=>m.rows.push(m.rows[0]),
    m=>m.rows[1][0]=m.rows[0][0],m=>m.rows[0][2][2][0]++,m=>m.rows[0][3][0][0]=privateText,
    m=>m.rows[0][3][0].push(privateText),m=>m.pairs[0].first=privateText,m=>m.pairs.push(null),
    m=>m.trainedAt=[stamp],m=>m.trainedAt='2026-01-01 (' + privateText + ')',
    m=>m.validation.hits++,m=>m.validation.source=privateText,m=>m.title=privateText,
    m=>m.pairs[0].note=privateText,m=>m.theorems.source=privateText,
    m=>m.theorems.validation.text=privateText,m=>m.theorems.rows[0][0]=privateText,
    m=>m.theorems.rows[0][2].pop(),m=>m.theorems.overlap[0][1]=0,m=>m.theorems.overlap.pop(),
    m=>m.theorems.edges++,m=>m.theorems.validation.size++,m=>m.theorems.editions=3,
    m=>m.editions={toString:null},m=>m.theorems.rows[0][2][0][1]=-1,
    m=>{m.theorems.edges++;m.theorems.rows.push(m.theorems.rows[0]);delete m.theorems.overlap}
  ];
  for (const change of failures) {
    const candidate = model();
    change(candidate);
    const result = await request(ada,'PUT',{...saved,model:candidate},400);
    assert.ok(!JSON.stringify(result).includes(privateText));
  }
  for (const candidate of [null,[],false,{},privateText]) {
    await request(ada,'PUT',{...saved,model:candidate},400);
  }
  await request(ada,'PUT',{...saved,model:model(),source:privateText},400);
  await request(ada,'PUT',{...saved,model:model(),revision:1},400);
  await request(ada,'PUT',{owner:ada.id,model:model()},400);
  await request(ada,'DELETE',{...saved,model:{}},400);
  await request(ada,'DELETE',{owner:ada.id},400);
  assert.deepEqual(await request(ada), {...saved,model:model()});
});

test('invalid stored records expose no content and can be repaired with the current revision', async t => {
  const {request,ada,db} = fixture(t);
  const bad = await request(ada,'PUT',{owner:ada.id,revision:null,model:model()});
  for (const text of ['malformed', 'null', JSON.stringify({...model(),source:'draft text'}),
    JSON.stringify({...model(),version:9}), ' '.repeat(1_500_001) + JSON.stringify(model())]) {
    db.prepare('UPDATE milo_models SET model=? WHERE owner=?').bind(text,ada.id).run();
    assert.deepEqual(await request(ada), {...bad,model:null});
  }
  await request(ada,'PUT',{owner:ada.id,revision:null,model:model()},409);
  const good = await request(ada,'PUT',{...bad,model:model()});
  assert.deepEqual(await request(ada), {...good,model:model()});
  assert.deepEqual(await request(ada,'DELETE',good), {owner:ada.id,revision:null});
});

test('theorem-only models fit near the browser limit and oversized data fails without a write', async t => {
  const {request,ada} = fixture(t);
  const graph = model();
  Object.assign(graph,{strategies:0,proofs:0,paired:0,rows:[],pairs:[],validation:null});
  const g = graph.theorems;
  delete g.overlap;
  g.rows = Array.from({length:6000},(_,i) => [i.toString(16).padStart(16,'0'),1,hist(22)]);
  g.edges = g.rows.length;
  assert.equal(browser.adaMilo.valid(graph), true);
  assert.ok(JSON.stringify(graph).length>1_450_000 && JSON.stringify(graph).length<1_500_000);
  const first = await request(ada,'PUT',{owner:ada.id,revision:null,model:graph});
  assert.equal((await request(ada)).model.theorems.rows.length, 6000);
  const rowLength = JSON.stringify(g.rows[0]).length+1;
  const extra = Math.floor((1_500_000-JSON.stringify(graph).length)/rowLength)+1;
  for (let i=0; i<extra; i++) {
    g.rows.push([g.edges.toString(16).padStart(16,'0'),1,hist(22)]);
    g.edges++;
  }
  assert.ok(JSON.stringify(graph).length > 1_500_000);
  assert.equal(browser.adaMilo.valid(graph), true);
  await request(ada,'PUT',{...first,model:graph},413);
  await request(ada,'PUT',' '.repeat(1_501_000),413);
  await request(ada,'DELETE',' '.repeat(513),413);
  assert.equal((await request(ada)).revision, first.revision);
});

test('Milo enforces the Worker origin, JSON, UTF-8, method and write rate protections', async t => {
  const {request,ada} = fixture(t);
  const data = {owner:ada.id,revision:null};
  await request(ada,'DELETE',data,403,{Origin:'https://other.example'});
  await request(ada,'PUT',data,415,{'Content-Type':'text/plain'});
  await request(ada,'POST',data,405);
  await request(ada,'PATCH',data,405);
  await request(ada,'PUT',new Uint8Array([255]),400);
  await request(ada,'DELETE','{bad',400);
  await request(ada,'DELETE','null',400);
  for(let i=3;i<60;i++) await request(ada,'DELETE',data);
  await request(ada,'PUT',{...data,model:model()},429);
  assert.deepEqual(await request(ada), {...empty,owner:ada.id});
});
