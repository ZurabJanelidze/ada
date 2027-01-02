// Offline rehearsal for --check-sets. Seed old editions and a pinned child,
// publish to SQLite using the D1 statements and read back via the shipping API.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {installCategory} from '../tools/category-deploy.mjs';
import {checkSetsStatements,setsV10 as v10} from '../tools/sets-source.mjs';
import {sha} from '../tools/revision/certify-runtime.mjs?kernel=65';
import worker from '../worker/index.mjs';

export async function checkSets(source,tmp){
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('PRAGMA foreign_keys=ON');
    const dir=new URL('../migrations/',import.meta.url);
    for(const file of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())
      db.exec(readFileSync(new URL(file,dir),'utf8'));
    db.exec("INSERT INTO accounts VALUES('owner','zurabjanelidze','test','test',1,'now');"+
      "INSERT INTO workspace_unlimited VALUES('owner')");
    const {id,title,edition,prior,extraction:lp,certified}=source;
    const [v13,v12,v11]=prior.previousDisplays;
    const versions=[prior,...prior.previousDisplays];
    const history=[id,...versions.map(ref=>ref.id),v10.id,v10.previous],oldPrinciples=v10.parents[0];
    const archived=ref=>readFileSync(new URL('../../Theories/Sets/v'+ref.edition+'/Sets.ada',import.meta.url),'utf8');
    function seed(ref,name,family=null,body='Theory '+name+'.'){
      const draft='old_'+ref.id;
      db.prepare("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES(?,'owner',?,?,1,'now')")
        .run(draft,name,body);
      db.prepare("INSERT INTO publications(id,draft_id,series_id,revision,edition,author,title,raw,manuscript_hash,"+
        "use_boolean,parents,ancestors,summary,published_at,proof_stats) "+
        "VALUES(?,?,?,1,?,'zurabjanelidze',?,?,?,0,?,?,'','now',?)")
        .run(ref.id,draft,family,ref.edition,name,body,ref.hash??sha(body),
          JSON.stringify(ref.parents??[]),JSON.stringify(ref.ancestors??[]),
          JSON.stringify({sourceHash:ref.sourceHash??sha(body),kernel:ref.edition>=11?'65':'60',
            ...(ref.extractions?{editionState:{extractions:ref.extractions}}:{})}));
    }
    seed({id:oldPrinciples,edition:9},'Principles');
    seed(lp,lp.title,'old_'+oldPrinciples,
      readFileSync(new URL('../../Theories/Logical_Principles/Logical_Principles.ada',import.meta.url),'utf8'));
    seed({id:v10.previous,edition:9},title);
    seed(v10,title,'old_'+v10.previous);
    for(const ref of versions){
      const raw=archived(ref);
      assert.equal(sha(raw),ref.sourceHash);
      seed(ref,title,'old_'+v10.previous,raw);
      seed({id:'child'+ref.edition,edition:1,parents:[ref.id],ancestors:[lp.id,ref.id]},'Child of v'+ref.edition);
    }
    seed({id:'child',edition:1,parents:[v10.id],ancestors:[oldPrinciples,v10.id]},'Child');
    const originals=()=>['publications','drafts'].map(table=>db.prepare('SELECT * FROM '+table+' ORDER BY id').all());
    const before=originals();
    const select=(sql,stage)=>{
      assert(stage&&!sql.includes(';'));
      const rows=db.prepare(sql).all();
      assert(Buffer.byteLength(JSON.stringify(rows))<700000);
      return [rows];
    };
    function commit(sql){
      db.exec('BEGIN');
      try{db.exec(sql);db.exec('COMMIT')}catch(error){db.exec('ROLLBACK');throw error}
    }
    const change=(ref,fields)=>"UPDATE publications SET "+fields+" WHERE id='"+ref.id+"'";
    const races=[
      [change(prior,'next_edition=16'),/next edition/],
      [change(prior,'series_id=NULL'),/series/],
      [change(prior,"parents=ancestors"),/predecessor/],
      [change(prior,"ancestors='[]'"),/predecessor/],
      [change(prior,"proof_stats='{}'"),/predecessor/],
      [change(prior,"proof_stats=json_remove(proof_stats,'$.editionState.extractions')"),/predecessor/],
      [change(prior,"manuscript_hash='different'"),/predecessor/],
      [change(v13,"manuscript_hash='"+prior.hash+"'"),/predecessor/],
      [change(v13,"proof_stats=json_remove(proof_stats,'$.editionState.extractions')"),/predecessor/],
      [change(v12,"manuscript_hash='"+source.hash+"'"),/predecessor/],
      [change(v12,"proof_stats=json_set(proof_stats,'$.sourceHash','"+prior.sourceHash+"')"),/predecessor/],
      [change(v11,'series_id=NULL'),/series/],
      [change(v11,"parents=ancestors"),/predecessor/],
      [change(v11,"manuscript_hash='different'"),/predecessor/],
      [change(v11,"proof_stats=json_remove(proof_stats,'$.editionState.extractions')"),/predecessor/],
      [change(v11,"proof_stats=json_set(proof_stats,'$.sourceHash','"+prior.sourceHash+"')"),/predecessor/],
      [change(v10,"manuscript_hash='"+source.hash+"'"),/different edition/],
      [change({id:'child'},"manuscript_hash='"+source.hash+"'"),/different edition/],
      [change(lp,"manuscript_hash='changed'"),/extraction source/],
      [change(lp,"proof_stats='{}'"),/extraction source/],
      [change(lp,"title='Other'"),/extraction source/],
      [change(lp,"parents='[1]'"),/extraction source/],
      ["INSERT INTO publication_covers(publication_id,cover) VALUES('"+lp.id+"','{}')",/extraction source/]
    ];
    let uploads=0;
    const apply=sql=>{
      assert.equal(++uploads,1);
      assert(sql.split('\n').every(s=>Buffer.byteLength(s)<96000));
      // Simulate a changed predecessor or extraction between preflight and write.
      for(const [mutation] of races){
        db.exec('BEGIN');
        db.exec(mutation);
        assert.throws(()=>db.exec(sql),/CHECK constraint/);
        db.exec('ROLLBACK');
      }
      db.exec("CREATE TRIGGER fail_zip BEFORE INSERT ON publication_python_parts "+
        "BEGIN SELECT RAISE(ABORT,'archive failed'); END");
      assert.throws(()=>commit(sql),/archive failed/);
      db.exec('DROP TRIGGER fail_zip');
      assert.deepEqual(originals(),before);
      for(const table of ['publication_python','publication_python_parts','workspace_source_parts'])
        assert.equal(db.prepare('SELECT count(*) AS n FROM '+table).get().n,0);
      commit(sql);
      assert.throws(()=>commit(sql),/CHECK constraint/);
      throw Error('Simulated lost D1 import receipt.');
    };
    const run=(book=source)=>installCategory({source:book,tmp,select,apply,log:()=>{},retryMode:'--publish-sets'});
    for(const [mutation,reason] of races){
      db.exec('BEGIN');
      db.exec(mutation);
      await assert.rejects(run(),reason);
      db.exec('ROLLBACK');
      assert.equal(uploads,0);
    }
    await assert.rejects(run({...source,certified:{...certified,archiveDigest:sha('wrong ZIP')}}),
      /differs from the verified Sets package/);
    await assert.rejects(run({...source,hash:sha('altered manuscript')}),/differs from the verified Sets package/);
    await assert.rejects(run({...source,hash:prior.hash}),/new manuscript/);
    await assert.rejects(run({...source,hash:v13.hash}),/new manuscript/);
    await assert.rejects(run({...source,sourceHash:v11.sourceHash}),/new manuscript/);
    assert.equal(uploads,0);
    await run();
    for(const mutation of [
      change(lp,"proof_stats='{}'"),
      change(v11,"manuscript_hash='changed'"),
      change(v12,"parents=ancestors"),
      change(v13,"manuscript_hash='"+prior.hash+"'"),
      change(prior,"proof_stats=json_set(proof_stats,'$.sourceHash','"+v11.sourceHash+"')"),
      change(source,"manuscript_hash='changed'"),
      change(source,"parents=ancestors"),
      change(source,"proof_stats=json_remove(proof_stats,'$.editionState.extractions')"),
      'UPDATE publication_python SET deductions=deductions+1'
    ]){
      db.exec('BEGIN');
      db.exec(mutation);
      await assert.rejects(run(),/extraction source|predecessor|stored edition differs/);
      db.exec('ROLLBACK');
    }
    await run();
    assert.equal(uploads,1);
    for(const [i,rows] of originals().entries()){
      assert.equal(rows.length,before[i].length+1);
      assert.deepEqual(rows.filter(row=>before[i].some(old=>row.id===old.id)),before[i]);
    }
    const saved=db.prepare("SELECT p.series_id,p.edition,d.source_publication_id FROM publications p "+
      "JOIN drafts d ON d.id=p.draft_id WHERE p.id=?").get(id);
    assert.equal(saved.series_id,'old_'+v10.previous);
    assert.equal(saved.edition,edition);
    assert.equal(saved.source_publication_id,prior.id);
    const env={DB:{prepare:sql=>{
      const bind=(...args)=>({
        all:()=>({results:db.prepare(sql).all(...args)}),
        first:field=>{const row=db.prepare(sql).get(...args);return field?row?.[field]:row}
      });
      return {bind,all:bind().all};
    }}};
    async function request(path){
      const response=await worker.fetch(new Request('https://lab.example/api/publications'+path),env);
      assert.equal(response.status,200,path);
      return response;
    }
    const get=async path=>(await request(path)).json();
    for(const path of ['','?map=1']){
      const {publications,aliases}=await get(path);
      assert.deepEqual(publications.filter(p=>history.includes(p.id)).map(p=>p.id),[id]);
      const latest=publications.find(p=>p.id===id);
      assert.deepEqual(latest.parents,[]);
      assert.deepEqual(latest.extractions,[lp.id]);
      assert.deepEqual(publications.find(p=>p.id==='child').parents,[v10.id]);
      assert.deepEqual(publications.find(p=>p.id==='child').ancestors,[oldPrinciples,v10.id]);
      for(const ref of versions){
        const child=publications.find(p=>p.id==='child'+ref.edition);
        assert.deepEqual(child.parents,[ref.id]);
        assert.deepEqual(child.ancestors,[lp.id,ref.id]);
      }
      if(path==='?map=1')for(const old of history.slice(1))assert.equal(aliases[old],id);
    }
    const {publication:older}=await get('/'+v10.id);
    assert.equal(older.latestId,id);
    assert.deepEqual(older.parents,[oldPrinciples]);
    assert.equal(older.extractions,undefined);
    const {publication:p}=await get('/'+id);
    assert.equal(p.raw,source.raw);
    assert.equal(p.cover.title,title);
    assert.equal(p.version,'v'+edition);
    assert.equal(p.kernel,'65');
    assert.equal(p.latestId,id);
    assert.equal(p.manuscriptHash,source.hash);
    const current=await source.worker.savedManuscript(p.raw);
    assert.equal(current.displays.writer,'leo');
    assert.equal(current.displays.applyCitationSettings,true);
    assert.equal(current.displays.showSpecialisations,false);
    assert.equal(current.displays.showPartNumbers,false);
    for(const ref of versions){
      const {publication:previous}=await get('/'+ref.id);
      assert.equal(previous.latestId,id);
      assert.equal(previous.raw,archived(ref));
      assert.deepEqual(previous.parents,[]);
      assert.deepEqual(previous.extractions,[lp.id]);
      assert.equal(previous.manuscriptHash,ref.hash);
      assert.notEqual(p.manuscriptHash,previous.manuscriptHash);
      assert.notEqual(p.proofStats.sourceHash,previous.proofStats.sourceHash);
      const old=await source.worker.savedManuscript(previous.raw);
      assert(current.body!==old.body);
      assert.equal(old.displays.applyCitationSettings,ref.edition>=13?true:undefined);
      assert.equal(old.displays.showSpecialisations,ref.edition===12);
      assert.equal(old.displays.showPartNumbers,ref.edition===12);
      if(ref===prior){
        checkSetsStatements(old,current);
        const changed=current.body.replace(/^Theorem \(the second power set\) L4\.2\..+$/m,
          'Theorem (the second power set) L4.2. For any A, we have A = A.');
        assert.notEqual(changed,current.body);
        assert.throws(()=>checkSetsStatements(old,{...current,body:changed}),/citation numbers must match/);
      }
    }
    assert.equal(p.proofStats.theorems,source.n);
    assert.equal(p.proofStats.confirmed,source.n);
    assert.equal(p.proofStats.axioms,7);
    assert.equal(p.saturationBadge,certified.scan.saturationBadge);
    assert.deepEqual(p.editions.map(e=>e.id),history);
    assert.deepEqual(p.parents,[]);
    assert.deepEqual(p.ancestors,[lp.id]);
    assert.deepEqual(p.extractions,[lp.id]);
    assert.equal(p.extends,undefined);
    assert.equal(p.pythonReady,true);
    const zip=await request('/'+id+'/python.zip');
    assert(zip.headers.get('Content-Disposition').includes('Sets_v15_Python.zip'));
    assert.equal(sha(Buffer.from(await zip.arrayBuffer())),certified.archiveDigest);
    const reuse=await get('/'+id+'/python-imports');
    assert.equal(reuse.kernel,'65');
    assert.deepEqual(reuse.chain,[{id:lp.id,manuscriptHash:lp.hash},{id,manuscriptHash:source.hash}]);
    assert.equal(reuse.pythonImports.length,2);
    assert(reuse.pythonImports[1].includes('proof_0_1 = ada.argument(imported_1)'));
    assert(reuse.pythonImports[1].includes('imported_2 = ada.argument(common, '));
    console.log('Sets v15 passed local history, statements, extraction, reader, archive, rollback and retry checks. No remote changes.');
  }finally{db.close()}
}
