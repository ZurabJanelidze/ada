// Run with tools/preview_test.py on public/editor/index.html?new=1.
// Enter a raw implication, refer to it by label, reload and check the proof.
const q=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const assert=(condition,message)=>{if(!condition)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const mode=q('#languageMode');
mode.value='source';mode.dispatchEvent(new Event('change'));
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
async function open(text,name='Raw proof.ada'){
 const input=q('#upload'),data=new DataTransfer();
 data.items.add(new File([text],name,{type:'text/plain'}));
 input.files=data.files;await input.onchange({target:input});await until(idle);
 assert(source()===text,'Opening a proof changed it '+source());
 view.focus();view.dispatch({selection:{anchor:view.state.doc.length}})
}
function type(text){
 for(const c of text)view.dispatch({...view.state.replaceSelection(c),userEvent:'input.type'})
}
const menu=()=>all('.cm-completionLabel').map(n=>n.textContent.trim());
const heading='Theory 1 (Raw).\nFormulators 1.1. a.\nTheorem 1.2. If [a]:[] then [a]:[].';
// Only labelled lines should appear as local citation choices.
await open(heading+'\nAssume [a]:[]. Then [a]:[]. Then [a]:[] by ','Unlabelled.ada');
type('Step ');
await wait(240);
assert(!menu().some(s=>/^(Assumption|Conclusion|Step) \d/.test(s)),'Offered an unlabelled step '+menu());
await open(heading);
type('\nStep.Assume [a]:[');
await wait(240);
assert(!menu().length,'A raw slot opened a picker '+menu());
type(']. Conclude as in [');
await wait(240);
assert(!menu().length,'An opening bracket offered a reference '+menu());
const pos=view.state.selection.main.head;
view.dispatch({changes:{from:pos-1,to:pos},selection:{anchor:pos-1},userEvent:'delete.backward'});
type('Assumption 1. QED.');
const expected=heading+'\n[1.2.1] Assume [a]:[]. Conclude as in [1.2.1]. QED.';
assert(source()===expected,'Wrong source after input '+source());
await open(expected);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="4"]'),30000);
q('#run').click();
await until(()=>idle()&&q('.nbVerdict[data-state="confirmed"]'),30000);
assert(source()===expected,'Checking changed the proof '+source());
return {raw:true,label:true,reopened:true,confirmed:true};
