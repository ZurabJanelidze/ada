// Bind two reviewed manuscripts to the published inheritance chain.
// Preserve the original files and every local statement and proof.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {categoryInputs} from './category-deploy.mjs';
import {validation} from './standard-deploy.mjs';
import {algebraReplay} from './algebra-replay.mjs';
import {sha,runPython,version} from './revision/certify-runtime.mjs';
import {structureShape} from '../worker/declarations.mjs';
import kernels from '../worker/kernel-sources.json' with {type:'json'};
import {pythonArchive} from '../worker/python.mjs';

const categoryId='03e1c3c3-1066-477c-93e6-27113ebab5a0';
const categoryBody='f92838dbafa4fc5eef2b243eca8a7e7bb580f1136f46605ecb4f1471c36277f2';
export const algebraBooks=[
  {name:'Universal_Algebra',id:'df223fd6-9bc5-4c65-a3c7-19b45f89f5c1',n:480,grade:'S4',
    receipt:'88adecde4b2ac08114bc6be50012b5322f697ce723a72589975d56d525e7ea50',
    hash:'6e104cad7367038b17bf47ac68206e25be5f940d468ce52e16a44dc933e323d4'},
  {name:'Abelian_Categories',id:'6047460d-0598-4b94-817d-e95e04d6962e',n:380,grade:'S2',
    receipt:'54b748150ff3fdd3727fcef5b3be931bab983212dd1e9ddce8dfd7d52516d4e0',
    hash:'5bcc65a44d9dda4b4e3aa342b354327d7ff069f80a3de113ec761cbbaf3f86c2'}
];

// The unlinked manuscripts bundle another revision of the Sets proofs.
// Only the reviewed pair of snapshots is eligible for this conversion.
export function alignPrerequisites(imports,base){
  const prior=imports[1],current=base[1];
  assert(prior.alias==='Sets'&&prior.publicationId===current.publicationId&&
    sha(prior.source)==='e9ad86ddc72a852c2adfff1cc31f31dcd4ff1f5e04a99b19da75072d6860a0ad'&&
    sha(current.source)==='a8f941bf5ec44284d4048134e884c3e0ac9c085583a5d500cd9065deed0b26d6',
    'Unexpected Sets edition. Check the pinned prerequisites.');
  const before=prior.source.split('\n'),after=current.source.split('\n');
  assert(before.length===after.length&&before.every((line,k)=>line===after[k]||
    (line.endsWith('QED.')&&after[k].endsWith('QED.'))),'A Sets declaration changed.');
  imports[1]=current;
  // Some exporters omit the empty names dictionary and python=false.
  const identity=i=>[i.publicationId,i.alias,i.parents,sha(i.source),sha(JSON.stringify(i.replayLines??{}))];
  assert.deepEqual(imports.slice(0,7).map(identity),base.map(identity),
    'The seven prerequisites must match General Category Theory.');
}

async function algebraSource(spec,tmp,base){
  const {name,n,grade,hash,id}=spec;
  const original=readFileSync(join(homedir(),'Downloads',name+'.ada'),'utf8');
  const {python,publication,editor}=algebraReplay(name,original);
  const worker=await validation(tmp),before=await worker.savedManuscript(original);
  const title=name.replaceAll('_',' ');
  assert(before.cover.title===title&&sha(before.body)===hash&&publication.confirmed===n&&editor.grade===grade);
  assert.deepEqual(before.imports.map(i=>i.alias),publication.imports);
  const imports=structuredClone(before.imports);
  assert(imports.length===(name==='Universal_Algebra'?8:9));
  alignPrerequisites(imports,base.imports);
  python.bodies.splice(0,7,...base.bodies);
  for(let i=7;i<imports.length;i++){
    const parent=i===7?{hash:categoryBody,id:categoryId}:algebraBooks[0];
    assert(imports[i].publicationId==null&&sha(imports[i].source)===parent.hash);
    imports[i].publicationId=parent.id;
  }
  const gzip=gzipSync(JSON.stringify(imports),{level:9}).toString('base64');
  const raw='// @imports '+JSON.stringify({gzip})+original.slice(original.indexOf('\n'));
  const m=await worker.savedManuscript(raw);
  assert.deepEqual(m,{...before,imports});
  return {worker,m,raw,sourceHash:sha(raw),hash,id,title,n,grade,summary:m.cover.abstract.trim(),spec,
    python,publication,editor};
}

async function replayGrades(source,tmp,log=console.log){
  const {m,title,id,python,editor,grade,n}=source;
  const chain=m.imports.map(i=>({id:i.publicationId,title:i.title,
    version:'v'+(i.filename.match(/_v(\d+)\.ada$/)?.[1]||1)}));
  const archive=await pythonArchive([...chain,{title,id,version:'v1'}],python,false,'60');
  assert.equal(archive.deductions,editor.deductions);
  // Reuse the independently replayed report only for this exact archive,
  // linked source and checker. A missing or different report is harmless.
  const cache=join(tmpdir(),'ada-algebra-linked-'+id+'.json');
  let saved;
  try{saved=readFileSync(cache)}catch{}
  if(saved&&sha(saved)===source.spec.receipt){
    const report=JSON.parse(saved);
    if(report.version===version&&report.sourceHash===source.sourceHash&&report.digest===archive.digest){
      log('Verified replay report for '+title+' · '+n+' proofs · '+grade);
      return report;
    }
  }
  writeFileSync(join(tmp,'ada.py'),kernels['60'],{mode:0o600});
  writeFileSync(join(tmp,'checked.zip'),Buffer.from(archive.parts.join(''),'base64'),{mode:0o600});
  log('Replaying '+title+' with '+chain.length+' inherited theories…');
  const result=JSON.parse(await runPython(tmp,'certify.py',['grades',archive.digest,String(chain.length+1)]));
  assert(result.grade===grade&&Object.keys(result.proofs).length===n);
  log('Verified '+title+' · '+n+' proofs · '+grade);
  return {...result,digest:archive.digest};
}

// The original reports cover the exact local body. Replay the linked
// Python archive against the published prerequisites and derive each
// paragraph's grade directly from its checked argument.
export async function algebraSources(tmp,log=console.log){
  const sources=[],base=await categoryInputs(tmp,log);
  for(const spec of algebraBooks){
    const source=await algebraSource(spec,tmp,base);
    const {m,title,n,python,publication,sourceHash,grade}=source;
    const result=await replayGrades(source,tmp,log);
    const layout=structureShape(m.body);
    assert(!layout.incomplete&&layout.count===publication.commands);
    const proofLines=layout.lines.flatMap((line,i)=>line?.steps?[String(i+1)]:[]);
    assert.deepEqual(Object.keys(result.proofs),proofLines);
    assert.equal(proofLines.length,n);
    const lines=m.body.split('\n');
    const structureLines=layout.lines.map((line,i)=>{
      if(!line)return null;
      if(!line.steps){
        assert(/^(?:Theory|Formulators|Theorem|Theorem-Definition) /.test(lines[i]));
        return {value:'S',saturationBadge:'S0I0'};
      }
      const badge=result.proofs[i+1];
      assert(/^S\d+(?:I[012])?$/.test(badge)&&lines[i].endsWith('QED.'));
      return {value:'S',saturationBadge:badge,steps:line.steps.map(span=>span?'S':null)};
    });
    const scan={structure:'S',structureLines,saturationVersion:60,saturationKernel:'60',saturationBadge:grade};
    assert(source.worker.draftStructure(source.raw,scan),'Invalid line grades in '+title);
    const {complete,confirmed,stamps,counts}=publication;
    const stats={...counts,complete,confirmed,stamps,sourceHash,version,kernel:'60'};
    source.certified={python,stats,scan,archiveDigest:result.digest};
    sources.push(source);
  }
  assert.deepEqual(sources[1].m.imports.slice(0,-1),sources[0].m.imports);
  assert.equal(sources[1].m.imports.at(-1).source,sources[0].m.body);
  return sources;
}
