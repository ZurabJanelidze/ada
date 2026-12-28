// Local only. Verify the actual linked payloads, including transaction
// rollback and recovery if the acknowledgement was lost after commit.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {installCategory,categorySource} from '../tools/category-deploy.mjs';
import {sha} from '../tools/revision/certify-runtime.mjs';
import worker from '../worker/index.mjs';

export async function checkAlgebra(sources,tmp){
  console.log('Rehearsing both first editions locally.');
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('PRAGMA foreign_keys=ON');
    const dir=new URL('../migrations/',import.meta.url);
    for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())
      db.exec(readFileSync(new URL(f,dir),'utf8'));
    db.exec("INSERT INTO accounts VALUES('owner','zurabjanelidze','test','test',1,'now');"+
      "INSERT INTO workspace_unlimited VALUES('owner')");
    const byAlias=new Map();
    // Seed from the released parent independently. Using the child itself
    // as the baseline would also accept the superseded Sets proofs.
    const {m}=await categorySource(tmp);
    const category={...sources[0].m.imports.at(-1),source:m.body};
    for(const item of [...m.imports,category]){
      const id=item.publicationId;
      const ancestors=item.parents.map(alias=>byAlias.get(alias));
      assert(ancestors.every(Boolean));
      byAlias.set(item.alias,id);
      const edition=Number(item.filename.match(/_v(\d+)\.ada$/)?.[1]||1);
      db.prepare("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES(?,'owner',?,?,1,'now')")
        .run(id,item.title,item.source);
      db.prepare("INSERT INTO publications(id,draft_id,revision,edition,author,title,raw,manuscript_hash,"+
        "use_boolean,parents,ancestors,summary,published_at,proof_stats) "+
        "VALUES(?,?,1,?,'zurabjanelidze',?,?,?,0,'[]',?,'','now','{}')")
        .run(id,id,edition,item.title,item.source,sha(item.source),JSON.stringify(ancestors));
    }
    const select=(sql,stage)=>{
      assert(stage&&!sql.includes(';'));
      const rows=db.prepare(sql).all();
      assert(Buffer.byteLength(JSON.stringify(rows))<700000);
      return [rows];
    };
    const commit=sql=>{
      db.exec('BEGIN');
      try{db.exec(sql);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
    };
    let uploads=0;
    const apply=sql=>{
      assert.equal(++uploads,1);
      assert(sql.split('\n').every(s=>Buffer.byteLength(s)<96000));
      db.exec("CREATE TRIGGER fail_abelian BEFORE INSERT ON publication_python_parts "+
        "WHEN NEW.publication_id='"+sources[1].id+"' AND NEW.part=1 BEGIN SELECT RAISE(ABORT,'forced failure'); END");
      assert.throws(()=>commit(sql),/forced failure/);
      for(const table of ['publications','drafts','publication_python_parts'])
        assert.equal(db.prepare('SELECT count(*) AS n FROM '+table).get().n,table==='publication_python_parts'?0:8);
      db.exec('DROP TRIGGER fail_abelian');
      commit(sql);
      assert.throws(()=>commit(sql),/CHECK constraint/);
      throw Error('Simulated loss of the import receipt');
    };
    const log=text=>console.log(text.replace(/https:\/\/ada-library\.pages\.dev\/\S+/,'(local only)'));
    db.exec('SAVEPOINT stale');
    db.prepare('UPDATE publications SET manuscript_hash=? WHERE id=?')
      .run('e9ad86ddc72a852c2adfff1cc31f31dcd4ff1f5e04a99b19da75072d6860a0ad',m.imports[1].publicationId);
    await assert.rejects(installCategory({sources,tmp,select,apply,log:()=>{}}),/embedded Sets text/);
    assert.equal(uploads,0);
    db.exec('ROLLBACK TO stale; RELEASE stale');
    await installCategory({sources,tmp,select,apply,log});
    await installCategory({sources,tmp,select,apply,log});
    assert.equal(uploads,1);
    const env={DB:{prepare:sql=>({bind:(...args)=>({
      all:()=>({results:db.prepare(sql).all(...args)}),
      first:field=>{const row=db.prepare(sql).get(...args);return field?row?.[field]:row}
    })})}};
    for(const book of sources){
      const response=await worker.fetch(new Request('https://lab.example/api/publications/'+book.id),env);
      assert.equal(response.status,200);
      const {publication:p}=await response.json();
      assert(p.raw===book.raw&&p.proofStats.confirmed===book.n&&p.proofStats.axioms===0&&p.saturationBadge===book.grade);
      assert.deepEqual(p.parents,[book.m.imports.at(-1).publicationId]);
      assert.deepEqual(p.ancestors,book.m.imports.map(i=>i.publicationId));
    }
    console.log('Both local reader checks, rollback and duplicate checks passed. No remote changes.');
  }finally{db.close()}
}
