// Run from deploy.sh only. The first publication creates one edition per
// history. Only the exact, already published pre-closure batch can receive
// the compatible refresh. Private drafts and older editions stay untouched.
import {createHash,randomUUID} from 'node:crypto';
import {appendFileSync,cpSync,existsSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {isDeepStrictEqual as same} from 'node:util';
import {checkerVersion} from '../worker/checker-versions.mjs';
import {publicationStatements} from '../worker/declarations.mjs';
import {generatedProofStamps,portableOrigins} from '../worker/proof-origins.mjs';
import {archiveBytes,archiveFormat} from '../worker/python.mjs';
import {countDeductions} from '../worker/replay.mjs';
import {readStructure} from '../worker/structure.mjs';

const author='zurabjanelidze';
const sha=s=>createHash('sha256').update(s).digest('hex');
function check(condition,message){if(!condition)throw Error(message)}

// Pin the entire public catalogue used for this revision, including the
// covers actually offered for download. A missing book must stop the batch.
const baseline=[
  ["ecd1ba48-5cc1-45e8-adf8-9828c0c1cda9","Principles","v8","7c471f3c5d131df252bcb5895eb02a1949b34f117ec64d01e68755d4d65e2d73"],
  ["135e1d95-07e8-47ab-ad34-7735f74e02ee","Arguments in Saturated ADA","v2","0cbcbd63ff60630f9a4b64d878ad3567ebd524d793c94cd239689913d7d27351"],
  ["a5240afe-ae35-4ec6-b256-c14b478d126d","Abstract Ordinals","v3","59068fe527400d817da12cf344d240cca46b45f3ea73e7f23aaa8d43e902385b"],
  ["cb37f7cf-d638-4a69-88d1-8b7eb2a72071","Peano Arithmetic","v3","d4474866f97fa61fbe094683951c4296082c1a3176ee74d3a10ddd31d3e35439"],
  ["95d59bfa-1312-43ba-8ff4-fd259ee584a2","Sets","v9","01d914be3d193b922c92b39f1bea335653cda0d7efb18a3767e2ccbea98fb68a"],
  ["1294aae9-b541-4490-9ea2-db719734cc9d","Ordinals","v5","c19b398bdc1bc4a315d64687482a1e61f4a5d09f3b7ccf5897168b9380085f35"],
  ["62f8f2ce-c07a-4de6-bff5-1b62ca6e7a0d","Relations","v5","a518f5362ca87ad8816cf671bff236acec19bb047a7845074f1566b982c8b696"],
  ["e4b9130d-e8bc-45dc-9893-60347515af20","Ordinal Arithmetic","v2","e1fcbf316c19e9411cc0a14c8ab893a7df5d86e929da1cb3e3d01b4f135f08c0"],
  ["8c9f891f-b1d9-427d-8dd9-b7d3431ff881","Functions","v5","1647f577465aa33fde2cda1ef95005f643f63c178062fec0291458e8ec6a4b04"],
  ["5d9d15b3-77fa-4efd-84c1-8dfabf27f235","Posets","v1","b395a925d71628fad14717d13c08c67ea327b34173b56daa71245a13dbbec764"],
  ["3ec26df4-6d4b-49b0-a52f-ceafd0d3ab75","Cardinals","v2","b579e38bc4a46422f69c4b8dab2c9971a34a8a2e404a04b146292113b9f10df5"],
];

export async function checkRevision(folder,tmp,log=console.log){
  const books=baseline.map(([id,title,version,digest])=>{
    const file=join(folder,'ready',id+'.json');
    let b;
    try { b=JSON.parse(readFileSync(file,'utf8')) }
    catch { throw Error('Missing or unreadable revision for '+title+' in '+file) }
    check(b.id===id && b.title===title && b.version===version && b.oldSourceHash===digest,
      title+' must be based on the reviewed '+version+' download.');
    return b;
  });
  const previous=join(folder,'prior-closure','ready');
  if(!existsSync(previous))return prepareRevision(books,tmp,log);
  // Bind all 11 archived inputs, including IDs, Python sources and reports.
  // Never infer which release may be overwritten from the live D1 rows.
  const files=baseline.map(([id])=>id).sort().map(id=>readFileSync(join(previous,id+'.json')));
  check(sha(files.map(sha).join(''))==='87f9d5a13884567fb2b6dcc1c108dfd17467c6ba431603e772e8cc2731f39795',
    'The archived pre-closure revision differs from the reviewed release.');
  return prepareRevision(books,tmp,log,files.map(file=>JSON.parse(file)));
}

export async function prepareRevision(books,tmp,log=console.log,previous=[]){
  return prepareBooks(books,tmp,log,previous,[]);
}

async function prepareBooks(books,tmp,log,previous,inherited){
  // The Worker already implements dependency resolution, replay parsing,
  // attribution, archive creation and the public cover overlay. Expose those
  // functions only on a temporary copy, never on the deployed Worker.
  const dir=mkdtempSync(join(tmp,'revision-'));
  cpSync(new URL('../worker/',import.meta.url),dir,{recursive:true});
  const file=join(dir,'index.mjs');
  appendFileSync(file,'\nexport {validatePublication,publicationProofs,editionFiles,draftStructure,fileHeaders,effectiveCover,withCover,savedManuscript,encodeProofReport};\n');
  const worker=await import(pathToFileURL(file).href);
  check(books.length && new Set(books.flatMap(b=>[b.id,b.newId])).size===2*books.length,
    'Use distinct publication IDs for the complete revision.');
  const archived=new Map(previous.map(b=>[b.id,b]));
  check(!previous.length || previous.length===books.length && books.every(b=>archived.has(b.id)),
    'The previous release must include exactly the same catalogue.');
  const ordered=books.map(b=>{
    const r=b.proofStats, py=b.python;
    const edition=+b.version?.slice(1);
    const next=b.newVersion??'v'+(edition+1);
    check(b.author===author && /^[a-z0-9_-]{1,64}$/.test(b.newId) && /^[0-9a-f]{64}$/.test(b.oldSourceHash) &&
      /^v[1-9]\d*$/.test(b.version) && /^v[1-9]\d*$/.test(next) && Number.isSafeInteger(+next.slice(1)) &&
      +next.slice(1)>edition && Array.isArray(b.parents) && Array.isArray(b.ancestors),
      b.title+' has invalid edition metadata.');
    check(typeof b.raw==='string' && Buffer.byteLength(b.raw)<=1800000 &&
      r?.kernel==='60' && r.version===checkerVersion('60') && r.complete===true && r.sourceHash===sha(b.raw),
      b.title+' needs a current, complete v60 report for this exact manuscript of at most 1,800,000 bytes.');
    check(py?.kernel==='60' && py.boolean===false && !py.useBoolean && Array.isArray(py.bodies) &&
      py.bodies.length===b.ancestors.length+1 && py.bodies.every(body=>typeof body==='string'),
      b.title+' needs its complete v60 Python replay.');
    const structure=readStructure({structure_lines:b.structureLines});
    check(structure.saturationVersion===60 && structure.saturationKernel==='60' &&
      structure.saturationBadge!==null && worker.draftStructure(b.raw,structure)===b.structureLines,
      b.title+' needs a v60 badge report covering every line.');
    return {...b,newTitle:b.newTitle??b.title,next,adaGenerated:structure.adaGenerated};
  }).sort((a,b)=>a.ancestors.length-b.ancestors.length);

  // The in-memory index offers only the new editions. Nothing can silently
  // bind to a previous edition or to an unspecified remote dependency.
  const local=new DatabaseSync(':memory:');
  const db={prepare:sql=>({bind:(...args)=>({all:()=>({results:local.prepare(sql).all(...args)})})})};
  const items=[];
  try{
    local.exec('CREATE TABLE publications(id TEXT PRIMARY KEY,title TEXT,edition INTEGER,ancestors TEXT,manuscript_hash TEXT,proof_stats TEXT,use_boolean INTEGER)');
    const put=local.prepare("INSERT INTO publications VALUES(?,?,?,?,?,NULL,0)");
    const snapshots=new Map();
    // A targeted proof update has read-only dependencies. Use the pinned
    // editions to check the embedded sources without planning any writes to them.
    for(const parent of inherited){
      const m=await worker.savedManuscript(parent.raw);
      put.run(parent.newId,parent.newTitle??parent.title,parent.edition,JSON.stringify(parent.ancestors),sha(m.body));
      snapshots.set(parent.newId,{newId:parent.newId,title:parent.newTitle??parent.title,body:m.body,
        displays:m.displays??null,replays:m.proofs?.replayLines||{}});
    }
    for(const b of ordered){
      try{
        check(b.ancestors.every(id=>snapshots.has(id)),'Unknown, circular or out-of-order ancestry.');
        const m=await worker.validatePublication({DB:db},null,b.raw);
        check(same(m.ancestors,b.ancestors) && same(m.parents,b.parents),'Unexpected edition dependencies.');
        for(const [i,item] of m.imports.entries()){
          const parent=snapshots.get(m.ancestors[i]);
          check(item.publicationId===parent.newId && item.title===parent.title &&
            item.alias===parent.title.replaceAll(' ','_') && same(item.displays??null,parent.displays) &&
            item.source===parent.body && same(item.replayLines||{},parent.replays),
            'Incorrect embedded edition, title, alias, display settings, source or replay for '+item.alias+'.');
        }
        check(m.cover?.title.trim()===b.newTitle,'The new edition needs a matching cover title.');
        const summary=(m.cover.abstract||'').trim();
        const report=await worker.publicationProofs(b.proofStats,b.raw,m.body,m.imports,new Map());
        const portable=portableOrigins(m,report,worker.fileHeaders(b.raw).imports);
        const methods=portable||{};
        const adaProofs=portable?report.stamps:generatedProofStamps(m,report,null,null,methods);
        const origin=adaProofs.length && adaProofs.length===report.theorems ? report.sourceHash : '';
        check(b.adaGenerated===undefined || b.adaGenerated===!!origin,'The draft badge conflicts with the proof credits.');
        const {archive,proofStats}=await worker.editionFiles(db,m.ancestors,
          {id:b.newId,title:b.newTitle,version:b.next},b.python,report,{adaProofs},methods);
        const item={b,summary,hash:m.hash,archive,proofStats,origin};
        if(previous.length)await prepareRefresh(item,m,archived.get(b.id),worker,db,report);
        const bytes=[b.newTitle,b.raw,summary,b.structureLines,item.refreshedStats||proofStats,JSON.stringify(m.ancestors),JSON.stringify(m.parents)]
          .reduce((size,s)=>size+Buffer.byteLength(s),0);
        check(bytes+2048<=2000000,'The publication and metadata exceed the database row limit.');
        put.run(b.newId,b.newTitle,+b.next.slice(1),JSON.stringify(m.ancestors),m.hash);
        snapshots.set(b.newId,{newId:b.newId,title:b.newTitle,body:m.body,displays:m.displays??null,
          replays:m.proofs?.replayLines||{}});
        items.push(item);
        log(b.newTitle+' '+b.next+' · '+report.confirmed+' results · '+archive.deductions+' deductions · '+bytes+' bytes');
      }catch(error){throw Error(b.title+' — '+error.message)}
    }
  }finally{local.close()}
  return {items,worker,tmp,previous};
}

async function prepareRefresh(item,after,old,worker,db,newReport){
  const {b,hash,proofStats}=item;
  const report=old.proofStats;
  check(['id','title','author','version','newId','parents','ancestors','oldSourceHash'].every(k=>same(old[k],b[k])) &&
    (old.newTitle??old.title)===b.newTitle && (!old.newVersion || old.newVersion===b.next) &&
    report.kernel==='60' && report.complete===true && report.sourceHash===sha(old.raw) &&
    ['axioms','confirmed','theorems','stamps'].every(k=>same(report[k],b.proofStats[k])),
    'The refreshed publication must keep its original identity, dependencies and result inventory.');
  const before=await worker.savedManuscript(old.raw);
  check(same(before.cover,after.cover) && same(before.displays,after.displays),
    'A proof refresh cannot change the cover or display settings.');
  const declarations=m=>publicationStatements(m.body,m.imports,m.displays,b.ancestors);
  check(same(declarations(before),declarations(after)),
    'A proof refresh cannot change declarations, theorem statements or numbering.');
  const previousHash=sha(before.body);
  // Recreate the prior proof index using the archived checker version
  // and recipe. Its original ZIP has its own kernel and is verified from
  // the stored manifest below. Only current archives are ever written.
  const priorReport={...newReport,version:report.version,sourceHash:report.sourceHash};
  const portable=portableOrigins(before,priorReport,worker.fileHeaders(old.raw).imports);
  const methods=portable||{};
  const adaProofs=portable?priorReport.stamps:generatedProofStamps(before,priorReport,null,null,methods);
  const priorFiles=await worker.editionFiles(db,old.ancestors,{id:b.newId,title:b.newTitle,version:b.next},
    old.python,priorReport,{adaProofs},methods);
  item.previous={book:old,hash:previousHash,proofStats:priorFiles.proofStats,
    origin:adaProofs.length && adaProofs.length===report.theorems ? priorReport.sourceHash : ''};
  // Resolve a child's exact earlier snapshot even if this edition has a
  // shorter proof. An import with any other body must still be rejected.
  item.refreshedStats=refreshStats(worker,proofStats,b.proofStats.sourceHash,
    previousHash===hash?[]:[{ancestors:b.ancestors,hashes:[previousHash]}]);
  check(item.refreshedStats.length<=95000,'The refreshed proof report exceeds the storage limit.');
}

function refreshStats(worker,proofStats,sourceHash,previousSources){
  const stats=JSON.parse(proofStats);
  stats.editionState.updateId='closure-'+sourceHash;
  stats.editionState.previousSources=previousSources;
  return worker.encodeProofReport(stats);
}

// Encode SQL data, including metadata read from the database. No source text,
// quotes or embedded statement delimiters reach Wrangler's SQL parser.
const hex=s=>"CAST(X'"+Buffer.from(s).toString('hex')+"' AS TEXT)";
const family='coalesce(p.series_id,p.draft_id)';
const latest='(SELECT q.id FROM publications q WHERE coalesce(q.series_id,q.draft_id)='+family+' ORDER BY q.edition DESC LIMIT 1)';
const owned='publications p JOIN drafts d ON d.id=p.draft_id JOIN drafts root ON root.id='+family+
  ' AND root.owner=d.owner JOIN accounts a ON a.id=d.owner AND a.username=p.author'+
  ' LEFT JOIN publication_covers c ON c.publication_id=p.id';
const countLatest='(SELECT count(*) FROM publications p WHERE p.author='+hex(author)+' AND p.id='+latest+')';

function readPrior(select,b,worker){
  const [rows,targets]=select('SELECT p.id,p.draft_id,p.title,p.author,p.edition,p.revision,p.summary,p.raw,p.manuscript_hash,'+
    "json_extract(p.proof_stats,'$.sourceHash') AS sourceHash,c.cover AS overlay,coalesce(c.revision,0) AS coverRevision,"+
    family+' AS family,'+latest+' AS latest,coalesce(p.next_edition,p.edition+1) AS next FROM '+owned+
    ' WHERE p.id='+hex(b.id)+' AND p.author='+hex(author)+' AND p.use_boolean=0;'+
    'SELECT id FROM publications WHERE id='+hex(b.newId));
  const old=rows[0];
  check(old && 'v'+old.edition===b.version && old.author===b.author &&
    [old.edition,old.revision,old.coverRevision].every(Number.isSafeInteger) &&
    (old.latest===b.id || old.latest===b.newId) && !!targets.length===(old.latest===b.newId),
    b.title+' has a different owner, history, latest edition or occupied publication ID. Review the current catalogue.');
  const headers=worker.fileHeaders(old.raw);
  const cover=worker.effectiveCover(headers,old);
  const visible=old.overlay ? worker.withCover(old.raw,headers,cover) : old.raw;
  const body=old.raw.slice(headers.offset).replace(/\r\n?/g,'\n');
  check(cover.title===b.title && sha(visible)===b.oldSourceHash &&
    sha(old.raw)===old.sourceHash && sha(body)===old.manuscript_hash,
    b.title+' changed since the reviewed download. Check its cover and source before publishing.');
  check(Number.isSafeInteger(old.next) && old.next>old.edition && (!b.newVersion || b.newVersion==='v'+old.next),
    b.title+' has a different next edition number. Check the history before publishing.');
  return {...old,visible};
}

// Wrangler imports a remote --file as one transaction. Place every guard
// ahead of every draft or publication insert. If a guard fails, D1 rolls the
// import back, including the temporary staging tables.
function migration(items,prior,refresh,dependencies){
  const token=randomUUID().replaceAll('-','');
  const guard='ada_revision_guard_'+token,stage='ada_revision_parts_'+token;
  const statements=[];
  function add(sql){
    check(Buffer.byteLength(sql)<96000,'A revision statement exceeds the database limit.');
    statements.push(sql+';');
  }
  function insist(sql){add('INSERT INTO '+guard+' SELECT CASE WHEN ('+sql+') THEN 1 ELSE 0 END')}
  let key=0;
  function value(s){
    if(s===null)return 'NULL';
    if(s.length<1000)return hex(s);
    const k=++key;
    for(let start=0;start<s.length;){
      let end=Math.min(start+14000,s.length);
      if(end<s.length && /[\ud800-\udbff]/.test(s[end-1]))end--;
      add('INSERT INTO '+stage+' VALUES('+k+','+start+','+hex(s.slice(start,end))+')');
      start=end;
    }
    return "(SELECT group_concat(chunk,'') FROM (SELECT chunk FROM "+stage+" WHERE k="+k+" ORDER BY i))";
  }
  add('CREATE TABLE '+guard+'(ok INTEGER NOT NULL CHECK(ok=1))');
  add('CREATE TABLE '+stage+'(k INTEGER,i INTEGER,chunk TEXT NOT NULL,PRIMARY KEY(k,i))');
  if(dependencies){
    check(refresh && items.length===1 && items[0].b.title==='Cardinals' &&
      same(dependencies.map(d=>d.newId),items[0].b.ancestors),'Invalid Cardinals update scope.');
    for(const parent of dependencies){
      insist('EXISTS(SELECT 1 FROM publications WHERE id='+hex(parent.newId)+
        ' AND edition='+parent.edition+' AND author='+hex(parent.author)+
        " AND json_extract(proof_stats,'$.sourceHash')="+hex(parent.proofStats.sourceHash)+')');
    }
  }else insist(countLatest+'='+items.length);
  for(const {b} of items){
    const old=prior.get(b.id);
    insist('EXISTS(SELECT 1 FROM '+owned+' WHERE p.id='+hex(b.id)+' AND '+hex(old.latest)+'='+latest+
      ' AND p.author='+hex(author)+' AND p.use_boolean=0 AND p.draft_id='+hex(old.draft_id)+
      ' AND '+family+'='+hex(old.family)+' AND p.title='+value(old.title)+' AND p.summary='+value(old.summary)+
      ' AND p.edition='+old.edition+' AND p.revision='+old.revision+' AND coalesce(p.next_edition,p.edition+1)='+old.next+
      ' AND p.raw='+value(old.raw)+' AND p.manuscript_hash='+hex(old.manuscript_hash)+
      " AND json_extract(p.proof_stats,'$.sourceHash')="+hex(old.sourceHash)+
      ' AND c.cover IS '+value(old.overlay)+' AND coalesce(c.revision,0)='+old.coverRevision+
      (refresh?'':' AND NOT EXISTS(SELECT 1 FROM publications WHERE id='+hex(b.newId)+')')+')');
    if(!refresh)continue;
    const {p,zip,parts}=refresh.get(b.newId),id=hex(b.newId);
    insist('EXISTS(SELECT 1 FROM '+owned+' WHERE p.id='+id+' AND p.id='+latest+
      ' AND p.author='+hex(author)+' AND p.use_boolean=0 AND p.draft_id='+hex(p.draft_id)+
      ' AND '+family+'='+hex(old.family)+' AND p.edition='+p.edition+' AND p.revision=1'+
      ' AND p.published_at='+hex(p.published_at)+' AND p.title='+value(p.title)+' AND p.summary='+value(p.summary)+
      ' AND p.parents='+value(p.parents)+' AND p.ancestors='+value(p.ancestors)+' AND c.publication_id IS NULL'+
      ' AND p.raw='+value(p.raw)+' AND p.manuscript_hash='+hex(p.manuscript_hash)+
      ' AND p.proof_stats='+value(p.proof_stats)+' AND p.structure_lines='+value(p.structure_lines)+
      ' AND p.ada_source_hash IS '+value(p.ada_source_hash)+')');
    insist('EXISTS(SELECT 1 FROM publication_python WHERE publication_id='+id+' AND edition='+zip.edition+
      ' AND ancestors='+value(zip.ancestors)+' AND source_hash='+hex(zip.source_hash)+
      ' AND checker_version='+hex(zip.checker_version)+' AND format='+archiveFormat+
      " AND provenance='publisher' AND payload_hash="+hex(zip.payload_hash)+
      ' AND parts='+parts.length+' AND deductions='+zip.deductions+')');
    insist('(SELECT count(*) FROM publication_python_parts WHERE publication_id='+id+')='+parts.length);
    for(const {part,data} of parts){
      insist('EXISTS(SELECT 1 FROM publication_python_parts WHERE publication_id='+id+
        " AND part="+part+" AND data='"+data+"')");
    }
  }
  const stamp=hex(new Date().toISOString());
  for(const {b,hash,origin,archive,proofStats,summary,refreshedStats} of items){
    const old=prior.get(b.id),id=hex(b.newId);
    if(refresh){
      add('UPDATE publications SET raw='+value(b.raw)+',manuscript_hash='+hex(hash)+
        ',structure_lines='+value(b.structureLines)+',proof_stats='+value(refreshedStats)+' WHERE id='+id);
      // The origins-reset trigger clears the hash on a changed source.
      add('UPDATE publications SET ada_source_hash='+hex(origin)+' WHERE id='+id);
      for(const table of ['publication_contexts','publication_python_parts','publication_python'])
        add('DELETE FROM '+table+' WHERE publication_id='+id);
    }else{
      // Use the same draft/edition relationship as Publish > Continue.
      const draft=hex(randomUUID());
      add('INSERT INTO drafts(id,owner,title,raw,revision,updated_at,source_publication_id,structure_lines) '+
        'SELECT '+draft+',d.owner,'+hex(b.newTitle)+','+value(b.raw)+',1,'+stamp+',p.id,'+value(b.structureLines)+
        ' FROM publications p JOIN drafts d ON d.id=p.draft_id WHERE p.id='+hex(b.id));
      add('INSERT INTO publications(id,draft_id,revision,series_id,edition,author,title,raw,manuscript_hash,'+
        'use_boolean,parents,ancestors,summary,published_at,proof_stats,ada_source_hash,structure_lines) SELECT '+
        id+',d.id,d.revision,'+hex(old.family)+','+old.next+','+hex(author)+',d.title,d.raw,'+hex(hash)+',0,'+
        value(JSON.stringify(b.parents))+','+value(JSON.stringify(b.ancestors))+','+value(summary)+','+stamp+','+
        value(proofStats)+','+hex(origin)+',d.structure_lines FROM drafts d WHERE d.id='+draft);
    }
    add('INSERT INTO publication_python(publication_id,edition,ancestors,source_hash,checker_version,format,provenance,payload_hash,parts,deductions) '+
      'SELECT id,edition,ancestors,'+hex(b.proofStats.sourceHash)+','+hex(b.proofStats.version)+','+archiveFormat+
      ",'publisher',"+hex(archive.digest)+','+archive.parts.length+','+archive.deductions+' FROM publications WHERE id='+id);
    archive.parts.forEach((data,i)=>{
      check(/^[A-Za-z0-9+/=]+$/.test(data) && data.length<=80000,'Malformed Python download.');
      add("INSERT INTO publication_python_parts(publication_id,part,data) VALUES("+id+","+i+",'"+data+"')");
    });
    insist('(SELECT count(*) FROM publication_python_parts WHERE publication_id='+id+')='+archive.parts.length);
  }
  add('DROP TABLE '+stage);
  add('DROP TABLE '+guard);
  return statements.join('\n')+'\n';
}

// Only a complete batch in a single known state is eligible. An older
// checker is accepted here solely to identify the archived source, never
// as the authority for a replacement report or download.
async function inspect(items,prior,select,refresh){
  const rowsById=new Map();
  let initial=true,updated=true,previous=true;
  for(const {b,hash,summary,proofStats,origin,archive,refreshedStats,previous:baseline} of items){
    const id=hex(b.newId),old=prior.get(b.id);
    const [rows,manifests,parts]=select('SELECT p.raw,p.title,p.edition,p.summary,p.manuscript_hash,p.parents,p.ancestors,'+
      'p.draft_id,p.published_at,p.ada_source_hash,p.proof_stats,p.structure_lines FROM '+owned+
      ' WHERE p.id='+id+' AND p.id='+latest+' AND p.author='+hex(author)+' AND '+family+'='+hex(old.family)+
      ' AND p.revision=1 AND p.use_boolean=0 AND p.draft_id<>'+hex(old.draft_id)+' AND c.publication_id IS NULL;'+
      'SELECT * FROM publication_python WHERE publication_id='+id+';'+
      'SELECT part,data FROM publication_python_parts WHERE publication_id='+id+' ORDER BY part');
    const p=rows[0],zip=manifests[0],original=refresh?.get(b.newId)?.p;
    const message='The stored '+b.newTitle+' '+b.next+' or its download differs from the reviewed release.';
    check(p && p.title===b.newTitle && 'v'+p.edition===b.next && p.summary===summary &&
      p.ancestors===JSON.stringify(b.ancestors) && p.parents===JSON.stringify(b.parents) &&
      (!original || p.draft_id===original.draft_id && p.published_at===original.published_at) &&
      zip?.edition===p.edition && zip.ancestors===p.ancestors && zip.format===archiveFormat && zip.provenance==='publisher' &&
      parts.every(({data})=>/^[A-Za-z0-9+/=]+$/.test(data) && data.length<=80000) &&
      await archiveBytes(parts.map(part=>({...zip,...part}))),message);
    const current=p.raw===b.raw && p.manuscript_hash===hash && p.ada_source_hash===origin &&
      p.structure_lines===b.structureLines && zip.source_hash===b.proofStats.sourceHash &&
      zip.checker_version===b.proofStats.version && zip.deductions===archive.deductions && zip.payload_hash===archive.digest;
    initial &&= current && p.proof_stats===proofStats;
    updated &&= current && p.proof_stats===refreshedStats;
    const book=baseline?.book;
    previous &&= !!book && p.raw===book.raw && p.manuscript_hash===baseline.hash &&
      p.structure_lines===book.structureLines && (p.proof_stats===baseline.proofStats ||
        (baseline.refreshedStats!==undefined && p.proof_stats===baseline.refreshedStats)) && p.ada_source_hash===baseline.origin &&
      zip.source_hash===book.proofStats.sourceHash && zip.checker_version===book.proofStats.version &&
      zip.deductions===countDeductions(book.python.bodies.at(-1));
    check(initial || updated || previous,message);
    rowsById.set(b.newId,{p,zip,parts});
  }
  if(refresh)check(updated,'The refreshed editions could not be verified.');
  return initial||updated ? null : rowsById;
}

export async function installRevision({plans,select,apply,folder,publishSite,log=console.log}){
  let {items}=plans;
  const [[{n}]]=select('SELECT '+countLatest+' AS n');
  check(n===items.length,'The current number of publication histories has changed. Review the catalogue.');
  const prior=new Map(items.map(({b})=>[b.id,readPrior(select,b,plans.worker)]));
  const installed=items.filter(({b})=>prior.get(b.id).latest===b.newId).length;
  check(!installed || installed===items.length,'Only part of this revision is present. Check the histories before continuing.');
  if(items.some(({b})=>b.next!=='v'+prior.get(b.id).next)){
    // A deleted edition reserves its old number. Regenerate *all* Python
    // module names referring to this history before any remote write.
    log('Using reserved next edition numbers from the current publication histories.');
    const books=items.map(({b})=>({...b,newVersion:'v'+prior.get(b.id).next}));
    ({items}=await prepareRevision(books,plans.tmp,log,plans.previous));
  }
  const refresh=installed ? await inspect(items,prior,select) : null;
  if(installed && !refresh){
    log('All editions already published and verified. Skipping the database import.');
    await publishSite();
    return;
  }
  const sql=migration(items,prior,refresh);
  const backup=mkdtempSync(join(folder,'before-'));
  for(const {b} of items){
    if(refresh){
      const snapshot=refresh.get(b.newId);
      const file=join(backup,b.newId+'.json');
      writeFileSync(file,JSON.stringify(snapshot),{mode:0o600,flag:'wx'});
      check(readFileSync(file,'utf8')===JSON.stringify(snapshot),'Could not back up '+b.title+'.');
      continue;
    }
    const file=join(backup,b.id+'.ada');
    writeFileSync(file,prior.get(b.id).visible,{mode:0o600,flag:'wx'});
    check(sha(readFileSync(file))===b.oldSourceHash,'Could not back up '+b.title+'.');
  }
  log('Saved previous public manuscripts in '+backup);
  await publishSite();
  log((refresh?'Refreshing ':'Publishing ')+items.length+' editions and Python downloads in a single guarded import.');
  try{
    await apply(sql);
    check(!await inspect(items,prior,select,refresh),'The revision import did not complete.');
  }catch(error){
    throw Error('The website was published. The edition import or its verification failed. Check for concurrent changes and rerun --revise-theories with the same files. '+error.message);
  }
  log('Verified '+items.length+' editions, proof reports and downloads. Previous editions and working drafts are unchanged.');
}

// Both S2 reports were checked with the current kernel. Each one keeps the
// imports of its corresponding S3 release, including the exact edition of Sets.
// The digests cover all six inherited submissions and the original Cardinals,
// then the new manuscript and certificate together.
const s2Editions=[
  {base:'',source:'S2-current',
    original:'f10b839feedeab142c3a508067a90c66ac3f461a6618453bbc5738e0283d4829',
    replacement:'05edbd361432a8b22d3da5db487a924139618ed53a8424e408e5fc15d6d7071b'},
  {base:'prior-closure',source:'S2',
    original:'99539a0ff8cd4657d396481df920bc1ed6459af7c06bf3f0a9128c0776c191d4',
    replacement:'576496c3a67232d7262a019f39bf0f3d31f7d94d32c1a52f16876fd5ed288af8'},
];

export async function checkCardinalsS2(folder,tmp,log=console.log){
  const plans=[];
  for(const edition of s2Editions){
    const submission=title=>{
      const [id]=baseline.find(row=>row[1]===title);
      return readFileSync(join(folder,edition.base,'ready',id+'.json'));
    };
    const inputs=['Principles','Sets','Relations','Functions','Ordinals','Ordinal Arithmetic','Cardinals'].map(submission);
    check(sha(inputs.map(sha).join(''))===edition.original,'The reviewed Cardinals release or one of its imports has changed.');
    const old=JSON.parse(inputs.pop());
    const dependencies=inputs.map(data=>{
      const b=JSON.parse(data);
      return {...b,edition:b.newVersion?+b.newVersion.slice(1):+b.version.slice(1)+1};
    });
    check(same(dependencies.map(p=>p.newId),old.ancestors),'Unexpected Cardinals dependency order.');
    const file=join(folder,'experiments',edition.source,'Cardinals');
    const raw=readFileSync(file+'.ada','utf8'),cert=readFileSync(file+'.json','utf8');
    check(sha(sha(raw)+sha(cert))===edition.replacement,'The checked S2 file or its certificate has changed.');
    const b={...old,...JSON.parse(cert),raw};
    const {items:[item],worker}=await prepareBooks([b],tmp,log,[old],dependencies);
    const {adaProofs}=JSON.parse(item.refreshedStats).editionState;
    check(item.hash===item.previous.hash && item.archive.deductions===4661 && item.origin==='' &&
      b.proofStats.confirmed===364 && readStructure({structure_lines:b.structureLines}).saturationBadge==='S2' &&
      same(adaProofs,b.proofStats.stamps.filter(s=>s!=='7.305')) && adaProofs.length===363,
      'Expected the verified S2 proof of Folding the square and the other 363 proof credits.');
    if(!edition.base){
      // The same S3A report could be installed directly or by refreshing S3.
      item.previous.refreshedStats=refreshStats(worker,item.previous.proofStats,old.proofStats.sourceHash,[]);
    }
    plans.push({item,worker,dependencies});
  }
  return plans;
}

export async function installCardinalsS2({plans,select,apply,folder,log=console.log}){
  const id=plans[0].item.b.newId;
  const [[row]]=select("SELECT json_extract(proof_stats,'$.sourceHash') AS sourceHash FROM publications WHERE id="+hex(id));
  const plan=plans.find(({item})=>row && [item.b,item.previous.book].some(b=>b.proofStats.sourceHash===row.sourceHash));
  check(plan,'No matching reviewed Cardinals v3 is installed. No changes made. Check the published edition.');
  const {item,worker,dependencies}=plan,{b}=item;
  const old=readPrior(select,b,worker);
  check(old.latest===id,'Only the current reviewed edition of Cardinals can receive this proof.');
  const prior=new Map([[b.id,old]]);
  const refresh=await inspect([item],prior,select);
  if(!refresh){
    log('Cardinals S2 is already installed and verified.');
    return;
  }
  const sql=migration([item],prior,refresh,dependencies);
  const backup=mkdtempSync(join(folder,'before-cardinals-'));
  const file=join(backup,id+'.json'),snapshot=JSON.stringify(refresh.get(id));
  writeFileSync(file,snapshot,{mode:0o600,flag:'wx'});
  check(readFileSync(file,'utf8')===snapshot,'Could not save the previous Cardinals edition.');
  log('Saved the previous Cardinals edition and its Python download in '+backup);
  await apply(sql);
  await inspect([item],prior,select,refresh);
  log('Verified Cardinals v3 · S2 · 364 results · 4,661 deductions · 363 ADA credits. No other theory was changed.');
}
