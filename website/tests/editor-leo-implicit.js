// Recovery with and without a final recap. The third proof is explicitly delimited.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),upload=q('#upload'),files=new DataTransfer();
const settings={writer:'leo',enabled:true,entries:[]};
const lines=['Theory 1 (Implicit boundaries).',
 'Theorem 1.1. For any x, x=x.',
 'Proof. Assume x. Assume F(), F(x). Conclude F(x). This shows that x=x. QED.',
 'Theorem 1.2. For any y, y=y.',
 'Proof. Assume y. Assume G(), G(y). Conclude G(y). QED.',
 'Theorem 1.3. For any z, z=z.',
 'Proof. Assume z. \\subproof Assume H(), H(z). Conclude H(z). \\qed This proves that z=z. QED.'];
const original=lines.join('\n');
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+original],'Implicit boundaries.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle,30000);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>all('.nbProofStart').length===3);
q('#run').click();await until(idle,30000);await wait(450);
const states=()=>all('.nbVerdict').map(e=>e.dataset.state).join();
assert(states()==='confirmed,confirmed,confirmed','Expected all claims confirmed. '+states()+' '+q('#summary')?.textContent+' '+q('#output')?.innerText.slice(-440));
assert(all('.nbDepthOpen').length===1&&all('.nbDepthClose').length===1,'Inserted a visible depth marker');
const panel='.leoFitchDialog[open] ';
const boundaries=()=>all(panel+'.fitchBoundary').filter(e=>e.getClientRects().length);
for(const [i,mark] of all('.nbProofStart').entries()){
 mark.scrollIntoView({block:'center'});await wait(100);
 const r=mark.getBoundingClientRect(),clientX=r.left+r.width/2,clientY=r.top+r.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
   {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 await until(()=>q(panel+'.fitchPage'));await wait(110);
 if(i===2)assert(!boundaries().length,'Explicit structure received duplicate inferred boundaries');
 else{
   assert(boundaries().map(b=>b.dataset.boundary).join()==='proof,qed',
     'No checked implicit pair for '+i+' '+q(panel+'.fitchPage').innerText.slice(-290));
   assert(q(panel+'.fitchInferredScope [data-origin=user]'),'Inferred scope has no assumption');
   q(panel+'[data-filter=visible]').click();
   assert(!boundaries().length,'Visible mode showed implicit steps');
   q(panel+'[data-filter=hidden]').click();
   assert(boundaries().length===2,'Hidden mode failed to show implicit steps');
   q(panel+'[data-filter=searched]').click();
   q(panel+'[data-language=ada]').click();
   await until(()=>boundaries().every(n=>n.querySelector('.fitchCode')?.textContent),20000);
   q(panel+'[data-language=python]').click();
   await until(()=>boundaries().some(n=>n.querySelector('.fitchCode')?.textContent.includes('ada.argument(')),20000)
 }
 q(panel+'.leoFitchClose').click();await until(()=>!q('.leoFitchDialog[open]'));
 assert(view.state.doc.toString()===original,'Background recovery rewrote the proof')
}
return {states:states(),implicit:2,explicit:1,unchanged:true,translations:true}
