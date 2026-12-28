import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../tools/editor_import_updates.js',import.meta.url),'utf8');
const hash=text=>createHash('sha256').update(text).digest('hex');
const original='Theory 1 (Base).\nAxiom 1.1. P.';
const revised=original+'\nTheorem 1.2. P.\nConclude P. QED.';
const parent={id:'base',ancestors:[],manuscriptHash:hash(revised),updated:true,
  previousManuscriptHashes:[hash(original)],raw:{source:revised,imports:[]}};
const pinned={alias:'B',title:'Base',filename:'Base.ada',inherited:true,publicationId:'base',
  source:original,parents:[]};
function editor(catalogue=[parent],overrides={}){
  const installed=[];
  const scope={crypto,TextEncoder,AbortController,AbortSignal,setTimeout,clearTimeout,
    publishedEditions:async()=>catalogue,publishedEdition:async id=>catalogue.find(p=>p.id===id),
    decodeSource:async raw=>raw,hasDisplays:Boolean,checkLineage:()=>{},
    editionLabel:p=>p.version,
    active:{},revision:1,running:false,queued:false,editor:{state:{doc:'Child'}},
    importList:()=>scope.items,items:[pinned],cacheImports:async()=>{},
    changeImports:items=>installed.push(items),installed,...overrides};
  runInNewContext(code,scope);
  return scope
}

test('compatible updates reach every pinned level without moving aliases or jumping to a later edition',async()=>{
  const child={...pinned,publicationId:'child',alias:'C',source:'Theory 2 (Child).',parents:['B']};
  const source=child.source+'\n# Updated comment';
  const childEntry={id:'child',ancestors:['base'],manuscriptHash:hash(source),updated:true,
    previousManuscriptHashes:[hash(child.source)],raw:{source,imports:[pinned]}};
  const api=editor([{...parent,latestId:'later'},childEntry,{...parent,id:'later',updated:false}]);
  const items=[pinned,child];
  const fresh=await api.refreshedInheritance(items,'Conclude by B.Axiom 1.1.');
  assert.deepEqual(Array.from(fresh,r=>r.source),[revised,source]);
  assert.deepEqual(Array.from(fresh,r=>[r.publicationId,r.alias]),[['base','B'],['child','C']]);
  assert.equal(items[0].source,original);
  assert.equal(await api.refreshedInheritance(fresh,''),fresh)
});

test('display changes can refresh with identical text and no subsequent edits',async()=>{
  const displays={enabled:false,entries:[]};
  const api=editor([{...parent,manuscriptHash:hash(original),previousManuscriptHashes:[],
    raw:{source:original,imports:[],displays}}]);
  const next=await api.refreshedInheritance([pinned],'');
  assert.equal(next[0].displays,displays);
  assert.equal(await api.refreshedInheritance(next,''),next)
});

test('a refreshed parent carries only its current replay operations and no proof verdicts',async()=>{
  const replayLines={'3.1':[['restate','[P]']]};
  const updated={...parent,raw:{...parent.raw,proofs:{codes:'-c',replayLines}}};
  const api=editor([updated]);
  const first=await api.refreshedInheritance([pinned],'');
  assert.deepEqual(first[0].replayLines,replayLines);
  assert.equal(first[0].proofs,undefined);
  assert.equal(await api.refreshedInheritance(first,''),first);
  const next=await editor([parent]).refreshedInheritance(first,'');
  assert.equal(next[0].source,first[0].source);
  assert.equal(next[0].replayLines,undefined);
  assert.equal(first[0].replayLines,replayLines);
});

test('legacy source must be unique, and stale or untrusted bodies stay untouched',async()=>{
  const legacy=[{...pinned,publicationId:undefined}];
  assert.equal((await editor().refreshedInheritance(legacy,''))[0].publicationId,'base');
  const duplicate=editor([parent,{...parent,id:'other'}]);
  assert.equal(await duplicate.refreshedInheritance(legacy,''),legacy);
  for(const patch of [{source:'Private edit'},{python:true},{publicationId:'unknown'},{parents:['unknown']}]){
    const items=[{...pinned,...patch}];
    assert.equal(await editor().refreshedInheritance(items,''),items)
  }
  const items=[pinned];
  const physical='Conclude @B.2.';
  assert.equal((await editor().refreshedInheritance(items,physical))[0].source,revised);
  const moved='# Comment.\n'+revised;
  const shifted=editor([{...parent,manuscriptHash:hash(moved),raw:{source:moved,imports:[]}}]);
  assert.equal(await shifted.refreshedInheritance(items,physical),items);
  const offline=editor([],{publishedEditions:async()=>{throw Error('offline')}});
  assert.equal(await offline.refreshedInheritance(items,''),items);
  const mismatch=editor([],{publishedEditions:async()=>[parent],publishedEdition:async()=>({...parent,raw:{source:'Other'}})});
  assert.equal(await mismatch.refreshedInheritance(items,''),items)
});

test('publication checks every saved copy even when the catalogue has no updates',async()=>{
  const base={id:'base',title:'Base',ancestors:[],manuscriptHash:hash(original)};
  const extra={...pinned,alias:'Local',title:'Calculations',publicationId:undefined,
    parents:['B'],source:'Theory 2 (Calculations).'};
  const items=[{...pinned,source:original+'\n# Private changes'},extra];
  const api=editor([base]);
  assert.equal(await api.refreshedInheritance(items,''),items,'Opening a file must retain its saved copies');
  const findings=await api.inspectInheritance(items,[base]);
  assert.deepEqual(Array.from(findings,r=>r.item.title),['Base','Calculations']);
  assert.match(findings[0].problem,/linked edition/);
  assert.match(findings[1].problem,/No published edition/);
  const sameName={id:'other',title:extra.title,ancestors:['base'],manuscriptHash:hash('Different text')};
  assert.ok((await api.inspectInheritance([pinned,extra],[base,sameName]))[1].problem);
});

test('publication keeps inferred IDs in place and accepts an exact historical copy',async()=>{
  const legacy={...pinned,publicationId:undefined};
  const child={...pinned,publicationId:'child',alias:'C',source:'Theory 2 (Child).',parents:['B']};
  const entry={id:'child',ancestors:['base'],manuscriptHash:hash(child.source)};
  const prior={...parent,previousSources:[{hashes:[hash(original)],ancestors:[]}]};
  const catalogue=[prior,entry],api=editor(catalogue);
  const checked=await api.inspectInheritance([legacy,child],catalogue);
  assert.deepEqual(Array.from(checked,r=>r.p.id),['base','child']);
  assert.equal(legacy.publicationId,undefined);
  const collision=[...catalogue,{...prior,id:'other'}];
  assert.match((await api.inspectInheritance([legacy],collision))[0].problem,/Several editions/);
  assert.equal((await api.inspectInheritance([pinned],collision))[0].p.id,'base');
  for(const other of [{...child,parents:[]},{...child,parents:['Unknown']},{...child,python:true},
     {...child,inherited:false},{...pinned,alias:'Duplicate'}]){
    assert.ok((await api.inspectInheritance([legacy,other],catalogue))[1].problem)
  }
});

test('unmatched imports stop publication before review, without blocking private saves',async()=>{
  const library=readFileSync(new URL('../tools/editor_library.js',import.meta.url),'utf8');
  const action=library.slice(library.indexOf('async function workspaceAction('),
    library.indexOf("$('#workspaceSave').onclick="));
  const base={id:'base',ancestors:[],manuscriptHash:hash(original)};
  const other={...pinned,alias:'F',title:'Formulae',publicationId:'extra',source:'Theory 2 (Formulae).',parents:['B']};
  const catalogue=[base],calls=[],buttons={},seen=[];
  const api=editor(catalogue,{items:[{...pinned,publicationId:undefined},other],
    rememberPublishedImports:(items,catalogue)=>seen.push({items,catalogue}),
    offlineLibrary:false,publicationKernel:null,kernelVersion:'55',$:k=>buttons[k]??={},blink:msg=>calls.push(msg),
    showDialog:()=>{},body:{append:msg=>calls.push(msg)},button:()=>{},el:(_,cls,msg)=>msg,closeDialog:()=>{},
    window:{ADACloud:{save:()=>calls.push('saved'),publish:ids=>calls.push(Array.from(ids))}},
    workspaceAPI:ids=>ids,showInheritanceProblems:rows=>calls.push(rows.find(r=>r.problem).item.title)});
  runInNewContext(action,api);
  await api.workspaceAction('publish');
  assert.deepEqual(calls,['Formulae']);
  assert.equal(api.publicationKernel,null);
  assert.equal(!!buttons['#proofKernel'].disabled,false);
  assert.equal(buttons['#workspacePublish'].disabled,false);
  await api.workspaceAction('save');
  catalogue.push({id:'extra',ancestors:['base'],manuscriptHash:hash(other.source)});
  await api.workspaceAction('publish');
  assert.deepEqual(calls,['Formulae','saved',['base','extra']]);
  assert.equal(seen.at(-1).items,api.importList());
  assert.equal(seen.at(-1).catalogue,catalogue);
  api.publishedEditions=async()=>{throw Error('offline')};
  await api.workspaceAction('publish');
  assert.match(calls.at(-1),/Could not check inherited editions/);
  await api.workspaceAction('save');
  assert.equal(calls.at(-1),'saved')
});

test('refresh is atomic if a draft changes, and an unchanged draft is never rewritten',async()=>{
  const current=editor([]);await current.refreshActiveInheritance();
  assert.equal(current.installed.length,0);
  const stale=editor();
  stale.cacheImports=async()=>{stale.revision++};
  await assert.rejects(stale.refreshActiveInheritance(),/draft changed/);
  assert.equal(stale.installed.length,0);
  const changed=editor();await changed.refreshActiveInheritance();
  assert.equal(changed.installed.length,1);
  assert.equal(changed.installed[0][0].source,revised)
});

function addedParent({sameBody=false}={}){
  const extra={...pinned,title:'New base',filename:'A.ada',alias:'A',publicationId:'extra',
    source:'Theory 3 (New base).\nFormulators 3.1. E().'};
  const first={id:'extra',ancestors:[],manuscriptHash:hash(extra.source),raw:{source:extra.source,imports:[]}};
  const source=sameBody?original:revised;
  const second={...parent,ancestors:['extra'],manuscriptHash:hash(source),raw:{source,imports:[extra]},
    previousManuscriptHashes:sameBody?[]:[hash(original)],previousSources:[{ancestors:[],hashes:[hash(original)]}]};
  const child={...pinned,publicationId:'child',alias:'C',source:'Theory 2 (Child).',parents:['B']};
  const third={id:'child',ancestors:['base'],manuscriptHash:hash(child.source),raw:{source:child.source,imports:[pinned]}};
  return {extra,first,second,child,third}
}
test('a newly inherited prerequisite precedes its user and reaches unchanged descendants',async()=>{
  for(const sameBody of [false,true]){
    const {extra,first,second,child,third}=addedParent({sameBody});
    const api=editor([first,second,third]),old=[pinned,child];
    const updated=await api.refreshedInheritance(old,'Theory 4 (Descendant).');
    assert.deepEqual(Array.from(updated,r=>[r.alias,r.publicationId,...r.parents]),
      [['A','extra'],['B','base','A'],['C','child','A','B']]);
    assert.equal(updated[0].source,extra.source);
    assert.equal(updated[1].source,sameBody?original:revised);
    assert.equal(updated[2].source,child.source);
    assert.equal(old.length,2);
    assert.deepEqual(old.map(item=>item.parents),[[],['B']]);
    assert.equal(await api.refreshedInheritance(updated,''),updated);
    const dedup=await api.refreshedInheritance([extra,pinned,child],'');
    assert.equal(dedup.length,3);
    assert.equal(dedup[0],extra);
    assert.equal(dedup[2].parents.join(','),'A,B')
  }
});

test('conflicting aliases, later copies and unmatched historical ancestry keep the exact saved chain',async()=>{
  const {extra,first,second,child,third}=addedParent();
  const api=editor([first,second,third]);
  for(const old of [
    [pinned,extra,child],
    [{...extra,alias:'Local'},pinned,child],
    [{...extra,inherited:false,publicationId:undefined},pinned,child],
    [extra,{...pinned,parents:['A']},child],
    [pinned,{...child,alias:'A'}]
  ])assert.equal(await api.refreshedInheritance(old,''),old)
});

test('an older prerequisite is valid, a mixed chain can be restored explicitly, and unrelated versions stay blocked',async()=>{
  const first={id:'base',title:'Foundation',version:'v1',latestId:'later',ancestors:[],
    manuscriptHash:hash(original),raw:{source:original,imports:[]}};
  const later={...first,id:'later',version:'v2',manuscriptHash:hash(revised),raw:{source:revised,imports:[]}};
  const child={...pinned,publicationId:'child',alias:'C',source:'Theory 2 (Child).',parents:['B']};
  const entry={id:'child',title:'Child',version:'v3',ancestors:['base'],manuscriptHash:hash(child.source)};
  const other={...pinned,publicationId:'later',source:revised};
  const catalogue=[first,later,entry],api=editor(catalogue);
  const exact=await api.inspectInheritance([pinned,child],catalogue);
  assert.deepEqual(Array.from(exact,r=>r.p.id),['base','child']);
  const wrong=await api.inspectInheritance([other,child],catalogue);
  assert.match(wrong[1].problem,/v3 requires Foundation v1.*Foundation v2/);
  const repaired=await api.restorePrerequisite(wrong,catalogue,wrong[1].repair);
  assert.equal(repaired[0].publicationId,'base');
  assert.equal(repaired[0].alias,'B');
  assert.equal(repaired[0].source,original);
  assert.equal(repaired[1],child);
  assert.equal(other.publicationId,'later');
  const updated={...entry,ancestors:['later'],previousSources:[{hashes:[hash(child.source)],ancestors:['base']}]};
  for(const item of [pinned,other]){
    const result=await api.inspectInheritance([item,child],[first,later,updated]);
    assert.equal(result[1].p.id,'child')
  }
  const unrelated=await api.inspectInheritance([other,child],[{...first,latestId:'base'},later,entry]);
  assert.equal(unrelated[1].repair,undefined);
  first.raw.source='unpublished changes';
  await assert.rejects(api.restorePrerequisite(wrong,catalogue,wrong[1].repair),/published copy changed/);
});

test('a checked branch preserves each existing prefix and is pinned to exactly the approved histories',async()=>{
  const newer={...parent,id:'next',latestId:'next',version:'v2'};
  const old={...parent,latestId:'next',version:'v1'};
  const child={...pinned,publicationId:'child',alias:'C',parents:['B'],boundAncestors:['base'],source:'Theory 2 (Child).'};
  const published={id:'child',ancestors:['base'],manuscriptHash:hash(child.source),updated:true,version:'v1'};
  const held={...pinned,publicationId:'next'};
  const catalogue=[old,newer,published,{...old,id:'unrelated',latestId:'unrelated'}];
  let loads=0;
  const api=editor(catalogue,{publishedEdition:async()=>{loads++;throw Error('unexpected refresh')}});
  const items=[held,child];
  const records=await api.inspectInheritance(items,catalogue);
  assert.deepEqual(Array.from(records,r=>r.p?.id),['next','child']);
  assert.equal(await api.refreshedInheritance(items,''),items);
  assert.equal(loads,0);
  for (const boundAncestors of [[],null,['next'],['unrelated'],['base','base'],['absent'],undefined]){
    const revised=await api.inspectInheritance([held,{...child,boundAncestors}],catalogue);
    assert.ok(revised[1].problem);
  }
  const other={...held,publicationId:'unrelated'};
  assert.ok((await api.inspectInheritance([other,child],catalogue))[1].problem);
});
