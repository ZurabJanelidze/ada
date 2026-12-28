// One D1 file import, as in revision-deploy.mjs. No changes to existing rows.
import {createHash} from 'node:crypto';
import {sourceInfo} from '../worker/workspace-source.mjs';
import {archiveFormat} from '../worker/python.mjs';
import {checkerVersion} from '../worker/checker-versions.mjs';
import {primeId,reviewedRH} from './rh-editions.mjs';
import {rhSQL} from './rh-sql.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
function check(ok,message){if(!ok)throw Error(message)}

export function insertion({prime,existing,items}){
  const all=[prime,...existing,...items];
  check(prime.id===primeId && items.length && all.length===reviewedRH().length+1 &&
    new Set(all.map(b=>b.id)).size===all.length,'Unexpected RH publication chain.');
  for(const b of all)check(/^[a-z0-9_-]{1,64}$/.test(b.id) && b.version==='v1' &&
    /^[0-9a-f]{64}$/.test(b.hash) && b.sourceHash===sha(b.raw),'Invalid RH source or edition.');

  let previous=existing.at(-1)??prime;
  for(const b of items){
    const stats=JSON.parse(b.proofStats),zip=b.archive;
    const links=stats.editionState?.extensions;
    check(b.parent===previous.id && links?.length===1 && links[0]===previous.id &&
      stats.kernel==='60' && stats.version===checkerVersion('60') && stats.sourceHash===b.sourceHash &&
      stats.axioms===0 && stats.theorems>0 && stats.confirmed===stats.theorems &&
      stats.stamps?.length===stats.theorems && stats.provenance==='publisher',
      'RH proof report does not match the manuscript or its predecessor.');
    check(zip.kernel==='60' && Number.isSafeInteger(zip.deductions) && zip.deductions>=0 &&
      zip.parts.length>0 && zip.parts.length<=128 && zip.parts.every(part=>
        typeof part==='string' && part.length<=80000 && /^[A-Za-z0-9+/]+={0,2}$/.test(part)) &&
      sha(Buffer.from(zip.parts.join(''),'base64'))===zip.digest,'Invalid RH Python archive.');
    const {stored,parts}=b.source,info=sourceInfo(stored);
    check(info?info.hash===b.sourceHash&&info.parts===parts.length:stored===b.raw&&!parts.length,
      'Stored RH source does not match the checked manuscript.');
    previous=b;
  }
  return rhSQL({prime,existing,items},archiveFormat);
}
