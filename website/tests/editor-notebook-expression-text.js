// Real typing, including the user's unmatched right parenthesis. Source,
// caret and visible text must agree even with operator templates installed.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),field=()=>q('.nbType'),hit=n=>q('.nbHit[data-line="'+n+'"]');
const source=()=>view.state.doc.toString();
const compact=s=>s.replace(/\s/g,'');
async function open(raw){
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([raw],'Brackets.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>hit(lines.length))
}
async function select(n){
 hit(n).click();await until(()=>field()?.dataset.line===String(n)&&document.activeElement===field())
}
async function download(){
 const click=HTMLAnchorElement.prototype.click;
 let file;
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 try{
   q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
   await until(()=>file);return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
const right='X(x) ∨ Y(y))⇒ Z(z)',pair='('+right,plain='X(x) ∨ Y(y)⇒ Z(z)';
const lines=['Theory 1 (Expressions).',
 'Formulators 1.1. () ∨ (), () ⇒ (), X(), Y(), Z(), x, y, z.',
 '\t{{'+right+'}}.','# Another {{'+right+'}} here.',
 '# Leave {{((X(x) ∨ Y(y))⇒ Z(z))}} alone.'];
const settings={writer:'leo',enabled:true,entries:[
 {theory:'1',token:'[] ∨ []',tex:'$#1\\lor #2$'},
 {theory:'1',token:'[] ⇒ []',tex:'$#1\\Rightarrow #2$'},
 {theory:'1',token:'X[]',tex:'$\\star(#1)$'}
],renderAll:true};
const printed=()=>compact(all('.nbPaper>svg [data-notebook-mode="expressions"]').map(n=>n.textContent).join(''));
const expected=[right,right,'('+pair+')'];
async function verify(stage){
 await wait(520);
 assert(source()===lines.join('\n'),stage+' modified the source '+source());
 assert(printed()===compact(expected.join('')),stage+' changed the printed text '+printed())
}
async function change(i,old,next,where,insert){
 const text=field().textContent,pos=text.indexOf(where)+(where==='Y(y)'?4:0);
 assert(pos>=0&&text.includes(old),'Could not locate '+old+' in '+text);
 const node=field().firstChild;
 getSelection().setBaseAndExtent(node,pos,node,pos+(insert?0:1));
 assert(document.execCommand(insert?'insertText':'delete',false,insert),'Input failed');
 lines[i-1]=lines[i-1].replace(old,next);expected[i-3]=next;
 const check=()=>assert(field()?.textContent===text.replace(old,next)&&
   getSelection().isCollapsed&&getSelection().focusOffset===pos+insert.length,'Caret or text moved in '+next);
 check();await verify(next);check()
}
await open('// @displays v1 '+JSON.stringify(settings)+'\n'+lines.join('\n'));
await verify('Open');
for(const n of [3,4]){
 await select(n);
 await change(n,right,pair,'X(x)','(');
 await change(n,pair,right,'(X(x)','');
 await change(n,right,plain,'Y(y)','');
 const left='('+plain;
 await change(n,plain,left,'X(x)','(');
 await change(n,left,pair,'Y(y)',')');
 await select(2);await select(n);await verify('Refocus');
 assert(field().textContent.includes(pair),'Lost grouping when focusing the expression')
}
await select(2);
const saved=await download();
assert(saved.endsWith(lines.join('\n')),'Saved source differs');
await open(saved);await verify('Reopen');
return {standalone:true,inline:true,unmatched:true,grouping:true,rawText:true,caret:true,reopened:true}
