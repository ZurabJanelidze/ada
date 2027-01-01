// Check an independent edition against the installed publication build.
// A single pinned extraction source is checked in full, without a cache.
// The release validator separately matches its identity to the catalogue.
// node tools/revision/certify-v65.mjs [--verify] /path/to/Principles.ada
// The adjacent .json is a release input. Never rewrite the manuscript or
// award proof credits here. --verify reruns the checks and compares the file.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {validation} from '../standard-deploy.mjs';
import {publicationProofKeys} from '../../worker/declarations.mjs';
import {countFormulators,replayParent} from '../../worker/replay.mjs';
import {premiseMarker} from '../../worker/python-imports.mjs';
import {inspect,kernel,publish,read,replay,sha,version} from './certify-runtime.mjs?kernel=65';

const args=process.argv.slice(2);
const verify=args[0]==='--verify';
if(verify)args.shift();
assert.ok(args.length===1&&args[0].endsWith('.ada'),
  'Usage: node tools/revision/certify-v65.mjs [--verify] MANUSCRIPT.ada');
const input=resolve(args[0]),output=input.slice(0,-4)+'.json';
const tmp=mkdtempSync(join(tmpdir(),'ada-certify-v65-'));

function checkExtraction(model,python) {
  const [source]=model.verification.imports;
  const first=model.verification.lines.filter(s=>s.trim()&&!/^\s*(?:#|\/\/)/.test(s));
  assert.equal(first[1],'Extract from Theory '+source.alias,'The source must be used by extraction.');
  assert.ok(python.bodies.every(b=>replayParent(b)==='common'),
    'Both theories must be checked under the same empty parent.');
  assert.ok(!python.bodies[0].includes('\n'+premiseMarker+'\n'),'The source proofs must be replayed.');
  // The engine emits selectors for *all* available theorems. Require a
  // reference in a confirmed local proof as well as a checked selector.
  const {response:{rows}}=JSON.parse(readFileSync(join(tmp,'response.json'),'utf8'));
  const theorems=new Set(source.numbers.flatMap((n,i)=>
    /^Theorem\b/i.test(source.lines[i])?[source.alias+'.'+n]:[]));
  const used=new Set(), units=new Map(model.verification.units.map(u=>[u.stamp,u]));
  for (const {at,stamp} of model.verification.claims) {
    const row=rows[at];
    const traced=new Set((row.inheritedUses??row.uses??[]).map(key=>String(key).replace(/^@/,'')));
    // An independently proved identity can coincide with a visible source
    // fact. Match the trace to a citation in this proof's parsed commands.
    for (const k of units.get(stamp)?.at??[]) {
      const line=model.verification.lines[k];
      if (/^\s*(?:#|\/\/)/.test(line)) continue;
      for (const [,key] of line.matchAll(/@([a-z_]\w*\.\d+(?:\.\d+)*)/gi))
        if (theorems.has(key)&&traced.has(key)) used.add(key);
    }
  }
  assert.ok(used.size,'No checked theorem cites a theorem extracted from '+source.alias+'.');
  console.log('Cited',used.size,'distinct theorems extracted from',source.title);
}

async function certify(){
  const bytes=readFileSync(input),raw=bytes.toString('utf8'),sourceHash=sha(bytes);
  assert.equal(sha(raw),sourceHash,'Invalid UTF-8 manuscript.');
  const worker=await validation(tmp);
  const manuscript=await worker.savedManuscript(raw);
  const {imports,body,displays}=manuscript;
  const [source]=imports;
  assert.ok(!imports.length || (imports.length===1 && source?.inherited===true &&
    !source.branch && !source.python && !source.useBoolean &&
    typeof source.publicationId==='string' && /^[a-z0-9_-]{1,64}$/.test(source.publicationId) &&
    typeof source.alias==='string' && /^[a-z_]\w*$/i.test(source.alias) &&
    Array.isArray(source.parents??[]) && !source.parents?.length),
    'Use an independent theory with at most one pinned extraction source.');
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
  assert.equal(python.bodies.length,imports.length+1);
  if(imports.length)checkExtraction(model,python);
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
