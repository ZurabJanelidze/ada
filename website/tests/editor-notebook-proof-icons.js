// Run with tools/preview_test.py on the built editor. Both a bad statement
// and a statement without a proof may have the "missing" verdict.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const mode=q('#languageMode'),upload=q('#upload');
function show(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
const manuscript=[
 'Theory 1 (Proof status).',
 'Formulators 1.1. a, P(), Q(), R().',
 'Theorem 1.2. If P(a) then P(a).',
 'Proof. Assume P(a). Conclude P(a). QED.',
 'Theorem 1.3. R(a).',
 'Theorem 1.4. If R(a) then Q(a).',
 'Proof. Assume R(a). Conclude Q(a). QED.',
 'Theorem 1.5. If P(a) then.',
 'Theorem 1.6. If a then P(a).',
 'Theorem 1.7. If P(a) then Q(a).',
 'Proof. Assume P(a).'
].join('\n');
const files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+manuscript],
 'ProofIcons.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
show('notebook');
const note=n=>q('.nbLeft[data-line="'+n+'"] .nbWarning');
const verdict=n=>q('.nbRight[data-line="'+n+'"] .nbVerdict')?.dataset.state;
await until(()=>q('.nbHit[data-line="3"]'));
q('#run').click();
await until(()=>idle()&&verdict(3)==='confirmed'&&note(10),30000);
const help=q('#guide svg')?.innerHTML,alert=q('#nextNonuniform svg')?.innerHTML;
assert(help&&alert&&help!==alert,'Expected circle-help and triangle-alert in the editor');
function check(button,shape,label){
 assert(button?.querySelector('svg')?.innerHTML===shape,'Wrong icon on '+label);
 assert(button.getAttribute('aria-label')&&button.title,'No accessible explanation for '+label)
}
assert(!note(3),'Confirmed theorem has a warning');
assert(verdict(5)==='missing'&&verdict(6)==='invalid','Expected missing and invalid proofs');
for(const i of [5,6,10])check(note(i),help,'Notebook result '+i);
for(const i of [7,8,9])check(note(i),alert,'Notebook error '+i);
show('source');
const gutter=n=>all('.gutterbox').find(b=>b.querySelector('.num')?.textContent===String(n));
const mark=n=>gutter(n)?.querySelector('.proofWarning');
await until(()=>mark(10));
assert(!mark(3),'Confirmed theorem has a Source warning');
for(const i of [5,6,10])check(mark(i),help,'Source result '+i);
for(const i of [8,9])check(mark(i),alert,'Source error '+i);
const left=mark(6).getBoundingClientRect(),right=gutter(6).querySelector('.collapse')?.getBoundingClientRect();
assert(left.width>0&&right?.left>left.right,'Proof icon collides with fold button');
show('notebook');await until(()=>note(6));
check(note(6),help,'Notebook result after switching views');
return {missing:true,invalidProof:true,invalidStatement:true,open:true,confirmed:true,source:true}
