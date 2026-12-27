// Offline recovery for historical editions. The same editor record
// checks apply to new publications. No snapshots leave the release process.
import {writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {generatedSourceHash} from '../worker/index.mjs';
import {checkedEdition} from '../worker/proof-origins.mjs';
import {readWorkspaceSource} from './workspace-source.mjs';

export async function refreshOrigins({select,tmp,apply,log=console.log}) {
  const pending=select(`SELECT p.id FROM publications p
    WHERE p.ada_source_hash IS NULL AND ${checkedEdition}`);
  if (!pending.length) return;
  const updates=[];
  for (const {id} of pending) {
    if (typeof id!=='string' || !/^[a-z0-9_-]{1,64}$/.test(id)) throw Error('Invalid public edition ID.');
    const [row]=select(`SELECT p.raw,p.proof_stats FROM publications p
      WHERE p.id='${id}' AND p.ada_source_hash IS NULL AND ${checkedEdition}`);
    if (!row) continue;
    const report=JSON.parse(row.proof_stats);
    if (typeof report.sourceHash!=='string' || !/^[0-9a-f]{64}$/.test(report.sourceHash)) continue;
    const hash=await generatedSourceHash(readWorkspaceSource(select,row.raw),report);
    updates.push(`UPDATE publications SET ada_source_hash='${hash}'
      WHERE id='${id}' AND ada_source_hash IS NULL
      AND json_extract(proof_stats,'$.sourceHash')='${report.sourceHash}';`);
  }
  if (!updates.length) return;
  const path=join(tmp,'proof-origins.sql');
  try {
    writeFileSync(path,updates.join('\n'),{mode:0o600});
    await apply(path);
    log('Inspected automatic proof records for '+updates.length+' published editions.');
  } finally {
    rmSync(path,{force:true});
  }
}
