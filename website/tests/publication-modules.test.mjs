import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {gzipSync,inflateRawSync} from 'node:zlib';
import {readZip} from './zip-helper.mjs';
import {spawnSync} from 'node:child_process';
import worker from '../worker/index.mjs';
import {archiveStatements,pythonArchive,storedPython} from '../worker/python.mjs';
import {importedPython} from '../worker/python-imports.mjs';
import {checkerVersion,supportedKernels} from '../worker/checker-versions.mjs';
import {makeEnv} from './backend-env.mjs';

const digest=text=>createHash('sha256').update(text).digest('hex');
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const modules=read('tools/editor_inherited_modules.js');
const versions=Object.fromEntries(supportedKernels.map(k=>[k,checkerVersion(k)]));
const script=read('tools/editor_import_updates.js').split('function inheritedVersions')[0]+'\n'+modules+'\npublishedPythonImports';
const root='https://ada.example';
const url='/api/publications/second/python-imports';
const items=[
  {inherited:true,publicationId:'first',title:'First',filename:'private-local.ada',alias:'Base',
   source:'Theory 1 (First).\nAxiom 1.1. P(theory).'},
  {inherited:true,publicationId:'second',title:'Second',filename:'private-edit.ada',alias:'Second',
   parents:['Base'],source:'Theory 2 (Second).\nTheorem 2.1. P(theory).\nConclude P(theory). QED.'}
];
const parent="imported_1 = ada.argument(name='First', theme='theory', auto_declare=True)\nimported_1.assume('[P[]][theory][P[theory]]')";
const child=[
  '# Theory 2 (Second).',
  "theory = ada.argument(imported_1, name='A theory', theme='theory', auto_declare=True)",
  '# @777',
  '# Imported theory.',
  "theory.restate('[P[theory]]')",
  'theory.end()',
  'theories = (theory,)'
].join('\n');

async function fixture(t,kernel='60',body=child) {
  const env=makeEnv(),db=env.DB;
  t.after(()=>db.close());
  db.prepare("INSERT INTO accounts VALUES('owner','user','s','v',1,'today')").run();
  const ids=items.map(i=>i.publicationId);
  const editions=[];
  for(const [i,item] of items.entries()){
    const id=ids[i];
    const imports=i?'// @imports '+JSON.stringify({gzip:gzipSync(JSON.stringify(items.slice(0,i))).toString('base64')})+'\n':'';
    const raw=imports+item.source,ancestors=JSON.stringify(ids.slice(0,i));
    db.prepare("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES(?,'owner',?,'private text',1,'now')").bind(id,item.title).run();
    const report={sourceHash:digest(raw),kernel,version:versions[kernel],provenance:'publisher',
      axioms:i?0:1,theorems:i,confirmed:i,stamps:i?['2.1']:[]};
    db.prepare(`INSERT INTO publications
      (id,draft_id,revision,edition,author,title,raw,manuscript_hash,use_boolean,parents,ancestors,summary,published_at,proof_stats)
      VALUES(?,?,1,1,'user',?,?,?,0,?,?,'','now',?)`)
      .bind(id,id,item.title,raw,digest(item.source),ancestors,ancestors,JSON.stringify(report)).run();
    editions.push({id,title:item.title,version:'v1'});
  }
  const zip=await pythonArchive(editions,{kernel,bodies:[parent,body]},false,kernel);
  await db.batch(archiveStatements(db,'second',zip));
  const fetch=(path,options)=>worker.fetch(new Request(root+path,options),env);
  const requests=[];
  const lookup=runInNewContext(script,{crypto,TextEncoder,AbortController,setTimeout,clearTimeout,
    window:{adaCheckerVersions:versions},fetch:(path,options)=>{requests.push({path,options});return fetch(path,options)}});
  return {db,fetch,lookup,requests};
}

test('a public archive supplies only the exact ordered modules, preserving quoted names and parent scope',async t=>{
  const {fetch,lookup,requests}=await fixture(t);
  const response=await fetch(url);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.version,versions['60']);
  assert.deepEqual(data.chain,items.map(i=>({id:i.publicationId,manuscriptHash:digest(i.source)})));
  assert.equal(data.pythonImports[0],parent);
  const converted=data.pythonImports[1];
  assert.match(converted,/^imported_2 = ada\.argument\(imported_1, name='A theory', theme='theory', auto_declare=True\)/);
  assert.ok(converted.endsWith("imported_2.restate('[P[theory]]')"));
  assert.doesNotMatch(converted,/private|# @|# Imported|^theory\.|\.end\(|^import |theories =/m);
  assert.deepEqual(await lookup(items,'60'),data.pythonImports);
  assert.equal(requests.length,1);
  assert.equal(requests[0].path,url);
  assert.equal(requests[0].options.body,undefined);
  assert.equal(requests[0].options.credentials,'omit');
  // Reuse the transformed bodies in an actual child ZIP.
  const bodies=[...data.pythonImports,"theory = ada.argument(imported_2, theme='theory', auto_declare=True)\ntheory.restate('[P[theory]]')\ntheories = (theory,)"];
  await pythonArchive(['first','second','third'].map(id=>({id,title:id,version:'v1'})),{kernel:'60',bodies},false,'60');
  const prefix="import sys\nsys.path.insert(0,'src/editor')\nimport ada_v60 as ada\nada.notebook(printing=False)\n";
  const python=spawnSync(process.env.ADA_PYTHON||'python3',['-B','-'],{
    input:prefix+bodies.join('\n'),encoding:'utf8',timeout:20000,cwd:new URL('../',import.meta.url)});
  assert.equal(python.status,0,python.stderr);
  assert.equal((await fetch('/api/contexts/second')).status,404);
  assert.equal((await fetch('/api/publications/draft/python-imports')).status,404);
  assert.equal((await fetch(url,{method:'POST',headers:{origin:root,'content-type':'application/json'},body:'{}'})).status,405);
});

test('module lookup requires matching ancestor bodies, IDs, order, kernel and proof provenance',async t=>{
  const {lookup,requests}=await fixture(t,'53');
  const copy=items.map(({publicationId,...item})=>item);
  const ids=items.map((item,i)=>({id:item.publicationId,current:true,kernel:'53',ancestors:i?['first']:[]}));
  assert.ok(await lookup(copy,'53',undefined,ids));
  assert.equal(await lookup(items,'60'),null);
  for(const i of [0,1]){
    const changed=items.map((item,n)=>n===i?{...item,source:item.source+'\n# change'}:item);
    assert.equal(await lookup(changed,'53'),null);
  }
  assert.equal(await lookup([{...items[0],publicationId:'other'},items[1]],'53'),null);
  assert.equal(await lookup([items[1]],'53'),null);
  const before=requests.length;
  assert.equal(await lookup(copy,'53',undefined,[ids[0],{...ids[1],current:false}]),null);
  assert.equal(await lookup(copy,'53'),null);
  assert.equal(await lookup([items[0],{...items[1],boundAncestors:['other']}],'53'),null);
  assert.equal(await lookup(items,'53',AbortSignal.abort()),null);
  assert.equal(requests.length,before);
});

test('public premises are identified in the ZIP and remain labelled when a descendant reuses it',async()=>{
  const mark='# Published theorem used as a premise of this replay.';
  const base=parent.replace("imported_1.assume('[P[]][theory][P[theory]]')",[
    "imported_1.assume('[P[]][theory]')",mark,"imported_1.assume('[P[theory]]')"
  ].join('\n'));
  const names=['First','Second','Third'];
  async function archive(bodies){
    const editions=names.slice(0,bodies.length).map(title=>({title,id:title.toLowerCase(),version:'v1'}));
    const zip=await pythonArchive(editions,{kernel:'60',bodies},false,'60');
    const bytes=Buffer.concat(zip.parts.map(s=>Buffer.from(s,'base64')));
    const text=readZip(bytes).map(f=>inflateRawSync(f.compressed).toString());
    return {bytes,text};
  }
  const regular=await archive([parent,child]);
  assert.doesNotMatch(regular.text.join('\n'),/relative to published theorems|marked published theorems/);
  const relative=await archive([base,child]);
  const [first,second]=await importedPython(relative.bytes,2,'60');
  assert.equal(first,base);
  assert.doesNotMatch(second,/^# /m);
  const descendant=await archive([first,second,child.replace('imported_1','imported_2')]);
  for(const {text} of [relative,descendant]){
    assert.match(text[1],/uses marked published theorems as premises/);
    assert.ok(text[1].includes(mark+"\nimported_1.assume('[P[theory]]')"));
    assert.match(text.at(-2),/relative to the inherited premises/);
    assert.match(text.at(-1),/relative to published theorems/);
    assert.match(text.at(-1),/First_v1\.py  \|  Edition ID  first/);
    assert.doesNotMatch(text.at(-1),/Second_v1\.py  \|  Edition ID  second/);
  }
});

test('browser lookup follows the common parent of successive v65 extractions',async()=>{
  const list=['base','source','first','second'].map(publicationId=>({
    inherited:true,publicationId,source:'Theory ('+publicationId+').'
  }));
  const header=(n,p)=>'imported_'+n+' = ada.argument(imported_'+p+", theme='theory', auto_declare=True)";
  const pick=n=>['proof_0_1 = ada.argument(imported_'+(n-1)+')',
    "proof_0_1.restate('[P[theory]]')",'proof_0_1.end()',header(n,1),
    'imported_'+n+'.rewrite(ada.close(proof_0_1))'].join('\n');
  const pythonImports=[parent,header(2,1),pick(3),pick(4)];
  const data={kernel:'65',version:versions['65'],pythonImports,
    chain:list.map(i=>({id:i.publicationId,manuscriptHash:digest(i.source)}))};
  const lookup=runInNewContext(script,{crypto,TextEncoder,AbortController,setTimeout,clearTimeout,
    window:{adaCheckerVersions:versions},fetch:async()=>Response.json(data)});
  assert.deepEqual(await lookup(list,'65'),pythonImports);
  pythonImports[3]=pick(4).replace(header(4,1),header(4,2));
  assert.equal(await lookup(list,'65'),null);
  pythonImports[3]=pick(4).replace('argument(imported_3)','argument(imported_2)');
  assert.equal(await lookup(list,'65'),null);
});

test('stale or damaged archive data cannot supply modules',async t=>{
  const {db,fetch}=await fixture(t);
  assert.equal(await storedPython(db,'second','incorrect-digest'),null);
  db.prepare("UPDATE publications SET raw=raw||'!' WHERE id='second'").run();
  assert.equal((await fetch(url)).status,404);
  db.prepare("UPDATE publications SET raw=substr(raw,1,length(raw)-1) WHERE id='second'").run();
  assert.equal((await fetch(url)).status,200);
  db.prepare("UPDATE publication_python_parts SET data='ZmFrZQ==' WHERE publication_id='second' AND part=0").run();
  assert.equal((await fetch(url)).status,404);
});

test('refuse a second root or selected final closure instead of changing the import boundary',async t=>{
  const twice=child.replace('theory.end()',"theory_2 = ada.argument(theory, theme='theory', auto_declare=True)")
    .replace('(theory,)','(theory, theory_2,)');
  const multi=await fixture(t,'60',twice);
  assert.equal((await multi.fetch(url)).status,404);
  const closed=await fixture(t,'60',child.replace('theory.end()', "theory.end('[P[theory]]')"));
  assert.equal((await closed.fetch(url)).status,404);
  await assert.rejects(importedPython(new Uint8Array(99),2,'60'));
});
