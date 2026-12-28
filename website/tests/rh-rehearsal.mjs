// Run only on request with deploy.sh --check-rh. No live database connection.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {installRH,reviewedRH} from '../tools/rh-deploy.mjs';
import worker from '../worker/index.mjs';

const hash=s=>createHash('sha256').update(s).digest('hex');
const prime='de85c644-000a-48a6-9ae8-fd5355c46b85';
const owner='zurabjanelidze';

export async function checkRH(tmp,verify){
  console.log('Local RH rehearsal in a temporary database. No remote access.');
  const db=new DatabaseSync(':memory:');
  const editions=reviewedRH();
  try{
    db.exec('PRAGMA foreign_keys=ON');
    const dir=new URL('../migrations/',import.meta.url);
    for(const file of readdirSync(dir).filter(s=>s.endsWith('.sql')).sort())
      db.exec(readFileSync(new URL(file,dir),'utf8'));
    const raw=readFileSync(new URL('../../RH_Programme/RH_Prime_Sums_Local.ada',import.meta.url),'utf8');
    const title=JSON.parse(raw.match(/^\/\/ @cover v1 (.+)$/m)[1]).title;
    db.prepare("INSERT INTO accounts VALUES('a',?,'test','test',1,'now')").run(owner);
    db.exec("INSERT INTO workspace_unlimited(owner) VALUES('a')");
    db.exec("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES('d','a','Private','Untouched',3,'now')");
    db.prepare("INSERT INTO publications(id,draft_id,revision,edition,author,title,raw,manuscript_hash,use_boolean,parents,ancestors,summary,published_at,proof_stats) "+
      "VALUES(?,'d',1,1,?,?,?,?,0,'[]','[]','Summary','now',?)").run(prime,owner,title,raw,
      hash(raw.slice(raw.indexOf('\nTheory ')+1)),JSON.stringify({sourceHash:hash(raw),axioms:0,confirmed:17,theorems:17}));
    const select=sql=>sql.split(';').filter(Boolean).map(s=>db.prepare(s).all());
    const commit=sql=>{
      db.exec('BEGIN');
      try{db.exec(sql);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
    };
    const count=table=>db.prepare('SELECT count(*) AS n FROM '+table).get().n;
    const apply=sql=>{
      assert.doesNotMatch(sql,/\b(?:DELETE|UPDATE)\b/);
      assert(sql.split('\n').every(s=>Buffer.byteLength(s)<96000));
      db.exec("CREATE TRIGGER force_rollback BEFORE INSERT ON publications WHEN (SELECT count(*) FROM publications)="+editions.length+" BEGIN SELECT RAISE(ABORT,'forced'); END");
      assert.throws(()=>commit(sql),/forced/);
      assert.equal(count('publications'),1);
      assert.equal(count('drafts'),1);
      assert.equal(count('publication_python'),0);
      assert.equal(count('workspace_source_parts'),0);
      db.exec('DROP TRIGGER force_rollback');
      if(sql.includes('workspace_source_parts')){
        db.exec("DELETE FROM workspace_unlimited WHERE owner='a'");
        assert.throws(()=>commit(sql),/CHECK constraint/);
        assert.equal(count('workspace_source_parts'),0);
        db.exec("INSERT INTO workspace_unlimited(owner) VALUES('a')");
      }
      commit(sql);
      assert.throws(()=>commit(sql),/CHECK constraint/);
    };
    const run=extras=>installRH({tmp,select,verify,log:()=>{},...extras});
    if(editions.some(({file})=>readFileSync(new URL('../../RH_Programme/'+file,import.meta.url)).length>1_800_000)){
      db.exec("DELETE FROM workspace_unlimited WHERE owner='a'");
      await assert.rejects(run({apply,verify:()=>assert.fail('Storage must be checked before replay')}),
        /Missing large-manuscript exemption/);
      db.exec("INSERT INTO workspace_unlimited(owner) VALUES('a')");
    }
    const installed=await run({apply});
    await run({apply:()=>assert.fail('Unexpected repeat upload')});
    assert.equal(count('publications'),editions.length+1);
    assert.equal(count('drafts'),editions.length+1);
    assert.equal(count('publication_python'),editions.length);
    assert.equal(db.prepare("SELECT raw FROM drafts WHERE id='d'").get().raw,'Untouched');
    assert.equal(db.prepare("SELECT raw FROM publications WHERE id=?").get(prime).raw,raw);
    const env={DB:{prepare:sql=>({all:()=>({results:db.prepare(sql).all()}),bind:(...args)=>({all:()=>({results:db.prepare(sql).all(...args)}),
      first:field=>{const row=db.prepare(sql).get(...args);return field?row?.[field]:row}})})}};
    const read=async path=>{
      const r=await worker.fetch(new Request('https://library.example/api/publications'+path),env);
      assert.equal(r.status,200);return r.json();
    };
    const list=(await read('?map=1')).publications;
    let parent=prime;
    for(const {n,id,target,file} of editions){
      const entry=list.find(p=>p.extends?.[0]===parent);
      assert(entry,'Missing extension on map.');
      assert.equal(entry.id,id);
      const {publication:p}=await read('/'+entry.id);
      assert.deepEqual(p.extends,[parent]);assert.deepEqual(p.parents,[]);
      assert(p.raw.includes('# Extends ['+parent+'] '+target+' · '));
      if(['RH_Theorem_C.ada','RH_Good_Twists.ada','RH_Few_Congruences.ada'].includes(file)){
        assert.equal(hash(p.raw),hash(readFileSync(new URL('../../RH_Programme/'+file,import.meta.url))));
        assert.equal(p.proofStats.axioms,0);
        assert.match(p.saturationBadge,/^S\d+I0$/);
      }
      if(Buffer.byteLength(p.raw)>1_800_000){
        const key=db.prepare('SELECT raw FROM publications WHERE id=?').get(id).raw;
        assert.match(key,/^@ada-source:/);
        assert(db.prepare('SELECT count(*) AS n FROM workspace_source_parts WHERE source=?').get(key).n>1);
      }
      assert(p.pythonReady&&p.structure==='S'&&p.proofStats.confirmed===n);
      parent=p.id;
    }
    console.log('Local RH checks passed for '+editions.length+' extension arrows, Python downloads, rollback and repeat runs.');
    return installed;
  }finally{db.close()}
}
