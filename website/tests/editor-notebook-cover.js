// Run with tools/preview_test.py. Check visible ink and DOM identity instead
// of asserting wall-clock times on machines with different frame rates.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const frame=()=>new Promise(requestAnimationFrame);
await until(()=>q('.cm-content')&&q('#stopCompute').disabled&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const fields={title:'Sample',author:'Someone',abstract:'Initial paragraph.',msc:'03B20'};
const lines=['Theory Sample.','Section (Foundations).','Subsection (First principles).'];
for(let i=1;i<=45;i++)lines.push('Theorem A1.'+i+'. Truth.','Assume nothing. Conclude nothing by citation. QED.');
lines.push('Section (Applications).','Subsection (Consequences).','Theorem B1.1. Truth.','Conclude by Theorem A1.1. QED.');
const source=lines.join('\n'),upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n// @cover v1 '+
  JSON.stringify(fields)+'\n'+source],'Sample.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(()=>q('#stopCompute').disabled);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
const body=()=>q('.nbHit[data-line]')?.closest('.nbPageHost');
await until(()=>body()&&q('.nbCoverTools')&&all('.nbPaper').length>3,30000);
await wait(300);
const original=body(),start=all('.nbPaper').length;
const node=()=>q('.nbType'),cover=()=>all('.nbPageHost').slice(0,all('.nbPageHost').indexOf(body()));
const ink=(selector='svg')=>cover().flatMap(h=>[...h.querySelectorAll(selector)]).map(n=>n.textContent).join('').replace(/\s/g,'');
const pane=q('#languageView');
function followContents(){
  const first=cover().flatMap(page=>[...page.querySelectorAll('.nbLink')]).find(a=>a.title!=='Go to page 1');
  check(first?.title==='Go to page '+(cover().length+1),'Incorrect contents destination');
  first.click();
  const y=body().getBoundingClientRect().top-pane.getBoundingClientRect().top;
  check(y<30&&y>-500,'Contents missed the opening page');
  const home=body().querySelector('.nbLink[title="Go to page 1"]');
  home.click();check(pane.scrollTop<2,'Imprint missed the cover');
}
function current(key){
  check(node()?.dataset.field===key&&document.activeElement===node()&&q('.nbCaret'),'Lost focus in '+key);
  check(original===body()&&original.isConnected,'Replaced body pages while editing '+key);
  check(!q('.nbNotice'),'Layout failed in '+key);
}
async function edit(key){
  q('.nbCoverTools button[data-field="'+key+'"]').click();
  await until(()=>node()?.dataset.field===key&&q('.nbHit[data-field="'+key+'"]'));
  current(key);
  getSelection().selectAllChildren(node());
}
async function write(key,value){
  await edit(key);
  check(document.execCommand('insertText',false,value),'Failed to write '+key);
  fields[key]=value;
  await until(()=>ink('svg>g').includes(value.replace(/\s/g,'')),4000);
  current(key);
  check(node().textContent===value,'Lost input in '+key);
}
await edit('abstract');
let word='';
for(const c of 'New paragraph'){
  check(document.execCommand('insertText',false,c),'Typing failed');
  word+=c;await frame();
  current('abstract');
  check(ink('svg>g').includes(word.replace(/\s/g,''))&&node().textContent===word,'Missed a typing frame at '+word);
}
const long='A sentence that fills more than one sheet. '.repeat(138)+'Endmark';
await write('abstract',long);
const expanded=all('.nbPaper').length;
check(expanded>start&&cover().length>1,'Missing overflow pages');
check(body().getAttribute('aria-label')==='Page '+(cover().length+1),'Incorrect page number after overflow');
followContents();
await write('abstract','Revised paragraph.');
check(all('.nbPaper').length===start,'Extra cover sheet survived deletion');
followContents();
await write('address','Mathematics Division');
await write('author','Another Author');
await write('msc','03B30');
await write('acknowledgements','With thanks.');
await write('title','Renamed manuscript');
check(ink().includes('Foundations')&&ink().includes('Applications'),'Contents lost during rename');
await wait(500);current('title');
await write('author','Final Author');
let saved;
const click=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){
  if(this.download.endsWith('.ada'))saved=fetch(this.href).then(r=>r.text());
  else click.call(this)
};
try{
  q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
  await until(()=>saved);
  const text=await saved,actual=JSON.parse(text.split('\n').find(l=>l.startsWith('// @cover v1 ')).slice(13));
  for(const [key,value] of Object.entries(fields))check(actual[key]===value,'Wrong saved '+key);
  check(text.trimEnd().endsWith(source),'Changed the proof source');
}finally{HTMLAnchorElement.prototype.click=click}
return {fields:Object.keys(fields).length,pages:start,expanded};
