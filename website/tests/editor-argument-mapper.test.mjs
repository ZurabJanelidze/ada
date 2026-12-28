import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const library=read('tools/editor_library.js'),editor=read('public/editor/index.html');
const bridge=library.slice(library.indexOf('function argumentMapperButton('),library.indexOf('function jumpToLibraryItem('));
const source=editor.slice(editor.indexOf('function headerJSON('),editor.indexOf('function sourceName('));
const origin='https://example.test',draft='Theory 1.\nTheorem 1.1. x = x.';

function setup({protocol='https:',blocked=false,error=false}={}){
  const active={title:' A draft ',adaPublication:'logic',workspaceId:'private-id',source:'old',
    imports:[{alias:'Set',source:'Theory 2.\nAxiom 2.1. P.'}]};
  const opened=[],sent=[],notices=[],listeners=new Set(),timeouts=new Set();
  const sandbox={active,location:{origin,protocol},window:{
    open(url,target){
      if(blocked)return null;
      const tab={url,target,postMessage:(data,to)=>sent.push({data:{...data},to,tab})};
      opened.push(tab);
      return tab
    },
    addEventListener:(type,fn)=>listeners.add(fn),removeEventListener:(type,fn)=>listeners.delete(fn)
  },setTimeout:fn=>{timeouts.add(fn);return fn},clearTimeout:fn=>timeouts.delete(fn),
  button:(label,icon,click)=>({label,icon,click}),blink:text=>notices.push(text),
  commitInput(){if(error)throw Error('private details');active.source=draft},
  fileCopy:d=>({...d}),compactHeaders:new WeakMap(),copyDisplays:()=>({}),copyCover:()=>null,
  hasNamingHeaders:()=>false,hasDisplays:()=>false};
  const action=runInNewContext([source,bridge,'argumentMapperButton()'].join('\n'),sandbox);
  function ready(tab,from=origin,type='ada-argument-ready'){
    for(const fn of listeners)fn({source:tab,origin:from,data:{type}})
  }
  return {active,action,ready,opened,sent,notices,listeners,timeouts}
}

test('the hosted editor sends the clicked manuscript only to its own mapper tab, once',()=>{
  assert.ok(editor.includes(bridge));
  assert.ok(editor.includes("'importFolder',mapper,'depGraph'"));
  const {action,ready,opened,sent,listeners,timeouts,active}=setup();
  action.click();
  const [tab]=opened;
  assert.equal(tab.url,'/arguments.html#editor');
  assert.equal(tab.target,'_blank');
  active.title='Another title';
  active.source='A different manuscript';
  ready(tab,'https://another.example');
  ready({});
  ready(tab,origin,'other-message');
  assert.equal(sent.length,0);
  ready(tab);
  ready(tab);
  assert.deepEqual(sent,[{tab,to:origin,data:{type:'ada-argument-source',
    text:'// @imports '+JSON.stringify(active.imports)+'\n'+draft,title:'A draft',publicationId:'logic'}}]);
  assert.equal(listeners.size+timeouts.size,0);
});

test('simultaneous maps receive independent snapshots, and expired requests are ignored',()=>{
  const {action,ready,opened,sent,timeouts,active}=setup();
  action.click();
  active.title='A second document';
  delete active.adaPublication;
  action.click();
  ready(opened[1]);
  assert.equal(sent.length,1);
  assert.equal(sent[0].data.title,active.title);
  assert.equal(sent[0].data.publicationId,null);
  for(const expire of timeouts)expire();
  ready(opened[0]);
  assert.equal(sent.length,1);
});

test('file pages hide the action, and blocked popups and errors leak no manuscript',()=>{
  assert.equal(setup({protocol:'file:'}).action,null);
  const blocked=setup({blocked:true});
  blocked.action.click();
  assert.equal(blocked.listeners.size,0);
  assert.match(blocked.notices[0],/new tab/);
  const failed=setup({error:true});
  failed.action.click();
  failed.ready(failed.opened[0]);
  const {data}=failed.sent[0];
  assert.equal(data.type,'ada-argument-error');
  assert.equal(data.text,undefined);
  assert.doesNotMatch(data.message,/private/);
});
