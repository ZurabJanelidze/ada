// Terminal maintenance reads D1 synchronously through Wrangler. Keep each
// result below its output buffer, even for incompressible manuscripts.
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {sourceInfo} from '../worker/workspace-source.mjs';

export function readWorkspaceSource(select,stored) {
  const info=sourceInfo(stored);
  if (!info) return stored;
  // Only the strict storage marker parsed by sourceInfo enters the query.
  const key=stored.replaceAll("'","''");
  const digest=createHash('sha256');
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  const text=[];
  const page=4;
  for (let start=0;start<info.parts;start+=page) {
    const rows=select(`SELECT part,data FROM workspace_source_parts
      WHERE source='${key}' AND part>=${start} ORDER BY part LIMIT ${page}`);
    if (rows.length!==Math.min(page,info.parts-start))
      throw Error('Missing or unexpected workspace source parts.');
    for (const [i,row] of rows.entries()) {
      if (row.part!==start+i) throw Error('Out-of-order workspace source parts.');
      const bytes=gunzipSync(Buffer.from(row.data,'base64'));
      digest.update(bytes);
      text.push(decoder.decode(bytes,{stream:true}));
    }
  }
  text.push(decoder.decode());
  if (digest.digest('hex')!==info.hash) throw Error('Workspace source checksum mismatch.');
  return text.join('');
}
