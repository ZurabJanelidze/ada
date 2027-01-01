// Offline publication, using the same reader, verdict logic and Python
// sources as the shipped worker. The separate editor scan supplies badges.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {checkerVersion} from '../../worker/checker-versions.mjs';
import {pythonArchive} from '../../worker/python.mjs';

export const sha = text => createHash('sha256').update(text).digest('hex');
export const get = file => readFileSync(file,'utf8');
const here=fileURLToPath(new URL('.',import.meta.url));
const site=join(here,'../..');
const asset=name=>get(join(site,'public/assets',name));
const interpreter=process.env.ADA_PYTHON||
  (existsSync('/opt/anaconda3/bin/python')?'/opt/anaconda3/bin/python':'python3');
// Legacy catalogue tools import this module without a selector. A separate
// module instance keeps all phases of a v65 run on the same pinned kernel.
export const kernel=new URL(import.meta.url).searchParams.get('kernel')??'60';
assert.ok(['60','65'].includes(kernel),'Unsupported offline certification kernel.');
const readerAsset=asset('reader-model.js'),publication=asset('python-export-v'+kernel+'.js');
export const version=checkerVersion(kernel);
assert.equal(sha(readerAsset+publication),version,'Build the v'+kernel+' publication assets first.');
const template=JSON.parse(readerAsset.match(/const template=(.*);/)[1]);
const modules=template.split('<script>var ADAEditorModules=')[1].split('</script>')[0];
const readerCode=template.slice(template.indexOf('async function readPublication('))
  .split("window.addEventListener('message'")[0]
  .replace("const {blocks}=pdfModel();","const blocks=[];")
  .replace('return {blocks,counts,verification',
    'return {layout:structureLayout(rows,plan),physical:localLayout(rows,plan).units.map(u=>u.rows),blocks,counts,verification');
const reader=vm.createContext({TextDecoder,TextEncoder,Response,DecompressionStream,
  CompressionStream,atob,btoa,Blob});
vm.runInContext('var ADAEditorModules='+modules,reader);
vm.runInContext(get(join(here,'../structure-lines.js'))+'\n'+readerCode,reader);

export async function read(raw,manuscript){
  const ancestors=manuscript.imports.map(i=>i.publicationId);
  const model=await reader.readPublication({raw,ancestors,kernel},reader.ADAEditorModules);
  const {verification:plan,counts,layout}=model;
  assert.ok(!plan.boolean&&!plan.unfinished&&layout&&layout.count===plan.lines.length,
    'Unsupported or incomplete manuscript.');
  assert.equal(plan.claims.length,counts.theorems);
  assert.deepEqual(Array.from(plan.imports,i=>i.publicationId),ancestors);
  assert.equal(JSON.stringify(plan.replayLines??{}),JSON.stringify(manuscript.proofs?.replayLines??{}),
    'Reader discarded a replay line.');
  return model;
}

export function runPython(cwd,script,args=[],input=''){
  return new Promise((resolve,reject)=>{
    const child=spawn(interpreter,['-BI',join(here,script),...args],{cwd,stdio:['pipe','pipe','inherit']});
    const out=[];
    child.stdout.on('data',data=>out.push(data));
    child.on('error',reject);
    child.stdin.on('error',reject);
    child.on('close',code=>code===0?resolve(Buffer.concat(out).toString('utf8')):
      reject(Error(script+' '+args[0]+' exited with '+code)));
    child.stdin.end(input);
  });
}

export async function inspect(tmp,model){
  const data=JSON.stringify({...model.verification,kernel});
  const rows=JSON.parse(await runPython(tmp,'../structure_scan.py',[],data));
  assert.ok(rows,'Editor could not read all inherited proofs.');
  const report=reader.structureReport(model.layout,rows,kernel);
  if(report.saturationBadge===null){
    const missing=report.structureLines.flatMap((line,i)=>line?.saturationBadge===null?[i+1]:[]);
    throw Error('Incomplete editor scan. First unreadable lines '+missing.slice(0,8).join(', '));
  }
  return report;
}

export async function publish(tmp,model){
  const plan=model.verification;
  const headings=plan.claims.map(c=>[String(c.num),model.rows[c.index].line]);
  const script=JSON.parse(publication.match(/const script=new Blob\(\[(.*)\],\{type/)[1]);
  const driver=script.split('py.runPython('+String.fromCharCode(96)+'\nimport json,gc')[1]?.split('\n  '+String.fromCharCode(96)+');')[0];
  assert.ok(driver&&driver.includes('def check_document('),'Unexpected Python runtime format.');
  writeFileSync(join(tmp,'driver.py'),'import json,gc'+driver);
  writeFileSync(join(tmp,'headings.json'),JSON.stringify(headings));
  let report,bodies;
  const self={postMessage:m=>report=m};
  const createADAEngine=emit=>async packet=>{
    if(packet.packed){
      const sources=packet.sources;
      assert.deepEqual(Object.keys(sources).sort(),['ada.py','ada_editor_engine.py','python_archive.py']);
      for(const [name,source] of Object.entries(sources))writeFileSync(join(tmp,name),source);
      emit({kind:'ready'});
      return;
    }
    if(packet.replay){emit({kind:'replay',bodies});return}
    assert.equal(packet.seconds,0);
    writeFileSync(join(tmp,'request.json'),JSON.stringify(packet));
    await runPython(tmp,'certify.py',['publish',kernel]);
    const result=JSON.parse(get(join(tmp,'response.json')));
    bodies=result.bodies;
    emit(result.response);
  };
  vm.runInNewContext(script.slice(script.indexOf('function verifiedResult(r){')),{self,createADAEngine});
  await self.onmessage({data:{plan,headings,contexts:[],produceContext:false}});
  assert.ok(!report.error,report.error);
  const misses=Object.keys(report.verdicts).filter(s=>report.verdicts[s]!=='confirmed');
  assert.ok(report.complete&&report.python,'Incomplete publication check. First failures '+
    misses.slice(0,12).join(', ')+'. '+(report.pythonError||''));
  assert.equal(report.confirmed,model.counts.theorems);
  assert.equal(report.kernel,kernel);
  assert.deepEqual(Array.from(report.stamps),Array.from(plan.claims,c=>c.stamp));
  return report;
}

export async function replay(tmp,python){
  // The validator checks the actual grammar, ordering and kernel supplied by
  // the Worker. These temporary module labels never enter a publication.
  const modules=python.bodies.map((_,i)=>({id:'checked_'+i,title:'Checked '+i,version:'v1'}));
  const zip=await pythonArchive(modules,python,false,kernel);
  writeFileSync(join(tmp,'checked.zip'),Buffer.from(zip.parts.join(''),'base64'));
  await runPython(tmp,'certify.py',['replay',zip.digest,String(modules.length)]);
  return zip.deductions;
}
