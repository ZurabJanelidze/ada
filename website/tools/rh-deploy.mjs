// Only the reviewed RH manuscripts. Run through deploy.sh, with the
// ordinary Cloudflare account and D1 binding used for catalogue releases.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {DatabaseSync} from 'node:sqlite';
import {ADAExtend} from '../worker/extend.mjs';
import {checkerVersion} from '../worker/checker-versions.mjs';
import {manuscriptDeclarations} from '../worker/declarations.mjs';
import {inspectStructure} from './structure-scan.mjs';
import {packStructure,readStructure} from '../worker/structure.mjs';
import {archiveBytes,archiveFormat} from '../worker/python.mjs';
import {generatedProofStamps} from '../worker/proof-origins.mjs';
import {encodeSource} from '../worker/workspace-source.mjs';
import {readWorkspaceSource} from './workspace-source.mjs';
import {insertion} from './rh-insert.mjs';

const origin='https://ada-library.pages.dev';
const author='zurabjanelidze';
const primeId='de85c644-000a-48a6-9ae8-fd5355c46b85';
const version=checkerVersion('60');
// Each independent v60 pass includes every nested predecessor.
const checkTimeout=30*60*1000;
const python=process.env.ADA_PYTHON || (existsSync('/opt/anaconda3/bin/python')?'/opt/anaconda3/bin/python':'python3');
const hash=s=>createHash('sha256').update(s).digest('hex');
const body=s=>s.slice(s.search(/^Theory /m)).replace(/\r\n?/g,'\n');
const key=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const url=id=>origin+'/publication.html?id='+encodeURIComponent(id);
const pathOf=file=>new URL('../../RH_Programme/'+file,import.meta.url);

export function reviewedRH(){
  const editions=[
    {file:'RH_Star_Extension.ada',id:'55c41133-fbb3-41bc-b4a4-1116386b42c2',n:59,
      digest:'dc2692a176f00bfd2291c0c28f14417e69c62aa8bd2498cdab26e2a8786a6621',
      target:'1.26',name:'From prime sums to the critical line with arbitrary formulators'},
    {file:'RH_Theorem_A.ada',id:'c5436844-a329-4571-b053-1c14b5ea1de6',n:55,
      digest:'9cd8858258212de7109a3001d42f65db581982ba6871b502224c994614a4213d',
      target:'1.65',name:'The star reduction with arbitrary formulators'}
  ];
  // A folder prepared for the first batch can still be checked on its own.
  if(existsSync(pathOf('RH_Theorem_B.ada')))editions.push({
    file:'RH_Theorem_B.ada',id:'05c37d4f-e2b1-4a9a-a4fe-bf1f513e8910',n:75,
    digest:'78b4571c7c6594466e817829b21cc880ca6caf34e70828248dddd187d021cfd9',
    linkedDigest:'61b79651dfd3abf07c2d544dbcb0e547c8e54797ebd4d6b7073a1e76c22108f3',
    target:'1.66',name:'The reduction through Theorem A with arbitrary formulators'
  });
  if(existsSync(pathOf('RH_Theorem_C.ada'))){
    assert(editions.length===3,'Theorem C needs its reviewed predecessor RH_Theorem_B.ada.');
    editions.push({
      file:'RH_Theorem_C.ada',id:'9413fd1d-3485-4683-9aaa-49184a313f14',n:84,
      digest:'c6f254c72b94637fc0d5b0ce8cb0880ebfefd00266790b5f5d6222709ab49a5d',
      target:'1.88',name:'The reduction through Theorem B with arbitrary formulators'
    });
  }
  if(existsSync(pathOf('RH_Good_Twists.ada'))){
    assert(editions.length===4,'RH_Good_Twists.ada needs its reviewed predecessor RH_Theorem_C.ada.');
    editions.push({
      file:'RH_Good_Twists.ada',id:'5a62d870-6cd6-4342-addf-191dddff3aea',n:101,
      digest:'e7665696bd9f8e370204d86a61581dd7bb09cf0cb21d3ef4d3ee6625510d3b1c',
      target:'1.105',name:'The reduction through Theorem C with arbitrary formulators'
    });
  }
  return editions;
}

function manuscript({file,digest,linkedDigest,n}) {
  const raw=readFileSync(pathOf(file),'utf8');
  const actual=hash(raw);
  assert(actual===digest||actual===linkedDigest,'Review the changed file before publishing '+file+'.');
  const {title,abstract}=JSON.parse(raw.match(/^\/\/ @cover v1 (.+)$/m)[1]);
  const {counts,unfinished,stamps}=manuscriptDeclarations(body(raw),[]);
  assert(!unfinished&&counts.axioms===0&&counts.theorems===n,'Unexpected inventory in '+file);
  return {file,raw,title,n,stamps,summary:abstract.trim(),version:'v1'};
}

// A predecessor can have a public citation in its own first theorem.
// Compile both copies and check the entire embedded argument, including
// every earlier proof. Only the new citation comment may change.
function link(item,draft,parent,{target,name}) {
  const options={source:body(draft.raw),title:draft.title,number:'1.1',target,name};
  const publicCopy=ADAExtend.compile({...options,source:body(parent.raw),publicationId:parent.id,version:parent.version}).text;
  if(parent.id===primeId){
    assert(item.raw.includes(publicCopy),'The star manuscript must extend Prime Sums v1, Theorem 1.26.');
    return item;
  }
  const local=ADAExtend.compile(options).text;
  const marker=local.split('\n')[0];
  const tag=publicCopy.split('\n')[0];
  assert(publicCopy===tag+local.slice(marker.length)&&tag.startsWith('# Extends ['+parent.id+'] '+target+' '),
    'The public proof differs from the local argument in '+item.file+'.');
  if(item.raw.includes(publicCopy)&&item.raw.split(tag).length===2)return item;
  assert(item.raw.includes(local)&&item.raw.split(marker).length===2,'Check the extension in '+item.file+'.');
  return {...item,raw:item.raw.replace(marker,()=>tag)};
}

async function checkManuscript(item) {
  const temp=mkdtempSync(join(tmpdir(),'ADA-RH-'));
  try {
    const path=join(temp,item.file);
    writeFileSync(path,item.raw,{flag:'wx',mode:0o600});
    console.log('Checking '+item.n+' proofs, saturation and Python replay for '+item.title+' …');
    const task=promisify(execFile)(python,['-IB',fileURLToPath(new URL('rh-verify.py',import.meta.url)),path],
      {maxBuffer:32*1024*1024,timeout:checkTimeout,encoding:'utf8'});
    const results=await Promise.allSettled([task,inspectStructure(item.raw,python,temp,'60',true,checkTimeout)]);
    for (const result of results) if(result.status==='rejected')throw result.reason;
    const {proofStats,python:replay}=JSON.parse(results[0].value.stdout);
    const structureReport=results[1].value;
    assert(proofStats.version===version&&proofStats.sourceHash===hash(item.raw)&&proofStats.kernel==='60'
      &&proofStats.axioms===0&&proofStats.complete&&proofStats.theorems===item.n
      &&proofStats.confirmed===item.n,'Incomplete v60 verification.');
    assert.deepEqual(proofStats.stamps,item.stamps);
    assert(structureReport.structure==='S'&&structureReport.saturationBadge?.startsWith('S')
      &&packStructure(structureReport,body(item.raw).split('\n').length),'Saturation check failed.');
    console.log('Passed '+item.n+'/'+item.n+' proofs, 0 axioms, '+structureReport.saturationBadge+'.');
    return {proofStats,python:replay,structureReport};
  } finally {
    rmSync(temp,{recursive:true,force:true});
  }
}

const primeHash='0b94d8f26f6e317c4c764094f34b377e00c7846ed1017f0d4b0b927942530b61';
const primeTitle='From prime sums to the critical line with local hypotheses';
const scope=" FROM publications p JOIN drafts d ON d.id=p.draft_id JOIN accounts u ON u.id=d.owner "+
  "LEFT JOIN publication_covers c ON c.publication_id=p.id WHERE p.author='"+author+"' AND u.username=p.author";
const visibleTitle="coalesce(json_extract(c.cover,'$.title'),p.title)";
const loadCatalogue=select=>select('SELECT p.id,p.title AS original,'+visibleTitle+' AS title,p.manuscript_hash AS hash'+scope)[0];

function readEdition(select,id){
  assert(/^[a-z0-9_-]{1,64}$/.test(id),'Invalid edition ID.');
  const [rows]=select("SELECT p.id,p.raw,p.manuscript_hash AS hash,p.proof_stats AS proofStats,"+
    "p.structure_lines AS structureLines,p.parents,p.ancestors,'v'||p.edition AS version,"+
    visibleTitle+" AS title"+scope+" AND p.use_boolean=0 AND p.id='"+id+"'");
  const b=rows[0];
  if(b){
    b.storedRaw=b.raw;
    b.raw=readWorkspaceSource(query=>select(query)[0],b.storedRaw);
  }
  assert(b?.id===id&&b.version==='v1'&&b.hash===hash(body(b.raw))&&b.parents==='[]'&&b.ancestors==='[]',
    'Expected the original standalone RH edition. Check '+url(id));
  const report=JSON.parse(b.proofStats);
  assert(report.sourceHash===hash(b.raw)&&report.axioms===0&&report.theorems===report.confirmed,
    'The proof report does not match '+url(id));
  return {...b,sourceHash:report.sourceHash,report};
}

async function stored(select,id,item){
  const b=readEdition(select,id);
  const report=b.report, links=report.editionState?.extensions;
  const structure=readStructure({structure_lines:b.structureLines});
  assert(b.title===item.title&&body(b.raw).trimEnd()===body(item.raw).trimEnd()&&
    report.kernel==='60'&&report.confirmed===item.n&&links?.length===1&&links[0]===item.parent&&
    structure.structure==='S'&&structure.saturationBadge?.startsWith('S'),
    'An existing edition differs from the reviewed extension. Check '+url(id));
  assert.deepEqual(report.stamps,item.stamps);
  const [[zip],parts]=select("SELECT * FROM publication_python WHERE publication_id='"+id+"';"+
    "SELECT part,data FROM publication_python_parts WHERE publication_id='"+id+"' ORDER BY part");
  assert(zip?.edition===1&&zip.format===archiveFormat&&zip.ancestors==='[]'&&zip.checker_version===report.version&&
    zip.source_hash===b.sourceHash&&await archiveBytes(parts.map(p=>({...zip,...p}))),
    'The Python download failed verification for '+url(id));
  if(item.archive)assert(b.raw===item.raw&&b.proofStats===item.proofStats&&b.structureLines===item.structureLines&&
    zip.payload_hash===item.archive.digest&&zip.deductions===item.archive.deductions,
    'Check the imported publication and archive at '+url(id));
  return b;
}

// Use the same publication routines as the editor. A temporary copy exposes
// these routines only to the local checker. The deployed Worker is unchanged.
async function prepare(pending,prior,tmp,verify){
  const dir=mkdtempSync(join(tmp,'rh-worker-'));
  cpSync(new URL('../worker/',import.meta.url),dir,{recursive:true});
  const module=join(dir,'index.mjs');
  appendFileSync(module,'\nexport {validatePublication,publicationProofs,editionFiles,draftStructure};\n');
  const worker=await import(pathToFileURL(module).href);
  const index=new DatabaseSync(':memory:');
  const db={prepare:sql=>({bind:(...args)=>({first:field=>index.prepare(sql).get(...args)?.[field]})})};
  const items=[];
  try{
    index.exec('CREATE TABLE publications(id TEXT PRIMARY KEY,raw TEXT)');
    const put=index.prepare('INSERT INTO publications VALUES(?,?)');
    for(const p of prior)put.run(p.id,p.raw);
    for(const b of pending){
      const m=await worker.validatePublication({DB:db},null,b.raw);
      assert.deepEqual(m.extensions,[b.parent]);
      assert(!m.ancestors.length&&!m.parents.length&&!m.imports.length&&m.cover.title===b.title
        &&m.cover.abstract.trim()===b.summary,'Unexpected RH cover or prerequisites.');
      const result=await verify(b);
      const structureLines=worker.draftStructure(b.raw,result.structureReport);
      assert(structureLines?.startsWith('S|'),'Invalid saturation report for '+b.title);
      const report=await worker.publicationProofs(result.proofStats,b.raw,m.body,m.imports,new Map());
      const adaProofs=generatedProofStamps(m,report,null,null,{});
      assert(report.kernel==='60'&&report.confirmed===b.n&&report.axioms===0&&!adaProofs.length);
      const {archive,proofStats}=await worker.editionFiles(db,[],{id:b.id,title:b.title,version:b.version},
        result.python,report,{adaProofs,extensions:m.extensions},{});
      assert(Buffer.byteLength(b.source.stored+structureLines+proofStats+b.title+b.summary)+2048<=2000000,'Oversized RH edition.');
      items.push({...b,hash:m.hash,sourceHash:report.sourceHash,structureLines,proofStats,archive});
      put.run(b.id,b.raw);
    }
    return items;
  }finally{index.close()}
}

export async function installRH({tmp,select,apply,verify=checkManuscript,log=console.log}){
  const prime=readEdition(select,primeId);
  assert(prime.sourceHash===primeHash&&prime.title===primeTitle&&prime.report.confirmed===17,
    'Prime Sums v1 has changed. Review the predecessor before publishing.');
  const list=loadCatalogue(select);
  function find(item,id){
    const digest=hash(body(item.raw));
    const hits=list.filter(r=>r.id===id||key(r.title)===key(item.title)||key(r.original)===key(item.title)||r.hash===digest);
    assert(hits.length<=1,'Several editions match '+item.title+'. Review their histories first.');
    return hits[0]?.id;
  }
  const existing=[],pending=[];
  let draft=prime,parent=prime;
  for(const spec of reviewedRH()){
    const local=manuscript(spec);
    const linked=link(local,draft,parent,spec);
    const found=find(linked,spec.id);
    const item={...linked,id:found||spec.id,parent:parent.id};
    if(found){
      assert(!pending.length,'A published RH extension is missing its predecessor. Check '+url(found));
      parent=await stored(select,found,item);
      existing.push(parent);
      log('Already verified · '+url(found));
    }else{
      parent=item;
      pending.push({...item,source:await encodeSource(item.raw)});
    }
    draft=local;
  }
  if(!pending.length){log('All requested RH editions are present. No changes.');return}
  // Check storage before a long proof replay. The transaction rechecks the grant.
  if(pending.some(b=>b.source.parts.length)){
    let grants;
    try{
      [grants]=select("SELECT 1 AS enabled FROM accounts u JOIN workspace_unlimited w ON w.owner=u.id "+
        "WHERE u.username='"+author+"';SELECT source,part,data FROM workspace_source_parts LIMIT 0");
    }catch{
      throw Error('Cannot check large-manuscript storage. Check D1 access and migration 0017_workspace_sources.sql.');
    }
    assert(grants?.length===1,'Missing large-manuscript exemption for '+author+'. Check migration 0017_workspace_sources.sql.');
  }
  const items=await prepare(pending,[prime,...existing],tmp,verify);
  const sql=insertion({prime,existing,items});
  log('Installing '+items.length+' RH edition(s) in one transaction …');
  apply(sql);
  for(const item of items){
    await stored(select,item.id,item);
    log('Verified · '+item.title+' · '+url(item.id));
  }
}
