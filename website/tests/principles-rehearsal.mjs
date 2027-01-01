// Offline integration test for deploy.sh --check-principles. Use the shipping
// Worker and the same append-only SQL as the production maintenance command.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {installCategory} from '../tools/category-deploy.mjs';
import {sha} from '../tools/revision/certify-runtime.mjs?kernel=65';
import worker from '../worker/index.mjs';

export async function checkPrinciples(source,tmp){
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('PRAGMA foreign_keys=ON');
    const dir=new URL('../migrations/',import.meta.url);
    for(const file of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())
      db.exec(readFileSync(new URL(file,dir),'utf8'));
    db.exec("INSERT INTO accounts VALUES('owner','zurabjanelidze','test','test',1,'now');"+
      "INSERT INTO workspace_unlimited VALUES('owner')");
    const {id,prior,title}=source;
    const earlier='ecd1ba48-5cc1-45e8-adf8-9828c0c1cda9';
    function seed(key,name,edition,series,parents=[],ancestors=parents){
      const draft='old_'+key,body='Theory '+name+'.';
      db.prepare("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES(?,'owner',?,?,1,'now')")
        .run(draft,name,body);
      db.prepare("INSERT INTO publications(id,draft_id,series_id,revision,edition,author,title,raw,manuscript_hash,"+
        "use_boolean,parents,ancestors,summary,published_at,proof_stats) "+
        "VALUES(?,?,?,1,?,'zurabjanelidze',?,?,?,0,?,?,'','now',?)")
        .run(key,draft,series,edition,name,body,key===prior.id?prior.hash:sha(body),
          JSON.stringify(parents),JSON.stringify(ancestors),
          key===prior.id?JSON.stringify({sourceHash:prior.sourceHash,kernel:'60'}):'{}');
    }
    // Several drafts share a history. Dependents remain pinned to v9,
    // even though the map resolves references to the latest edition.
    seed(earlier,title,8,null);
    seed(prior.id,title,9,'old_'+earlier);
    seed('sets','Sets',10,null,[prior.id]);
    seed('relations','Relations',6,null,['sets'],[prior.id,'sets']);
    const originals=()=>['publications','drafts'].map(table=>
      db.prepare('SELECT * FROM '+table+' ORDER BY id').all());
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
    const priorRow=" WHERE id='"+prior.id+"'";
    const races=[
      ["UPDATE publications SET next_edition=11"+priorRow,/next edition/],
      ["UPDATE publications SET manuscript_hash='changed'"+priorRow,/predecessor/],
      ["UPDATE publications SET proof_stats='{}'"+priorRow,/predecessor/],
      ["INSERT INTO publication_covers(publication_id,cover) VALUES('"+prior.id+"','{}')",/predecessor/],
      ["UPDATE publications SET series_id=NULL"+priorRow,/edition|series/]
    ];
    let uploads=0;
    const apply=sql=>{
      assert.equal(++uploads,1);
      assert(sql.split('\n').every(s=>Buffer.byteLength(s)<96000));
      for(const [change] of races){
        db.exec('BEGIN');
        db.exec(change);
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
    const options={source,tmp,select,apply,log:()=>{},retryMode:'--publish-principles'};
    for(const [change,reason] of races){
      db.exec('SAVEPOINT changed');
      db.exec(change);
      await assert.rejects(installCategory(options),reason);
      db.exec('ROLLBACK TO changed; RELEASE changed');
      assert.equal(uploads,0);
    }
    const changed={...source,certified:{...source.certified,archiveDigest:sha('different ZIP')}};
    await assert.rejects(installCategory({...options,source:changed}),/verified Principles package/);
    assert.equal(uploads,0);
    await installCategory(options);
    db.exec("SAVEPOINT corrupt; UPDATE publication_python SET deductions=deductions+1");
    await assert.rejects(installCategory(options),/differs from its verified publication package/);
    db.exec("ROLLBACK TO corrupt; RELEASE corrupt");
    await installCategory(options);
    assert.equal(uploads,1);
    for(const [i,rows] of originals().entries()){
      assert.equal(rows.length,before[i].length+1);
      assert.deepEqual(rows.filter(row=>before[i].some(old=>row.id===old.id)),before[i]);
    }
    const saved=db.prepare("SELECT p.series_id,p.edition,d.source_publication_id FROM publications p "+
      "JOIN drafts d ON d.id=p.draft_id WHERE p.id=?").get(id);
    assert.equal(saved.series_id,'old_'+earlier);
    assert.equal(saved.edition,10);
    assert.equal(saved.source_publication_id,prior.id);
    const env={DB:{prepare:sql=>{
      const bind=(...args)=>({
        all:()=>({results:db.prepare(sql).all(...args)}),
        first:field=>{const row=db.prepare(sql).get(...args);return field?row?.[field]:row}
      });
      return {bind,all:bind().all};
    }}};
    async function get(path){
      const response=await worker.fetch(new Request('https://lab.example/api/publications'+path),env);
      assert.equal(response.status,200,path);
      return response.json();
    }
    for(const path of ['','?map=1']){
      const {publications,aliases}=await get(path);
      assert.deepEqual(publications.filter(p=>p.title===title).map(p=>p.id),[id]);
      assert.deepEqual(publications.find(p=>p.id==='sets').parents,[prior.id]);
      assert.deepEqual(publications.find(p=>p.id==='relations').ancestors,[prior.id,'sets']);
      if(path==='?map=1'){
        assert.equal(aliases[prior.id],id);
        assert.equal(aliases[earlier],id);
      }
    }
    const {publication:p}=await get('/'+id);
    assert.equal(p.raw,source.raw);
    assert.equal(p.version,'v10');
    assert.equal(p.kernel,'65');
    assert.equal(p.latestId,id);
    assert.equal(p.manuscriptHash,source.hash);
    assert.equal(p.proofStats.confirmed,source.n);
    assert.equal(p.saturationBadge,source.certified.scan.saturationBadge);
    assert.deepEqual(p.editions.map(e=>e.id),[id,prior.id,earlier]);
    assert.deepEqual(p.parents,[]);
    assert.deepEqual(p.ancestors,[]);
    assert.equal((await get('/'+prior.id)).publication.latestId,id);
    assert.equal(p.pythonReady,true);
    const zip=await worker.fetch(new Request('https://lab.example/api/publications/'+id+'/python.zip'),env);
    assert.equal(zip.status,200);
    assert.match(zip.headers.get('Content-Disposition'),/Principles_v10_Python\.zip/);
    assert.equal(sha(Buffer.from(await zip.arrayBuffer())),source.certified.archiveDigest);
    const reuse=await get('/'+id+'/python-imports');
    assert.equal(reuse.kernel,'65');
    assert.deepEqual(reuse.chain,[{id,manuscriptHash:source.hash}]);
    assert.equal(reuse.pythonImports.length,1);
    assert(reuse.pythonImports[0].startsWith('imported_1 = ada.argument('));
    console.log('Principles v10 passed local history, link, reader, archive, rollback and retry checks. No remote changes.');
  }finally{db.close()}
}
