import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {programme,reviewedRH} from './rh-editions.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const folder=new URL('prepared/',programme);
// Called by --check-rh only, after its complete local rehearsal succeeds.
// The payload includes the original publication metadata and ready-to-store
// source and archive blocks. It contains no SQL or executable upload hooks.
export function savePreparedRH(items,format){
  const specs=reviewedRH();
  assert.equal(items.length,specs.length);
  const files=items.map((b,i)=>{
    const spec=specs[i];
    const {id,title,summary,hash:bodyHash,sourceHash,proofStats,structureLines}=b;
    const {digest,deductions,parts}=b.archive;
    const source=b.source.parts.length?{parts:b.source.parts}:{stored:b.source.stored};
    const data={id,title,summary,hash:bodyHash,sourceHash,proofStats,structureLines,source,format,archive:{digest,deductions,parts}};
    // Each packet is an immutable first edition. A fresh check may run on
    // a newer site build. Restore the *original* paired checker/ZIP metadata
    // only if this reproduces the entire approved packet byte for byte.
    let text=JSON.stringify(data)+'\n';
    if(hash(text)!==spec.preparedHash){
      data.proofStats=JSON.stringify({...JSON.parse(proofStats),version:spec.release});
      text=JSON.stringify(data)+'\n';
    }
    assert(hash(text)===spec.preparedHash,'Different checked export for '+spec.file+'. Review this edition before replacing it.');
    return {file:spec.file,text};
  });
  mkdirSync(folder,{recursive:true});
  for(const entry of files){
    const tmp=new URL('.'+randomUUID()+'.tmp',folder);
    try{
      writeFileSync(tmp,entry.text,{flag:'wx',mode:0o600});
      renameSync(tmp,new URL(entry.file+'.json',folder));
    }finally{rmSync(tmp,{force:true})}
  }
}
