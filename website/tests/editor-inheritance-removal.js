// Run with tools/preview_test.py. Exercise the real file loader, inheritance
// manager, persistent draft and archive writer in an empty browser profile.
const get=id=>document.getElementById(id);
const assert=(test,message)=>{if(!test)throw Error(message)};
const draft=()=>{
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store.docs.find(d=>d.id===store.current)
};
const rows=()=>[...document.querySelectorAll('.inheritLine')];
const row=name=>rows().find(r=>r.querySelector('strong').textContent===name);
const remove=name=>[...row(name).querySelectorAll('button')].find(b=>b.textContent==='Remove');
const parent=(alias,...parents)=>({alias,title:alias,filename:alias+'.ada',source:'Theory 1 ('+alias+').',
 inherited:true,parents,publicationId:alias.toLowerCase()});
const manuscript='Theory 9 (Child).\n# Keep this text.\nTheorem 9.1. For any x we have x = x.';
async function loadFile(text,name){
 const transfer=new DataTransfer(),input=get('upload');
 transfer.items.add(new File([text],name+'.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>get('stopCompute').disabled&&draft()?.source===manuscript)
}
function expect(names,imports=names){
 const displayed=rows().map(r=>r.querySelector('strong').textContent);
 assert(get('dialog').open&&get('dialog').querySelector('h2').textContent==='Inherited theories','Manager closed or changed');
 assert(displayed.join()===names,'Unexpected list '+displayed);
 assert((draft().imports||[]).map(i=>i.alias).join()===imports,'Saved imports differ from list');
 assert(draft().source===manuscript,'Removing a dependency edited the manuscript');
 assert(get('importFolder').textContent.trim()===(displayed.length?'Inherited ('+displayed.length+')':'Inherit theory'),'Stale toolbar count')
}
await until(()=>document.querySelector('.cm-content')&&get('stopCompute').disabled);
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
// Test direct parent edges together with a flattened ancestry, a shared
// base, an unrelated standalone parent, and an ordinary file import.
const local={...parent('Local'),inherited:false,publicationId:undefined};
const all=[local,parent('Base'),parent('Shared','Base'),parent('Left','Shared'),
 parent('Middle','Left'),parent('Top','Middle'),parent('Right','Base','Shared'),parent('Separate')];
await loadFile('// @imports '+JSON.stringify(all)+'\n'+manuscript,'Several branches');
get('importFolder').click();
expect('Base,Shared,Left,Middle,Top,Right,Separate','Local,Base,Shared,Left,Middle,Top,Right,Separate');
assert(remove('Shared').disabled&&remove('Middle').disabled,'Required row is removable');
assert(row('Top').textContent.includes('Also removes Middle, Left'),'Incorrect chain preview');
const old=remove('Separate');
remove('Top').click();
expect('Base,Shared,Right,Separate','Local,Base,Shared,Right,Separate');
assert(row('Right').textContent.includes('Also removes Shared, Base'),'Newly exclusive prerequisites missing');
old.click();
expect('Base,Shared,Right,Separate','Local,Base,Shared,Right,Separate');
remove('Separate').click();
expect('Base,Shared,Right','Local,Base,Shared,Right');
remove('Right').click();
expect('','Local');
assert(document.querySelector('.inheritList').textContent.includes('no inherited theories'),'Empty list missing');
document.querySelector('.importFoot .primary').click();
assert(!get('dialog').open,'Done did not close the manager');
// Save a partially reduced draft through the same compressed file path as
// File → Download source and reopen it after removing the final branch.
await loadFile('// @imports '+JSON.stringify(all.slice(1))+'\n'+manuscript,'Saved branches');
get('importFolder').click();
remove('Right').click();
expect('Base,Shared,Left,Middle,Top,Separate');
remove('Top').click();
expect('Separate');
document.querySelector('.importFoot .primary').click();
let download;
const click=HTMLAnchorElement.prototype.click;
try{
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))download=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 get('file').click();
 [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
 await until(()=>download)
}finally{HTMLAnchorElement.prototype.click=click}
get('importFolder').click();
remove('Separate').click();
expect('');
document.querySelector('.importFoot .primary').click();
await loadFile(await download,'Reopened');
get('importFolder').click();
expect('Separate');
return {chain:true,shared:true,empty:true,local:true,reopened:true};
