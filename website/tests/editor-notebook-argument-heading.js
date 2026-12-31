// Run with tools/preview_test.py. Use the actual printed stop rather than
// setting the selection to the end of the (longer) stored argument number.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const idle=()=>q('#stopCompute')?.disabled,field=()=>q('.nbType');
const assert=(ok,why)=>{if(!ok)throw Error(why)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString(),hit=()=>q('.nbHit[data-line="2"]');
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
const pair=()=>['.nbProofStart','.nbProofSquare'].every(s=>all('.nbPaper '+s).length===1);
const press=key=>field().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
function caret(){
 const sel=getSelection(),prefix=document.createRange();
 prefix.setStart(field(),0);prefix.setEnd(sel.focusNode,sel.focusOffset);
 return prefix.toString().length
}
function mode(id,value){
 const picker=q('#'+id);picker.value=value;picker.dispatchEvent(new Event('change',{bubbles:true}))
}
let serial=0;
async function load(lines){
 mode('languageMode','source');
 const name='Heading '+(++serial),upload=q('#upload'),transfer=new DataTransfer();
 const text=['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}','Theory 1 ('+name+').',...lines].join('\n');
 transfer.items.add(new File([text],name+'.ada',{type:'text/plain'}));
 upload.files=transfer.files;await upload.onchange({target:upload});await until(idle);
 mode('languageMode','notebook');await until(()=>q('.nbHit[data-line="1"]')&&(!lines.length||hit()))
}
async function clickStop(){
 hit().scrollIntoView({block:'center'});
 await wait(80);
 const box=hit().getBoundingClientRect();
 let stop;
 for(const text of hit().closest('.nbPaper').querySelectorAll('svg > g text')){
   for(let i=0;i<text.getNumberOfChars();i++){
     if(text.textContent[i]!=='.')continue;
     const p=text.getEndPositionOfChar(i).matrixTransform(text.getScreenCTM());
     if(p.y>=box.top&&p.y<=box.bottom&&p.x>box.left&&p.x<box.right&&(!stop||p.x>stop.x))stop=p
   }
 }
 assert(stop,'Missing printed period for '+raw());
 const at={clientX:stop.x+1,clientY:stop.y-4,pointerType:'mouse',isPrimary:true,detail:1,bubbles:true,cancelable:true};
 const target=document.elementFromPoint(at.clientX,at.clientY);
 for(const type of ['pointerdown','pointerup','click'])
   target.dispatchEvent(new PointerEvent(type,{...at,buttons:type==='pointerdown'?1:0}));
 await until(()=>focused(2));
 assert(caret()===field().textContent.trimEnd().length,'Clicked after the period but landed at '+caret()+' in '+field().textContent)
}
async function enterBody(heading=view.state.doc.line(2).text){
 press('Enter');await until(()=>focused(3));
 assert(view.state.doc.line(2).text===heading,'Enter split the heading in '+raw());
 assert(field().textContent==='Proof. QED.'&&caret()==='Proof. '.length,'Expected caret between the squares in '+raw());
 await until(pair)
}
async function checkDraft(text){
 await wait(550);
 const ink=all('.nbPaper svg text').map(t=>t.textContent).join('').replace(/\s/g,'');
 assert(view.state.doc.line(2).text.trim()===text&&ink.includes(text.replace(/\s/g,'')),
   'Draft was reformatted in '+raw());
 assert(!q('.nbPaper .nbProofStart,.nbPaper .nbProofSquare,.nbRight[data-line="2"] .nbVerdict,.nbLeft[data-line="2"] .nbCommentMark'),
   'Unexpected proof or comment marker in '+raw())
}
await load([]);
q('#nbWrite').click();await until(()=>focused(2));
for(const c of 'Argument.')assert(document.execCommand('insertText',false,c),'Lost focus');
field().blur();await until(()=>!field()&&hit());
await checkDraft('Argument.');
await clickStop();await enterBody('Argument 1.1.');
await load([]);
q('#nbWrite').click();await until(()=>focused(2));
for(const part of ['Argument',' (First',').']){
 for(const c of part)assert(document.execCommand('insertText',false,c),'Lost focus');
 await checkDraft(field().textContent)
}
const draft=view.state.doc.line(2).text;
await load([draft]);await checkDraft('Argument (First).');
await clickStop();await enterBody('Argument 1.1 (First).');
q('#undo').click();await until(()=>view.state.doc.lines===2);
await checkDraft('Argument (First).');
q('#redo').click();await until(pair);
assert(raw().endsWith('Argument 1.1 (First).\nProof. QED.'),'Redo did not restore the whole argument');
await load(['# Argument.']);
await clickStop();press('Enter');await until(()=>focused(3));
assert(view.state.doc.line(2).text==='# Argument.'&&!pair(),'Comment became an argument');
await load(['Argument 1.1.']);
await clickStop();
press('Home');press('End');
assert(caret()===field().textContent.length,'End stopped inside the generated number');
await enterBody();
const empty=raw();
await clickStop();await enterBody();
assert(raw()===empty,'Reopening an argument duplicated its squares');
assert(document.execCommand('insertText',false,'Assume P[x].'),'Lost body focus');
await until(()=>raw().includes('Assume P[x].'));
const written=raw();
await clickStop();press('Enter');await until(()=>focused(3)&&pair());
assert(raw()===written,'Reopening the heading changed an existing deduction');

const next='Theorem 1.2. [[P[x]]:[Q[y]]].';
await load(['Argument 1.1 (Identity).   ',next]);
await clickStop();await enterBody();
assert(raw().endsWith('\n'+next),'The following theorem moved into the argument');
await load(['Argument 1.1.']);
await clickStop();mode('nbMode','deductions');await enterBody();
for(const marker of ['Proof.','QED.']){
 await load(['Argument 1.1.',marker]);
 await clickStop();await enterBody();
 assert(view.state.doc.lines===3,'Duplicated a saved proof boundary in '+raw())
}
return {deferred:true,draftReload:true,undo:true,comment:true,click:true,end:true,reopen:true,spaces:true,mode:true,recovery:true};
