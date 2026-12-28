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
  // A single encoded block can exceed 1 MB. Limit the size of each
  // Wrangler response, even when a saved draft uses the largest blocks.
  const page=640000;
  for (let part=0;part<info.parts;part++) {
    let data='',size;
    do {
      const count=part===0&&!data?`,(SELECT count(*) FROM workspace_source_parts WHERE source='${key}') AS total`:'';
      const rows=select(`SELECT part,length(data) AS size,substr(data,${data.length+1},${page}) AS data${count}
        FROM workspace_source_parts WHERE source='${key}' AND part=${part}`,part+1,info.parts);
      const row=rows[0];
      if (rows.length!==1||row.part!==part||(count&&row.total!==info.parts))
        throw Error('Missing or unexpected workspace source parts.');
      size??=row.size;
      if (!Number.isSafeInteger(size)||size<=0||row.size!==size||typeof row.data!=='string'||
          row.data.length!==Math.min(page,size-data.length))
        throw Error('Incomplete workspace source part.');
      data+=row.data;
    } while (data.length<size);
    const bytes=gunzipSync(Buffer.from(data,'base64'));
    digest.update(bytes);
    text.push(decoder.decode(bytes,{stream:true}));
  }
  text.push(decoder.decode());
  if (digest.digest('hex')!==info.hash) throw Error('Workspace source checksum mismatch.');
  return text.join('');
}
