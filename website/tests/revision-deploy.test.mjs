import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {checkRevision,prepareRevision,installRevision,installCardinalsS2} from '../tools/revision-deploy.mjs';
import {checkerVersion} from '../worker/checker-versions.mjs';

const sha=s=>createHash('sha256').update(s).digest('hex');
const author='zurabjanelidze';
const previous='Theory 1 (Principles).\nTheorem 1.1. For any x, x = x.\nLet x be arbitrary. Conclude x = x. QED.';
const cover={title:'Principles',author:'Author',address:'',abstract:'Corrected cover',msc:'',acknowledgements:''};
const withCover=(title,body)=>'// @cover v1 '+JSON.stringify({...cover,title})+'\n'+body;
const report=(raw,stamp='1.1')=>({sourceHash:sha(raw),kernel:'60',version:checkerVersion('60'),
  complete:true,confirmed:1,theorems:1,axioms:0,stamps:[stamp]});
const revised=previous.replaceAll('x','y')+'\n# '+("∈ Ω'; 🙂 ".repeat(2100));
const python="theory = ada.argument(theme='theory', auto_declare=True)\ntheories = (theory,)\n";
const raw=withCover('Principles',revised);
const parent={id:'p',newId:'new-p',title:'Principles',version:'v8',author,parents:[],ancestors:[],
  oldSourceHash:sha(withCover('Principles',previous)),raw,proofStats:report(raw),
  structureLines:'S|S,S,SSSS,|v60:60:S0I0:-',
  python:{kernel:'60',boolean:false,bodies:[python]}};
const inherited={publicationId:'new-p',title:'Principles',alias:'Principles',filename:'Principles.ada',
  inherited:true,source:revised,parents:[]};
const linked=(imports,body)=>'// @imports '+JSON.stringify(imports)+'\n'+body;
const legacy={...inherited,alias:'Basic_Logic',source:previous,publicationId:'p'};
const oldSets=previous.replace('1 (Principles)','2 (Sets)').replace('1.1','2.1')
  .replace('Conclude x = x.','Conclude by Basic_Logic.Theorem 1.1 with x: x = x.');
const oldChildRaw=linked([legacy],oldSets);
const childRaw=linked([inherited],withCover('Sets',oldSets.replace('Basic_Logic','Principles')));
const child={id:'s',newId:'new-s',title:'Sets',version:'v9',author,parents:['new-p'],ancestors:['new-p'],
  oldSourceHash:sha(oldChildRaw),raw:childRaw,proofStats:report(childRaw,'2.1'),
  structureLines:'S|S,S,SSSS|v60:60:S0I0:-',
  python:{kernel:'60',boolean:false,bodies:["imported_1 = ada.argument(theme='theory', auto_declare=True)\n",
    python.replace('argument(','argument(imported_1, ')]}};
const quiet=()=>{};
function temporary(t){
  const tmp=mkdtempSync(join(tmpdir(),'ada-revision-'));
  t.after(()=>rmSync(tmp,{recursive:true,force:true}));
  return tmp;
}

async function setup(t,{refresh=false}={}){
  const tmp=temporary(t);
  const plans=await prepareRevision([child,parent],tmp,quiet);
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('PRAGMA foreign_keys=ON');
  const dir=new URL('../migrations/',import.meta.url);
  for(const name of readdirSync(dir).filter(n=>n.endsWith('.sql')).sort())db.exec(readFileSync(new URL(name,dir),'utf8'));
  db.exec("INSERT INTO accounts(id,username,salt,verifier,iterations,created_at) VALUES('a','zurabjanelidze','s','v',1,'now');"+
    "INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES('d','a','Private','Untouched',9,'now'),"+
    "('d2','a','Private 2','Also untouched',10,'now'),('root','a','Root','Earlier source',3,'now')");
  for(const [id,draft,edition,title,series] of [['old','root',7,'Old title',null],['p','d',8,'Old title','root'],['s','d2',9,'Sets',null]]){
    const source=id==='s'?oldChildRaw:previous;
    const lineage=id==='s'?'["p"]':'[]';
    db.prepare("INSERT INTO publications "+
      "(id,draft_id,revision,edition,series_id,author,title,raw,manuscript_hash,use_boolean,parents,ancestors,summary,published_at,proof_stats) "+
      "VALUES(?,?,?,?,?,?,?,?,?,0,?,?,'Summary','now',?)")
      .run(id,draft,edition,edition,series,author,title,source,sha(id==='s'?oldSets:previous),
        lineage,lineage,JSON.stringify(report(source,id==='s'?'2.1':'1.1')));
  }
  db.prepare('INSERT INTO publication_covers(publication_id,cover) VALUES(?,?)').run('p',JSON.stringify(cover));
  db.prepare("INSERT INTO publication_python VALUES('p',8,'[]','old','old',2,'publisher',?,1,0)").run(sha('abc'));
  db.exec("INSERT INTO publication_python_parts VALUES('p',0,'YWJj')");
  const select=sql=>sql.split(';').filter(Boolean).map(s=>db.prepare(s).all());
  const actions=[];
  const apply=sql=>{
    actions.push('import');
    assert.ok(sql.split('\n').every(s=>Buffer.byteLength(s)<96000));
    if(!refresh)assert.doesNotMatch(sql,/\b(?:UPDATE|DELETE)\b/);
    else assert.doesNotMatch(sql,/\b(?:UPDATE|DELETE FROM) (?:drafts|accounts|publication_covers)\b/);
    db.exec('BEGIN');
    try{db.exec(sql);db.exec('COMMIT')}catch(error){db.exec('ROLLBACK');throw error}
  };
  return {plans,db,log:quiet,folder:tmp,select,apply,actions,publishSite:()=>actions.push('site')};
}

test('new editions retain existing history, public archives and working drafts across retries',async t=>{
  const options=await setup(t),{db,actions}=options;
  const originals=()=>['publications','drafts','publication_covers','publication_python','publication_python_parts']
    .map(table=>db.prepare('SELECT * FROM '+table+' WHERE '+(table==='drafts'?"id IN ('d','d2','root')":
      table==='publications'?"id IN ('old','p','s')":"publication_id='p'")).all());
  const initial=originals();
  await installRevision(options);
  assert.deepEqual(actions,['site','import']);
  assert.deepEqual(originals(),initial);
  const newer=db.prepare("SELECT p.*,d.source_publication_id AS source,d.owner FROM publications p JOIN drafts d ON d.id=p.draft_id WHERE p.id='new-p'").get();
  assert.equal(newer.series_id,'root');
  assert.equal(newer.source,'p');
  assert.equal(newer.owner,'a');
  assert.equal(newer.raw,raw);
  assert.equal(newer.edition,9);
  assert.equal(newer.summary,'Corrected cover');
  assert.equal(newer.ada_source_hash,'');
  const sets=db.prepare("SELECT * FROM publications WHERE id='new-s'").get();
  assert.equal(sets.parents,'["new-p"]');
  assert.equal(sets.ancestors,sets.parents);
  const backup=readdirSync(options.folder).find(n=>n.startsWith('before-'));
  assert.equal(readFileSync(join(options.folder,backup,'p.ada'),'utf8'),withCover('Principles',previous));
  await installRevision(options);
  assert.deepEqual(actions,['site','import','site']);
  assert.equal(db.prepare('SELECT count(*) AS n FROM drafts').get().n,5);
  db.exec("UPDATE publication_python_parts SET data='ZXJy' WHERE publication_id='new-s' AND part=0");
  await assert.rejects(installRevision(options),/differs/);
  assert.deepEqual(actions,['site','import','site']);
});

test('a conflicting public download, owner, edition or title stops even the site upload',async t=>{
  const options=await setup(t),{db}=options;
  for(const sql of [
    "UPDATE publication_covers SET cover=json_set(cover,'$.abstract','New abstract')",
    "UPDATE publications SET raw='Edited' WHERE id='s'",
    "UPDATE publications SET title='Unrelated' WHERE id='s'",
    "UPDATE accounts SET username='Other'",
    "UPDATE publications SET edition=10 WHERE id='s'",
    "UPDATE publications SET manuscript_hash='stale' WHERE id='s'"
  ]){
    db.exec('BEGIN;'+sql);
    await assert.rejects(installRevision(options),/history|changed/);
    db.exec('ROLLBACK');
  }
  assert.deepEqual(options.actions,[]);
});

test('a racing change during the site upload cancels the entire edition import',async t=>{
  const options=await setup(t),{db}=options;
  for(const sql of [
    "UPDATE publication_covers SET revision=revision+1",
    "UPDATE publications SET next_edition=14 WHERE id='s'",
    "UPDATE publications SET raw='Concurrent' WHERE id='s'"
  ]){
    await assert.rejects(installRevision({...options,publishSite:()=>db.exec(sql)}),/CHECK constraint/);
    assert.equal(db.prepare('SELECT count(*) AS n FROM publications').get().n,3);
    assert.equal(db.prepare('SELECT count(*) AS n FROM drafts').get().n,3);
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name LIKE 'ada_revision_%'").get().n,0);
  }
});

test('a failed website upload blocks the import, and a missing import receipt is safe to retry',async t=>{
  const options=await setup(t);
  await assert.rejects(installRevision({...options,publishSite:()=>{throw Error('Site failed')}}),/Site failed/);
  assert.deepEqual(options.actions,[]);
  options.db.exec("UPDATE publications SET next_edition=13 WHERE id='p'");
  await assert.rejects(installRevision({...options,apply:sql=>{options.apply(sql);throw Error('receipt lost')}}),/receipt lost/);
  await installRevision(options);
  assert.deepEqual(options.actions,['site','import','site']);
  assert.equal(options.db.prepare("SELECT edition FROM publications WHERE id='new-p'").get().edition,13);
  assert.equal(options.db.prepare("SELECT edition FROM publication_python WHERE publication_id='new-p'").get().edition,13);
});

test('offline checks reject omissions, stale proof reports, invalid replay and outdated parent snapshots',async t=>{
  const tmp=temporary(t);
  await assert.rejects(checkRevision(tmp,tmp,quiet),/Missing or unreadable/);
  await assert.rejects(prepareRevision([child],tmp,quiet),/ancestry/);
  await assert.rejects(prepareRevision([{...parent,raw:parent.raw+'!'}],tmp,quiet),/complete v60/);
  await assert.rejects(prepareRevision([{...parent,proofStats:report(raw,'1.2')}],tmp,quiet),/every declaration/);
  await assert.rejects(prepareRevision([{...parent,structureLines:'S|S|v60:60:S0I0:-'}],tmp,quiet),/every line/);
  await assert.rejects(prepareRevision([{...parent,structureLines:parent.structureLines.replace(':-',':1')}],tmp,quiet),/proof credits/);
  await assert.rejects(prepareRevision([{...parent,python:{...parent.python,bodies:['invalid']}}],tmp,quiet),/Python/);
  for(const changed of [
    child.raw.replace('"title":"Principles"','"title":"Wrong"'),
    child.raw.replace('"alias":"Principles"','"alias":"Basic_Logic"'),
    child.raw.replace('"inherited":true','"displays":{"enabled":true,"entries":[]},"inherited":true')
  ]){
    const copy={...child,raw:changed,proofStats:report(changed,'2.1')};
    await assert.rejects(prepareRevision([parent,copy],tmp,quiet),/embedded edition/);
  }
});

test('renamed references belong to new editions while another author retains both historical imports',async t=>{
  const options=await setup(t),{db,plans:{worker}}=options;
  const imports=[legacy,{title:'Sets',alias:'Basic_Theory_of_Sets',filename:'Sets.ada',
    inherited:true,publicationId:'s',parents:['Basic_Logic'],source:oldSets}];
  const theory='Theory 3 (Private).\nTheorem 3.1. For any x, x = x.\n'+
    'Let x be arbitrary. Conclude by Basic_Theory_of_Sets.Theorem 2.1 with x: x = x. QED.';
  const document=linked(imports,theory);
  // A past, compatible in-place update ordinarily prompts the editor to
  // re-read the old copy. It must still request the exact old ID.
  db.prepare("UPDATE publications SET proof_stats=json_set(proof_stats,'$.editionState',json(?)) WHERE id IN ('p','s')")
    .run(JSON.stringify({updateId:'earlier-update',previousSources:[]}));
  db.exec("INSERT INTO accounts(id,username,salt,verifier,iterations,created_at) VALUES('b','reader','s','v',1,'now')");
  db.prepare("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES('other','b','Private',?,27,'earlier')").run(document);
  const draft=()=>db.prepare("SELECT * FROM drafts WHERE id='other'").get();
  const before=draft();
  await installRevision(options);
  assert.deepEqual(draft(),before);

  // Use the real edition list, saved-reference checks and editor refresh
  // against SQLite, including both histories' new latest IDs.
  function prepare(sql,params=[]){
    const stmt=db.prepare(sql);
    return {bind:(...args)=>prepare(sql,args),all:()=>({results:stmt.all(...params)}),first:()=>stmt.get(...params)};
  }
  const env={DB:{prepare}};
  async function get(path){
    const response=await worker.default.fetch(new Request('https://offline.example/api/publications'+path),env);
    assert.equal(response.status,200);
    return response.json();
  }
  const {publications}=await get('?history=1');
  const saved=(await get('/s')).publication;
  const fresh=(await get('/new-s')).publication;
  assert.equal(saved.latestId,'new-s');
  assert.equal(saved.raw,oldChildRaw);
  assert.equal(fresh.raw,childRaw);
  assert.match(saved.raw,/by Basic_Logic\.Theorem/);
  assert.match(fresh.raw,/by Principles\.Theorem/);
  assert.deepEqual(saved.parents,['p']);
  assert.deepEqual(fresh.parents,['new-p']);
  assert.deepEqual((await worker.validatePublication(env,null,document)).ancestors,['p','s']);

  const requested=[];
  const scope={crypto,TextEncoder,AbortController,setTimeout,clearTimeout,
    publishedEdition:async id=>{requested.push(id);return (await get('/'+id)).publication},
    hasDisplays:Boolean,decodeSource:async raw=>{
      const {body:source,imports,displays,proofs}=await worker.validatePublication(env,null,raw);
      return {source,imports,displays,proofs};
    }};
  runInNewContext(readFileSync(new URL('../tools/editor_import_updates.js',import.meta.url),'utf8'),scope);
  const resolved=await scope.inspectInheritance(imports,publications);
  assert.deepEqual(Array.from(resolved,r=>r.p.id),['p','s']);
  assert.equal(await scope.currentInheritance(imports,theory,publications,new AbortController().signal),imports);
  assert.deepEqual(requested.sort(),['p','s']);
  assert.equal(linked(imports,theory),document);
  const mixed=linked([{...inherited,alias:'Basic_Logic'},imports[1]],theory);
  await assert.rejects(worker.validatePublication(env,null,mixed),/prerequisites/);
});

// Simulate an installed, older v60 release. The historical report identifies
// the source, but its obsolete checker cannot authorize the replacement.
async function refreshFixture(t,{install=true}={}){
  const options=await setup(t,{refresh:true});
  const {folder,db}=options;
  const oldChecker='8'.repeat(64);
  const previous=[child,parent].map(b=>({...b,proofStats:{...b.proofStats,version:oldChecker}}));
  if(install){
    await installRevision(options);
    db.prepare("UPDATE publications SET proof_stats=json_set(proof_stats,'$.version',?) WHERE revision=1").run(oldChecker);
    db.prepare("UPDATE publication_python SET checker_version=? WHERE publication_id IN ('new-p','new-s')").run(oldChecker);
    db.exec("INSERT INTO publication_contexts VALUES('new-p','old','hash','[]','plan','payload',0,1,'abc')");
    options.actions.length=0;
  }
  const edit=revised.replace('Let y be arbitrary.', 'Assume y.');
  const source=withCover('Principles',edit);
  const sets=linked([{...inherited,source:edit}],withCover('Sets',oldSets.replace('Basic_Logic','Principles')));
  const books=[{...parent,raw:source,proofStats:report(source),
    python:{...parent.python,bodies:[python+'\n']}},
    {...child,raw:sets,proofStats:report(sets,'2.1')}];
  options.plans=await prepareRevision(books,folder,quiet,previous);
  return {options,books,previous};
}

test('a closure refresh preserves edition numbers, timestamps, drafts, covers and older imports',async t=>{
  const {options,books}=await refreshFixture(t);
  const {db,actions,plans:{worker}}=options;
  db.exec("UPDATE drafts SET raw='Private edits',revision=11 WHERE id=(SELECT draft_id FROM publications WHERE id='new-p')");
  const kept=()=>[
    db.prepare('SELECT * FROM drafts ORDER BY id').all(),
    db.prepare('SELECT * FROM publication_covers ORDER BY publication_id').all(),
    db.prepare('SELECT * FROM publications WHERE revision>1 ORDER BY id').all(),
    db.prepare('SELECT id,draft_id,revision,series_id,edition,published_at,title,parents,ancestors FROM publications ORDER BY id').all(),
    db.prepare("SELECT * FROM publication_python WHERE publication_id='p'").all(),
    db.prepare("SELECT * FROM publication_python_parts WHERE publication_id='p'").all()
  ];
  const before=kept();
  await installRevision(options);
  assert.deepEqual(actions,['site','import']);
  assert.deepEqual(kept(),before);
  assert.equal(db.prepare('SELECT count(*) AS n FROM publication_contexts').get().n,0);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  for(const b of books){
    const p=db.prepare('SELECT * FROM publications WHERE id=?').get(b.newId);
    assert.equal(p.raw,b.raw);
    assert.equal(p.ada_source_hash,'');
    const stats=JSON.parse(p.proof_stats);
    assert.equal(stats.version,checkerVersion('60'));
    assert.equal(stats.sourceHash,sha(b.raw));
    assert.deepEqual(stats.editionState.previousSources,b===books[0]?[{ancestors:[],hashes:[sha(revised)]}]:[]);
    const zip=db.prepare('SELECT * FROM publication_python WHERE publication_id=?').get(b.newId);
    assert.equal(zip.source_hash,sha(b.raw));
    assert.equal(zip.checker_version,checkerVersion('60'));
    assert.equal(zip.payload_hash,options.plans.items.find(i=>i.b.id===b.id).archive.digest);
  }
  const env={DB:{prepare:sql=>({bind:(...args)=>({all:()=>({results:db.prepare(sql).all(...args)})})})}};
  assert.deepEqual((await worker.validatePublication(env,null,childRaw)).parents,['new-p']);
  await installRevision(options);
  assert.deepEqual(actions,['site','import','site']);
  assert.deepEqual(kept(),before);
});

test('a first deployment with archived inputs still appends editions, including reserved numbers',async t=>{
  const {options}=await refreshFixture(t,{install:false});
  options.db.exec("UPDATE publications SET next_edition=16 WHERE id='s'");
  await installRevision(options);
  await installRevision(options);
  assert.deepEqual(options.actions,['site','import','site']);
  const p=options.db.prepare("SELECT * FROM publications WHERE id='new-s'").get();
  assert.equal(p.edition,16);
  assert.equal(JSON.parse(p.proof_stats).editionState.updateId,undefined);
});

test('refresh refuses a different declaration, numbering, cover, identity or missing earlier release member',async t=>{
  const {books,previous,options:{folder}}=await refreshFixture(t,{install:false});
  const after=books[0],before=previous[1];
  for(const raw of [
    before.raw.replaceAll('y = y','z = z'),
    before.raw.replace('1.1.','1.2.'),
    before.raw.replace('Corrected cover','A new cover')
  ]){
    const historic={...before,raw,proofStats:{...before.proofStats,sourceHash:sha(raw)}};
    await assert.rejects(prepareRevision([after],folder,quiet,[historic]),/cannot change/);
  }
  await assert.rejects(prepareRevision(books,folder,quiet,[before]),/same catalogue/);
  await assert.rejects(prepareRevision([after],folder,quiet,[{...before,newId:'other'}]),/identity/);
});

test('refresh never overwrites an unrelated source or a change racing the upload',async t=>{
  const {options}=await refreshFixture(t);
  const {db}=options;
  const changes=[
    "UPDATE publications SET raw=raw||'x' WHERE id='new-s'",
    "UPDATE publications SET revision=4 WHERE id='new-s'",
    "UPDATE publications SET structure_lines='changed' WHERE id='new-p'",
    "UPDATE publications SET proof_stats=json_set(proof_stats,'$.confirmed',0) WHERE id='new-p'",
    "INSERT INTO publication_covers(publication_id,cover) VALUES('new-p','{}')",
    "UPDATE publication_python SET deductions=87 WHERE publication_id='new-p'",
    "UPDATE publication_python_parts SET data='YmFk' WHERE publication_id='new-s' AND part=0",
  ];
  for(const sql of changes){
    db.exec('SAVEPOINT attempt;'+sql);
    await assert.rejects(installRevision(options),/differs/);
    db.exec('ROLLBACK TO attempt;RELEASE attempt');
  }
  assert.deepEqual(options.actions,[]);
  for(const sql of [...changes,"UPDATE publications SET published_at='moved' WHERE id='new-p'"]){
    let raced=false;
    const apply=text=>{
      db.exec('SAVEPOINT race;'+sql);
      raced=true;
      try{db.exec(text)}finally{db.exec('ROLLBACK TO race;RELEASE race')}
    };
    await assert.rejects(installRevision({...options,apply}),/CHECK constraint/);
    assert.ok(raced);
    assert.equal(db.prepare("SELECT raw FROM publications WHERE id='new-p'").get().raw,parent.raw);
  }
});

test('a targeted Cardinals proof update guards its imports and leaves other editions and drafts alone',async t=>{
  const options=await setup(t,{refresh:true});
  const {db,folder,actions}=options;
  db.exec("UPDATE publications SET title='Cardinals' WHERE id='s'");
  const source=child.raw.replaceAll('Sets','Cardinals');
  const initial={...child,title:'Cardinals',raw:source,proofStats:report(source,'2.1')};
  options.plans=await prepareRevision([parent,initial],folder,quiet);
  await installRevision(options);
  actions.length=0;
  const proof=source.replace('Let x be arbitrary.', 'Assume x.');
  const changed={...initial,raw:proof,proofStats:report(proof,'2.1')};
  const {items,worker}=await prepareRevision([parent,changed],folder,quiet,[parent,initial]);
  const item=items.find(i=>i.b.title==='Cardinals');
  const plans=[{item,worker,dependencies:[{...parent,edition:9}]}];
  const preserve=()=>[
    db.prepare("SELECT * FROM publications WHERE id<>'new-s' ORDER BY id").all(),
    db.prepare('SELECT * FROM drafts ORDER BY id').all(),
    db.prepare("SELECT * FROM publication_python WHERE publication_id<>'new-s'").all()
  ];
  const before=preserve();
  const concurrent=sql=>{
    db.exec('SAVEPOINT conflict');
    try {
      db.exec("UPDATE publications SET proof_stats=json_set(proof_stats,'$.sourceHash','changed') WHERE id='new-p'");
      db.exec(sql);
    }finally{db.exec('ROLLBACK TO conflict;RELEASE conflict')}
  };
  await assert.rejects(installCardinalsS2({...options,plans,apply:concurrent}),/CHECK constraint/);
  assert.equal(db.prepare("SELECT raw FROM publications WHERE id='new-s'").get().raw,source);
  db.exec("SAVEPOINT edit;UPDATE publications SET raw='edited' WHERE id='new-s'");
  await assert.rejects(installCardinalsS2({...options,plans}),/differs/);
  db.exec('ROLLBACK TO edit;RELEASE edit');
  await installCardinalsS2({...options,plans});
  await installCardinalsS2({...options,plans});
  assert.deepEqual(actions,['import']);
  assert.deepEqual(preserve(),before);
  assert.equal(db.prepare("SELECT raw FROM publications WHERE id='new-s'").get().raw,proof);
});
