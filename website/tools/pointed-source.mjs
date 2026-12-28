// Four reviewed manuscripts. The proof data stays beside the local paper,
// outside of the website, and is bound to the checked v60 sources by digest.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {validation} from './standard-deploy.mjs';
import {sha,version} from './revision/certify-runtime.mjs';
import {structureShape} from '../worker/declarations.mjs';

const theories=new URL('../../Theories/',import.meta.url);
const packet=new URL('Normal_Projections_Rebased/Pointed_Publications.json.gz',theories);
const fingerprint='cb0902ebb3f9f5efbdb7b9e77ff5f5c668cf803ef13611fd0d8deb32f4b79448';
const prior=[
  {id:'03e1c3c3-1066-477c-93e6-27113ebab5a0',edition:1,
    hash:'f92838dbafa4fc5eef2b243eca8a7e7bb580f1136f46605ecb4f1471c36277f2'},
  {id:'df223fd6-9bc5-4c65-a3c7-19b45f89f5c1',edition:1,
    hash:'6e104cad7367038b17bf47ac68206e25be5f940d468ce52e16a44dc933e323d4'},
  {id:'6047460d-0598-4b94-817d-e95e04d6962e',edition:1,
    hash:'5bcc65a44d9dda4b4e3aa342b354327d7ff069f80a3de113ec761cbbaf3f86c2'}
];

function structure(body,report){
  const layout=structureShape(body),lines=body.split('\n');
  assert(!layout.incomplete&&layout.count===report.count);
  const proofs=layout.lines.flatMap((line,i)=>line?.steps?[String(i+1)]:[]);
  assert.equal(proofs.length,report.stamps.length);
  assert.deepEqual(Object.keys(report.proofs),proofs);
  const structureLines=layout.lines.map((line,i)=>{
    if(!line)return null;
    if(!line.steps){
      assert(/^(?:Theory|Formulators|Theorem|Theorem-Definition) /.test(lines[i]));
      return {value:'S',saturationBadge:'S0I0'};
    }
    const badge=report.proofs[i+1];
    assert(/^S\d+(?:I[012])?$/.test(badge)&&lines[i].endsWith('QED.'));
    return {value:'S',saturationBadge:badge,steps:line.steps.map(span=>span?'S':null)};
  });
  return {structure:'S',structureLines,saturationVersion:60,saturationKernel:'60',saturationBadge:report.grade};
}

export async function pointedSources(tmp,log=console.log){
  const packed=readFileSync(packet);
  assert(sha(packed)===fingerprint,'The checked publication data has changed. No upload attempted.');
  const bundle=JSON.parse(gunzipSync(packed));
  assert(bundle.version===version&&bundle.kernel==='60'&&bundle.editions.length===4&&bundle.imports.length===10,
    'These manuscripts require the matching ADA v60 publication checker.');
  const worker=await validation(tmp),sources=[];
  for(const [k,report] of bundle.editions.entries()){
    const {file,id,title,stamps,grade,archiveDigest}=report;
    const original=readFileSync(new URL(file.slice(0,-4)+'/'+file,theories),'utf8');
    assert(sha(original)===report.sha256,'The checked file '+file+' has changed. No upload attempted.');
    const before=await worker.savedManuscript(original);
    assert(before.cover.title===title&&before.imports.length===7+k);
    const imports=structuredClone(before.imports);
    // Preserve the first seven pinned editions. Resolve each local parent
    // by its reviewed body, never by a title search or a catalogue default.
    for(let i=7;i<imports.length;i++){
      const parent=sources[i-7],entry=imports[i];
      assert(entry.publicationId==null&&entry.title===parent.title&&entry.source===parent.m.body);
      entry.publicationId=parent.id;
      entry.filename=entry.alias+'_v'+parent.edition+'.ada';
    }
    if(k)assert.deepEqual(imports.slice(0,-1),sources[k-1].m.imports);
    const gzip=gzipSync(JSON.stringify(imports),{level:9}).toString('base64');
    const raw=k?'// @imports '+JSON.stringify({gzip})+original.slice(original.indexOf('\n')):original;
    const m=await worker.savedManuscript(raw);
    assert.deepEqual(m,{...before,imports});
    const inventory=Array.from(m.body.matchAll(/^Theorem(?:-Definition)? (\d+\.\d+) /gm),x=>x[1]);
    assert.deepEqual(inventory,stamps);
    const n=stamps.length,sourceHash=sha(raw);
    const stats={theorems:n,axioms:0,confirmed:n,complete:true,stamps,sourceHash,version,kernel:'60'};
    // Each last body is the standalone export with conclusion checks.
    // The checked import bodies have distinct name bindings.
    const python={kernel:'60',bodies:[...bundle.imports.slice(0,7+k),report.main]};
    const scan=structure(m.body,report);
    const edition=prior[k]?2:1;
    sources.push({id,title,n,grade,worker,raw,m,sourceHash,hash:sha(m.body),summary:m.cover.abstract.trim(),
      prior:prior[k],edition,certified:{stats,python,scan,archiveDigest}});
    log('Ready · '+title+' v'+edition+' · '+n+' confirmed proofs · '+grade);
  }
  return sources;
}
