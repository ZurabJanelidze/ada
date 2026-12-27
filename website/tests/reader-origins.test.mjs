import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import checker from '../worker/checker.json' with {type:'json'};
import {publicationProofKeys,proofFingerprint} from '../worker/declarations.mjs';

const script=readFileSync(new URL('../public/assets/reader-origins.js',import.meta.url),'utf8');
const body=[
  'Theory 1 (Reader).','Formulators 1.1. P(), a.','Axiom 1.2. P(a).',
  'Theorem-Definition 1.3. Test(x) = P(x).','Introduce Test(x) = P(x). QED.',
  'Theorem 1.4. P(a).','Then P(a). QED.'
].join('\n');
const report={version:checker.version,provenance:'publisher',confirmed:2,theorems:2,stamps:['1.3','1.4']};
const item={version:'v22',strategy:'Direct proof',deductions:1,depthSum:1};

function source({imports=[],generated='---11',override={},recorded=item}={}) {
  const {context,keys}=publicationProofKeys(body,imports);
  const codes='---cc',edges=[],seal=proofFingerprint([context,keys,codes,edges]);
  const strategies=[{unit:4,...recorded}],strategySeal=proofFingerprint([seal,strategies]);
  const record={context,keys,codes,edges,seal,generated,originSeal:proofFingerprint([seal,generated]),
    strategies,strategySeal,...override};
  const packed=gzipSync(JSON.stringify(imports)).toString('base64');
  return '// @imports '+JSON.stringify({gzip:packed})+'\n// @cover v1 {"title":"Reader"}\n// @proofs v1 '+
    JSON.stringify(record)+'\n'+body;
}

async function recover(data) {
  let result;
  const self={postMessage:value=>result=structuredClone(value)};
  runInNewContext(script,{self,TextDecoder,atob,Response,DecompressionStream});
  await self.onmessage({data:{report,missing:report.stamps,...data}});
  return result;
}

test('browser reader restores only missing methods on credited stamps, including compressed imports',async()=>{
  const imports=[{alias:'T',source:'Theory 2 (Earlier).\nAxiom 2.1. P(a).',publicationId:'published',title:'Earlier'}];
  const raw=source({imports});
  assert.deepEqual(await recover({raw,missing:['1.4']}),{adaStrategies:{'1.4':item}});
  assert.deepEqual(await recover({raw,missing:['1.3']}),{adaStrategies:{'1.3':{automatic:'naming'}}});
  assert.deepEqual(await recover({raw,missing:[]}),{adaStrategies:{}});
  assert.deepEqual(await recover({raw,missing:['1.4'],sameBodyAs:source()}),{adaStrategies:{'1.4':item}});
  assert.deepEqual(await recover({raw,missing:['1.4'],sameBodyAs:body+'\n# Different'}),{});
});

test('browser reader preserves Anna v4 strategies and advice from a signed proof',async()=>{
  const strategy='Structured premises under alternatives';
  const recorded={...item,strategy,tree:[{strategy,children:[]}],engine:'anna',engineVersion:4,
    milo:[['Specialising derived rules','Transport through local equations']]};
  const raw=source({recorded});
  assert.deepEqual(await recover({raw,missing:['1.4']}),{adaStrategies:{'1.4':recorded}});
});

test('browser reader keeps the recorded Iris version when recovering a compressed proof',async()=>{
  const strategy='Compressed logical expressions';
  for(const engineVersion of [1,2]){
    const recorded={...item,strategy,tree:[{strategy,children:[]}],engine:'iris',engineVersion};
    const raw=source({recorded});
    assert.deepEqual(await recover({raw,missing:['1.4']}),{adaStrategies:{'1.4':recorded}});
  }
});

test('browser reader restores Tess v1 credit for joint specialisation',async()=>{
  const strategy='Joint specialisation';
  const recorded={...item,strategy,tree:[{strategy,children:[]}],engine:'tess',engineVersion:1};
  const raw=source({recorded});
  assert.deepEqual(await recover({raw,missing:['1.4']}),{adaStrategies:{'1.4':recorded}});
  assert.deepEqual(await recover({raw:raw.replace('"tess"','"jake"'),missing:['1.4']}),{adaStrategies:{}});
});

test('browser reader needs explicit permission to reconstruct partial credit',async()=>{
  const raw=source({generated:'---01'}),missing=[];
  assert.deepEqual(await recover({raw,missing}),{adaStrategies:{}});
  assert.deepEqual(await recover({raw,missing,recoverProofOrigins:true}),{
    adaProofs:['1.4'],adaStrategies:{'1.4':item}});
  assert.deepEqual(await recover({raw:source({override:{originSeal:'invalid'}}),missing,recoverProofOrigins:true}),{
    adaProofs:[],adaStrategies:{}});
});

test('an earlier checker still allows sealed search logs and authorised origin recovery',async()=>{
  const raw=source(),earlier={...report,version:'a'.repeat(64)};
  assert.deepEqual(await recover({raw,report:earlier,missing:['1.4']}),{adaStrategies:{'1.4':item}});
  const recovered=await recover({raw,report:{...earlier,provenance:'library',complete:true},recoverProofOrigins:true});
  assert.deepEqual(recovered.adaProofs,report.stamps);
  assert.deepEqual(recovered.adaStrategies['1.4'],item);
});

test('malformed reports, reordered claims, changed commands and bad strategy seals fail closed',async()=>{
  const raw=source();
  for(const change of [{version:'old'},{complete:false},{confirmed:1},{provenance:'library'},
    {stamps:['1.4','1.3']},{stamps:['1.4','1.4']}]){
    const result=await recover({raw,report:{...report,...change},recoverProofOrigins:true});
    assert.equal(result.adaProofs?.length||0,0);
    assert.equal(Object.keys(result.adaStrategies||{}).length,0);
  }
  for(const changed of [source({override:{strategySeal:'bad'}}),raw.replace('Then P(a)','Then Q(a)'),'// @proofs v1 {\n'+body])
    assert.equal((await recover({raw:changed})).adaStrategies?.['1.4'],undefined);
});
