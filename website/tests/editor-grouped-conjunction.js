// Exercise actual new-document defaults, file round trips and the native
// transcript. A changed grammar must not leak across consecutive uploads.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(value,reason)=>{if(!value)throw Error(reason)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const action=label=>{
  q('#file').click();
  const command=all('#pop button').find(b=>b.textContent.includes(label));
  assert(command,'Missing '+label);
  command.click()
};
const noAuto=()=>{
  for(const key of ['autoRecheck','insertSteps'])
    if(q('#'+key).getAttribute('aria-checked')==='true')q('#'+key).click()
};
noAuto();
action('New document');
const source=[
 'Theory 1 (Grouping).',
 'Formulators 1.1. p, q, r, P(), Q(), R().',
 'Axiom 1.2. (P(p) ∧ Q(q)) ∧ R(r).',
 'Axiom 1.3. P(p) ∧ (Q(q) ∧ R(r)).',
 'Axiom 1.4. P(p) and Q(q) and R(r).'
].join('\n');
await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
view.dispatch({changes:{from:0,to:view.state.doc.length,insert:source},userEvent:'input.type'});
const mode=value=>{
 const choice=q('#languageMode');
 choice.value=value;
 choice.dispatchEvent(new Event('change',{bubbles:true}))
};
async function download(){
 const click=HTMLAnchorElement.prototype.click;
 let file;
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 try{action('Download source');await until(()=>file);return await file}
 finally{HTMLAnchorElement.prototype.click=click}
}
async function open(raw){
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([raw],'Grouping.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 noAuto()
}
async function check(grouped){
 mode('ada');
 const read=()=>all('.explicitExpression').map(n=>n.textContent.replace(/\s/g,''));
 await until(()=>read().length>=4,45000);
 const lines=read(),flat='[P[p]][Q[q]][R[r]]';
 assert(lines.includes(flat),'Missing separate components '+lines);
 assert(lines.includes('[:[:[P[p]][Q[q]]][R[r]]]')===grouped,'First grouping '+lines);
 assert(lines.includes('[:[P[p]][:[Q[q]][R[r]]]]')===grouped,'Second grouping '+lines);
 if(!grouped)assert(lines.filter(line=>line===flat).length===3,'Legacy grouping '+lines);
 mode('source');
 await until(()=>!q('.explicitExpression')||q('#languageView').hidden);
 const raw=await download();
 assert(raw.includes('"groupedConjunction":true')===grouped,'Wrong grammar in download');
 assert(raw.endsWith(source)&&!raw.includes('\ufe00'),'Changed author source');
 return raw
}
const copy=await check(true);
await open(source);await check(false);
await open(copy);await check(true);
return {created:true,legacy:true,reopened:true,native:true}
