// Run with tools/preview_test.py on the bundled editor in a fresh profile.
// Use the theorem's own buttons, first with manual confirmation, then automatic.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),badge=()=>q('#editor .proofBadge');
function toggle(id,on){
 if((q(id).getAttribute('aria-checked')==='true')!==on)q(id).click()
}
function check(ok,message){
 if(!ok)throw Error(message+' · '+q('#searchEngine').value+' v'+q('#proofKernel').value+
   ' · '+badge()?.dataset.state+' · '+q('#checkStatus').textContent+'\n'+source())
}
async function click(label){
 check(badge()?.textContent===label,'Expected '+label);
 badge().click();
 check(!idle(),label+' did not start');
 await until(idle,30000)
}
async function exercise(name,text,automatic){
 toggle('#checkAfterSearch',automatic);
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File([text],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});
 await until(()=>idle()&&badge()?.dataset.state==='missing',30000);
 check(source()===text,'Expected a fresh proofless manuscript');
 await click('Find proof');
 const written=source(),proof=written.slice(text.length).trim();
 check(written.startsWith(text+'\n')&&/\bQED(?:\s+[^.]+)?\.$/.test(proof),
       'Find proof did not insert a proof for Truth');
 check(!/\bAxiom\b/i.test(proof),'Generated proof added an axiom');
 if(!automatic){
   check(badge()?.dataset.state==='unchecked','Expected the new proof to await confirmation');
   await click('Confirm')
 }
 check(badge()?.dataset.state==='confirmed','Failed to confirm Truth');
 check(source()===written,'Checking changed the proof');
 return {name,automatic,engine:q('#searchEngine').value,proof,state:badge().dataset.state}
}
toggle('#autoRecheck',false);
toggle('#insertSteps',true);
return [
 await exercise('Test','Theory 1 (Test).\nTheorem 1.1. Truth.',false),
 await exercise('Implication','Theory 1 (Implication).\nTheorem 1.1. Truth implies Truth.',true),
 await exercise('Pinned','Theory 1 (Pinned).\nFormulators 1.1. x, x₀.\nTheorem 1.2. Truth.',true)
];
