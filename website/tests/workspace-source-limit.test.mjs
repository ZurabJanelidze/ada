import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const cloud=read('public/assets/cloud-editor.js').replace('window.ADACloud =',
  'window.reviewPublication=reviewPublication; window.ADACloud =');
const normal={username:'author'},uncapped={...normal,maxSourceBytes:null};
const atLimit='∃'.repeat(600_000),large='∃'.repeat(3_333_334);
const editor={getTitle:()=>'Title',getDraftId:()=>'draft',getRevision:()=>1,
  getSource:()=>large,getAbstract:()=>'',notify(){}};

function tab(fetch) {
  const window=new EventTarget();
  runInNewContext(cloud,{window,fetch,location:{protocol:'https:'},document:{querySelectorAll:()=>[]},
    TextEncoder,AbortSignal});
  return window;
}

test('publication review counts UTF-8 bytes for standard accounts and follows the signed-in workspace policy',async()=>{
  const win=tab(async path=>{
    assert.equal(path,'/api/publication-options');
    // Stop after preflight, before the review dialog.
    return Response.json({error:'Reached review'},{status:400});
  });
  const review=(raw,user)=>win.reviewPublication({...editor,getSource:()=>raw},user,'60');
  await assert.rejects(review(atLimit,normal),/Reached review/);
  await assert.rejects(review(atLimit+'a',normal),/1\.8 MB/);
  await assert.rejects(review(large,uncapped),/Reached review/);
  await assert.rejects(review(large,normal),/1\.8 MB/);
  await assert.rejects(review(' \n',uncapped),/Write a theory/);
});

test('manual save and proof autosave send a manuscript over 10 MB without truncation',async()=>{
  const paths=[];
  const win=tab(async(path,options)=>{
    paths.push(path);
    if(path==='/api/session')return Response.json({user:uncapped});
    const {raw,revision,title}=JSON.parse(options.body);
    assert.equal(raw,large);
    return {ok:true,json:async()=>({draft:{id:'draft',title,raw,revision:revision+1}})};
  });
  let saved;
  await win.ADACloud.save({...editor,setSavedDraft:d=>{saved=d}});
  assert.equal(saved.revision,2);
  const next=await win.ADACloud.autosaveProof('draft',2,'Title',large);
  assert.equal(next.revision,3);
  assert.deepEqual(paths,['/api/session','/api/drafts/draft','/api/drafts/draft?autosave=1']);
});

test('the hosted editor keeps the optional import seal for a large uncapped draft',()=>{
  const library=read('tools/editor_library.js');
  const api=library.slice(library.indexOf('function workspaceAPI('),library.indexOf('function showInheritanceProblems('));
  assert.ok(read('public/editor/index.html').includes(api));
  const noop=()=>{};
  const ctx={TextEncoder,kernelVersion:'60',publicationKernel:'60',proofUploads:new Map(),
    active:{title:'Title',imports:[],source:atLimit,proofs:{originProofs:[],context:'checked'}},
    fileCopy:d=>({...d}),theoryFile:d=>'// @imports []\n'+d.source,sameDraft:()=>true,
    libraryProofView:()=>({context:'checked'}),supportsStandard:()=>false,
    createProofProgress:noop,preparePublicationSteps:noop,flushDraft:noop,setProofView:noop,
    restoreProofs:noop,editor:{dispatch:noop},validate:{of:noop},verificationEffect:{of:noop},
    renderSourceProofs:noop,save:noop,headerJSON:JSON.stringify,proofFingerprint:()=>'seal'};
  runInNewContext(api,ctx);
  const draft=ctx.workspaceAPI(),raw=draft.getSource();
  assert.match(draft.recordProofs(raw,{kernel:'60'},null),/"importSeal":"seal"/);
  assert.doesNotMatch(draft.recordProofs(raw,{kernel:'60'},1_800_000),/"importSeal"/);
});
