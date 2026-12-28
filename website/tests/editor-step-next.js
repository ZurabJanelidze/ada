// Run with tools/preview_test.py. A role typed after a stop labels the next sentence.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const claim='Theory 1 (Roles).\nFormulators 1.1. a, P(), Q().\nTheorem 1.2. If P(a) then P(a).\n';
function check(ok,message){
 if(!ok)throw Error(message+'\nStored: '+source()+'\nShown: '+cm.innerText)
}
function type(text){
 for(const c of text)view.dispatch({...view.state.replaceSelection(c),userEvent:'input.type'})
}
async function open(name){
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File([claim.trimEnd()],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 view.focus();view.dispatch({selection:{anchor:view.state.doc.length}});type('\n')
}

// The preceding sentence ends an assumption, a conclusion or a subargument.
// None of the new labels may move back across its full stop.
const steps=[
 ['Assumption',1,'assume Q(a).','Assume Q(a).'],
 ['Conclusion',1,'conclude as in Assumption 1.','Conclude as in [1.2.2].'],
 ['Conclusion',2,'we have shown that if Q(a) then Q(a).','We have shown that if Q(a) then Q(a).'],
 ['Conclusion',3,'conclude as in Conclusion 2.','Conclude as in [1.2.4].']
];
for(const mode of ['inline','no-space','enter']){
 await open(mode);
 let visible='Assume P(a).',stored=claim+visible;
 type(visible);
 function display(expected){
   check(cm.innerText.endsWith(expected),mode+' expected '+expected);
   const cursor=view.state.selection.main;
   check(cursor.empty&&cursor.head===source().length,mode+' caret left the end of the sentence')
 }
 for(const [i,[role,number,typed,raw]] of steps.entries()){
   const label='('+role+' '+number+') ';
   type((mode==='no-space'?'':' ')+role+'.');
   display(visible+' '+label);
   const separator=mode==='enter'?'\n':' ';
   if(mode==='enter'){
     cm.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',keyCode:13,bubbles:true,cancelable:true}));
     display(visible+'\n'+label)
   }
   type(typed[0]);
   display(visible+separator+label+typed[0]);
   type(typed.slice(1));
   visible+=separator+label+typed[0].toUpperCase()+typed.slice(1);
   stored+=separator+'[1.2.'+(i+2)+'] '+raw;
   check(source()===stored,mode+' misplaced '+role);
   display(visible)
 }
 const tail=' Conclude as in Conclusion 3. Conclude P(a). We have shown that if P(a) then P(a). QED.';
 type(tail);
 stored+=tail.replace('Conclusion 3','[1.2.5]');
 display(visible+tail);
 check(source()===stored,mode+' citation targeted the wrong step')
}

// An unmarked insertion shifts the stored addresses. Neither counter
// moves, and the marked assumption is still the inner one.
const at=source().indexOf('[1.2.2]');
const shifted=source().replace(/\[1\.2\.(\d+)\]/g,(_,n)=>'[1.2.'+(Number(n)+1)+']')
 .replace('Assume P(a).','Assume P(a). Conclude P(a).');
view.dispatch({changes:{from:at-1,insert:' Conclude P(a).'},userEvent:'input.paste'});
check(source()===shifted,'Renumbering failed to preserve the labels and their references');
check(cm.innerText.includes('(Assumption 1) Assume Q(a).')&&
      cm.innerText.includes('(Conclusion 1) Conclude as in Assumption 1.')&&
      cm.innerText.includes('(Conclusion 2) We have shown that if Q(a) then Q(a).')&&
      cm.innerText.includes('(Conclusion 3) Conclude as in Conclusion 2. Conclude as in Conclusion 3.'),
      'Renumbering changed the roles or the citation');
q('#run').click();await until(idle,30000);
await until(()=>q('#editor .proofBadge[data-state="confirmed"]'),10000);
check(source()===shifted,'Checking rewrote the proof');
// A pasted three-counter proof may cite a line which has no marker.
const old='(Argument 1) We prove Identity. (Assumption 1) Assume P(a). Conclude as in Assumption 1 (Conclusion 1). '+
 'Next, Conclude as in Argument 1. Conclude as in Conclusion 2. QED.';
view.dispatch({changes:{from:claim.length,to:source().length,insert:old},userEvent:'input.paste'});
check(source().endsWith('Next, Conclude as in [1.2.1]. Conclude as in Conclusion 1.2.4. QED.'),
      'Old Argument and Conclusion counters lost their original targets');
check(cm.innerText.includes('Next, Conclude as in Conclusion 1. Conclude as in Step 2. QED.'),
      'Pasting old role numbers redirected a citation into a closed subproof');
q('#run').click();await until(idle,30000);
await until(()=>q('#editor .proofBadge[data-state="confirmed"]'),10000);
return {source:true,inline:true,noSpace:true,enter:true,citations:true,renumbered:true,selective:true,legacy:true,confirmed:true};
