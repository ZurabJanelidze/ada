// Offline integration test for the prepared packets in the sibling project.
// The public website snapshot deliberately does not contain the manuscripts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {author,primeId,primeBody,programme,reviewedRH} from '../tools/rh-editions.mjs';
import {readWorkspaceSource} from '../tools/workspace-source.mjs';
import {matchingArchive} from '../worker/python.mjs';

const absent=!existsSync(new URL('prepared/RH_Good_Twists.ada.json',programme));
test('prepared RH upload preserves existing editions and installs the next extension without a checker', {skip:absent}, async t=>{
  const temp=mkdtempSync(join(tmpdir(),'rh-upload-'));
  const db=new DatabaseSync(':memory:');
  t.after(()=>{db.close();rmSync(temp,{recursive:true,force:true})});
  const tools=join(temp,'ADA_Website','tools'),local=join(temp,'RH_Programme');
  mkdirSync(tools,{recursive:true});mkdirSync(join(local,'prepared'),{recursive:true});
  // There is no verifier, Worker, editor or Python in this deployment folder.
  for(const name of ['rh-upload.mjs','rh-editions.mjs','rh-sql.mjs'])
    copyFileSync(new URL('../tools/'+name,import.meta.url),join(tools,name));
  const {uploadRH}=await import(pathToFileURL(join(tools,'rh-upload.mjs')));
  const specs=reviewedRH(),last=specs.at(-1);
  function stage({file}){
    for(const path of [file,'prepared/'+file+'.json'])
      copyFileSync(new URL(path,programme),join(local,path));
  }
  specs.slice(0,-1).forEach(stage);
  db.exec('PRAGMA foreign_keys=ON');
  const dir=new URL('../migrations/',import.meta.url);
  for(const file of readdirSync(dir).filter(s=>s.endsWith('.sql')).sort())
    db.exec(readFileSync(new URL(file,dir),'utf8'));
  db.prepare("INSERT INTO accounts VALUES('a',?,'test','test',1,'now')").run(author);
  db.exec("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES('d','a','Private','Untouched',3,'now')");
  db.prepare("INSERT INTO publications(id,draft_id,revision,edition,author,title,raw,manuscript_hash,use_boolean,parents,ancestors,summary,published_at,proof_stats) "+
    "VALUES(?,'d',1,1,?,'Prime','untouched',?,0,'[]','[]','Summary','now','{}')").run(primeId,author,primeBody);
  const reads=[],writes=[];
  const run=()=>uploadRH({log:()=>{},select:sql=>{
    assert.match(sql,/^SELECT p\.id,p\.manuscript_hash AS hash .*WHERE p\.id IN /);
    assert.doesNotMatch(sql,/proof_stats|publication_python|\.raw|workspace_source_parts/i);
    reads.push(sql);
    return [db.prepare(sql).all()];
  },apply:sql=>{
    assert.doesNotMatch(sql,/\b(?:DELETE|UPDATE)\b/);
    assert(sql.split('\n').every(s=>Buffer.byteLength(s)<96000));
    writes.push(sql.length);
    db.exec('BEGIN');
    try{db.exec(sql);db.exec('COMMIT')}catch(error){db.exec('ROLLBACK');throw error}
  }});
  db.exec("INSERT INTO workspace_unlimited(owner) VALUES('a')");
  const snapshot=()=>db.prepare('SELECT id,raw,proof_stats FROM publications ORDER BY id').all();
  await run();
  assert.equal(reads.length,1);assert.equal(writes.length,1);
  const before=snapshot();
  const blockCount=()=>db.prepare('SELECT count(*) AS n FROM workspace_source_parts').get().n;
  const previousBlocks=blockCount();
  db.exec("DELETE FROM workspace_unlimited WHERE owner='a'");
  assert.equal(before.length,specs.length);
  stage(last);
  const prepared=join(local,'prepared',last.file+'.json');
  writeFileSync(prepared,'{"sql":"DELETE FROM publications"}');
  await assert.rejects(run(),/Prepared data changed/);
  stage(last);
  writeFileSync(join(local,last.file),'edited');
  await assert.rejects(run(),/Source changed/);
  stage(last);
  assert.equal(writes.length,1);
  await assert.rejects(run(),/CHECK constraint/);
  assert.deepEqual(snapshot(),before);
  db.exec("INSERT INTO workspace_unlimited(owner) VALUES('a')");
  db.exec("CREATE TRIGGER fail_insert BEFORE INSERT ON publication_python BEGIN SELECT RAISE(ABORT,'forced'); END");
  await assert.rejects(run(),/forced/);
  assert.deepEqual(snapshot(),before);
  assert.equal(blockCount(),previousBlocks);
  db.exec('DROP TRIGGER fail_insert');
  reads.length=0;writes.length=0;
  await run();
  assert.equal(reads.length,1);assert.equal(writes.length,1);
  // Source blocks use hex literals. The archive is already base64. Cap
  // transaction overhead separately from the per-statement size limit.
  const packet=JSON.parse(readFileSync(prepared));
  const payload=packet.archive.parts.join('').length+2*packet.source.parts.join('').length;
  assert(writes[0]>payload && writes[0]<payload+96_000);
  assert.deepEqual(snapshot().filter(row=>row.id!==last.id),before);
  for(const {file,id} of specs.slice(3)){
    const item=JSON.parse(readFileSync(new URL('prepared/'+file+'.json',programme)));
    const row=db.prepare('SELECT p.raw,p.proof_stats,p.structure_lines,a.payload_hash,a.deductions FROM publications p '+
      'JOIN publication_python a ON '+matchingArchive+' WHERE p.id=?').get(id);
    assert.equal(readWorkspaceSource(sql=>db.prepare(sql).all(),row.raw),readFileSync(new URL(file,programme),'utf8'));
    assert.equal(row.proof_stats,item.proofStats);
    assert.equal(row.structure_lines,item.structureLines);
    assert.equal(row.payload_hash,item.archive.digest);
    assert.equal(row.deductions,item.archive.deductions);
    assert.deepEqual(db.prepare('SELECT data FROM publication_python_parts WHERE publication_id=? ORDER BY part')
      .all(id).map(row=>row.data),item.archive.parts);
  }
  await run();
  assert.equal(reads.length,2);assert.equal(writes.length,1);
  db.prepare("UPDATE publications SET manuscript_hash='conflict' WHERE id=?").run(last.id);
  await assert.rejects(run(),/Conflicting RH/);
  assert.equal(writes.length,1);
});

test('a separate preparation restores missing and damaged packets after a checker upgrade', {skip:absent}, async t=>{
  const temp=mkdtempSync(join(tmpdir(),'rh-pack-'));
  t.after(()=>rmSync(temp,{recursive:true,force:true}));
  const tools=join(temp,'ADA_Website','tools'),local=join(temp,'RH_Programme');
  mkdirSync(tools,{recursive:true});mkdirSync(join(local,'prepared'),{recursive:true});
  for(const name of ['rh-package.mjs','rh-editions.mjs'])
    copyFileSync(new URL('../tools/'+name,import.meta.url),join(tools,name));
  const specs=reviewedRH();
  const items=specs.map(({file})=>{
    copyFileSync(new URL(file,programme),join(local,file));
    // Exercise the packaging boundary with the already checked inputs
    // and a deliberately different simulated checker fingerprint.
    const b=JSON.parse(readFileSync(new URL('prepared/'+file+'.json',programme)));
    b.proofStats=JSON.stringify({...JSON.parse(b.proofStats),version:'1'.repeat(64)});
    b.source.parts??=[];
    return b;
  });
  writeFileSync(join(local,'prepared',specs.at(-2).file+'.json'),'damaged');
  const {savePreparedRH}=await import(pathToFileURL(join(tools,'rh-package.mjs')));
  savePreparedRH(items,2);
  for(const {file} of specs){
    const path='prepared/'+file+'.json';
    assert.deepEqual(readFileSync(join(local,path)),readFileSync(new URL(path,programme)));
  }
  items.at(-1).archive.deductions++;
  assert.throws(()=>savePreparedRH(items,2),/Different checked export/);
});

for (const chain of [['I','II'],['I','II','III']]) {
  const volumes=chain.map(v=>'RH_Backwards_'+v+'.ada');
  const current=chain.at(-1);
  test('Backwards '+current+' needs the exact preceding volume and leaves it unchanged', {
    skip:volumes.some(f=>!existsSync(new URL('prepared/'+f+'.json',programme)))
  }, async t=>{
    const {uploadRHBackwards}=await import('../tools/rh-upload.mjs');
    const db=new DatabaseSync(':memory:');
    t.after(()=>db.close());
    db.exec('PRAGMA foreign_keys=ON');
    const dir=new URL('../migrations/',import.meta.url);
    for(const file of readdirSync(dir).filter(s=>s.endsWith('.sql')).sort())
      db.exec(readFileSync(new URL(file,dir),'utf8'));
    db.prepare("INSERT INTO accounts VALUES('a',?,'test','test',1,'now')").run(author);
    db.exec("INSERT INTO workspace_unlimited(owner) VALUES('a')");
    const [prior,packet]=volumes.slice(-2).map(f=>JSON.parse(readFileSync(new URL('prepared/'+f+'.json',programme))));
    const run=volume=>uploadRHBackwards({log:()=>{},apply(sql){
      assert.doesNotMatch(sql,/\b(?:DELETE|UPDATE)\b/);
      assert(sql.split('\n').every(line=>Buffer.byteLength(line)<96000));
      db.exec('BEGIN');
      try{db.exec(sql);db.exec('COMMIT')}catch(error){db.exec('ROLLBACK');throw error}
    }},volume);
    const row=id=>db.prepare('SELECT * FROM publications WHERE id=?').get(id);
    const count=()=>['publications','drafts','publication_python','publication_python_parts','workspace_source_parts']
      .map(name=>db.prepare('SELECT count(*) AS n FROM '+name).get().n);
    await assert.rejects(run(current),/CHECK constraint/);
    assert.deepEqual(count(),[0,0,0,0,0]);
    for(const v of chain.slice(0,-1))await run(v);
    const before=row(prior.id),baseline=count();
    db.prepare("UPDATE publications SET manuscript_hash='mismatch' WHERE id=?").run(prior.id);
    await assert.rejects(run(current),/CHECK constraint/);
    db.prepare('UPDATE publications SET manuscript_hash=? WHERE id=?').run(prior.hash,prior.id);
    db.exec("CREATE TRIGGER simulate_failure BEFORE INSERT ON publication_python_parts BEGIN SELECT RAISE(ABORT,'forced'); END");
    await assert.rejects(run(current),/forced/);
    assert.deepEqual(count(),baseline);
    db.exec('DROP TRIGGER simulate_failure');
    await run(current);
    const after=row(packet.id),installed=count();
    assert.equal(installed[0],chain.length);
    assert.equal(installed[1],chain.length);
    assert.equal(installed[2],chain.length);
    assert.deepEqual(row(prior.id),before);
    assert.equal(after.manuscript_hash,packet.hash);
    assert.equal(after.parents,'[]');
    assert.equal(after.ancestors,'[]');
    assert.deepEqual(JSON.parse(after.proof_stats).editionState.extensions,[prior.id]);
    assert.equal(readWorkspaceSource(sql=>db.prepare(sql).all(),after.raw),readFileSync(new URL(volumes.at(-1),programme),'utf8'));
    const zip=db.prepare('SELECT a.payload_hash,a.deductions FROM publications p JOIN publication_python a ON '+matchingArchive+' WHERE p.id=?').get(packet.id);
    assert.equal(zip.payload_hash,packet.archive.digest);
    assert.equal(zip.deductions,packet.archive.deductions);
    await assert.rejects(run(current),/CHECK constraint/);
    assert.deepEqual(count(),installed);
    assert.deepEqual(row(packet.id),after);
  });
}
