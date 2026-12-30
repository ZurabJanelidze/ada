// Regression coverage for loaded files in which a numeric sentence
// resembles a heading or a later argument has the same name.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
const action=n=>q('.nbRight[data-line="'+n+'"] .nbVerdict');
const options=()=>all('#pop:not([hidden]) button');
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const input=q('#upload'),files=new DataTransfer();
const saved=['Theory 1 (Other).','Argument 1.1 (Prior).','Proof. Suppose that P. Thus P. QED.',
 'Theory 2 (Here).','Argument 2.1 (Here).','Proof. Suppose that P. Thus P. QED.',
 'Theorem 2.2.','Argument 2.3 (After).','Proof. Suppose that P. Thus P. QED.','Theorem 7.8.'];
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+saved.join('\n')],'Scope.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
await until(()=>action(7)?.textContent==='State'&&q('.nbHit[data-line="10"]'));
assert(!q('.nbRight[data-line="10"] .nbState'),'Numeric assertion offered State');
action(7).click();
assert(options().length===1&&options()[0].textContent.includes('(Here)'),'Wrong scope '+options().map(b=>b.textContent));
return {filtered:true,numeric:true}
