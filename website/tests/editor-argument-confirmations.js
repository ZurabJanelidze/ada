// Run with tools/preview_test.py against public/editor/index.html?new=1.
// The second argument uses the first. The third is independent of both.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,why)=>{if(!ok)throw Error(why)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),60000);
for(const id of ['autoRecheck','insertSteps','nbSuggest'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),margin=i=>q('.nbRight[data-line="'+i+'"] .nbVerdict');
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
const limit=q('#limit');limit.value='3';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
const doc=['Theory 1 (Results).','Argument 1.1.','Proof. Assume nothing. Conclude nothing. QED.',
 'Argument 1.2.','Proof. \\+ Assume nothing. Then [:]. \\- Then [:[:]]. QED.',
 'Argument 1.3.','Proof. Assume [[]]. Conclude [[]]. QED.','# End'].join('\n');
async function open(doc,name,line){
 const upload=q('#upload'),files=new DataTransfer();
 const settings='// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n';
 files.items.add(new File([settings+doc],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});
 await until(()=>idle()&&source()===doc&&margin(line)?.textContent==='Confirm');
}
function check(label,expected){
 const actual=source().split('\n').flatMap((s,i)=>s.startsWith('Argument ')?[margin(i+1)?.dataset.state]:[]);
 assert(actual.join()===expected.join(),label+' showed '+actual+' in\n'+source())
}
async function confirm(line){
 const before=source();
 margin(line).click();
 await until(()=>idle()&&margin(line)?.dataset.state==='confirmed',30000);
 assert(source()===before,'Confirmation changed the manuscript')
}
const all=['confirmed','confirmed','confirmed'];
async function edit(match,insert,expected=all){
 const from=source().indexOf(match);
 assert(from>=0,'Missing '+match);
 view.dispatch({changes:{from,to:from+match.length,insert},userEvent:'input.notebook'});
 // Let the notebook repaint before checking the new physical line numbers.
 await wait(350);
 check('Changing '+match+' to '+insert,expected)
}
await open(doc,'Confirmations',4);
await confirm(4);
check('Confirming 1.2 first',['confirmed','confirmed','unchecked']);
await confirm(6);
check('Confirming 1.3',all);
await edit('# End','# End after revision');
await edit('Results','Results revised');
await edit('Argument 1.1.','# Background\nArgument 1.1.');
// Exercise the live typing batch as well as finished source transactions.
const field=()=>q('.nbType'),note=q('.nbHit[data-line="2"]');
note.click();
await until(()=>field()?.dataset.line==='2'&&document.activeElement===field());
getSelection().collapse(field().firstChild,0);
for(const ch of 'More '){
 assert(document.execCommand('insertText',false,ch),'Typing lost focus');
 await new Promise(requestAnimationFrame);
 check('Typing above a checked argument',all)
}
field().blur();
await until(()=>source().includes('More Background'));
await wait(500);
check('Finishing a note above a checked argument',all);
await edit('More Background','An introductory note');
await edit('Argument 1.2.','# Aside\nArgument 1.2.');
await edit('Assume [[]]. Conclude [[]].','Assume [][][]. Conclude nothing.',
           ['confirmed','confirmed','unchecked']);
await confirm(8);
// An equal-length edit changes the result of 1.1 and invalidates only its dependents.
await edit('nothing.','[[[:]]].',['unchecked','unchecked','confirmed']);
// Moving the independent proof's source offsets must not clear its check either.
await edit('Assume [[[:]]].','Assume [][].',['unchecked','unchecked','confirmed']);
// The middle argument is reconstructed for context but never used.
const tracked=['Theory 1 (Tracked).','Formulators 1.1. P(), Q(), a.', 'Axiom 1.2. P(a).','Axiom 1.3. Q(a).',
 'Argument 1.4.','Proof. Conclude P(a) as in Axiom 1.2. QED.',
 'Argument 1.5.','Proof. Assume [[]]. Conclude [[]]. QED.',
 'Argument 1.6.','Proof. Conclude P(a) as in Argument 1.4. QED.'].join('\n');
await open(tracked,'Tracked',9);
await confirm(9);
check('Only used arguments',['confirmed','unchecked','confirmed']);
await confirm(7);
check('Confirming the independent argument',all);
await edit('Axiom 1.3. Q(a).','Axiom 1.3. P(a).');
await edit('Formulators 1.1. P(), Q(), a.','# Vocabulary\nFormulators 1.1. P(), Q(), a.');
await edit('Axiom 1.2. P(a).','Axiom 1.2. Q(a).',['unchecked','confirmed','unchecked']);
return {earlierChecked:true,title:true,liveTyping:true,comments:true,shiftedLines:true,independentSibling:true,dependency:true,axioms:true}
