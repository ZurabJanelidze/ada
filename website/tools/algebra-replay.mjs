// The supplied v60 bundles are local evidence for two exact manuscripts.
// Extract only data from the pinned ZIPs. Never load their Python code.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import kernels from '../worker/kernel-sources.json' with {type:'json'};
import {countDeductions,validateReplay} from '../worker/replay.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const archives={
  Universal_Algebra:'1581661c21d3aa872889c8d4d29d745f7adaa7b74ffccd2639d1642fcd88e044',
  Abelian_Categories:'8fdd8e931e2344fe33871bd047ab74ec212ece0591d226199e6a5fae30cb49c6'
};

// Both reviewed archives use ordinary DEFLATE local records with known sizes.
function contents(name){
  assert(Object.hasOwn(archives,name),'Unexpected theory archive.');
  const base=name+'_Replay';
  const zip=readFileSync(new URL('../../Theories/'+name+'/'+base+'.zip',import.meta.url));
  assert(sha(zip)===archives[name],'The reviewed '+base+'.zip has changed.');
  const files=new Map();
  for(let pos=0;zip.readUInt32LE(pos)===0x04034b50;){
    assert(zip.readUInt16LE(pos+6)===0&&zip.readUInt16LE(pos+8)===8);
    const endName=pos+30+zip.readUInt16LE(pos+26);
    const start=endName+zip.readUInt16LE(pos+28),end=start+zip.readUInt32LE(pos+18);
    files.set(zip.toString('utf8',pos+30,endName),{start,end,size:zip.readUInt32LE(pos+22)});
    pos=end;
  }
  return file=>{
    const {start,end,size}=files.get(base+'/'+file);
    const data=inflateRawSync(zip.subarray(start,end),{maxOutputLength:size});
    assert(data.length===size);
    return data;
  };
}

export function algebraReplay(name,raw){
  const get=contents(name),file=name+'.ada',source=get(file);
  assert(source.equals(Buffer.from(raw)),'This manuscript differs from the checked '+file+'.');
  assert(get('ada.py').equals(Buffer.from(kernels['60'])),'The archive needs a different kernel.');
  const publication=JSON.parse(get('publication.json')),editor=JSON.parse(get('editor.json'));
  const stamps=Array.from(source.toString().matchAll(/^(?:Theorem-Definition|Theorem) (\d+\.\d+) /gm),m=>m[1]);
  assert(stamps.length&&new Set(stamps).size===stamps.length);
  for(const [mode,r] of Object.entries({publication,editor})){
    assert(r.mode===mode&&r.file===file&&r.sha256===sha(source)&&r.kernel==='60'&&r.complete===true&&
      r.saturated===true&&r.grade===editor.editorGrade&&r.confirmed===stamps.length&&r.failures.length===0,
      'Incomplete '+mode+' report for '+file+'.');
    assert.deepEqual(r.counts,{theorems:stamps.length,axioms:0});
    assert.deepEqual(r.stamps,stamps);
    assert.deepEqual(r.verdicts,Object.fromEntries(stamps.map(s=>[s,'confirmed'])));
  }
  assert(editor.unsaturated.length===0&&editor.commands===publication.commands);
  assert.deepEqual(editor.imports,publication.imports);

  // Same boundaries as tools/python_archive.py. Preserve the original
  // # @number comments. The Worker supplies the loader for each module.
  const [prefix,...bodies]=get(name+'.py').toString().split('\n# Imported theory.\n');
  assert(prefix.trim()==='import ada\n\nada.notebook(printing=__name__ == "__main__", mode="console")'&&
    bodies.length===publication.imports.length,'Unexpected inherited replay.');
  const last=bodies.pop(),start=last.search(/^# @[0-9.]+$/m);
  assert(start>0,'Missing main theory.');
  bodies.push(last.slice(0,start),last.slice(start));
  for(let i=0;i<bodies.length;i++)
    bodies[i]=validateReplay(bodies[i].trim(),i,i===bodies.length-1,'60');
  const main=bodies.at(-1);
  const claims=Array.from(main.matchAll(/^claim_(\d+) = /gm),m=>m[1]);
  const guards=Array.from(main.matchAll(/^    raise ValueError\("The proof does not establish " \+ claim_(\d+)\)$/gm),m=>m[1]);
  assert(claims.length===stamps.length&&new Set(claims).size===stamps.length);
  assert.deepEqual(guards,claims);
  assert.equal(countDeductions(main),editor.deductions);
  return {python:{kernel:'60',bodies},publication,editor};
}
