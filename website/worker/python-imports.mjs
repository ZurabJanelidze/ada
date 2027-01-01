// The browser can reuse the stored ZIP only when the entire public import
// plan matches. Read the fixed format produced by zip.mjs, never arbitrary
// archives, filenames, runtimes or Python supplied with an import request.
import {replayParent,validateReplay} from './replay.mjs';

// The hosted serializer emits this fixed line before each public theorem
// that serves as a premise. It has no role in deciding what is trusted.
export const premiseMarker = '# Published theorem used as a premise of this replay.';

function ensure(ok) {
  if (!ok) throw Error('Incompatible Python archive.');
}

const loader = '\nada.notebook(printing=__name__ == "__main__", mode="console")\n\n';
function importedBody(source, index, last, kernel, previous) {
  const marker=source.indexOf(loader);
  ensure(marker>=0);
  const root='imported_'+(index+1);
  let body=source.slice(marker+loader.length).trimEnd();
  if (!last) {
    const suffix='\ntheory = '+root;
    ensure(body.endsWith(suffix));
    body=body.slice(0,-suffix.length);
  }
  // Each module in this archive has the same parent and position as in
  // the requested chain. A standalone module from another chain is unsafe.
  const sourceParent=kernel==='65'&&index ? replayParent(previous) : undefined;
  validateReplay(body,index,last,kernel,sourceParent);
  // Editorial comments can contain the exporter's own section delimiters.
  // Keep the disclosure on every inherited premise through later exports.
  body=body.replace(/^# .*$/gm,line=>!last&&line===premiseMarker?line:'').trim();
  if (last) {
    const footer='\ntheories = (theory,)';
    ensure(body.endsWith(footer));
    body=body.slice(0,-footer.length).trimEnd().replace(/\ntheory\.end\(\)$/,'');
    // Reopen a single root for its new child. Preserve all quoted names,
    // literal formulas, proof variables, checks, and definition origins.
    body=body.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\btheory\b/g,
      word=>word==='theory'?root:word);
  }
  const parent=sourceParent==='common'?'common':'imported_'+sourceParent;
  const sibling=kernel==='65'&&index>=1&&body.startsWith('proof_0_')&&
    body.includes('\n'+root+' = ada.argument('+parent+', ');
  const first=kernel==='65'&&!index&&body.startsWith('common = ada.argument()\n'+root+' = ada.argument(common, ');
  ensure((first||sibling||body.startsWith(root+' = ada.argument('))&&!body.includes('\n'+root+'.end('));
  return validateReplay(body,index,false,kernel,sourceParent);
}

// Reconstruct the gzip wrapper used in zip.mjs. The stream verifies both
// the CRC and uncompressed size without a zlib or node compatibility flag.
async function inflate(bytes, offset, start, end) {
  const trailer=new Uint8Array(8);
  trailer.set(bytes.subarray(offset+14,offset+18));
  trailer.set(bytes.subarray(offset+22,offset+26),4);
  const compressed=new Blob([new Uint8Array([31,139,8,0,0,0,0,0,0,3]),bytes.subarray(start,end),trailer]);
  const raw=compressed.stream().pipeThrough(new DecompressionStream('gzip'));
  const output=await new Response(raw).arrayBuffer();
  ensure(output.byteLength===new DataView(trailer.buffer).getUint32(4,true));
  return new TextDecoder('utf-8',{fatal:true}).decode(output);
}

export async function importedPython(bytes, count, kernel) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const result=[];
  let pos=0, remaining=64*1024*1024;
  ensure(count>0&&count<=31);
  for (let i=0;i<count+2;i++) {
    ensure(pos+30<=bytes.length&&view.getUint32(pos,true)===0x04034b50&&
      view.getUint16(pos+6,true)===0&&view.getUint16(pos+8,true)===8&&view.getUint16(pos+28,true)===0);
    const start=pos+30+view.getUint16(pos+26,true);
    const end=start+view.getUint32(pos+18,true);
    const size=view.getUint32(pos+22,true);
    ensure(end+4<=bytes.length&&size>0&&size<=remaining);
    remaining-=size;
    const name=new TextDecoder().decode(bytes.subarray(pos+30,start));
    if (!i) ensure(name==='ada.py');
    else if (i===count+1) ensure(name==='README.txt'&&view.getUint32(end,true)===0x02014b50);
    else {
      ensure(name.endsWith('.py')&&name!=='ada.py'&&name!=='ADA_Boolean.py');
      const source=await inflate(bytes,pos,start,end);
      result.push(importedBody(source,i-1,i===count,kernel,result.at(-1)));
    }
    pos=end;
  }
  return result;
}
