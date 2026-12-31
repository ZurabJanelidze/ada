// Run with tools/preview_test.py against public/editor/index.html?new=1.
// The first example reproduces the source saved by the old website after
// inserting Argument. before a series of existing proofs.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),mode=q('#languageMode');
const hit=n=>q('.nbHit[data-line="'+n+'"]');
const action=n=>q('.nbRight[data-line="'+n+'"] .nbVerdict');
const shown=()=>all('.nbPaper svg text').map(t=>t.textContent).join(' ');
function change(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
async function open(title,file,expected){
 change('source');
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([file],title+'.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 change('notebook');await until(()=>hit(4)||q('.nbNotice'));
 assert(source()===expected,'Wrong manuscript in '+title+'\n'+source());
 assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
 assert(!/\b(?:Conclusion|Assumption)\b/.test(shown()),'Found theory headings in proof '+shown())
}
const settings='// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n';
const file=['Theory 1 (Saved proofs).','Formulators 1.1. P(), a.','Argument 1.2.',
 'Theorem 1.2.1. If P(a) then P(a).','Proof 1.2.2. Assume P(a).','Conclude P(a). QED.',
 'Theorem 1.2.2.2. If P(a) then P(a).','Proof 1.2.2.3. Assume P(a). Conclude P(a) by Theorem 1.2.1. QED.',
 'Theorem 1.2.2.3.1. If P(a) then P(a).','Proof 1.2.2.3.2.','Assume P(a).','Conclude P(a) by Theorem 1.2.2.2.','QED.',
 '# Literal Theorem 1.2.1. and Proof 1.2.2. in commentary.'].join('\n');
const recovered=['Theory 1 (Saved proofs).','Formulators 1.1. P(), a.','Argument 1.2.',
 'Theorem 1.3. If P(a) then P(a).','Proof. Assume P(a).','Conclude P(a). QED.',
 'Theorem 1.4. If P(a) then P(a).','Proof. Assume P(a). Conclude P(a) by Theorem 1.3. QED.',
 'Theorem 1.5. If P(a) then P(a).','Proof.','Assume P(a).','Conclude P(a) by Theorem 1.4.','QED.',
 '# Literal Theorem 1.2.1. and Proof 1.2.2. in commentary.'].join('\n');
await open('Recovered',settings+file,recovered);
const paired=()=>all('.nbPaper .nbProofStart').length===3&&all('.nbPaper .nbProofSquare').length===3;
assert(paired(),'Missing or extra proof markers');
assert([4,7,9].every(i=>hit(i).getBoundingClientRect().left===hit(2).getBoundingClientRect().left),
 'A statement is still inside a proof');
action(4).click();
await until(()=>idle()&&action(4)?.dataset.state==='confirmed',25000);
assert(paired()&&source()===recovered,'Confirmation changed repaired proof');
const legacy=['Theory 1 (Separate commands).','Formulators 1.1. P(), a.',
 'Theorem 1.2. If P(a) then P(a).','Proof 1.3.','Assume P(a).','Conclude P(a).','QED.',
 'Theorem 1.4. If P(a) then P(a).','Proof of Theorem 1.4 by Argument 1.3.'].join('\n');
await open('Separate commands',legacy,legacy);
assert(shown().includes('Conclude')&&shown().includes('Assume'),'Lost command wording '+shown());
await open('Clean',settings+recovered,recovered);
assert(paired(),'Reopening restored text lost its marks');
return {recovered:true,citations:true,literal:true,confirmed:true,legacy:true,reopened:true}
