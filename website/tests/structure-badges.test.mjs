import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {existsSync,readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {gzipSync} from 'node:zlib';
import {fixturePython,makeEnv} from './backend-env.mjs';
import worker from '../worker/index.mjs';
import verifiedEditions from '../worker/standard-editions.json' with {type:'json'};
import checker from '../worker/checker.json' with {type:'json'};
import {packStructure,readStructure} from '../worker/structure.mjs';
import {inspectStructure} from '../tools/structure-scan.mjs';
import {backfillStructure} from '../tools/structure-backfill.mjs';

const origin='https://lab.example';
const python=process.env.ADA_PYTHON||(existsSync('/opt/anaconda3/bin/python')?'/opt/anaconda3/bin/python':'python3');
const hash=text=>createHash('sha256').update(text).digest('hex');
const lines=['Theory 1 (Scope).','Formulators 1.1. M(,), P(), a.','# Notes','Axiom 1.2. M(P(a),P(a)).'];
const sat=lines.join('\n');
const uniform=sat+'\nAxiom 1.3. M(P(),P()).';
const mixed=uniform+'\nAxiom 1.4. M(P(),P(a)).';
const scan=raw=>inspectStructure(raw,python,tmpdir());
const plain=object=>JSON.parse(JSON.stringify(object));
const codes=result=>result.structureLines.map(r=>r?.value||'-').join('');

test('the native scan includes every closure and template, excluding inherited lines',async()=>{
  const parent={title:'Scope',source:mixed,filename:'Scope.ada',alias:'Base',parents:[],inherited:true};
  const imports=JSON.stringify({gzip:gzipSync(JSON.stringify([parent])).toString('base64')});
  const child='// @imports '+imports+'\nTheory 2 (New).\nAxiom 2.1. M(P(a),P(a)).';
  const [base,next,partial,proof,closed]=await Promise.all([
    scan(mixed),scan(child),scan(sat+'\nTheorem 1.3. P(a).'),
    scan(['Theory 1 (Templates).','Formulators 1.1. a, V(), d.',
      'Axiom 1.2. For any F(), if F(d) then F(a).','Axiom 1.3. V(d) implies V(d).',
      'Theorem 1.4. V(a) implies V(d).',
      'Conclude by Axiom 1.2 with (V() implies V(d)): V(a) implies V(d). QED.'].join('\n')),
    scan(['Theory 1 (Scope).','Formulators 1.1. T(), N(), c.','Axiom 1.2. T(N()).',
      'Theorem 1.3. If N(c) then T(N()).','Assume N(c).','Conclude T(N()).','QED.'].join('\n'))
  ]);
  assert.equal(codes(base),'SS-SUN');
  assert.equal(next.structure,'S');
  assert.equal(codes(next),'SS');
  assert.equal(partial.structure,'?');
  assert.equal(partial.structureLines.at(-1).value,'S');
  assert.equal(codes(proof),'SSSSSN');
  assert.equal(proof.structureLines.at(-1).steps.join(''),'NS');
  assert.equal(codes(closed).slice(-3),'SUN');
  assert.deepEqual(readStructure({structure_lines:packStructure(proof)}),plain(proof));
  assert.equal(packStructure({...proof,structure:'S'}),null);
  assert.equal(packStructure({...proof,structureLines:[{value:'N',steps:['S']}]}),null);
});

async function fixture(t){
  const env=makeEnv();
  t.after(()=>env.DB.close());
  let cookie;
  async function send(path,method='GET',body,auth=cookie){
    const res=await worker.fetch(new Request(origin+'/api/'+path,{method,headers:{Origin:origin,
      'Content-Type':'application/json',Cookie:auth||''},body:body&&JSON.stringify(body)}),env);
    const data=await res.json();
    return {status:res.status,cookie:res.headers.get('set-cookie')?.split(';')[0],...data};
  }
  const register=async username=>(await send('register','POST',{username,password:'local test account'},'')).cookie;
  cookie=await register('first-owner');
  async function add(raw,report){
    const created=await send('drafts','POST',{title:'Private label',raw,structureReport:report});
    assert.equal(created.status,201,created.error);
    return created.draft;
  }
  async function publish(draft,kernel){
    const raw=draft.raw;
    const proofStats={version:kernel?checker.kernels[kernel]:checker.version,kernel,sourceHash:hash(raw),complete:true,
      axioms:(raw.match(/^Axiom /gm)||[]).length,theorems:0,confirmed:0,stamps:[]};
    const result=await send('publications','POST',{draftId:draft.id,revision:draft.revision,
      proofStats,python:{...fixturePython(raw),kernel}});
    assert.equal(result.status,201,result.error);
    return result.publication;
  }
  const execute=sql=>env.DB.prepare(sql).all().results;
  return {env,send,register,add,publish,execute};
}

test('badges follow snapshots through saved drafts, autosave, late scans and edition history',async t=>{
  const {send,register,add,publish}=await fixture(t);
  const [s,u]=await Promise.all([scan(sat),scan(uniform)]);
  const draft=await add(sat,s);
  const path='drafts/'+draft.id;
  assert.equal(draft.structure,'S');
  assert.equal((await send('drafts')).drafts[0].structure,'S');
  const one=await publish(draft);
  assert.equal(one.structure,'S');
  const newer=(await send(path+'?autosave=1','PUT',{title:draft.title,revision:1,raw:uniform})).draft;
  assert.equal(newer.structure,undefined);
  const two=await publish(newer);
  const update={sourceHash:hash(uniform),revision:2,report:u};
  assert.equal((await send(path+'/structure','PUT',update,await register('other-owner'))).status,404);
  assert.equal((await send(path+'/structure','PUT',{...update,revision:1})).status,409);
  assert.equal((await send(path+'/structure','PUT',{...update,sourceHash:hash(sat)})).status,409);
  assert.equal((await send(path+'/structure','PUT',{...update,report:{...u,structure:'S'}})).status,422);
  const omitted=plain(u);
  omitted.structureLines[omitted.structureLines.length-1]=null;
  omitted.structure='S';
  assert.equal((await send(path+'/structure','PUT',{...update,report:omitted})).status,422);
  assert.equal((await send(path+'/structure','PUT',update)).published,true);
  const latest=(await send(path)).draft;
  assert.deepEqual(latest,{...newer,...plain(u)});
  assert.equal((await send('publications?map=1')).publications[0].structure,'U');
  assert.equal((await send('publications?map=1')).publications[0].structureLines,undefined);
  const wiki=(await send('publications/'+two.id)).publication;
  assert.deepEqual(wiki.structureLines,plain(u.structureLines));
  assert.equal(wiki.raw,uniform);
  assert.deepEqual(wiki.editions.map(x=>[x.version,x.structure]),[['v2','U'],['v1','S']]);
  assert.equal((await send('publications/'+one.id)).publication.raw,sat);
});

test('maintenance covers prior editions and private drafts without touching revision data, even on a retry',async t=>{
  const {execute,add,publish,send}=await fixture(t);
  const draft=await add(sat);
  await publish(draft);
  const updated=(await send('drafts/'+draft.id,'PUT',{title:'Private copy',raw:uniform,revision:1})).draft;
  await publish(updated);
  await add(mixed);
  const snapshot=()=>['publications','drafts'].map(table=>
    execute('SELECT * FROM '+table+' ORDER BY id').map(({structure_lines,...row})=>row));
  const original=snapshot(),logs=[];
  const options={execute,python,folder:tmpdir(),log:line=>logs.push(line)};
  const stats=await backfillStructure(options);
  assert.equal(stats.publications.S,1);assert.equal(stats.publications.U,1);
  assert.equal(stats.drafts.N,1);assert.equal(stats.drafts.U,1);
  assert.deepEqual(snapshot(),original);
  assert.ok(logs.every(line=>!/(Private|Scope|Axiom)/.test(line)));
  const retry=await backfillStructure({...options,inspect:()=>assert.fail('Unexpected repeat scan')});
  assert.equal(retry.publications.S+retry.publications.U,0);
  assert.equal(retry.drafts.U+retry.drafts.N,0);
  assert.deepEqual(snapshot(),original);
});

test('a concurrent edit defeats the maintenance write',async t=>{
  const {execute,add}=await fixture(t);
  await add(sat);
  await assert.rejects(backfillStructure({execute,log(){},inspect:async()=>{
    execute("UPDATE drafts SET revision=revision+1, raw='Changed'");
    return scan(sat);
  }}),/changed/);
  assert.equal(execute('SELECT structure_lines FROM drafts')[0].structure_lines,null);
});

test('an editor saving before inspection can finish stores metadata later without a new save',async()=>{
  let listener;
  const window={addEventListener(name,fn){if(name==='ada-structure-ready')listener=fn}};
  const calls=[];
  const draft={id:'sample',raw:sat,revision:4};
  const fetch=async(path,opts)=>{
    calls.push({path,method:opts.method,data:JSON.parse(opts.body)});
    return Response.json({published:true});
  };
  runInNewContext(readFileSync(new URL('../public/assets/cloud-editor.js',import.meta.url),'utf8'),
    {window,crypto,TextEncoder,fetch,location:{protocol:'https:'}});
  window.ADACloud.rememberStructure({draft});
  const report=await scan(sat);
  window.adaStructureForFile=raw=>raw===sat?report:null;
  await listener();await listener();
  assert.deepEqual(calls,[{path:'/api/drafts/sample/structure',method:'PUT',
    data:{revision:4,sourceHash:hash(sat),report:plain(report)}}]);
});

test('deferred structure upload retries a temporary error only on the same saved revision',async()=>{
  const code=readFileSync(new URL('../public/assets/cloud-editor.js',import.meta.url),'utf8');
  const report=await scan(sat);
  for (const mode of ['temporary','changed','conflict']) {
    let ready;
    const window={addEventListener(name,fn){if(name==='ada-structure-ready')ready=fn}};
    const draft={id:'sample',raw:sat,revision:4}, calls=[];
    const fetch=async(path,options)=>{
      calls.push({path,method:options.method,body:JSON.parse(options.body)});
      return calls.length===1 ? Response.json({error:'test'},{status:mode==='conflict'?409:503}) :
        Response.json({published:false});
    };
    function setTimeout(resolve){
      if (mode==='changed') window.ADACloud.rememberStructure({draft:{...draft,revision:5,structureLines:[]}});
      resolve();
    }
    runInNewContext(code,{window,crypto,TextEncoder,fetch,setTimeout,location:{protocol:'https:'}});
    window.ADACloud.rememberStructure({draft});
    window.adaStructureForFile=()=>report;
    await ready();
    assert.equal(calls.length,mode==='temporary'?2:1);
    for (const call of calls) assert.deepEqual(call,{path:'/api/drafts/sample/structure',method:'PUT',
      body:{revision:4,sourceHash:hash(sat),report:plain(report)}});
  }
});

test('line specialisations survive paragraph storage and incomplete scans without inventing a global verdict',()=>{
  const report={structure:'U',standard:false,structureLines:[
    {value:'S',standard:true},null,{value:'S',steps:['S',null,'S'],standard:false},{value:'U'}
  ]};
  assert.deepEqual(readStructure({structure_lines:packStructure(report)}),report);
  assert.equal(packStructure(report).slice(-2),'|0');
  const pending={structure:'?',structureLines:[...report.structureLines,{value:'?'}]};
  assert.deepEqual(readStructure({structure_lines:packStructure(pending)}),pending);
  assert.equal(packStructure({...report,standard:true}),null);
  assert.equal(packStructure({structure:'S',structureLines:[{value:'S',standard:'false'}]}),null);
  assert.deepEqual(readStructure({structure_lines:'S|S,SS-S|0'}),{
    structure:'S',standard:false,structureLines:[{value:'S'},{value:'S',steps:['S',null,'S']}]});
});

test('an unfinished theorem does not hide a non-standard proof when its draft is reopened',async t=>{
  const {add,send}=await fixture(t);
  const raw=['Theory 1 (Replacements).','Formulators 1.1. a, b, V(,), d.',
    'Axiom 1.2. For any F(,,), F(a,b,d).','Theorem 1.3. V(a,a).',
    'Conclude by Axiom 1.2 with (u,v,w) ↦ (V(u,u)): V(a,a). QED.',
    'Theorem 1.4. V(a,b).'].join('\n');
  const report=await inspectStructure(raw,python,tmpdir(),'57');
  const draft=await add(raw,report);
  const restored=(await send('drafts/'+draft.id)).draft;
  assert.equal(restored.standard,undefined);
  assert.equal(restored.structureLines.at(-2).value,'S');
  assert.equal(restored.structureLines.at(-2).standard,false);
  assert.equal(restored.structureLines.at(-1).standard,undefined);
  assert.deepEqual(restored.structureLines,plain(report.structureLines));
});

test('standard specialisation survives draft and publication storage independently of saturation',async t=>{
  const {send,add,publish}=await fixture(t);
  const report=plain(await inspectStructure(uniform,python,tmpdir(),'57'));
  assert.equal(report.standard,true);
  assert.equal(report.structure,'U');
  const packed=packStructure(report);
  assert.equal(packed,'U|S,S,,S,U|1');
  assert.deepEqual(readStructure({structure_lines:packed}),report);
  assert.equal(readStructure({structure_lines:'S|S,S,,S'}).standard,undefined);
  assert.equal(packStructure({...report,structure:'?'}),'?|S,S,,S,U');
  const draft=await add(uniform,report);
  assert.equal(draft.standard,true);
  assert.equal((await send('drafts')).drafts[0].standard,true);
  const one=await publish(draft,'57');
  assert.equal(one.standard,true);
  const path='drafts/'+draft.id;
  const newer=(await send(path,'PUT',{title:draft.title,revision:draft.revision,raw:sat})).draft;
  assert.equal(newer.standard,undefined);
  const two=await publish(newer,'57');
  assert.equal(two.standard,undefined);
  const report2={...await scan(sat),standard:false};
  report2.structureLines.at(-1).standard=false;
  const update=await send(path+'/structure','PUT',{revision:newer.revision,sourceHash:hash(sat),report:report2});
  assert.equal(update.standard,false);
  for(const query of ['', '?history=1','?map=1']){
    const list=(await send('publications'+query)).publications;
    const current=list.find(p=>p.id===two.id);
    assert.equal(current.structure,'S');
    assert.equal(current.standard,false);
    assert.ok(!Object.keys(current).some(k=>/^standard.+/.test(k)));
    assert.equal(current.proofStats.sourceHash,undefined);
    if(query==='?history=1')assert.equal(list.find(p=>p.id===one.id).standard,true);
  }
  const wiki=(await send('publications/'+two.id)).publication;
  assert.equal(wiki.standard,false);
  assert.equal(wiki.structureLines.at(-1).standard,false);
  assert.equal((await send(path)).draft.structureLines.at(-1).standard,false);
  assert.deepEqual(wiki.editions.map(p=>p.standard),[false,true]);
  assert.equal((await send('publications/'+one.id)).publication.standard,true);
  const legacy=await publish(await add(uniform,report));
  assert.equal(legacy.standard,undefined);
  assert.equal((await send('publications/'+legacy.id)).publication.standard,undefined);
  const unsupported=await publish(await add(sat,report2));
  const oldWiki=(await send('publications/'+unsupported.id)).publication;
  assert.equal(oldWiki.standard,undefined);
  assert.equal(oldWiki.structureLines.at(-1).standard,undefined);
});

test('legacy readings require the exact verified source, v57 report and matching archive',async t=>{
  const {send,add,publish,env}=await fixture(t);
  const legacy=await publish(await add(sat,await scan(sat)),'57');
  const [[source,zip],[other,different]]=Object.entries(verifiedEditions);
  const read=async()=>(await send('publications')).publications.find(x=>x.id===legacy.id);
  assert.equal((await read()).standard,undefined);
  const sql=(query,...args)=>env.DB.prepare(query).bind(...args,legacy.id).run();
  for(const [key,payload,complete,expected] of [
      [source,zip,1,true],[source,different,1,undefined],[other,zip,1,undefined],[source,zip,0,undefined]]){
    sql("UPDATE publications SET proof_stats=json_set(proof_stats,'$.sourceHash',?,'$.complete',json(?)) WHERE id=?",key,complete?'true':'false');
    sql('UPDATE publication_python SET source_hash=?,payload_hash=? WHERE publication_id=?',key,payload);
    const record=await read();
    assert.equal(record.standard,expected);
    assert.equal(record.structure,'S');
    assert.doesNotMatch(JSON.stringify(record),new RegExp(key+'|'+payload));
    const full=(await send('publications/'+legacy.id)).publication;
    assert.equal(full.standard,expected);
    assert.equal(full.editions[0].standard,expected);
  }
});

test('FS, standard and saturation are independent, including partial proof readings',()=>{
  const rows=[{value:'S',standard:true,freeSlots:false},null,
    {value:'N',steps:['S',null,'N'],standard:false,freeSlots:true}];
  const report={structure:'N',standard:false,freeSlots:false,structureLines:rows};
  const unpack=record=>readStructure({structure_lines:packStructure(record)});
  assert.deepEqual(unpack(report),report);
  assert.equal(packStructure({...report,freeSlots:true}),null);
  assert.equal(packStructure({...report,freeSlots:'true'}),null);
  assert.equal(packStructure({structure:'S',structureLines:[{value:'S',freeSlots:'false'}]}),null);
  const incomplete={structure:'?',structureLines:[...rows,{value:'?'}]};
  assert.equal(packStructure({...incomplete,freeSlots:true,standard:true}),null);
  assert.deepEqual(unpack({...incomplete,freeSlots:false,standard:false}),incomplete);
  for (const fs of [true,false]) for (const std of [true,false,undefined]) {
    const record={structure:'U',structureLines:[{value:'U'}],freeSlots:fs,
      ...(std===undefined?{}:{standard:std})};
    assert.deepEqual(unpack(record),record);
  }
  assert.equal(readStructure({structure_lines:'S|S,S|1'}).freeSlots,undefined);
});

for(const kernel of ['58','59'])test('v'+kernel+' publications need matching archives to expose free-slot readings',async t=>{
  const {send,add,publish,env}=await fixture(t);
  const report=plain(await inspectStructure(uniform,python,tmpdir(),kernel));
  assert.equal(report.freeSlots,true);
  assert.equal(report.standard,true);
  assert.equal(report.structure,'U');
  const draft=await add(uniform,report);
  assert.equal(draft.freeSlots,true);
  assert.equal((await send('drafts')).drafts[0].freeSlots,true);
  const fresh=await publish(draft,kernel);
  assert.equal(fresh.freeSlots,true);
  assert.equal(fresh.standard,true);
  for(const query of ['', '?history=1','?map=1']){
    const row=(await send('publications'+query)).publications.find(p=>p.id===fresh.id);
    assert.equal(row.freeSlots,true);
    assert.equal(row.standard,true);
    assert.equal(row.structureKernel,undefined);
  }
  const read=async id=>(await send('publications/'+id)).publication;
  const current=await read(fresh.id);
  assert.equal(current.freeSlots,true);
  assert.equal(current.editions[0].freeSlots,true);
  const mixed=structuredClone(report);
  mixed.freeSlots=false;
  mixed.structureLines.at(-1).freeSlots=false;
  const late=await send('drafts/'+draft.id+'/structure','PUT',
    {revision:draft.revision,sourceHash:hash(uniform),report:mixed});
  assert.equal(late.freeSlots,false);
  const updated=await read(fresh.id);
  assert.equal(updated.freeSlots,false);
  assert.equal(updated.structureLines.at(-1).freeSlots,false);
  const older=await publish(await add(uniform,mixed),'57');
  assert.equal(older.freeSlots,undefined);
  assert.equal(older.standard,true);
  assert.equal((await read(older.id)).structureLines.at(-1).freeSlots,undefined);
  env.DB.prepare("UPDATE publication_python SET source_hash=? WHERE publication_id=?").bind(hash('stale'),fresh.id).run();
  const stale=await read(fresh.id);
  assert.equal(stale.freeSlots,undefined);
  assert.equal(stale.structureLines.at(-1).freeSlots,undefined);
});


test('v60 stores domain and injection independently and keeps uncertainty distinct from a repeated input',()=>{
  const roundTrip=report=>{
    const packed=packStructure(report);
    assert.ok(packed);
    assert.deepEqual(readStructure({structure_lines:packed}),report)
  };
  const base={structure:'S',saturationVersion:60,saturationBadge:'S12I2',structureLines:[
    {value:'S',saturationBadge:'S0I0'},null,{value:'S',steps:['S',null,'S'],saturationBadge:'S12I1'},
    {value:'S',saturationBadge:'S2I2'}
  ]};
  roundTrip(base);
  for(const [value,saturationBadge,summary] of [
      ['S','S2','S12'],['U','I0','I2'],['N','',''],['?',null,null]]){
    roundTrip({...base,structure:value,saturationBadge:summary,adaGenerated:true,
      structureLines:[...base.structureLines,{value,saturationBadge}]})
  }
  for(const bad of ['S2I2','S12I0','S12I2A','S12','I2',false])
    assert.equal(packStructure({...base,saturationBadge:bad}),null);
  for(const bad of ['S0I2','S1I2','I0','S0I0A',undefined])
    assert.equal(packStructure({...base,structureLines:[{value:'S',saturationBadge:bad}]}),null)
});

test('v60 draft credit stays private and public saturation badges require a matching edition archive',async t=>{
  const {send,add,publish,env}=await fixture(t);
  const report={structure:'S',saturationVersion:60,saturationBadge:'S0I0',adaGenerated:true,
    structureLines:[{value:'S',saturationBadge:'S0I0'},{value:'S',saturationBadge:'S0I0'},null,
      {value:'S',saturationBadge:'S0I0'}]};
  const draft=await add(sat,report);
  assert.equal(draft.saturationBadge,'S0I0');
  assert.equal(draft.adaGenerated,true);
  assert.equal((await send('drafts')).drafts[0].adaGenerated,true);
  const fresh=await publish(draft,'60');
  assert.equal(fresh.adaGenerated,false);
  assert.equal(fresh.saturationBadge,'S0I0');
  const read=async id=>(await send('publications/'+id)).publication;
  for(const query of ['', '?history=1','?map=1']){
    const row=(await send('publications'+query)).publications.find(p=>p.id===fresh.id);
    assert.equal(row.saturationBadge,'S0I0');
    assert.equal(row.adaGenerated,false);
    assert.equal(row.standard,undefined);
    assert.equal(row.freeSlots,undefined)
  }
  const wiki=await read(fresh.id);
  assert.equal(wiki.adaGenerated,false);
  assert.equal(wiki.editions[0].saturationBadge,'S0I0');
  assert.deepEqual(wiki.structureLines,report.structureLines);
  const other=await publish(await add(sat,report),'59');
  assert.equal(other.saturationVersion,undefined);
  assert.equal((await read(other.id)).structureLines,undefined);
  assert.equal(other.structure,undefined);
  env.DB.prepare("UPDATE publication_python SET source_hash=? WHERE publication_id=?").bind(hash('stale'),fresh.id).run();
  const stale=await read(fresh.id);
  assert.equal(stale.saturationBadge,undefined);
  assert.equal(stale.structureLines,undefined)
});

test('v60 shared display combines the maximal domain and weakest injection with verified credit',()=>{
  const window={},document={currentScript:{src:origin+'/assets/structure-badge.js'},
    createElement:()=>({dataset:{},setAttribute(){}})};
  runInNewContext(readFileSync(new URL('../public/assets/structure-badge.js',import.meta.url),'utf8'),{window,document,URL});
  const {combineBadges,editionBadge}=window.ADAStructure;
  for(const [first,second,want] of [['S12I0','S2I1','S12I1'],['I2','S3I0','I2'],['I0','S2',''],
      ['S2I2','S4','S4'],['S2I1',null,null],['I1','I2','I2']]){
    const value=combineBadges([first,second]);
    assert.equal(value,want);
    for(const adaGenerated of [true,false]){
      const mark=editionBadge({saturationVersion:60,saturationBadge:value,adaGenerated});
      assert.equal(mark?.dataset.saturationBadge??'',(want??'')+(adaGenerated?'A':''))
    }
  }
});


test('the badge format and the selected kernel are independent, and both round-trip',async t=>{
  const {send,add,publish}=await fixture(t);
  for(const kernel of ['53','54','55','57','58','59','60','61','62','63','64','65']){
    const report={structure:'S',saturationVersion:60,saturationKernel:kernel,saturationBadge:'S0I0',adaGenerated:false,
      structureLines:[{value:'S',saturationBadge:'S0I0'},{value:'S',saturationBadge:'S0I0'},null,
        {value:'S',saturationBadge:'S0I0'}]};
    const draft=await add(sat,report);
    const edition=await publish(draft,kernel);
    const wiki=(await send('publications/'+edition.id)).publication;
    for(const row of [draft,edition,wiki,wiki.editions[0]]){
      assert.equal(row.saturationVersion,60);
      assert.equal(row.saturationKernel,kernel);
      assert.equal(row.saturationBadge,'S0I0');
    }
  }
});
