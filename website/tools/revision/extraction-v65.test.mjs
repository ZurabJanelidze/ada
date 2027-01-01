import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {validation} from '../standard-deploy.mjs';
import {importedPython} from '../../worker/python-imports.mjs';
import {pythonArchive} from '../../worker/python.mjs';
import {countFormulators,replayParent,validateReplay} from '../../worker/replay.mjs';

const cli=fileURLToPath(new URL('./certify-v65.mjs',import.meta.url));
const displays={writer:'leo',enabled:true,entries:[],groupedConjunction:true};
const intro='// @displays v1 '+JSON.stringify(displays)+'\n';
const theorem='Theorem (identity implication) A1.1. For any p, P(), we have P(p) ⇒ P(p).';
const proof='Let p, P() be arbitrary. \\+ Assume P(p). Conclude P(p). \\- We have shown P(p) ⇒ P(p). QED.';
const heading='Section (Inference).\nSubsection (Identity).\n';
const source={title:'Logical Principles',filename:'Logic.ada',publicationId:'logic_v11',
  alias:'LP',inherited:true,parents:[],displays,
  source:'Theory Logical Principles.\n'+heading+theorem+'\n'+proof};
const cite='Let p, P() be arbitrary. Conclude by LP.Theorem A1.1 with p, P(): P(p) ⇒ P(p). QED.';
const external='Extract from Theory LP.';
const manuscript=(items=[source],directive=external,step=cite)=>
  '// @imports '+JSON.stringify(items)+'\n'+intro+'Theory Sets.\n# Introductory comment.\n'+
    directive+'\n'+heading+theorem+'\n'+step;

function directory(t){
  const tmp=mkdtempSync(join(tmpdir(),'ada-root-extraction-'));
  t.after(()=>rmSync(tmp,{recursive:true,force:true}));
  return tmp;
}

test('certify the full pinned source, actual citation and independent receiving edition',async t=>{
  const tmp=directory(t),path=join(tmp,'Sets.ada'),output=join(tmp,'Sets.json');
  const run=(raw,...args)=>{
    writeFileSync(path,raw);
    return spawnSync(process.execPath,[cli,...args,path],{encoding:'utf8'});
  };
  const raw=manuscript();
  const checked=run(raw);
  assert.equal(checked.status,0,checked.stderr);
  assert.match(checked.stdout,/Cited 1 distinct/);
  const saved=readFileSync(output,'utf8'),{python,proofStats}=JSON.parse(saved);
  assert.equal(proofStats.confirmed,1);
  assert.deepEqual(python.bodies.map(replayParent),['common','common']);
  assert.match(python.bodies[0],/^common = ada\.argument\(\)\nimported_1 = ada\.argument\(common, /);
  assert.match(python.bodies[1],/^proof_0_1 = ada\.argument\(imported_1\)$/m);
  const again=run(raw,'--verify');
  assert.equal(again.status,0,again.stderr);
  const unused=run(manuscript([source],external,proof));
  assert.equal(unused.status,1);
  assert.match(unused.stderr,/No checked theorem cites/);
  assert.equal(readFileSync(output,'utf8'),saved);

  const worker=await validation(tmp);
  const pinned=await worker.validatePublication({},'',intro+source.source);
  const staged=new Map([[source.publicationId,{...pinned,id:source.publicationId}]]);
  const validate=text=>worker.validatePublication({},'',text,undefined,staged);
  const m=await validate(raw);
  assert.deepEqual(m.parents,[]);
  assert.deepEqual(m.extensions,[]);
  assert.deepEqual(m.extractions,[source.publicationId]);
  assert.deepEqual(m.ancestors,[source.publicationId]);
  assert.deepEqual((await validate(manuscript([source],'Extract from Theory Logical Principles.'))).extractions,m.extractions);
  const inherit=await validate(manuscript([source],'# '+external));
  assert.deepEqual(inherit.parents,[source.publicationId]);
  assert.deepEqual(inherit.extractions,[]);
  await assert.rejects(validate(manuscript([source],'Extract from Theory Wrong.')),/last published theory/);
  await assert.rejects(validate(manuscript([{...source,source:source.source+'\n# Changed.'}])),/published edition/);

  const chain=[{title:source.title,id:source.publicationId,version:'v11'}];
  const edition={title:'Sets',id:'sets_v11',version:'v11'};
  const files=data=>worker.editionFiles(null,m.ancestors,edition,data,proofStats,
    {adaProofs:[],extensions:[],extractions:m.extractions},{},chain);
  const {archive,proofStats:metadata}=await files(python);
  assert.deepEqual(JSON.parse(metadata).editionState.extractions,m.extractions);
  const ordinary="theory = ada.argument(imported_1, theme='theory', auto_declare=True)\ntheories = (theory,)";
  await assert.rejects(files({...python,bodies:[python.bodies[0],ordinary]}),/Python files/);
  const bytes=Buffer.from(archive.parts.join(''),'base64');
  const bodies=await importedPython(bytes,2,'65');
  assert.deepEqual(bodies.map(replayParent),['common','common']);
  const child='theory = ada.argument(imported_2,'+ordinary.split('imported_1,')[1];
  await pythonArchive([...chain,edition,{id:'child',title:'Child',version:'v1'}],
    {bodies:[...bodies,child],kernel:'65'},false,'65');
});

test('v65 accepts only an empty shared root and selectors on the preceding source',()=>{
  const options="theme='theory', auto_declare=True)";
  const first='common = ada.argument()\nimported_1 = ada.argument(common, '+options+
    "\nimported_1.assume('[P[]][a][P[a]]')";
  const second=['proof_0_1 = ada.argument(imported_1)',"proof_0_1.restate('[P[a]]')",'proof_0_1.end()',
    'theory = ada.argument(common, '+options,'theory.rewrite(ada.close(proof_0_1))',
    "theory.assume('[P[]]')",'theories = (theory,)'].join('\n');
  assert.equal(validateReplay(first,0,false,'65'),first);
  assert.equal(validateReplay(second,1,true,'65',replayParent(first)),second);
  assert.deepEqual(countFormulators([first,second],'65'),{formulators:1,theoremFormulators:0});
  const reject=(...args)=>assert.throws(()=>validateReplay(...args),/Invalid Python replay/);
  reject(first,0,false,'64');
  reject(first.replace('common = ada.argument()\n',''),0,false,'65');
  reject(first.replace('common, ',''),0,false,'65');
  reject(first+"\ncommon.assume('[P[a]]')",0,false,'65');
  reject(second,1,true,'65',0);
  reject(second,1,true,'64','common');
  reject(second.replace('imported_1','common'),1,true,'65','common');
  reject(second.replace('restate','assume'),1,true,'65','common');
  reject(second.replace('argument(common','argument(imported_1'),1,true,'65','common');
});

test('sibling extraction keeps the actual common parent across repeated sources',async t=>{
  const worker=await validation(directory(t));
  const staged=new Map(),items=[];
  const check=body=>worker.validatePublication({},'',
    '// @imports '+JSON.stringify(items)+'\n'+intro+body,undefined,staged);
  async function pin(alias,source){
    const m=await check(source);
    const id=alias.toLowerCase();
    staged.set(id,{id,hash:m.hash,ancestors:m.ancestors});
    items.push({alias,title:alias,filename:alias+'.ada',source,displays,inherited:true,
      publicationId:id,parents:items.map(x=>x.alias)});
    return m;
  }
  await pin('Shared','Theory Shared.');
  await pin('Source','Theory Source.\n'+heading+theorem+'\n'+proof);
  const a=await pin('Sibling','Theory Sibling.\nExtract from Theory Source.\n'+heading+theorem+'\n'+proof);
  assert.deepEqual(a.parents,['shared']);
  assert.deepEqual(a.extractions,['source']);
  const b=await check('Theory Next.\nExtract from Theory Sibling.');
  assert.deepEqual(b.parents,['shared']);
  assert.deepEqual(b.ancestors,['shared','source','sibling']);
  assert.deepEqual(b.extractions,['sibling']);
  assert.deepEqual((await check('Theory Child.')).parents,['sibling']);
});
