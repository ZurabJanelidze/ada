// Run with tools/preview_test.py against the hosted and standalone editors.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#viewMenu')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
const source=[
 'Theory 1 (Expressions).',
 'Formulators 1.1. a, b, P(), Q(), Pair(,).',
 'Axiom 1.2. Q(a).',
 'Axiom 1.3. Q(b).',
 'Theorem (example) 1.4. If P(a) then Q(a).',
 '[1.4.1] Assume P(a). [1.4.2] Conclude by Axiom 1.2: Q(a). QED.',
 '# Compare {{P(a)}} with {{Q(a)}}.'
].join('\n');
const files=new DataTransfer(),upload=q('#upload');
const displays={enabled:true,writer:'leo',renderAll:true,entries:[]};
files.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+source],'Expressions.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const changeMode=value=>{mode.value=value;mode.dispatchEvent(new Event('change',{bubbles:true}))};
const hit=n=>q('.nbHit[data-line="'+n+'"]');
const open=()=>q('#expressionTreeDialog')?.open;
const preview=()=>q('#etPreview')?.textContent.replace(/\s/g,'');
const nodes=()=>all('#expressionTreeDialog .etNode');
const label=n=>n.querySelector('.etLabel')?.textContent.trim();
function control(selector){
 const item=q(selector);
 assert(item?.getClientRects().length&&!item.disabled,'Unavailable control '+selector);
 return item
}
// Emulate moving focus on a menu press unless the editor preserves it.
function press(selector){
 const item=control(selector),init={bubbles:true,cancelable:true,detail:1,button:0,pointerType:'mouse',isPrimary:true};
 const down={...init,buttons:1};
 if(item.dispatchEvent(new PointerEvent('pointerdown',down))&&item.dispatchEvent(new MouseEvent('mousedown',down)))
   item.focus({preventScroll:true});
 item.dispatchEvent(new PointerEvent('pointerup',init));
 item.dispatchEvent(new MouseEvent('mouseup',init));
 item.dispatchEvent(new MouseEvent('click',init))
}
async function menu(){
 press('#viewMenu');await wait(120);
 press('#viewMenuPanel #expressionTree');
 await until(()=>open()&&nodes().length)
}
function type(selector,text){
 const input=control(selector);
 input.focus();input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));
 return input
}
async function replace(node,text){
 assert(node,'Missing tree node in '+preview());
 node.click();
 const input=type('#etValue',text);
 input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 await wait(60);
 assert(open(),'A node edit closed the tree')
}
async function close(selector){
 control(selector).click();await until(()=>!open());
 await wait(120)
}
changeMode('notebook');
await until(()=>hit(6)||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
hit(6).click();
await until(()=>field()?.dataset.line==='6');
const paragraph=field().textContent,at=paragraph.lastIndexOf('Q(a)')+2;
assert(at>1&&paragraph.includes('(Assumption 1)')&&paragraph.includes('(Conclusion 1)'),
  'Missing visible proof labels in '+paragraph);
getSelection().collapse(field().firstChild,at);
await wait(140);
// Several proof steps share a line. The display has changing label widths,
// an added Proof prefix, and a citation with a decimal point.
await menu();
assert(preview()==='Q(a)','Wrong proof expression '+preview());
const leaf=()=>nodes().find(n=>label(n)==='a');
await replace(leaf(),'b');
assert(preview()==='Q(b)'&&raw()===source,'Draft changed manuscript or wrong leaf');
await close('#etCancel');
assert(raw()===source&&field()===document.activeElement&&field()?.textContent===paragraph&&
  getSelection().focusOffset===at,'Cancel lost the manuscript or Notebook cursor');
await menu();
assert(preview()==='Q(a)','Cancelled tree was retained');
await replace(leaf(),'b');
control('#etUndo').click();await until(()=>preview()==='Q(a)');
control('#etRedo').click();await until(()=>preview()==='Q(b)');
assert(raw()===source,'Tree undo or redo escaped the draft');
await close('#etApply');
const changed=source.replace('Axiom 1.2: Q(a).','Axiom 1.2: Q(b).');
assert(raw()===changed,'Apply changed a label, citation, punctuation or neighbouring sentence\n'+raw());
await until(()=>field()?.dataset.line==='6'&&field().textContent.includes('Q(b)'));
assert(field()===document.activeElement,'Apply lost Notebook focus');
q('#undo').click();await until(()=>raw()===source);
q('#redo').click();await until(()=>raw()===changed);

// Use the real printed glyph coordinates to open a different sentence.
await until(()=>hit(5));hit(5).scrollIntoView({block:'center'});await wait(200);
const target=hit(5),box=target.getBoundingClientRect(),glyphs=[];
for(const node of target.closest('.nbPaper').querySelectorAll('svg>g text')){
 for(let i=0;i<node.getNumberOfChars();i++){
   const p=node.getStartPositionOfChar(i).matrixTransform(node.getScreenCTM());
   if(p.y-5>=box.top&&p.y-5<box.bottom&&p.x>=box.left-1&&p.x<box.right)
     glyphs.push({x:p.x+.6,y:p.y-5,s:node.textContent[i]})
 }
}
const printed=glyphs.map(g=>g.s).join(''),point=glyphs[printed.indexOf('P(a)')];
assert(point,'Missing printed premise '+printed);
target.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,detail:2,button:0,
  clientX:point.x,clientY:point.y}));
await until(()=>open()&&nodes().length);
assert(preview()==='IfP(a)thenQ(a)'&&nodes().length>=5,'Wrong tree from double click '+preview());
// A collapsed branch stays in the preview. Changing the order or
// wrapping a subtree is reversible even before the editor gets a change.
const root=()=>nodes().find(n=>n.dataset.path==='');
root().click();control('#etFold').click();
assert(nodes().length===1&&preview()==='IfP(a)thenQ(a)','Folding discarded the branch');
control('#etExpand').click();control('#etSwap').click();
assert(preview()==='IfQ(a)thenP(a)','Swap lost the connective');
control('#etUndo').click();
nodes().find(n=>n.dataset.path==='1').click();
control('#etWrap').click();control('#etCustom').click();
type('#etPattern','Test()');control('#etCreate').click();
const custom=all('#expressionTreeDialog .etForm').find(b=>b.textContent.includes('Test()'));
assert(custom,'No custom formulator');custom.click();
assert(preview()==='IfP(a)thenTest(Q(a))','Wrapping lost the selected branch '+preview());
control('#etSave').click();
assert(all('.etForm').some(b=>b.textContent.includes('Test(Q(a))')),'Branch missing from shelf');
control('#etUndo').click();
assert(raw()===changed&&preview()==='IfP(a)thenQ(a)','A draft edit leaked');
await close('#etCancel');
assert(raw()===changed,'Double click wrote the printed text to the source');

// Build a new two-slot expression from the theory's own formulators.
// Only the second inline formula may change, even in an authored comment.
changeMode('source');await until(()=>!field());view.focus();
view.dispatch({selection:{anchor:raw().lastIndexOf('Q(a)')+2}});
await menu();
assert(preview()==='Q(a)','Source cursor selected the wrong inline expression');
control('#etNew').click();
type('#etSearch','Pair');
const pair=()=>all('#expressionTreeDialog .etForm').find(e=>e.textContent.includes('Pair'));
await until(pair);pair().click();
await until(()=>nodes().length===3);
assert(q('#etApply').disabled&&raw()===changed,'An unfinished tree could overwrite the manuscript');
const child=index=>nodes().find(n=>n.dataset.path===String(index));
await replace(child(0),'a');await replace(child(1),'b');
assert(preview()==='Pair(a,b)','Incorrect formulator insertion '+preview());
await close('#etApply');
assert(raw().replace('Pair(a, b)','Pair(a,b)')===changed.replace('{{Q(a)}}','{{Pair(a,b)}}'),
  'Custom tree damaged the surrounding comment '+raw());
q('#undo').click();await until(()=>raw()===changed);
return {menu:true,doubleClick:true,proofStep:true,cancel:true,undo:true,source:true,library:true,customTree:true}
