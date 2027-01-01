import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync,inflateRawSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import checker from '../worker/checker.json' with {type:'json'};
import {archiveSql,currentArchives,checkedArchive,refreshPublications} from '../tools/python-release.mjs';
import {publicationHistory} from '../tools/release-checks.mjs';
import {readZip} from './zip-helper.mjs';
import {storedPython,pythonArchive,archiveStatements} from '../worker/python.mjs';
import {importedPython} from '../worker/python-imports.mjs';
import {fixturePython} from './backend-env.mjs';

const hash=text=>createHash('sha256').update(text).digest('hex');
const now='2026-12-19T01:02:03Z';
const base={title:'First Theory',alias:'Base',publicationId:'first',filename:'First.ada',
  inherited:true,parents:[],source:[
    'Theory 1 (First Theory).',
    'Theorem (reflexivity) 1.1. For any x we have x = x.',
    'Let x be arbitrary. Let F() be such that F(x). Conclude F(x). We have shown x = x. We have shown that for any x, we have x = x. QED.',
    'Formulators 1.2. Ka.'
  ].join('\n')};
const child='// @imports '+JSON.stringify([base])+'\nTheory 2 (Child).\n'+
  'Theorem (first reuse) 2.1. For any x we have x = x.\nConclude by reflexivity: for any x we have x = x. QED.';
const gzip=gzipSync('context').toString('base64');
function workerDb(db) {
  return {prepare:sql=>({bind:(...args)=>({all:()=>({results:db.prepare(sql).all(...args)})})})};
}

function setup(t,customizeReplay) {
  const tmp=mkdtempSync(join(tmpdir(),'ada-python-test-'));
  const db=new DatabaseSync(':memory:');
  t.after(()=>{db.close();rmSync(tmp,{force:true,recursive:true});});
  const dir=new URL('../migrations/',import.meta.url);
  for(const filename of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())
    db.exec(readFileSync(new URL(filename,dir),'utf8'));
  const select=sql=>db.prepare(sql).all();
  db.exec(`INSERT INTO accounts VALUES('a','author','s','v',1,'today');
    INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES
      ('book','a','Book','private',2,'today'),('child','a','Child','private',1,'today');`);
  const pub=db.prepare(`INSERT INTO publications
    (id,draft_id,revision,edition,author,title,raw,manuscript_hash,use_boolean,parents,ancestors,summary,published_at)
    VALUES(?,?,?,?,'author',?,?,?,0,?,?,'',?)`);
  const add=(id,draft,n,title,raw,ancestors='[]')=>pub.run(id,draft,n,n,title,raw,hash(raw),ancestors,ancestors,now);
  add('first','book',1,base.title,base.source);
  add('newer','book',2,'Renamed','Theory 1 (Renamed).\nFormulators 1.1. Q().');
  add('child','child',1,'Child',child,'["first"]');
  db.exec(`INSERT INTO publication_covers(publication_id,cover) VALUES('first','{"title":"Corrected cover"}')`);
  const calls=[];
  const check=args=>{
    const get=flag=>args[args.indexOf(flag)+1];
    const {publication:p}=JSON.parse(readFileSync(get('--snapshot'),'utf8'));
    const reused=args.includes('--certified');
    calls.push([p.id,args.includes('--python-only'),reused]);
    if(reused) assert.equal(JSON.parse(readFileSync(get('--certified'),'utf8')).id,'first');
    const py=fixturePython(p.raw);
    customizeReplay?.(p.id,py);
    writeFileSync(get('--python-output'),JSON.stringify(py));
    let sql='';
    if(!args.includes('--python-only')) {
      const stats={version:checker.version,sourceHash:hash(p.raw),provenance:'library',complete:true,pythonImports:1,
        planHash:hash('plan'),contextHash:hash(gzip),axioms:0,confirmed:0,theorems:0,stamps:[]};
      sql=`UPDATE publications SET proof_stats='${JSON.stringify(stats)}' WHERE id='${p.id}';
        INSERT OR REPLACE INTO publication_contexts VALUES
        ('${p.id}','${checker.version}','${stats.sourceHash}','${JSON.stringify(p.ancestors)}',
        '${stats.planHash}','${stats.contextHash}',0,1,'${gzip}');\n`;
    }
    writeFileSync(get('--output'),sql);
  };
  const run=options=>refreshPublications({history:publicationHistory(select),select,tmp,check,
    apply:path=>db.exec(readFileSync(path,'utf8')),log:()=>{},warn:()=>{},...options});
  return {db,select,calls,run,tmp};
}

test('deployment saves every edition, reuses its pinned prefix and skips unchanged ZIPs',async t=>{
  const {select,calls,run,tmp,db}=setup(t);
  const before=select('SELECT id,raw,edition,published_at,ancestors FROM publications');
  await run();
  assert.deepEqual(calls,[['newer',false,false],['first',false,false],['child',false,true]]);
  assert.deepEqual(currentArchives(select),new Set(['first','newer','child']));
  const files=readZip(await checkedArchive(select,'child'));
  assert.deepEqual(files.map(f=>f.name),['ada.py','First_Theory_v1.py','Child_v1.py','README.txt']);
  assert.match(inflateRawSync(files[2].compressed).toString(),/from First_Theory_v1 import theory as imported_1/);
  assert.match(inflateRawSync(files[3].compressed).toString(),/Edition ID  first/);
  calls.length=0;
  await run();
  assert.deepEqual(calls,[]);
  const unchanged=select('SELECT proof_stats FROM publications');
  db.exec("DELETE FROM publication_python_parts WHERE publication_id='first' AND part=0");
  assert.equal(await checkedArchive(select,'first'),null);
  await run();
  assert.deepEqual(calls,[['first',true,false]]);
  assert.deepEqual(select('SELECT proof_stats FROM publications'),unchanged);
  assert.deepEqual(select('SELECT id,raw,edition,published_at,ancestors FROM publications'),before);
  assert.deepEqual(readdirSync(tmp),[]);
  db.exec("UPDATE publication_python_parts SET data='ZmFrZQ==' WHERE publication_id='child' AND part=0");
  assert.equal(await checkedArchive(select,'child'),null);
});

test('a verified edition without an import snapshot keeps its report and ZIP across deployments',async t=>{
  const {db,select,calls,run}=setup(t);
  await run();
  calls.length=0;
  // The independent check can succeed even if the optional import export failed.
  db.exec(`DELETE FROM publication_contexts WHERE publication_id='first';
    UPDATE publications SET proof_stats=json_remove(proof_stats,'$.contextHash','$.planHash','$.pythonImports')
    WHERE id='first';`);
  const reports=select('SELECT id,proof_stats FROM publications');
  const zip=await checkedArchive(select,'first');
  assert.ok(zip?.length);
  await run({apply:()=>assert.fail('An unchanged deployment must not write anything')});
  assert.deepEqual(calls,[]);
  assert.deepEqual(select('SELECT id,proof_stats FROM publications'),reports);
  assert.deepEqual(await checkedArchive(select,'first'),zip);

  // A child that needs a check must still read the parent's source.
  db.exec("DELETE FROM publication_contexts WHERE publication_id='child'");
  await run();
  assert.deepEqual(calls,[['child',false,false]]);
  calls.length=0;
  db.exec("DELETE FROM publication_python_parts WHERE publication_id='first' AND part=0");
  await run();
  assert.deepEqual(calls,[['first',false,false]]);
});

test('a current incomplete report does not cause perpetual attempts to export a ZIP',async t=>{
  const {db,run,calls}=setup(t);
  await run();
  calls.length=0;
  db.exec(`DELETE FROM publication_contexts WHERE publication_id='child';
    DELETE FROM publication_python WHERE publication_id='child';
    UPDATE publications SET proof_stats=json_set(proof_stats,'$.complete',json('false')) WHERE id='child';`);
  await run();
  assert.deepEqual(calls,[]);
  db.exec("UPDATE publications SET proof_stats=json_set(proof_stats,'$.version','previous') WHERE id='child'");
  await run();
  assert.deepEqual(calls,[['child',false,true]]);
});

test('publishing triggers an independent check once, saving a draft does not',async t=>{
  const {db,run,calls}=setup(t);
  await run();
  calls.length=0;
  db.exec("UPDATE drafts SET revision=revision+1,raw='new private draft' WHERE id='child'");
  await run();
  assert.deepEqual(calls,[]);
  db.exec(`DELETE FROM publication_contexts WHERE publication_id='child';
    UPDATE publications SET proof_stats=json_set(
      json_remove(proof_stats,'$.complete','$.contextHash','$.planHash','$.pythonImports'),
      '$.provenance','publisher') WHERE id='child';
    UPDATE publication_python SET provenance='publisher' WHERE publication_id='child';`);
  const messages=[];
  await run({log:message=>messages.push(message)});
  assert.deepEqual(calls,[['child',false,true]]);
  assert.match(messages[0],/Child v1 .*first independent check after publication/);
  calls.length=0;
  await run();
  assert.deepEqual(calls,[]);
});

test('new and older archives count only local deductions, once and without replaying proofs',async t=>{
  const {select,calls,run,tmp,db}=setup(t,(id,py)=>{
    if(id!=='child') return;
    py.bodies[0]+="proof_1 = ada.argument(imported_1)\nproof_1.conclude('parent')\n";
    py.bodies[1]=py.bodies[1].replace('theories =',[
      'proof_2 = ada.argument(theory)',"proof_2.conclude('first')",
      "proof_2._apply('second', full_only=True, outputs=('x',))",
      "proof_2.restate('second')",'theory.conclude(proof_2)','theories ='
    ].join('\n'));
  });
  const counts=()=>select('SELECT deductions FROM publication_python ORDER BY publication_id').map(r=>r.deductions);
  await run();
  assert.deepEqual(counts(),[2,0,0]);
  const before=select('SELECT proof_stats FROM publications');
  const original=select('SELECT * FROM publication_python_parts');
  db.exec("UPDATE publication_python SET deductions=NULL WHERE publication_id IN ('first','child')");
  calls.length=0;
  let reads=0,writes=0;
  const options={
    select:sql=>{if (sql.includes('c.data')) reads++;return select(sql);},
    apply:path=>{writes++;db.exec(readFileSync(path,'utf8'));}
  };
  await run(options);
  assert.deepEqual(counts(),[2,0,0]);
  await run(options);
  assert.deepEqual(calls,[]);
  assert.equal(reads,2);
  assert.equal(writes,1);
  assert.deepEqual(select('SELECT proof_stats FROM publications'),before);
  assert.deepEqual(select('SELECT * FROM publication_python_parts'),original);
  assert.deepEqual(readdirSync(tmp),[]);
});

test('existing editions acquire formulator counts once without rechecking any proof', async t=>{
  const {select,calls,run,db}=setup(t,(id,py)=>{
    if(id!=='child') return;
    py.bodies[0]+="imported_1.assume('[Base[]]')\n";
    py.bodies[1]=py.bodies[1].replace('theories =',[
      "theory.assume('[x][R[]][Base[]][Base[x]]')",
      "theory.introduce('S[]', ('y',), 'R[y]')",'theories ='
    ].join('\n'));
  });
  const reports=()=>select('SELECT id,proof_stats FROM publications ORDER BY id')
    .map(row=>JSON.parse(row.proof_stats));
  await run();
  const before=reports();
  const counts=rows=>rows.map(({formulators,theoremFormulators})=>[formulators,theoremFormulators]);
  assert.deepEqual(counts(before),[[2,1],[0,0],[0,0]]);
  const zip=await checkedArchive(select,'child');
  db.exec("UPDATE publications SET proof_stats=json_remove(proof_stats,'$.formulators','$.theoremFormulators')");
  calls.length=0;
  await run();
  await run({apply:()=>assert.fail('Refreshed counts should not be rewritten')});
  assert.deepEqual(reports(),before);
  assert.deepEqual(await checkedArchive(select,'child'),zip);
  assert.deepEqual(calls,[]);
});

test('deduction backfill skips corrupted or concurrently replaced ZIPs',async t=>{
  const {select,calls,run,db}=setup(t);
  await run();
  calls.length=0;
  db.exec(`UPDATE publication_python SET deductions=NULL;
    UPDATE publication_python_parts SET data='ZmFrZQ==' WHERE publication_id='child' AND part=0`);
  await assert.rejects(run({apply:path=>{
    db.exec(`UPDATE publication_python SET payload_hash='changed' WHERE publication_id='first';
      UPDATE publication_python SET deductions=9 WHERE publication_id='newer'`);
    db.exec(readFileSync(path,'utf8'));
  }}),/Pending editions: 1/);
  assert.deepEqual(calls,[]);
  assert.deepEqual(select('SELECT deductions FROM publication_python ORDER BY publication_id').map(r=>r.deductions),[null,null,9]);
});

test('publisher archives cannot count as independently checked and failed deployments retry only missing work',async t=>{
  const {db,select,calls,run}=setup(t);
  await run();
  calls.length=0;
  db.exec("UPDATE publication_python SET provenance='publisher' WHERE publication_id='first'");
  assert(!currentArchives(select).has('first'));
  await assert.rejects(run({check(){throw Error('interrupted');}}),/Pending editions: 1/);
  assert(!currentArchives(select).has('first'));
  await run();
  assert.deepEqual(calls,[['first',true,false]]);
  assert((await checkedArchive(select,'first')).length>0);
  db.exec("UPDATE publications SET proof_stats=json_set(proof_stats,'$.complete',json('false')) WHERE id='first'");
  assert.equal(await storedPython(workerDb(db),'first'),null);
});

test('Python archives use safe distinct module names and only the core runtime',async()=>{
  const items=['../Lógic','logic','123'].map((title,i)=>({id:'x'+i,title,version:'v1'}));
  const replay=fixturePython('// @imports [{},{}]\n');
  const archive=await pythonArchive(items,replay);
  const files=readZip(Buffer.from(archive.parts.join(''),'base64'));
  assert.deepEqual(files.map(f=>f.name),['ada.py','Logic_v1.py','logic_v1_2.py','Theory_123_v1.py','README.txt']);
  assert.doesNotMatch(inflateRawSync(files[1].compressed).toString(),/ADA_Boolean|boolean_theory/);
  assert.match(inflateRawSync(files[3].compressed).toString(),/from logic_v1_2 import theory as imported_2/);
  await assert.rejects(pythonArchive(items,replay,true),/Boolean add-on/);
  await assert.rejects(pythonArchive(items,{...replay,boolean:true}),/Boolean add-on/);
  await assert.rejects(pythonArchive(items,{...replay,useBoolean:true}),/Boolean add-on/);
});

test('v65 reopens consecutive sibling extractions on the same logical parent',async t=>{
  const items=['Base','Source','First','Second','Child'].map((title,i)=>({id:'x'+i,title,version:'v1'}));
  const archive=async bodies=>{
    const result=await pythonArchive(items.slice(0,bodies.length),{bodies,kernel:'65'},false,'65');
    return Buffer.from(result.parts.join(''),'base64');
  };
  const root="theme='theory', auto_declare=True)";
  const sibling=index=>[
    'proof_0_1 = ada.argument(imported_'+index+')',
    "proof_0_1.restate('[P[a]]')",'proof_0_1.end()',
    'theory = ada.argument(imported_1, '+root,
    'theory.rewrite(ada.close(proof_0_1))',"theory.assume('[P[a]]')",
    'theories = (theory,)'
  ].join('\n');
  const first=await archive([
    'imported_1 = ada.argument('+root+"\nimported_1.assume('[P[]][a]')",
    'imported_2 = ada.argument(imported_1, '+root+"\nimported_2.assume('[P[a]]')",
    sibling(2)
  ]);
  const imports=await importedPython(first,3,'65');
  await assert.rejects(archive([...imports,sibling(3).replace('imported_1','imported_2')]),/Invalid Python replay/);
  const second=await archive([...imports,sibling(3)]);
  const child=await archive([...await importedPython(second,4,'65'),
    'theory = ada.argument(imported_4, '+root+"\ntheory.restate('[P[a]]')\ntheories = (theory,)"]);
  const tmp=mkdtempSync(join(tmpdir(),'ada-extract-test-'));
  t.after(()=>rmSync(tmp,{force:true,recursive:true}));
  for(const file of readZip(child))writeFileSync(join(tmp,file.name),inflateRawSync(file.compressed));
  const result=spawnSync('python3',['-B','Child_v1.py'],{cwd:tmp,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
});

test('ZIPs embed exactly the selected trusted kernel and reject mismatched replays',async()=>{
  const items=[{id:'first',title:base.title,version:'v1'}], replay=fixturePython(base.source);
  const old=await pythonArchive(items,replay);
  const expected53=JSON.parse(readFileSync(new URL('../worker/runtime.json',import.meta.url)))['ada.py'];
  for(const kernel of ['53','54','55','57','58','59','60','61','62','63','64','65']) {
    const source=kernel==='53' ? expected53 :
      readFileSync(new URL('../src/editor/ada_v'+kernel+'.py',import.meta.url),'utf8');
    const archive=await pythonArchive(items,{...replay,kernel,'ada.py':'wrong',runtime:'wrong'},false,kernel);
    const [runtime]=readZip(Buffer.from(archive.parts.join(''),'base64'));
    assert.equal(runtime.name,'ada.py');
    assert.equal(hash(inflateRawSync(runtime.compressed)),hash(source));
    if(kernel==='53') assert.equal(archive.digest,old.digest);
    else await assert.rejects(pythonArchive(items,replay,false,kernel),/kernel/);
    for(const other of ['53','54','55','57','58','59','60','61','62','63','64','65',null,Number(kernel)]) {
      if(other!==kernel)
        await assert.rejects(pythonArchive(items,{...replay,kernel:other},false,kernel),/kernel/);
    }
  }
  for(const kernel of ['56','__proto__','constructor',55,null]) {
    await assert.rejects(pythonArchive(items,{...replay,kernel},false,kernel),/kernel/);
  }
});

test('stored downloads keep their own checker and old ZIPs survive a checker change',async t=>{
  const {db,select}=setup(t), client=workerDb(db);
  const edition={id:'first',title:base.title,version:'v1'};
  for(const kernel of ['53','54','55','57','58','59','60','61','62','63','64','65']) {
    const replay={...fixturePython(base.source),kernel};
    const archive=await pythonArchive([edition],replay,false,kernel);
    const report={kernel,version:checker.kernels[kernel],sourceHash:hash(base.source)};
    db.exec("DELETE FROM publication_python WHERE publication_id='first'");
    db.prepare("UPDATE publications SET proof_stats=? WHERE id='first'").run(JSON.stringify(report));
    for (const statement of archiveStatements(client,'first',archive)) statement.all();
    assert.equal(select("SELECT checker_version FROM publication_python")[0].checker_version,report.version);
    assert.equal(hash(await storedPython(client,'first')),archive.digest);
    db.exec("UPDATE publications SET proof_stats=json_set(proof_stats,'$.version','earlier') WHERE id='first'");
    assert.equal(await storedPython(client,'first'),null);
    db.exec("UPDATE publication_python SET checker_version='earlier' WHERE publication_id='first'");
    assert.equal(hash(await storedPython(client,'first')),archive.digest);
    if(kernel==='53') {
      db.exec("UPDATE publications SET proof_stats=json_remove(json_set(proof_stats,'$.version','later'),'$.kernel') WHERE id='first'");
      assert.equal(hash(await storedPython(client,'first')),archive.digest);
    }
  }
});

test('v53 maintenance leaves other kernels and their certificates untouched, including stale writes',async t=>{
  const {db,select,run,calls}=setup(t);
  await run();
  const history=publicationHistory(select), editions=new Map(history.map(e=>[e.id,e]));
  calls.length=0;
  for(const [id,kernel] of [['first','54'],['child','55'],['newer','57']]) {
    const entry=editions.get(id);
    const raw=select("SELECT raw FROM publications WHERE id='"+id+"'")[0].raw;
    const replay=fixturePython(raw);
    const stale=await archiveSql({...entry,raw},editions,replay);
    // Keep the v53 checker digest and identical source to exercise the
    // independent kernel guard even for a malformed or stale report.
    db.prepare("UPDATE publications SET proof_stats=json_set(proof_stats,'$.kernel',?,"+
      "'$.editionState',json(?)) WHERE id=?").run(kernel,'{"adaProofs":["1.1"]}',id);
    db.prepare("UPDATE publication_python SET deductions=NULL WHERE publication_id=?").run(id);
    assert(!currentArchives(select).has(id));
    assert.equal(await checkedArchive(select,id),null);
    const before=select("SELECT * FROM publication_python WHERE publication_id='"+id+"'");
    db.exec(stale.sql);
    assert.deepEqual(select("SELECT * FROM publication_python WHERE publication_id='"+id+"'"),before);
    const tagged={...entry,raw,proofStats:{...entry.proofStats,kernel}};
    await assert.rejects(archiveSql(tagged,editions,replay),/kernel 53/);
    await assert.rejects(archiveSql({...entry,raw},editions,{...replay,kernel}),/kernel/);
    db.prepare("UPDATE publications SET proof_stats=json_set(proof_stats,'$.provenance','publisher',"+
      "'$.version',?) WHERE id=?").run(checker.kernels[kernel],id);
  }
  const before=select('SELECT id,proof_stats FROM publications');
  await run({apply:()=>assert.fail('Cross-kernel maintenance')});
  assert.deepEqual(calls,[]);
  assert.deepEqual(select('SELECT id,proof_stats FROM publications'),before);
});

test('manual maintenance never applies reports from a different kernel replay',async t=>{
  const {select,run}=setup(t,(_,replay)=>{replay.kernel='55';});
  await assert.rejects(run(),/Pending editions: 3/);
  assert.deepEqual(select('SELECT id FROM publications WHERE proof_stats IS NOT NULL'),[]);
  assert.deepEqual(select('SELECT * FROM publication_contexts'),[]);
  assert.deepEqual(select('SELECT * FROM publication_python'),[]);
});

test('backfill refuses a legacy Boolean manuscript even with unmarked replay data',async()=>{
  const edition={id:'first',title:base.title,version:'v1',ancestors:[]};
  const editions=new Map([[edition.id,edition]]);
  for(const newline of ['\n','\r','\r\n']){
    const raw='\uFEFF// @use ADA_Boolean'+newline+base.source;
    await assert.rejects(archiveSql({...edition,raw},editions,fixturePython(raw)),/Boolean add-on/);
  }
});

// Opt in to the real isolated publication worker on machines with PySide6.
test('v65 publication checks formal section boundaries and replays the extracted proof',
    {skip:!process.env.ADA_PYTHON},async t=>{
  const python=process.env.ADA_PYTHON;
  const source=[
    '// @displays v1 {"writer":"leo","enabled":true,"entries":[]}',
    'Theory (Order).','Formulators. P(), a.',
    'Section (First).','Axiom (Private). P(a).','Subsection (Inside).',
    'Theorem (Original). P(a).','Proof. Conclude P(a). QED.',
    'End Subsection.','End Section.','Section (Second).','Axiom. P(a).',
    'Theorem. P(a).','Proof. By Theorem A1.1, P(a). QED.','End Section.'
  ].join('\n');
  function check(input){
    const code=`import json, sys
sys.path.insert(0, 'tools')
from check_editions import check
print(json.dumps(check(sys.stdin.read(), [], produce_python=True, kernel='65')))`;
    const result=spawnSync(python,['-B','-c',code],{input,encoding:'utf8',timeout:120000});
    assert.equal(result.status,0,result.stderr);
    return JSON.parse(result.stdout);
  }
  const report=check(source);
  assert.equal(report.complete,true);
  assert.equal(report.confirmed,2);
  assert.match(report.python.bodies[0],/theory\.rewrite\(ada\.close\(p\d+\)\)/);
  const archive=await pythonArchive([{id:'order',title:'Order',version:'v1'}],report.python,false,'65');
  const tmp=mkdtempSync(join(tmpdir(),'ada-formal-sections-'));
  t.after(()=>rmSync(tmp,{force:true,recursive:true}));
  for(const file of readZip(Buffer.from(archive.parts.join(''),'base64')))
    writeFileSync(join(tmp,file.name),inflateRawSync(file.compressed));
  const result=spawnSync(python,['-B','Order_v1.py'],{cwd:tmp,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const missing=check(source.replace('Axiom. P(a).\n',''));
  assert.equal(missing.complete,false);
  assert.equal(missing.confirmed,1);
});

test('each checked kernel executes its own inherited Python archive',{skip:!process.env.ADA_PYTHON},async t=>{
  const python=process.env.ADA_PYTHON;
  const check=`import json, sys
sys.path.insert(0, 'tools')
from check_editions import check
report = check(sys.stdin.read(), ['first'], produce_python=True, kernel=sys.argv[1])
print(json.dumps(report))`;
  const items=[{id:'first',title:base.title,version:'v1'},{id:'child',title:'Child',version:'v1'}];
  for(const kernel of ['53','54','55','57','58','59','60','61','62','63','64','65']) {
    // Exercise an application that v57 and later can replay correctly. Its
    // constant replacement drops Z's input and must keep the pin in false.
    let input=['57','58','59','60','61','62','63','64','65'].includes(kernel) ? [child,
      'Axiom 2.2. If we are given (X(x) or Y(y) implies Z(z)) then (X(x) implies Z(z)), (Y(y) implies Z(z)).',
      'Theorem 2.3. If we are given (X(x) or Y(y)) is false then X(x) is false and Y(y) is false.',
      'Assume we are given (X(x) or Y(y)) is false. Conclude by Axiom 2.2 with false for Z(): X(x) is false and Y(y) is false. QED.'
    ].join('\n') : child;
    // Preserve both forms on export, even when they make the same deduction.
    if (['58','59','60','61','62','63','64','65'].includes(kernel)) input+=[
      '', 'Formulators 2.4. a, V(,), P(), Q().',
      'Axiom 2.5. For any F(), F(a).',
      'Theorem 2.6. V(P(a),Q(a)).',
      'Conclude by Axiom 2.5 with V(P(),Q()): V(P(a),Q(a)). QED.',
      'Theorem 2.7. V(a,a).',
      'Conclude by Axiom 2.5 with (x) ↦ (V(x,x)): V(a,a). QED.'
    ].join('\n');
    if (['60','61','62','63','64','65'].includes(kernel)) input+=[
      '', 'Axiom 2.8. For any x, if P(x) then Q(x).',
      'Axiom 2.9. P(a).',
      'Theorem 2.10. P(a), Q(a), V(a,a).',
      'Conclude as in Axiom 2.9 and by Axiom 2.8 with a and by Axiom 2.5 with V(,): P(a), Q(a), V(a,a). QED.',
      'Theorem 2.11. V(a,P(a)).',
      'Deduce by Axiom 2.5 with [x][F[x]]%[V[x][P[x]]]: V(a,P(a)). QED.',
      'Theorem 2.12. If P(a) then P(a).',
      'Assume P(a). Goal P(a), Q(a). Conclude P(a). QED.'
    ].join('\n');
    if (['63','64','65'].includes(kernel)) input+=[
      '', 'Theorem 2.13. [:[P[a]]].',
      'Proof. Assume nothing. Conclude as in Axiom 2.9. QED.',
      'Theorem 2.14. Truth.',
      'Proof. Assume nothing. Conclude nothing. QED.',
      'Theorem 2.15. [[P[a]]:].',
      'Proof. Assume P(a). Conclude nothing. QED.'
    ].join('\n');
    const result=spawnSync(python,['-B','-c',check,kernel],{encoding:'utf8',input,timeout:120000});
    assert.equal(result.status,0,result.stderr);
    const report=JSON.parse(result.stdout);
    assert.equal(report.complete,true);
    assert.equal(report.confirmed,['63','64','65'].includes(kernel)?10:['60','61','62'].includes(kernel)?7:['58','59'].includes(kernel)?4:kernel==='57'?2:1);
    if (['60','61','62','63','64','65'].includes(kernel)) {
      const steps=report.python.bodies.at(-1).split('\n');
      assert.ok(steps.some(line=>['61','62','63','64','65'].includes(kernel) ? line.endsWith(".comment('[P[a]][Q[a]]')") :
        line==="ada.note('[P[a]][Q[a]]', 'Goal')"));
      const combined=steps.filter(line=>line.includes('.rewrite('));
      assert.equal(combined.length,1);
      assert.equal(combined[0].match(/ada\.use\(/g)?.length,2);
      assert.ok(combined[0].includes('ada.cite('));
      const deduced=steps.filter(line=>line.includes('.deduce('));
      assert.equal(deduced.length,1);
      assert.ok(deduced[0].includes('.deduce(ada.use('));
      assert.ok(deduced[0].includes('[x][F[x]]%[V[x][P[x]]]'));
    }
    if (['58','59','60','61','62','63','64','65'].includes(kernel)) {
      const steps=report.python.bodies.at(-1);
      assert.ok(steps.includes("'V[P[]][Q[]]'"));
      assert.ok(steps.includes("ada.abstract(('x',), 'V[x][x]')"));
    }
    assert.equal(report.version??checker.version,checker.kernels[kernel]);
    const archive=await pythonArchive(items,report.python,false,kernel);
    // Four individual applications and one combined application. Each of
    // the seven attached proofs in v62 also applies its closed inference
    // to recover the theorem. The parent's deductions count separately.
    if (['60','61'].includes(kernel)) assert.equal(archive.deductions,5);
    if (['63','64','65'].includes(kernel)) {
      const source=report.python.bodies.at(-1);
      assert.equal(source.match(/\.assume\(''\)$/gm)?.length,2);
      assert.equal(source.match(/\.conclude\(''\)$/gm)?.length,2);
      assert.match(source,/^claim_\d+ = '\[:\]'$/m);
      assert.doesNotMatch(source,/, apply=True\)$/m);
      assert.equal(archive.deductions,5);
    }
    if (kernel==='62') {
      assert.equal(report.python.bodies.at(-1).match(/, apply=True\)$/gm)?.length,7);
      assert.equal(archive.deductions,12);
    }
    const tmp=mkdtempSync(join(tmpdir(),'ada-checked-zip-'));
    t.after(()=>rmSync(tmp,{force:true,recursive:true}));
    for (const file of readZip(Buffer.from(archive.parts.join(''),'base64')))
      writeFileSync(join(tmp,file.name),inflateRawSync(file.compressed));
    const run=spawnSync(python,['-I','-B',join(tmp,'Child_v1.py')],{encoding:'utf8',timeout:120000});
    assert.equal(run.status,0,run.stderr);
    if (['58','59','60','61','62','63','64','65'].includes(kernel)) {
      // Execute the extracted runtime and distinguish the versions by behaviour.
      const inspect=spawnSync(python,['-I','-B','-c',`
import sys
sys.path.insert(0,sys.argv[1])
import ada
rule='[P[a]]:[Q[a]]'
assert ada.isInf(rule)
assert ada.isArg(rule) == (sys.argv[2] in ('59', '60', '61', '62', '63', '64', '65'))
assert ada.isInf('!'+rule) == (sys.argv[2] in ('59', '60', '61', '62', '63', '64', '65'))
assert ada.isArg('!'+rule)
assert hasattr(ada.argument, 'rewrite') == (sys.argv[2] in ('60', '61', '62', '63', '64', '65'))
assert hasattr(ada.argument, 'deduce') == (sys.argv[2] in ('60', '61', '62', '63', '64', '65'))
assert hasattr(ada.argument, 'comment') == (sys.argv[2] in ('61', '62', '63', '64', '65'))
if sys.argv[2] in ('61', '62', '63', '64', '65'):
    ada.notebook(printing=False,mode='console')
    p=ada.argument(auto_declare=False)
    c=ada.argument(p,auto_declare=False)
    c.assume('[[]]')
    c.restate('[[]]')
    c.end()
    p.conclude(c)
    assert p.end() == ('[:[[[]]:[[]]]]' if sys.argv[2] == '62' else '[[[]]:[[]]]')
    if sys.argv[2] in ('63', '64', '65'):
        a=ada.argument(auto_declare=False)
        a.assume('a','P[]','P[a]')
        b=ada.argument(a)
        b.assume(ada.N)
        b.restate('P[a]')
        assert b.end() == '[:[P[a]]]'
        for premise, result in (('', '[:]'), ('[]', '[[]:]'), ('P[a]', '[[P[a]]:]')):
            child=ada.argument(a)
            child.assume(premise)
            child.conclude('')
            assert child.end() == result
        assert not ada.evidenceEquivalence('[:]', '[:[x]]')
        assert not ada.evidenceEquivalence('[:]', '[[]:]')
        if sys.argv[2] in ('64', '65'):
            first=ada.argument(a)
            first.assume()
            first.conclude(ada.N)
            first.end()
            second=ada.argument(a)
            second.rewrite(ada.close(first))
            assert second.end() == '[:]'
`,tmp,kernel],{encoding:'utf8',timeout:120000});
      assert.equal(inspect.status,0,inspect.stderr);
    }
  }
});

test('Terminal backfill with the real engine and SQLite',{skip:!process.env.ADA_PYTHON},async t=>{
  const {select,run,tmp}=setup(t);
  const python=process.env.ADA_PYTHON;
  const execute=(...args)=>{
    const result=spawnSync(python,['-B',...args],{encoding:'utf8',timeout:120000});
    assert.equal(result.status,0,result.stderr);
  };
  let checked=0;
  const check=args=>{
    checked++;
    execute('tools/backfill_editions.py',...args);
    if(args.includes('--certified')){
      const data=JSON.parse(readFileSync(args[args.indexOf('--python-output')+1],'utf8'));
      assert.match(data.bodies[0],/^imported_1 = ada.argument/);
    }
  };
  await run({check,warn:console.error});
  await run({check});
  assert.equal(checked,3);
  const zip=join(tmp,'edition.zip');
  writeFileSync(zip,await checkedArchive(select,'child'));
  execute('-m','zipfile','-e',zip,tmp);
  execute('-I',join(tmp,'Child_v1.py'));
});
