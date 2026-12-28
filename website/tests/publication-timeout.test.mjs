import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {supportedKernels} from '../worker/checker-versions.mjs';

// Exercise the generated client code without executing eight WebAssembly
// runtimes. context_roundtrip.py runs the actual workers and their replays.
const read=name=>readFileSync(new URL('../public/assets/'+name+'.js',import.meta.url),'utf8');
function clock(){
  const timers=new Set();
  return {setTimeout(fn){timers.add(fn);return fn},clearTimeout:fn=>timers.delete(fn),
    expire(){for(const fn of [...timers])fn()},timers};
}
function checker(name='publication-checker'){
  const source=read(name);
  const start=source.indexOf('  const script=new Blob('),end=source.indexOf('\n',start);
  assert.ok(start>0&&source.includes("self.postMessage({kind:'checker-ready'})"));
  const code=source.slice(0,start)+'  const script={};'+source.slice(end);
  const window={},time=clock();
  let worker,revoked=false;
  class Worker{
    constructor(){worker=this}
    postMessage(data){this.plan=data.plan}
    terminate(){this.stopped=true}
    emit(data){this.onmessage({data})}
  }
  const URL={createObjectURL:()=>'blob:test',revokeObjectURL(){revoked=true}};
  runInNewContext(code,{...time,window,URL,Worker});
  const plan={claims:[]};
  const startCheck=opts=>{
    const promise=Object.values(window)[0](name==='publication-checker'?plan:{verification:plan},opts);
    return {worker,promise};
  };
  const cleaned=()=>{
    assert.ok(revoked&&worker.stopped);
    assert.equal(time.timers.size,0);
  };
  return {startCheck,time,cleaned};
}

test('long synchronous checks, replay and context creation have no progress deadline in any kernel',async()=>{
  const exports=supportedKernels.map(k=>'python-export'+(k==='53'?'':'-v'+k));
  for(const name of ['publication-checker',...exports]){
    const {startCheck,time,cleaned}=checker(name),events=[];
    const {worker,promise}=startCheck({onProgress:m=>events.push(m.checked),produceContext:true,deferContext:true});
    assert.equal(time.timers.size,1);
    for(const data of [{kind:'checker-ready'},{kind:'proof-progress',checked:1},
      {kind:'preparing-context',report:{complete:true}},{kind:'context-progress'}]){
      worker.emit(data);
      time.expire();
      assert.ok(!worker.stopped,name+' stopped after '+data.kind);
    }
    const result=await promise;
    assert.equal(result.complete,true);
    assert.deepEqual(events,[1]);
    worker.emit({context:{gzip:'snapshot'}});
    assert.equal((await result.contextReady).gzip,'snapshot');
    cleaned();
  }
});

test('startup failure, cancellation and worker errors still reject and release resources',async()=>{
  for(const [event,reason] of [['startup',/could not start/],['cancel',/cancelled/],
    ['error',/could not run/],['invalid',/could not be verified/]]){
    const {startCheck,time,cleaned}=checker();
    const controller=new AbortController();
    const {worker,promise}=startCheck({signal:controller.signal});
    if(event!=='startup')worker.emit({kind:'checker-ready'});
    if(event==='startup')time.expire();
    if(event==='cancel')controller.abort();
    if(event==='error')worker.onerror({preventDefault(){}});
    if(event==='invalid')worker.emit({error:'An inherited theory could not be verified.'});
    await assert.rejects(promise,reason);
    cleaned();
  }
});

test('reading can finish after a long silence, be cancelled, or fail during startup',async()=>{
  const source=read('reader-model');
  assert.ok(source.includes("port.postMessage({kind:'reader-ready'})"));
  for(const mode of ['slow','cancel','startup']){
    const window={},time=clock(),controller=new AbortController();
    const frame={setAttribute(){},addEventListener(){},remove(){this.removed=true}};
    const document={createElement:()=>frame,body:{append(){}}};
    const port={close(){this.closed=true}};
    class MessageChannel{constructor(){this.port1=port}}
    runInNewContext(source,{window,document,MessageChannel,...time});
    const result=window.adaReadingModel('Theory 1.',[],{signal:controller.signal});
    if(mode!=='startup')port.onmessage({data:{kind:'reader-ready'}});
    time.expire();
    if(mode==='slow'){
      assert.ok(!frame.removed);
      port.onmessage({data:{value:{title:'Theory 1'}}});
      assert.equal((await result).title,'Theory 1');
    }else{
      if(mode==='cancel')controller.abort();
      await assert.rejects(result,mode==='cancel'?/cancelled/:/could not start/);
    }
    assert.ok(port.closed&&frame.removed);
    assert.equal(time.timers.size,0);
  }
});
