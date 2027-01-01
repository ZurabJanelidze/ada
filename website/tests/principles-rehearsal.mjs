// Offline tests for --check-principles and --check-logical-principles. Use the shipping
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
    const {id,prior,title,edition}=source;
    const renamed=edition===11;
    const v9=renamed?prior.previous:prior.id;
    const earlier='ecd1ba48-5cc1-45e8-adf8-9828c0c1cda9';
    const history=renamed?[id,prior.id,v9,earlier]:[id,v9,earlier];
    const previousRaw=renamed?readFileSync(new URL('../../Theories/Principles/Principles.ada',import.meta.url),'utf8'):null;
    if(renamed)assert.equal(sha(previousRaw),prior.sourceHash);
    function seed(key,name,edition,series,parents=[],ancestors=parents){
      const draft='old_'+key,body=key===prior.id&&previousRaw||'Theory '+name+'.';
      db.prepare("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES(?,'owner',?,?,1,'now')")
        .run(draft,name,body);
      db.prepare("INSERT INTO publications(id,draft_id,series_id,revision,edition,author,title,raw,manuscript_hash,"+
        "use_boolean,parents,ancestors,summary,published_at,proof_stats) "+
        "VALUES(?,?,?,1,?,'zurabjanelidze',?,?,?,0,?,?,'','now',?)")
        .run(key,draft,series,edition,name,body,key===prior.id?prior.hash:sha(body),
          JSON.stringify(parents),JSON.stringify(ancestors),
          key===prior.id?JSON.stringify({sourceHash:prior.sourceHash,kernel:renamed?'65':'60'}):'{}');
    }
    // Several drafts share a history. Dependents remain pinned to v9,
    // even though the map resolves references to the latest edition.
    seed(earlier,'Principles',8,null);
    seed(v9,'Principles',9,'old_'+earlier);
    if(renamed)seed(prior.id,'Principles',10,'old_'+earlier);
    seed('child','Child',1,null,[v9]);
    seed('grandchild','Grandchild',1,null,['child'],[v9,'child']);
    if(renamed)seed('recent','Recent child',1,null,[prior.id]);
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
      ["UPDATE publications SET next_edition="+(edition+1)+priorRow,/next edition/],
      ["UPDATE publications SET title='Other'"+priorRow,/predecessor/],
      ["UPDATE publications SET title='"+title+"' WHERE id='child'",/different edition/],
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
    const options={source,tmp,select,apply,log:()=>{},retryMode:renamed?'--publish-logical-principles':'--publish-principles'};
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
    assert.equal(saved.edition,edition);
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
      assert.deepEqual(publications.filter(p=>history.includes(p.id)).map(p=>[p.id,p.title]),[[id,title]]);
      assert.deepEqual(publications.find(p=>p.id==='child').parents,[v9]);
      assert.deepEqual(publications.find(p=>p.id==='grandchild').ancestors,[v9,'child']);
      if(renamed)assert.deepEqual(publications.find(p=>p.id==='recent').parents,[prior.id]);
      if(path==='?map=1'){
        for(const old of history.slice(1))assert.equal(aliases[old],id);
      }
    }
    const {publication:p}=await get('/'+id);
    assert.equal(p.raw,source.raw);
    assert.equal(p.title,title);
    assert.equal(p.cover.title,title);
    assert.equal(p.version,'v'+edition);
    assert.equal(p.kernel,'65');
    assert.equal(p.latestId,id);
    assert.equal(p.manuscriptHash,source.hash);
    assert.equal(p.proofStats.confirmed,source.n);
    assert.equal(p.saturationBadge,source.certified.scan.saturationBadge);
    assert.deepEqual(p.editions.map(e=>e.id),history);
    assert.deepEqual(p.editions.map(e=>e.title),history.map(key=>key===id?title:'Principles'));
    assert.deepEqual(p.parents,[]);
    assert.deepEqual(p.ancestors,[]);
    for(const key of history.slice(1)){
      const old=(await get('/'+key)).publication;
      assert.equal(old.latestId,id);
      assert.equal(old.title,'Principles');
      assert.equal(old.cover.title,'Principles');
      assert.deepEqual(old.editions.map(e=>e.id),history);
      if(renamed&&key===prior.id)assert.equal(old.raw,previousRaw);
    }
    assert.equal(p.pythonReady,true);
    const zip=await worker.fetch(new Request('https://lab.example/api/publications/'+id+'/python.zip'),env);
    assert.equal(zip.status,200);
    assert(zip.headers.get('Content-Disposition').includes(title.replaceAll(' ','_')+'_v'+edition+'_Python.zip'));
    assert.equal(sha(Buffer.from(await zip.arrayBuffer())),source.certified.archiveDigest);
    const reuse=await get('/'+id+'/python-imports');
    assert.equal(reuse.kernel,'65');
    assert.deepEqual(reuse.chain,[{id,manuscriptHash:source.hash}]);
    assert.equal(reuse.pythonImports.length,1);
    assert(reuse.pythonImports[0].startsWith('imported_1 = ada.argument('));
    console.log(title+' v'+edition+' passed local history, link, reader, archive, rollback and retry checks. No remote changes.');
  }finally{db.close()}
}
