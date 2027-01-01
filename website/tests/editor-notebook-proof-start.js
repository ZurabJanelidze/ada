// Run with tools/preview_test.py. A saved classification displays the first
// result as an Observation. Leo shows its proof and the default writer hides it.
const q=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=[
 'Theory 1 (Proof openers).',
 'Formulators 1.1. a, P(), Q().',
 'Axiom 1.2. P(a).',
 'Theorem 1.3. P(a).',
 'Conclude as in Axiom 1.2. QED.'
];
const depthClasses={metric:'depthUnits',classes:'0',limits:['100','110','120'],stamps:['1.3'],source:'5.ra0q1q'};
const input=q('#upload'),mode=q('#languageMode'),box=()=>q('.nbType');
function change(value){mode.value=value;mode.dispatchEvent(new Event('change',{bubbles:true}))}
const stored=n=>view.state.doc.line(n).text,hit=n=>q('.nbHit[data-line="'+n+'"]');
const line=()=>Number(box().dataset.line),left=node=>node.getBoundingClientRect().left;
const depthBox=()=>q('.nbRight .argumentDepths,.nbRight .argumentDepth');
function end(){
 const text=box().textContent;
 getSelection().collapse(box().firstChild,currentWriter==='leo'&&text.endsWith('QED.')?text.length-4:text.length)
}
let currentWriter;
async function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'No typing focus');
 // A local paragraph refresh can reuse the same hit target.
 await until(()=>hit(line())&&q('.nbCaret'));
 await wait(85)
}
async function enter(){
 const before=line(),old=hit(before+1);
 const e=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});
 box().dispatchEvent(e);
 assert(e.defaultPrevented,'Unhandled Enter');
 await until(()=>box()&&line()>before&&hit(line())&&hit(line())!==old&&q('.nbCaret'))
}
for(const writer of ['', 'leo']){
 currentWriter=writer;
 if(mode.value!=='source')change('source');
 const files=new DataTransfer(),settings={writer,enabled:true,entries:[],depthClasses};
 const data='// @displays v1 '+JSON.stringify(settings)+'\n'+lines.join('\n');
 files.items.add(new File([data],'Openers'+writer+'.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 change('notebook');await until(()=>hit(4),30000);
 assert(!!hit(5)===(writer==='leo'),'Unexpected observation proof visibility');
 const margin=left(hit(4));
 const check=(ok,message)=>assert(ok,(writer||'Default')+' line '+line()+' '+message+' '+stored(line()));
 async function ordinary(after){
   if(!after.startsWith('comment'))check(box().dataset.kind==='statement','Expected '+after);
   await enter();
   check(!box().textContent&&!stored(line())&&!depthBox()&&box().dataset.kind!=='proof','Proof anticipated after '+after);
   // A normal first-line indent can move the caret within the text area.
   const origin=after.startsWith('comment')?hit(line()):q('.nbCaret');
   check(Math.abs(left(origin)-margin)<2,'Unexpected proof margin after '+after)
 }
 async function prose(text){
   await type(text);
   check(stored(line())==='# '+text&&box().dataset.kind==='comment'&&!depthBox(),'Expected prose');
   // A second paragraph may have a normal first-line indent of its own.
   check(Math.abs(left(hit(line()))-margin)<2,'Unexpected proof margin in prose')
 }
 async function firstWord(){
   getSelection().collapse(box().firstChild,0);
   await wait(40);
   const x=left(q('.nbCaret'));
   end();return x
 }
 const atProof=n=>writer==='leo'?[...document.querySelectorAll('.nbProofStart')].some(mark=>{
   const box=mark.getBoundingClientRect(),r=hit(n).getBoundingClientRect();
   const label=mark.previousElementSibling;
   return label?.matches('.nbProofLabel')&&Math.abs(left(label)-margin)<2&&label.getBoundingClientRect().right<box.left&&
     box.top>=r.top-1&&box.bottom<=r.bottom+1
 }):left(hit(n))>margin+5;
 function proof(){
   check(box().dataset.kind==='proof'&&(box().textContent.startsWith('Proof.')?atProof(line()):left(hit(line()))>margin+5),'Missing proof indentation')
 }
 if(writer==='leo'){
   q('#nbWrite').click();await until(()=>box()&&line()===6&&hit(6));
   check(!depthBox()&&box().dataset.kind!=='proof','New paragraph inherited the observation proof');
 }else{
   hit(4).click();end();
   await ordinary('observation')
 }
 check(line()===6&&stored(5)===lines[4],'Insertion disturbed the observation proof');
 await prose('A short explanation.');
 await ordinary('comment on observation');
 await prose('Assume nothing more.');
 await enter();await type('Proposition 1.4. P(a).');
 await ordinary('proposition');
 await prose('Assume P(a).');
 await enter();await type('Lemma 1.5. P(a).');
 await ordinary('lemma');
 await type('Theorem 1.6. If P(a) then P(a).');
 await ordinary('theorem');
 await prose('A short explanation.');
 await ordinary('comment on theorem');
 const proseLeft=left(q('.nbCaret'));
 await prose('Proof');
 check(Math.abs(await firstWord()-proseLeft)<2,'Proof changed the paragraph indentation before the stop');
 await type('.');proof();
 const firstX=await firstWord();
 check(firstX>margin+5,'Caret belongs after the opening mark');
 await type('   Assume P(a).');proof();
 check(/^Proof\. \S/.test(box().textContent),'Extra editable space after Proof.');
 if(writer==='leo'){
   check(box().textContent==='Proof. Assume P(a). QED.','Fresh proof lost the typed step');
   await until(()=>stored(line())===box().textContent)
 }
 check(!stored(line()).startsWith('#')&&stored(line()).endsWith(writer==='leo'?'Assume P(a). QED.':'Assume P(a).'),'Proof opener lost');
 await enter();
 check(left(q('.nbCaret'))>margin+5,'Lost proof indent on Enter');
 const last=line();
 await type('Conclude P(a). QED.');
 check(stored(last)==='Conclude P(a). QED.','Proof not closed');
 if(writer==='leo')check(line()===last+1&&!box().textContent&&!depthBox(),'Did not leave the proof');
 else{proof();await enter()}
 await prose('Ordinary prose again.');
 // A proof that already exists below the insertion point must keep its
 // body and depth. Inserting prose above it does not extend its scope.
 await enter();await type('Theorem 1.7. P(a).');
 const claim=line();
 await enter();await type('Proof. Conclude as in Axiom 1.2. QED.');
 const original=stored(claim+1);
 if(writer==='leo')check(atProof(claim+1)&&!depthBox(),'Proof not paired');else proof();
 hit(claim).click();await until(()=>line()===claim);end();
 await ordinary('theorem with existing proof');
 check(line()===claim+1&&stored(claim+2)===original,'Enter changed the existing proof');
 await prose('Assume nothing more.');
 check(stored(claim+2)===original&&atProof(claim+2),'Lost the existing proof');
 check(!depthBox(),'The existing proof displayed a margin depth');
}
// Both the saved heading and the generated one get exactly one spacing
// position. A literal quotation stays intact. Long justified lines use
// the same gap after the heading as short lines.
const samples=[
 'Assume P(a). Then P(a). QED.',
 'Proof.   Assume P(a). Then P(a). QED.',
 '  Assume P(a). Then P(a). QED.',
 'Assume P(a). '+'Then P(a). '.repeat(9)+'QED.'
];
const manuscript=['Theory 1 (Spacing).','Formulators 1.1. a, P().',
 ...samples.flatMap((s,i)=>['Theorem 1.'+(i+2)+'. If P(a) then P(a).',s]),'# Proof.   Quoted.'].join('\n');
const file=new DataTransfer();
file.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+manuscript],'Spacing.ada',{type:'text/plain'}));
input.files=file.files;await input.onchange({target:input});await until(idle);
await until(()=>hit(11)&&view.state.doc.toString()===manuscript);
const gaps=[...document.querySelectorAll('.nbProofStart')].map(mark=>{
 const text=mark.parentNode.querySelector('text:not(.nbProofLabel)');
 return text.getStartPositionOfChar(0).x-mark.x.baseVal.value-mark.width.baseVal.value
});
assert(gaps.length===samples.length&&gaps[0]>1&&gaps.every(g=>Math.abs(g-gaps[0])<.1),'Inconsistent proof gaps '+gaps);
for(const n of [4,6,8,10,11]){
 hit(n).click();
 await until(()=>line()===n);
 const text=box().textContent;
 assert(n===11?text==='Proof.   Quoted.':/^Proof\. \S/.test(text),'Unexpected editable opening '+text);
 assert(view.state.doc.toString()===manuscript,'Reading a proof changed the stored source')
}
return {writers:2,observation:true,statements:true,comment:true,assume:true,proof:true,qed:true,existingProof:true,gaps}
