import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import checker from '../worker/checker.json' with {type:'json'};
import worker from '../worker/index.mjs';
import {fixturePython,makeEnv} from './backend-env.mjs';

// Exercise the editor's actual conditional save and API code without a DOM.
// Expose the private helper only in this VM.
const source=readFileSync(new URL('../public/assets/cloud-editor.js',import.meta.url),'utf8')
  .replace('window.ADACloud =','window.saveRevision = saveRevision; window.ADACloud =');
const origin='https://library.example';
const title='Private draft';
const raw='Theory 1 (Private draft).\nFormulators 1.1. P().\n';

async function workspace(t) {
  const env=makeEnv();
  t.after(()=>env.DB.close());
  async function client(username) {
    let cookie='';
    const send=async(path,options)=>{
      const response=await worker.fetch(new Request(origin+path,{...options,
        headers:{...options.headers,Origin:origin,Cookie:cookie}}),env);
      cookie=response.headers.get('set-cookie')?.split(';')[0]||cookie;
      assert.match(response.headers.get('cache-control'),/no-store/);
      return response;
    };
    function tab(fetch=send) {
      const window={};
      runInNewContext(source,{window,location:{protocol:'https:'},fetch});
      return {api:window.ADACloud.api,save:window.saveRevision};
    }
    const {api,save}=tab();
    if (username) await api('register','POST',{username,password:'a local test password'});
    return {api,save,tab,send};
  }
  const owner=await client('draft-owner');
  const {draft}=await owner.save(null,null,title,raw);
  const path='drafts/'+draft.id;
  const snapshot=async()=> (await owner.api(path+'?snapshot=1')).draft;
  const publish=async(revision,continueFrom=null)=>{
    const proofStats={version:checker.version,sourceHash:createHash('sha256').update(raw).digest('hex'),
      complete:true,axioms:0,theorems:0,confirmed:0,stamps:[]};
    return (await owner.api('publications','POST',{draftId:draft.id,revision,continueFrom,
      proofStats,python:fixturePython(raw)})).publication;
  };
  return {...owner,client,id:draft.id,path,snapshot,publish};
}

test('a stale identical copy gets a fresh revision even when the intervening one is published',async t=>{
  const {id,save,publish,tab,send}=await workspace(t);
  await save(id,1,title,raw);
  const first=await publish(2);
  const writes=[];
  const stale=tab(async(path,options)=>{
    const response=await send(path,options);
    if (options.method==='PUT') writes.push([JSON.parse(options.body).revision,response.status]);
    return response;
  });
  const {draft}=await stale.save(id,1,title,raw);
  assert.deepEqual(writes,[[1,409],[2,200]]);
  assert.equal(draft.revision,3);
  const second=await publish(draft.revision,first.id);
  assert.equal(second.version,'v2');
  assert.notEqual(second.id,first.id);
});

test('a lost response after committing a private save recovers that revision without writing twice',async t=>{
  const {id,tab,send,snapshot}=await workspace(t);
  const requests=[];
  const lost=tab(async(path,options)=>{
    const response=await send(path,options);
    requests.push([options.method,response.status]);
    if (options.method==='PUT') throw Error('Connection closed after commit');
    return response;
  });
  const edited=raw+'# Local edit\n';
  const {draft}=await lost.save(id,1,title,edited);
  assert.deepEqual(requests,[['PUT',200],['GET',200]]);
  assert.equal(draft.revision,2);
  assert.equal(draft.raw,edited);
  assert.deepEqual(draft,await snapshot());
});

test('a stale save cannot overwrite a different title, manuscript, or proof header',async t=>{
  const {id,save,snapshot}=await workspace(t);
  const header=codes=>'// @proofs v1 '+JSON.stringify({codes})+'\n'+raw;
  let revision=1;
  for (const [newTitle,newRaw,incoming] of [
    ['Renamed',raw,raw],
    [title,raw+'# Remote edit\n',raw],
    [title,header('c'),header('u')]
  ]) {
    const {draft}=await save(id,revision,newTitle,newRaw);
    await assert.rejects(save(id,revision,title,incoming),{status:409});
    assert.deepEqual(await snapshot(),draft);
    revision=draft.revision;
  }
});

test('a concurrent edit after the matching snapshot wins over the conditional retry',async t=>{
  const {id,save,tab,send,snapshot}=await workspace(t);
  await save(id,1,title,raw);
  const writes=[];
  const other=raw+'# Another save while retrying\n';
  const stale=tab(async(path,options)=>{
    if (options.method==='PUT') {
      writes.push(JSON.parse(options.body).revision);
      if (writes.length===2) await save(id,2,title,other);
    }
    return send(path,options);
  });
  await assert.rejects(stale.save(id,1,title,raw),{status:409});
  assert.deepEqual(writes,[1,2]);
  const draft=await snapshot();
  assert.equal(draft.revision,3);
  assert.equal(draft.raw,other);
});

test('even repeated identical saves by another tab permit only one retry',async t=>{
  const {id,save,tab,send,snapshot}=await workspace(t);
  let writes=0;
  const racing=tab(async(path,options)=>{
    if (options.method==='PUT' && ++writes<=2)
      await save(id,JSON.parse(options.body).revision,title,raw);
    return send(path,options);
  });
  await assert.rejects(racing.save(id,1,title,raw),{status:409});
  assert.equal(writes,2);
  assert.equal((await snapshot()).revision,3);
});

test('snapshots and publication receipts are private and receipts identify one exact revision',async t=>{
  const {id,path,api,save,publish,snapshot,client}=await workspace(t);
  const publication=await publish(1);
  await save(id,1,title,raw+'# Still private\n');
  const receipt=path+'?receipt=1';
  const {publication:found}=await api(receipt);
  assert.equal(found.id,publication.id);
  assert.equal(found.proofStats.sourceHash,publication.proofStats.sourceHash);
  assert.equal((await api(path+'?receipt=2')).publication,null);
  assert.equal((await snapshot()).revision,2);
  const other=await client('other-owner');
  assert.equal((await other.api(receipt)).publication,null);
  await assert.rejects(other.api(path+'?snapshot=1'),{status:404});
  const anonymous=await client();
  for (const suffix of ['?receipt=1','?snapshot=1'])
    await assert.rejects(anonymous.api(path+suffix),{status:401});
});

test('a lost conflict response cannot reuse a revision already published',async t=>{
  const {id,save,tab,send,publish}=await workspace(t);
  await save(id,1,title,raw);
  await publish(2);
  const stale=tab(async(path,options)=>{
    const result=await send(path,options);
    if (result.status===409) throw Error('Connection closed before conflict response');
    return result;
  });
  const {draft}=await stale.save(id,1,title,raw);
  assert.equal(draft.revision,3);
});

test('a private save includes proofs arriving during sign-in and during the first upload',async t=>{
  const {id,send,snapshot}=await workspace(t);
  const first=raw+'Theorem 1.2. P().\n';
  const complete=first+'Conclude P(). We have shown P(). QED.\n';
  const sent=[],notices=[];
  const window=new EventTarget();
  const document={querySelectorAll:()=>[]};
  let current=raw,submitted,revision=1;
  const fetch=async(path,options)=>{
    if (path==='/api/session') current=first;
    if (options.method==='PUT') {
      const event=new Event('beforeunload',{cancelable:true});
      window.dispatchEvent(event);
      sent.push({...JSON.parse(options.body),warned:event.defaultPrevented});
      current=complete;
    }
    return send(path,options);
  };
  runInNewContext(source,{window,location:{protocol:'https:'},fetch,document,TextEncoder});
  await window.ADACloud.save({
    getDraftId:()=>id,getRevision:()=>revision,getTitle:()=>title,
    getSource:(_title,live)=>submitted=live?current:raw,
    hasNewerChanges:()=>current!==submitted,
    setSavedDraft:d=>{revision=d.revision},
    notify:msg=>notices.push(msg)
  });
  assert.deepEqual(sent.map(s=>[s.revision,s.raw,s.warned]),[[1,first,true],[2,complete,true]]);
  assert.equal(revision,3);
  assert.equal((await snapshot()).raw,complete);
  assert.equal(notices.length,1);
  assert.match(notices[0],/Revision 3/);
  assert.ok(window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
});

test('a new draft is acknowledged only when its first revision matches the submitted proof record',async t=>{
  const {id,tab}=await workspace(t);
  const client=tab(async()=>Response.json({draft:{id,title,revision:1,raw}}));
  await assert.rejects(client.save(null,null,title,'// @proofs v1 {"codes":"c"}\n'+raw),/differs/);
});

// Drive the hosted editor's queue with a controlled clock and the real
// owner's Worker session. Each source string represents one proof commit.
const queueSource=readFileSync(new URL('../tools/editor_autosave.js',import.meta.url),'utf8');
function proofEditor(id,fetch) {
  let clock=0,timer;
  const window=new EventTarget();
  const button={dataset:{},querySelector:()=>({}),setAttribute(){}};
  const owner={title,source:raw,workspaceId:id,workspaceRevision:1};
  const scope={window,location:{protocol:'https:'},fetch,TextEncoder,AbortSignal,
    active:owner,scopedDraft:true,workspaceKey:id,offlineLibrary:false,validLibraryId:Boolean,
    fileCopy:d=>({...d}),theoryFile:d=>d.source,save(){},blink(){},$:()=>button,
    Date:{now:()=>clock},clearTimeout(){timer=null},
    setTimeout(fn,delay){timer={fn,delay}}};
  runInNewContext(source,scope);
  runInNewContext(queueSource,scope);
  const queue=scope.proofUploadFor(owner);
  const commit=s=>{owner.source=s;scope.onGeneratedProof()};
  const finish=async()=>{await queue.pause();queue.resume()};
  const advance=async()=>{
    assert.ok(timer,'a queued snapshot should be scheduled');
    clock+=timer.delay;
    timer.fn();
    await finish();
  };
  const canLeave=()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}));
  return {scope,queue,owner,button,commit,finish,advance,canLeave};
}

test('proof autosave recovers an interrupted acknowledgement before advancing to newer proofs',async t=>{
  const {id,send,snapshot}=await workspace(t);
  const first=raw+'# First proof\n',latest=first+'# Second proof\n# Third proof\n';
  const writes=[];
  let disconnected=false;
  const editor=proofEditor(id,async(path,options)=>{
    if (disconnected) {disconnected=false;throw Error('Recovery read offline')}
    const response=await send(path,options);
    if (options.method==='PUT') {
      const {revision,raw}=JSON.parse(options.body);
      writes.push([path,revision,raw]);
      if (writes.length===1) {
        disconnected=true;
        return new Response('{"draft":',{status:200}); // Connection closed during the body.
      }
    }
    return response;
  });
  editor.commit(first);
  editor.commit(first+'# Second proof\n');
  editor.commit(latest);
  assert.equal(editor.canLeave(),false);
  await editor.finish();
  assert.equal((await snapshot()).revision,2);
  await editor.advance();
  assert.equal(editor.owner.workspaceRevision,2);
  await editor.advance();
  const path='/api/drafts/'+id+'?autosave=1';
  assert.deepEqual(writes,[[path,1,first],[path,1,first],[path,2,latest]]);
  assert.equal((await snapshot()).raw,latest);
  assert.equal(editor.owner.workspaceRevision,3);
  assert.equal(editor.canLeave(),true);
});

test('manual saves wait for autosaves, and release only the proof snapshot they covered',async t=>{
  const {id,send,save,snapshot}=await workspace(t);
  const editor=proofEditor(id,send);
  editor.commit(raw+'# First proof\n');
  await editor.queue.pause();
  assert.equal(editor.owner.workspaceRevision,2);
  const manual=raw+'# First proof\n# Second proof\n';
  editor.commit(manual);
  const included=editor.queue.pending;
  const result=await save(id,2,title,manual);
  const newer=manual+'# Third proof\n';
  editor.commit(newer);
  editor.owner.workspaceRevision=result.draft.revision;
  editor.queue.saved(included);
  editor.queue.resume();
  await editor.finish();
  assert.equal((await snapshot()).raw,newer);
  assert.equal(editor.owner.workspaceRevision,4);
  assert.equal(editor.canLeave(),true);
});

test('a divergent remote revision pauses proof uploads without replacing either draft',async t=>{
  const {id,send,save,snapshot}=await workspace(t);
  const remote=await save(id,1,title,raw+'# Another tab\n');
  let attempts=0;
  const editor=proofEditor(id,(path,options)=>{
    if(options.method==='PUT')attempts++;
    return send(path,options);
  });
  editor.commit(raw+'# First proof\n');
  await editor.finish();
  editor.commit(raw+'# Both proofs\n');
  await editor.finish();
  assert.equal(attempts,1);
  assert.equal(editor.queue.pending.raw,editor.owner.source);
  assert.equal(editor.button.dataset.proofSave,'error');
  assert.equal(editor.canLeave(),false);
  assert.deepEqual(await snapshot(),remote.draft);
});
