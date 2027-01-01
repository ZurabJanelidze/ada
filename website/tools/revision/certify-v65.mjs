// Check a standalone edition against the installed publication build.
// node tools/revision/certify-v65.mjs [--verify] /path/to/Principles.ada
// The adjacent .json is a release input. Never rewrite the manuscript or
// award proof credits here. --verify reruns the checks and compares the file.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {validation} from '../standard-deploy.mjs';
import {publicationProofKeys} from '../../worker/declarations.mjs';
import {countFormulators} from '../../worker/replay.mjs';
import {inspect,kernel,publish,read,replay,sha,version} from './certify-runtime.mjs?kernel=65';

const args=process.argv.slice(2);
const verify=args[0]==='--verify';
if(verify)args.shift();
assert.ok(args.length===1&&args[0].endsWith('.ada'),
  'Usage: node tools/revision/certify-v65.mjs [--verify] MANUSCRIPT.ada');
const input=resolve(args[0]),output=input.slice(0,-4)+'.json';
const tmp=mkdtempSync(join(tmpdir(),'ada-certify-v65-'));

async function certify(){
  const bytes=readFileSync(input),raw=bytes.toString('utf8'),sourceHash=sha(bytes);
  assert.equal(sha(raw),sourceHash,'Invalid UTF-8 manuscript.');
  const worker=await validation(tmp);
  const manuscript=await worker.savedManuscript(raw);
  const {imports,body,displays}=manuscript;
  assert.equal(imports.length,0,'This command checks standalone editions only.');
  const model=await read(raw,manuscript);
  const plan=publicationProofKeys(body,imports,displays,true,kernel);
  const stamps=Array.from(model.verification.claims,c=>c.stamp);
  assert.deepEqual(plan.claims.map(c=>c.stamp),stamps,'Worker declaration inventory differs.');
  assert.equal(plan.keys.length,model.verification.units.length);
  console.log('Checking',stamps.length,'claims with kernel v'+kernel,'and search disabled.');
  // Both readers need their own fresh proof state. Wait for both before
  // removing the temporary files, including on a failed check.
  const checks=await Promise.allSettled([publish(tmp,model),inspect(tmp,model)]);
  for(const result of checks)if(result.status==='rejected')throw result.reason;
  const [report,scan]=checks.map(r=>r.value);
  const {python,complete,confirmed}=report;
  assert.equal(python.kernel,kernel);
  assert.equal(python.bodies.length,1);
  const proofStats={version,kernel,sourceHash,...model.counts,complete,confirmed,stamps,
    ...countFormulators(python.bodies,kernel)};
  await worker.publicationProofs(proofStats,raw,body,imports,new Map());
  const structure=worker.draftStructure(raw,scan);
  assert.ok(structure&&!structure.includes('?'),'Incomplete structure report.');
  const deductions=await replay(tmp,python);
  console.log('Confirmed',confirmed,'claims. Replayed',deductions,'deductions. Grade',scan.saturationBadge);
  assert.equal(sha(readFileSync(input)),sourceHash,'The manuscript changed during certification.');
  return {proofStats,python,scan};
}

try{
  const contents=JSON.stringify(await certify());
  if(verify){
    assert.ok(JSON.stringify(JSON.parse(readFileSync(output,'utf8')))===contents,
      'The saved report differs from the current verification. Regenerate '+output);
    console.log('Verified',output);
  }else{
    const stage=output+'.'+process.pid+'.tmp';
    writeFileSync(stage,contents,{flag:'wx'});
    renameSync(stage,output);
    console.log('Wrote',output);
  }
}finally{
  rmSync(tmp,{recursive:true,force:true});
}
