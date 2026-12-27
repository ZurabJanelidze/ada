// Run using tools/preview_test.py with TIMEOUT=180000 and a fresh v60 editor.
// Leo and five other engines prove 1.9 in two deductions. Tess can do the
// independent applications in one. The final restatement is free.
const id=name=>document.getElementById(name), q=sel=>document.querySelector(sel);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>id('stopCompute').disabled;
const states=()=>[...document.querySelectorAll('#editor .proofBadge')].map(node=>node.dataset.state).join();
const engineNames=['leo','anna','cole','lisa','jake','iris','tess'];
function set(name,value){
 const field=id(name);
 assert(field&&!field.disabled,'Disabled '+name);
 field.value=value;
 for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}))
}
const original=[
 'Theory 1 (Shorter).',
 'Formulators 1.1. P(), Q(), R(), S(), T(), U(), V(), a, b.',
 'Axiom 1.2. P(a).',
 'Axiom 1.3. P(b).',
 'Axiom 1.4. For any x, if P(x) then Q(x).',
 'Axiom 1.5. For any x, if P(x) then R(x).',
 'Axiom 1.6. For any x, if R(x) then S(x).',
 'Axiom 1.7. For any x, if S(x) then T(x).',
 'Axiom 1.8. For any x, if P(x) then T(x).',
 '# Section (Results):',
 'Theorem 1.9 (joint). Q(a), R(b), P(a).',
 'Conclude by Axiom 1.4 with a: Q(a).',
 '// Keep this proof note.',
 'Conclude by Axiom 1.5 with b: R(b).',
 'Conclude Q(a) and R(b) and P(a).',
 'QED.',
 'Lemma 1.10 (direct). T(a).',
 'Conclude by Axiom 1.5 with a: R(a). Conclude by Axiom 1.6 with a: S(a). Conclude by Axiom 1.7 with a: T(a). QED.',
 'Theorem 1.11 (minimal). Q(b).',
 'Conclude by Axiom 1.4 with b: Q( b ). QED.',
 'Theorem 1.12 (open). U(a).',
 'Conjecture 1.13. V(a).'
];
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
for(const key of ['autoRecheck','insertSteps'])if(id(key).getAttribute('aria-checked')==='true')id(key).click();
if(id('proofKernel').value!=='60')set('proofKernel','60');
const cm=q('.cm-content');
const view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
function draft(){
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store.docs.find(d=>d.id===store.current)
}
async function open(lines){
 const input=id('upload'),transfer=new DataTransfer();
 transfer.items.add(new File([lines.join('\n')],'Shorter.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>idle()&&source()===lines.join('\n'))
}
await open(original);
set('searchEngine','leo');
if(id('badgeSaturated').getAttribute('aria-checked')!=='true')id('badgeSaturated').click();
set('badgeBound',0);
set('badgeInjection',0);
const initial=original.join('\n'),verified='confirmed,confirmed,confirmed,missing';
const trace=()=>JSON.stringify({states:states(),status:id('checkStatus').textContent,
  alert:id('toast')?.textContent,dialog:id('dialog').innerText.slice(0,640)});
async function replay(){
 set('limit',0);
 id('run').click();
 await until(idle,30000);
 assert(states()===verified,'Written proofs failed independent replay '+trace());
 set('limit',30)
}
await replay();
assert(id('shorterProof')?.closest('#proofOptionsPanel')&&id('shorterAll')?.closest('#proofOptionsPanel'),
       'Missing Proof menu entries');
const jobs=[],post=Worker.prototype.postMessage;
let hold=false,rejectReplay=false,rejected=false;
const searched=new Set();
Worker.prototype.postMessage=function(p,...args){
 if(String(p.id).startsWith('compare-')){
   if(p.searchEngine&&p.seconds>0&&p.searchLines?.length){
     jobs.push(p);
     if(hold)return;
     const active=({data})=>{
       if(data.id===p.id&&data.kind==='search'&&data.seconds>0){
         searched.add(p.id);
         this.removeEventListener('message',active)
       }
     };
     this.addEventListener('message',active)
   }else if(rejectReplay&&p.seconds===0&&p.lines.some(line=>/ and by /i.test(line))){
     // The selected search recipe succeeds. Only its written replay fails.
     rejected=true;
     p={...p,lines:p.lines.map(line=>/ and by /i.test(line)?'!citation-error Rejected proof.':line)}
   }
 }
 return post.call(this,p,...args)
};
function start(single=true){
 jobs.length=0;searched.clear();
 // A selection inside the proof must target the same theorem as its heading.
 view.dispatch({selection:{anchor:source().indexOf('Conclude by Axiom 1.5')}});
 if(id('proofOptionsPanel').hidden)id('proofOptions').click();
 const button=id(single?'shorterProof':'shorterAll');
 assert(!button.disabled,'Cannot start shortening '+trace());
 button.click();
 const saved=id('lensStepsSaved');
 assert(!saved.parentElement.hidden&&saved.dataset.count==='0','Savings must be shown and reset on every comparison')
}
async function review(single=true,legacy=false){
 start(single);
 await until(()=>id('dialog').open&&id('shorterSummary')&&idle(),60000);
 const n=single?1:3;
 for(const engine of engineNames){
   const packets=jobs.filter(p=>p.searchEngine===engine);
   const expected=legacy&&engine==='tess'?0:n;
   assert(packets.length===expected,engine+' received '+packets.length+' goals, expected '+expected+' '+trace())
 }
 assert(jobs.every(p=>searched.has(p.id)),'A worker reused a previous result instead of trying its engine');
 assert(jobs.every(p=>p.searchLines.length===1&&p.saturatedSearch&&p.badgeBound===0&&p.badgeInjection===0),
        'Required badge lost or unrequested goals searched');
 assert(id('searchEngine').value==='leo','Comparing engines changed the selected engine');
 assert(!!q('#applyShorter:enabled')===!(legacy||rejectReplay)&&id('cancelShorter'),'Unexpected review actions '+trace());
 const tally=String(legacy||rejectReplay?0:single?1:2);
 // The 2 → 1 and 3 → 1 proofs together save three deductions but generate two.
 const savings=String(legacy||rejectReplay?0:single?1:3);
 assert(id('lensStepsSaved').dataset.count===savings,'Wrong number of saved deductions '+trace());
 assert(id('lensProofsFound').dataset.count==='0','A replacement counted as a newly found proof');
 for(const idName of ['lensProofsShortened','lensStepsGenerated'])
   assert(id(idName).dataset.count===tally,idName+' expected '+tally+', got '+id(idName).dataset.count);
 assert(source()===initial&&draft().source===initial,'The preview changed the manuscript');
 return id('shorterSummary').textContent
}
async function apply(single){
 id('applyShorter').click();
 await until(()=>!id('dialog').open&&idle()&&source()!==initial&&draft().source===source(),30000);
 const result=source(),lines=result.split('\n');
 assert(lines[11].includes(' and by '),'Expected Tess to win on 1.9 '+result);
 const expected=original.slice();
 if(!single)expected[17]='Conclude by Axiom 1.8 with a: T(a). QED.';
 // Keep the proof comment and separate QED even though its two neighbouring
 // steps are now a single operation. Later claims have new line numbers.
 expected.splice(11,5,lines[11],original[12],'QED.');
 assert(result===expected.join('\n'),'Unexpected change to a claim, other proof, tie, or open goal '+result);
 // A handwritten tie must not acquire generated-proof credit even when
 // the alternative would remove whitespace from its source.
 await replay();
 const {generated,strategies}=draft().proofs;
 assert(generated===(single?'---------1000-':'---------1100-'),'Wrong generation credits '+generated);
 assert(strategies?.length===(single?1:2)&&strategies[0].engine==='tess'&&strategies.every(s=>s.deductions===1),
        'Expected only the winning strategies '+JSON.stringify(strategies));
 id('undo').click();
 await until(()=>idle()&&source()===initial&&draft().source===initial);
 await replay();
 assert(!draft().proofs.generated.includes('1'),'Undo retained origin of a replacement')
}
try{
 // Hold a real search packet so that Stop is independent of worker speed.
 hold=true;
 start();
 await until(()=>jobs.length,30000);
 assert(!idle(),'No search to stop');
 id('stopCompute').click();
 await until(idle);
 hold=false;
 assert(source()===initial&&!id('dialog').open,'Stop applied partial results');
 await review();
 id('cancelShorter').click();
 await until(()=>!id('dialog').open);
 assert(source()===initial&&draft().source===initial,'Cancellation altered the draft');
 rejectReplay=true;
 await review();
 assert(rejected,'Expected a zero-time replay of the winning proof');
 id('cancelShorter').click();
 rejectReplay=false;
 // An edit made while reviewing invalidates the proposed replacements.
 await review();
 const extra='\n// Additional remark.';
 view.dispatch({changes:{from:initial.length,insert:extra},userEvent:'input.type'});
 id('applyShorter').click();
 await until(()=>!id('dialog').open&&idle());
 assert(source()===initial+extra,'A stale comparison overwrote a subsequent edit');
 id('undo').click();
 await until(()=>source()===initial&&draft().source===initial);
 const selected=await review();
 await apply(true);
 set('parallelSearches',2);
 const all=await review(false);
 await apply(false);
 // v59 omits Tess. Every available proof now ties, so the dialog must
 // report no improvement and keep the original text and its authorship.
 set('parallelSearches',1);
 set('proofKernel','59');
 await until(idle);
 await replay();
 const equal=await review(true,true);
 id('cancelShorter').click();
 assert(source()===initial&&!draft().proofs.generated.includes('1'),'A tie replaced a handwritten proof');
 return {selected,all,equal,engines:engineNames.length,rejected,stale:true,notes:true,stop:true,cancel:true,undo:true}
}finally{
 Worker.prototype.postMessage=post
}
