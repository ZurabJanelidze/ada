// Append a new proof revision, preserving the public statements and
// citation addresses of Sets v14 and all preceding public editions.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {validation} from './standard-deploy.mjs';
import {kernel,version,sha,runPython} from './revision/certify-runtime.mjs?kernel=65';
import {pythonArchive} from '../worker/python.mjs';
import {premiseMarker} from '../worker/python-imports.mjs';
import {replayParent} from '../worker/replay.mjs';
import {publicationStatements} from '../worker/declarations.mjs';
import kernels from '../worker/kernel-sources.json' with {type:'json'};

const principlesV9='575c6de3-656b-5111-b317-3f229959218e';
export const setsV10={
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
const v11={
  id:'5a282aea-858b-4d4a-8436-72d233872f2f',edition:11,previous:setsV10.id,
  parents:[],ancestors:[extraction.id],extractions:[extraction.id],
  hash:'fdf3b906bff5b258199c514c36019198ab76c3148e53224290e8b65776a7c701',
  sourceHash:'82eb29a3a64e22d9332c4f6ffe1e3ad7ff7f9c8329291097f8585d5124665bea',
  report:'de4edf4d8a752dd86fd5be8e3e139ee7717562a7295a342b056b44fed4c6d974'
};
const v12={
  ...v11,id:'43c63965-877b-4216-be25-0463d7d4d1df',edition:12,previous:v11.id,
  sourceHash:'4eca5df7cbeaeabf4f105c77b8f2c36bad7e15a2e40cee21855c79062f643dd5',
  report:'96184e7d7f327dd0e9292c6c7bae3bc4051198c90cdadaaeba5bb3d244e6e559'
};
const v13={
  ...v11,id:'1d39cc2e-94e0-40cd-8311-ecb9a8550cd5',edition:13,previous:v12.id,
  sourceHash:'637b3690d6bdb5b196373d7801bf6cf616647a28df0e167e1723fb42f71b6d5b',
  report:'a7ea6503196468c29abec81e43fdc80dea322ba6ab7dc717b866028363a45ce9'
};

const prior={
  ...v11,id:'ce685ab3-6d40-43ef-8d70-f63464aee21f',edition:14,previous:v13.id,previousDisplays:[v13,v12,v11],
  hash:'21ac32f62fbb7a8988891c786f3de6ba013814a93e6706edb807dfbfee712b48',
  sourceHash:'11ba5c40a06377a41585de39d52470543da11ef1129b6473dfb8bbbd64b14cfe',
  report:'0d89d78e110cad114c4461994497bb95da350acd3f77b51ffd59cee07c803a51'
};
const reviewed={
  id:'97b48d72-eee0-41f7-ae3e-359fd95a6b88',title:'Sets',edition:15,
  axioms:7,theorems:160,
  source:'PENDING_SOURCE',
  report:'PENDING_REPORT'
};

export function checkSetsStatements(before,after){
  const statements=m=>publicationStatements(m.body,m.imports,m.displays,m.ancestors);
  assert.deepEqual(statements(after),statements(before),
    'The declarations, names, public statements and citation numbers must match Sets v14.');
}

export async function setsSource(tmp){
  const {id,title,edition}=reviewed;
  const folder=new URL('../../Theories/Sets/',import.meta.url);
  const bytes=readFileSync(new URL('Sets.ada',folder)),raw=bytes.toString('utf8'),sourceHash=sha(bytes);
  const report=readFileSync(new URL('Sets.json',folder));
  assert(sourceHash===reviewed.source&&sha(raw)===sourceHash&&sha(report)===reviewed.report,
    'Sets.ada or its proof report differs from the reviewed v15 package. Check both files.');
  const {proofStats:stats,python,scan}=JSON.parse(report);
  assert(stats.kernel===kernel&&stats.version===version&&stats.sourceHash===sourceHash&&stats.complete===true&&
    stats.axioms===reviewed.axioms&&stats.theorems===reviewed.theorems&&stats.confirmed===stats.theorems,
    'Sets v15 requires a complete v65 report matching its reviewed axiom and theorem inventory.');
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
  for(const ref of [prior,...prior.previousDisplays]){
    const base='v'+ref.edition+'/Sets';
    const oldRaw=readFileSync(new URL(base+'.ada',folder),'utf8');
    const oldReport=readFileSync(new URL(base+'.json',folder));
    assert(sha(oldRaw)===ref.sourceHash&&sha(oldReport)===ref.report,'The archived '+base+' files have changed.');
    const old=await worker.validatePublication({},null,oldRaw,undefined,staged);
    assert(old.hash===ref.hash&&old.body!==m.body&&m.hash!==ref.hash,
      'Expected a changed manuscript and the original '+base+' fingerprint.');
    if(ref===prior){
      checkSetsStatements(old,m);
      assert.deepEqual(stats.stamps,JSON.parse(oldReport).proofStats.stamps,
        'The proof references differ from those in Sets v14.');
    }
  }
  assert(m.displays.writer==='leo'&&m.displays.applyCitationSettings===true&&
    m.displays.showSpecialisations===false&&m.displays.showPartNumbers===false,
    'Retain the compact citation settings of Sets v14.');
  assert(m.cover?.title===title&&m.cover.abstract?.trim()&&!m.extensions.length&&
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
  console.log('Checked Sets v15 · '+stats.axioms+' axioms · '+stats.confirmed+' proofs · '+
    archive.deductions+' deductions · '+scan.saturationBadge+' · Logical Principles v11 by extraction');
  return {id,title,edition,prior,extraction,raw,m,hash:m.hash,sourceHash,summary:m.cover.abstract.trim(),worker,
    n:stats.theorems,certified:{stats,python,scan,archiveDigest:archive.digest}};
}
