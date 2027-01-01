// Explicit reviewed editions, outside the website upload. Never infer the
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
import {categoryInsert,editionKernel} from './category-insert.mjs';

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
  return {worker,m,raw,hash:sha(m.body),sourceHash:digest,title,n:694,summary:m.cover.abstract.trim()};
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

// The follow-up publications must reuse the same seven checked inputs as
// the released edition, including the identical Sets v10 proof revision.
export async function categoryInputs(tmp,log){
  const {m,raw}=await categorySource(tmp);
  const {python}=await certification(raw,m,tmp,log);
  assert.equal(python.bodies.length,m.imports.length+1);
  return {imports:m.imports,bodies:python.bodies.slice(0,-1)};
}

// Run the identical Worker validation against a snapshot of the pinned
// public editions. The write guards recheck this snapshot at commit time.
async function prepare(source,dependencies,tmp,log){
  const {worker,raw,sourceHash,title}=source;
  const id=source.id??randomUUID();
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
    // Name a stale input before the Worker's generic inheritance error.
    // The Worker still checks the entire selected lineage below.
    for(const parent of source.m.imports){
      const row=dependencies.find(d=>d.id===parent.publicationId);
      if(source.extraction){
        // The Worker's fingerprint includes grouped conjunctions and proof grammar.
        const ref=source.extraction;
        assert(row&&row.id===ref.id&&row.title===ref.title&&row.edition===ref.edition&&row.author===author&&
          row.manuscript_hash===ref.hash&&row.sourceHash===ref.sourceHash&&row.parents==='[]'&&
          row.ancestors==='[]'&&!row.overlay&&!row.previous,
          'The reviewed extraction source for '+title+' is missing or has changed.');
        continue;
      }
      const digest=sha(parent.source);
      const histories=row?.previous?JSON.parse(row.previous):[];
      assert(row&&(row.manuscript_hash===digest||histories.some(s=>s.hashes.includes(digest))),
        'The embedded '+parent.title+' text in '+title+' does not match its published edition.');
    }
    const m=await worker.validatePublication({DB:db},null,raw);
    assert.deepEqual(m.ancestors,source.m.imports.map(i=>i.publicationId));
    assert.equal(m.extensions.length,0);
    assert.deepEqual(m.extractions??[],source.extraction?[source.extraction.id]:[]);
    if(source.extraction)assert.deepEqual(m.parents,[]);
    const {stats,python,scan,archiveDigest}=source.certified??await certification(raw,m,tmp,log);
    const report=await worker.publicationProofs(stats,raw,m.body,m.imports,new Map());
    const portable=portableOrigins(m,report,worker.fileHeaders(raw).imports);
    const methods=portable||{};
    const adaProofs=portable?report.stamps:generatedProofStamps(m,report,null,null,methods);
    const origin=adaProofs.length===report.theorems?sourceHash:'';
    scan.adaGenerated=!!origin;
    const structureLines=worker.draftStructure(raw,scan);
    assert(structureLines,'Incomplete structure report.');
    const edition=source.edition??1;
    const state={adaProofs,extensions:m.extensions};
    if(m.extractions?.length)state.extractions=m.extractions;
    const {proofStats,archive}=await worker.editionFiles(db,m.ancestors,{id,title,version:'v'+edition},
      python,report,state,methods);
    if(editionKernel(title)==='65')assert(m.hash===source.hash&&archive.digest===archiveDigest,
      'The publication differs from the verified '+(source.extraction?title:'Principles')+' package.');
    if(!archiveDigest||archive.digest!==archiveDigest){
      log('Replaying the checked Python archive for '+title+'…');
      writeFileSync(join(tmp,'ada.py'),kernels[archive.kernel],{mode:0o600});
      writeFileSync(join(tmp,'checked.zip'),Buffer.from(archive.parts.join(''),'base64'),{mode:0o600});
      await runPython(tmp,'certify.py',['replay',archive.digest,String(m.ancestors.length+1)]);
    }
    log('Verified '+archive.deductions+' local deductions. Structure grade '+scan.saturationBadge+'.');
    return {id,title,edition,raw,sourceHash,summary:source.summary,hash:m.hash,proofStats,structureLines,
      archive,origin,parents:m.parents,ancestors:m.ancestors,dependencies};
  }finally{index.close()}
}

// Keep each remote call to one read statement. A failed read can be
// repeated, whereas a lost import receipt must be reconciled by ID.
function categoryReader(select,log){
  return (sql,stage)=>{
    let result;
    try{result=select(sql,stage)}
    catch(error){
      if(!error.retryable)throw error;
      log('Retrying a read after a temporary error while '+stage+'…');
      result=select(sql,stage);
    }
    assert(result.length===1&&Array.isArray(result[0]),'Unexpected D1 result while '+stage+'.');
    return result[0];
  };
}

function storedSource(query,ref,label){
  return readWorkspaceSource((sql,i,n)=>query(sql,'reading '+label+' block '+i+' of '+n),ref);
}

async function verified(query,source,id,expected){
  const ref=key(id),{title,n}=source;
  const [p]=query(
    "SELECT p.author,p.title,p.edition,coalesce(p.series_id,p.draft_id) AS family,p.manuscript_hash,substr(p.raw,1,160) AS prefix,"+
    "length(CAST(p.raw AS BLOB)) AS bytes,p.proof_stats,p.structure_lines,p.ancestors,p.parents "+
    "FROM publications p JOIN drafts d ON d.id=p.draft_id JOIN accounts a ON d.owner=a.id "+
    "WHERE p.id="+ref+" AND a.username='"+author+"'","reading the saved edition");
  assert(p&&p.author===author&&p.title===title&&p.manuscript_hash===source.hash&&p.structure_lines&&
    p.edition===(source.edition??1)&&(!source.prior||p.family===source.prior.series),
    'The stored edition differs from the selected manuscript. No replacement was attempted.');
  if(p.prefix.startsWith('@ada-source:')){
    assert(storedSource(query,p.prefix,'published manuscript')===source.raw,'Stored source differs from the selected file.');
  }else{
    // Read a bounded number of bytes. Hex preserves UTF-8 even when
    // a mathematical symbol straddles two consecutive result pages.
    const bytes=Buffer.from(source.raw);
    assert.equal(p.bytes,bytes.length,'Incorrect manuscript length.');
    for(let offset=0;offset<p.bytes;offset+=300000){
      const [row]=query("SELECT hex(substr(CAST(raw AS BLOB),"+(offset+1)+",300000)) AS chunk "+
        "FROM publications WHERE id="+ref,'checking '+title+' at byte '+(offset+1));
      assert(row&&row.chunk===bytes.subarray(offset,offset+300000).toString('hex').toUpperCase(),
        'Stored source differs from the selected file.');
    }
  }
  const report=JSON.parse(p.proof_stats);
  assert(report.sourceHash===source.sourceHash&&report.kernel===editionKernel(title)&&report.theorems===n&&
    report.axioms===(source.certified?.stats.axioms??0)&&report.confirmed===n&&report.stamps?.length===n&&report.complete!==false,
    'Incomplete stored proof inventory.');
  assert.deepEqual(JSON.parse(p.ancestors),source.m.imports.map(i=>i.publicationId));
  const [zip]=query("SELECT a.*,(SELECT count(*) FROM publication_python_parts WHERE publication_id=a.publication_id) AS total "+
    "FROM publication_python a WHERE a.publication_id="+ref,"reading the Python archive manifest");
  assert(zip?.edition===p.edition&&zip.ancestors===p.ancestors&&zip.checker_version===report.version&&
    zip.source_hash===report.sourceHash&&zip.format===archiveFormat&&Number.isSafeInteger(zip.parts)&&
    zip.parts>0&&zip.parts<=128&&zip.total===zip.parts,'Invalid Python archive manifest.');
  const parts=[];
  for(let start=0;start<zip.parts;start+=6){
    const rows=query("SELECT part,data FROM publication_python_parts WHERE publication_id="+ref+
      " AND part>="+start+" ORDER BY part LIMIT 6","reading the Python archive from part "+(start+1));
    assert(rows.length===Math.min(6,zip.parts-start),'Incomplete Python archive.');
    parts.push(...rows);
  }
  assert(await archiveBytes(parts.map(part=>({...zip,...part}))), 'The stored Python archive could not be verified.');
  if(expected)assert(p.edition===expected.edition&&p.proof_stats===expected.proofStats&&p.structure_lines===expected.structureLines&&
    p.parents===JSON.stringify(expected.parents)&&zip.payload_hash===expected.archive.digest&&
    zip.deductions===expected.archive.deductions,'The stored edition differs from its verified publication package.');
}

async function planEdition(source,owner,query,pending,tmp,log){
  const {title}=source;
  const kernel=editionKernel(title);
  // A continuation can have a new title. Resolve the prior edition by
  // its public ID, independently of the check for a collision on the new title.
  const pinned=[source.id,source.prior?.id,source.prior?.previous].filter(Boolean).map(key);
  const ids=source.m.imports.map(i=>key(i.publicationId)).join(',');
  log('Looking for an existing edition of '+title+'…');
  let existing=query(
    "SELECT p.id,p.title,p.author,p.manuscript_hash,p.use_boolean,p.edition,coalesce(p.series_id,p.draft_id) AS family,"+
    "json_extract(p.proof_stats,'$.sourceHash') AS sourceHash,c.publication_id AS overlay,p.ancestors,p.parents,"+
    "json_extract(p.proof_stats,'$.editionState.extractions') AS extractions,"+
    "coalesce(p.next_edition,p.edition+1) AS next,coalesce(json_extract(c.cover,'$.title'),p.title) AS display "+
    "FROM publications p JOIN drafts d ON d.id=p.draft_id JOIN accounts a ON d.owner=a.id "+
    "LEFT JOIN publication_covers c ON c.publication_id=p.id WHERE a.username='"+author+"' AND ("+
    "lower(trim(p.title))=lower('"+title+"') OR lower(trim(json_extract(c.cover,'$.title')))=lower('"+title+"') "+
    "OR p.manuscript_hash='"+source.hash+"'"+(pinned.length?" OR p.id IN ("+pinned.join(',')+")":"")+")",
    'looking for an existing edition');
  if(source.prior){
    // Continue only the pinned history. Other titles and similar editions
    // cannot supply a family ID, even if they belong to the same account.
    const prev=existing.find(p=>p.id===source.prior.id),priorTitle=source.prior.title??title;
    assert(prev&&prev.title===priorTitle&&prev.display===priorTitle&&prev.author===author&&prev.use_boolean===0&&
      prev.edition===source.prior.edition&&prev.manuscript_hash===source.prior.hash&&
      (!source.prior.extractions||prev.extractions===JSON.stringify(source.prior.extractions))&&
      (!source.prior.sourceHash||prev.sourceHash===source.prior.sourceHash&&!prev.overlay&&
        prev.parents===JSON.stringify(source.prior.parents??[])&&prev.ancestors===JSON.stringify(source.prior.ancestors??[])),
      'The reviewed predecessor of '+title+' is missing or has changed. No new editions were submitted.');
    assert(prev.next===source.edition,'The next edition number has changed for '+title+'. Check its publication history.');
    if(source.prior.previous)assert(existing.some(p=>p.id===source.prior.previous&&
      p.family===prev.family&&p.edition===prev.edition-1),'The predecessor no longer belongs to the reviewed series.');
    source={...source,prior:{...source.prior,series:prev.family}};
    // Only the pinned predecessor of the Sets v12 display revision may
    // match both the family and manuscript fingerprint.
    const displayOnly=title==='Sets'&&source.edition===12&&prev.edition===11&&
      prev.manuscript_hash===source.hash&&prev.sourceHash!==source.sourceHash;
    existing=existing.filter(p=>p.id===source.id||(p.manuscript_hash===source.hash&&!(displayOnly&&p.id===prev.id))||
      p.family!==prev.family||p.edition>prev.edition);
  }
  function prerequisites(){
    return ids?query(
      "SELECT p.id,p.title,p.author,p.edition,p.ancestors,p.parents,p.manuscript_hash,p.series_id,p.draft_id,"+
      "json_extract(p.proof_stats,'$.sourceHash') AS sourceHash,c.publication_id AS overlay,"+
      "json_extract(p.proof_stats,'$.editionState.previousSources') AS previous FROM publications p "+
      "LEFT JOIN publication_covers c ON c.publication_id=p.id WHERE p.use_boolean=0 AND p.id IN ("+ids+")",
      'reading prerequisite editions for '+title):[];
  }
  if(existing.length){
    assert.equal(existing.length,1,'Several editions already exist. No edition was changed.');
    if(source.id)assert.equal(existing[0].id,source.id,'A different edition already exists for '+title+'. No changes.');
    // Reconstruct the complete v65 report and ZIP on a retry, including
    // extraction sources even when there are no inherited theories.
    const expected=kernel==='65'?await prepare(source,prerequisites(),tmp,log):undefined;
    await verified(query,source,existing[0].id,expected);
    log('Already published and verified. No changes. '+address(existing[0].id));
    return;
  }
  log('Checking '+source.m.imports.length+' prerequisite editions for '+title+'…');
  const dependencies=prerequisites();
  // The immediately preceding edition may be created in this same
  // transaction. Its ID and its draft ID are fixed before encoding the SQL.
  for(const {item:a} of pending){
    if(source.m.imports.some(i=>i.publicationId===a.id)){
      assert(a.newDraftId&&!dependencies.some(d=>d.id===a.id),'Conflicting prerequisite edition.');
      dependencies.push({id:a.id,title:a.title,edition:a.edition,ancestors:JSON.stringify(a.ancestors),manuscript_hash:a.hash,
        series_id:a.prior?.series??a.newDraftId,draft_id:a.newDraftId,previous:null});
    }
  }
  assert.equal(dependencies.length,source.m.imports.length,'One or more pinned prerequisite editions are missing.');
  // Read only small block references, never inline drafts. The worker
  // key contains a fresh save ID and the exact original file digest.
  const [draft=null]=source.certified?[]:query("SELECT d.id,d.revision,substr(d.raw,1,160) AS stored FROM drafts d WHERE d.owner="+key(owner.id)+
    " AND d.source_publication_id IS NULL AND substr(d.raw,1,12)='@ada-source:' "+
    "AND instr(substr(d.raw,49,90),':"+source.sourceHash+"')>0 "+
    "AND NOT EXISTS(SELECT 1 FROM publications p WHERE p.draft_id=d.id OR p.series_id=d.id) "+
    "ORDER BY d.updated_at DESC LIMIT 1",'locating the saved draft');
  if(draft)assert(storedSource(query,draft.stored,'saved draft')===source.raw,'Saved revision mismatch.');
  const started=Date.now();
  const progress=setInterval(()=>log('Local checks still running · '+Math.floor((Date.now()-started)/60000)+' min'),60000);
  let item;
  try{item=await prepare(source,dependencies,tmp,log)}
  finally{clearInterval(progress)}
  item.ownerId=owner.id;
  item.prior=source.prior;
  item.draft=draft;
  if(!draft)item.newDraftId=randomUUID();
  pending.push({source,item,sql:await categoryInsert(item)});
}

export async function installCategory({source,sources=[source],tmp,select,apply,log=console.log,retryMode}){
  const query=categoryReader(select,log);
  const [owner]=query(
    "SELECT a.id FROM accounts a JOIN workspace_unlimited w ON w.owner=a.id WHERE a.username='"+author+"'",
    'checking workspace access');
  assert(owner,'Missing large-manuscript access for '+author+'. Check migration 0017_workspace_sources.sql.');
  const pending=[];
  for(const book of sources)await planEdition(book,owner,query,pending,tmp,log);
  if(!pending.length)return;
  const titles=pending.map(({item})=>item.title).join(' and ');
  log('Saving '+titles+' with the checked Python downloads…');
  try{apply(pending.map(entry=>entry.sql).join(''),'saving '+titles)}
  catch(error){
    log('Checking whether D1 saved the editions before the response was lost…');
    let saved;
    try{
      const ids=pending.map(({item})=>key(item.id)).join(',');
      saved=query("SELECT id FROM publications WHERE id IN ("+ids+")",'checking the upload receipt');
    }catch(lookup){
      const mode=retryMode??(sources.length===1?'--publish-category':'--publish-algebra');
      throw Error(error.message+' '+lookup.message+' Rerun '+mode+' to check the existing editions.');
    }
    if(saved.length!==pending.length)throw error;
  }
  for(const {source:book,item} of pending){
    log('Reading back '+item.title+' and its Python archive…');
    await verified(query,book,item.id,item);
    log('Verified '+item.title+' v'+item.edition+' · '+address(item.id));
  }
}
