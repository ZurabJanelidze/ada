// Run with tools/preview_test.py. Declare F afresh in each proof and check
// both uses of its definition without allowing the engines to fill a gap.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const definitions=['Let F() be x=().','Define F() =( x=()).','Define F(t) =( x=t).'];
const proofs=definitions.map(definition=>[
 'Suppose x=y and  y=z.',definition,'Then F(y).','So F(z) by y=z.','This gives x=z.'
]);
const reverse=['Suppose x=y and  y=z.','Consider F(t)= (t=z).',
 'Since F(y) is true, we obtain F(x) by x=y.','But F(x) is the same as x=z.','So x=z.'];
proofs.push(reverse);
const source=['Theory 1 (Local theorem-definitions).',
 ...proofs.flatMap((steps,i)=>['Theorem 1.'+(i+1)+'. For any x, y, z, if x=y and y=z then x=z.',
   'Proof. '+steps.join(' ')+' QED.'])].join('\n');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"renderAll":true,"entries":[]}\n'+source],
 'Local definitions.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>all('.nbProofStart').length===proofs.length,30000);
const compact=text=>text.replace(/\s/g,'');
function original(){
 assert(view.state.doc.toString()===source,'Changed the manuscript '+view.state.doc);
 const text=compact(all('.nbPaper>svg>g').map(g=>g.textContent).join(''));
 for(const steps of proofs)assert(text.split(compact(steps.join(''))).length===2,
   'Missing or rewritten Notebook proof for '+steps[1]+' in '+text)
}
original();
const limit=q('#limit');limit.value='0';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
q('#run').click();await until(idle,30000);
await until(()=>all('.nbVerdict:is([data-state="confirmed"],[data-state="invalid"])').length===proofs.length,20000);
assert(limit.value==='0'&&all('.nbVerdict[data-state="confirmed"]').length===proofs.length,
 'A proof failed with search disabled '+all('.nbWarning,.nbVerdict').map(n=>n.title).join(' / '));
original();

const panel='.leoFitchDialog[open] ';
function words(row){
 const span=row.querySelector('.fitchSentence').cloneNode(true);
 for(const duplicate of span.querySelectorAll('.katex-mathml'))duplicate.remove();
 return compact(span.textContent)
}
const reasons=['Local theorem-definition','Apply the definition','Substitution','Expand the definition'];
const reverseReasons=['Local theorem-definition','Substitution','Expand the definition','Citation'];
for(const [i,steps] of proofs.entries()){
 const mark=all('.nbProofStart')[i];
 mark.scrollIntoView({block:'center'});await wait(80);
 const rect=mark.getBoundingClientRect(),clientX=rect.left+rect.width/2,clientY=rect.top+rect.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
   {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 await until(()=>q(panel+'.fitchStep[data-origin=user]'));
 const rows=all(panel+'.fitchStep[data-origin=user]').filter(row=>/[=()]/.test(words(row)));
 assert(rows.length===steps.length&&rows.every((row,j)=>words(row)===compact(steps[j])),
   'Fitch changed the written steps for '+steps[1]+' '+rows.map(words).join(' / '));
 assert(rows.every(row=>row.querySelector('.fitchLineStatus')?.dataset.state==='confirmed'),
   'An unconfirmed step in '+steps[1]);
 assert(!q(panel+'.fitchStep[data-origin=search]'),'Unexpected proof search for '+steps[1]);
 // Fitch populates the detailed rule name on expansion.
 const deductions=rows.slice(1);
 for(const row of deductions)row.open=true;
 await until(()=>deductions.every(row=>row.querySelector('.fitchDetail .fitchRule')));
 const rules=deductions.map(row=>row.querySelector('.fitchDetail .fitchRule').textContent);
 const expected=steps===reverse?reverseReasons:reasons;
 assert(expected.every((reason,j)=>rules[j].startsWith(reason)),
   'Wrong deduction order for '+steps[1]+' '+rules.join(' / '));
 if(steps===reverse){
   // "Since F(y) is true" must be justified by folding y=z before
   // substitution. It is neither an extra premise nor a written line.
   const hidden=all(panel+'.fitchStep[data-origin=ada]');
   const folds=hidden.filter(row=>words(row).includes('F(y)'));
   assert(folds.length===1&&folds[0].querySelector('.fitchLineStatus')?.dataset.state==='confirmed',
     'Missing checked fold of F(y) in '+hidden.map(words));
   const precedes=(a,b)=>a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING;
   assert(precedes(rows[1],folds[0])&&precedes(folds[0],rows[2]),'F(y) is out of order');
   q(panel+'button[data-filter=hidden]').click();
   assert(folds[0].getClientRects().length&&rows.every(row=>!row.getClientRects().length),
     'The hidden view must isolate the inferred fold');
   q(panel+'button[data-filter=visible]').click();
   assert(!folds[0].getClientRects().length&&rows.every(row=>row.getClientRects().length),
     'The inferred fold leaked into the written proof')
 }
 q(panel+'.leoFitchClose').click();await until(()=>!q('.leoFitchDialog'));
 original()
}
return {definitions:proofs.length,deductions:reasons,reverseReasons,zeroSearch:true,unchanged:true}
