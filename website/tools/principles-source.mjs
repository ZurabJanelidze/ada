// One append-only edition. Keep the reviewed files outside the web root.
// Both digests are fixed after checking the exact manuscript with certify-v65.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {validation} from './standard-deploy.mjs';
import {kernel,version,sha,runPython} from './revision/certify-runtime.mjs?kernel=65';
import {pythonArchive} from '../worker/python.mjs';
import kernels from '../worker/kernel-sources.json' with {type:'json'};

const folder=new URL('../../Theories/Principles/',import.meta.url);
const title='Principles',edition=10,id='5fc603e2-c2dd-49e2-99f6-84b5bfb4233b';
const prior={
  id:'575c6de3-656b-5111-b317-3f229959218e',edition:9,
  hash:'8a59ad2ff3baf93e3496d54602d2489d790635c038e7fdee5b87fde8b4feea5d',
  sourceHash:'1372c1a343f57b5d29fa082b0c48ac2646ca07fbdb22ae2999f557272d8fe5e2'
};
const reviewed={
  source:'562d0e5aac4045b215269bcd4d4e8f80d5a70a748104088634baf4a5ab33f017',
  report:'28703489ed7cb27a0fa68644cb234ec0982d90b36c79a46e77d120edd117553e'
};

export async function principlesSource(tmp){
  const bytes=readFileSync(new URL('Principles.ada',folder));
  const report=readFileSync(new URL('Principles.json',folder));
  const raw=bytes.toString('utf8'),sourceHash=sha(bytes);
  assert(sourceHash===reviewed.source&&sha(raw)===sourceHash&&sha(report)===reviewed.report,
    'Principles.ada or its proof report differs from the reviewed v10 package. Check both files.');
  const {proofStats:stats,python,scan}=JSON.parse(report);
  assert(stats.kernel===kernel&&stats.version===version&&stats.sourceHash===sourceHash&&
    stats.complete===true&&stats.theorems===185&&stats.confirmed===stats.theorems&&stats.axioms===0,
    'A complete, axiom-free v65 proof report is required for the reviewed manuscript.');
  assert(python.kernel===kernel&&!python.boolean&&!python.useBoolean&&python.bodies.length===1,
    'Expected one standalone v65 Python module.');
  const worker=await validation(tmp);
  // The Worker's fingerprint includes the grammar options in @displays.
  // No ancestor, split or extension lookup is permitted for this root.
  const m=await worker.validatePublication({},null,raw);
  assert(m.cover?.title===title&&m.cover.abstract?.trim()&&m.hash!==prior.hash&&
    !m.imports.length&&!m.extensions.length&&!m.ancestors.length&&!m.parents.length,
    'Expected a new standalone edition of Principles.');
  await worker.publicationProofs(stats,raw,m.body,m.imports,new Map());
  const packed=worker.draftStructure(raw,scan);
  assert(scan.saturationKernel===kernel&&packed&&!packed.includes('?'),'Missing or incomplete v65 structure scan.');

  // Replay the exact public ZIP, including its final module name and edition.
  const archive=await pythonArchive([{title,id,version:'v'+edition}],python,false,kernel);
  writeFileSync(join(tmp,'ada.py'),kernels[kernel],{mode:0o600});
  writeFileSync(join(tmp,'checked.zip'),Buffer.from(archive.parts.join(''),'base64'),{mode:0o600});
  await runPython(tmp,'certify.py',['replay',archive.digest,'1']);
  console.log('Checked Principles v10 · '+stats.confirmed+' proofs · '+archive.deductions+' deductions · '+scan.saturationBadge);
  return {id,title,edition,prior,raw,m,hash:m.hash,sourceHash,summary:m.cover.abstract.trim(),worker,n:stats.theorems,
    certified:{stats,python,scan,archiveDigest:archive.digest}};
}
