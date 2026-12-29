// Run with tools/preview_test.py against the regular editor, ?new=1 or
// ?view=source. File changes use the real upload and File > New controls.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&q('#languageMode')&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),input=q('#upload');
const initial=new URLSearchParams(location.search).get('view')==='source'?'source':'notebook';
async function check(expected,stage){
 const paper=expected==='notebook';
 assert(mode.value===expected,stage+' opened in '+mode.value);
 assert(q('.languageOption[aria-pressed=true]')?.dataset.language===expected,'View menu out of sync');
 assert(q('#languageView').hidden!==paper&&!!q('#editor').getClientRects().length!==paper,'Wrong pane for '+stage);
 if(paper){
   await until(()=>q('.nbPaper')||q('.nbNotice'),20000);
   assert(!q('.nbNotice'),'Notebook layout error '+q('.nbNotice')?.innerText)
 }else assert(!q('.nbPaper'),'Old Notebook still mounted')
}
function choose(name){
 mode.value=name;
 mode.dispatchEvent(new Event('change',{bubbles:true}))
}
async function open(name,expected){
 const source='Theory 1 ('+name+').\n# '+name+' paragraph.';
 const files=new DataTransfer();
 files.items.add(new File([source],name+'.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 assert(view.state.doc.toString()===source,'Failed to load '+name);
 await check(expected,name);
 if(expected==='notebook'){
   const hit='.nbHit[data-line="2"]';
   await until(()=>q(hit));
   q(hit).click();
   assert(q('.nbType')?.textContent===name+' paragraph.','Stale notebook after opening '+name)
 }
}
async function fresh(expected){
 if(q('#localNew'))q('#localNew').click();
 else{
   q('#file').click();
   const item=all('#pop button').find(n=>n.textContent.includes('New document'));
   assert(item,'File menu has no New action');item.click()
 }
 await check(expected,'New');
 assert(!view.state.doc.length,'New did not clear the previous manuscript');
 if(expected==='notebook'){
   await until(()=>q('.nbType[data-line="1"]')===document.activeElement);
   assert(document.execCommand('insertText',false,'An opening sentence.'),'Notebook is not editable');
   assert(view.state.doc.toString()==='# An opening sentence.','New text went to the wrong document')
 }
}
await check(initial,'Startup');
await open('First',initial);
await open('Second',initial);
await fresh(initial);
choose('source');await check('source','Explicit source');
await open('Third','source');
await fresh('source');
q('.languageOption[data-language="notebook"]').click();
await check('notebook','View menu');
await open('Fourth','notebook');
return {initial,newDocument:true,openedFiles:true,sourceChoice:true,notebookChoice:true}
