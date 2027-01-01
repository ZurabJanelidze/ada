// One append-only Sets edition. Its only bundled theory supplies extractions
// and must remain independently verifiable, without becoming a logical parent.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {validation} from './standard-deploy.mjs';
import {kernel,version,sha,runPython} from './revision/certify-runtime.mjs?kernel=65';
import {pythonArchive} from '../worker/python.mjs';
import {premiseMarker} from '../worker/python-imports.mjs';
import {replayParent} from '../worker/replay.mjs';
import kernels from '../worker/kernel-sources.json' with {type:'json'};

const principlesV9='575c6de3-656b-5111-b317-3f229959218e';
const prior={
  id:'709bc479-6afa-5713-8a6e-7d71bace253d',edition:10,previous:'95d59bfa-1312-43ba-8ff4-fd259ee584a2',
  parents:[principlesV9],ancestors:[principlesV9],
  hash:'a8f941bf5ec44284d4048134e884c3e0ac9c085583a5d500cd9065deed0b26d6',
  sourceHash:'327840a55b8d94a6025ba816c1ceac1d557aa8e564c3b4fc65e154f879de756a'
};
const extraction={
  title:'Logical Principles',edition:11,id:'b2a2a9f3-1c6a-49ff-88c4-f5276c9f2ae1',
  hash:'f943d385f005aa8e0003d0c16e46cc7c62759f91038a25994fbc51ff22dc091a',
  sourceHash:'065181b495c309bdfa8a03dd9d950b59e7b061f8d32a179bde4db5ebacc58159'
};
const reviewed={
  id:'5a282aea-858b-4d4a-8436-72d233872f2f',title:'Sets',edition:11,
  source:'82eb29a3a64e22d9332c4f6ffe1e3ad7ff7f9c8329291097f8585d5124665bea',
  report:'de4edf4d8a752dd86fd5be8e3e139ee7717562a7295a342b056b44fed4c6d974'
};

export async function setsSource(tmp){
  const {id,title,edition}=reviewed;
  const folder=new URL('../../Theories/Sets/',import.meta.url);
  const bytes=readFileSync(new URL('Sets.ada',folder)),raw=bytes.toString('utf8'),sourceHash=sha(bytes);
  const report=readFileSync(new URL('Sets.json',folder));
  assert(sourceHash===reviewed.source&&sha(raw)===sourceHash&&sha(report)===reviewed.report,
    'Sets.ada or its proof report differs from the reviewed v11 package. Check both files.');
  const {proofStats:stats,python,scan}=JSON.parse(report);
  assert(stats.kernel===kernel&&stats.version===version&&stats.sourceHash===sourceHash&&stats.complete===true&&
    stats.axioms===7&&stats.theorems===166&&stats.confirmed===stats.theorems,
    'Sets v11 requires exactly 7 axioms and 166 confirmed theorems under v65.');
  assert(python.kernel===kernel&&!python.boolean&&!python.useBoolean&&python.bodies.length===2&&
    python.bodies.every(body=>replayParent(body)==='common')&&
    !python.bodies[0].includes('\n'+premiseMarker+'\n')&&
    python.bodies[1].includes('proof_0_1 = ada.argument(imported_1)'),
    'Expected two v65 Python modules extracting from a shared logical root.');

  // Independently verify the local copy of the published edition. The same
  // worker resolves the embedded source against the database before upload.
  const worker=await validation(tmp);
  const reference=readFileSync(new URL('../Logical_Principles/Logical_Principles.ada',folder),'utf8');
  assert.equal(sha(reference),extraction.sourceHash,'Logical Principles v11 has changed.');
  const lp=await worker.validatePublication({},null,reference);
  assert(lp.hash===extraction.hash&&lp.cover?.title===extraction.title&&lp.imports.length===0);
  const staged=new Map([[extraction.id,{...extraction,ancestors:[]}]]);
  const m=await worker.validatePublication({},null,raw,undefined,staged);
  assert(m.cover?.title===title&&m.cover.abstract?.trim()&&m.hash!==prior.hash&&!m.extensions.length&&
    m.imports.length===1&&m.imports[0].title===extraction.title&&m.imports[0].source===lp.body,
    'Expected Sets with exactly the published Logical Principles v11 source.');
  assert.deepEqual(m.parents,[]);
  assert.deepEqual(m.ancestors,[extraction.id]);
  assert.deepEqual(m.extractions,[extraction.id]);
  await worker.publicationProofs(stats,raw,m.body,m.imports,new Map());
  const packed=worker.draftStructure(raw,scan);
  assert(scan.saturationKernel===kernel&&packed&&!packed.includes('?'),'Missing or incomplete v65 structure scan.');

  // Replay the actual public ZIP with both filenames and the checked kernel.
  const chain=[extraction,reviewed].map(({id,title,edition})=>({id,title,version:'v'+edition}));
  const archive=await pythonArchive(chain,python,false,kernel);
  writeFileSync(join(tmp,'ada.py'),kernels[kernel],{mode:0o600});
  writeFileSync(join(tmp,'checked.zip'),Buffer.from(archive.parts.join(''),'base64'),{mode:0o600});
  await runPython(tmp,'certify.py',['replay',archive.digest,'2']);
  console.log('Checked Sets v11 · '+stats.axioms+' axioms · '+stats.confirmed+' proofs · '+
    archive.deductions+' deductions · '+scan.saturationBadge+' · Logical Principles v11 by extraction');
  return {id,title,edition,prior,extraction,raw,m,hash:m.hash,sourceHash,summary:m.cover.abstract.trim(),worker,
    n:stats.theorems,certified:{stats,python,scan,archiveDigest:archive.digest}};
}
