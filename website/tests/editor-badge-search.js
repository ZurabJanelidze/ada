// Run with tools/preview_test.py in a fresh profile. Use the real search
// workers and the independent structure report for the inserted proofs.
const id=name=>document.getElementById(name),idle=()=>id('stopCompute').disabled;
const assert=(ok,reason)=>{if(!ok)throw Error(reason)};
const checked=name=>id(name).getAttribute('aria-checked')==='true';
const claims=()=>[...document.querySelectorAll('#editor .proofBadge')];
const states=()=>claims().map(node=>node.dataset.state).join();
const badge=()=>document.querySelector('#manuscriptStructure .structureBadge')?.dataset.saturationBadge;
function set(name,value){
 const input=id(name);
 assert(input&&!input.disabled,name+' unavailable');
 input.value=String(value);
 for(const event of ['input','change'])input.dispatchEvent(new Event(event,{bubbles:true}))
}
async function open(lines){
 const transfer=new DataTransfer(),input=id('upload');
 transfer.items.add(new File([lines.join('\n')],'Badge.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>idle()&&claims()[0]?.dataset.state==='missing')
}
await until(()=>id('proofKernel')&&document.querySelector('.cm-content')&&idle());
if(checked('autoRecheck'))id('autoRecheck').click();
assert(id('badgeSearch').closest('#proofOptionsPanel')&&id('badgeSearch').value===''&&
       id('badgeBound').hidden,'Missing default badge selector');
if(id('proofKernel').value!=='60')set('proofKernel','60');
set('searchEngine','leo');
set('limit',5);
set('badgeSearch','SI0');
set('badgeBound',0);
assert(!id('badgeBound').hidden&&checked('saturatedSearch')&&checked('uniformSearch')&&
       id('saturatedSearch').disabled&&id('uniformSearch').disabled,'S must require saturation and uniformity');
assert(id('badgeSearchHelp').querySelector('strong').textContent==='S0I0A','Lost zero in the badge preview');
set('badgeBound',-1);
const saved=JSON.parse(localStorage.getItem('ada-proof-editor-badge-search'));
assert(id('badgeBound').value==='0'&&saved.bound===0&&saved.code==='SI0','Invalid bound replaced zero');

const post=Worker.prototype.postMessage,jobs=[];
let batch=false,release;
Worker.prototype.postMessage=function(p,...args){
 if(p.lines&&p.searchEngine&&p.seconds>0&&p.searchLines?.length){
   jobs.push(p);
   // Keep the first goal open until the second stream receives its job.
   if(batch&&!release&&!jobs.some(job=>job.probeAt!=null)){
     release=()=>post.call(this,p,...args);
     return
   }
   if(p.probeAt!=null&&release){queueMicrotask(release);release=null}
 }
 return post.call(this,p,...args)
};
const trace=()=>JSON.stringify({states:states(),badge:badge(),message:id('checkStatus').textContent,
 jobs:jobs.map(p=>[p.id,p.saturatedSearch,p.badgeBound,p.badgeInjection])});
async function search(button,saturated,bound,injection){
 jobs.length=0;
 button.click();
 assert(id('badgeSearch').disabled&&id('badgeBound').disabled,'Badge choice changed during a search');
 await until(()=>jobs.length&&idle(),30000);
 assert(jobs.every(p=>p.saturatedSearch===saturated&&p.badgeBound===bound&&p.badgeInjection===injection),
        'Wrong worker restrictions '+trace())
}
async function verify(code,expected='confirmed'){
 assert(states()===expected,'Unexpected proof verdict '+trace());
 await until(()=>window.adaCurrentStructure()?.adaGenerated&&badge(),20000);
 const report=window.adaCurrentStructure();
 assert(report.saturationKernel==='60'&&report.saturationBadge===code&&badge()===code+'A',
        'Unexpected replacement grade '+trace())
}
try{
 // This theorem requires passing the argument of F to P. A constant
 // replacement would require P(b) as a premise of its own proof.
 await open(['Theory 1 (Transfer).','Formulators 1.1. P(), a, b.',
   'Axiom 1.2. For any F(), if F(a) then F(b).','Axiom 1.3. P(a).','Theorem 1.4. P(b).']);
 await search(claims()[0],true,0,0);
 assert(states()==='missing','The zero bound admitted a unary replacement '+trace());
 set('badgeBound',1);
 await search(claims()[0],true,1,0);
 await verify('S1I0');

 // The I qualifier is independent of S. Hiding the previous bound must
 // remove it from the request. An unsaturated proof can still earn I0.
 set('badgeSearch','I2');
 assert(id('badgeBound').hidden&&!checked('saturatedSearch')&&states()==='confirmed',
        'Changing the filter changed an existing proof or retained saturation');
 await open(['Theory 1 (Open).','Formulators 1.1. P(), M().',
   'Axiom 1.2. M(P()).','Theorem 1.3. M(P()).']);
 set('parallelSearches',2);
 set('streamEngine2','anna');
 await search(claims()[0],false,null,2);
 assert(jobs.filter(job=>job.cooperate?.whole).length>=2,'Missing same-goal workers '+trace());
 await verify('I0');

 set('badgeSearch','S');
 set('badgeBound','');
 assert(id('badgeSearchHelp').querySelector('strong').textContent==='SA','Blank bound became zero');
 await open(['Theory 1 (Unbounded).','Formulators 1.1. P(), a, b.',
   'Axiom 1.2. For any F(), if F(a) then F(b).','Axiom 1.3. P(a).','Theorem 1.4. P(b).']);
 await search(claims()[0],true,null,null);
 await verify('S1I0');

 set('badgeSearch','SI1');
 set('badgeBound',0);
 await open(['Theory 1 (Parallel).','Formulators 1.1. P(), Q(), R(), a.',
   'Axiom 1.2. P(a).','Axiom 1.3. If P(a) then Q(a).','Axiom 1.4. If P(a) then R(a).',
   'Theorem 1.5. Q(a).','Theorem 1.6. R(a).']);
 set('sameProofSearches',1);
 batch=true;
 await search(id('computeAllProofs'),true,0,1);
 assert(jobs.some(p=>String(p.id).startsWith('parallel-'))&&jobs.some(p=>typeof p.id==='number'),
        'Missing main or parallel search '+trace());
 await verify('S0I0','confirmed,confirmed');
 return {zero:true,unary:true,unsaturated:true,unbounded:true,sameGoal:true,parallel:true}
}finally{Worker.prototype.postMessage=post}
