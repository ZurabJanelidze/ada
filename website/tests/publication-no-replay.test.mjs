import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {supportedKernels} from '../worker/checker-versions.mjs';
import checker from '../worker/checker.json' with {type:'json'};

// Publish and Update share verifyEdition. Run its real orchestration with
// instrumented editor workers, script loader and catalogue context lookup.
const source=readFileSync(new URL('../public/assets/cloud-editor.js',import.meta.url),'utf8')
  .replace('window.ADACloud =','window.testing={publicationChecker,verifyEdition}; window.ADACloud =');
function fixture(kernel='60',{declarations=false,parents=['first','second']}={}){
  const trace=[],scripts=[],messages=[],progress=[];
  const claims=declarations?[]:[{stamp:'3.1',at:0,num:'1',index:0}];
  const plan={boolean:false,lines:['Theorem'],numbers:['1'],claims,
    imports:parents.map(id=>({publicationId:id,inherited:true,proofs:[{},{}]}))};
  const model={verification:plan,rows:claims,counts:{theorems:claims.length,axioms:0}};
  const contexts=[{length:parents.length,kernel,planHash:'checked',gzip:'complete'}];
  const result={kernel,complete:true,reusedImports:parents.length,confirmed:claims.length,
    stamps:claims.map(c=>c.stamp),verdicts:declarations?{}:{'3.1':'confirmed'},python:{kernel}};
  const controller=new AbortController(),{signal}=controller;
  const window={adaCheckerVersions:checker.kernels,adaReadingModel:async()=>model,
    adaContexts:{resolve(){trace.push('external context');return contexts}}};
  const document={baseURI:'file:///editor/index.html',createElement:()=>({remove(){}}),
    head:{append(script){scripts.push(script.src.split('?')[0]);script.onload()}}};
  runInNewContext(source,{window,document,TextEncoder,crypto,setTimeout,clearTimeout,console:{warn(){}}});
  const editor={
    getPublicationKernel:()=>kernel,
    async getPublicationContexts(input,abort,version){
      trace.push('context');
      assert.equal(input,plan);
      assert.equal(abort,signal);
      assert.equal(version,kernel);
      return contexts;
    },
    async preparePublicationSteps(input,abort,report,scope){
      trace.push('abbreviations');
      assert.equal(input,plan);
      assert.equal(abort,signal);
      assert.deepEqual(scope,contexts);
      if(!declarations)return {'1':[['choice']]};
    },
    async checkConfirmedPublication(input,options){
      trace.push('child');
      assert.equal(input,model);
      assert.equal(options.kernel,kernel);
      assert.deepEqual(options.contexts,contexts);
      if(+kernel>=57&&!declarations)assert.deepEqual(plan.replayLines,{'1':[['choice']]});
      options.onProgress({checked:0,confirmed:0});
      options.onProgress({checked:claims.length,confirmed:result.confirmed});
      return result;
    }
  };
  const selected=window.testing.publicationChecker(editor);
  window[selected.entry]=()=>{trace.push('legacy checker');return result};
  const run=()=>window.testing.verifyEdition('Theory 3.',parents,selected,signal,
    message=>messages.push(message),{update(...args){progress.push(args)}},editor);
  function noReplay(){
    assert.deepEqual(scripts,['../assets/reader-model.js']);
    assert.ok(!trace.includes('external context')&&!trace.includes('legacy checker'));
    assert.ok(!messages.some(message=>/checking inherited|finishing inherited/i.test(message)));
    assert.ok(progress.every(([total,,,inherited])=>total===claims.length&&!inherited));
  }
  return {run,noReplay,editor,trace,result,controller};
}

test('resolve all parents once before abbreviations and check only the child on every kernel',async()=>{
  for(const kernel of supportedKernels){
    const {run,noReplay,trace}=fixture(kernel);
    assert.equal((await run()).complete,true);
    assert.deepEqual(trace,+kernel>=57?['context','abbreviations','child']:['context','child']);
    noReplay();
  }
});

test('a child with declarations only still requires its complete parent scope',async()=>{
  const {run,noReplay,trace}=fixture('60',{declarations:true});
  const report=await run();
  assert.equal(report.complete,true);
  assert.equal(report.confirmed,0);
  assert.ok(trace.includes('child'));
  noReplay();
});

test('missing, partial, mismatched or unavailable scopes stop publication before filling any steps',async()=>{
  const prefix={length:1,kernel:'60',gzip:'prefix'},complete={length:2,kernel:'60',gzip:'complete'};
  for(const scope of [undefined,[],[prefix],[{...complete,kernel:'59'}],[complete,prefix],Error('unavailable')]){
    const {run,noReplay,editor,trace}=fixture();
    editor.getPublicationContexts=async()=>{
      if(scope instanceof Error)throw scope;
      return scope;
    };
    await assert.rejects(run());
    assert.deepEqual(trace,[]);
    noReplay();
  }
});

test('cancelling during parent lookup stops the child check and abbreviation search',async()=>{
  const {run,controller,editor,noReplay,trace}=fixture();
  const resolve=editor.getPublicationContexts;
  editor.getPublicationContexts=async(...args)=>{
    const contexts=await resolve(...args);
    controller.abort();
    return contexts;
  };
  await assert.rejects(run(),{name:'AbortError'});
  assert.deepEqual(trace,['context']);
  noReplay();
});

test('failed or incomplete reuse cannot fall through to a worker that checks the whole chain',async()=>{
  for(const problem of ['error','missing','prefix','unknown']){
    const {run,noReplay,editor,result,trace}=fixture('53');
    if(problem==='error')editor.checkConfirmedPublication=async()=>{trace.push('child');throw Error('restore failed')};
    if(problem==='missing')delete editor.checkConfirmedPublication;
    if(problem==='prefix')result.reusedImports=1;
    if(problem==='unknown')delete result.reusedImports;
    await assert.rejects(run());
    assert.deepEqual(trace,problem==='missing'?['context']:['context','child']);
    noReplay();
  }
});

test('an invalid child can return its local verdicts without rechecking parents',async()=>{
  const {run,noReplay,result}=fixture();
  Object.assign(result,{complete:false,confirmed:0,stamps:[],verdicts:{'3.1':'invalid'},python:null});
  const report=await run();
  assert.equal(report.complete,false);
  assert.equal(report.verdicts['3.1'],'invalid');
  noReplay();
});

test('a standalone theory can still use the independent checker when confirmations are unavailable',async()=>{
  const {run,editor,trace}=fixture('53',{parents:[]});
  delete editor.checkConfirmedPublication;
  assert.equal((await run()).complete,true);
  assert.ok(trace.includes('legacy checker'));
});
