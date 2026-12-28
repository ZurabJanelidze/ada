// Exercise the editable Notebook surface with tools/preview_test.py.
const q=s=>document.querySelector(s),box=()=>q('.nbType');
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const lines=['Theory 1 (Arrows).','# a{{1}}{{2}}.','# a {{1}} {{2}} .','# {{3}}',
  '# x{{4','# y\\{{5}}.','# Fraction $\\frac{{1}}{{2}}$.','# Before.',
  '# z{{\\alpha}}.','# {{12}},{{34}}.'];
const text=lines.join('\n'),upload=q('#upload'),dt=new DataTransfer();
dt.items.add(new File([text],'Arrows.ada',{type:'text/plain'}));
upload.files=dt.files;await upload.onchange({target:upload});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
async function open(i){
 const hit='.nbHit[data-line="'+i+'"]';
 await until(()=>q(hit)||q('.nbNotice'),30000);
 assert(!q('.nbNotice'),q('.nbNotice')?.textContent);
 q(hit).click();await until(()=>box()?.dataset.line===String(i)&&document.activeElement===box());
 assert(box().textContent===lines[i-1].slice(2),'Wrong input at line '+i+' '+box().textContent)
}
const sel=getSelection(),at=i=>sel.collapse(box().firstChild,i);
function arrow(dir,shiftKey=false){
 const key=dir>0?'ArrowRight':'ArrowLeft';
 const event=new KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true});
 box().dispatchEvent(event);
 // Synthetic events do not perform an unhandled key's default action.
 if(!event.defaultPrevented)sel.modify(shiftKey?'extend':'move',dir>0?'forward':'backward','character')
}
function walk(dir,offsets,shift=false){
 at(offsets[0]);
 for(const target of offsets.slice(1)){
   const start=sel.focusOffset;arrow(dir,shift);
   assert(sel.focusOffset===target&&sel.anchorOffset===(shift?offsets[0]:target),
     box().textContent+' from '+start+' '+(shift?'Shift+':'')+(dir>0?'Right':'Left')+
     ' expected '+target+' got '+sel.anchorOffset+'..'+sel.focusOffset)
 }
}
await open(2);
walk(1,[0,3,8,11,12]);walk(-1,[12,9,4,1,0]);
// A mouse click or direction reversal can start on either edge of a pair.
walk(1,[1,8]);walk(-1,[11,4]);walk(1,[4,11]);walk(-1,[8,1]);
walk(1,[0,1,6,11,12],true);
arrow(-1,true);arrow(-1,true);
assert(sel.toString()==='a{{1}}','Shrinking a forward selection split a pair');
walk(-1,[12,11,6,1,0],true);
arrow(1,true);arrow(1,true);
assert(sel.toString()==='{{2}}.','Shrinking a backward selection split a pair');
walk(1,[3,4],true);assert(sel.toString()==='1','Selected a closing brace with the digit');
arrow(-1,true);assert(sel.isCollapsed&&sel.focusOffset===3,'Shift failed to return to its anchor');
await open(3);
walk(1,[0,1,4,7,10,13,14,15]);walk(-1,[15,14,11,8,5,2,1,0]);
at(2);
for(const opts of [{isComposing:true},{altKey:true},{metaKey:true},{ctrlKey:true}]){
 const event=new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true,...opts});
 box().dispatchEvent(event);
 assert(!event.defaultPrevented&&sel.focusOffset===2,'Replaced a browser shortcut or composition key')
}
await open(4);
walk(1,[0,5]);walk(-1,[5,0]);
at(2);arrow(-1);
assert(box().dataset.line==='3'&&sel.focusOffset===15,'Leading braces blocked the preceding line');
await open(4);at(3);arrow(1);
assert(box().dataset.line==='5'&&sel.focusOffset===0,'Trailing braces blocked the next line');
// Unfinished, escaped and TeX braces are still individually editable.
for(const i of [5,6,7]){
 await open(i);
 const start=box().textContent.indexOf('{{');
 walk(1,[start,start+1,start+2]);walk(-1,[start+2,start+1,start])
}
// Inside a pair, a control sequence is still one glyph, and a two-digit
// expression still has an editable position between the two digits.
await open(9);walk(1,[0,3,11,12]);walk(-1,[12,9,1,0]);
await open(10);walk(1,[0,3,6,9,10,13,14]);walk(-1,[14,11,10,7,4,3,0]);
assert(view.state.doc.toString()===text,'Arrow navigation rewrote the manuscript');
// The printed page has not had a chance to refresh since this edit.
await open(8);at(6);
assert(document.execCommand('insertText',false,'{{6}}'),'Could not type the expression');
walk(-1,[11,6,5]);walk(1,[5,8,11,12]);
assert(view.state.doc.line(8).text==='# Before{{6}}.','Changed the inserted expression');
return {adjacent:true,spaces:true,selection:true,paragraphs:true,literal:true,typing:true}
