// Offline recertification of the trusted catalogue revision. Run from the Lab:
// node tools/revision/certify.mjs INPUT.ada OUTPUT_DIR [ORIGINAL.ada] [CHANGES.json|-] [MAP.json|-] [REMOVED.json]
// Set ADA_VERIFY_AUTOMATIC=1 to replay the archived conversion records.
// Prefix --audit-origins to compare proof identities only. Writes nothing.
// Changes are trusted whole-proof search logs. A claim, its proof text and
// its strategy must agree before any new generation credit is written.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {basename,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {isDeepStrictEqual as same} from 'node:util';
import {validation} from '../standard-deploy.mjs';
import {publicationProofKeys,proofFingerprint as fingerprint} from '../../worker/declarations.mjs';
import {generatedProofStamps,proofStrategies} from '../../worker/proof-origins.mjs';
import {packStructure,readStructure} from '../../worker/structure.mjs';
import {countFormulators} from '../../worker/replay.mjs';
import {sha,get,read,publish,inspect,replay,runPython,version} from './certify-runtime.mjs';

const audit=process.argv[2]==='--audit-origins';
const [input,destination,original=input,logFile,mapFile,removedFile]=process.argv.slice(audit?3:2);
assert.ok(input?.endsWith('.ada')&&destination,
  'Usage: node tools/revision/certify.mjs INPUT.ada OUTPUT_DIR [ORIGINAL.ada] [CHANGES.json|-] [MAP.json|-] [REMOVED.json]');
const title=basename(input,'.ada');
const out=resolve(destination);
const target=join(out,title);
assert.ok(resolve(input)!==target+'.ada'&&resolve(original)!==target+'.ada','Choose a separate output directory.');
const load=path=>JSON.parse(get(path));
const removed=removedFile&&removedFile!=='-'?load(removedFile):[];
assert.ok(Array.isArray(removed)&&new Set(removed).size===removed.length&&
  removed.every(s=>/^\d+\.\d+$/.test(s)),'Expected distinct local theorem numbers in REMOVED.json.');
const changes=(logFile&&logFile!=='-'?load(logFile):[]).filter(c=>!removed.includes(c.stamp));
const mapping=mapFile&&mapFile!=='-'?load(mapFile):{};
assert.ok(Array.isArray(changes));
assert.ok(new Set(changes.map(r=>r.stamp)).size===changes.length,'Duplicate proof change.');
assert.ok(Object.entries(mapping).every(([k,v])=>typeof v==='string'&&v&&k&&
   k.split('[]').length===v.split('[]').length),'A notation change altered the number of slots.');
const log=(...args)=>console.log(title,Math.round(process.uptime())+'s',...args);
const tmp=mkdtempSync(join(tmpdir(),'ada-certify-'));

function proofRows(model,unit){
  const {verification:plan,physical,rows}=model;
  const claim=plan.claims.find(c=>c.stamp===plan.units[unit].stamp);
  return physical[unit].filter(i=>i!==claim.index).map(i=>rows[i].line).join('\n');
}
function recipes(model,unit,replayLines){
  const {units,numbers}=model.verification;
  return Array.from(units[unit].at,k=>replayLines?.[numbers[k]]??null);
}

// Stamps belong to a particular theory. Only local removals affect this
// inventory. The original stamps remain the keys in whole-proof search logs.
function shifted(stamp){
  const [chapter,position]=stamp.split('.').map(Number);
  const offset=removed.filter(label=>{
    const [c,n]=label.split('.').map(Number);
    return c===chapter&&n<position;
  }).length;
  return chapter+'.'+(position-offset);
}

async function attribution(before,prior,after,model,plan,checked,oldRaw,scan){
  const oldStamps=Array.from(prior.verification.claims,c=>c.stamp);
  for(const stamp of removed)assert.ok(oldStamps.includes(stamp),'Unknown removed theorem '+stamp);
  assert.deepEqual(oldStamps.filter(s=>!removed.includes(s)).map(shifted),checked.stamps,
    'The revised inventory does not match the declared removals.');
  const originalReport={...prior.counts,complete:true,confirmed:oldStamps.length,stamps:oldStamps};
  const oldCredits=generatedProofStamps(before,originalReport);
  const methods=proofStrategies(before,originalReport,oldCredits);
  // Historical conversions change the proof commands, so the old seals
  // alone cannot establish continuity. Replay the conversion on the exact
  // original edition. Still require matching commands and replay lines
  // after renumbering. Do not copy an obsolete engine strategy or cost.
  const knownSet=new Set(oldCredits);
  if(process.env.ADA_VERIFY_AUTOMATIC==='1'){
    const history=JSON.parse(await runPython(tmp,'automatic.py'))[title];
    if(history){
      assert.equal(history.oldSourceHash,sha(oldRaw),'Wrong input for historical proof credits.');
      assert.deepEqual(new Set(Object.keys(history.proofs)),new Set(history.stamps));
      for(const stamp of history.stamps){
        assert.ok(oldStamps.includes(stamp)&&!knownSet.has(stamp),'Unknown or duplicate historical credit '+stamp);
        knownSet.add(stamp);
      }
      log('verified automatic transformations',history.stamps.length);
    }
  }
  const known=oldStamps.filter(s=>knownSet.has(s)&&!removed.includes(s));
  const oldIndex=new Map(Array.from(prior.verification.units,(u,i)=>[u.stamp,i]));
  const currentIndex=new Map(plan.claims.map(c=>[c.stamp,c.unit]));
  const erase=new Set(removed.flatMap(stamp=>prior.physical[oldIndex.get(stamp)]));
  const lines=before.body.split('\n');
  if(removed.length)assert.equal(lines.length,prior.rows.length,'Removed proofs require original physical line numbering.');
  const source={body:lines.filter((_,i)=>!erase.has(i)).join('\n'),removed,
    alignInputs:process.env.ADA_ALIGN_PROOF_INPUTS==='1',
    replay:before.proofs?.replayLines||{},changes:changes.map(c=>c.newProof)};
  const transformed=mapFile||removed.length||source.alignInputs?
    JSON.parse(await runPython(tmp,'certify.py',['rewrite'],JSON.stringify({...source,mapping}))):source;
  const eligible=known.filter(stamp=>same(
    recipes(prior,oldIndex.get(stamp),transformed.replay),
    recipes(model,currentIndex.get(shifted(stamp)),after.proofs?.replayLines))).map(shifted);
  const strategies=Object.fromEntries(known.filter(s=>methods[s]).map(s=>[shifted(s),methods[s]]));
  const previous={...before,body:transformed.body,displays:after.displays,imports:after.imports};
  // The Worker compares normalised proof commands and citation targets.
  // Never infer authorship from a successful check or the mark on a parent.
  const retained={};
  const credits=new Set(generatedProofStamps({...after,proofs:null},checked,
    {manuscript:previous,stamps:eligible,strategies},retained));
  if(removed.length){
    // Equal counts alone cannot show that the intended helper was removed.
    // Compare the remaining statements in order after notation and renumbering.
    const expected=publicationProofKeys(previous.body,previous.imports,previous.displays,true);
    assert.deepEqual(plan.claims.map(c=>[c.stamp,plan.claimKeys[c.unit]]),
      expected.claims.map(c=>[c.stamp,expected.claimKeys[c.unit]]),
      'The surviving statements do not match the declared removals.');
  }
  const counted=new Set();
  for(const [index,change] of changes.entries()){
    const {strategy}=change,stamp=shifted(change.stamp),unit=currentIndex.get(stamp),old=oldIndex.get(change.stamp);
    assert.ok(unit!=null&&old!=null&&plan.identities[unit],stamp+' has no complete proof.');
    assert.equal(change.unit,old,stamp+' original search unit differs.');
    assert.equal(proofRows(prior,old),change.oldProof,stamp+' old proof differs.');
    assert.equal(proofRows(model,unit),transformed.changes[index],stamp+' search proof differs.');
    assert.ok(strategy?.strategy&&!Object.hasOwn(strategy,'unit'),stamp+' needs a valid engine record.');
    assert.deepEqual([strategy.deductions,strategy.depthSum],change.after.slice(0,2),stamp+' search cost differs.');
    const originalCount=change.before[0],direct=strategy.deductions;
    assert.ok(Number.isSafeInteger(originalCount)&&originalCount>=0&&Number.isSafeInteger(direct)&&direct>=0);
    if(change.constantReplacements){
      // A separately requested change of restriction may tie the old
      // deduction count. Never count it as a shortening. Check the actual
      // recorded inputs, including every nested step, before certification.
      assert.equal(direct,originalCount,'Expected an equal-length replacement.');
      const rows=model.physical[unit].filter(i=>i!==model.verification.claims.find(c=>c.stamp===stamp).index);
      assert.ok(rows.length,'No proof lines in replacement.');
      if(scan)assert.ok(rows.every(i=>scan.structureLines[i]?.saturationBadge==='S0I0'),
        stamp+' does not satisfy the requested S0 bound.');
    }else if(direct>=originalCount){
      // A longer direct proof can still save deductions if it eliminates
      // a separately proved helper. Use its original, sealed cost only once.
      const helper=change.excluded,previous=methods[change.stamp],saved=methods[helper];
      assert.ok(helper&&removed.includes(helper)&&!counted.has(helper),
        change.stamp+' is not shorter and has no distinct removed helper.');
      assert.ok(saved?.strategy&&previous?.strategy&&previous.deductions===originalCount,
        change.stamp+' needs the original recorded costs for both proofs.');
      const {units,numbers}=prior.verification;
      const helperNumber=String(numbers[units[oldIndex.get(helper)].at[0]]);
      assert.ok(units[old].refs.includes(helperNumber),change.stamp+' did not cite '+helper);
      const saving=originalCount+saved.deductions-direct;
      assert.ok(saving>0,change.stamp+' did not save deductions after removing '+helper);
      counted.add(helper);
      log('replacing',helper,'and',change.stamp,'with',stamp,'saves',saving,'deductions');
    }
    assert.ok(!recipes(model,unit,after.proofs?.replayLines).some(Boolean),stamp+' retained a previous replay.');
    credits.add(stamp);
    retained[stamp]=strategy;
  }
  const lost=known.filter(stamp=>!credits.has(shifted(stamp)));
  log('originally credited',known.length,'new searches',changes.length,'retained or new',credits.size,
      'methods',Object.keys(retained).length,...(lost.length?['lost',lost.length,lost.slice(0,10).join(' ')]:[]));
  return {credits,retained};
}

function proofHeader(plan,report,model,manuscript,imports,credit){
  const {context,keys,claims,identities,claimKeys}=plan;
  const graph=keys.map(()=>new Set());
  const byStamp=new Map(Array.from(model.verification.units,(unit,i)=>[unit.stamp,i]));
  for(const [stamp,parents] of Object.entries(report.prerequisites)){
    assert.ok(byStamp.has(stamp));
    for(const parent of parents)graph[byStamp.get(parent)].add(byStamp.get(stamp));
  }
  const edges=graph.flatMap((set,i)=>set.size?[[i,...set]]:[]);
  const states=keys.map(()=>'-'),generated=keys.map(()=>'-'),originProofs=[],methods=[];
  for(const {stamp,unit} of claims){
    assert.equal(byStamp.get(stamp),unit);
    states[unit]='c';
    generated[unit]=credit.credits.has(stamp)?'1':'0';
    if(generated[unit]==='1'){
      originProofs.push([unit,identities[unit],claimKeys[unit]]);
      if(credit.retained[stamp]?.strategy)methods.push({unit,...credit.retained[stamp]});
    }
  }
  const codes=states.join(''),seal=fingerprint([context,keys,codes,edges]);
  const record={context,keys,codes,edges,seal,checkContext:fingerprint(['ADA60.1',seal]),
    generated:generated.join('')};
  record.originSeal=fingerprint([seal,record.generated]);
  record.originProofs=originProofs;
  record.originProofSeal=fingerprint([record.originSeal,originProofs]);
  if(methods.length){
    record.strategies=methods;
    record.strategySeal=fingerprint([seal,methods]);
  }
  if(manuscript.proofs?.replayLines)record.replayLines=manuscript.proofs.replayLines;
  if(imports)record.importSeal=fingerprint(['ADA53.1/imports',imports,seal]);
  return record;
}

async function main(){
  const worker=await validation(tmp);
  const raw=get(input),oldRaw=original===input?raw:get(original);
  const after=await worker.savedManuscript(raw);
  const model=await read(raw,after);
  const stamps=Array.from(model.verification.claims,c=>c.stamp);
  const inventory={...model.counts,complete:true,confirmed:stamps.length,stamps};
  const before=oldRaw===raw?after:await worker.savedManuscript(oldRaw);
  const prior=oldRaw===raw?model:await read(oldRaw,before);
  assert.equal(prior.counts.axioms,inventory.axioms,'Changed axiom count.');
  const plan=publicationProofKeys(after.body,after.imports,after.displays,true);
  assert.deepEqual(plan.claims.map(c=>c.stamp),stamps,'Worker claims differ.');
  assert.equal(plan.keys.length,model.verification.units.length);
  if(audit){
    await attribution(before,prior,after,model,plan,inventory,oldRaw);
    log('origin comparison only, no certificate written');
    return;
  }
  log('v60 checking',model.counts.theorems,'claims with',after.imports.length,'imports');
  // The two checks share a private directory. Wait for both, including
  // diagnostics, before cleaning up after a failed manuscript.
  const checks=await Promise.allSettled([publish(tmp,model),inspect(tmp,model)]);
  const errors=checks.filter(r=>r.status==='rejected').map(r=>r.reason);
  if(errors.length)throw new AggregateError(errors,'Failed v60 checks for '+title);
  const [report,scan]=checks.map(r=>r.value);
  const {confirmed,python}=report;
  const checked={...model.counts,complete:report.complete,confirmed,stamps:Array.from(report.stamps)};
  assert.deepEqual(checked,inventory,'The actual checker report must cover every claim.');
  log('checked',confirmed,'badge',scan.saturationBadge,'replaying Python');
  const deductions=await replay(tmp,python);
  const credit=await attribution(before,prior,after,model,plan,checked,oldRaw,scan);
  const {offset,imports}=worker.fileHeaders(raw);
  const record=proofHeader(plan,report,model,after,imports,credit);
  const header=JSON.stringify(record).replace(/[\u0085\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  const prefix=raw.slice(0,offset).replace(/\/\/ @proofs v1 [^\n]*\n$/,'');
  const finalRaw=prefix+'// @proofs v1 '+header+'\n'+raw.slice(offset);
  assert.ok(Buffer.byteLength(finalRaw)<=1800000,'Too large for the Lab: '+Buffer.byteLength(finalRaw)+' bytes.');
  const fresh=await worker.savedManuscript(finalRaw);
  assert.deepEqual(fresh,{...after,proofs:record},'Unexpected manuscript change.');
  const next=await read(finalRaw,fresh);
  assert.equal(sha(JSON.stringify(next.verification)),sha(JSON.stringify(model.verification)),
    'Rewritten header changed the verification plan.');
  assert.equal(sha(JSON.stringify(next.layout)),sha(JSON.stringify(model.layout)));
  const approved=generatedProofStamps(fresh,checked);
  assert.deepEqual(approved,stamps.filter(s=>credit.credits.has(s)),'Unverified generation credit.');
  const strategies=proofStrategies(fresh,checked,approved);
  for(const item of record.strategies||[]){
    const {unit,...method}=item;
    const stamp=model.verification.units[unit].stamp;
    assert.deepEqual(strategies[stamp],method,'Invalid strategy record for '+stamp);
  }
  scan.adaGenerated=confirmed>0&&confirmed===approved.length;
  const structureLines=packStructure(scan,fresh.body.split('\n').length);
  assert.ok(structureLines&&!structureLines.includes('?'),'Incomplete badge coverage.');
  assert.ok(worker.draftStructure(finalRaw,readStructure({structure_lines:structureLines}))===structureLines,
    'The Worker rejected the structure report.');
  const proofStats={version,kernel:'60',sourceHash:sha(finalRaw),...checked,...countFormulators(python.bodies)};
  await worker.publicationProofs(proofStats,finalRaw,fresh.body,fresh.imports,new Map());
  mkdirSync(out,{recursive:true});
  for(const [suffix,value] of [['.ada',finalRaw],['.json',JSON.stringify({proofStats,structureLines,python})]]){
    const path=target+suffix;
    writeFileSync(path+'.'+process.pid+'.tmp',value);
    renameSync(path+'.'+process.pid+'.tmp',path);
  }
  log('certified',confirmed,'theorems,',deductions,'deductions,',approved.length,'credits,',
      record.strategies?.length||0,'strategy records,',Buffer.byteLength(finalRaw),'bytes',structureLines.split('|').at(-1));
}
try{await main()}finally{rmSync(tmp,{recursive:true,force:true})}
