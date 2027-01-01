import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkerVersion} from '../worker/checker-versions.mjs';
import {manuscriptDeclarations,structureShape} from '../worker/declarations.mjs';
import {inspect,publish,read,replay,sha} from '../tools/revision/certify-runtime.mjs';

const cli=fileURLToPath(new URL('../tools/revision/certify-v65.mjs',import.meta.url));
const displays={writer:'leo',enabled:true,entries:[],groupedConjunction:true};
const body=['Theory (Logic).','Section (Inferences).','Subsection (Conjunction).',
  'Theorem (first projection) A1.1. For any R(), S(), a, we have (R(a) ∧ S(a)) ⇒ R(a).',
  'Let R(), S(), a be arbitrary. \\+ [1.1.2] Assume R(a) ∧ S(a). Conclude by [1.1.2]: R(a) and S(a). Conclude R(a). \\- QED.'
].join('\n');

function directory(t){
  const dir=mkdtempSync(join(tmpdir(),'ada-certify-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('a Leo closing marker before QED is complete only in its manuscript grammar',()=>{
  for(const settings of [undefined,displays]){
    const expected=settings!==displays;
    assert.equal(manuscriptDeclarations(body,[],undefined,settings).unfinished,expected);
    assert.equal(structureShape(body,settings).incomplete,expected);
  }
  const open=body.replace('QED.','');
  assert.ok(manuscriptDeclarations(open,[],undefined,displays).unfinished);
  assert.ok(structureShape(open,displays).incomplete);
});

test('a v65 report binds the structured source, Python replay and badge scan to one revision',t=>{
  const dir=directory(t),path=join(dir,'Logic.ada'),sidecar=join(dir,'Logic.json');
  const raw='// @displays v1 '+JSON.stringify(displays)+'\n'+body;
  const run=(...args)=>spawnSync(process.execPath,[cli,...args,path],{encoding:'utf8'});
  writeFileSync(path,raw.replace('QED.',''));
  assert.equal(run().status,1);
  assert.ok(!existsSync(sidecar));
  writeFileSync(path,raw);
  const result=run();
  assert.equal(result.status,0,result.stderr);
  const saved=readFileSync(sidecar,'utf8'),{proofStats,python,scan}=JSON.parse(saved);
  assert.equal(proofStats.sourceHash,sha(raw));
  assert.equal(proofStats.version,checkerVersion('65'));
  assert.deepEqual(proofStats.stamps,['1.1']);
  assert.equal(proofStats.confirmed,1);
  assert.equal(proofStats.complete,true);
  assert.equal(proofStats.kernel,'65');
  assert.equal(python.kernel,'65');
  assert.equal(scan.saturationKernel,'65');
  const verified=run('--verify');
  assert.equal(verified.status,0,verified.stderr);
  assert.equal(readFileSync(path,'utf8'),raw);
  writeFileSync(path,raw+'\n# Revised text.');
  const stale=run('--verify');
  assert.equal(stale.status,1);
  assert.match(stale.stderr,/saved report differs/);
  assert.equal(readFileSync(sidecar,'utf8'),saved);
});

test('the legacy certification entry point still checks and replays v60 editions',async t=>{
  const dir=directory(t);
  const raw=['Theory 1 (Legacy).','Axiom 1.1. For any R(), a, if R(a) then R(a).',
    'Theorem 1.2. For any R(), a, we have R(a) ⇒ R(a).',
    'Let R(), a be arbitrary. Conclude by specialising Axiom 1.1 with R(), a: R(a) ⇒ R(a). QED.'
  ].join('\n');
  const model=await read(raw,{imports:[]});
  const report=await publish(dir,model);
  assert.equal(report.kernel,'60');
  assert.equal(report.confirmed,1);
  assert.equal((await inspect(dir,model)).saturationKernel,'60');
  assert.match(report.python.bodies[0],/p1 = ada\.argument\(proof_4_1_0, auto_declare=False\)/);
  assert.equal(await replay(dir,report.python),1);
});
