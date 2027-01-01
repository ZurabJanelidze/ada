// Run with tools/preview_test.py on the editor. Split a real proof before
// its closing command, then type and erase the last paragraph.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const lines=['Theory 1 (Closing square).','Formulators 1.1. a, P().',
 'Theorem 1.2. If P(a) then P(a).','Proof. Assume P(a).','Conclude P(a). QED.','# Afterwards.'];
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+lines.join('\n')],'Closing.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const box=()=>q('.nbType'),hit=n=>q('.nbHit[data-line="'+n+'"]');
const rect=n=>n.getBoundingClientRect(),caret=()=>rect(q('.nbCaret'));
const square=()=>q('.nbPaper .nbProofSquare'),words=()=>all('.nbPaper svg text').filter(t=>t.textContent==='Conclude');
const select=(a,b=a)=>getSelection().setBaseAndExtent(box().firstChild,a,box().firstChild,b);
const press=(key,shiftKey=false)=>box().dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true}));
function clickMark(mark){
 const bounds=rect(mark);
 const init={clientX:bounds.left+bounds.width/2,clientY:bounds.top+bounds.height/2,button:0,pointerType:'mouse',isPrimary:true,detail:1,bubbles:true,cancelable:true};
 const target=document.elementFromPoint(init.clientX,init.clientY);
 for(const type of ['pointerdown','pointerup','click'])target.dispatchEvent(new PointerEvent(type,{...init,buttons:type==='pointerdown'?1:0}))
}
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>hit(5)&&square()||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
hit(4).scrollIntoView({block:'center'});await wait(45);
const margin=rect(words()[0]).left,right=rect(square()).right;
// A selection can copy across a proof, but deleting or cutting such a
// selection must not also delete the boundaries as a side effect.
hit(3).click();await until(()=>box()?.dataset.line==='3');
press('Home');
for(let n=0;n<3;n++)press('ArrowDown',true);
press('End',true);
const clipboardData=new DataTransfer();
box().dispatchEvent(new ClipboardEvent('copy',{clipboardData,cancelable:true,bubbles:true}));
const copied=clipboardData.getData('text/plain');
assert(copied.includes('Proof. ■ Assume P(a).\nConclude P(a). □'),'Could not copy both proof paragraphs '+copied);
press('Delete');assert(view.state.doc.toString()===lines.join('\n'),'Deleted through proof boundaries');
press('ArrowLeft');
clickMark(q('.nbProofLabel'));
await until(()=>box()?.dataset.line==='4'&&q('.nbCaret'));
assert(getSelection().focusOffset===7&&caret().left>rect(q('.nbProofStart')).right,'Heading exposed the protected prefix');
clickMark(q('.nbProofStart'));
await until(()=>box()?.dataset.line==='4'&&q('.nbCaret'));
assert(getSelection().focusOffset===7&&caret().left>rect(q('.nbProofStart')).right,'Caret reached the opening square');
assert(!press('Backspace')&&!press('ArrowLeft',true),'Opening could be erased or selected');
press('ArrowLeft');assert(box().dataset.line==='3','Could not navigate above the proof');
press('ArrowRight');assert(box().dataset.line==='4'&&getSelection().focusOffset===7,'Entered inside the opening marker');
press('End');press('Home',true);
assert(getSelection().toString()==='Assume P(a).','Home selected the opening marker');
hit(5).click();await until(()=>box()?.dataset.line==='5');
press('End');
assert(getSelection().focusOffset===box().textContent.indexOf('QED.')&&caret().left<(margin+right)/2,
 'End reached the closing square');
assert(!press('Delete')&&!press('ArrowRight',true),'Closing could be erased or selected');
press('ArrowRight');assert(box().dataset.line==='6','Could not navigate below the proof');
press('Backspace');lines[5]='Afterwards.';
assert(view.state.doc.toString()===lines.join('\n')&&box().dataset.line==='6'&&getSelection().focusOffset===0,
 'Backspace should remove only the margin marker below the proof');
press('Backspace');assert(view.state.doc.toString()===lines.join('\n')&&square(),'Joined text into the closing marker');
press('ArrowLeft');assert(box().dataset.line==='5','Could not return to the proof');
select(box().textContent.indexOf('QED.'));press('Enter');
lines.splice(4,1,'Conclude P(a). ','QED.');
async function blank(){
 await until(()=>box()?.dataset.line==='6'&&hit(7)&&hit(6)&&rect(hit(6)).width>100&&square()&&q('.nbCaret')&&words().length===1);
 assert(getSelection().focusOffset===0&&box().textContent==='QED.','Caret is not before QED');
 assert(Math.abs(caret().left-margin)<2,'Caret jumped from '+margin+' to '+caret().left);
 assert(caret().top>rect(words()[0]).top+5&&caret().top<rect(square()).bottom&&caret().bottom>rect(square()).top,
   'Caret and closing square do not occupy the blank line');
 assert(Math.abs(rect(square()).right-right)<1&&all('.nbProofSquare').length===1,'Moved or duplicated the square');
 assert(view.state.doc.toString()===lines.join('\n'),'Editing the blank line changed the proof '+view.state.doc)
}
await blank();
// Leaving straight after Enter must also restore the printed baseline.
press('ArrowUp');await until(()=>box()?.dataset.line==='5'&&hit(6)&&rect(hit(6)).width<40);
press('ArrowDown');await blank();
const step='Conclude P(a). ';
assert(document.execCommand('insertText',false,step),'Could not type a last step');
await until(()=>words().length===2);
assert(view.state.doc.line(6).text===step+'QED.'&&caret().left>margin&&caret().left<(margin+right)/2,
 'Caret did not follow the inserted step');
select(0,step.length);document.execCommand('delete');
await blank();
press('ArrowUp');await until(()=>box()?.dataset.line==='5'&&rect(hit(6)).width<40);
press('ArrowDown');await blank();
// Leaving the empty line reattaches the mark to the previous sentence.
hit(7).click();await until(()=>box()?.dataset.line==='7'&&rect(hit(6)).width<40);
const end=rect(square()),last=rect(words()[0]);
assert(end.top<last.bottom&&end.bottom>last.top,'An empty line remained in the printed proof');
clickMark(square());await blank();
assert(view.state.doc.toString()===lines.join('\n'),'Navigation changed the proof');

// Without any steps there is one insertion point between the squares.
press('Escape');
const text=['Theory 1 (No steps).','Formulators 1.1. a, P().',
 'Theorem 1.2. If P(a) then P(a).','Proof. QED.','# Next sentence.'].join('\n');
view.dispatch({changes:{from:0,to:view.state.doc.length,insert:text}});
await until(()=>hit(4)&&!hit(6)&&q('.nbProofStart')&&square());
hit(4).scrollIntoView({block:'center'});await wait(45);
const expectEmpty=async()=>{
 await until(()=>box()?.dataset.line==='4'&&q('.nbCaret'));
 assert(getSelection().isCollapsed&&getSelection().focusOffset===7,'Not between proof boundaries '+getSelection().focusOffset);
 assert(caret().left>rect(q('.nbProofStart')).right&&caret().left<(rect(q('.nbProofStart')).left+rect(square()).left)/2,'Caret reached the margin');
 assert(!press('Delete'),'Empty proof let the closing marker be deleted');
 assert(view.state.doc.toString()===text,'Empty proof changed')
};
clickMark(q('.nbProofStart'));await expectEmpty();
clickMark(square());await expectEmpty();
press('Home');press('End',true);await expectEmpty();
select(0,box().textContent.length);await wait(45);await expectEmpty();
press('ArrowRight');assert(box().dataset.line==='5','Could not move through closing');
press('ArrowLeft');await expectEmpty();
press('ArrowLeft');assert(box().dataset.line==='3','Could not move through opening');
press('ArrowRight');await expectEmpty();
// Some keyboards emit beforeinput alone. Preserve the paragraph below
// the proof, even when the empty block contains several blank lines.
const removed=text.replace('\nProof. QED.','');
async function erase(){
 const event=new InputEvent('beforeinput',{inputType:'deleteContentBackward',bubbles:true,cancelable:true});
 box().dispatchEvent(event);
 assert(event.defaultPrevented&&view.state.doc.toString()===removed,'Backspace did not remove exactly the empty block');
 await until(()=>box()?.dataset.line==='3'&&!square()&&!q('.nbProofStart')&&hit(4)&&!hit(5));
 assert(document.activeElement===box()&&getSelection().isCollapsed&&getSelection().focusOffset===box().textContent.length,
   'Backspace failed to move to the end of the preceding line')
}
await erase();
for(const inside of ['\n\nAssume P(a).\n','\n  \n']){
 press('Escape');
 const split=text.replace('Proof. QED.','Proof.'+inside+'QED.');
 view.dispatch({changes:{from:0,to:view.state.doc.length,insert:split}});
 await until(()=>hit(4)&&q('.nbProofStart')&&square());
 hit(4).scrollIntoView({block:'center'});await wait(45);
 clickMark(q('.nbProofStart'));await until(()=>box()?.dataset.line==='4');
 if(inside.trim()){
   assert(!press('Backspace')&&view.state.doc.toString()===split,'Deleted a proof containing a later step')
 }else await erase()
}
return {blank:true,typing:true,erasing:true,arrows:true,reading:true,squareClick:true,boundaries:true,empty:true,copy:true,emptyBackspace:true}
