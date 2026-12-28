// One explicit first edition, outside the website upload. Never infer the
// manuscript from a title, the newest Downloads file, or an old draft.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {gunzipSync} from 'node:zlib';
import kernels from '../worker/kernel-sources.json' with {type:'json'};
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {validation} from './standard-deploy.mjs';
import {read,inspect,publish,runPython,sha,version} from './revision/certify-runtime.mjs';
import {archiveBytes,archiveFormat} from '../worker/python.mjs';
import {generatedProofStamps,portableOrigins} from '../worker/proof-origins.mjs';
import {readWorkspaceSource} from './workspace-source.mjs';
import {categoryInsert} from './category-insert.mjs';

const title='General Category Theory';
const author='zurabjanelidze';
const digest='9bb213ef146eb691640bdd5ca2725c00ead2569a01d0a07b40c13bd4e76c3656';
const file=join(homedir(),'Downloads','General_Category_Theory.ada');
const address=id=>'https://ada-library.pages.dev/publication.html?id='+encodeURIComponent(id);
const key=id=>{
  assert(typeof id==='string'&&/^[a-z0-9_-]{1,64}$/i.test(id),'Invalid publication identifier.');
  return "'"+id+"'";
};

export async function categorySource(tmp){
  const bytes=readFileSync(file);
  assert(sha(bytes)===digest,'The Downloads file has changed. Check the manuscript before publishing.');
  const raw=bytes.toString('utf8'),worker=await validation(tmp);
  assert(sha(raw)===digest,'Invalid UTF-8 manuscript.');
  const m=await worker.savedManuscript(raw);
  assert(m.cover.title===title&&m.imports.length===7,'Unexpected title or imports.');
  return {worker,m,raw,hash:sha(m.body),sourceHash:digest,title,summary:m.cover.abstract.trim()};
}

// The local rehearsal can be reused only with its exact reviewed bytes.
// A missing temporary file or a new checker triggers a fresh verification.
async function certification(raw,m,tmp,log){
  const cache=join(tmpdir(),'ada-category-'+digest+'.json.gz');
  let bytes;
  try{bytes=readFileSync(cache)}catch{}
  if(bytes&&sha(bytes)==='535da126c937d38069b67e7c9db0e0caa9338b9896f0a13eeb94e02a6fa80bad'){
    const saved=JSON.parse(gunzipSync(bytes));
    if(saved.stats.version===version&&saved.stats.sourceHash===sha(raw)){
      log('Using the verified local report for this exact file and v60 checker.');
      writeFileSync(join(tmp,'ada.py'),kernels['60'],{mode:0o600});
      return saved;
    }
  }
  const model=await read(raw,m);
  assert.deepEqual({...model.counts},{axioms:0,theorems:694});
  log('Checking 694 proofs and 7 inherited theories with kernel v60. This can take several minutes.');
  // Keep only one full Python proof state in memory at a time.
  const checked=await publish(tmp,model);
  const stats={...model.counts,complete:checked.complete,confirmed:checked.confirmed,
    stamps:Array.from(checked.stamps),sourceHash:sha(raw),version,kernel:'60'};
  log('Confirmed '+checked.confirmed+' proofs. Checking structure and specialisations…');
  return {stats,python:checked.python,scan:await inspect(tmp,model)};
}

// Run the identical Worker validation against a snapshot of the pinned
// public editions. The write guards recheck this snapshot at commit time.
async function prepare(source,dependencies,tmp,log){
  const {worker,raw,sourceHash}=source;
  const id=randomUUID();
  const index=new DatabaseSync(':memory:');
  try{
    index.exec('CREATE TABLE publications(id TEXT PRIMARY KEY,title TEXT,edition INTEGER,ancestors TEXT,'+
      'manuscript_hash TEXT,proof_stats TEXT,use_boolean INTEGER,series_id TEXT,draft_id TEXT)');
    const put=index.prepare('INSERT INTO publications VALUES(?,?,?,?,?,?,0,?,?)');
    for(const d of dependencies){
      const stats=d.previous?JSON.stringify({editionState:{previousSources:JSON.parse(d.previous)}}):null;
      put.run(d.id,d.title,d.edition,d.ancestors,d.manuscript_hash,stats,d.series_id,d.draft_id);
    }
    const db={prepare:sql=>({bind:(...args)=>({all:()=>({results:index.prepare(sql).all(...args)})})})};
    const m=await worker.validatePublication({DB:db},null,raw);
    assert.deepEqual(m.ancestors,source.m.imports.map(i=>i.publicationId));
    assert.equal(m.extensions.length,0);
    const {stats,python,scan}=await certification(raw,m,tmp,log);
    const report=await worker.publicationProofs(stats,raw,m.body,m.imports,new Map());
    const portable=portableOrigins(m,report,worker.fileHeaders(raw).imports);
    const methods=portable||{};
    const adaProofs=portable?report.stamps:generatedProofStamps(m,report,null,null,methods);
    const origin=adaProofs.length===report.theorems?sourceHash:'';
    scan.adaGenerated=!!origin;
    const structureLines=worker.draftStructure(raw,scan);
    assert(structureLines,'Incomplete structure report.');
    const {proofStats,archive}=await worker.editionFiles(db,m.ancestors,{id,title,version:'v1'},
      python,report,{adaProofs,extensions:m.extensions},methods);
    log('Replaying the checked Python archive for all eight theories…');
    writeFileSync(join(tmp,'checked.zip'),Buffer.from(archive.parts.join(''),'base64'),{mode:0o600});
    await runPython(tmp,'certify.py',['replay',archive.digest,String(m.ancestors.length+1)]);
    log('Verified '+archive.deductions+' local deductions. Structure grade '+scan.saturationBadge+'.');
    return {id,title,raw,sourceHash,summary:source.summary,hash:m.hash,proofStats,structureLines,
      archive,origin,parents:m.parents,ancestors:m.ancestors,dependencies};
  }finally{index.close()}
}

async function verified(select,source,id,expected){
  const ref=key(id);
  const [[p],[zip],parts]=select(
    "SELECT p.* FROM publications p JOIN drafts d ON d.id=p.draft_id JOIN accounts a ON d.owner=a.id "+
    "WHERE p.id="+ref+" AND a.username='"+author+"';"+
    "SELECT * FROM publication_python WHERE publication_id="+ref+";"+
    "SELECT part,data FROM publication_python_parts WHERE publication_id="+ref+" ORDER BY part");
  assert(p&&p.author===author&&p.title===title&&p.manuscript_hash===source.hash&&p.structure_lines&&
    readWorkspaceSource(sql=>select(sql)[0],p.raw)===source.raw,'Stored source differs from the selected file.');
  const report=JSON.parse(p.proof_stats);
  assert(report.sourceHash===source.sourceHash&&report.kernel==='60'&&report.theorems===694&&
    report.axioms===0&&report.confirmed===694&&report.stamps?.length===694&&report.complete!==false,
    'Incomplete stored proof inventory.');
  assert.deepEqual(JSON.parse(p.ancestors),source.m.imports.map(i=>i.publicationId));
  assert(zip?.edition===p.edition&&zip.ancestors===p.ancestors&&zip.checker_version===report.version&&
    zip.source_hash===report.sourceHash&&zip.format===archiveFormat&&await archiveBytes(parts.map(part=>({...zip,...part}))),
    'The stored Python archive could not be verified.');
  if(expected)assert(p.edition===1&&p.proof_stats===expected.proofStats&&p.structure_lines===expected.structureLines&&
    p.parents===JSON.stringify(expected.parents)&&zip.payload_hash===expected.archive.digest&&
    zip.deductions===expected.archive.deductions,'The stored edition differs from its verified publication package.');
}

export async function installCategory({source,tmp,select,apply,log=console.log}){
  const ids=source.m.imports.map(i=>key(i.publicationId)).join(',');
  const [[owner],existing,dependencies]=select(
    "SELECT a.id FROM accounts a JOIN workspace_unlimited w ON w.owner=a.id WHERE a.username='"+author+"';"+
    "SELECT p.id FROM publications p JOIN drafts d ON d.id=p.draft_id JOIN accounts a ON d.owner=a.id "+
    "LEFT JOIN publication_covers c ON c.publication_id=p.id WHERE a.username='"+author+"' AND ("+
    "lower(trim(p.title))=lower('"+title+"') OR lower(trim(json_extract(c.cover,'$.title')))=lower('"+title+"') "+
    "OR p.manuscript_hash='"+source.hash+"');"+
    "SELECT id,title,edition,ancestors,manuscript_hash,series_id,draft_id,"+
    "json_extract(proof_stats,'$.editionState.previousSources') AS previous FROM publications "+
    "WHERE use_boolean=0 AND id IN ("+ids+")");
  assert(owner,'The original workspace account is missing or the workspace migration is pending.');
  if(existing.length){
    assert.equal(existing.length,1,'Several editions already exist. No edition was changed.');
    await verified(select,source,existing[0].id);
    log('Already published and verified. No changes. '+address(existing[0].id));
    return;
  }
  assert.equal(dependencies.length,source.m.imports.length,'One or more pinned prerequisite editions are missing.');
  // The editor saves before checking. A matching immutable block reference
  // lets this publication use the exact saved revision without editing it.
  const [drafts]=select("SELECT d.id,d.revision,d.raw AS stored FROM drafts d WHERE d.owner="+key(owner.id)+
    " AND d.source_publication_id IS NULL AND d.raw GLOB '@ada-source:*:"+source.sourceHash+"*' "+
    "AND NOT EXISTS(SELECT 1 FROM publications p WHERE p.draft_id=d.id OR p.series_id=d.id) "+
    "ORDER BY d.updated_at DESC LIMIT 1");
  const draft=drafts[0]||null;
  if(draft)assert(readWorkspaceSource(sql=>select(sql)[0],draft.stored)===source.raw,'Saved revision mismatch.');
  const started=Date.now();
  const progress=setInterval(()=>log('Local checks still running · '+Math.floor((Date.now()-started)/60000)+' min'),60000);
  let item;
  try{item=await prepare(source,dependencies,tmp,log)}
  finally{clearInterval(progress)}
  const sql=await categoryInsert({...item,ownerId:owner.id,draft});
  log('Saving the checked first edition and Python archive…');
  apply(sql);
  await verified(select,source,item.id,item);
  log('Verified '+title+' v1 · '+address(item.id));
}
