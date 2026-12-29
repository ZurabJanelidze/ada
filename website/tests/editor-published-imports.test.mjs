import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../tools/'+name+'.js',import.meta.url),'utf8');
const library=read('editor_library');
const definitions=library.slice(library.indexOf('const offlineLibrary='),library.indexOf('async function publishedEdition('));
const script=[definitions,read('editor_import_updates'),read('editor_published_imports'),
  '({publishedImportIdentities,rememberPublishedImports,refreshedInheritance})'].join('\n');
const hash=text=>createHash('sha256').update(text).digest('hex');
const earlier='Theory 1 (First).\nAxiom 1.1. a = a.\n';
const source=earlier+'Theorem 1.2. a = a.\nConclude a = a. QED.';
const later='Theory 2 (Second).\nTheorem 2.1. a = a.\nConclude a = a. QED.';
const report={version:'a'.repeat(64),theorems:1,confirmed:1,provenance:'publisher',kernel:'60'};
const first={id:'first',latestId:'first_new',title:'First',author:'Author',version:'v1',
  manuscriptHash:hash(source),proofStats:report,kernel:'60',parents:[],ancestors:[]};
const second={...first,id:'second',latestId:'second',title:'Second',manuscriptHash:hash(later),
  parents:['first'],ancestors:['first']};
const base={alias:'DifferentName',inherited:true,publicationId:first.id,source,parents:[]};
const child={alias:'Child',inherited:true,publicationId:second.id,source:later,parents:[base.alias]};
const archived={...first,previousManuscriptHashes:[hash(earlier)],previousSources:[{hashes:[hash(earlier)],ancestors:[]}]};
function editor(catalogue=[first,second],fetch){
  const requests=[];
  const sandbox={crypto,TextEncoder,AbortController,setTimeout,clearTimeout,location:{protocol:'https:'},
    $:()=>({textContent:'{}'}),fetch:async (path,options)=>{
      requests.push([path,options]);
      if(fetch)return fetch(path,options);
      return {ok:true,json:async()=>({publications:catalogue})}
    }};
  const api=runInNewContext(script,sandbox);
  return {...api,requests,lookup:(items,signal)=>api.publishedImportIdentities(items,signal)}
}
const ids=records=>Array.from(records,r=>r?.id||null);

test('identifies a mixed pinned and legacy local file with a single fixed catalogue request',async()=>{
  const api=editor(),unlinked={...base,publicationId:undefined};
  const items=[unlinked,child];
  const records=await api.lookup(items);
  assert.deepEqual(ids(records),['first','second']);
  assert.equal(records[0].kernel,'60');
  assert.equal(records[0].current,true);
  assert.equal(records[1].manuscriptHash,hash(later));
  assert.deepEqual(Array.from(records[1].ancestors),['first']);
  assert.equal(unlinked.publicationId,undefined);
  assert.equal(api.requests.length,1);
  const [[path,options]]=api.requests;
  assert.equal(path,'/api/publications?history=1');
  assert.equal(options.body,undefined);
  assert.equal(options.redirect,'error');
});

test('a catalogue passed by the loader is scoped to this import array and consumed once',async()=>{
  const api=editor([]),items=[base,child];
  api.rememberPublishedImports(items,[first,second]);
  assert.deepEqual(ids(await api.lookup(items)),['first','second']);
  assert.equal(api.requests.length,0);
  assert.deepEqual(ids(await api.lookup(items)),[null,null]);
  assert.equal(api.requests.length,1);
  api.rememberPublishedImports(items,[first,second]);
  assert.deepEqual(ids(await api.lookup(items.slice())),[null,null]);
});

test('updated bodies need their catalogued lineage, and never get a newer Python archive or report',async()=>{
  const old={...base,source:earlier};
  const api=editor([archived,second]);
  const [entry]=await api.lookup([old]);
  assert.equal(entry.id,'first');
  assert.equal(entry.manuscriptHash,hash(earlier));
  assert.equal(entry.current,false);
  assert.equal(entry.kernel,null);
  assert.equal(entry.proofStats,null);
  const conflicting=editor([{...archived,previousSources:[{hashes:[hash(earlier)],ancestors:['other']}]}]);
  assert.deepEqual(ids(await conflicting.lookup([old])),[null]);
});

test('a document flag, stale source, order or alias cannot certify a changed import',async()=>{
  const api=editor();
  const forged={...base,source:source+'\n# private edit',proofStats:report,current:true,manuscriptHash:first.manuscriptHash};
  for(const item of [forged,{...base,source:source.replaceAll('\n','\r\n')},
      {...base,publicationId:'elsewhere'},{...base,names:{name:1}},{...base,branch:'1'},
      {...base,boundAncestors:['other']},{...base,python:true},{...base,inherited:false},{...base,useBoolean:true}]){
    assert.deepEqual(ids(await api.lookup([item,child])),[null,null]);
  }
  assert.deepEqual(ids(await api.lookup([child,base])),[null,'first']);
  assert.deepEqual(ids(await api.lookup([base,{...child,parents:[]}])),['first',null]);
  assert.deepEqual(ids(await api.lookup([base,{...base,alias:'Copy'}])),['first',null]);
  assert.deepEqual(ids(await api.lookup([base,{...child,alias:base.alias}])),['first',null]);
});

test('ambiguous legacy copies require a pin, including ties with previous or unavailable sources',async()=>{
  const other={...first,id:'other',proofStats:null};
  const api=editor([first,other]);
  assert.deepEqual(ids(await api.lookup([base])),['first']);
  assert.deepEqual(ids(await api.lookup([{...base,publicationId:undefined}])),[null]);
  const duplicate=editor([archived,{...other,manuscriptHash:hash(earlier)}]);
  assert.deepEqual(ids(await duplicate.lookup([{...base,source:earlier,publicationId:undefined}])),[null]);
});

test('reports distinguish historical v53, independent checks, zero obligations and invalid records',async()=>{
  const {kernel,...v53}=report;
  const resolve=async proofStats=>{
    const api=editor([{...first,kernel:proofStats?.kernel||'53',proofStats}]);
    return (await api.lookup([base]))[0]
  };
  assert.equal((await resolve(v53)).kernel,'53');
  assert.equal((await resolve({...report,theorems:0,confirmed:0})).id,'first');
  assert.equal((await resolve({...report,provenance:'library',complete:true})).id,'first');
  for(const invalid of [null,{...report,complete:false},{...report,confirmed:0},{...report,kernel:'56'},
      {...report,version:'unknown'},{...report,provenance:'library'},{...report,provenance:'draft'}])
    assert.equal(await resolve(invalid),null);
});

test('an aborted, unavailable or offline catalogue cannot approve a file',async()=>{
  const api=editor([],async()=>{throw Error('offline')});
  const controller=new AbortController();
  controller.abort();
  assert.deepEqual(ids(await api.lookup([base],controller.signal)),[null]);
  assert.equal(api.requests.length,0);
  assert.deepEqual(ids(await api.lookup([base,child])),[null,null]);
  assert.equal(api.requests.length,1);
  const late=new AbortController();
  const delayed=editor([],async()=>{
    late.abort();
    return {ok:true,json:async()=>({publications:[first]})}
  });
  assert.deepEqual(ids(await delayed.lookup([base],late.signal)),[null]);
});

test('thirty inherited editions are resolved in one request with ordered prerequisite checks',async()=>{
  const catalogue=[],items=[];
  for(let i=0;i<30;i++){
    const source='Theory '+(i+1)+' (T'+i+').\nAxiom '+(i+1)+'.1. P.';
    const id='p'+i;
    catalogue.push({...first,id,latestId:id,manuscriptHash:hash(source),ancestors:catalogue.map(p=>p.id),
      parents:i?['p'+(i-1)]:[],proofStats:{...report,theorems:0,confirmed:0}});
    items.push({...base,source,alias:'T'+i,parents:items.map(t=>t.alias),publicationId:i%2?id:undefined})
  }
  const api=editor(catalogue);
  const records=await api.lookup(items);
  assert.deepEqual(ids(records),catalogue.map(p=>p.id));
  assert.equal(api.requests.length,1);
  const shuffled=[...items.slice(0,-1),{...items.at(-1),parents:[...items.at(-1).parents].reverse()}];
  assert.equal((await api.lookup(shuffled)).at(-1),null);
});

test('a changed language requires a different publication identity, independent of the writer',async()=>{
  const grouped={...base,displays:{writer:'leo',groupedConjunction:true}};
  const revised={...first,manuscriptHash:hash('// @displays v1 {"groupedConjunction":true}\n'+source)};
  const api=editor([revised]);
  assert.deepEqual(ids(await api.lookup([grouped])),['first']);
  assert.deepEqual(ids(await api.lookup([base])),[null]);
  assert.deepEqual(ids(await editor().lookup([grouped])),[null]);
  assert.deepEqual(ids(await editor().lookup([{...base,displays:{writer:'leo'}}])),['first']);
});
