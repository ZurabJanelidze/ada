import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import checker from '../worker/checker.json' with {type:'json'};

// The browser suite runs off file URLs. Exercise hosted script integrity
// and network failure paths with the same loader and the built editor pins.
const read=path=>readFileSync(new URL('../public/'+path,import.meta.url),'utf8');
const pins=JSON.parse(read('editor/index.html').match(/window\.adaCheckerIntegrity=(\{[^;]+\});/)[1]);
const source=read('assets/cloud-editor.js').replace('window.ADACloud =',
  'window.testing={publicationChecker,loadCheckerScript,checkRelease}; window.ADACloud =');
function tab(kernel='57') {
  const window={adaCheckerVersions:checker.kernels,adaCheckerIntegrity:{...pins}};
  const scripts=[],messages=[],timers=new Set();
  const document={
    baseURI:'https://library.example/editor/',
    createElement:()=>({remove(){this.removed=true}}),
    head:{append(script){scripts.push(script)}}
  };
  runInNewContext(source,{window,document,setTimeout(fn){timers.add(fn);return fn},clearTimeout:fn=>timers.delete(fn)});
  const {publicationChecker,loadCheckerScript,checkRelease}=window.testing;
  const current=()=>publicationChecker({getPublicationKernel:()=>kernel});
  const load=(signal=new AbortController().signal)=>loadCheckerScript(current().asset,current(),signal,m=>messages.push(m));
  return {scripts,messages,timers,load,current,window,checkRelease};
}

test('v60 uses its own pinned worker and retains the v57, v58 and v59 checkers',async()=>{
  for(const kernel of ['57','58','59','60']){
    const {current,load,scripts}=tab(kernel);
    const asset='python-export-v'+kernel;
    const id=current();
    assert.equal(id.kernel,kernel);
    assert.equal(id.version,checker.kernels[kernel]);
    assert.equal(id.entry,'adaCheckPythonEditionV'+kernel);
    assert.equal(id.asset,asset);
    const loading=load();
    assert.equal(scripts[0].integrity,'sha256-'+createHash('sha256').update(read('assets/'+asset+'.js')).digest('base64'));
    scripts[0].onload();
    await loading;
  }
});

test('v57 retries a failed download once with a fresh URL and unchanged integrity',async()=>{
  const {scripts,messages,timers,load}=tab();
  const task=load();
  scripts[0].onerror();
  await Promise.resolve();
  assert.equal(scripts.length,2);
  assert.equal(messages.length,1);
  assert.notEqual(scripts[0].src,scripts[1].src);
  const pin='sha256-'+createHash('sha256').update(read('assets/python-export-v57.js')).digest('base64');
  for (const script of scripts) {
    assert.match(script.src,/^\.\.\/assets\/python-export-v57\.js\?/);
    assert.equal(script.integrity,pin);
  }
  scripts[1].onerror();
  await assert.rejects(task,/v57 publication checker failed to load twice/);
  assert.ok(scripts.every(script=>script.removed));
  assert.equal(timers.size,0);
  // An explicit later attempt may succeed. Reuse only a successful load.
  const retry=load();
  scripts[2].onload();
  await retry;
  await load();
  assert.equal(scripts.length,3);
});

test('cancel and timeout both clear pending scripts and never schedule a retry',async()=>{
  for (const cancel of [true,false]) {
    const {scripts,timers,load}=tab();
    const controller=new AbortController();
    const task=load(controller.signal);
    if (cancel) controller.abort();
    else [...timers][0]();
    await assert.rejects(task,cancel?{name:'AbortError'}:/90 seconds/);
    assert.equal(scripts.length,1);
    assert.equal(scripts[0].removed,true);
    assert.equal(scripts[0].onload,null);
    assert.equal(timers.size,0);
  }
});

test('only the selected checker must be current and both hosted scripts must be pinned',()=>{
  const {current,window,checkRelease}=tab();
  checkRelease(current(),{...checker.kernels,54:'0'.repeat(64)});
  assert.throws(()=>checkRelease(current(),{...checker.kernels,57:'0'.repeat(64)}),/updated.*v57/);
  for (const name of ['reader-model','python-export-v57']) {
    delete window.adaCheckerIntegrity[name];
    assert.throws(current,/unavailable/);
    window.adaCheckerIntegrity[name]=pins[name];
  }
});
