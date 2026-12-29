// Run with tools/preview_test.py. Inspect executable worker commands as
// well as the progress list. Restricting the badges alone is insufficient.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const auto=enabled=>{if(q('#autoRecheck').getAttribute('aria-checked')!==String(enabled))q('#autoRecheck').click()};
auto(false);
if(q('#insertSteps').getAttribute('aria-checked')==='true')q('#insertSteps').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const settings={writer:'leo',enabled:true,entries:[]};
const text=['Theory 1 (Isolation).','Formulators 1.1. a, P(), Q(), R().',
 'Theorem 1.2. If P(a) then P(a).','Proof. Suppose P(a). Conclude P(a). QED.',
 'Theorem 1.3. If Q(a) then Q(a).','Proof. Suppose Q(a).','Conclude Q(a). QED.',
 'Theorem 1.4. If R(a) then R(a).','Proof. Suppose R(a). Conclude R(a). QED.'].join('\n');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+text],'Isolation.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>all('.nbProofStart').length===3);
const select=n=>view.dispatch({selection:{anchor:view.state.doc.line(n).from+2}});
function edit(n,insert){
 const line=view.state.doc.line(n);
 view.dispatch({changes:{from:line.from,to:line.to,insert},selection:{anchor:line.from+2},userEvent:'input.type'})
}
const plans=new Map(),packets=[],fitch=[],scans=[],post=Worker.prototype.postMessage;
let hold=false,held,terminated=false;
const terminate=Worker.prototype.terminate;
Worker.prototype.terminate=function(){
 if(this===held)terminated=true;
 return terminate.call(this)
};
Worker.prototype.postMessage=function(p,...args){
 if(p.id==='structure')scans.push(p.id);
 if((typeof p.id==='number'||p.id==='languages')&&p.lines){
   const prior=plans.get(p.previous),cut=p.cut||0;
   const commands=(prior?.commands.slice(0,cut)||[]).concat(p.lines);
   const numbers=(prior?.numbers.slice(0,cut)||[]).concat(p.numbers);
   plans.set(p.id,{commands,numbers});
   const receipts=new Set((p.confirmations||[]).flatMap(([at])=>at));
   const deferred=new Set(p.deferProofLines||[]),active=[];
   commands.forEach((line,k)=>{
     const match=/^Proof !checking @(\d+)/.exec(line);
     if(match&&!receipts.has(k)&&!deferred.has(numbers[k]))active.push(+match[1])
   });
   if(p.id==='languages')fitch.push(active);
   else packets.push({active,groups:(p.proofGroups||[]).map(([at])=>+numbers[at[0]])})
   if(hold&&typeof p.id==='number'){held=this;return}
 }
 return post.call(this,p,...args)
};
const badges=()=>all('.nbVerdict').map(n=>n.dataset.state);
async function checked(stage,expected){
 await until(()=>packets.length&&idle(),30000);await wait(280);
 for(const key of ['active','groups'])assert(packets.flatMap(p=>p[key]).join()===expected.join(),
   stage+' checked the wrong proof '+JSON.stringify(packets));
 packets.length=0
}
try{
 select(7);q('#checkEdit').click();await checked('Cold Check edit',[5]);
 assert(badges()[1]==='confirmed'&&badges().filter(s=>s==='confirmed').length===1,
   'A cold check changed another verdict '+badges());
 const mark=all('.nbProofStart')[1];mark.scrollIntoView({block:'center'});await wait(80);
 const box=mark.getBoundingClientRect(),clientX=box.left+box.width/2,clientY=box.top+box.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
   {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 const panel='.leoFitchDialog[open] ';
 await until(()=>q(panel+'button[data-language=ada]'));
 q(panel+'button[data-language=ada]').click();
 await until(()=>all(panel+'.fitchCode').some(n=>n.textContent.includes('Q[a]')),25000);
 assert(fitch.flat().join()==='5','Fitch replay escaped the proof '+JSON.stringify(fitch));
 q(panel+'.leoFitchClose').click();await until(()=>!q('.leoFitchDialog'));
 // Keep the notebook caret in the middle proof. A full pass must
 // execute both neighbours and the already confirmed proof itself.
 q('.nbHit[data-line="7"]').click();
 await until(()=>q('.nbType')?.dataset.line==='7');
 q('#run').click();await checked('Recheck all inside a proof',[3,5,8]);
 assert(badges().every(s=>s==='confirmed'),'Full check was restricted by the caret '+badges());
 q('.nbType')?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 await until(()=>!q('.nbType'));
 select(1);q('#run').click();await checked('Recheck all outside a proof',[3,5,8]);
 assert(badges().every(s=>s==='confirmed'),'Whole manuscript '+badges());
 edit(4,'Proof. Suppose P(a). Conclude P(a). Conclude P(a). QED.');
 edit(7,'Conclude Q(a). Conclude Q(a). QED.');
 q('#checkEdit').click();await checked('Check edit with another change pending',[5]);
 assert(badges()[0]!=='confirmed'&&badges()[1]==='confirmed'&&badges()[2]==='confirmed',
   'A pending edit was checked or a saved proof was lost '+badges());
 // Leo always leaves verification to an explicit action. The saved
 // preference for other writers must survive both kinds of switch.
 const toggle=q('#autoRecheck'),manual=()=>toggle.disabled&&toggle.getAttribute('aria-checked')==='false'&&!q('#checkEdit').hidden;
 async function writer(name){
   q('#displaySettings').click();
   const picker=q('#dsLogicConvention');
   picker.value=name;picker.dispatchEvent(new Event('change',{bubbles:true}));
   q('#dsApply').click();await until(()=>!q('#dialog').open)
 }
 assert(manual(),'Automatic checking is not disabled for Leo');
 scans.length=0;
 auto(true);
 edit(7,'Conclude Q(a). QED.');await wait(1150);
 assert(manual()&&!packets.length&&!scans.length&&badges()[1]!=='confirmed'&&badges()[2]==='confirmed',
   'Leo checked an edit or kept its stale confirmation '+JSON.stringify([packets,scans,badges()]));
 q('#checkEdit').click();await checked('Leo manual check after typing',[5]);
 await writer('');
 assert(!toggle.disabled&&toggle.getAttribute('aria-checked')==='false','Lost the disabled preference');
 const traditional=new DataTransfer();
 traditional.items.add(new File(['// @displays v1 {"enabled":true,"entries":[]}\n'+
   text.replaceAll('Proof. Suppose','Assume')],'Traditional.ada',{type:'text/plain'}));
 upload.files=traditional.files;await upload.onchange({target:upload});await until(idle);
 select(7);
 auto(true);await until(idle);await wait(320);
 assert(!toggle.disabled&&toggle.getAttribute('aria-checked')==='true','Cannot enable automatic checks for another writer');
 packets.length=0;
 edit(7,'Conclude Q(a). Conclude Q(a). QED.');await checked('Automatic check outside Leo',[5]);
 // Hold the next packet so the caret moves before any worker reply.
 hold=true;edit(7,'Conclude Q(a). QED.');
 await until(()=>held);select(9);await until(()=>terminated&&idle());
 hold=false;packets.length=0;
 await writer('leo');assert(manual(),'Writer switch did not disable Auto recheck');
 edit(7,'Conclude Q(a). Conclude Q(a). QED.');
 await wait(900);
 assert(!packets.length,'Leo inherited automatic checking from another writer');
 await writer('');
 assert(!toggle.disabled&&toggle.getAttribute('aria-checked')==='true','Lost the enabled preference');
 auto(false);await writer('leo');packets.length=0;
 // A needed statement is allowed to remain pending. It must never cause
 // a retry of its proof, even if that proof would be trivial to check.
 const pending=['Theory 1 (Pending).','Formulators 1.1. a, P(), Q(), R().',
   'Axiom 1.2. P(a).','Axiom 1.3. For any t, if P(t) then Q(t).',
   'Theorem 1.4. Q(a).','Proof. Conclude by Axiom 1.3 with a: Q(a). QED.',
   'Theorem 1.5. Q(a).','Proof. Conclude as in Theorem 1.4. QED.',
   'Theorem 1.6. If R(a) then R(a).','Proof. Suppose R(a). Conclude R(a). QED.'].join('\n');
 const next=new DataTransfer();
 next.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+pending],'Pending.ada',{type:'text/plain'}));
 upload.files=next.files;await upload.onchange({target:upload});
 await until(()=>idle()&&all('.nbProofStart').length===3);
 select(8);q('#checkEdit').click();await checked('Unconfirmed prerequisite',[7]);
 assert(badges().join()==='unchecked,dependent,unchecked','Expected a pending citation '+badges());
 select(6);q('#checkEdit').click();await checked('Check just the prerequisite',[5]);
 assert(badges().join()==='confirmed,dependent,unchecked','Checked a dependent proof '+badges());
 select(8);q('#checkEdit').click();await checked('Reuse confirmed premise',[7]);
 assert(badges().join()==='confirmed,confirmed,unchecked','Failed to reuse the confirmed premise '+badges());
 return {cold:true,fitch:true,inside:true,outside:true,manual:true,leoManual:true,automatic:true,cancel:true,dependency:true}
}finally{
 Worker.prototype.terminate=terminate;
 Worker.prototype.postMessage=post;
 auto(false)
}
