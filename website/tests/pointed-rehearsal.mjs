// Offline rehearsal with the real manuscripts, Worker and migration schema.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {installCategory} from '../tools/category-deploy.mjs';
import {pointedMapComplete} from '../tools/pointed-source.mjs';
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
    function seed({id,draft,series=draft,previous=null,title,raw,body,edition,ancestors,parents}){
      db.prepare("INSERT INTO drafts(id,owner,title,raw,revision,updated_at,source_publication_id) "+
        "VALUES(?,'owner',?,?,1,'now',?)").run(draft,title,raw,previous);
      db.prepare("INSERT INTO publications(id,draft_id,series_id,revision,edition,author,title,raw,manuscript_hash,"+
        "use_boolean,parents,ancestors,summary,published_at,proof_stats) "+
        "VALUES(?,?,?,1,?,'zurabjanelidze',?,?,?,0,?,?,'','now','{}')")
        .run(id,draft,series,edition,title,raw,sha(body),JSON.stringify(parents),JSON.stringify(ancestors));
    }
    const known=new Map(),lineage=new Map();
    for(const [i,book] of imports.entries()){
      const id=book.publicationId;
      const ancestors=book.parents.map(alias=>known.get(alias));
      assert(ancestors.every(Boolean));
      known.set(book.alias,id);
      const draft='original_'+i;
      const indirect=new Set(ancestors.flatMap(id=>lineage.get(id)));
      lineage.set(id,ancestors);
      const edition=Number(book.filename.match(/_v(\d+)\.ada$/)?.[1]||1);
      seed({id,draft,series:i===8?null:draft,title:book.title,raw:book.source,body:book.source,
        edition,ancestors,parents:ancestors.filter(id=>!indirect.has(id))});
    }
    // Abelian Categories v1 still cites Universal Algebra v1. Three later
    // drafts belong to the same series, with v4 the reviewed predecessor.
    const algebra=sources[1],prior=algebra.prior,algebraIds=[imports[8].publicationId];
    assert.equal(prior.edition,4);
    for(const suffix of ['Revised','Free_Algebras','Finite_Support']){
      const name='Universal_Algebra_'+suffix;
      const raw=readFileSync(new URL('../../Theories/'+name+'/'+name+'.ada',import.meta.url),'utf8');
      const m=await algebra.worker.savedManuscript(raw);
      const edition=algebraIds.length+1,id=edition===4?prior.id:'algebra-'+edition;
      const ancestors=m.imports.map(item=>item.publicationId);
      assert.equal(m.cover.title,algebra.title);
      assert.deepEqual(ancestors,lineage.get(algebraIds[0]));
      if(edition===4)assert.equal(sha(m.body),prior.hash);
      seed({id,draft:'original_ua_'+edition,series:'original_8',previous:algebraIds.at(-1),
        title:algebra.title,raw,body:m.body,edition,ancestors,parents:[imports[7].publicationId]});
      algebraIds.push(id);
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
    assert.equal(originals.length,13);
    const collision="UPDATE publications SET series_id=NULL WHERE draft_id='original_ua_3'";
    let uploads=0;
    function commit(sql){
      db.exec('BEGIN');
      try{db.exec(sql);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
    }
    const apply=sql=>{
      assert.equal(++uploads,1);
      assert(sql.split('\n').every(s=>Buffer.byteLength(s)<96000));
      for(const change of [
        "UPDATE publications SET next_edition=3 WHERE draft_id='original_9'",
        "UPDATE publications SET manuscript_hash='changed' WHERE draft_id='original_ua_4'",
        collision
      ]){
        db.exec('BEGIN');
        db.exec(change);
        assert.throws(()=>db.exec(sql),/CHECK constraint/);
        db.exec('ROLLBACK');
      }
      db.exec("CREATE TRIGGER fail_paper BEFORE INSERT ON publication_python_parts "+
        "WHEN NEW.publication_id='"+sources[3].id+"' AND NEW.part=1 BEGIN SELECT RAISE(ABORT,'last upload failed'); END");
      assert.throws(()=>commit(sql),/last upload failed/);
      db.exec('DROP TRIGGER fail_paper');
      assert.equal(count('publications'),originals.length);
      assert.equal(count('drafts'),originals.length);
      assert.equal(count('workspace_source_parts')+count('publication_python')+count('publication_python_parts'),0);
      commit(sql);
      assert.throws(()=>commit(sql),/CHECK constraint/);
      throw Error('Simulated lost D1 import receipt.');
    };
    const options={sources,tmp,select,apply,log,retryMode:'--publish-pointed'};
    // Check the same protections before staging SQL and again at commit.
    for(const [change,reason] of [
      ["UPDATE publications SET manuscript_hash='changed' WHERE draft_id='original_7'",/predecessor/],
      ["UPDATE publications SET next_edition=3 WHERE draft_id='original_7'",/next edition/],
      ["UPDATE publications SET manuscript_hash='changed' WHERE draft_id='original_ua_4'",/predecessor/],
      ["UPDATE publications SET next_edition=6 WHERE draft_id='original_ua_4'",/next edition/],
      [collision,/edition|series|family|history|conflict/i]
    ]){
      db.exec('SAVEPOINT changed');
      db.exec(change);
      await assert.rejects(installCategory({...options,log:()=>{}}),reason);
      db.exec('ROLLBACK TO changed; RELEASE changed');
      assert.equal(uploads,0);
    }
    const env={DB:{prepare:sql=>{
      const bind=(...args)=>({
        all:()=>({results:db.prepare(sql).all(...args)}),
        first:field=>{const row=db.prepare(sql).get(...args);return field?row?.[field]:row}
      });
      return {bind,all:bind().all};
    }}};
    async function catalogue(){
      for(const query of ['','?map=1']){
        const response=await worker.fetch(new Request('https://lab.example/api/publications'+query),env);
        assert.equal(response.status,200);
        const {publications,aliases}=await response.json();
        for(const [i,b] of sources.entries()){
          const matching=publications.filter(p=>p.title===b.title);
          assert.deepEqual(matching.map(p=>p.id),[b.id]);
          const [p]=matching;
          assert.equal(p.latestId,b.id);
          assert.equal(p.version,'v'+[2,5,2,1][i]);
          assert.deepEqual(p.parents,[i?sources[i-1].id:imports[6].publicationId]);
          assert.deepEqual(p.ancestors,b.m.imports.map(item=>item.publicationId));
        }
        if(query){
          assert(pointedMapComplete({publications},sources));
          assert(!pointedMapComplete({publications:publications.filter(p=>p.id!==algebra.id)},sources));
          assert(!pointedMapComplete({publications:publications.map(p=>p.id===algebra.id?
            {...p,parents:[imports[7].publicationId]}:p)},sources));
          assert.equal(aliases[imports[7].publicationId],sources[0].id);
          for(const id of algebraIds)assert.equal(aliases[id],algebra.id);
          assert.equal(aliases[imports[9].publicationId],sources[2].id);
        }
      }
    }
    await installCategory(options);
    await catalogue();
    await installCategory({...options,log:()=>{}});
    await catalogue();
    assert.equal(uploads,1);
    assert.deepEqual(before(),originals);
    assert.equal(count('publications'),originals.length+4);
    assert.equal(count('drafts'),originals.length+4);
    for(const [i,b] of sources.entries()){
      const row=db.prepare('SELECT p.*,d.source_publication_id AS previous FROM publications p '+
        'JOIN drafts d ON d.id=p.draft_id WHERE p.id=?').get(b.id);
      assert.equal(row.edition,[2,5,2,1][i]);
      assert.equal(row.previous,b.prior?.id??null);
      assert.equal(row.series_id,i===3?row.draft_id:'original_'+(i+7));
      const response=await worker.fetch(new Request('https://lab.example/api/publications/'+b.id),env);
      assert.equal(response.status,200);
      const {publication:p}=await response.json();
      if(b===algebra)assert.deepEqual(p.editions.map(e=>e.id),[b.id,...algebraIds.slice().reverse()]);
      assert(p.raw===b.raw&&p.proofStats.confirmed===b.n&&p.proofStats.axioms===0&&p.saturationBadge===b.grade);
      assert.deepEqual(p.parents,[b.m.imports.at(-1).publicationId]);
      assert.deepEqual(p.ancestors,b.m.imports.map(item=>item.publicationId));
      assert.equal(db.prepare('SELECT payload_hash FROM publication_python WHERE publication_id=?').get(b.id).payload_hash,
        b.certified.archiveDigest);
    }
    console.log('Catalogue, theory map, four readers and archives, version histories, rollback and retry checks passed locally. No remote changes.');
  }finally{db.close()}
}
