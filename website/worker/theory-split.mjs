// All manuscript changes are derived here from published snapshots. The
// browser supplies a partition, cover fields and ordinary publication reports.
// It cannot submit a new body, author, series, predecessor or version number.
import {splitGraph,prepareSplit,identityReferences,rewriteDependents} from './split-core.mjs';
import {ancestry,asImport,importHeader,partAliases,partition,revisionOrder,serializeBook} from './split-plan.mjs';
import {encodeSource,readSource,sourceInfo} from './workspace-source.mjs';
import {splitStructure} from './structure.mjs';
import {reportKernel} from './checker-versions.mjs';
import {archiveFormat} from './python.mjs';

const stale='This publication or its inheritance changed. Reopen the splitter to review the current editions.';
const missing='This review expired or was replaced. Reopen the splitter.';
const lifetime=7*86400;
const now=()=>Math.floor(Date.now()/1000);

// The same query runs on opening and inside the final conditional write.
// Include indirect users and pinned versions, even if an earlier update
// added a prerequisite absent from a descendant's flattened import list.
const snapshot=`WITH RECURSIVE affected(id) AS (
  SELECT id FROM publications WHERE id=?
  UNION
  SELECT p.id FROM affected a JOIN publications p
    ON EXISTS(SELECT 1 FROM json_each(p.ancestors) WHERE value=a.id)
), records AS (
  SELECT json_object('id',p.id,'owner',d.owner,'author',p.author,'edition',p.edition,
    'next',coalesce(p.next_edition,p.edition+1),'family',coalesce(p.series_id,p.draft_id),
    'latest',(SELECT q.id FROM publications q WHERE coalesce(q.series_id,q.draft_id)=coalesce(p.series_id,p.draft_id)
              ORDER BY q.edition DESC LIMIT 1),
    'title',coalesce(json_extract(c.cover,'$.title'),p.title),'overlay',coalesce(c.revision,0),
    'hash',p.manuscript_hash,'revision',p.revision,'ancestors',json(p.ancestors),
    'source',json_extract(p.proof_stats,'$.sourceHash'),
    'kernel',coalesce(json_extract(p.proof_stats,'$.kernel'),'53')) AS entry
  FROM affected a JOIN publications p ON p.id=a.id JOIN drafts d ON d.id=p.draft_id
  LEFT JOIN publication_covers c ON c.publication_id=p.id ORDER BY p.id
) SELECT json_group_array(json(entry)) AS basis FROM records`;

function receipt(recipe){
  const describe=out=>({id:out.id,title:out.title,version:out.version});
  return {parts:recipe.plan.parts.map(p=>describe(recipe.outputs.find(o=>o.partId===p.id))),
    dependents:recipe.outputs.filter(o=>!o.partId).map(describe)};
}
function review(id,recipe){
  return {job:id,total:recipe.outputs.length,
    parts:recipe.plan.parts.map(p=>{
      const o=recipe.outputs.find(o=>o.partId===p.id);
      return {id:p.id,title:p.title,count:o.count,parents:o.parents,version:o.version};
    }),
    dependents:recipe.outputs.filter(o=>!o.partId).map(o=>({
      id:o.oldId,title:o.title,version:o.version,previousVersion:o.previousVersion,author:o.author}))};
}
function transform(api,fn){
  try{return fn()}
  catch(e){
    if(e instanceof api.Problem)throw e;
    throw new api.Problem(422,String(e.message||'Could not map this manuscript.').slice(0,600));
  }
}
async function readOriginal(db,id,api){
  const row=await db.prepare(`SELECT p.id,p.raw,p.title,p.summary,p.proof_stats,p.structure_lines,p.edition,p.ancestors,
    p.ada_source_hash=json_extract(p.proof_stats,'$.sourceHash') AS adaGenerated,c.cover AS overlay
    FROM publications p LEFT JOIN publication_covers c ON c.publication_id=p.id WHERE p.id=?`).bind(id).first();
  api.requireValue(row,stale,409);
  row.raw=await readSource(db,row.raw);
  const book=row.manuscript=await api.savedManuscript(row.raw);
  book.structure=row.structure_lines;
  book.cover=api.effectiveCover(api.fileHeaders(row.raw),row);
  const ancestors=JSON.parse(row.ancestors);
  api.requireValue(!book.boolean&&ancestors.length===book.imports.length,
    'This edition needs a current ADA import list before it can be split.',422);
  book.imports=book.imports.map((item,i)=>{
    api.requireValue(item.inherited&&(!item.publicationId||item.publicationId===ancestors[i]),
      'The embedded edition IDs differ from the published inheritance.',422);
    return {...item,publicationId:ancestors[i]};
  });
  return row;
}

function sourceBlocks(db,id,{stored,parts}){
  return parts.map((data,i)=>db.prepare(`INSERT INTO workspace_source_parts(source,part,data)
    SELECT raw,?,? FROM split_editions WHERE id=? AND raw=?`).bind(i,data,id,stored));
}

async function stage(db,job,out,book,api){
  // Keep just the local manuscript until /next asks for this particular
  // part. Otherwise the same external library can be compressed and bound
  // dozens of times in a single D1 batch. A JSON null in parents identifies
  // an unfinished row and cannot pass the check or the final transaction.
  const deferred=out.partId&&book.imports.length>0;
  api.requireValue(book.imports.length<=30,'After splitting, '+out.title+' would exceed the publication limit of 30 inherited editions.',422);
  const raw=await serializeBook(deferred?{...book,imports:[]}:book).catch(e=>{throw new api.Problem(422,e.message)});
  const {ancestors,parents}=transform(api,()=>ancestry(book.imports));
  const {stored,parts}=await encodeSource(raw);
  const structure=api.draftStructure(raw,splitStructure(book.structure,book.lineMap));
  const insert=db.prepare(`INSERT INTO split_editions
    (job,position,id,source_id,draft_id,edition,new_series,title,summary,raw,ancestors,parents,manuscript_hash,structure_lines)
    SELECT id,?,?,?,?,?,?,?,?,?,?,?,?,? FROM theory_splits WHERE id=? AND receipt IS NULL
    ON CONFLICT(job,position) DO NOTHING RETURNING id`)
    .bind(out.position,out.id,out.oldId,api.uid(),Number(out.version.slice(1)),+!!out.newSeries,
      book.cover.title,book.cover.abstract,stored,JSON.stringify(ancestors),JSON.stringify(deferred?null:parents),
      await api.manuscriptHash(book.body,book.displays),structure,job);
  const blocks=sourceBlocks(db,out.id,{stored,parts});
  return {statements:[insert,...blocks],raw,ancestors};
}

// Only the server's independent reading of the publication can authorize
// the tree and renumbering. Never accept nodes or edges from the preview.
function compile(api,book,request){
  const parsed=prepareSplit(book);
  const graph=parsed.graph();
  const {ordered,plan}=partition(graph,request,c=>{
    api.validateCover(c);api.safeMetadata(c);
  });
  const aliases=partAliases(plan.parts,book.imports);
  return {ordered,plan,aliases,...parsed.bodies(plan,aliases)};
}

async function start(db,api,user,id,basis,source,dependents,data,previous){
  const planKey=plan=>api.digest(JSON.stringify([plan,api.checkerVersions]));
  // Resume a checked prefix without rereading the original or rebuilding
  // a graph. Both the snapshot and checker release must still match.
  const saved=previous?.basis===basis&&previous.expires>now()?JSON.parse(previous.recipe):null;
  if(saved&&saved.key===await planKey(data.plan))return review(previous.id,saved);
  const book=(await readOriginal(db,id,api)).manuscript;
  const {ordered,plan,aliases,parts,references}=transform(api,()=>compile(api,book,data.plan));
  const key=await planKey(plan);
  if(saved&&saved.key===key)return review(previous.id,saved);
  const outputs=ordered.map(({id:partId,title,count,parents})=>{
    const newSeries=partId!==plan.parts[0].id;
    return {partId,oldId:id,title,count,parents,newSeries,kernel:source.kernel,
      version:newSeries?'v1':'v'+source.next};
  }).concat(dependents).map((o,position)=>({...o,id:api.uid(),position}));
  const recipe={plan,key,outputs,aliases,references};
  const job=api.uid();
  const statements=[
    db.prepare('DELETE FROM theory_splits WHERE expires<=? OR (source_id=? AND owner=? AND receipt IS NULL)')
      .bind(now(),id,user.id),
    db.prepare('INSERT INTO theory_splits(id,owner,source_id,basis,recipe,expires) VALUES (?,?,?,?,?,?)')
      .bind(job,user.id,id,basis,JSON.stringify(recipe),now()+lifetime)
  ];
  const compiled=new Map();
  for(const out of outputs){
    if(!out.partId)continue;
    const meta=plan.parts.find(p=>p.id===out.partId);
    const cover={...book.cover,title:meta.title,abstract:meta.abstract,msc:meta.msc};
    const needs=new Set();
    for(const parent of out.parents){
      const row=compiled.get(parent);
      for(const key of row.needs)needs.add(key);
      needs.add(parent);
    }
    const imports=[...book.imports];
    for(const [key,row] of compiled)if(needs.has(key))imports.push(row.item);
    const part={...parts[out.partId],cover,imports,structure:book.structure};
    const entry=await stage(db,job,out,part,api);
    statements.push(...entry.statements);
    // Only lineage is needed here. The local bodies are already staged.
    compiled.set(out.partId,{needs,item:{publicationId:out.id,title:out.title,
      alias:aliases[out.partId],parents:imports.map(p=>p.alias)}});
  }
  await db.batch(statements);
  return review(job,recipe);
}

// Detached bodies keep a downstream book from retaining a complete
// compressed copy of the import header for each of its ancestors.
async function localBook(db,api,stored){
  const raw=await readSource(db,stored);
  const {body,displays,cover,proofs}=api.splitFile(raw);
  return {body:raw.length-body.length>32000?structuredClone(body):body,displays,cover,proofs};
}

// Replace each occurrence in the flattened plan. In particular, a grandchild
// may cite the original directly AND import an intermediate with such a proof.
async function revise(db,api,job,recipe,out,rootId){
  const {outputs,aliases,references}=recipe;
  const book=(await readOriginal(db,out.oldId,api)).manuscript;
  const imports=[],changes=[],seen=new Map();
  const oldById=new Map(book.imports.map(item=>[item.publicationId,item]));
  const revised=new Map(outputs.filter(x=>!x.partId).map(x=>[x.oldId,x]));
  const proposed=new Map(outputs.map(x=>[x.id,x]));
  const add=item=>{
    if(!seen.has(item.publicationId)){
      imports.push(item);seen.set(item.publicationId,item.alias);
    }
  };
  async function replace(output,alias){
    if(seen.has(output.id))return;
    const entry=await db.prepare('SELECT raw,ancestors FROM split_editions WHERE job=? AND id=? AND proof_stats IS NOT NULL')
      .bind(job,output.id).first();
    api.requireValue(entry,'An earlier edition still needs to pass its proof check.',409);
    const next=await localBook(db,api,entry.raw);
    const ids=JSON.parse(entry.ancestors);
    // A compatible in-place update can have added an external prerequisite
    // after the downstream theory was published. Recover that precise copy.
    let snapshots;
    for(const parentId of ids){
      if(seen.has(parentId))continue;
      const dep=proposed.get(parentId);
      if(dep)await replace(dep,aliases[dep.partId]||oldById.get(dep.oldId)?.alias);
      else{
        let existing=oldById.get(parentId);
        if(!existing){
          snapshots??=(await api.savedManuscript(await readSource(db,entry.raw))).imports;
          existing=snapshots[ids.indexOf(parentId)];
        }
        api.requireValue(existing,'A prerequisite is missing. Refresh the original inheritance.',422);
        add({...existing,publicationId:parentId});
      }
    }
    api.requireValue(alias,'An inherited prefix could not be recovered. Refresh the original inheritance.',422);
    const item=asImport(output,next,alias,ids.map(id=>seen.get(id)));
    if(!output.partId){
      const old=oldById.get(output.oldId);
      if(old&&old.source!==next.body){
        const refs=transform(api,()=>identityReferences({...next,imports:imports.filter(i=>ids.includes(i.publicationId))}));
        changes.push({alias:old.alias,references:refs,aliases:{mid:alias}});
      }
    }
    add(item);
  }
  for(const item of book.imports){
    const id=item.publicationId;
    if(id===rootId){
      changes.push({alias:item.alias,references,aliases});
      for(const part of outputs)if(part.partId)await replace(part,aliases[part.partId]);
    }else if(revised.has(id)){
      await replace(revised.get(id),item.alias);
    }else{
      // Bound imports carry a precise ordered lineage. Keep unrelated
      // snapshots byte-for-byte apart from a missing legacy edition ID.
      add(item);
    }
  }
  const rewritten=transform(api,()=>rewriteDependents(book,changes));
  const next={...rewritten,cover:book.cover,imports,structure:book.structure};
  const prepared=await stage(db,job,out,next,api);
  const saved=await db.batch(prepared.statements);
  api.requireValue(saved[0].results.length,missing,409);
  return prepared;
}

// Finish one part using the ordered parents from the server's plan.
// Earlier parts have passed their checks. We need only their local bodies,
// since every import in this list is already flattened.
async function finishPart(db,api,job,recipe,out,entry){
  const parts=new Map(recipe.outputs.filter(p=>p.partId).map(p=>[p.id,p]));
  const ids=JSON.parse(entry.ancestors);
  const imports=parts.has(ids[0])?[]:(await readOriginal(db,out.oldId,api)).manuscript.imports;
  const aliases=new Map(imports.map(p=>[p.publicationId,p.alias]));
  for(const id of ids.slice(imports.length)){
    const prior=parts.get(id);
    const parent=await db.prepare(`SELECT raw,ancestors FROM split_editions
      WHERE job=? AND id=? AND position<? AND proof_stats IS NOT NULL`).bind(job,id,out.position).first();
    api.requireValue(prior&&parent,'An earlier part still needs to pass its proof check.',409);
    const source=await localBook(db,api,parent.raw);
    const alias=recipe.aliases[prior.partId];
    const parents=JSON.parse(parent.ancestors).map(pid=>aliases.get(pid));
    imports.push(asImport(prior,source,alias,parents));
    aliases.set(id,alias);
  }
  const {ancestors,parents}=transform(api,()=>ancestry(imports));
  api.requireValue(JSON.stringify(ancestors)===entry.ancestors,stale,409);
  const header=await importHeader(imports,out.title).catch(e=>{throw new api.Problem(422,e.message)});
  const raw=header+await readSource(db,entry.raw);
  const encoded=await encodeSource(raw);
  const update=db.prepare(`UPDATE split_editions SET raw=?,parents=?
    WHERE job=? AND id=? AND parents='null' AND proof_stats IS NULL RETURNING id`)
    .bind(encoded.stored,JSON.stringify(parents),job,out.id);
  const statements=[update,...sourceBlocks(db,out.id,encoded)];
  // The local-only blocks have a private UUID. Retire them in the same
  // transaction as their replacement.
  if(sourceInfo(entry.raw))statements.push(db.prepare(`DELETE FROM workspace_source_parts
    WHERE source=? AND EXISTS(SELECT 1 FROM split_editions WHERE id=? AND parents<>'null')`)
    .bind(entry.raw,out.id));
  const [saved]=await db.batch(statements);
  api.requireValue(saved.results.length,'Another review changed this part. Resume the review to continue.',409);
  return {raw,ancestors};
}

async function nextEdition(db,api,job,recipe,rootId){
  const done=await db.prepare('SELECT count(*) AS n FROM split_editions WHERE job=? AND proof_stats IS NOT NULL')
    .bind(job).first('n');
  const out=recipe.outputs[done];
  if(!out)return {ready:true};
  let entry=await db.prepare('SELECT raw,ancestors,parents FROM split_editions WHERE job=? AND position=?').bind(job,done).first();
  if(entry?.parents==='null')entry=await finishPart(db,api,job,recipe,out,entry);
  else if(entry)entry={raw:await readSource(db,entry.raw),ancestors:JSON.parse(entry.ancestors)};
  else entry=await revise(db,api,job,recipe,out,rootId);
  const {id,kernel,title,version}=out;
  return {position:done,edition:{id,kernel,title,version,raw:entry.raw,ancestors:entry.ancestors}};
}

// Release the expanded import list before loading the old edition's
// proof records and assembling the Python archive.
async function checkManuscript(env,url,api,entry,staged,stats){
  const raw=await readSource(env.DB,entry.raw);
  const manuscript=await api.validatePublication(env,url,raw,undefined,staged);
  const {ancestors,parents,body,imports,extensions,extractions}=manuscript;
  api.requireValue(JSON.stringify(ancestors)===entry.ancestors&&JSON.stringify(parents)===entry.parents&&
    entry.manuscript_hash===manuscript.hash,'The revised inheritance or its numbering could not be verified.',422);
  const report=await api.publicationProofs(stats,raw,body,imports);
  return {report,ancestors,extensions,extractions};
}

async function checkEdition(env,url,api,job,recipe,data,rootId,user){
  const db=env.DB;
  const out=recipe.outputs.find(o=>o.id===data.id);
  api.requireValue(out,'Unknown split output.',404);
  const entry=await db.prepare('SELECT * FROM split_editions WHERE job=? AND id=?').bind(job,out.id).first();
  api.requireValue(entry&&entry.parents!=='null','Prepare this edition before checking it.',409);
  const staged=new Map();
  const {results}=await db.prepare(`SELECT id,edition,title,ancestors,manuscript_hash AS hash FROM split_editions
      WHERE job=? AND position<? AND proof_stats IS NOT NULL ORDER BY position`).bind(job,out.position).all();
  api.requireValue(results.length===out.position,'Check all earlier editions first.',409);
  for(const row of results)staged.set(row.id,{...row,ancestors:JSON.parse(row.ancestors),version:'v'+row.edition});
  const {report,ancestors,extensions,extractions}=await checkManuscript(env,url,api,entry,staged,data.proofStats);
  api.requireValue(reportKernel(report)===out.kernel&&data.python&&reportKernel(data.python)===out.kernel,
    'Use the publication’s original kernel for its proof check and Python replay.',422);
  if(entry.proof_stats)return {checked:true};
  // Retain authorship only for the corresponding checked proof, independent
  // of the proof verdict. No badge or strategy submitted by a splitter counts.
  const prior=report.stamps.length
    ?await api.proofDetails(db,await readOriginal(db,out.oldId,api),true)
    :{adaProofs:[],adaStrategies:{}};
  const originalStamps=new Map();
  if(out.partId){
    for(const ref of Object.values(recipe.references)){
      if(ref.partId===out.partId)originalStamps.set(ref.stamp,ref.oldStamp);
    }
  }
  const credited=new Set(prior.adaProofs),methods={},adaProofs=[];
  for(const stamp of report.stamps){
    const previous=out.partId?originalStamps.get(stamp):stamp;
    if(!credited.has(previous))continue;
    adaProofs.push(stamp);
    if(prior.adaStrategies[previous])methods[stamp]=prior.adaStrategies[previous];
  }
  const external=(await db.prepare(`SELECT id,title,'v'||edition AS version FROM publications
      WHERE id IN (SELECT value FROM json_each(?))`).bind(entry.ancestors).all()).results;
  const known=new Map([...staged,...external.map(p=>[p.id,p])]);
  const chain=ancestors.map(id=>known.get(id));
  api.requireValue(chain.every(Boolean),stale,409);
  const split={source:rootId,previous:out.oldId,by:user.username,part:!!out.partId};
  const {archive,proofStats}=await api.editionFiles(db,ancestors,out,data.python,report,
    {adaProofs,extensions,extractions,split},methods,chain);
  const origin=adaProofs.length&&adaProofs.length===report.theorems?report.sourceHash:'';
  const update=db.prepare(`UPDATE split_editions SET proof_stats=?,ada_source_hash=?,
    checker_version=?,payload_hash=?,deductions=?,parts=?
    WHERE job=? AND id=? AND proof_stats IS NULL RETURNING id`)
    .bind(proofStats,origin,report.version,archive.digest,archive.deductions,archive.parts.length,job,out.id);
  const chunks=archive.parts.map((bytes,i)=>db.prepare(`INSERT INTO split_python_parts(edition_id,part,data)
    SELECT id,?,? FROM split_editions WHERE job=? AND id=? AND payload_hash=?
    ON CONFLICT(edition_id,part) DO NOTHING`).bind(i,bytes,job,out.id,archive.digest));
  const [saved]=await db.batch([update,...chunks]);
  api.requireValue(saved.results.length,'Check interrupted. Resume the review to continue.',409);
  return {checked:true};
}

async function commit(db,api,user,id,job,recipe){
  const token=api.uid(),published=api.timestamp();
  const result=receipt(recipe);
  // A fresh token gates EVERY write in the same D1 transaction. Two tabs
  // cannot both commit a review. A newly published user, edit to a cover,
  // changed import, checker upgrade or partial archive invalidates the batch.
  const lock=db.prepare(`UPDATE theory_splits SET receipt=?,expires=?
    WHERE id=? AND owner=? AND source_id=? AND receipt IS NULL AND expires>?
    AND basis=(${snapshot})
    AND EXISTS(SELECT 1 FROM publications p JOIN drafts d ON d.id=p.draft_id
      WHERE p.id=? AND d.owner=? AND p.author=?)
    AND (SELECT count(*) FROM split_editions e WHERE e.job=theory_splits.id)=?
    AND NOT EXISTS(SELECT 1 FROM split_editions e WHERE e.job=theory_splits.id AND
      (e.parents='null' OR e.proof_stats IS NULL OR e.checker_version IS NOT json_extract(?, '$."'||coalesce(json_extract(e.proof_stats,'$.kernel'),'53')||'"')
       OR e.parts IS NOT (SELECT count(*) FROM split_python_parts a WHERE a.edition_id=e.id)
       OR EXISTS(SELECT 1 FROM json_each(e.ancestors) p
         WHERE NOT EXISTS(SELECT 1 FROM publications WHERE id=p.value)
         AND NOT EXISTS(SELECT 1 FROM split_editions prior WHERE prior.job=e.job AND prior.id=p.value AND prior.position<e.position))))
    RETURNING id`).bind(JSON.stringify({token,result}),now()+lifetime,job,user.id,id,now(),id,id,user.id,user.username,
      recipe.outputs.length,JSON.stringify(api.checkerVersions));
  const guard=`e.job=? AND EXISTS (SELECT 1 FROM theory_splits j WHERE j.id=e.job AND json_extract(j.receipt,'$.token')=?)`;
  const stmt=(sql,...args)=>db.prepare(sql).bind(...args,job,token);
  const [saved]=await db.batch([lock,
    stmt(`INSERT INTO drafts(id,owner,title,raw,revision,updated_at,structure_lines,source_publication_id)
      SELECT e.draft_id,d.owner,e.title,e.raw,1,?,e.structure_lines,CASE WHEN e.new_series=0 THEN p.id END
      FROM split_editions e JOIN publications p ON p.id=e.source_id JOIN drafts d ON d.id=p.draft_id
      WHERE ${guard}`,published),
    stmt(`INSERT INTO publications(id,draft_id,revision,edition,series_id,author,title,raw,manuscript_hash,
      use_boolean,parents,ancestors,summary,published_at,proof_stats,ada_source_hash,structure_lines)
      SELECT e.id,e.draft_id,1,e.edition,CASE WHEN e.new_series=1 THEN e.draft_id ELSE coalesce(p.series_id,p.draft_id) END,
        p.author,e.title,e.raw,e.manuscript_hash,0,e.parents,e.ancestors,e.summary,?,e.proof_stats,e.ada_source_hash,e.structure_lines
      FROM split_editions e JOIN publications p ON p.id=e.source_id WHERE ${guard} ORDER BY e.position`,published),
    stmt(`INSERT INTO publication_python(publication_id,edition,ancestors,source_hash,checker_version,
        format,provenance,payload_hash,parts,deductions)
      SELECT e.id,e.edition,e.ancestors,json_extract(e.proof_stats,'$.sourceHash'),e.checker_version,
        ?,'publisher',e.payload_hash,e.parts,e.deductions FROM split_editions e WHERE ${guard}`,archiveFormat),
    stmt(`INSERT INTO publication_python_parts(publication_id,part,data)
      SELECT e.id,a.part,a.data FROM split_editions e JOIN split_python_parts a ON a.edition_id=e.id WHERE ${guard}`),
    stmt(`DELETE FROM split_editions AS e WHERE ${guard}`),
    db.prepare(`UPDATE theory_splits SET recipe='{}',basis='' WHERE id=? AND json_extract(receipt,'$.token')=?`).bind(job,token)
  ]);
  api.requireValue(saved.results.length,'The review is incomplete or has changed. Reopen the splitter and check the current editions.',409);
  return result;
}

export async function theorySplit(request,env,url,user,[id,job,action],api){
  const db=env.DB;
  const method=request.method;
  api.requireValue(job?method===(action==='receipt'?'GET':'POST'):['GET','POST'].includes(method),'Method not allowed.',405);
  if(job){
    const state=await db.prepare(`SELECT * FROM theory_splits WHERE id=? AND source_id=? AND owner=? AND expires>?`)
      .bind(job,id,user.id,now()).first();
    api.requireValue(state,missing,404);
    if(action==='receipt'||state.receipt&&action==='commit')
      return api.json({result:state.receipt?JSON.parse(state.receipt).result:null});
    api.requireValue(!state.receipt,stale,409);
    const recipe=JSON.parse(state.recipe);
    api.requireValue(state.basis===await db.prepare(snapshot).bind(id).first('basis'),stale,409);
    if(action==='commit'){
      const result=await commit(db,api,user,id,job,recipe);
      return api.json({result},201);
    }
    if(action==='next')return api.json(await nextEdition(db,api,job,recipe,id));
    const data=await api.input(request,api.workspaceBody(user,24000000));
    return api.json(await checkEdition(env,url,api,job,recipe,data,id,user));
  }
  const allowed=await db.prepare(`SELECT 1 FROM publications p JOIN drafts d ON d.id=p.draft_id
      WHERE p.id=? AND d.owner=? AND p.author=?`).bind(id,user.id,user.username).first();
  api.requireValue(allowed,'Only the publication author can split this theory.',403);
  await api.rate(db,'split',user.id,60);
  const basis=await db.prepare(snapshot).bind(id).first('basis');
  const rows=JSON.parse(basis),source=rows.find(row=>row.id===id);
  api.requireValue(source?.latest===id,'Open the latest edition of this theory to split it.',409);
  const dependents=transform(api,()=>revisionOrder(rows,id));
  const fingerprint=await api.digest(basis);
  if(method==='GET'){
    // A fresh opening needs neither a second copy of the published file
    // nor the reference map and temporary editions of a previous review.
    const saved=await db.prepare(`SELECT json_extract(recipe,'$.plan') AS plan FROM theory_splits
      WHERE source_id=? AND owner=? AND receipt IS NULL AND expires>? AND basis=?`)
      .bind(id,user.id,now(),basis).first('plan');
    const info={fingerprint,savedPlan:saved?JSON.parse(saved):undefined,
      dependents:dependents.map(o=>({id:o.oldId,title:o.title,author:o.author,version:o.previousVersion}))};
    if(url.searchParams.get('graph')==='local')return api.json({...info,sourceHash:source.source,ancestors:source.ancestors});
    // Compatibility with already open publication tabs.
    const book=(await readOriginal(db,id,api)).manuscript;
    return api.json({...transform(api,()=>splitGraph(book)),...info});
  }
  const data=await api.input(request);
  api.requireValue(fingerprint===data.fingerprint,stale,409);
  const previous=await db.prepare('SELECT * FROM theory_splits WHERE source_id=? AND owner=? AND receipt IS NULL')
    .bind(id,user.id).first();
  return api.json(await start(db,api,user,id,basis,source,dependents,data,previous));
}
