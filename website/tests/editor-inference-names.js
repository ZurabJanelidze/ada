// Run with tools/preview_test.py against public/editor/index.html.
// The written declarations and the first uses have different orders.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
function budget(seconds){
 const control=q('#limit');
 control.value=String(seconds);
 for(const type of ['input','change'])control.dispatchEvent(new Event(type,{bubbles:true}))
}
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const settings={enabled:true,templateSyntax:'latex',entries:[],implicitPremises:[{theory:'1',enabled:true}]};
async function open(text,name){
 const input=q('#upload'),dt=new DataTransfer();
 dt.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+text],name,{type:'text/plain'}));
 input.files=dt.files;
 await input.onchange({target:input});
 await until(idle);
 const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'))
}
// The edit buffer retains the full declarations. Copy the printed words.
async function printed(line){
 const selector='.nbHit[data-line="'+line+'"]';
 await until(()=>q(selector),20000);
 q(selector).click();
 await until(()=>q('.nbType')&&document.activeElement===q('.nbType'));
 const node=q('.nbType'),clipboardData=new DataTransfer();
 getSelection().setBaseAndExtent(node.firstChild,0,node.firstChild,node.textContent.length);
 node.dispatchEvent(new ClipboardEvent('copy',{clipboardData,bubbles:true,cancelable:true}));
 return clipboardData.getData('text/plain')
}
const premise='(X(x) or Y(y)) is false',result='X(x) is false and Y(y) is false';
const original=['Theory 1 (Inferences).',
 'Theorem 1.1. For any x, y, X(), Y(), if '+premise+' then '+result+'.'].join('\n');
budget(8);
await open(original,'Inferences.ada');
await until(()=>q('.nbVerdict[data-state=missing]'),20000);
q('.nbVerdict').click();
await until(idle,60000);
await until(()=>q('.nbVerdict[data-state=confirmed]')&&q('.nbHit[data-line="3"]'),20000);
const written=source();
assert(written.startsWith(original+'\n'),'The theorem changed during search');
const steps=written.slice(original.length+1);
assert(/^(?:\[1\.1\.1\] )?Let x, y, X\(\), Y\(\) be such that /.test(steps)&&
 steps.includes('be such that '+premise+'.')&&steps.endsWith('QED.'),'Wrong opening or incomplete proof. '+steps);
const claim=await printed(2),proof=await printed(3);
assert(claim==='Theorem 1.1. If we are given '+premise+' then '+result+'.',claim);
const opening='Assume we are given '+premise+'.';
assert(proof.startsWith('Proof. (Assumption 1) '+opening)&&proof.includes('Conclude '+result+'.'),proof);
const ink=[...document.querySelectorAll('.nbPaper>svg text')].map(t=>t.textContent).join('').replace(/\s/g,'');
assert(ink.includes(opening.replace(/\s/g,'')),'The notebook page lost the original names');
assert(source()===written,'Inspecting the proof changed the manuscript');
// Open only the written proof in a new document, without saved search results.
budget(0);
await open(written,'Check inferences.ada');
await until(()=>q('.nbVerdict[data-state=unchecked]'),20000);
q('#run').click();
await until(idle,30000);
await until(()=>q('.nbVerdict[data-state=confirmed]'),20000);
assert(q('#limit').value==='0'&&source()===written,'The zero-budget check changed the proof');
return {claim,opening,confirmedWithoutSearch:true};
