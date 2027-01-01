// Exercise Leo's proof badges in actual notebook fields. Explicit citations
// form the chain 1.4 -> 1.5 -> 1.7, with 1.6 independent of all three.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const idle=()=>q('#stopCompute')?.disabled,field=()=>q('.nbType');
const badges=()=>all('.nbVerdict'),states=()=>badges().map(n=>n.dataset.state).join();
const assert=(ok,why)=>{if(!ok)throw Error(why+' ('+states()+')')};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=[
 'Theory 1 (Temporary edits).',
 'Formulators 1.1. a, P(), Q().',
 'Axiom 1.2. P(a).',
 'Axiom 1.3. For any t, if P(t) then Q(t).',
 'Theorem 1.4. Q(a).',
 'Proof. Conclude by Axiom 1.3 with a: Q(a).',
 'Conclude Q(a). QED.',
 'Theorem 1.5. Q(a).',
 'Proof. Conclude as in Theorem 1.4. QED.',
 'Theorem 1.6. P(a).',
 'Proof. Conclude as in Axiom 1.2. QED.',
 'Theorem 1.7. Q(a).',
 'Proof. Conclude as in Theorem 1.5. QED.'
];
// Exercise the off-thread comparison used in long chapters.
for(let i=0;i<116;i++)source.push('# Note '+(i+1)+'.');
const files=new DataTransfer(),upload=q('#upload'),mode=q('#languageMode');
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+source.join('\n')],'Temporary.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>badges().length===4&&all('.nbProofStart').length===4,30000);
let comparisons=0,comparisonErrors=0;
const plans=new Map(),packets=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(p,...args){
 if(p?.type==='proof-draft-comparison'){
   this.addEventListener('message',()=>comparisons++,{once:true});
   this.addEventListener('error',()=>comparisonErrors++,{once:true})
 }
 if(typeof p.id==='number'&&p.lines){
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
   packets.push({active,groups:(p.proofGroups||[]).map(([at])=>+numbers[at[0]])})
 }
 return post.call(this,p,...args)
};
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
async function focus(n){
 const row=q('.nbHit[data-line="'+n+'"]');
 row.scrollIntoView({block:'center'});row.click();
 await until(()=>focused(n))
}
function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'Lost focus entering '+text)
}
async function download(){
 const click=HTMLAnchorElement.prototype.click;
 let file;
 try{
   HTMLAnchorElement.prototype.click=function(){
     if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
     else click.call(this)
   };
   q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
   await until(()=>file);return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
async function reopen(saved){
 const dt=new DataTransfer();
 dt.items.add(new File([saved],'Reopened.ada',{type:'text/plain'}));
 upload.files=dt.files;await upload.onchange({target:upload});await until(idle);
 mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>badges().length===4&&all('.nbProofStart').length===4,30000)
}
const confirmed='confirmed,confirmed,confirmed,confirmed';
const pending='review,dependent,confirmed,dependent';
const warning=()=>q('.nbLeft[data-line="5"] .nbWarning');
function consistent(stage){
 assert(states()===confirmed&&!warning()&&q('#step-5.ok:not(.needsProof)'),
   stage+' contradicted the confirmed verdict. '+(warning()?.title||'')+' '+q('#step-5')?.textContent)
}
let frame,lost;
function watch(){
 const value=states();
 if(badges().length===4&&value!==confirmed)lost??=value;
 frame=requestAnimationFrame(watch)
}
try{
 q('#run').click();await until(()=>packets.length&&idle(),30000);
 await until(()=>states()===confirmed);
 packets.length=0;

 // A transcript loses its checked suffix on Enter. Its retained theorem
 // must still agree with the notebook, even after the idle comparison.
 const key=key=>field().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
 await focus(6);getSelection().collapse(field().firstChild,field().textContent.length);
 key('Enter');
 await until(()=>focused(7)&&view.state.doc.line(7).text==='');
 await wait(650);consistent('Inserting a blank');
 key('Backspace');
 await until(()=>view.state.doc.toString()===source.join('\n'));
 await focus(8);await wait(850);
 consistent('Deleting the blank and leaving the proof');
 assert(!packets.length&&!q('#checkStatus').textContent.includes('Check to update'),
    'Restoring a blank requested verification');
 mode.value='source';mode.dispatchEvent(new Event('change'));
 await until(()=>q('.gutterbox'));
 const gutter=all('.gutterbox').find(b=>b.querySelector('.num')?.textContent==='5');
 assert(gutter&&!gutter.querySelector('.proofWarning'),'Stale Source warning on line 5');
 mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>states()===confirmed&&q('.nbHit[data-line="7"]'));

 // Pause past both the badge refresh and autosave. Crossing a physical
 // line within one argument (and undo's transient blur) is not an exit.
 await focus(7);watch();
 getSelection().collapse(field().firstChild,3);type('z');
 await until(()=>view.state.doc.line(7).text==='Conzclude Q(a). QED.');
 await wait(1100);
 assert(!lost&&states()===confirmed,'One letter withdrew a confirmation before leaving the proof');
 await focus(6);await wait(700);
 assert(!lost&&states()===confirmed,'Moving between lines of one proof changed a verdict');
 await focus(7);
 field().dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));
 await until(()=>view.state.doc.toString()===source.join('\n'));
 await focus(8);await wait(800);
 assert(!lost&&states()===confirmed,'Undo left a spurious pending verdict');
 consistent('Undo');

 // The same claim now has a different valid proof. Original dependents
 // wait for the source to be confirmed. No proof should run by itself.
 await focus(7);getSelection().collapse(field().firstChild,0);type('Conclude Q(a). ');
 await until(()=>view.state.doc.line(7).text==='Conclude Q(a). '+source[6]);
 await wait(900);
 assert(!lost&&states()===confirmed,'Editing the proof changed a verdict while still typing');
 cancelAnimationFrame(frame);
 await focus(8);await until(()=>states()===pending);
 assert(warning()&&q('#step-5.needsProof'),'Changing the proof did not flag its claim');
 assert([1,3].every(i=>badges()[i].textContent.trim()==='Pending'),'Missing Pending label');
 assert(!packets.length,'The editor checked a proof before being asked');
 badges()[0].click();await until(()=>packets.length&&idle(),30000);
 await until(()=>states()===confirmed);
 consistent('Checking the changed proof');
 for(const key of ['active','groups'])assert(packets.flatMap(p=>p[key]).join()==='5',
   'Confirming one proof rechecked another '+JSON.stringify(packets));
 packets.length=0;

 // Persistence must distinguish a temporarily suspended confirmation from
 // an unverified citation. Repeat after dropping the original worker.
 await focus(7);getSelection().collapse(field().firstChild,0);type('Conclude Q(a). ');
 await until(()=>view.state.doc.line(7).text==='Conclude Q(a). Conclude Q(a). '+source[6]);
 await focus(8);await until(()=>states()===pending);
 await reopen(await download());
 await until(()=>states()===pending);
 assert(!packets.length,'Reopening checked pending proofs');
 badges()[0].click();await until(()=>packets.length&&idle(),30000);
 await until(()=>states()===confirmed);
 for(const key of ['active','groups'])assert(packets.flatMap(p=>p[key]).join()==='5',
   'Reopening caused another proof to be rechecked '+JSON.stringify(packets));
 packets.length=0;

 // A failed confirmation must not release downstream results. When
 // two proofs have changes, restoring only the first is insufficient.
 async function change(n,word,replacement){
   await focus(n);
   const i=field().textContent.indexOf(word),node=field().firstChild;
   assert(i>=0,'Missing test phrase '+word);
   getSelection().setBaseAndExtent(node,i,node,i+word.length);
   type(replacement);
   await until(()=>view.state.doc.line(n).text.includes(replacement));
   await focus(8)
 }
 async function confirmOnly(index,claim,expected){
   assert(!packets.length,'Unexpected automatic checks');
   badges()[index].click();await until(()=>packets.length&&idle(),30000);
   await until(()=>states()===expected);
   for(const key of ['active','groups'])assert(packets.flatMap(p=>p[key]).join()===String(claim),
      'Unexpected proof in '+key+' '+JSON.stringify(packets));
   packets.length=0
 }
 await change(6,'1.3','1.2');await until(()=>states()===pending);
 await confirmOnly(0,5,'invalid,dependent,confirmed,dependent');
 await change(6,'1.2','1.3');await until(()=>states()===pending);
 await change(9,'Conclude','Conclude as in Theorem 1.4. Conclude');
 await until(()=>states()==='review,review,confirmed,dependent');
 await confirmOnly(0,5,'confirmed,review,confirmed,dependent');
 await confirmOnly(1,8,confirmed);
 assert(comparisons&&!comparisonErrors,'Long-document comparison did not finish in the worker');

 // A genuine statement edit invalidates the entire citation chain.
 await focus(5);
 getSelection().collapse(field().firstChild,field().textContent.indexOf('Q('));
 type('P(a) and ');
 await until(()=>view.state.doc.line(5).text==='Theorem 1.4. P(a) and Q(a).');
 await focus(10);
 await until(()=>states()==='review,review,confirmed,review');
 assert(!packets.length,'Leo automatically checked a statement edit');
 return {comparisons,failedCheck:true,multiple:true,undo:true,inside:true,reopen:true,pending:[8,12],rechecked:[5],statement:true}
}finally{
 cancelAnimationFrame(frame);
 Worker.prototype.postMessage=post
}
