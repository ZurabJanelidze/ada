// Run with tools/preview_test.py against the hosted or standalone editor.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
const check=(ok,message)=>{if(!ok)throw Error(message+'\n'+source())};
const paper=()=>all('.nbPaper>svg').map(n=>n.textContent).join('').replace(/\s/g,'');
function show(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
async function begin(name,statement){
 show('source');
 const claim=['Theory 1 (Goals).','Formulators 1.1. a, P(), Q().','Theorem 1.2. '+statement+'.'].join('\n');
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File([claim],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 show('notebook');await until(()=>q('.nbHit[data-line="3"]'),30000);
 q('#nbWrite').click();await until(()=>field()&&field()===document.activeElement);
 return claim+'\n'
}
function type(text){
 for(const c of text)check(document.execCommand('insertText',false,c),'Lost focus while typing '+text)
}
async function verify(expected,state){
 check(source()===expected,'Expected '+expected);
 q('#run').click();await until(idle,30000);
 const verdict=()=>q('.nbVerdict')?.dataset.state;
 await until(()=>['confirmed','invalid'].includes(verdict()),20000);
 check(verdict()===state,'Expected '+state+', got '+verdict()+' '+all('.nbWarning').map(n=>n.title));
 check(source()===expected,'Checking rewrote the proof')
}

// Announcements before, between and after numbered steps must not take an address.
const claim=await begin('Announcements','If P(a) then P(a)');
const goals=['We will show if P(a) then P(a).','We will show that P(a).','We want to show P(a).','We want to show that P(a).'];
const [first,second,third,fourth]=goals;
type('Proof. '+first+' Assumption.Assume P(a). '+second+' Conclusion.Conclude as in Assumption 1. '+third+' '+fourth+' Conclude as in Conclusion 1. QED.');
const shown=first+' (Assumption 1) Assume P(a). '+second+' (Conclusion 1) Conclude as in Assumption 1. '+third+' '+fourth+' Conclude as in Conclusion 1. QED.';
const saved=first+' [1.2.1] Assume P(a). '+second+' [1.2.2] Conclude as in [1.2.1]. '+third+' '+fourth+' Conclude as in [1.2.2]. QED.';
check(field().textContent==='Proof. '+shown,'Unexpected Notebook text '+field().textContent);
await verify(claim+saved,'confirmed');
await until(()=>paper().includes('ConcludeasinConclusion1.'));
for(const text of goals)check(paper().includes(text.replace(/\s/g,'')),'Missing '+text+' on the page '+paper());

// With no premise or axiom for Q(a), its announcement cannot supply a citation.
const unsupported=await begin('Unsupported','Q(a)');
const attempt='We want to show that Q(a). Conclude Q(a) by citation. QED.';
type('Proof. '+attempt);
await verify(unsupported+attempt,'invalid');
return {announcements:goals.length,numberedReferences:true,sourcePreserved:true,confirmed:true,unsupportedRejected:true};
