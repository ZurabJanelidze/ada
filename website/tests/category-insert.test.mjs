import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {categoryInsert} from '../tools/category-insert.mjs';
import {readWorkspaceSource} from '../tools/workspace-source.mjs';
import {archiveBytes,archiveQuery,matchingArchive} from '../worker/python.mjs';
import {checkerVersion} from '../worker/checker-versions.mjs';

const hash=s=>createHash('sha256').update(s).digest('hex');
const title='General Category Theory';
const author='zurabjanelidze';
const archiveData=Buffer.alloc(60001,23);
const archive={kernel:'60',deductions:5,digest:hash(archiveData),
  parts:[archiveData.subarray(0,60000),archiveData.subarray(60000)].map(b=>b.toString('base64'))};

function fixture(t,raw='Theory 1.\n'){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('PRAGMA foreign_keys=ON');
  const root=new URL('../migrations/',import.meta.url);
  for(const file of readdirSync(root).filter(f=>f.endsWith('.sql')).sort())
    db.exec(readFileSync(new URL(file,root),'utf8'));
  db.prepare("INSERT INTO accounts VALUES('a',?,'x','x',1,'now')").run(author);
  db.exec("INSERT INTO workspace_unlimited VALUES('a')");
  db.exec("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES('d','a','Sets','prior',1,'now')");
  db.prepare('INSERT INTO publications(id,draft_id,revision,edition,author,title,raw,manuscript_hash,'+
    "use_boolean,parents,ancestors,summary,published_at) VALUES('sets','d',1,2,?,'Sets','prior',?,0,'[]','[]','','now')")
    .run(author,hash('prior'));
  const select=sql=>db.prepare(sql).all();
  const dependencies=select("SELECT *,json_extract(proof_stats,'$.editionState.previousSources') AS previous FROM publications");
  const sourceHash=hash(raw);
  const proofStats=JSON.stringify({kernel:'60',version:checkerVersion('60'),sourceHash,provenance:'publisher',
    confirmed:1,theorems:1,axioms:0,stamps:['1.1'],editionState:{adaProofs:[]}});
  const item={title,ownerId:'a',id:'gct',summary:"An author's text. ;",raw,sourceHash,hash:sourceHash,proofStats,
    archive,origin:'',structureLines:'S|S',parents:['sets'],ancestors:['sets'],dependencies,draft:null};
  const commit=sql=>{
    db.exec('BEGIN');
    try{db.exec(sql);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
  };
  return {db,select,item,commit};
}

test('category import stores one large source, exact ancestry and archive, and rolls back a failed ZIP',async t=>{
  const {db,select,item,commit}=fixture(t,'\uFEFFTheory 1.\n# '+'∀'.repeat(710000));
  const sql=await categoryInsert(item);
  assert(sql.split('\n').every(s=>Buffer.byteLength(s)<=96000));
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON publication_python_parts WHEN NEW.part=1 BEGIN SELECT RAISE(ABORT,'forced'); END");
  assert.throws(()=>commit(sql),/forced/);
  for(const table of ['workspace_source_parts','publication_python','publication_python_parts'])
    assert.equal(select('SELECT * FROM '+table).length,0);
  assert.equal(select('SELECT * FROM drafts').length,1);
  assert.equal(select('SELECT * FROM publications').length,1);
  db.exec('DROP TRIGGER fail');
  commit(sql);
  const [p]=select("SELECT * FROM publications WHERE id='gct'");
  assert.equal(p.raw,select("SELECT raw FROM drafts WHERE title='General Category Theory'")[0].raw);
  assert.match(p.raw,/^@ada-source:/);
  assert.equal(readWorkspaceSource(select,p.raw),item.raw);
  assert.equal(p.parents,p.ancestors);
  assert.equal(p.parents,'["sets"]');
  assert.equal(p.edition,1);
  assert.equal(p.summary,item.summary);
  assert.deepEqual(Buffer.from(await archiveBytes(select(archiveQuery+' WHERE '+matchingArchive+
    ' ORDER BY c.part'))),archiveData);
  assert.throws(()=>commit(sql),/CHECK constraint/);
  assert.equal(select('SELECT * FROM publications').length,2);
});

test('an exact unlinked draft is reused unchanged, including UTF-8 spanning SQL chunk boundaries',async t=>{
  const {db,select,item,commit}=fixture(t,"x".repeat(39999)+"∀';\n𝕮".repeat(6000));
  db.prepare("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES('draft','a','Custom title',?,4,'yesterday')").run(item.raw);
  item.draft={id:'draft',revision:4,stored:item.raw};
  const sql=await categoryInsert(item);
  const before=select('SELECT * FROM drafts');
  for(const change of ["raw='changed'","source_publication_id='sets'","revision=5"]){
    db.exec('SAVEPOINT edit');
    db.exec("UPDATE drafts SET "+change+" WHERE id='draft'");
    assert.throws(()=>db.exec(sql),/CHECK constraint/);
    db.exec('ROLLBACK TO edit; RELEASE edit');
  }
  commit(sql);
  assert.deepEqual(select('SELECT * FROM drafts'),before);
  const [p]=select("SELECT * FROM publications WHERE id='gct'");
  assert.equal(p.draft_id,'draft');
  assert.equal(p.revision,4);
  assert.equal(p.raw,item.raw);
});

test('category import rejects changes of ownership, edition data, previous sources, and title collisions',async t=>{
  const {db,select,item}=fixture(t);
  const sql=await categoryInsert(item);
  for(const statement of [
    'DELETE FROM workspace_unlimited',
    "UPDATE accounts SET username='new-owner'",
    'UPDATE publications SET use_boolean=1',
    "UPDATE publications SET manuscript_hash='different'",
    "UPDATE publications SET proof_stats=json_object('editionState',json_object('previousSources',json_array()))",
    "INSERT INTO publication_covers(publication_id,cover) VALUES('sets',json_object('title','general category theory'))"
  ]){
    db.exec('BEGIN');
    db.exec(statement);
    assert.throws(()=>db.exec(sql),/CHECK constraint/);
    db.exec('ROLLBACK');
  }
  assert.equal(select('SELECT * FROM publications').length,1);
  await assert.rejects(categoryInsert({...item,raw:'changed'}),/manuscript/);
  await assert.rejects(categoryInsert({...item,archive:{...archive,digest:hash('bad')}}),/archive/);
});

test('a reviewed continuation keeps the old draft, checks the family and honours reserved edition numbers',async t=>{
  const {db,select,item,commit}=fixture(t);
  commit(await categoryInsert({...item,newDraftId:'old'}));
  const old=select("SELECT * FROM publications WHERE id='gct'")[0];
  const text="Theory 1.\n# New section.\n",sourceHash=hash(text);
  const newer={...item,id:'gct2',newDraftId:'new',raw:text,sourceHash,hash:sourceHash,edition:2,
    prior:{id:'gct',hash:item.hash,edition:1,series:'old'},
    proofStats:JSON.stringify({...JSON.parse(item.proofStats),sourceHash})};
  const sql=await categoryInsert(newer);
  for(const change of [
    "UPDATE publications SET next_edition=3 WHERE id='gct'",
    "UPDATE publications SET manuscript_hash='changed' WHERE id='gct'",
    "UPDATE publications SET series_id='d' WHERE id='gct'",
    "INSERT INTO publication_covers(publication_id,cover) VALUES('gct',json_object('title','Other'))"
  ]){
    db.exec('BEGIN');
    db.exec(change);
    assert.throws(()=>db.exec(sql),/CHECK constraint/);
    db.exec('ROLLBACK');
  }
  commit(sql);
  assert.deepEqual(select("SELECT * FROM publications WHERE id='gct'")[0],old);
  assert.equal(select("SELECT raw FROM drafts WHERE id='old'")[0].raw,item.raw);
  assert.equal(select("SELECT source_publication_id FROM drafts WHERE id='new'")[0].source_publication_id,'gct');
  const row=select("SELECT * FROM publications WHERE id='gct2'")[0];
  assert.equal(row.series_id,'old');
  assert.equal(row.edition,2);
  assert.equal(row.raw,text);
  assert.throws(()=>commit(sql),/CHECK constraint/);
});

test('a large private source is read in bounded pages and requires an exact inventory',async t=>{
  const {randomBytes}=await import('node:crypto');
  const {encodeSource}=await import('../worker/workspace-source.mjs');
  const {db,select}=fixture(t);
  const raw=randomBytes(1_400_000).toString('base64');
  const {stored,parts}=await encodeSource(raw);
  assert(parts.some(p=>p.length>950000));
  const put=db.prepare('INSERT INTO workspace_source_parts(source,part,data) VALUES(?,?,?)');
  parts.forEach((p,i)=>put.run(stored,i,p));
  let calls=0;
  const loaded=readWorkspaceSource(sql=>{
    calls++;
    const rows=select(sql);
    assert(Buffer.byteLength(JSON.stringify(rows))<700000);
    return rows;
  },stored);
  assert(calls>parts.length);
  assert.equal(hash(loaded),hash(raw));
  assert.throws(()=>readWorkspaceSource(sql=>select(sql).map(r=>({...r,data:r.data.slice(0,-1)})),stored),
    /Incomplete workspace source part/);
  put.run(stored,parts.length,'extra');
  assert.throws(()=>readWorkspaceSource(select,stored),/unexpected workspace source parts/);
});
