// Run with tools/preview_test.py against the built editor.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),field=()=>q('.nbType');
const check=(ok,why)=>{if(!ok)throw Error(why+'\n'+source())};
const theory='Theory 1 (Witness).',claim='Theorem 1.1. [[[a]:[y]]:[x]].';
const proofs=[
 'Suppose [[a]:[y]]. Conclude by Assumption 1 calling the witness x. QED.',
 'Suppose [[a]:[y]]. Conclude as in Assumption 1. Conclude by Conclusion 1 calling the witness x. QED.'
];
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File([theory],'Witness.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
q('#languageMode').value='source';q('#languageMode').dispatchEvent(new Event('change'));await until(idle);
function reset(text){
 view.dispatch({changes:{from:0,to:view.state.doc.length,insert:text},selection:{anchor:text.length}})
}
function type(text){
 for(const c of text)check(document.execCommand('insertText',false,c),'Lost focus typing '+text)
}
async function verify(proof,selector){
 // Source expands the visible step numbers to their manuscript addresses.
 const stored=proof.replace('Assumption 1','Assumption 1.1.1').replace('Conclusion 1','Conclusion 1.1.2');
 const expected=[theory,claim,stored].join('\n');
 check(source()===expected,'Expected '+expected);
 q('#run').click();await until(idle,30000);
 await until(()=>['confirmed','invalid','missing'].includes(q(selector)?.dataset.state),15000);
 check(q(selector).dataset.state==='confirmed',q(selector).title);
 check(source()===expected,'Checking rewrote the witness application')
}
for(const proof of proofs){
 reset(theory+'\n');await wait(200);view.focus();await until(()=>document.activeElement===cm);
 type(claim);check(document.execCommand('insertParagraph'),'Cannot start the proof');
 await until(()=>source()===theory+'\n'+claim+'\n');
 type(proof);await until(()=>source().endsWith('QED.'));
 await verify(proof,'#editor .proofBadge')
}
reset(theory);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbPaper'),30000);
async function paragraph(text){
 q('#nbWrite').click();await until(()=>field()&&document.activeElement===field());
 type(text);check(field().textContent===text,'Notebook changed '+text+' to '+field().textContent);
 field().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 await until(()=>!field())
}
for(const proof of proofs){
 reset(theory);await until(()=>!q('.nbHit[data-line="2"]'));
 await paragraph(claim);await until(()=>q('.nbHit[data-line="2"]'));
 await paragraph('Proof. '+proof);
 await verify(proof,'.nbVerdict')
}
return {source:true,notebook:true,assumption:true,conclusion:true}
