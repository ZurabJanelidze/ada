const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
await until(()=>q('.cm-content')&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const source=()=>view.state.doc.toString();
const chooser=q('#languageMode'),mode=m=>{chooser.value=m;chooser.dispatchEvent(new Event('change'))};
mode('source');
view.dispatch({changes:{from:0,to:view.state.doc.length,insert:`Theory (Order).
Formulators. P(), a.
Section (Alpha).
Axiom. P(a).
Subsection (Beta).
Theorem. P(a).
Proof. By Axiom A.1, P(a). QED.
Subsection (Gamma).
Theorem. P(a).
Proof. By Theorem A1.1, P(a). QED.
Section (Delta).
Theorem. P(a).
Proof. By Theorem A2.1, P(a). QED.
End Section.
Theory (Other).
Inherit Theory Order.
Section (More).
Theorem. P(a).
Proof. By Order.B.1, P(a). QED.
`}});
await wait(100);
const before=source();
view.dispatch({changes:{from:view.state.doc.line(6).from,insert:'Axiom. P(a).\n'}});
await wait(300);
const after=source();
mode('notebook');await wait(900);
const groups=all('.nbPaper>svg>g').map(g=>g.textContent.replace(/\s/g,''));
const expected=before.replace('Theorem A1.1.', 'Axiom A1.1. P(a).\nTheorem A1.2.').replace('By Theorem A1.1,','By Theorem A1.2,');
if(!before.startsWith('Theory (Order).\nFormulators 1.')||!before.includes('Axiom A.1.')||
   !before.includes('Theorem A2.1.')||!before.includes('Theorem B.1.')||after!==expected)
 throw Error('A subsection edit affected another address. '+before+' -> '+after);
// Check entire heading groups. A substring would also match an appended item range.
for(const title of ['TheoryOrder','AAlpha','A1Beta','A2Gamma','BDelta','EndSection.','TheoryOther','AMore'])
 if(!groups.includes(title))throw Error('Expected exact heading '+title+' in '+groups);
for(const piece of ['AxiomA1.1.','TheoremA1.2.','ByTheoremA1.2','TheoremA2.1.','TheoremB.1.','ByOrder.B.1'])
 if(!groups.some(g=>g.includes(piece)))throw Error('No '+piece+' in '+groups);
// The source spelling and the shorter Notebook entry both write commands.
mode('source');
view.dispatch({changes:{from:0,to:view.state.doc.length,insert:'Theory (Native).'}});
mode('notebook');
await until(()=>q('.nbHit[data-line="1"]'));
q('#nbWrite').click();
const field=()=>q('.nbType');
const entries=['Section (Algebra).','Subsection Products','Axiom. P.','End Subsection.','Axiom. Q.','End Section.','Axiom. R.'];
for(const [i,line] of entries.entries()){
 await until(()=>field()?.dataset.line===String(i+2));
 for(const c of line)if(!document.execCommand('insertText',false,c))throw Error('Lost focus in '+line);
 field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))
}
await until(()=>field()?.dataset.line==='9');
const typed=['Theory (Native).','Section (Algebra).','Subsection (Products).','Axiom A1.1. P.',
 'End Subsection.','Axiom A.1. Q.','End Section.','Axiom 1. R.'];
if(source().trim()!==typed.join('\n'))throw Error('Notebook changed the section commands. '+source());
field().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
// Search must emit an editable address even when the paper was parsed
// lazily and its assumptions are confined to this subsection.
const chain=['Theory (Chains).','Formulators 1. P(), Q(), a.','Section (Chain).','Subsection (Apply).',
 'Axiom A1.1. P(a).','Axiom A1.2. For any x, if P(x) then Q(x).','Theorem A1.3. Q(a).'].join('\n');
const check=q('#checkAfterSearch');
if(check.getAttribute('aria-checked')!=='true')check.click();
const limit=q('#limit');limit.value='6';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
const input=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+chain],'Chain.ada',{type:'text/plain'}));
input.files=files.files;
await input.onchange({target:input});
const state=()=>q('.nbVerdict')?.dataset.state;
await until(()=>source()===chain&&state()==='missing',20000);
q('.nbVerdict').click();
await until(()=>state()==='confirmed',30000);
const written=source().slice(chain.length);
if(!written.includes('Axiom A1.2')||written.includes('@'))throw Error('A generated citation lost its address. '+written);
return {notebookCommands:true,subsectionEdit:true,citationsUpdated:true,chapterNames:true,generatedProof:written};
