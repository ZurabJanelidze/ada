// Run with tools/preview_test.py in a fresh profile, without local receipts.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const idle=()=>q('#stopCompute')?.disabled,badges=()=>all('.nbVerdict');
const assert=(ok,why)=>{if(!ok)throw Error(why+' ('+badges().map(b=>b.dataset.state).join()+')')};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();

const savedKernel=q('#proofKernel');
savedKernel.value='61';
savedKernel.dispatchEvent(new Event('change',{bubbles:true}));
await until(idle);
// A short ADA 61 save of Principles. Keep the original 1.5 derivation,
// where the full manuscript freshened x, y and z to x₁, y₁ and z₁.
const options={writer:'leo',enabled:true,entries:[],groupedConjunction:true};
const saved={
 context:'m4xsyx.4ekh4f',codes:'-ccccci',edges:[[1,2]],seal:'o3r3my.vz7e2k',
 checkContext:'1ybwh5t.sjfnxv',paperSource:'1i0y5t4.1jdxcj8',
 keys:['mt6jlx.1g9pwix','1e0tfdc.1sdkz5w','1gjubou.ss9gca','14vpljw.k4rmbo','1km80ru.mfa7w','1whemal.1b7rpgn','4ffyp.gnknsd'],
 status:{
   keys:['Drxq938.1kfd58o','L7mhd4o.1u0hl9o','L174pg1x.fl2fw7','L18dv5bb.zzy5v7','L1o7h5gw.cvu5gq','Ld4tubd.18hybfj','L108o47y.1vqgs5k'],
   declarations:'q3vv2q.13fzhuc',local:'0111110',seal:'1phon1p.me9iut',
   commands:[[1,5,'3.4'],[2,5,'5.4'],[2,7,'5.6'],[5,4,'11.3']]
 },
 replayLines:{'11.3':[['apply','[R₀[]][u₀][[X[x₁]]:[R₀[u₀]]][[Y[y₁]]:[R₀[u₀]]]:[R₀[u₀]]',['Z[z₁]','x₁'],[]]]}
};
const raw=[
 '// @displays v1 '+JSON.stringify(options),'// @proofs v1 '+JSON.stringify(saved),
 'Theory 1 (Principles).',
 'Theorem (reflexivity of equality) 1.1. For any x, we have x=x.',
 'Proof. Let x be arbitrary. Suppose F(x). Conclude F(x). So x=x. QED.',
 'Theorem (symmetry of equality) 1.2. For any x, y if x = y then y = x.',
 'Proof. [1.2.1] Suppose x=y. We have x=x by Theorem 1.1. Consider F(t)=( t=x). Then F(x). Conclude by [1.2.1]: F(y). So y=x. QED.',
 'Theorem (transitivity of equality) 1.3. For any x, y, z if x = y, y = z then x = z.',
 'Proof. Suppose x=y and y=z. Let F() be arbitrary. Suppose F(x) holds. Then F(y) holds by x=y. Hence F(z) holds by y=z. This proves that x=z. QED.',
 'Theorem (substitution rule for equality) 1.4. For any x, y, F() if x = y, F(x) then F(y).',
 'Proof. Suppose x=y and F(x). Then F(y) by x=y. QED.',
 'Theorem (disjunction introduction) 1.5. For any x, y, z, X(), Y(), Z() if (X(x) implies Z(z)), (Y(y) implies Z(z)) then ((X(x) or Y(y)) implies Z(z)).',
 'Let x, y, z, X(), Y(), Z() be such that (X(x) implies Z(z)), (Y(y) implies Z(z)). If we assume X(x) ∨ Y(y), then we get Z(z). QED.',
 'Theorem (proof by cases) 1.6. For any x, y, z, X(), Y(), Z(), if (X(x) or Y(y)), (X(x) implies Z(z)), (Y(y) implies Z(z)) then Z(z).',
 'Proof. Suppose X(x) or Y(y), (X(x) implies Z(z)), and (Y(y) implies Z(z)) QED.'
].join('\n');
const packets=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(p,...rest){
 if(typeof p.id==='number'&&p.lines)packets.push(p);
 return post.call(this,p,...rest)
};
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
async function editAndConfirm(index,proof){
 const line=view.state.doc.line(2*index+3);
 view.dispatch({changes:{from:line.from,to:line.to,insert:proof},selection:{anchor:line.from+10},userEvent:'input.type'});
 await until(()=>badges()[index].dataset.state==='review');
 packets.length=0;badges()[index].click();
 await until(()=>packets.length&&idle()&&badges()[index]?.dataset.state!=='review',42000);
 await wait(200);
 assert(packets.length===1,'Repeated a completed check')
}
async function checkSix(proof){
 const files=new DataTransfer(),input=q('#upload'),mode=q('#languageMode');
 files.items.add(new File([raw],'Principles.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});
 mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>idle()&&badges().length===6,30000);
 assert(badges()[4].dataset.state==='confirmed','Missing saved 1.5 confirmation');
 await editAndConfirm(5,proof);
 assert(badges()[4].dataset.state==='confirmed','Checking 1.6 changed the 1.5 confirmation')
}
try{
 // A failed check elsewhere must leave the saved proof readable even
 // before the asynchronous translation has restored individual steps.
 await checkSix('Proof. Suppose x=x. QED.');
 assert(packets.some(p=>p.deferProofLines?.includes('11.3')),'1.5 was not deferred');
 assert(badges()[5].dataset.state==='invalid','Accepted an incomplete proof');
 const mark=all('.nbProofStart')[4];
 mark.scrollIntoView({block:'center'});await wait(100);
 const r=mark.getBoundingClientRect(),clientX=r.left+r.width/2,clientY=r.top+r.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',{clientX,clientY,detail:2,bubbles:true,cancelable:true}));
 const page=q('.leoFitchDialog[open] .fitchPage');
 const conclusion=()=>[...page.querySelectorAll('.fitchStep')].find(n=>n.querySelector('.fitchNumber')?.textContent==='Conclusion 1');
 const confirmed=()=>page.querySelector('.fitchStatus').textContent==='Confirmed'&&conclusion()&&
   [...page.querySelectorAll('.fitchLineStatus')].every(n=>n.dataset.state==='confirmed');
 assert(page&&confirmed(),'Deferred conclusion or QED lost its confirmation');
 page.querySelector('.fitchReasonToggle').click();
 conclusion().open=true;
 await until(()=>!page.hasAttribute('aria-busy')&&conclusion().querySelector('.fitchRule'));
 assert(confirmed()&&!/Not checked|Awaiting verification|unproved/i.test(conclusion().textContent),'Fitch contradicted the saved verdict');
 page.querySelector('.leoFitchClose').click();await until(()=>!q('.leoFitchDialog'));

 // Reopen from the same save. This time 1.6 explicitly needs 1.5.
 await checkSix('Proof. Let x, y, z, X(), Y(), Z() be such that (X(x) or Y(y)), (X(x) implies Z(z)), (Y(y) implies Z(z)). Conclude by Theorem 1.5 with x, y, z, X(), Y(), Z(): ((X(x) or Y(y)) implies Z(z)). Then Z(z). QED.');
 assert(packets.some(p=>p.structureReplay?.['11.3']&&!p.deferProofLines?.includes('11.3')),'Missing prerequisite replay');
 assert(badges()[5].dataset.state==='confirmed','1.6 still pending after explicit citation of 1.5');
 // A proof-only rewrite suspends its checked dependants. Confirming
 // the rewrite must release them without running a second proof.
 await editAndConfirm(4,view.state.doc.line(11).text.replace('then we get','then we obtain'));
 assert(badges()[4].dataset.state==='confirmed'&&badges()[5].dataset.state==='confirmed','Stale dependency after rewriting 1.5');
 // A new citation can resume the receipt just issued for 1.5. This
 // used to treat the receipt as an expired in-memory handle and loop.
 await editAndConfirm(5,'Proof. Suppose X(x) ∨ Y(y), (X(x) ⇒ Z(z)), and Y(y) ⇒ Z(z). Then (X(x) or Y(y)) implies Z(z) by Theorem 1.5. This gives Z(z). QED.');
 assert(badges()[5].dataset.state==='confirmed','Rewritten 1.5 not available to 1.6');
 assert(packets[0].confirmations?.length||packets[0].local?.restore?.length,'Lost the new 1.5 confirmation');
 return {deferredFitch:true,scopedReplay:true,proofRewrite:true,receiptReuse:true}
}finally{Worker.prototype.postMessage=post}
