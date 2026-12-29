// Run using tools/preview_test.py against the built editor.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),upload=q('#upload'),files=new DataTransfer();
const settings={writer:'leo',enabled:true,entries:[]};
const lines=['Theory 1 (Subarguments).','Formulators 1.1. a, P(), Q().'];
const endings=['This shows that if P(a) then P(a).','This shows that...','This shows that …','This shows that if P(a) then Q(a).'];
for(const [i,end] of endings.entries()){
 lines.push('Theorem 1.'+(i+2)+'. If P(a) then P(a).','Proof. \\subproof Suppose P(a).','', 'Conclude P(a).',end+' QED.')
}
const original=lines.join('\n');
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+original],'Subarguments.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbProofStart'));
// Confirm the supplied derivations, including a deliberate mismatch.
// A single request should also keep other verdicts after filling the dots.
q('#run').click();
const badges=()=>all('.nbVerdict').map(s=>s.dataset.state);
await until(()=>idle()&&badges().join()==='confirmed,confirmed,confirmed,invalid',30000);
const expected=original.replace('This shows that...',endings[0]).replace('This shows that …',endings[0]);
assert(view.state.doc.toString()===expected,'Changed a sentence other than an ellipsis '+view.state.doc);
for(const [index,mark] of all('.nbProofStart').entries()){
 const closeLine=7+index*5;
 assert(q('.nbRight[data-line="'+closeLine+'"] .argumentDepths')?.textContent==='1','Wrong depth after a verbal discharge');
 assert(q('.nbHit[data-line="'+(closeLine-2)+'"]'),'Inside blank line disappeared');
 mark.scrollIntoView({block:'center'});await wait(50);
 const r=mark.getBoundingClientRect(),clientX=r.left+r.width/2,clientY=r.top+r.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
   {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 await until(()=>q('.leoFitchDialog[open]'));
 q('.leoFitchDialog .fitchReasonToggle').click();
 const proof=q('.leoFitchDialog .fitchProof');
 assert(!proof.querySelector('[data-origin=search]'),'A subproof was sent to search');
 const recap=[...proof.querySelectorAll('.fitchStep')].find(row=>row.innerText.includes('This shows that'));
 const why=recap?.querySelector('.fitchReasonText')?.textContent;
 assert(index===3?why?.includes('does not match the subproof'):why?.includes('from Assumption 1 through Conclusion 1'),
   'Wrong reason for subproof '+index+' '+why);
 q('.leoFitchClose').click();await until(()=>!q('.leoFitchDialog'))
}
assert(view.state.doc.toString()===expected,'Fitch changed the proof');
return {checked:true,ellipsis:true,unicode:true,invalid:true,depth:true,reason:true,noSearch:true}
