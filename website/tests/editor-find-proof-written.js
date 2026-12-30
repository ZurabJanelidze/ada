// Execute in tools/preview_test.py. An explicit margin search should deliver
// editable proofs, even with automatic insertion of proof steps disabled.
const q=selector=>document.querySelector(selector),idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const text=()=>view.state.doc.toString(),badge=()=>q('.nbVerdict');
function assert(ok,why){
 if(!ok)throw Error(why+' '+badge()?.dataset.state+' '+q('#checkStatus').textContent+' '+text())
}
function toggle(selector,on){
 const node=q(selector);
 if(node.getAttribute('aria-checked')!==String(on))node.click()
}
toggle('#autoRecheck',false);
toggle('#insertSteps',false);
toggle('#checkAfterSearch',true);
function budget(seconds){
 const control=q('#limit');control.value=String(seconds);
 for(const type of ['input','change'])control.dispatchEvent(new Event(type,{bubbles:true}))
}
async function open(name,source){
 const input=q('#upload'),dt=new DataTransfer();
 dt.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"renderAll":true,"entries":[]}\n'+source],
   name+'.ada',{type:'text/plain'}));
 input.files=dt.files;
 await input.onchange({target:input});
 await until(idle);
 const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>badge()&&text()===source,20000)
}
async function find(name,body,target=0){
 const source='Theory 1 ('+name+').\n'+body;
 const result=()=>document.querySelectorAll('.nbVerdict')[target];
 budget(8);
 await open(name,source);
 await until(()=>result()?.dataset.state==='missing',10000);
 assert(q('#insertSteps').getAttribute('aria-checked')==='false','Step insertion unexpectedly enabled');
 result().click();
 await until(idle,30000);
 await until(()=>result()?.dataset.state==='confirmed'||text()!==source,10000);
 const written=text(),proof=written.slice(source.length).trim();
 assert(written.startsWith(source+'\n')&&proof.endsWith('QED.')&&!/\b(?:the )?(?:proof|rest) is easy\b/i.test(proof),
        'Find proof kept a compact request instead of the checked argument');
 await until(()=>result()?.dataset.state==='confirmed'&&document.querySelectorAll('.nbProofStart').length>target,10000);
 if(target)assert(badge().dataset.state==='unchecked','Searching for symmetry rechecked reflexivity');
 // Open only the resulting manuscript in a new document. Its justification
 // must survive without the previous worker's result or another search.
 budget(0);
 await open(name+' written',written);
 q('#run').click();await until(idle,30000);
 await until(()=>result()?.dataset.state==='confirmed',10000);
 assert(text()===written&&q('#limit').value==='0','Rechecking the text changed the proof');
 return proof
}
const results=[];
for(const [name,body] of [
 ['Given','Formulators 1.1. P().\nFormulators 1.2. x.\nTheorem 1.3. Given P(x), we can conclude P(x).'],
 ['Given implicit','Theorem 1.1. Given P(x), we can conclude P(x).'],
 ['Reversed','Theorem 1.1. We obtain P(x) by assuming P(x).'],
 ['Sequenced','Theorem 1.1. We first suppose P(x) and then derive P(x).'],
 ['Chain','Formulators 1.1. P(), Q(), R(), a.\nAxiom 1.2. P(a).\nAxiom 1.3. For any x, if P(x) then Q(x).\nAxiom 1.4. For any x, if Q(x) then R(x).\nTheorem 1.5. R(a).'],
 ['Reflexivity','Theorem 1.1. For any x, we have x=x.'],
 ['Transitivity','Theorem 1.1. For any x, y, z, if x=y and y=z then x=z.'],
 ['Symmetry','Theorem 1.1. For any x, y, if x=y then y=x.']
]){
 results.push([name,await find(name,body)])
}
// The hypotheses of the unquantified theorem must introduce the same
// inputs as its written proof. Keep the preceding author's typo verbatim.
for(const spelling of ['arbirary','arbitrary']){
 const proof=await find('Implicit symmetry '+spelling,[
   'Theorem (reflexivity of equality) 1.1. For any x, we have x=x.',
   'Proof. Let x be '+spelling+'. Suppose F(x). Then F(x). This proves x=x. QED.',
   'Theorem (symmetry of equality) 1.2. If x=y, then y=x.'
 ].join('\n'),1);
 assert(/\bx\s*=\s*y\b/.test(proof)&&/\by\s*=\s*x\b/.test(proof),'Lost shared equality inputs');
 results.push(['Implicit symmetry '+spelling,proof])
}
// Replacing a search shorthand must preserve the surrounding text.
const claim='Theory 1 (Retry).\nTheorem 1.1. For any x, y, if x=y then y=x.';
budget(6);
await open('Retry',claim+'\nThe proof is easy.\n# Keep this note.');
assert(badge()?.title.startsWith('Find proof'),'A compact request needs the search action');
badge().click();await until(idle,30000);
await until(()=>badge()?.dataset.state==='confirmed',12000);
assert(text().endsWith('QED.\n# Keep this note.')&&!text().includes('is easy.'),'Kept the search request or lost a note');
await open('Explicit',claim+'\nProve Theorem 1.1.');
badge().click();await until(idle,30000);
await until(()=>text().endsWith('QED.')&&badge()?.dataset.state==='confirmed',12000);
assert(!text().includes('Prove Theorem'),'Kept the explicit proof request');
results.push(['Replaced compact and explicit requests',true]);

// Exercise both rejection paths without changing the search result. Reject
// a predicate citation in just the proposed transcription sent for checking.
const post=Worker.prototype.postMessage;
let reject=0;
Worker.prototype.postMessage=function(packet,...args){
 if(reject&&packet.proofGroups&&packet.lines){
   const i=packet.lines.findIndex(line=>/^Conclude \p{L}[\p{N}′']*\(\p{L}[\p{N}′']*\)$/u.test(line));
   if(i>=0){
     const lines=packet.lines.slice();
     lines[i]='Conclude T(missing)';
     reject--;packet={...packet,lines}
   }
 }
 return post.call(this,packet,...args)
};
try{
 for(const n of [1,2]){
   await open('Reject '+n,claim);
   reject=n;
   badge().click();
   await until(()=>!reject&&idle(),30000);
   if(n===1){
     await until(()=>badge()?.dataset.state==='confirmed',12000);
     assert(text().startsWith(claim+'\n')&&text().endsWith('QED.')&&!text().includes('is easy.'),'No checked alternative');
     const alternative=text();
     budget(0);await open('Alternative',alternative);
     q('#run').click();await until(idle,30000);
     await until(()=>badge()?.dataset.state==='confirmed',12000);
     budget(6)
   }else assert(text()===claim&&badge()?.dataset.state!=='confirmed','Failed transcription changed the manuscript')
 }
}finally{Worker.prototype.postMessage=post}
results.push(['Rejected transcriptions',2]);
return results
