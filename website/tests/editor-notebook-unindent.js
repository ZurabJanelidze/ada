// Run with tools/preview_test.py. Backspace cancels the first-line inset
// before it is allowed to merge paragraphs or remove a continuation.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('#editor .cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=['Theory 1 (Indent).','# Alpha.','# Beta.','# Gamma.',
 'Theorem 1.1. If P(x) then P(x).','Proof. Assume P(x).','','Conclude P(x). QED.','# Final.'];
const settings={writer:'leo',enabled:true,entries:[],renderAll:true};
const upload=q('#upload'),transfer=new DataTransfer();
transfer.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+lines.join('\n')],'Unindent.ada',{type:'text/plain'}));
upload.files=transfer.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode'),hit=n=>q('.nbHit[data-line="'+n+'"]'),field=()=>q('.nbType');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>hit(9),30000);
const text=()=>field().textContent,count=()=>view.state.doc.lines,pos=()=>getSelection().focusOffset;
const x=()=>q('.nbCaret')?.getBoundingClientRect().left;
const select=(a,b=a)=>getSelection().setBaseAndExtent(field().firstChild,a,field().firstChild,b);
const press=(key,shiftKey=false)=>assert(!field().dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true})),'Unhandled '+key);
const mobileDelete=()=>assert(!field().dispatchEvent(new InputEvent('beforeinput',{inputType:'deleteContentBackward',bubbles:true,cancelable:true})),'Mobile delete passed through');
async function focus(n){
 hit(n).click();
 await until(()=>field()?.dataset.line===String(n)&&document.activeElement===field());
 await wait(80);press('Home');await wait(30)
}
const near=left=>Math.abs(x()-left)<3;
await focus(2);const margin=x();
await focus(3);
assert(x()>margin+10,'Fixture needs an automatic indent');
press('Backspace');await until(()=>near(margin));
assert(pos()===0&&text()==='Beta.'&&count()===9,'Deleting the indent removed text or changed the line number');
await focus(2);await focus(3);
assert(near(margin)&&pos()===0,'Indent reappeared on reopening');
select(0,text().length);
const clipboardData=new DataTransfer();
field().dispatchEvent(new ClipboardEvent('copy',{clipboardData,cancelable:true,bubbles:true}));
assert(clipboardData.getData('text/plain')==='Beta.','An indentation marker escaped to the clipboard');
select(0);press('Tab');await until(()=>x()>margin+10);
press('Backspace');await until(()=>near(margin));
assert(text()==='Beta.'&&count()===9,'Tab did not restore a cancellable indent');
await focus(2);
press('Tab');await until(()=>x()>margin+10);
select(0);press('Backspace');await until(()=>near(margin));
assert(text()==='Alpha.'&&count()===9,'Backspace before the hidden Tab joined the preceding line');
select(2);press('Enter',true);press('Tab');mobileDelete();
assert(text()==='Al\u200apha.'&&count()===9,'Backspace removed the continuation');
press('Backspace');
assert(text()==='Alpha.','Second Backspace should now remove the break');
await focus(6);const proofMargin=x();
await focus(8);
assert(x()>proofMargin+10,'Fixture needs a new proof paragraph');
mobileDelete();await until(()=>near(proofMargin));
assert(text()===lines[7]&&pos()===0&&count()===9,'Proof changed on unindent');
assert(q('.nbProofStart')&&q('.nbProofSquare'),'Lost a proof boundary');
// Start a new proof paragraph directly before the protected end square.
select(text().indexOf('QED.'));press('Enter');await until(()=>hit(9)&&count()===10);
press('Enter');await until(()=>x()>proofMargin+10&&count()===11);
press('Backspace');await until(()=>near(proofMargin));
assert(text()==='QED.'&&count()===11,'Removed a blank proof line instead of its indentation');
for(const c of 'Then P(x).')assert(document.execCommand('insertText',false,c),'Lost proof focus at '+c);
await wait(500);await focus(3);await focus(10);
assert(text()==='Then P(x). QED.'&&near(proofMargin),'Reopening changed the unindented proof');
assert(q('.nbProofStart')&&q('.nbProofSquare'),'Typing lost the proof boundaries');
await focus(3);press('Backspace');await until(()=>count()===10);
assert(text()==='Alpha.Beta.'&&pos()===6,'Second Backspace left a marker in the joined paragraph '+text());
// A blank immediately below the opening proof line already sits at
// the proof margin. One Backspace should suffice here.
await focus(6);
assert(near(proofMargin)&&!text(),'First proof blank was indented');
press('Backspace');await until(()=>count()===9);
assert(q('.nbProofStart')&&q('.nbProofSquare'),'Merging a blank removed the proof markers');
return {flushBlank:true,automatic:true,manual:true,mobile:true,proof:true,freshProof:true,continuation:true,join:true}
