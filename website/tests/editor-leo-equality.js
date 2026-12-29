// Run with tools/preview_test.py on the built editor. This example has
// neither a reflexivity axiom nor a previous symmetry theorem to appeal to.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const proof='Suppose x=y. Since x=x, by substitution we get y=x.';
const source=['Theory 1 (Symmetry of equality).','Theorem 1.1. For any x, y, if x=y then y=x.',
 'Proof. '+proof+' QED.'].join('\n');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+source],
 'Symmetry.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbProofStart')&&q('.nbProofSquare'));
const compact=text=>text.replace(/\s/g,'');
function original(){
 assert(view.state.doc.toString()===source,'The proof was rewritten '+view.state.doc);
 const paper=compact(all('.nbPaper>svg>g').map(g=>g.textContent).join(''));
 assert(paper.includes(compact(proof)),'The displayed proof lost its wording '+paper)
}
original();
const limit=q('#limit');limit.value='0';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
q('#run').click();await until(idle,30000);
await until(()=>q('.nbVerdict[data-state="confirmed"],.nbVerdict[data-state="invalid"]'),20000);
assert(limit.value==='0'&&q('.nbVerdict[data-state="confirmed"]'),
 'The direct substitution failed with search off '+all('.nbWarning,.nbVerdict').map(n=>n.title).join(' / '));
original();

const mark=q('.nbProofStart');mark.scrollIntoView({block:'center'});await wait(80);
const r=mark.getBoundingClientRect(),clientX=r.left+r.width/2,clientY=r.top+r.height/2;
document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
 {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
const panel='.leoFitchDialog[open] ',sentence=row=>row.querySelector('.fitchSentence');
const words=row=>compact(sentence(row)?.textContent||'');
await until(()=>q(panel+'.fitchStep[data-origin=user]'));
const written=all(panel+'.fitchStep[data-origin=user]').filter(row=>words(row).includes('='));
assert(written.length===2&&written.map(words).join('')===compact(proof),
 'Expected just the assumption and the justified conclusion '+written.map(words).join(' / '));
const [assumption,conclusion]=written;
assert(written.every(row=>row.querySelector('.fitchLineStatus')?.dataset.state==='confirmed'),
 'The proof was confirmed but one of its two written steps was not');
assert(!q(panel+'.fitchStep[data-origin=search]'),'The editor treated substitution as a search request');

// Equations and the phrases around them may be split across DOM nodes.
function ink(row,parts){
 const node=sentence(row),walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),colors=[];
 for(let t;t=walker.nextNode();)colors.push(...Array(compact(t.textContent).length).fill(getComputedStyle(t.parentElement).color));
 for(const [word,kind] of parts){
   const at=words(row).indexOf(word),want=getComputedStyle(q(panel+'.fitchLegend .leo'+kind)).color;
   assert(at>=0&&colors.slice(at,at+word.length).every(c=>c===want),'Wrong ink for '+word+' in '+node.innerHTML)
 }
}
ink(assumption,[['Suppose','Instruction'],['x=y','Expression']]);
ink(conclusion,[['Since','Instruction'],['x=x','Expression'],['bysubstitution','Instruction'],
 ['weget','Instruction'],['y=x','Expression']]);
q(panel+'.fitchReasonToggle').click();
const reason=conclusion.querySelector('.fitchReasonText')?.textContent;
assert(/substitut/i.test(reason),'Missing substitution reason '+reason);

const code=row=>row.querySelector('.fitchCode')?.textContent||'';
q(panel+'button[data-language=ada]').click();
await until(()=>written.every(code),25000);
// Check the direction on both sides of the substitution independently of
// the particular fresh unary formulator chosen for Leibniz equality.
assert(/\bAssume\s+\[x\]\[y\]\[\[([^\[\]]+)\[\]\]\[\1\[x\]\]:\[\1\[y\]\]\]/.test(code(assumption)),
 'Wrong premise '+code(assumption));
assert(/\bConclude\s+\[\[([^\[\]]+)\[\]\]\[\1\[y\]\]:\[\1\[x\]\]\]/.test(code(conclusion)),
 'Wrong direct conclusion '+code(conclusion));
q(panel+'button[data-language=python]').click();
const replay=()=>all(panel+'.fitchCode').map(n=>n.textContent).join('\n');
await until(()=>replay().includes('.assume('),25000);
const python=replay();
assert((python.match(/\.assume\(/g)||[]).length>=2&&python.includes('.restate(')&&python.includes('ada.abstract('),
 'Python did not justify reflexivity and apply the equality '+python);
q(panel+'.leoFitchClose').click();await until(()=>!q('.leoFitchDialog'));
original();
return {direct:true,unchanged:true,reason,expressions:true,python:true}
