// Offline rehearsal with the real manuscripts, Worker and migration schema.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {installCategory} from '../tools/category-deploy.mjs';
import {sha} from '../tools/revision/certify-runtime.mjs';
import worker from '../worker/index.mjs';

export async function checkPointed(sources,tmp){
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('PRAGMA foreign_keys=ON');
    const dir=new URL('../migrations/',import.meta.url);
    for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())
      db.exec(readFileSync(new URL(f,dir),'utf8'));
    db.exec("INSERT INTO accounts VALUES('owner','zurabjanelidze','test','test',1,'now');"+
      "INSERT INTO workspace_unlimited VALUES('owner')");
    const old=new URL('../../Theories/Normal_Projections_Direct/Normal_Projections_Direct.ada',import.meta.url);
    const {imports}=await sources[0].worker.savedManuscript(readFileSync(old,'utf8'));
    assert.equal(imports.length,10);
    const known=new Map();
    for(const [i,book] of imports.entries()){
      const id=book.publicationId;
      const ancestors=book.parents.map(alias=>known.get(alias));
      assert(ancestors.every(Boolean));
      known.set(book.alias,id);
      const draft='original_'+i;
      db.prepare("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES(?,'owner',?,?,1,'now')")
        .run(draft,book.title,book.source);
      const edition=Number(book.filename.match(/_v(\d+)\.ada$/)?.[1]||1);
      db.prepare("INSERT INTO publications(id,draft_id,series_id,revision,edition,author,title,raw,manuscript_hash,"+
        "use_boolean,parents,ancestors,summary,published_at,proof_stats) "+
        "VALUES(?,?,?,1,?,'zurabjanelidze',?,?,?,0,'[]',?,'','now','{}')")
        .run(id,draft,i===8?null:draft,edition,book.title,book.source,sha(book.source),JSON.stringify(ancestors));
    }
    const select=(sql,stage)=>{
      assert(stage&&!sql.includes(';'));
      const rows=db.prepare(sql).all();
      assert(Buffer.byteLength(JSON.stringify(rows))<700000);
      return [rows];
    };
    const log=text=>console.log(text.replace(/https:\/\/ada-library\.pages\.dev\/\S+/,'(local only)'));
    const count=table=>db.prepare('SELECT count(*) AS n FROM '+table).get().n;
    const before=()=>db.prepare("SELECT * FROM publications WHERE draft_id LIKE 'original_%' ORDER BY id").all();
    const originals=before();
    let uploads=0;
    function commit(sql){
      db.exec('BEGIN');
      try{db.exec(sql);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
    }
    const apply=sql=>{
      assert.equal(++uploads,1);
      assert(sql.split('\n').every(s=>Buffer.byteLength(s)<96000));
      db.exec("UPDATE publications SET next_edition=3 WHERE draft_id='original_9'");
      assert.throws(()=>commit(sql),/CHECK constraint/);
      db.exec("UPDATE publications SET next_edition=NULL WHERE draft_id='original_9'");
      db.exec("CREATE TRIGGER fail_paper BEFORE INSERT ON publication_python_parts "+
        "WHEN NEW.publication_id='"+sources[3].id+"' AND NEW.part=1 BEGIN SELECT RAISE(ABORT,'last upload failed'); END");
      assert.throws(()=>commit(sql),/last upload failed/);
      db.exec('DROP TRIGGER fail_paper');
      assert.equal(count('publications'),10);
      assert.equal(count('drafts'),10);
      assert.equal(count('workspace_source_parts')+count('publication_python')+count('publication_python_parts'),0);
      commit(sql);
      assert.throws(()=>commit(sql),/CHECK constraint/);
      throw Error('Simulated lost D1 import receipt.');
    };
    const options={sources,tmp,select,apply,log,retryMode:'--publish-pointed'};
    // Stale parent and a deleted successor with a reserved edition number.
    for(const change of [
      "UPDATE publications SET manuscript_hash='changed' WHERE draft_id='original_7'",
      "UPDATE publications SET next_edition=3 WHERE draft_id='original_7'"
    ]){
      db.exec('SAVEPOINT changed');
      db.exec(change);
      await assert.rejects(installCategory({...options,log:()=>{}}),/predecessor|next edition/);
      db.exec('ROLLBACK TO changed; RELEASE changed');
      assert.equal(uploads,0);
    }
    await installCategory(options);
    await installCategory({...options,log:()=>{}});
    assert.equal(uploads,1);
    assert.deepEqual(before(),originals);
    assert.equal(count('publications'),14);
    assert.equal(count('drafts'),14);
    const env={DB:{prepare:sql=>({bind:(...args)=>({
      all:()=>({results:db.prepare(sql).all(...args)}),
      first:field=>{const row=db.prepare(sql).get(...args);return field?row?.[field]:row}
    })})}};
    for(const [i,b] of sources.entries()){
      const row=db.prepare('SELECT p.*,d.source_publication_id AS previous FROM publications p '+
        'JOIN drafts d ON d.id=p.draft_id WHERE p.id=?').get(b.id);
      assert.equal(row.edition,i===3?1:2);
      assert.equal(row.previous,i===3?null:imports[i+7].publicationId);
      assert.equal(row.series_id,i===3?row.draft_id:'original_'+(i+7));
      const response=await worker.fetch(new Request('https://lab.example/api/publications/'+b.id),env);
      assert.equal(response.status,200);
      const {publication:p}=await response.json();
      assert(p.raw===b.raw&&p.proofStats.confirmed===b.n&&p.proofStats.axioms===0&&p.saturationBadge===b.grade);
      assert.deepEqual(p.parents,[b.m.imports.at(-1).publicationId]);
      assert.deepEqual(p.ancestors,b.m.imports.map(item=>item.publicationId));
      assert.equal(db.prepare('SELECT payload_hash FROM publication_python WHERE publication_id=?').get(b.id).payload_hash,
        b.certified.archiveDigest);
    }
    console.log('All four readers and archives, version histories, rollback and retry checks passed locally. No remote changes.');
  }finally{db.close()}
}
