import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {
  checkAccess, checkCatalogue, publicationHistory, publicationSource,
  selectPublished, currentContexts, pendingEditions, certifiedPrefix, staleSearchModules
} from '../tools/release-checks.mjs';

test('only intact, older search modules qualify for a release refresh', () => {
  const current = file => '# ' + file + '\n';
  const editor = ['search', 'anna', 'cole', 'lisa', 'jake', 'iris', 'tess', 'saturation', 'milo', 'milo_catalogue', 'identities', 'discovery', 'cooperate'].map(name => {
    const file = 'ada_' + name + '.py', tag = name === 'milo_catalogue' ? 'milo-catalogue' : name + '-source';
    const body = current(file), revision = createHash('sha256').update(body).digest('hex');
    return '<script id="' + tag + '" type="text/plain" data-version="' + revision + '">' +
      body + "</script>\n'" + file + "':$('#" + tag + "').textContent";
  }).join('\n');
  const newer = file => current(file) + (file === 'ada_discovery.py' ? '# new version' : '');
  assert.deepEqual(staleSearchModules(editor, current), []);
  assert.deepEqual(staleSearchModules(editor, newer), ['ada_discovery.py']);
  assert.deepEqual(staleSearchModules(editor, file => current(file) + (file === 'ada_lisa.py' ? '# change' : '')), ['ada_lisa.py']);
  assert.throws(() => staleSearchModules(editor.replace("'ada_lisa.py':", "'missing.py':"), current),
                /Invalid embedded ada_lisa/);
  for (const name of ['ada_jake', 'ada_iris', 'ada_tess', 'ada_saturation']) {
    const file = name + '.py';
    assert.deepEqual(staleSearchModules(editor, f => current(f) + (f === file ? '# change' : '')), [file]);
    assert.throws(() => staleSearchModules(editor.replace("'" + file + "':", "'missing.py':"), current),
                  new RegExp('Invalid embedded ' + name));
  }
  const marker = '<script id="discovery-source" type="text/plain" data-version="';
  const body = editor.indexOf(current('ada_discovery.py'));
  assert.ok(body > 0);
  const damaged = editor.slice(0, body) + '!' + editor.slice(body + 1);
  for (const broken of [damaged, editor.replace(marker, ''), editor + marker,
                        editor.replace("'ada_discovery.py':", "'missing.py':")]) {
    assert.throws(() => staleSearchModules(broken, newer), /Invalid embedded ada_discovery/);
  }
});

const pages = {loggedIn:true, authType:'OAuth Token', tokenPermissions:['user:read','offline_access','account:read','pages:write']};
const ready = {...pages, tokenPermissions:[...pages.tokenPermissions,'d1:write']};

test('a Pages-only session prompts once for the permissions needed by the Library', () => {
  const calls = [];
  let session = pages;
  checkAccess({interactive:true, whoami:()=>session, login:args=>{calls.push(args); session=ready;}});
  assert.deepEqual(calls,[['login','--scopes','account:read','user:read','pages:write','d1:write']]);
  checkAccess({interactive:true, whoami:()=>session, login:assert.fail});
});

test('a cancelled or insufficient approval stops before any deployment', () => {
  assert.throws(()=>checkAccess({interactive:true, whoami:()=>pages,login:()=>{}}), /did not confirm/);
  assert.throws(()=>checkAccess({interactive:false, whoami:()=>pages,login:assert.fail}),/d1:write/);
  assert.throws(()=>checkAccess({interactive:true,whoami:()=>{throw Error('Connection lost')},login:assert.fail}), /Connection lost/);
});

test('a fresh terminal can sign in and existing API credentials do not trigger browser login', () => {
  let signedIn=false;
  checkAccess({interactive:true, whoami:()=>{
    if(!signedIn) throw Error('{"loggedIn": false}');
    return ready;
  },login:()=>{signedIn=true;}});
  assert.equal(signedIn,true);
  checkAccess({interactive:false, whoami:()=>({loggedIn:true,authType:'User API Token'}),login:assert.fail});
});

const edition=(id,version,latestId=id)=>({id,version,latestId});
const current = {publications:[edition('relations','v1'),edition('sets2','v2'),edition('logic2','v2')]};
const history = {publications:[...current.publications,edition('sets1','v1','sets2'),edition('logic1','v1','logic2')]};
const map = {...current,aliases:{sets1:'sets2',logic1:'logic2'}};

test('three current editions represent five published snapshots', () => {
  assert.deepEqual(checkCatalogue(current,map,history),current.publications);
  assert.throws(()=>checkCatalogue(history,{...history,aliases:map.aliases},history));
  assert.throws(()=>checkCatalogue(current,{...history,aliases:map.aliases},history));
  assert.throws(()=>checkCatalogue(current,{...map,aliases:{}},history));
  assert.throws(()=>checkCatalogue(current,map,{publications:[...history.publications,edition('logic10','v10','logic2')]}));
  const oldAPI={publications:history.publications.map(({id,version})=>({id,version}))};
  assert.throws(()=>checkCatalogue(oldAPI,oldAPI,oldAPI));
});

test('Ordinals v1 and v2 share one history on D1 and the live site, including after v3', () => {
  const first='45596dfb-ce56-4929-b13f-dad1c3649c15', second='e3354fb1-f694-4f13-b398-bb5134264c3e';
  const read = (...rows) => ({publications:publicationHistory(()=>rows.map(p=>({...p,ancestors:'[]'})))});
  const v1=edition(first,'v1',second), v2=edition(second,'v2');
  assert.throws(()=>read(edition(first,'v1'),edition(second,'v1')),/Ordinals/);
  assert.throws(()=>read(edition(first,'v1'),v2),/Ordinals/);
  assert.throws(()=>read(v1,edition(second,'v3')),/Ordinals/);
  const pair=read(v1,v2), current={publications:[v2]}, map={...current,aliases:{[first]:second}};
  assert.deepEqual(checkCatalogue(current,map,pair,{publications:[v2,v1]}),[v2]);
  for (const old of [edition(first,'v1'),edition(first,'v2',second)]) {
    assert.throws(()=>checkCatalogue(current,map,pair,{publications:[v2,old]}),/public version history/);
  }
  const v3=edition('third','v3');
  const series=read(edition(first,'v1',v3.id),edition(second,'v2',v3.id),v3);
  const next={publications:[v3],aliases:{[first]:v3.id,[second]:v3.id}};
  assert.deepEqual(checkCatalogue(next,next,series,series),[v3]);
});

test('authenticated edition checks find the latest numeric edition across drafts in a series', t => {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(`CREATE TABLE publications (
    id TEXT, draft_id TEXT, series_id TEXT, title TEXT, edition INTEGER, published_at TEXT,
    ancestors TEXT, proof_stats TEXT, raw TEXT
  )`);
  db.exec(`CREATE TABLE publication_covers(publication_id TEXT PRIMARY KEY,cover TEXT);
    INSERT INTO publication_covers VALUES('b','{"title":"Updated Logic"}')`);
  const insert = db.prepare('INSERT INTO publications VALUES(?,?,?,?,?,?,?,?,?)');
  insert.run('a','alpha',null,'Logic',2,'2026-12-18','[]',null,'old');
  insert.run('b','new-draft','alpha','Basic Logic',10,'2026-12-19','[]',null,'current');
  insert.run('c','beta',null,'Sets',1,'2026-12-19','["a"]','{"stamps":["2.1"],"confirmed":1}','sets');
  const select = sql=>selectPublished((args,capture,env)=>{
    assert.deepEqual(args,['d1','execute','DB','--remote','--command',sql,'--json']);
    assert.ok(capture);
    assert.equal(env.WRANGLER_WRITE_LOGS,'false');
    return JSON.stringify([{success:true,results:db.prepare(sql).all()}]);
  },sql);
  const entries=publicationHistory(select);
  assert.equal(entries.length,3);
  assert.equal(entries.find(e=>e.id==='b').title,'Updated Logic');
  assert.ok(entries.every(e=>!('draft_id' in e || 'series_id' in e || 'raw' in e)));
  assert.equal(entries.find(e=>e.id==='a').latestId,'b');
  const sets=entries.find(e=>e.id==='c');
  assert.equal(sets.latestId,'c');
  assert.deepEqual(sets.ancestors,['a']);
  assert.deepEqual(sets.proofStats,{confirmed:1});
  assert.equal(publicationSource(select,sets).raw,'sets');
  assert.throws(()=>publicationSource(select,{...sets,publishedAt:'changed'}),/match/);
  assert.throws(()=>publicationSource(assert.fail,{id:'invalid id'}),/Invalid/);
});

test('an unconfirmed or malformed D1 result cannot be used as an empty catalogue', () => {
  for (const response of ['not JSON','[]','[{"success":false,"results":[]}]','[{"success":true}]']) {
    assert.throws(()=>selectPublished(()=>response,'SELECT id FROM publications'));
  }
});

test('renew missing independent contexts in import order, retaining partial historical checks', () => {
  const version = 'a'.repeat(64);
  const proofStats = {version,provenance:'library',complete:true};
  const entry = (id,ancestors=[],stats={}) =>
    ({id,latestId:id,ancestors,proofStats:{...proofStats,...stats}});
  const books = [entry('child',['parent'],{provenance:'publisher'}),
    {...entry('old'),latestId:'parent'},entry('parent'),entry('partial',[],{complete:false}),
    entry('saved'),entry('legacy',[],{complete:undefined})];
  const pending = pendingEditions(books, version, new Set(['saved']));
  assert.deepEqual(pending.map(e=>e.id),['parent','legacy','old','child']);
  assert.equal(pendingEditions(books, 'b'.repeat(64), new Set()).length,books.length);
});

test('D1 context reuse requires a complete independent report and an exact import prefix', t => {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE publications (id TEXT PRIMARY KEY, published_at TEXT, ancestors TEXT, proof_stats TEXT, raw TEXT)');
  db.exec(readFileSync(new URL('../migrations/0004_publication_contexts.sql',import.meta.url),'utf8'));
  const select = sql=>db.prepare(sql).all();
  const digest = text=>createHash('sha256').update(text).digest('hex');
  const version='a'.repeat(64), planHash='b'.repeat(64);
  const gzip=gzipSync('{"rows":[]}').toString('base64');
  const entry={id:'parent',ancestors:['base'],publishedAt:'2026-12-19'};
  const entries=new Map([[entry.id,entry]]);
  const report={version,provenance:'library',complete:true,theorems:0,confirmed:0,stamps:[],
    planHash,sourceHash:digest('source'),contextHash:digest(gzip)};
  db.prepare('INSERT INTO publications VALUES(?,?,?,?,?)').run(
    entry.id,entry.publishedAt,JSON.stringify(entry.ancestors),JSON.stringify(report),'source');
  const insert=db.prepare('INSERT INTO publication_contexts VALUES(?,?,?,?,?,?,?,?,?)');
  const part=(i,text)=>insert.run(entry.id,version,report.sourceHash,'["base"]',planHash,report.contextHash,i,2,text);
  part(0,gzip.slice(0,12));
  assert.equal(currentContexts(select,version).size,0);
  part(1,gzip.slice(12));
  const ready=currentContexts(select,version);
  assert.deepEqual([...ready],['parent']);
  const prefix=(ancestors=['base','parent'])=>certifiedPrefix(select,ancestors,entries,ready,version);
  assert.equal(prefix(['base','parent','later']).gzip,gzip);
  assert.equal(prefix(['different','parent']),null);
  assert.equal(prefix(['parent','base']),null);
  assert.equal(currentContexts(select,'b'.repeat(64)).size,0);
  for(const changes of [{complete:false},{provenance:'publisher'},{planHash:version},
      {contextHash:version},{confirmed:1},{stamps:['1.1']},{stamps:{}}]) {
    db.prepare('UPDATE publications SET proof_stats=?').run(JSON.stringify({...report,...changes}));
    assert.equal(prefix(),null);
  }
  db.prepare('UPDATE publications SET proof_stats=?, raw=?').run(JSON.stringify(report),'wrong source');
  assert.equal(prefix(),null);
  db.exec("UPDATE publications SET raw='source'; UPDATE publication_contexts SET gzip='corrupted' WHERE part=0");
  assert.equal(prefix(),null);
});
