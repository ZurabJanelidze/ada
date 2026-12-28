// Local draft versions, recovery across tabs and a restorable .ada backup.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(yes,msg)=>{if(!yes)throw Error(msg+' '+q('#toast').textContent)};
const ready=w=>w.document.querySelector('.cm-content')&&!w.document.querySelector('#editorSplash');
await until(()=>ready(window),30000);
const view=w=>{
 const c=w.document.querySelector('.cm-content');
 return c.cmView?.view||c.cmView?.rootView?.view||c.cmTile?.root?.view
};
const source=w=>view(w).state.doc.toString();
const name='Λογική';
async function open(text){
 const dt=new DataTransfer(),input=q('#upload');
 dt.items.add(new File([text],name+'.ada',{type:'text/plain'}));
 input.files=dt.files;await input.onchange({target:input});
 await until(()=>source(window)===text&&q('#saveStatus').textContent==='Browser draft')
}
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const one='Theory 1 (One).',two='Theory 2 (Two).';
await open(one);await open(two);
const frame=document.createElement('iframe');frame.src=location.href;document.body.append(frame);
const w=frame.contentWindow;
await until(()=>ready(w),30000);
assert(source(w)===two,'The last draft did not reopen');
async function append(target,text){
 const cm=view(target);
 cm.dispatch({changes:{from:cm.state.doc.length,insert:text},userEvent:'input.type'});
 await until(()=>target.document.querySelector('#saveStatus').textContent==='Browser draft')
}
await append(window,'\n# Main tab.');
await append(w,'\n# Other tab.');
assert(w.document.title.includes('recovered copy'),'Missing separate conflict copy');
frame.remove();
q('#localDrafts').click();
await until(()=>q('#backupDrafts'));
const titles=all('.draftCard strong').map(n=>n.textContent);
assert(titles.includes(name+' (recovered copy)'),'Lost the edited copy');
const original=HTMLAnchorElement.prototype.click;
let pending;
try{
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.zip'))pending=fetch(this.href).then(r=>r.arrayBuffer());
   else original.call(this)
 };
 q('#backupDrafts').click();
 await until(()=>pending,20000);
 const zip=await pending,raw=new DataView(zip),contents=new Map();
 const decoder=new TextDecoder();
 let at=0;
 while(raw.getUint32(at,true)===0x04034b50){
   const size=raw.getUint32(at+18,true),length=raw.getUint16(at+26,true);
   const filename=decoder.decode(zip.slice(at+30,at+30+length));
   assert(!contents.has(filename)&&filename.endsWith('.ada'),'Bad filename '+filename);
   assert(raw.getUint16(at+6,true)===0x800,'Missing UTF-8 flag');
   at+=30+length;
   const stream=new Blob([zip.slice(at,at+size)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
   contents.set(filename,await new Response(stream).text());
   at+=size
 }
 assert(raw.getUint32(at,true)===0x02014b50&&raw.getUint32(zip.byteLength-22,true)===0x06054b50,'Broken ZIP directory');
 const files=[...contents].filter(([key])=>key.startsWith(name)).map(([,text])=>text);
 for(const last of [one,two+'\n# Main tab.',two+'\n# Other tab.'])
   assert(files.some(text=>text.endsWith(last)),'Backup lost a draft ending in '+last);
 assert(files.length===3,'Backup should omit earlier snapshots');
 return {reopened:true,conflict:true,unicode:true,files:[...contents.keys()]}
}finally{HTMLAnchorElement.prototype.click=original}
