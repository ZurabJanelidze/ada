import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.mjs';
import {manuscriptDeclarations,structureShape} from '../worker/declarations.mjs';
import {checkerVersion} from '../worker/checker-versions.mjs';
import {fixtureImports,fixturePython,makeEnv} from './backend-env.mjs';
import {partition,revisionOrder,serializeBook} from '../worker/split-plan.mjs';

const base=`Theory 1 (Order).
# Section (Assumptions):
Formulators 1.1. P(), Q(), a.
Axiom 1.2. P(a).
Axiom 1.3 (lifting). For any x, if P(x) then Q(x).
# Section (Consequences):
Theorem 1.4 (image). Q(a).
Conclude by lifting with a: Q(a). QED.`;
const child='Theory 2 (Inherited).\nTheorem 2.1 (result). Q(a).\nConclude as in Base.image. QED.';
const grandchild='Theory 3 (Further).\nTheorem 3.1. Q(a).\nConclude as in Child.result. QED.\nTheorem 3.2. Q(a).\nConclude as in Base.image. QED.';
const part=(id,title)=>({id,title,abstract:title+' summary',msc:'03C10',author:'unauthorised'});
const plan={parts:[part('p1','Assumptions'),part('p2','Consequences')],
  assignments:{'1.1':'p1','1.2':'p1','1.3':'p1','1.4':'p2'}};
function check(raw){
  const body=raw.replace(/^\/\/ @(imports|cover|displays|proofs) [^\n]*\n/gm,'');
  const {counts,stamps}=manuscriptDeclarations(body,fixtureImports(raw));
  const kernel='60';
  return {proofStats:{kernel,version:checkerVersion(kernel),sourceHash:createHash('sha256').update(raw).digest('hex'),
    axioms:counts.axioms,theorems:counts.theorems,confirmed:counts.theorems,stamps,complete:true},
    python:{...fixturePython(raw),boolean:false,kernel}};
}
async function fixture(t,baseDisplays){
  const env=makeEnv(),db=env.DB;
  t.after(()=>db.close());
  async function call(path,cookie,data,status=200){
    const origin='https://library.example';
    const res=await worker.fetch(new Request(origin+'/api/'+path,{
      headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie||''},
      method:data?'POST':'GET',body:data&&JSON.stringify(data)}),env);
    const result=await res.json();
    assert.equal(res.status,status,path+' '+(result.error||''));
    return {...result,cookie:res.headers.get('set-cookie')?.split(';')[0]};
  }
  const register=async username=>(await call('register',null,{username,password:'paper and pencil'},201)).cookie;
  const author=await register('author'),other=await register('another');
  async function publish(cookie,body,alias,imports=[]){
    const cover={title:alias,author:cookie===author?'First author':'Second author',address:'Stellenbosch',abstract:alias+' summary',msc:'03B10'};
    const displays=alias==='Base'?baseDisplays:undefined;
    const raw=(imports.length?'// @imports '+JSON.stringify(imports)+'\n':'')+
      (displays?'// @displays v1 '+JSON.stringify(displays)+'\n':'')+'// @cover v1 '+JSON.stringify(cover)+'\n'+body;
    const structureReport={structure:'S',saturationVersion:60,saturationKernel:'60',saturationBadge:alias==='Base'?'S2I1':'S0I0',
      structureLines:structureShape(body).lines.map((line,i)=>line&&({value:'S',saturationBadge:alias==='Base'&&i===6?'S2I1':'S0I0',
        ...(line.steps?{steps:line.steps.map(step=>step==null?null:'S')}:{})}))};
    const {draft}=await call('drafts',cookie,{raw,title:alias,structureReport},201);
    const {publication}=await call('publications',cookie,{...check(raw),draftId:draft.id,revision:1,summary:cover.abstract},201);
    return {alias,source:body,title:alias,publicationId:publication.id,parents:imports.map(p=>p.alias),filename:alias+'.ada',
      inherited:true,...(displays?{displays}:{})};
  }
  const a=await publish(author,base,'Base'),b=await publish(other,child,'Child',[a]);
  const c=await publish(other,grandchild,'Top',[a,b]);
  const path='publications/'+a.publicationId+'/split';
  const graph=await call(path,author);
  const start=async (p=plan,status=200)=>call(path,author,{plan:p,fingerprint:graph.fingerprint},status);
  const next=job=>call(path+'/'+job+'/next',author,{});
  return {db,call,author,other,a,b,c,path,graph,start,next,publish};
}

test('split permissions, coverage, required metadata and review isolation',async t=>{
  const {path,author,other,graph,call,start,db}=await fixture(t);
  assert.deepEqual(graph.dependents.map(x=>x.title),['Child','Top']);
  assert(graph.edges.some(e=>e.from==='1.3'&&e.to==='1.4'));
  await call(path,null,null,401);
  await call(path,other,null,403);
  await call(path,other,{plan,fingerprint:graph.fingerprint},403);
  await start({...plan,assignments:{}},422);
  for(const key of ['msc','abstract','title'])await start({...plan,parts:[plan.parts[0],{...plan.parts[1],[key]:' '}]},422);
  const {job}=await start();
  assert.equal((await start()).job,job);
  assert.deepEqual((await call(path,author)).savedPlan.assignments,plan.assignments);
  for(const action of ['next','check','commit'])await call(path+'/'+job+'/'+action,other,{},404);
  await call(path+'/'+job+'/commit',author,{},409);
  assert.equal(db.prepare('SELECT COUNT(*) FROM publications').first('COUNT(*)'),3);
});

test('parts retain grouped conjunctions without switching the grammar of older dependents',async t=>{
  const {path,author,call,start,next}=await fixture(t,{enabled:true,entries:[],groupedConjunction:true});
  const {job,total}=await start(),target=path+'/'+job;
  const chain=[];
  for(let i=0;i<total;i++){
    const {edition:{id,raw}}=await next(job);
    const local=JSON.parse(raw.match(/^\/\/ @displays v1 (.+)$/m)?.[1]||'{}');
    assert.equal(local.groupedConjunction===true,i<2);
    const imports=fixtureImports(raw);
    assert.deepEqual(imports.map(item=>item.displays?.groupedConjunction===true),chain);
    chain.push(i<2);
    await call(target+'/check',author,{id,...check(raw)});
  }
  await call(target+'/commit',author,{},201);
});

test('commit the entire checked tree once and preserve drafts, histories, credits, ownership and replay',async t=>{
  const {path,author,graph,call,start,next,db,a,b,c}=await fixture(t);
  const original=table=>db.prepare('SELECT id,raw FROM '+table+' ORDER BY id').all().results;
  const drafts=original('drafts'),publications=original('publications');
  const {job,total,parts}=await start(),target=path+'/'+job;
  assert.equal(total,4);
  assert.deepEqual(parts.map(p=>p.parents),[[],['p1']]);
  const outputs=[];
  for(let n=0;n<total;n++){
    const {edition,position}=await next(job);
    assert.equal(position,n);
    assert.equal(edition.kernel,'60');
    const {id,raw}=edition;
    if(!n){
      await call(target+'/check',author,{id,...check(raw+' ')},409);
      assert.equal((await next(job)).edition.id,id);
    }
    await call(target+'/check',author,{id,...check(raw),raw:'Injected',author:'Injected'});
    outputs.push(edition);
  }
  assert.equal((await next(job)).ready,true);
  assert.deepEqual(original('publications'),publications);
  assert.deepEqual(original('drafts'),drafts);
  const [p,q,r,s]=outputs;
  assert.deepEqual(outputs.map(o=>o.ancestors),[[],[p.id],[p.id,q.id],[p.id,q.id,r.id]]);
  assert.deepEqual(outputs.map(o=>o.version),['v2','v1','v2','v2']);
  for(const edition of [p,q]){
    const cover=JSON.parse(edition.raw.match(/^\/\/ @cover v1 (.*)$/m)[1]);
    assert.equal(cover.author,'First author');assert.equal(cover.address,'Stellenbosch');
    assert.equal(cover.title,edition.title);assert.equal(cover.abstract,edition.title+' summary');assert.equal(cover.msc,'03C10');
  }
  assert.match(q.raw,/Assumptions\.lifting/);
  assert.match(r.raw,/Consequences\.image/);
  assert.match(s.raw,/Consequences\.image/);
  assert(!s.raw.includes('Base.image'));
  assert.deepEqual(fixtureImports(s.raw).map(item=>item.alias),['Assumptions','Consequences','Child']);
  db.prepare("CREATE TRIGGER fail_split BEFORE INSERT ON publication_python BEGIN SELECT RAISE(ABORT,'fail'); END").run();
  await call(target+'/commit',author,{},500);
  assert.deepEqual(original('publications'),publications);assert.deepEqual(original('drafts'),drafts);
  assert.equal((await call(target+'/receipt',author)).result,null);
  db.prepare('DROP TRIGGER fail_split').run();
  const {result}=await call(target+'/commit',author,{},201);
  assert.deepEqual((await call(target+'/receipt',author)).result,result);
  assert.deepEqual((await call(target+'/commit',author,{})).result,result);
  assert.deepEqual([...result.parts,...result.dependents].map(x=>x.id),outputs.map(o=>o.id));
  const rows=outputs.map(o=>db.prepare('SELECT * FROM publications WHERE id=?').bind(o.id).first());
  assert.deepEqual(rows.map(r=>r.author),['author','author','another','another']);
  assert.deepEqual(rows.map(r=>JSON.parse(r.parents)),[[],[p.id],[q.id],[r.id]]);
  for(const [i,row] of rows.entries()){
    assert.equal(row.raw,outputs[i].raw);
    const pub=(await call('publications/'+row.id,author)).publication;
    assert.equal(pub.split.by,'author');assert.equal(pub.split.source,a.publicationId);
    assert.equal(pub.split.previous,[a,a,b,c][i].publicationId);
    assert.equal(pub.latestId,row.id);
    assert.equal(pub.saturationBadge,i===1?'S2I1':'S0I0');
    assert(db.prepare('SELECT 1 FROM publication_python_parts WHERE publication_id=?').bind(row.id).first());
  }
  for(const table of ['publications','drafts'])for(const old of table==='drafts'?drafts:publications)
    assert.equal(db.prepare('SELECT raw FROM '+table+' WHERE id=?').bind(old.id).first('raw'),old.raw);
  assert.equal(original('publications').length,7);
  assert.equal(db.prepare('SELECT 1 FROM split_editions').first(),null);
  await call(path,author,null,409);
});

test('newly inheriting theory invalidates a review',async t=>{
  const {call,start,publish,author,other,a,path}=await fixture(t);
  const {job}=await start();
  await publish(other,child,'Late',[a]);
  await call(path+'/'+job+'/next',author,{},409);
  await call(path+'/'+job+'/commit',author,{},409);
  await start(plan,409);
});

test('quotient must be a tree, including opposite edges and cycles with shortcuts',()=>{
  const nodes=['a','b','c'].map(id=>({id,kind:'result'}));
  const parts=nodes.map(({id},i)=>part('p'+(i+1),id)),assignments={a:'p1',b:'p2',c:'p3'};
  const verify=(...pairs)=>partition({nodes,edges:pairs.map(([from,to])=>({from,to}))},{parts,assignments},()=>{});
  assert.throws(()=>verify('ab'),/disconnected/);
  assert.throws(()=>verify('ab','ba','bc'),/cycle/);
  assert.throws(()=>verify('ab','ac','bc'),/cycle/);
  assert.deepEqual(verify('ba','ca','ca').ordered.map(o=>o.id),['p2','p3','p1']);
});

test('preserve pins through historical intermediate editions',()=>{
  const row=(id,edition,latest,ancestors)=>({id,edition,latest,ancestors,next:edition+1});
  const rows=[row('a',1,'a',[]),row('b1',1,'b2',['a']),row('b2',2,'b2',['a']),row('c',1,'c',['a','b1'])];
  assert.deepEqual(revisionOrder(rows,'a').map(o=>[o.oldId,o.version]),[['b1','v3'],['b2','v4'],['c','v2']]);
});

test('two independent parts may feed the continuation, and all retain the original external prerequisite',async t=>{
  const {call,publish,author,db}=await fixture(t);
  const foundation=await publish(author,'Theory 4 (Language).\nFormulators 4.1. P(), Q(), a.','Language');
  const original=await publish(author,[
    'Theory 5 (Argument).','Axiom 5.1 (given). P(a).',
    'Axiom 5.2 (lift). For any x, if P(x) then Q(x).',
    'Theorem 5.3. Q(a).','Then P(a) by given. Conclude by lift with a: Q(a). QED.'
  ].join('\n'),'Argument',[foundation]);
  const path='publications/'+original.publicationId+'/split';
  const {fingerprint}=await call(path,author);
  const plan={parts:[part('p3','Application'),part('p1','Evidence'),part('p2','Rule')],
    assignments:{'5.1':'p1','5.2':'p2','5.3':'p3'}};
  const {job,parts}=await call(path,author,{fingerprint,plan});
  assert.deepEqual(parts[0].parents.sort(),['p1','p2']);
  const prefix=path+'/'+job;
  for(let i=0;i<3;i++){
    const {edition}=await call(prefix+'/next',author,{});
    assert.equal(edition.ancestors[0],foundation.publicationId);
    assert.equal(edition.ancestors.length,i===2?3:1);
    await call(prefix+'/check',author,{id:edition.id,...check(edition.raw)});
  }
  const {result}=await call(prefix+'/commit',author,{},201);
  const [join,a,b]=result.parts;
  assert.equal(join.version,'v2');assert.equal(join.title,'Application');
  assert.equal(a.version,'v1');assert.equal(b.version,'v1');
  const published=db.prepare('SELECT raw,parents FROM publications WHERE id=?').bind(join.id).first();
  assert.deepEqual(JSON.parse(published.parents).sort(),[a.id,b.id].sort());
  assert.match(published.raw,/Then P\(a\) by Evidence\.given\. Conclude by Rule\.lift/);
});

test('finish one part at a time and resume after an interrupted inheritance write',async t=>{
  const {db,author,start,call,next,path,a}=await fixture(t);
  const {job}=await start();
  const prefix=path+'/'+job;
  const pending=()=>db.prepare('SELECT id,raw,parents FROM split_editions WHERE job=? AND position=1').bind(job).first();
  const original=db.prepare('SELECT raw FROM publications WHERE id=?').bind(a.publicationId).first('raw');
  const {edition}=await next(job);
  await call(prefix+'/check',author,{id:edition.id,...check(edition.raw)});
  const local=pending();
  assert.equal(local.parents,'null');
  assert.deepEqual(fixtureImports(local.raw),[]);
  // A guessed output ID and a report about the local stub cannot approve it.
  await call(prefix+'/check',author,{id:local.id,...check(local.raw)},409);
  db.prepare("CREATE TRIGGER stop_part BEFORE UPDATE OF raw ON split_editions BEGIN SELECT RAISE(ABORT,'stop'); END").run();
  await call(prefix+'/next',author,{},500);
  assert.deepEqual(pending(),local);
  assert.equal(db.prepare('SELECT raw FROM publications WHERE id=?').bind(a.publicationId).first('raw'),original);
  await call(prefix+'/commit',author,{},409);
  db.prepare('DROP TRIGGER stop_part').run();
  const saved=await call(path,author);
  const resumed=await start(saved.savedPlan);
  assert.equal(resumed.job,job);
  const {edition:part,position}=await next(job);
  assert.equal(position,1);
  assert.equal(part.id,local.id);
  assert.deepEqual(fixtureImports(part.raw).map(item=>item.publicationId),[edition.id]);
  assert.equal((await next(job)).edition.raw,part.raw);
  assert.equal(pending().raw,part.raw);
  await call(prefix+'/check',author,{id:part.id,...check(part.raw)});
  assert.equal((await next(job)).position,2);
});

test('a large part exchanges its private blocks atomically and cleans up on a changed partition',async t=>{
  const {db,publish,author,call}=await fixture(t);
  db.prepare("INSERT INTO workspace_unlimited(owner) SELECT id FROM accounts WHERE username='author'").run();
  const language=await publish(author,'Theory 4.\nFormulators 4.1. P, Q.\n# '+' vocabulary'.repeat(5000),'Language');
  const source=await publish(author,[
    'Theory 5.','Axiom 5.1 (given). P.','# '+' detail'.repeat(260000),
    'Theorem 5.2. P.','Conclude by given: P. QED.'
  ].join('\n'),'Large',[language]);
  const path='publications/'+source.publicationId+'/split';
  const {fingerprint}=await call(path,author);
  const plan={parts:[part('p1','Premise'),part('p2','Result')],assignments:{'5.1':'p1','5.2':'p2'}};
  const {job}=await call(path,author,{fingerprint,plan});
  const rows=()=>db.prepare('SELECT raw,parents FROM split_editions WHERE job=? ORDER BY position').bind(job).all().results;
  const blocks=key=>db.prepare('SELECT COUNT(*) n FROM workspace_source_parts WHERE source=?').bind(key).first('n');
  const initial=rows();
  assert(initial.every(r=>r.parents==='null'));
  const {edition:first}=await call(path+'/'+job+'/next',author,{});
  assert.deepEqual(fixtureImports(first.raw),[language]);
  await call(path+'/'+job+'/check',author,{id:first.id,...check(first.raw)});
  const stub=rows()[1].raw;
  assert(blocks(stub)>0);
  db.prepare("CREATE TRIGGER fail_block BEFORE INSERT ON workspace_source_parts BEGIN SELECT RAISE(ABORT,'stop'); END").run();
  await call(path+'/'+job+'/next',author,{},500);
  assert.equal(rows()[1].raw,stub);
  assert(blocks(stub)>0);
  db.prepare('DROP TRIGGER fail_block').run();
  const {edition:second}=await call(path+'/'+job+'/next',author,{});
  const replacement=rows()[1].raw;
  assert.notEqual(stub,replacement);
  assert.equal(blocks(stub),0);
  assert(blocks(replacement)>0);
  assert.deepEqual(fixtureImports(second.raw).map(p=>p.publicationId),[language.publicationId,first.id]);
  assert.equal((await call(path+'/'+job+'/next',author,{})).edition.raw,second.raw);
  plan.parts[1].title='Revised result';
  await call(path,author,{fingerprint,plan});
  assert.equal(blocks(replacement),0);
  assert.equal(rows().length,0);
});

test('flattened imports retain order, escaping and the unpacked UTF-8 byte limit',async()=>{
  const cover={title:'Part'},body='Theory 1.';
  const build=imports=>serializeBook({cover,body,imports});
  const small=[{source:'\u2028\u0085\u2029'}];
  const raw=await build(small);
  assert(!/[\u2028\u0085\u2029]/.test(raw));
  assert.deepEqual(fixtureImports(raw),small);
  const large=[...small,{source:'∃'.repeat(33000)},{source:'last'}];
  const compressed=await build(large);
  assert.match(compressed,/^\/\/ @imports \{"gzip"/);
  assert.deepEqual(fixtureImports(compressed),large);
  const item={source:'∃'.repeat(1024*1024)};
  await assert.rejects(build([item,item,item,item]),/12 MB/);
  await assert.rejects(build(Array(31).fill(item)),/30 inherited/);
});

test('refresh fetches only authorized split metadata and a saved plan without reading the manuscript',async t=>{
  const {db,path,author,other,call,graph,start,a}=await fixture(t);
  const local=path+'?graph=local';
  await call(local,null,null,401);
  await call(local,other,null,403);
  const {publication}=await call('publications/'+a.publicationId,author);
  const opened=await call(local,author);
  assert.equal(opened.sourceHash,publication.proofStats.sourceHash);
  assert.deepEqual(opened.ancestors,publication.ancestors);
  assert.equal(opened.fingerprint,graph.fingerprint);
  assert.deepEqual(opened.dependents,graph.dependents);
  assert.equal(opened.savedPlan,undefined);
  const {job}=await start();
  const prepare=db.prepare;
  const queries=[];
  db.prepare=sql=>{queries.push(sql);return prepare(sql)};
  const refreshed=await call(local,author);
  assert.deepEqual(refreshed.savedPlan.assignments,plan.assignments);
  for(const key of ['raw','nodes','edges','references','outputs','job'])assert(!Object.hasOwn(refreshed,key));
  assert.equal((await start(refreshed.savedPlan)).job,job);
  db.prepare=prepare;
  assert(!queries.some(sql=>/\braw\b|workspace_source_parts|\bsplit_editions\b/i.test(sql)));
  const forged={parts:plan.parts,assignments:{...plan.assignments,'1.3':'p2','1.4':'p1'}};
  await call(path,author,{fingerprint:opened.fingerprint,plan:forged,edges:[]},422);
  assert.equal((await start(refreshed.savedPlan)).job,job);
});
