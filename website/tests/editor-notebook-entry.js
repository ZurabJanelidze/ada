// Run with tools/preview_test.py against a built editor. This inspects only
// what Notebook writes into the normal manuscript, not any private state.
const q=s=>document.querySelector(s),id=k=>document.getElementById(k);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>id('languageMode')&&id('stopCompute').disabled,30000);
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),last=()=>view.state.doc.line(view.state.doc.lines).text;
const initial=['Theory 1 (Arrows).','Formulators 1.1. a, b, R(,), () precedes (), () is a set, LongName.',
 'Axiom 1.2. R(a,b).','Theory 2 (Lists).','Inherit Theory 1.','Formulators 2.1. S(), LocalName.',
 'Theorem 2.2. R(a,b).'].join('\n');
const upload=id('upload'),data=new DataTransfer();
data.items.add(new File([initial],'Arrows.ada',{type:'text/plain'}));
upload.files=data.files;await upload.onchange({target:upload});await until(()=>id('stopCompute').disabled);
function choose(idName,value){
 const n=id(idName);n.value=value;n.dispatchEvent(new Event('change',{bubbles:true}))
}
choose('languageMode','notebook');
await until(()=>q('.nbPaper'),30000);
const mode=m=>choose('nbMode',m),box=()=>q('.nbType');
function type(s){
 const n=box();
 n.textContent=s;getSelection().collapse(n,n.childNodes.length);
 n.dispatchEvent(new Event('input',{bubbles:true}))
}
function paste(s){
 const clipboardData=new DataTransfer();
 clipboardData.setData('text/plain',s);
 box().dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}))
}
function expect(category,raw){
 assert(box().dataset.category===category&&last()===raw,JSON.stringify({expected:[category,raw],actual:[box().dataset.category,last()]}))
}
id('nbWrite').click();
for(const text of ['a precedes b','a is a set','LongName','LocalName','R(a,b)','S(a)','a = b',
 'For any x, if R(a,x) then R(x,a)','R(a,b) implies R(b,a)','∃(x)(S(x))','R(a,b) ∨ S(a)']){
 type(text+'.');expect('expressions','\t{{'+text+'}}.')
}
for(const text of ['A theorem is a set.','There exists a reason.','Compare R(a,b) and R(b,a).',
 'Only in prose {{R(a,b)}}.','Let this be prose.','Conclude R(a,b). QED.']){
 type(text);expect('comment','# '+text)
}
type('$$x = y$$');expect('expressions','\t$$x = y$$');
type('R(a,b).');
mode('sections');expect('comment','# R(a,b).');
mode('expressions');expect('expressions','\t{{R(a,b)}}.');
type('an unusual expression');expect('expressions','\t{{an unusual expression}}');
mode('auto');expect('comment','# an unusual expression');
type('Reserve: () is an arrow');expect('sections','\tReserve: () is an arrow');
type('Section Reversal');expect('sections','# Section (Reversal):');
type('Theorem 2.3. S(a).');
mode('expressions');expect('sections','Theorem 2.3. S(a).');
mode('deductions');type('R(a,b).');expect('comment','# R(a,b).');
type('Proof. R(a,b). QED.');expect('deductions','R(a,b). QED.');
mode('raw');type('[R[a][b]]:[R[a][b]].');expect('raw','\t{{[R[a][b]]:[R[a][b]]}}.');
type('Proof. [R[a][b]]. QED.');expect('raw','[R[a][b]]. QED.');
type('Theorem 2.3. [[R[a][b]]:[R[a][b]]].');
expect('sections','Theorem 2.3. [[R[a][b]]:[R[a][b]]].');
mode('auto');type('');
paste('a precedes b.\nProof.\nConclude R(a,b).\nQED.\nThis is prose.');
assert(source().endsWith('\n\t{{a precedes b}}.\nConclude R(a,b).\nQED.\n# This is prose.'),source());
assert(source().startsWith(initial+'\n'),'Existing text changed');
// A display outside the proof and a real raw deduction following Proof.
// coexist. Send the result back through the standard proof checker.
box().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
await until(()=>q('.nbHit[data-line="11"]'));
id('nbWrite').click();
mode('raw');
paste('[R[a][b]]:[R[a][b]].\nTheorem 2.3. [R[a][b]].\nProof.\n[R[a][b]].\nQED.');
assert(source().endsWith('\n\t{{[R[a][b]]:[R[a][b]]}}.\nTheorem 2.3. [R[a][b]].\n[R[a][b]].\nQED.'),source());
box().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
id('run').click();await until(()=>id('stopCompute').disabled,35000);await wait(600);
assert(document.querySelectorAll('.nbVerdict[data-state=confirmed]').length===2,
 'Raw proof failed: '+[...document.querySelectorAll('.nbWarning')].map(n=>n.title).join(', '));
// A second theory in the same paste inherits only its own ancestors.
id('nbWrite').click();mode('auto');
paste('Theory 3 (Independent).\nLongName.\nFormulators 3.1. Fresh.\nFresh.\nTheory 4 (Descendant).\nInherit Theory 3.\nFresh.\nLongName.');
assert(source().endsWith('Theory 3 (Independent).\n# LongName.\nFormulators 3.1. Fresh.\n\t{{Fresh}}.\nTheory 4 (Descendant).\nInherit Theory 3.\n\t{{Fresh}}.\n# LongName.'),source());
return {parentAndLocal:true,inlineAndDisplay:true,proof:true,manualChoices:true,raw:true,scope:true}
