// Append-only publication. The caller runs one D1 file import via deploy.sh.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {checkerVersion} from '../worker/checker-versions.mjs';
import {archiveFormat} from '../worker/python.mjs';
import {encodeSource,sourceInfo} from '../worker/workspace-source.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
const hex=data=>"CAST(X'"+Buffer.from(data).toString('hex')+"' AS TEXT)";
const identifier=id=>typeof id==='string'&&/^[a-z0-9_-]{1,64}$/i.test(id);
const digest=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const positive=n=>Number.isSafeInteger(n)&&n>0;

// Only reviewed books enter the maintenance uploader. The existing
// category and algebra packages remain tied to the v60 checker.
export function editionKernel(title){
  if(title==='Principles'||title==='Logical Principles'||title==='Sets')return '65';
  assert(['General Category Theory','Universal Algebra','Abelian Categories','Pointed Varieties with Normal Projections'].includes(title),
    'Unexpected publication title.');
  return '60';
}

// Only the two reviewed display variants may already use the new body's
// fingerprint. Both their IDs and file hashes must still be distinct.
export function displayPredecessors({title,edition,prior,hash,sourceHash}){
  if(title!=='Sets')return [];
  const refs=[prior,...(prior?.previousDisplays??[])];
  assert(edition===13&&refs.length===2&&refs[0]?.previous===refs[1].id&&
    refs.every((ref,i)=>ref.edition===edition-i-1&&identifier(ref.id)&&identifier(ref.previous)&&
      ref.hash===hash&&digest(ref.sourceHash)&&ref.sourceHash!==sourceHash)&&
    refs[0].sourceHash!==refs[1].sourceHash&&refs[0].id!==refs[1].id,
    'Expected Sets v11 and v12 with one manuscript fingerprint and distinct saved files.');
  return refs;
}

export async function categoryInsert(item){
  const {raw,sourceHash,hash,proofStats,archive,origin,structureLines,draft,dependencies,parents,ancestors}=item;
  const kernel=editionKernel(item.title);
  assert(identifier(item.id)&&identifier(item.ownerId)&&
    typeof raw==='string'&&raw.trim()&&!raw.includes('\0')&&sha(raw)===sourceHash&&digest(hash),
    'Unexpected publication manuscript.');
  const stats=JSON.parse(proofStats);
  assert(stats.kernel===kernel&&stats.version===checkerVersion(kernel)&&stats.provenance==='publisher'&&
    stats.sourceHash===sourceHash&&stats.complete!==false&&positive(stats.theorems)&&
    stats.confirmed===stats.theorems&&stats.stamps?.length===stats.theorems&&
    new Set(stats.stamps).size===stats.theorems&&proofStats.length<=95000&&
    (origin===''||origin===sourceHash)&&typeof structureLines==='string'&&structureLines,
    'Invalid publication proof report.');
  assert(archive.kernel===kernel&&Number.isSafeInteger(archive.deductions)&&archive.deductions>=0&&
    archive.parts.length>0&&archive.parts.length<=128&&archive.parts.every(part=>
      typeof part==='string'&&part.length<=80000&&/^[A-Za-z0-9+/]+={0,2}$/.test(part))&&
    sha(Buffer.from(archive.parts.join(''),'base64'))===archive.digest,'Invalid Python archive.');
  const known=new Set(dependencies.map(d=>d.id));
  assert(known.size===dependencies.length&&new Set(ancestors).size===ancestors.length&&
    ancestors.every(id=>known.has(id))&&parents.every(id=>ancestors.includes(id))&&!known.has(item.id),
    'Incomplete publication ancestry.');
  const displays=displayPredecessors(item);
  if(displays.length){
    const [d]=dependencies;
    assert(!draft&&!parents.length&&ancestors.length===1&&
      dependencies.length===1&&d.title==='Logical Principles'&&d.edition===11&&
      d.parents==='[]'&&d.ancestors==='[]'&&digest(d.sourceHash)&&
      displays.every(ref=>ref.parents?.length===0&&ref.ancestors?.length===1&&ref.ancestors[0]===d.id&&
        ref.extractions?.length===1&&ref.extractions[0]===d.id)&&
      stats.editionState?.extractions?.length===1&&stats.editionState.extractions[0]===d.id&&
      !stats.editionState.extensions?.length&&stats.axioms===7&&stats.theorems===166,
      'Expected a display-only continuation of Sets v12 with one extraction source and no inherited theory.');
  }else if(kernel==='65'){
    const renamed=item.title==='Logical Principles';
    assert(item.edition===(renamed?11:10)&&item.prior?.edition===item.edition-1&&digest(item.prior.sourceHash)&&
      (item.prior.title??item.title)==='Principles'&&(!renamed||identifier(item.prior.previous))&&
      !draft&&!dependencies.length&&!ancestors.length&&!parents.length&&stats.axioms===0,
      'Expected a standalone, axiom-free continuation of Principles.');
  }

  // Reuse a saved revision only when its original bytes were verified. For
  // block storage the marker includes their digest and a unique save ID.
  const source=draft?{stored:draft.stored,parts:[]}:await encodeSource(raw);
  const info=sourceInfo(source.stored);
  assert(!draft||identifier(draft.id)&&positive(draft.revision)&&
    (info?info.hash===sourceHash:source.stored===raw),'Different saved draft.');
  const lineage=JSON.stringify(ancestors),direct=JSON.stringify(parents);
  assert([source.stored,item.title,item.summary,structureLines,proofStats,lineage,direct]
    .reduce((n,s)=>n+Buffer.byteLength(s),2048)<=2_000_000,'Publication row exceeds D1 capacity.');

  // The first write serialises the guards and all subsequent inserts.
  const token=randomUUID().replaceAll('-',''),guard='ada_category_guard_'+token,stage='ada_category_text_'+token;
  const sql=[];
  function add(statement){
    assert(Buffer.byteLength(statement)<96000,'Category statement exceeds D1 capacity.');
    sql.push(statement+';');
  }
  const requireRow=condition=>add('INSERT INTO '+guard+' SELECT CASE WHEN ('+condition+') THEN 1 ELSE 0 END');
  add('CREATE TABLE '+guard+'(ok INTEGER NOT NULL CHECK(ok=1))');
  add('CREATE TABLE '+stage+'(k INTEGER,i INTEGER,chunk TEXT NOT NULL,PRIMARY KEY(k,i))');
  let key=0;
  function value(text){
    if(text==null)return 'NULL';
    if(text.length<1000)return hex(text);
    const k=++key,bytes=Buffer.from(text);
    // Split at UTF-8 boundaries and never pass SQL syntax from the source.
    for(let start=0;start<bytes.length;){
      let end=Math.min(start+40000,bytes.length);
      while(end<bytes.length&&(bytes[end]&192)===128)end--;
      add('INSERT INTO '+stage+' VALUES('+k+','+start+','+hex(bytes.subarray(start,end))+')');
      start=end;
    }
    return "(SELECT group_concat(chunk,'') FROM (SELECT chunk FROM "+stage+" WHERE k="+k+" ORDER BY i))";
  }

  const owner=hex(item.ownerId),author=hex('zurabjanelidze'),title=hex(item.title),id=hex(item.id);
  if(item.newDraftId)assert(!draft&&identifier(item.newDraftId),'Invalid new draft ID.');
  const draftId=hex(draft?.id??item.newDraftId??randomUUID()),stamp=hex(new Date().toISOString());
  const prior=item.prior,edition=item.edition??1;
  assert(positive(edition)&&(prior ? !draft&&identifier(prior.id)&&identifier(prior.series)&&
    digest(prior.hash)&&positive(prior.edition)&&edition===prior.edition+1 : edition===1),'Unexpected edition history.');
  const family=prior?hex(prior.series):draftId;
  requireRow('EXISTS(SELECT 1 FROM accounts a JOIN workspace_unlimited w ON w.owner=a.id WHERE a.id='+
    owner+' AND a.username='+author+')');
  // Recheck the exact predecessor under the same write lock as the new
  // draft. Deleting a later edition can reserve its number permanently.
  for(const ref of displays.length?displays:prior?[prior]:[]){
    const priorTitle=hex(ref.title??item.title);
    if(ref.previous)requireRow('EXISTS(SELECT 1 FROM publications WHERE id='+hex(ref.previous)+
      ' AND coalesce(series_id,draft_id)='+family+' AND edition='+(ref.edition-1)+')');
    const latest=ref===prior?' AND coalesce(p.next_edition,p.edition+1)='+edition+' AND NOT EXISTS('+
      'SELECT 1 FROM publications q WHERE coalesce(q.series_id,q.draft_id)='+family+
      ' AND q.edition>p.edition)':'';
    requireRow('EXISTS(SELECT 1 FROM publications p JOIN drafts d ON d.id=p.draft_id '+
      'LEFT JOIN publication_covers c ON c.publication_id=p.id WHERE p.id='+hex(ref.id)+
      ' AND p.author='+author+' AND d.owner='+owner+' AND p.title='+priorTitle+
      " AND coalesce(json_extract(c.cover,'$.title'),p.title)="+priorTitle+
      ' AND p.use_boolean=0 AND p.manuscript_hash='+hex(ref.hash)+
      (ref.sourceHash?" AND json_extract(p.proof_stats,'$.sourceHash')="+hex(ref.sourceHash)+
        ' AND c.publication_id IS NULL AND p.parents='+hex(JSON.stringify(ref.parents??[]))+
        ' AND p.ancestors='+hex(JSON.stringify(ref.ancestors??[])):'')+
      (ref.extractions?" AND json_extract(p.proof_stats,'$.editionState.extractions')="+
        hex(JSON.stringify(ref.extractions)):'')+
      ' AND coalesce(p.series_id,p.draft_id)='+family+' AND p.edition='+ref.edition+latest+')');
  }
  // All other IDs must have different manuscript fingerprints.
  const otherSeries=prior?'coalesce(p.series_id,p.draft_id)<>'+family:'1';
  const duplicate='p.manuscript_hash='+hex(hash)+
    (displays.length?' AND p.id NOT IN ('+displays.map(ref=>hex(ref.id)).join(',')+')':'');
  requireRow(`NOT EXISTS(SELECT 1 FROM publications p JOIN drafts d ON d.id=p.draft_id
    LEFT JOIN publication_covers c ON c.publication_id=p.id
    WHERE p.id=${id} OR p.draft_id=${draftId} OR p.series_id=${draftId}
      OR ((p.author=${author} OR d.owner=${owner}) AND (
        (${duplicate}) OR (${otherSeries} AND (
          lower(trim(p.title))=lower(${title}) OR lower(trim(json_extract(c.cover,'$.title')))=lower(${title})
        ))
      )))`);
  for(const d of dependencies){
    assert(identifier(d.id)&&positive(d.edition)&&digest(d.manuscript_hash),'Invalid dependency metadata.');
    requireRow('EXISTS(SELECT 1 FROM publications WHERE id='+hex(d.id)+' AND title='+value(d.title)+
      ' AND edition='+d.edition+' AND use_boolean=0 AND ancestors='+value(d.ancestors)+
      ' AND manuscript_hash='+hex(d.manuscript_hash)+' AND series_id IS '+value(d.series_id)+
      (item.title==='Sets'?" AND parents='[]' AND author="+author+" AND json_extract(proof_stats,'$.sourceHash')="+
        hex(d.sourceHash)+' AND NOT EXISTS(SELECT 1 FROM publication_covers WHERE publication_id='+hex(d.id)+')':'')+
      ' AND draft_id='+hex(d.draft_id)+" AND json_extract(proof_stats,'$.editionState.previousSources') IS "+
      value(d.previous)+')');
  }

  const stored=value(source.stored),structure=value(structureLines);
  if(draft){
    requireRow('EXISTS(SELECT 1 FROM drafts WHERE id='+draftId+' AND owner='+owner+
      ' AND source_publication_id IS NULL AND revision='+draft.revision+' AND raw='+stored+')');
  }else{
    add('INSERT INTO drafts(id,owner,title,raw,revision,updated_at,structure_lines,source_publication_id) VALUES('+
      [draftId,owner,title,stored,1,stamp,structure,prior?hex(prior.id):'NULL'].join(',')+')');
    source.parts.forEach((part,i)=>add('INSERT INTO workspace_source_parts(source,part,data) VALUES('+
      stored+','+i+','+value(part)+')'));
  }
  if(info){
    assert(positive(info.parts),'Invalid manuscript block count.');
    requireRow('(SELECT count(*)='+info.parts+' AND min(part)=0 AND max(part)='+(info.parts-1)+
      ' FROM workspace_source_parts WHERE source='+stored+')');
  }
  add('INSERT INTO publications(id,draft_id,revision,series_id,edition,author,title,raw,manuscript_hash,'+
    'use_boolean,parents,ancestors,summary,published_at,proof_stats,ada_source_hash,structure_lines) '+
    'SELECT '+id+',id,revision,'+family+','+edition+','+author+','+title+',raw,'+hex(hash)+',0,'+value(direct)+','+
    value(lineage)+','+value(item.summary)+','+stamp+','+value(proofStats)+','+hex(origin)+','+structure+
    ' FROM drafts WHERE id='+draftId);
  add('INSERT INTO publication_python(publication_id,edition,ancestors,source_hash,checker_version,format,'+
    'provenance,payload_hash,parts,deductions) SELECT id,edition,ancestors,'+hex(sourceHash)+','+
    hex(stats.version)+','+archiveFormat+",'publisher',"+hex(archive.digest)+','+archive.parts.length+','+
    archive.deductions+' FROM publications WHERE id='+id);
  archive.parts.forEach((part,i)=>add('INSERT INTO publication_python_parts(publication_id,part,data) VALUES('+
    id+','+i+",'"+part+"')"));
  requireRow('(SELECT count(*) FROM publication_python_parts WHERE publication_id='+id+')='+archive.parts.length);
  add('DROP TABLE '+stage);
  add('DROP TABLE '+guard);
  return sql.join('\n')+'\n';
}
