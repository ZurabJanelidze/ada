// Run with tools/preview_test.py. Open stored comments so the editor has
// no active insertion fragment to tell it which delimiters to remove.
const q=s=>document.querySelector(s),box=()=>q('.nbType');
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const lines=['Theory 1 (Deletion).','# First {{x}}.','# Next {{𝑥}}.','# Whole {{R(a,b)}}.',
 '# Partial {{123}}.','# Raw {{`z`}}.','# Fraction $\\frac{{1}}{{2}}$.','# Literal \\{{5}}.'];
const upload=q('#upload'),dt=new DataTransfer();
dt.items.add(new File([lines.join('\n')],'Deletion.ada',{type:'text/plain'}));
upload.files=dt.files;await upload.onchange({target:upload});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const sel=getSelection(),select=(a,b=a)=>sel.setBaseAndExtent(box().firstChild,a,box().firstChild,b);
let line;
async function open(i){
 line=i;
 const hit='.nbHit[data-line="'+i+'"]';
 await until(()=>q(hit)||q('.nbNotice'),30000);
 assert(!q('.nbNotice'),q('.nbNotice')?.textContent);
 q(hit).click();await until(()=>box()?.dataset.line===String(i)&&document.activeElement===box());
 assert(box().textContent===lines[i-1].slice(2),'Wrong input at line '+i+' '+box().textContent);
 return box().textContent.indexOf('{{')
}
function remove(key){
 const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});
 box().dispatchEvent(event);
 // A synthetic keydown has no native default action.
 if(!event.defaultPrevented)document.execCommand(key==='Delete'?'forwardDelete':'delete')
}
function check(text){
 lines[line-1]='# '+text;
 assert(box().textContent===text,'Line '+line+' expected '+text+' but saw '+box().textContent);
 assert(view.state.doc.toString()===lines.join('\n'),'Unexpected stored manuscript '+view.state.doc)
}
async function checkMode(expected){
 await wait(100);
 assert(box().dataset.atCaret===expected&&q('#nbModes').dataset.detected===expected,
  'Line '+line+' expected '+expected+' mode but got '+box().dataset.atCaret)
}
async function resumeProse(prefix){
 check(prefix+'.');
 assert(sel.isCollapsed&&sel.focusOffset===prefix.length,'Caret moved on line '+line);
 await checkMode('comment');
 assert(document.execCommand('insertText',false,'word'),'Could not resume the comment');
 check(prefix+'word.');
 await checkMode('comment')
}
// Backspace just beyond the hidden closing pair. Delete just before the
// opening pair must consume a whole mathematical italic x (two UTF-16 units).
await open(2);select(box().textContent.indexOf('}}')+2);
remove('Backspace');await resumeProse('First ');
select(await open(3));remove('Delete');await resumeProse('Next ');
// A native selection can cover just the glyphs, excluding both pairs.
const whole=await open(4);
select(whole+2,box().textContent.indexOf('}}'));await checkMode('expressions');
document.execCommand('delete');await resumeProse('Whole ');
// Leave the surviving digits marked and editable.
const partial=await open(5);
select(box().textContent.indexOf('}}')+2);remove('Backspace');
check('Partial {{12}}.');select(partial+3);await checkMode('expressions');
assert(document.execCommand('insertText',false,'4'),'Could not edit the surviving formula');
check('Partial {{142}}.');
// A committed raw letter also has invisible delimiters.
const raw=await open(6);select(raw+3);await checkMode('raw');
select(raw);remove('Delete');await resumeProse('Raw ');
// Ordinary braces in TeX and escaped text remain part of the manuscript.
const tex=await open(7);select(tex+2,tex+3);await checkMode('latex');
document.execCommand('delete');check('Fraction $\\frac{{}}{{2}}$.');await checkMode('latex');
const literal=await open(8);select(literal+2,literal+3);
document.execCommand('delete');check('Literal \\{{}}.');await checkMode('comment');
await open(2);
const choose=m=>{
 const chooser=q('#nbMode');
 chooser.value=m;chooser.dispatchEvent(new Event('change',{bubbles:true}))
};
select(box().textContent.length-1);choose('expressions');
document.execCommand('insertText',false,'x');check('First word{{x}}.');
remove('Backspace');check('First word.');await checkMode('comment');
assert(q('#nbMode').value==='auto','Deletion left a pending expression insertion');
document.execCommand('insertText',false,'s');check('First words.');
await open(5);
return {backspace:true,forward:true,unicode:true,selection:true,prose:true,partial:true,raw:true,tex:true,literal:true}
