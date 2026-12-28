// Run via tools/preview_test.py on ADA_Local.html in a fresh offline profile.
// Stand in for the platform file picker, keeping everything in the test page.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(value,note)=>{if(!value)throw Error(note+' · '+q('#toast').textContent)};
const idle=()=>q('#stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const parent='Theory 1 (Base).\nFormulators 1.1. P(), a.\nAxiom 1.2. P(a).\nTheorem 1.3. P(a).\nConclude P(a). QED.';
const child='Theory 2 (Local).\nTheorem 2.1. P(a).\nConclude P(a). QED.';
function drop(name,body){
 const dt=new DataTransfer();
 dt.items.add(new File([body],name+'.ada',{type:'text/plain'}));
 cm.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}))
}
drop('Base',parent);
await until(()=>source()===parent&&q('#saveStatus').textContent==='Browser draft');
drop('Child',child);
await until(()=>source()===child&&q('#saveStatus').textContent==='Browser draft');
q('#localDrafts').click();
await until(()=>q('#dialog[open] .draftCard .inheritDraft'));
const base=all('.draftCard').find(n=>n.querySelector('strong').textContent==='Base');
assert(base,'Expected the first draft to be retained');
base.querySelector('.inheritDraft').click();
await until(()=>q('.fileChoice'));
q('#dialog .importFoot .primary').click();
await until(()=>!q('#dialog').open&&q('#importFolder').textContent.includes('(1)'));
q('#run').click();
await until(()=>idle()&&q('#editor .proofBadge')?.dataset.state==='confirmed',30000);
let writes=0,requests=0,text='';
const handle={
 name:'Child.ada',getFile:async()=>new File([text],'Child.ada'),
 requestPermission:async()=> 'granted',
 createWritable:async()=>({write:async value=>{text=value;writes++},close:async()=>{}})
};
window.showSaveFilePicker=async()=>{requests++;return handle};
window.showOpenFilePicker=async()=>[handle];
async function save(){
 const n=writes;
 q('#saveTheory').click();
 await until(()=>writes>n&&q('#saveStatus').textContent==='File saved');
 assert(text.endsWith(source()),'The file does not have the latest text')
}
await save();
const header=JSON.parse(text.split('\n')[0].slice('// @imports '.length));
assert(header.analysis?.mac&&header.gzip,'Missing checked dependency');
view.dispatch({changes:{from:source().length,insert:'\n# Revised.'},userEvent:'input.type'});
await save();
assert(writes===2&&requests===1,'Second save did not reuse the file');
const revised=source();
drop('Another','Theory 3 (Another).');
await until(()=>source()==='Theory 3 (Another).');
q('#localOpen').click();
await until(()=>source()===revised);
await save();
assert(writes===3&&requests===1,'Saving the reopened file asked for a new destination');
text+=' # External edit.';
q('#saveTheory').click();
await until(()=>q('#toast').textContent.includes('changed elsewhere'));
assert(writes===3&&text.endsWith('# External edit.'),'Overwrote an external change');
q('#importFolder').click();
await until(()=>q('.inheritLine'));
all('.inheritLine button').find(n=>n.textContent==='Remove').click();
assert(q('#dialog').open&&!q('.inheritLine'),'Removing an import closed the dialog or kept the import');
q('#close').click();
assert(source()===revised,'Dropping, saving or changing inheritance altered the manuscript');
return {dragDrop:true,inherit:true,confirmed:true,writes,requests,protected:true}
