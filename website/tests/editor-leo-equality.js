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
// Test the complete occurrence instruction after an actual theorem
// application. There is no search budget and no assumed reflexivity.
const directed='Suppose x=y. Applying Theorem 1.1, we get y=y. Now, substitute x in the place of the second y in y=y to obtain y=x.';
const forward='Suppose x=y. Then y=x by substituting y in the place of the first x in x=x.';
const second=['Theory 1 (Directed replacement).',
 'Theorem 1.1 (reflexivity of equality). For any x, x=x.',
 'Proof. Let x be any. \\+ Assuming F(x), we get F(x). \\- Then x=x. QED.',
 'Theorem 1.2. For any x, y, if x=y then y=x.','Proof. '+directed+' QED.',
 'Theorem 1.3. For any x, y, if x=y then y=x.','Proof. '+forward+' QED.'].join('\n');
const replacement=new DataTransfer();
replacement.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+second],
 'Replacement.ada',{type:'text/plain'}));
upload.files=replacement.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>all('.nbProofStart').length===3,25000);
limit.value='0';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
q('#run').click();await until(idle,30000);await wait(400);
assert(all('.nbVerdict[data-state="confirmed"]').length===3,
 'Directed substitution failed '+all('.nbWarning,.nbVerdict').map(n=>n.title).join(' / '));
const secondMark=all('.nbProofStart')[1];secondMark.scrollIntoView({block:'center'});await wait(80);
const box=secondMark.getBoundingClientRect(),px=box.left+box.width/2,py=box.top+box.height/2;
document.elementFromPoint(px,py).dispatchEvent(new MouseEvent('dblclick',
 {clientX:px,clientY:py,detail:2,button:0,bubbles:true,cancelable:true}));
await until(()=>q(panel+'.fitchStep[data-origin=user]'));
const directRows=all(panel+'.fitchStep[data-origin=user]').filter(row=>words(row).includes('='));
assert(directRows.length===3&&directRows.every(row=>row.querySelector('.fitchLineStatus')?.dataset.state==='confirmed'),
 'Expected three checked lines in Fitch '+directRows.map(words));
const final=directRows[2];
ink(final,[['substitute','Instruction'],['second','Instruction'],['y=y','Expression'],['toobtain','Instruction'],['y=x','Expression']]);
q(panel+'.fitchReasonToggle').click();
const directedReason=final.querySelector('.fitchReasonText')?.textContent;
assert(/the second occurrence of y/.test(directedReason),'Wrong position in Fitch '+directedReason);
assert(!q(panel+'.fitchStep[data-origin=search]')&&view.state.doc.toString()===second,'Search or manuscript change');
q(panel+'.leoFitchClose').click();await until(()=>!q('.leoFitchDialog'));
const forwardMark=all('.nbProofStart')[2];forwardMark.scrollIntoView({block:'center'});await wait(80);
const area=forwardMark.getBoundingClientRect(),fx=area.left+area.width/2,fy=area.top+area.height/2;
document.elementFromPoint(fx,fy).dispatchEvent(new MouseEvent('dblclick',
 {clientX:fx,clientY:fy,detail:2,button:0,bubbles:true,cancelable:true}));
await until(()=>q(panel+'.fitchStep[data-origin=user]'));
const forwardRows=all(panel+'.fitchStep[data-origin=user]').filter(row=>words(row).includes('='));
assert(forwardRows.length===2&&forwardRows.map(words).join('')===compact(forward),'Unexpected forward steps '+forwardRows.map(words));
ink(forwardRows[1],[['Then','Instruction'],['y=x','Expression'],['bysubstituting','Instruction'],['first','Instruction'],['x=x','Expression']]);
q(panel+'.fitchReasonToggle').click();
const forwardReason=forwardRows[1].querySelector('.fitchReasonText')?.textContent;
assert(/first occurrence of x/.test(forwardReason)&&!/in reverse/.test(forwardReason),'Wrong direction in Fitch '+forwardReason);
assert(!q(panel+'.fitchStep[data-origin=search]')&&view.state.doc.toString()===second,'Changed forward proof');
return {direct:true,unchanged:true,reason,expressions:true,python:true,directedReason,forwardReason}
