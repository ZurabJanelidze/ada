// Run with tools/preview_test.py against the web and standalone editors.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
const paper=()=>all('.nbPaper>svg').map(n=>n.textContent).join('').replace(/\s/g,'');
const states=()=>all('.nbVerdict').map(n=>n.dataset.state);
const warnings=()=>all('.nbWarning').map(n=>n.title).join('\n');
function show(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
async function open(name,text){
 show('source');
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([text],name+'.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 check(raw()===text,name+' changed on import: '+raw())
}
async function notebook(){
 show('notebook');await until(()=>q('.nbHit[data-line="3"]'),30000)
}
async function confirm(expected){
 const saved=raw();
 q('#run').click();await until(idle,30000);
 const final=()=>states().length===expected.length&&states().every(s=>s==='confirmed'||s==='invalid');
 try{await until(final,20000)}
 catch{throw Error('No final verdict: '+states()+' '+warnings()+'\n'+raw())}
 check(states().join()===expected.join(),states()+' '+warnings()+'\n'+raw());
 check(saved===raw(),'Confirm rewrote the manuscript: '+raw())
}

const text=[
 'Theory 1 (Articles).',
 'Formulators 1.1. a, P(), () is group, () is object.',
 'Axiom 1.2 (Identity). For any x, if x is group then P(x).',
 'Theorem 1.3. If a is group then P(a).',
 'Step: Given condition. Assume a is a group.',
 'Step: a custom name for the step. Conclude by the Identity with a: P(a).',
 'Conclude as in Step a custom name for the step. QED.',
 'Theorem 1.4. If a is an object then a is object.',
 'Step: Initial hypothesis. Assume a is object.',
 'Conclude as in the Step Initial hypothesis. QED.',
 'Theorem 1.5. For any x, if x is a group then P(x).',
 'We prove Auxiliary rule. Let x be such that x is a group.',
 'Conclude by an Axiom 1.2 with x: P(x).',
 'This completes the proof of the Auxiliary rule.',
 'Conclude as in the Auxiliary rule. QED.',
 'Theorem 1.6. If a is the group then P(a).',
 'Assume a is a group. Then P(a) by the Identity. QED.',
 'Theorem 1.7. If a is group then a is a group.',
 'Step: First premise. Assume a is group. Conclude a is group.',
 'This completes the proof of Step First premise. QED.'
].join('\n');
await open('Articles',text);await notebook();await confirm(Array(5).fill('confirmed'));
const ink=paper();
for(const words of ['bytheIdentity','aisagroup','asinStepacustomnameforthestep','proof of Step First premise'.replace(/ /g,'')])
 check(ink.includes(words),'Missing '+words+' in '+ink);
show('ada');await until(()=>q('.explicitRow .explicitExpression'),30000);
const formulas=all('.explicitRow .explicitExpression').map(n=>n.textContent).join(' ');
check(!/\b(?:Step|Identity|Auxiliary|the|an)\b|is a group/.test(formulas),'Prose became a formula '+formulas);
return {articles:true,customNames:true,firstPremise:true,hint:true,replay:true};
