import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {supportedKernels} from '../worker/checker-versions.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const cache=read('tools/editor_inheritance_cache.js');
const editor=read('public/editor/index.html');
const globals={TextEncoder,crypto,CompressionStream,DecompressionStream,Blob,Response,atob,btoa};
function contextCode(text){
  const start=text.indexOf('async function adaPlanHash(');
  const end=text.indexOf('function createADAEngine(emit)',start);
  assert.ok(start>=0&&end>start);
  return text.slice(start,end);
}
const editorCode=contextCode(editor);
function fixture(kernel='60'){
  const parent={alias:'P',title:'Parent',source:'Theory 1 (Parent).',inherited:true,publicationId:'parent'};
  const input={alias:'P',title:'Parent',lines:['Theory Parent'],numbers:['1'],names:{},labels:{}};
  const plan={boolean:false,imports:[{...input,...parent}]};
  const controller=new AbortController();
  const sources={},items=[parent],importPayload=[input];
  const script=editorCode+'\n'+cache+'\n({checkedPublicationContexts,publicationInputs,writeADAContext,use:j=>inheritanceJob=j})';
  const host=runInNewContext(script,{...globals,sources,kernelVersion:kernel,importList:()=>items,importPayload});
  const job=host.use({items,imports:importPayload,version:kernel,selected:sources,
    boolean:false,signal:new AbortController().signal});
  const get=()=>host.checkedPublicationContexts(plan,controller.signal,kernel);
  return {host,job,controller,plan,get};
}

test('editor contexts pass the publication worker plan and Python module guards on every kernel',async()=>{
  for(const kernel of supportedKernels){
    const {host,job,plan,get}=fixture(kernel);
    if(+kernel>=57)plan.imports[0].replayLines=job.imports[0].replayLines={'1':[['choice']]};
    const snapshot={format:1,bindings:[['P','Parent']],editorReplay:kernel,
      pythonImports:['imported_1 = ada.argument()'],...(kernel==='53'?{}:{kernel})};
    job.context=await host.writeADAContext(job.imports,false,snapshot);
    const candidates=await get();
    assert.equal(candidates.length,1);
    assert.equal(candidates[0].kernel,kernel);
    const file='public/assets/python-export'+(kernel==='53'?'':'-v'+kernel)+'.js';
    const code=JSON.parse('"'+contextCode(read(file))+'"');
    const restore=runInNewContext(code+'\nreadADAContext',globals);
    const result=await restore(plan.imports,false,candidates);
    assert.equal(result?.editorReplay,kernel);
    const changed=[{...plan.imports[0],lines:['Theory Changed']}];
    assert.equal(await restore(changed,false,candidates),undefined);
    const invalid=await host.writeADAContext(job.imports,false,{...snapshot,pythonImports:[]});
    assert.equal(await restore(plan.imports,false,[invalid]),undefined);
  }
});

test('publication refuses stale or mismatched editor state and file-supplied contexts',async()=>{
  const {job,plan,get}=fixture();
  const [original]=plan.imports;
  original.context={planHash:'invalid',gzip:'file'};
  assert.equal((await get()).length,0);
  job.context={planHash:'checked',gzip:'worker'};
  for(const change of [{publicationId:'another'}, {inherited:false}, {source:'Another'}, {title:'Other'},
      {python:true}, {branch:'1'}, {useBoolean:true}, {alias:'Q'}, {lines:['Other']},
      {numbers:['2']}, {names:{law:1}}, {labels:{1:'law'}}, {replayLines:{1:[]}}]){
    plan.imports[0]={...original,...change};
    assert.equal((await get()).length,0,JSON.stringify(change));
  }
  plan.imports[0]=original;
  assert.equal((await get())[0].gzip,'worker');
  job.version='59';
  assert.equal((await get()).length,0);
  job.version='60';
  job.failure={importError:'Failed'};
  assert.equal((await get()).length,0);
});

test('publication waits for existing preparation, handles cancellation and checks the active job again',async()=>{
  for(const state of ['ready','cancel','replaced']){
    const {host,job,controller,get}=fixture();
    let finish;
    job.ready=new Promise(resolve=>finish=resolve);
    const pending=get();
    if(state==='cancel'){
      controller.abort();
      await assert.rejects(pending,error=>error.name==='AbortError');
    }else{
      if(state==='replaced')host.use(null);
      job.context={planHash:'checked',gzip:'worker'};
      finish();
      assert.equal((await pending).length,state==='ready'?1:0);
    }
  }
});

test('a cold editor shares a published context only after the worker accepted the full prefix',async()=>{
  const parent={alias:'P',title:'Parent',source:'Theory 1 (Parent).',inherited:true,publicationId:'parent'};
  const input={alias:'P',title:'Parent',lines:['Theory Parent'],numbers:['1'],names:{},labels:{}};
  const context={length:1,kernel:'60',planHash:'expected',gzip:'public'};
  for(const accepted of [true,false]){
    const signal=new AbortController().signal;
    const requests=[],worker={
      postMessage(packet){
        if(packet.id==='inherit-prepare'){
          requests.push(packet);
          this.onmessage({data:{kind:'result',rows:[],reusedImports:accepted?1:0}})
        }else this.onmessage({data:{kind:'ready'}})
      },
      terminate(){}
    };
    const api=runInNewContext(cache+'\n({analyseImports})',{...globals,setTimeout,clearTimeout,
      window:{adaContexts:{async resolve(items,mode,opts){
        assert.equal(items[0],parent);
        assert.equal(opts.kernel,'60');
        assert.equal(opts.forPython,true);
        return [context]
      }}},
      $:()=>({textContent:'editor kernel'}),inPage:false,workerEngine:()=>worker,packed:'runtime'});
    const job={items:[parent],imports:[input],importProofs:[[]],version:'60',selected:{},boolean:false,signal};
    await api.analyseImports(job,false);
    assert.equal(requests.length,1);
    assert.equal(requests[0].contexts[0],context);
    assert.equal(job.context,accepted?context:undefined);
  }
});

test('the publication worker can take a reduced context if per-line display rows exceed limits',async()=>{
  const {host,job,plan,get}=fixture();
  job.snapshot={format:1,bindings:[['P','Parent']],scopes:[{}],kernel:'60',pythonImports:['imported_1 = ada.argument()'],
    languageEdits:[],languageImports:[],editorReplay:'60'};
  const candidates=await get();
  const {snapshot:reduced}=host.publicationInputs(plan,candidates);
  assert.throws(()=>host.publicationInputs({...plan},candidates),/changed/);
  assert.equal(host.publicationInputs(plan,[{...candidates[0]}]).snapshot,undefined);
  assert.deepEqual(Array.from(reduced.pythonImports),job.snapshot.pythonImports);
  assert.equal(reduced.languageImports,undefined);
  assert.equal(job.snapshot.editorReplay,'60');
});

test('adding one more theory can reuse a checked prefix only with identical bindings and kernel',async()=>{
  const scripts='\n({analysisKey,keepAnalysis,checkedImportPrefix})';
  const api=runInNewContext(cache+scripts,{...globals,$:()=>({textContent:'editor'})});
  const base={items:[{source:'A',publicationId:'1',inherited:true}],imports:[{alias:'A',lines:['Theory A']}],
    signal:new AbortController().signal,selected:{'ada.py':'kernel'},version:'60',boolean:false};
  const context={length:1,gzip:'checked'};
  api.keepAnalysis({...base,key:await api.analysisKey(base),context});
  const child={...base,items:[...base.items,{source:'B'}],imports:[...base.imports,{alias:'B'}]};
  const lookup=async job=>api.checkedImportPrefix({...job,key:await api.analysisKey(job)});
  assert.equal(await lookup(child),context);
  assert.equal(await lookup({...child,imports:[{...base.imports[0],alias:'Changed'},child.imports[1]]}),undefined);
  assert.equal(await lookup({...child,items:[{...base.items[0],publicationId:'2'},child.items[1]]}),undefined);
  assert.equal(await lookup({...child,selected:{'ada.py':'other'},version:'59'}),undefined);
});
