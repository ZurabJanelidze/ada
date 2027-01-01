// One explicit maintenance pass. Only derived structure codes are written.
// Do not emit manuscripts, titles, author identifiers or D1 result bodies.
import {createHash} from 'node:crypto';
import {availableParallelism} from 'node:os';
import {packStructure} from '../worker/structure.mjs';
import {inspectStructure} from './structure-scan.mjs';
import {readWorkspaceSource} from './workspace-source.mjs';

export async function verifyScanner(python,folder){
  const example='Theory 1 (Scope).\nFormulators 1.1. M(,), P(), a.\n'+
    'Axiom 1.2. M(P(a),P(a)).\nAxiom 1.3. M(P(),P()).\nAxiom 1.4. M(P(),P(a)).';
  if (packStructure(await inspectStructure(example,python,folder,'53',true))!=='N|S,S,S,U~I0,N~I0|v60:53:I0:-')
    throw Error('Check the editor and Python installation before scanning the Lab.');
}

function quote(value){
  // Only bounded identifiers, digests and packed codes enter SQL.
  if(typeof value!=='string'||!/^[\w|,?+!~:\-]*$/.test(value)) throw Error('Unexpected snapshot metadata.');
  return "'"+value+"'";
}
const pending="(structure_lines IS NULL OR instr(structure_lines,'?')>0)";

export async function backfillStructure({execute,python,folder,log=console.log,inspect=inspectStructure}){
  const results={},cache=new Map();
  const parallel=Math.min(3,Math.max(1,availableParallelism()-1));
  for(const table of ['publications','drafts']){
    const publications=table==='publications';
    const fields=publications?",manuscript_hash,json_extract(proof_stats,'$.kernel') AS kernel,coalesce(json_extract(proof_stats,'$.sourceHash'),'') AS source_hash,coalesce(json_extract(proof_stats,'$.editionState.updateId'),'') AS update_id":"";
    // Give each multipart manuscript a scan of its own. The storage key's
    // length is unrelated to the size of the text passed to Python.
    const list=execute(`SELECT id,CASE WHEN raw GLOB '@ada-source:*' THEN 3400000
      ELSE length(CAST(raw AS BLOB)) END AS bytes FROM ${table} WHERE ${pending} ORDER BY id`);
    const stats=results[table]={S:0,U:0,N:0,'?':0,skipped:0,failed:0};
    log('Inspecting '+list.length+' '+table+' with missing or incomplete readings…');
    let done=0;
    while(list.length){
      // Keep reads bounded even when the entire list consists of large drafts.
      const ids=[];
      let size=0;
      while(list.length&&ids.length<parallel&&(!ids.length||size+list[0].bytes<=3400000)){
        const item=list.shift();
        size+=item.bytes;
        ids.push(quote(item.id));
      }
      const batch=execute(`SELECT id,revision,raw${fields} FROM ${table} WHERE id IN (${ids}) AND ${pending}`);
      stats.skipped+=ids.length-batch.length;
      const updates=await Promise.all(batch.map(async row=>{
        if(typeof row.raw!=='string'||!Number.isSafeInteger(row.revision)) throw Error('Invalid snapshot.');
        // V57 can have two distinct checked derivations for identical text.
        // Include the saved derivations, imports and kernel in the cache key.
        const kernel=['54','55','57','58','59','60','61','62','63','64','65'].includes(row.kernel)?row.kernel:'53';
        const raw=readWorkspaceSource(execute,row.raw);
        const key=createHash('sha256').update(kernel).update(raw).digest('hex');
        if(!cache.has(key))cache.set(key,Promise.resolve().then(()=>inspect(raw,python,folder,kernel,true))
          .then(report=>packStructure(report)).catch(()=>null));
        const codes=await cache.get(key);
        if(!codes){stats.failed++;return null;}
        let guard=`id=${quote(row.id)} AND revision=${row.revision} AND ${pending}`;
        if(publications)guard+=` AND manuscript_hash=${quote(row.manuscript_hash)} AND
          coalesce(json_extract(proof_stats,'$.sourceHash'),'')=${quote(row.source_hash)} AND
          coalesce(json_extract(proof_stats,'$.editionState.updateId'),'')=${quote(row.update_id)}`;
        return {guard,codes};
      }));
      // Commit small batches as we go. Re-running the command skips all
      // complete revisions, including after a dropped network connection.
      for(const item of updates){
        if(!item)continue;
        const {guard,codes}=item;
        const changed=execute(`UPDATE ${table} SET structure_lines=${quote(codes)} WHERE ${guard} RETURNING substr(structure_lines,1,1) AS value`);
        if(changed.length===1&&changed[0].value===codes[0])stats[codes[0]]++;
        else stats.skipped++;
      }
      done+=ids.length;
      log(`${table} · ${done}/${done+list.length} · ${stats.S} saturated · ${stats.U} uniform only · ${stats.N} non-uniform · ${stats['?']} undetermined · ${stats.skipped} changed · ${stats.failed} unreadable`);
    }
  }
  if(Object.values(results).some(stat=>stat.failed||stat.skipped))
    throw Error('Some snapshots changed during the scan or could not be read. Completed results were saved. Rerun --structure-badges to retry.');
  return results;
}
