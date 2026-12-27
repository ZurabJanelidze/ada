// One explicit, offline-checked conversion of the 27 Dec 2026 catalogue.
// Run only through deploy.sh --standard-specialisations. The caller supplies
// the authenticated Wrangler connection. No draft or account rows are read.
import {createHash,randomUUID} from 'node:crypto';
import {appendFileSync,cpSync,readFileSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as same} from 'node:util';
import {DatabaseSync} from 'node:sqlite';
import {publicationStatements,publicationProofKeys,proofFingerprint} from '../worker/declarations.mjs';
import {readStructure} from '../worker/structure.mjs';
import {checkerVersion} from '../worker/checker-versions.mjs';
import {generatedField,generatedProofStamps,proofStrategies} from '../worker/proof-origins.mjs';
import {archiveBytes,archiveFormat} from '../worker/python.mjs';

const prior='3aa00fd3-5745-4237-8eeb-5d389631db88';
const current='ecd1ba48-5cc1-45e8-adf8-9828c0c1cda9';
const owner='zurabjanelidze';
const titles=[
  [current,'Principles','v8',185],
  ['95d59bfa-1312-43ba-8ff4-fd259ee584a2','Sets','v9',166],
  ['62f8f2ce-c07a-4de6-bff5-1b62ca6e7a0d','Relations','v5',181],
  ['8c9f891f-b1d9-427d-8dd9-b7d3431ff881','Functions','v5',169],
  ['5d9d15b3-77fa-4efd-84c1-8dfabf27f235','Posets','v1',242],
  ['1294aae9-b541-4490-9ea2-db719734cc9d','Ordinals','v5',81],
  ['e4b9130d-e8bc-45dc-9893-60347515af20','Ordinal Arithmetic','v2',187],
  ['3ec26df4-6d4b-49b0-a52f-ceafd0d3ab75','Cardinals','v2',366],
  ['cb37f7cf-d638-4a69-88d1-8b7eb2a72071','Peano Arithmetic','v3',350],
  ['a5240afe-ae35-4ec6-b256-c14b478d126d','Abstract Ordinals','v3',138],
  ['135e1d95-07e8-47ab-ad34-7735f74e02ee','Arguments in Saturated ADA','v2',36]
];
const sha=s=>createHash('sha256').update(s).digest('hex');
function check(ok,why){if(!ok)throw Error(why)}
export function readBundle(directory){
  return titles.map(([id,title,version,count])=>{
    const item=JSON.parse(readFileSync(join(directory,id+'.json'),'utf8'));
    const {raw,python,proofStats:r,structureLines}=item;
    check(item.id===id&&item.author===owner&&item.title===title&&item.version===version,
      title+' does not match the expected edition.');
    check(Buffer.byteLength(raw)<=1800000&&r?.kernel==='57'&&r.version===checkerVersion('57')&&
      r.sourceHash===sha(raw)&&r.theorems===count&&r.confirmed===count&&r.complete===true&&raw.includes('// @proofs v1 ')&&
      /^S\|[S,-]+$/.test(structureLines),title+' needs a complete saturated v57 proof report.');
    check(python?.kernel==='57'&&python.boolean===false&&Array.isArray(python.bodies)&&
      python.bodies.every(s=>typeof s==='string'),
      title+' needs its checked standard Python replay.');
    return item;
  });
}

// Use precisely the shipped validation functions, without adding exports
// to the public Cloudflare Worker or running any incoming Python.
export async function validation(tmp){
  const copy=mkdtempSync(join(tmp,'validation-'));
  cpSync(new URL('../worker/',import.meta.url),copy,{recursive:true});
  const script=join(copy,'index.mjs');
  appendFileSync(script,'\nexport {savedManuscript,validatePublication,publicationProofs,compareEdition,editionFiles,draftStructure,effectiveCover,fileHeaders};\n');
  return import(pathToFileURL(script).href);
}

const latest="p.id=(SELECT q.id FROM publications q WHERE coalesce(q.series_id,q.draft_id)=coalesce(p.series_id,p.draft_id) ORDER BY q.edition DESC LIMIT 1)";
const sameSeries="EXISTS(SELECT 1 FROM publications a JOIN publications b ON coalesce(a.series_id,a.draft_id)=coalesce(b.series_id,b.draft_id) WHERE a.id='"+prior+"' AND b.id='"+current+"' AND a.edition=7 AND b.edition=8 AND a.author=b.author AND a.use_boolean=0)";
// All strings entering SQL as data are encoded. This also prevents line
// breaks and semicolons inside a manuscript from confusing the import parser.
const hex=s=>"CAST(X'"+Buffer.from(s).toString('hex')+"' AS TEXT)";
export function readEdition(select,id){
  const key=hex(id);
  const [rows,archives,parts,contexts]=select(
    "SELECT "+generatedField+",p.id,p.title,p.author,p.edition,p.revision,p.raw,p.summary,p.parents,p.ancestors,p.proof_stats,p.manuscript_hash,p.ada_source_hash,p.structure_lines,p.use_boolean,p.published_at,c.cover AS overlay,coalesce(c.revision,0) AS coverRevision FROM publications p LEFT JOIN publication_covers c ON c.publication_id=p.id WHERE p.id="+key+" AND "+latest+" AND "+sameSeries+";"+
    "SELECT * FROM publication_python WHERE publication_id="+key+";"+
    "SELECT * FROM publication_python_parts WHERE publication_id="+key+" ORDER BY part;"+
    "SELECT * FROM publication_contexts WHERE publication_id="+key+" ORDER BY part");
  check(rows?.length===1&&archives?.length===1&&Array.isArray(parts)&&Array.isArray(contexts),'Recheck the latest edition, its download and Principles history before updating.');
  return {...rows[0],archive:archives[0],parts,contexts};
}

function advance(ids){return ids.map(id=>id===prior?current:id)}
function history(old,hash,lineage){
  const previous=structuredClone(JSON.parse(old.proof_stats).editionState?.previousSources||[]);
  if(old.manuscript_hash!==hash||old.ancestors!==lineage){
    let item=previous.find(p=>same(p.ancestors,JSON.parse(old.ancestors)));
    if(!item)previous.push(item={ancestors:JSON.parse(old.ancestors),hashes:[]});
    if(!item.hashes.includes(old.manuscript_hash))item.hashes.push(old.manuscript_hash);
  }
  return previous;
}

// Resolve every inherited manuscript against the *new* catalogue before
// applying any changes in D1. Historical Principles v7 stays read-only.
export async function prepare(books,rows,worker,log=console.log){
  const local=new DatabaseSync(':memory:');
  const db={prepare:sql=>({bind:(...args)=>({all:()=>({results:local.prepare(sql).all(...args)}),
    first:()=>local.prepare(sql).get(...args)})})};
  try{
    local.exec('CREATE TABLE publications(id TEXT PRIMARY KEY,title TEXT,edition INTEGER,ancestors TEXT,manuscript_hash TEXT,proof_stats TEXT,use_boolean INTEGER,series_id TEXT,draft_id TEXT)');
    const put=local.prepare("INSERT INTO publications VALUES(?,?,?,?,?,NULL,0,?,NULL)");
    const snapshots=new Map();
    put.run(prior,'Principles',7,'[]','',current);
    for(const b of books){
      const manuscript=await worker.savedManuscript(b.raw);
      snapshots.set(b.id,{body:manuscript.body,replays:manuscript.proofs?.replayLines||{}});
      put.run(b.id,b.title,+b.version.slice(1),JSON.stringify(b.ancestors),sha(manuscript.body),b.id);
    }
    const plans=[];
    for(const b of books){
      const old=rows.find(row=>row.id===b.id), r=b.proofStats;
      const fail=message=>check(false,b.title+' '+message);
      if(!old||old.author!==owner||old.author!==b.author||old.use_boolean||'v'+old.edition!==b.version||
        (old.overlay?JSON.parse(old.overlay).title||old.title:old.title)!==b.title)
        fail('has changed edition or identity.');
      const before=await worker.savedManuscript(old.raw);
      const stats=JSON.parse(old.proof_stats);
      before.ancestors=JSON.parse(old.ancestors);
      const parents=JSON.parse(old.parents);
      const after=await worker.validatePublication({DB:db},null,b.raw);
      for(const [i,item] of after.imports.entries()){
        const source=snapshots.get(after.ancestors[i]);
        if(item.source!==source?.body||!same(item.replayLines||{},source.replays))
          fail('does not embed the checked source and replays of '+item.alias+'.');
      }
      const done=old.raw===b.raw&&stats.kernel===r.kernel&&stats.version===r.version&&
        old.structure_lines===b.structureLines&&old.archive.source_hash===r.sourceHash&&
        old.archive.checker_version===r.version&&old.archive.format===archiveFormat;
      const cover=worker.effectiveCover(worker.fileHeaders(old.raw),old);
      const incoming=worker.effectiveCover(worker.fileHeaders(b.raw),{...old,overlay:null});
      if(!same(before.displays,after.displays)||(!same(before.cover,after.cover)&&!same(cover,incoming)))
        fail('has changed display settings or cover.');
      if(sha(old.raw)!==stats.sourceHash||sha(before.body)!==old.manuscript_hash||
        (!done && b.expectedSourceHash!==stats.sourceHash && b.expectedManuscriptHash!==old.manuscript_hash)||
        (b.expectedCoverRevision!=null&&b.expectedCoverRevision!==old.coverRevision))
        fail('changed after the conversion. Prepare a fresh snapshot.');
      if(!done&&((b.expectedAncestors&&!same(before.ancestors,b.expectedAncestors))||
          (b.expectedParents&&!same(parents,b.expectedParents))))fail('changed its original dependency list.');
      if(!same(after.ancestors,b.ancestors)||!same(after.parents,b.parents)||
        !same(advance(before.ancestors),after.ancestors)||!same(advance(parents),after.parents))
        fail('has an unexpected change of ancestry.');
      const scans=new Map();
      const cmp=await worker.compareEdition(db,{...old,manuscript:before},after,scans);
      if(!cmp.compatible)fail(cmp.reason);
      // The normal update route also permits additions. Here the entire
      // pre-existing inventory, including declarations, must be identical.
      const declarations=m=>publicationStatements(m.body,m.imports,m.displays,m.ancestors,scans);
      if(!same(declarations(before),declarations(after)))fail('has changed its public statements or numbering.');
      const report=await worker.publicationProofs(r,b.raw,after.body,after.imports,scans);
      if(!same(stats.stamps,report.stamps)||stats.axioms!==report.axioms||stats.theorems!==report.theorems)
        fail('would change the public inventory.');
      if(worker.draftStructure(b.raw,readStructure({structure_lines:b.structureLines}))!==b.structureLines)
        fail('has incomplete line coverage for saturation.');
      if(!await archiveBytes(old.parts.map(part=>({...old.archive,...part}))))fail('has an unreadable existing Python archive.');
      const retained={};
      const stamps=old.adaGenerated||old.ada_source_hash===stats.sourceHash?stats.stamps:
        // Some legacy indexes omitted a sealed proof when the Worker
        // could not expand an implicit premise. Revalidate the old file.
        [...new Set([...(stats.editionState?.adaProofs||[]),...generatedProofStamps(before,stats)])];
      const strategies={...proofStrategies(before,stats,stamps),...stats.editionState?.adaStrategies};
      // These rewrites are not a proof search. Retain only the original
      // credits for identical proofs and their unchanged citation targets.
      const eligible=generatedProofStamps({...after,proofs:null},report,{manuscript:before,stamps,strategies},retained);
      const adaProofs=generatedProofStamps(after,report);
      // The preverified file also rules out a changed replay for an
      // otherwise unchanged command. Never promote an uncredited proof.
      if(adaProofs.some(stamp=>!eligible.includes(stamp)))fail('has an unverified attribution.');
      for(const key of Object.keys(retained))if(!adaProofs.includes(key))delete retained[key];
      if(after.proofs){
        const plan=publicationProofKeys(after.body,after.imports,after.displays);
        const {context,keys,codes,edges,seal,checkContext,generated,originSeal}=after.proofs;
        const units=new Set(plan.claims.map(c=>c.unit));
        const badges=keys.map((_,i)=>units.has(i)?'c':'-').join('');
        if(plan.context!==context||!same(plan.keys,keys)||badges!==codes||
          seal!==proofFingerprint([context,keys,codes,edges])||checkContext!==proofFingerprint(['ADA57.3',seal])||
          originSeal!==proofFingerprint([seal,generated])||!same(adaProofs,plan.claims
            .filter(c=>generated[c.unit]==='1').map(c=>c.stamp)))fail('has stale proof or attribution headers.');
      }
      const lineage=JSON.stringify(after.ancestors);
      const state={adaProofs,previousSources:history(old,after.hash,lineage),updateId:randomUUID(),adaStrategies:retained};
      const {archive,proofStats}=await worker.editionFiles(db,after.ancestors,b,b.python,report,state,{});
      if(done&&old.archive.payload_hash!==archive.digest)fail('has an unexpected download for the same source.');
      plans.push({old,b,done,archive,proofStats,hash:after.hash,origin:adaProofs.length===report.theorems?report.sourceHash:''});
      log(b.title+' '+b.version+' · '+report.confirmed+' results · '+(done?'already installed':'ready'));
    }
    return plans;
  }finally{local.close()}
}

// Wrangler's remote --file import is atomic and reverts the database on
// failure. No BEGIN/COMMIT wrappers. All guards precede publication writes,
// including for already installed members of the same dependency graph.
export function migration(plans){
  const token=randomUUID().replaceAll('-','');
  const guard='ada_guard_'+token, stage='ada_chunks_'+token;
  const statements=[];
  function add(sql){
    check(Buffer.byteLength(sql)<96000,'SQL exceeds the maintenance statement limit.');
    statements.push(sql+';');
  }
  function insist(sql){add('INSERT INTO '+guard+' SELECT CASE WHEN ('+sql+') THEN 1 ELSE 0 END')}
  let seq=0;
  function value(text){
    if(text===null)return 'NULL';
    check(typeof text==='string','Missing text in the public snapshot.');
    if(text.length<1000)return hex(text);
    const k=++seq;
    // Cut only between code points. Each encoded INSERT is under 84 KB
    // even when every UTF-16 code unit is a 3-byte mathematical symbol.
    for(let start=0;start<text.length;){
      let end=Math.min(start+14000,text.length);
      if(/[\ud800-\udbff]/.test(text[end-1]))end--;
      add("INSERT INTO "+stage+" VALUES("+k+","+start+","+hex(text.slice(start,end))+")");
      start=end;
    }
    return "(SELECT group_concat(chunk,'') FROM (SELECT chunk FROM "+stage+" WHERE k="+k+" ORDER BY i))";
  }
  add('CREATE TABLE '+guard+'(ok INTEGER NOT NULL CHECK(ok=1))');
  add('CREATE TABLE '+stage+'(k INTEGER,i INTEGER,chunk TEXT NOT NULL,PRIMARY KEY(k,i))');
  insist(sameSeries);
  for(const {old} of plans){
    const key=hex(old.id);
    const exists="EXISTS(SELECT 1 FROM publications p LEFT JOIN publication_covers c ON c.publication_id=p.id WHERE p.id="+key+
      " AND "+latest+" AND p.author="+hex(owner)+" AND p.edition="+old.edition+" AND p.revision="+old.revision+
      " AND p.use_boolean=0 AND p.raw="+value(old.raw)+" AND p.proof_stats="+value(old.proof_stats)+
      " AND p.manuscript_hash="+hex(old.manuscript_hash)+" AND p.ancestors="+hex(old.ancestors)+" AND p.parents="+hex(old.parents)+
      " AND p.structure_lines IS "+value(old.structure_lines)+" AND p.ada_source_hash IS "+value(old.ada_source_hash)+
      " AND coalesce(c.revision,0)="+old.coverRevision+" AND p.title="+hex(old.title)+" AND p.summary="+value(old.summary)+
      " AND EXISTS(SELECT 1 FROM publication_python a WHERE a.publication_id=p.id AND a.payload_hash="+hex(old.archive.payload_hash)+"))";
    insist(exists);
  }
  for(const {b,done,hash,archive,proofStats,origin} of plans){
    if(done)continue;
    const id=hex(b.id),r=b.proofStats;
    add("UPDATE publications SET raw="+value(b.raw)+",manuscript_hash="+hex(hash)+",proof_stats="+value(proofStats)+
      ",parents="+hex(JSON.stringify(b.parents))+",ancestors="+hex(JSON.stringify(b.ancestors))+
      ",structure_lines="+value(b.structureLines)+" WHERE id="+id);
    // The origins-reset trigger runs during that UPDATE.
    add("UPDATE publications SET ada_source_hash="+hex(origin)+" WHERE id="+id);
    for(const table of ['publication_contexts','publication_python_parts','publication_python'])
      add('DELETE FROM '+table+' WHERE publication_id='+id);
    add("INSERT INTO publication_python(publication_id,edition,ancestors,source_hash,checker_version,format,provenance,payload_hash,parts,deductions) "+
      "SELECT id,edition,ancestors,"+hex(r.sourceHash)+","+hex(r.version)+","+archiveFormat+",'publisher',"+hex(archive.digest)+
      ","+archive.parts.length+","+archive.deductions+" FROM publications WHERE id="+id);
    archive.parts.forEach((data,i)=>{
      check(/^[A-Za-z0-9+/=]+$/.test(data)&&data.length<=80000,'Malformed Python download.');
      add("INSERT INTO publication_python_parts(publication_id,part,data) VALUES("+id+","+i+",'"+data+"')");
    });
    insist("(SELECT count(*) FROM publication_python_parts WHERE publication_id="+id+")="+archive.parts.length);
  }
  add('DROP TABLE '+stage);
  add('DROP TABLE '+guard);
  return statements.join('\n')+'\n';
}

export async function confirm(plans,select){
  for(const {old,b,hash,archive,done,origin,proofStats} of plans){
    const p=readEdition(select,b.id);
    check(p.raw===b.raw&&p.manuscript_hash===hash&&p.structure_lines===b.structureLines&&
      p.proof_stats===(done?old.proof_stats:proofStats)&&p.ada_source_hash===(done?old.ada_source_hash:origin)&&
      same(JSON.parse(p.ancestors),b.ancestors)&&same(JSON.parse(p.parents),b.parents)&&
      p.title===old.title&&p.summary===old.summary&&p.overlay===old.overlay&&p.edition===old.edition&&
      p.published_at===old.published_at&&p.revision===old.revision&&
      p.archive.edition===p.edition&&p.archive.ancestors===p.ancestors&&
      p.archive.checker_version===b.proofStats.version&&p.archive.source_hash===b.proofStats.sourceHash&&
      p.archive.payload_hash===archive.digest&&p.archive.deductions===archive.deductions&&
      (done||!p.contexts.length)&&await archiveBytes(p.parts.map(part=>({...p.archive,...part}))),
      'Could not verify the stored '+b.title+' update. Inspect the saved backup before continuing.');
  }
}

export async function installStandards({books,select,apply,folder,tmp,log=console.log}){
  log('Reading the current editions and their public Python downloads…');
  const rows=books.map(b=>readEdition(select,b.id));
  const plans=await prepare(books,rows,await validation(tmp),log);
  const count=plans.filter(p=>!p.done).length;
  if(count){
    const sql=migration(plans);
    const directory=mkdtempSync(join(folder,'before-'));
    for(const row of rows){
      const path=join(directory,row.id+'.json');
      const text=JSON.stringify(row);
      writeFileSync(path,text,{mode:0o600,flag:'wx'});
      check(readFileSync(path,'utf8')===text,'Local publication backup failed.');
    }
    log('Public snapshot backed up in '+directory);
    log('Updating '+count+' editions in one D1 import. The Lab database may briefly be unavailable.');
    apply(sql);
  }
  await confirm(plans,select);
  log('Verified all '+plans.length+' editions, their saturation reports and Python downloads. No edition numbers or private drafts changed.');
}
