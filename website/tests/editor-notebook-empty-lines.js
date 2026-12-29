// Run on the main Notebook surface with tools/preview_test.py. Empty
// manuscript lines must keep their own printed space outside the active edit.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const hit=n=>q('.nbHit[data-line="'+n+'"]'),left=n=>q('.nbLeft[data-line="'+n+'"]');
const field=()=>q('.nbType'),rect=node=>node.getBoundingClientRect();
const active=n=>field()?.dataset.line===String(n)&&document.activeElement===field()&&q('.nbCaret');
const lines=[
 '', '  ', 'Theory 1 (Spacing).', '# First paragraph.', '', '', '   ', '#', '# Next paragraph.',
 'Formulators 1.1. P(), a.', 'Theorem 1.2. If P(a) then P(a).', 'Proof. Assume P(a).',
 '', '', 'Conclude P(a). QED.', '# Last paragraph.', '', ''
];
const original=lines.join('\n'),mode=q('#languageMode');
const change=to=>{mode.value=to;mode.dispatchEvent(new Event('change'))};
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+original],'Spacing.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
change('notebook');
const press=key=>field().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
async function select(n){
 hit(n).click();await until(()=>active(n));
 const c=rect(q('.nbCaret')),row=rect(hit(n));
 assert(c.top<row.bottom&&c.bottom>row.top,'Caret left the selected line '+n)
}
function expect(why){
 assert(source()===lines.join('\n'),why+'\n'+JSON.stringify(source()));
 assert(!q('.nbNotice'),q('.nbNotice')?.innerText)
}
async function layout(){
 await until(()=>hit(lines.findIndex(l=>l==='# Last paragraph.')+1)||q('.nbNotice'),30000);
 expect('Viewing blank lines rewrote the manuscript');
 const empty=lines.flatMap((s,i)=>!s.trim()||s==='#'?[i+1]:[]);
 const height=rect(hit(4)).height;
 for(const i of empty){
   const box=hit(i),margin=left(i);
   assert(box&&margin?.querySelector('.nbNumber'),'Missing empty line or margin '+i);
   const r=rect(box);
   assert(r.height>=height*.7&&r.width>100,'No writing space at '+i);
   assert(!!margin.querySelector('.nbCommentMark')===(lines[i-1]==='#'),'Incorrect comment marker at '+i);
   if(hit(i-1))assert(rect(hit(i-1)).bottom<=r.top+1,'Blank line overlaps line '+(i-1));
   if(hit(i+1))assert(rect(hit(i+1)).top>=r.bottom-1,'Blank line overlaps line '+(i+1))
 }
 assert(all('.nbProofStart').length===1&&all('.nbProofSquare').length===1,'Blank lines changed proof boundaries')
}
await layout();
// Exercise a point in the middle of a blank strip, beyond the start of its text.
hit(6).scrollIntoView({block:'center'});await wait(40);
const r=rect(hit(6)),point={clientX:r.left+r.width/2,clientY:r.top+r.height/2,
 button:0,pointerType:'mouse',isPrimary:true,detail:1,bubbles:true,cancelable:true};
const target=document.elementFromPoint(point.clientX,point.clientY);
assert(target===hit(6),'Blank line covered by a different click target');
for(const type of ['pointerdown','pointerup','click'])
 target.dispatchEvent(new PointerEvent(type,{...point,buttons:type==='pointerdown'?1:0}));
await until(()=>active(6));
assert(getSelection().focusOffset===0,'The empty writing line contains a placeholder');
for(const n of [1,2,5,6,7,8,13,14,17,18,9])await select(n);
await layout();
assert(source()===original,'Clicking blank lines changed the source');
await select(4);
for(let n=5;n<=9;n++){
 press('ArrowDown');await until(()=>active(n));
 assert(hit(n-1),'Moving down hid the preceding line '+(n-1))
}
for(let n=8;n>=4;n--){
 press('ArrowUp');await until(()=>active(n));
 assert(hit(n+1),'Moving up hid the following line '+(n+1))
}
await layout();
// A run of empty lines typed with Enter must stay on the page after
// leaving the last one. Delete removes exactly one. On an indented
// line Backspace must first return the caret to the line's own margin.
async function cancelIndent(n){
 const margin=rect(hit(n)).left;
 assert(rect(q('.nbCaret')).left>margin+10,'No automatic indent at '+n);
 press('Backspace');
 await until(()=>active(n)&&Math.abs(rect(q('.nbCaret')).left-margin)<3,2200);
 expect('Removing the indent changed the blank line')
}
await select(18);
for(let n=19;n<=20;n++){
 press('Enter');lines.push('');
 await until(()=>active(n)&&hit(n))
}
await select(9);await layout();
await select(19);press('Delete');lines.pop();
await until(()=>active(19)&&!hit(20));await layout();
await cancelIndent(19);
press('Backspace');lines.pop();
await until(()=>active(18)&&!hit(19));await layout();
// Writing in one empty line must preserve every other blank, including
// the two consecutive empty lines inside the proof and both at EOF.
await select(6);
assert(document.execCommand('insertText',false,'A new paragraph.'),'Could not type on an empty line');
lines[5]='# A new paragraph.';
press('Escape');
await until(()=>!field()&&all('.nbPaper>svg').some(s=>s.textContent.replace(/\s/g,'').includes('Anewparagraph.')));
await layout();
await select(13);
assert(document.execCommand('insertText',false,'Conclude P(a).'),'Could not type in an empty proof line');
lines[12]='Conclude P(a).';
press('Escape');
await until(()=>!field()&&all('.nbPaper svg text').filter(s=>s.textContent==='Conclude').length===2);
await layout();
// Insert a blank before the remaining blank, then deliberately delete just
// one. Both actions must survive leaving and re-entering the Notebook.
await select(14);press('Enter');
lines.splice(13,0,'');
await until(()=>active(15)&&hit(lines.length));
await layout();
await cancelIndent(15);
press('Backspace');
lines.splice(14,1);
await until(()=>active(14)&&!hit(lines.length+1));
await layout();
change('source');await until(()=>!q('.nbPaper'));
change('notebook');await layout();
return {leading:true,consecutive:true,whitespace:true,trailing:true,comments:true,proof:true,arrows:true,editing:true,deletion:true,reopen:true}
