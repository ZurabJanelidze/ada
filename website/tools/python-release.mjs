// Offline edition maintenance runs on a frozen D1 snapshot. Never run publisher
// Python code, pull executable files from the live site or certify an upload.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {inflateRawSync} from 'node:zlib';
import checker from '../worker/checker.json' with {type:'json'};
import {reportKernel} from '../worker/checker-versions.mjs';
import {archiveBytes,archiveFormat,archiveQuery,legacyKernel,pythonArchive,trustedArchive} from '../worker/python.mjs';
import {countDeductions,countFormulators} from '../worker/replay.mjs';
import {currentContexts,pendingEditions,certifiedPrefix,publicationSource} from './release-checks.mjs';

const validId=id=>typeof id==='string' && /^[a-z0-9_-]{1,64}$/.test(id);
const quote=value=>"'"+value.replaceAll("'","''")+"'";
// These manual maintenance commands run only the original publication
// checker. Missing tags predate kernel selection and belong to v53.
const legacyEdition=entry=>(entry.kernel===null && entry.proofStats===null) ||
  (reportKernel(entry)==='53' && reportKernel(entry.proofStats)==='53');

function archiveInventory(select) {
  const rows=select(`SELECT a.publication_id AS id,a.deductions,
      json_extract(p.proof_stats,'$.formulators') AS formulators,
      json_extract(p.proof_stats,'$.theoremFormulators') AS theoremFormulators
    FROM publication_python a
    JOIN publications p ON p.id=a.publication_id
    JOIN publication_python_parts c ON c.publication_id=a.publication_id
    WHERE ${trustedArchive}
    GROUP BY a.publication_id HAVING COUNT(*)=a.parts AND MIN(c.part)=0 AND MAX(c.part)+1=a.parts`);
  return {
    archives:new Set(rows.map(row=>row.id)),
    unmeasured:new Set(rows.filter(row=>row.deductions===null ||
      row.formulators===null || row.theoremFormulators===null).map(row=>row.id))
  };
}

export function currentArchives(select) {
  return archiveInventory(select).archives;
}

export function pendingDownloads(history,ready,archives) {
  history=history.filter(legacyEdition);
  const reports=new Set(pendingEditions(history,checker.version,ready,archives).map(p=>p.id));
  // A title can be edited and is not a key. Retain every pinned version.
  // A known incomplete edition has no executable ZIP. Revisit its report
  // when the checker changes, just like the other historical editions.
  return history.filter(p=>!p.builtin && (reports.has(p.id)||
      (p.proofStats?.complete!==false && !archives.has(p.id))))
    .sort((a,b)=>a.ancestors.length-b.ancestors.length ||
      Number(b.latestId===b.id)-Number(a.latestId===a.id))
    .map(entry=>({entry,pythonOnly:!reports.has(entry.id)&&entry.proofStats?.pythonImports===1}));
}

function refreshReason(entry,archives) {
  const stats=entry.proofStats;
  if(stats?.provenance==='publisher') return 'first independent check after publication';
  if(stats?.provenance!=='library') return 'missing independent report';
  if(stats.version!==checker.version) return 'publication checker changed';
  if(!archives.has(entry.id)) return 'missing or outdated Python ZIP';
  return 'repairing the saved import context';
}

export async function checkedArchive(select,id) {
  if (!validId(id)) throw Error('Invalid edition ID.');
  return archiveBytes(select(`${archiveQuery} WHERE ${trustedArchive} AND p.id=${quote(id)} ORDER BY c.part`));
}

// Only read the fixed ZIP layout produced by worker/zip.mjs. The last module
// before README is the edition itself. Skip the runtime. Parent modules
// identify already pinned names. Never execute any of the source.
function archiveSources(bytes) {
  const zip=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const sources=[];
  let pos=0,remaining=64*1024*1024;
  for (let i=0;i<64 && pos+30<=zip.length;i++) {
    if (zip.readUInt32LE(pos)!==0x04034b50 || zip.readUInt16LE(pos+8)!==8 ||
        zip.readUInt16LE(pos+28)!==0) break;
    const start=pos+30+zip.readUInt16LE(pos+26);
    const end=start+zip.readUInt32LE(pos+18);
    if (end+4>zip.length) break;
    const name=zip.toString('ascii',pos+30,start);
    if (name==='README.txt' && sources.length && zip.readUInt32LE(end)===0x02014b50)
      return sources;
    const size=zip.readUInt32LE(pos+22);
    if (!name.endsWith('.py') || !size || size>remaining) break;
    remaining-=size;
    if (name!=='ada.py' && name!=='ADA_Boolean.py') {
      const source=inflateRawSync(zip.subarray(start,end),{maxOutputLength:size});
      if (source.length!==size) break;
      sources.push(source.toString('utf8'));
    }
    pos=end;
  }
  throw Error('Unexpected Python archive layout.');
}

// Only extend the report for this exact independently verified ZIP. The
// source, proof verdicts, checker version and archive identity stay intact.
function formulatorSql(id,digest,source,kernel='53') {
  const {formulators,theoremFormulators}=countFormulators(source,kernel);
  return `UPDATE publications AS p SET proof_stats=json_set(proof_stats,
      '$.formulators',${formulators},'$.theoremFormulators',${theoremFormulators})
    WHERE p.id=${quote(id)}
      AND (json_extract(p.proof_stats,'$.formulators') IS NOT ${formulators} OR
           json_extract(p.proof_stats,'$.theoremFormulators') IS NOT ${theoremFormulators})
      AND EXISTS (SELECT 1 FROM publication_python a WHERE ${trustedArchive} AND a.payload_hash='${digest}');\n`;
}

export async function archiveSql(book,editions,python) {
  const {id,ancestors,raw}=book;
  const entries=[...ancestors,id].map(key=>{
    const item=editions.get(key);
    if (!item || !validId(key) || item.id!==key) throw Error('Unresolved inherited edition.');
    return {...item,title:item.moduleTitle??item.title};
  });
  const edition=entries.at(-1);
  if (!legacyEdition(book) || !legacyEdition(edition))
    throw Error('The Python backfill only supports kernel 53.');
  const boolean=/^\uFEFF?\/\/ @use ADA_Boolean(?:\r\n?|\n)/.test(raw);
  const {parts,digest,deductions}=await pythonArchive(entries,python,boolean,'53');
  const hash=createHash('sha256').update(raw).digest('hex');
  // The saved report must already certify the original snapshot. Apply the
  // archive after the new report in the same import, or use a prior report.
  const match=`id=${quote(id)} AND edition=${Number(edition.version.slice(1))} AND ${legacyKernel}
    AND published_at=${quote(book.publishedAt)} AND json(ancestors)=${quote(JSON.stringify(ancestors))}
    AND json_extract(proof_stats,'$.sourceHash')='${hash}'
    AND json_extract(proof_stats,'$.provenance')='library'
    AND json_extract(proof_stats,'$.version')='${checker.version}'
    AND json_extract(proof_stats,'$.complete')=1`;
  let sql=`DELETE FROM publication_python WHERE publication_id IN (SELECT id FROM publications WHERE ${match});
INSERT INTO publication_python
  (publication_id,edition,ancestors,source_hash,checker_version,format,provenance,payload_hash,parts,deductions)
  SELECT id,edition,ancestors,'${hash}','${checker.version}',${archiveFormat},'library','${digest}',${parts.length},${deductions}
  FROM publications WHERE ${match};
`;
  for(const [part,data] of parts.entries()) {
    sql+=`INSERT INTO publication_python_parts(publication_id,part,data)
      SELECT publication_id,${part},'${data}' FROM publication_python
      WHERE publication_id IN (SELECT id FROM publications WHERE ${match})
        AND payload_hash='${digest}' AND provenance='library';\n`;
  }
  sql+=formulatorSql(id,digest,python.bodies);
  return {sql,digest};
}

export async function refreshPublications({history,select,tmp,check,apply,log=console.log,warn=console.warn}) {
  const build=checker.version;
  const ready=currentContexts(select,build), {archives,unmeasured}=archiveInventory(select);
  for (const entry of history) if (!legacyEdition(entry)) ready.delete(entry.id);
  const pending=pendingDownloads(history,ready,archives);
  // Replacement archives get their count when they are created.
  for (const {entry} of pending) unmeasured.delete(entry.id);
  if (!pending.length && !unmeasured.size) {
    log('All public proof reports and Python ZIPs are up to date.');
    return;
  }
  const editions=new Map(history.map(p=>[p.id,p]));
  const [snapshot,report,certified,output]=['edition.json','proof-results.sql','parent.json','python.json'].map(f=>join(tmp,f));
  const failures=[];
  for (const [i,{entry,pythonOnly}] of pending.entries()) {
    const id=entry.id;
    if (!validId(id)) throw Error('Invalid public edition ID.');
    log('Python ZIP'+(pythonOnly?'':' and proof report')+' '+(i+1)+'/'+pending.length+' · '+
      entry.title.replace(/[\x00-\x1f\x7f]/g,' ')+' '+entry.version+' · '+refreshReason(entry,archives));
    try {
      const publication=publicationSource(select,entry);
      writeFileSync(snapshot,JSON.stringify({entry,publication}),{mode:0o600});
      const args=['--snapshot',snapshot,'--output',report,'--python-output',output];
      if (pythonOnly) args.push('--python-only');
      // Only the publication worker can recognize and restore canonical
      // import records. A legacy context will fall back to checking source.
      try {
        const parent=certifiedPrefix(select,publication.ancestors,editions,ready,build);
        if (parent) {
          writeFileSync(certified,JSON.stringify(parent),{mode:0o600});
          args.push('--certified',certified);
        }
      } catch {
        warn('Could not use a verified parent context. Checking the inherited source.');
      }
      check(args);
      const python=JSON.parse(readFileSync(output,'utf8'));
      if (reportKernel(python)!=='53') throw Error('Unexpected Python kernel in backfill output.');
      let archive;
      try {
        if (python) archive=await archiveSql(publication,editions,python);
      } finally {
        // Keep an independent proof report even for a historical theory
        // whose steps do not permit a complete executable replay.
        const sql=readFileSync(report,'utf8')+(archive?.sql||'');
        if (sql) {
          writeFileSync(report,sql,{mode:0o600});
          apply(report);
          ready.add(id);
        }
      }
      if (!archive) throw Error('No complete executable replay. See the proof report above.');
      const saved=await checkedArchive(select,id);
      if (!saved || createHash('sha256').update(saved).digest('hex')!==archive.digest)
        throw Error('D1 did not confirm the saved Python archive.');
      archives.add(id);
      log('Saved and verified Python ZIP for '+id+' ('+saved.length+' bytes).');
    } catch(error) {
      failures.push(id);
      warn('Pending Python ZIP or proof report for '+id+'. '+error.message);
    } finally {
      for (const path of [snapshot,report,certified,output]) rmSync(path,{force:true});
    }
  }
  // One-time metadata update for previously verified archives. Match the
  // exact ZIP bytes even if another release finishes concurrently.
  const updates=[];
  if (unmeasured.size) log('Counting local deductions and formulators in existing Python archives…');
  for (const id of unmeasured) {
    if (!editions.has(id)) continue;
    try {
      const bytes=await checkedArchive(select,id);
      if (!bytes) throw Error('Could not verify the stored Python ZIP.');
      const kernel=editions.get(id).kernel;
      const sources=archiveSources(bytes),count=countDeductions(sources.at(-1),kernel);
      const digest=createHash('sha256').update(bytes).digest('hex');
      updates.push(formulatorSql(id,digest,sources,kernel)+`UPDATE publication_python AS a SET deductions=${count}
        WHERE a.publication_id=${quote(id)} AND a.payload_hash='${digest}' AND a.deductions IS NULL
          AND EXISTS (SELECT 1 FROM publications p WHERE ${trustedArchive});`);
    } catch(error) {
      failures.push(id);
      warn('Pending edition counts for '+id+'. '+error.message);
    }
  }
  if (updates.length) {
    try {
      writeFileSync(report,updates.join('\n')+'\n',{mode:0o600});
      apply(report);
      log('Processed local counts for '+updates.length+(updates.length===1?' edition.':' editions.'));
    } finally {
      rmSync(report,{force:true});
    }
  }
  if(failures.length) throw Error('Pending editions: '+failures.length+'. These editions still need maintenance.');
  if(pending.length) log('Saved all outstanding proof reports and Python ZIPs.');
}
