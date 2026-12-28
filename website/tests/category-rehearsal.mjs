// Offline rehearsal with the seven embedded editions. The production path
// instead requires their actual published identities and recorded digests.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {installCategory} from '../tools/category-deploy.mjs';
import {sha} from '../tools/revision/certify-runtime.mjs';
import worker from '../worker/index.mjs';

export async function checkCategory(source,tmp){
  console.log('Rehearsing publication in a temporary local database.');
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('PRAGMA foreign_keys=ON');
    const dir=new URL('../migrations/',import.meta.url);
    for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())
      db.exec(readFileSync(new URL(f,dir),'utf8'));
    db.exec("INSERT INTO accounts VALUES('owner','zurabjanelidze','test','test',1,'now');"+
      "INSERT INTO workspace_unlimited VALUES('owner')");
    const byAlias=new Map();
    for(const item of source.m.imports){
      const id=item.publicationId;
      const ancestors=item.parents.map(alias=>byAlias.get(alias));
      assert(ancestors.every(Boolean));
      byAlias.set(item.alias,id);
      const edition=Number(item.filename.match(/_v(\d+)\.ada$/)[1]);
      db.prepare("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES(?,'owner',?,?,1,'now')")
        .run(id,item.title,item.source);
      db.prepare("INSERT INTO publications(id,draft_id,revision,edition,author,title,raw,manuscript_hash,"+
        "use_boolean,parents,ancestors,summary,published_at,proof_stats) "+
        "VALUES(?,?,1,?,'zurabjanelidze',?,?,?,0,'[]',?,'','now','{}')")
        .run(id,id,edition,item.title,item.source,sha(item.source),JSON.stringify(ancestors));
    }
    const select=sql=>sql.split(';').map(s=>db.prepare(s).all());
    const apply=sql=>{
      db.exec('BEGIN');
      try{db.exec(sql);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
    };
    const log=text=>console.log(text.replace(/https:\/\/ada-library\.pages\.dev\/\S+/,'(local only)'));
    await installCategory({source,tmp,select,apply,log});
    await installCategory({source,tmp,select,log,apply:()=>assert.fail('Duplicate publication')});
    const {id}=db.prepare('SELECT id FROM publications WHERE manuscript_hash=?').get(source.hash);
    const env={DB:{prepare:sql=>({bind:(...args)=>({
      all:()=>({results:db.prepare(sql).all(...args)}),
      first:field=>{const row=db.prepare(sql).get(...args);return field?row?.[field]:row}
    })})}};
    const response=await worker.fetch(new Request('https://lab.example/api/publications/'+id),env);
    assert.equal(response.status,200);
    const {publication:p}=await response.json();
    assert(p.raw===source.raw&&p.proofStats.confirmed===694&&p.proofStats.axioms===0&&p.ancestors.length===7);
    console.log('Local reader and duplicate checks passed. No remote changes.');
  }finally{db.close()}
}
