// Run with tools/preview_test.py on public/editor/index.html?new=1.
// A raw premise does not introduce pins. Check the theorem State actually writes.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash')&&q('.nbHit[data-line="1"]'),30000);
for(const id of ['autoRecheck','insertSteps','nbSuggest'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const field=()=>q('.nbType'),source=()=>view.state.doc.toString();
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
const action=n=>q('.nbRight[data-line="'+n+'"] .nbVerdict');
const warnings=()=>all('.nbWarning,.nbVerdict').map(n=>n.title).join(' / ');
const type=text=>{for(const c of text)assert(document.execCommand('insertText',false,c),'Lost typing focus at '+c)};
function mode(name){
 const picker=q('#nbMode');
 if(picker.getClientRects().length){picker.value=name;picker.dispatchEvent(new Event('change'))}
 else q('#nbModes [data-mode="'+name+'"]').click()
}
function raw(expression,manual){
 if(manual)mode('raw');
 type(expression);
 assert(q('#nbMode').value===(manual?'raw':'auto'),'Wrong input mode for '+expression);
 assert(field().dataset.atCaret==='raw','Raw input was not detected for '+expression);
 if(manual)mode('auto')
}
const choose=word=>all('#pop:not([hidden]) button').find(b=>b.textContent.includes(word)).click();
async function open(file,name){
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File([file],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});
 await until(()=>idle()&&file.endsWith(source()))
}
async function exercise(manual){
 const budget=q('#limit');budget.value='3';
 for(const event of ['input','change'])budget.dispatchEvent(new Event(event,{bubbles:true}));
 q('#nbWrite').click();await until(()=>focused(2));
 type('Argument (Unpinned).');
 field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 await until(()=>focused(3));
 type('Assume ');raw('P[x]',manual);type('. Then ');raw('Q[y]',manual);type('. ');
 field().blur();
 await until(()=>!field()&&action(2)?.textContent.trim()==='Confirm');
 const saved=source();
 assert(saved.endsWith('Assume P[x]. Then Q[y]. QED.'),'Changed the written proof '+saved);
 // Force the reader to use the saved manuscript instead of a live mode flag.
 const click=HTMLAnchorElement.prototype.click;
 let file;
 try{
  HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
    else click.call(this)
  };
  q('#file').click();choose('Download source');
  await until(()=>file);file=await file
 }finally{HTMLAnchorElement.prototype.click=click}
 assert(file.endsWith(saved),'Download changed the proof');
 await open(file,manual?'Raw unpinned':'Auto unpinned');
 await until(()=>idle()&&source()===saved&&action(2)?.textContent.trim()==='Confirm');
 action(2).click();
 await until(()=>idle()&&['invalid','confirmed'].includes(action(2)?.dataset.state),30000);
 assert(action(2).dataset.state==='confirmed','Unpinned argument rejected '+warnings());
 assert(source()===saved,'Confirm rewrote the proof '+source());
 q('#nbWrite').click();await until(()=>focused(4));type('Theorem.');
 await until(()=>action(4)?.textContent.trim()==='State');
 action(4).click();choose('(Unpinned)');choose('Raw');
 await until(()=>idle()&&view.state.doc.lines===5,30000);
 const claim=view.state.doc.line(4).text;
 // The kernel freshens local names when closing the argument. Only the subscripts may vary.
 assert(claim.replace(/[₀-₉]/g,'')==='Theorem 1.2. [[P[x]]:[Q[y]]].','Unexpected raw theorem '+claim);
 assert(source().startsWith(saved+'\n')&&source().endsWith('Proof of Theorem 1.2 by Argument 1.1.'),'Changed argument or missing link '+source());
 await until(()=>idle()&&action(4)?.dataset.state==='confirmed',30000);
 return claim
}
const automatic=await exercise(false);
await open('Theory 1 (Raw toolbar).','New toolbar test');
const toolbar=await exercise(true);
return {automatic,toolbar,reopened:true,confirmed:true,sourcePreserved:true};
