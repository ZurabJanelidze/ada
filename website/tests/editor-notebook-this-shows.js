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
const recaps=['This shows that P(a).','This proves P(a).','We have shown that P(a).'];
const endings=[...recaps,'This shows that...','This proves …','We have shown that ….'];
for(const [i,end] of endings.entries()){
 lines.push('Theorem 1.'+(i+2)+'. If P(a) then P(a).','Proof. \\subproof Suppose P(a).','',
   'Conclude P(a).',end,'\\qed QED.')
}
const original=lines.join('\n');
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+original],'Subarguments.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>all('.nbProofStart').length===endings.length);
// Check the entire manuscript, including the incomplete sentences. Only
// the explicitly typed \qed leaves the scope containing the premise.
q('#run').click();
const badges=()=>all('.nbVerdict').map(s=>s.dataset.state);
await until(()=>idle()&&badges().length===endings.length&&badges().slice(0,recaps.length).every(s=>s==='confirmed'),30000);
assert(badges().slice(recaps.length).every(s=>s!=='confirmed'),'Confirmed an incomplete conclusion');
assert(view.state.doc.toString()===original,'Checking changed a recap or filled the dots '+view.state.doc);
assert(!q('.nbRight .argumentDepths,.nbRight .argumentDepth'),'Notebook displayed proof depths');
assert(all('.nbDepthOpen').length===endings.length&&all('.nbDepthClose').length===endings.length,
 'Expected only the explicit subproof markers');
for(const [index,mark] of all('.nbProofStart').entries()){
 const recapLine=7+index*6,complete=index<recaps.length;
 mark.scrollIntoView({block:'center'});await wait(50);
 assert(q('.nbHit[data-line="'+(recapLine-2)+'"]'),'Inside blank line disappeared');
 const r=mark.getBoundingClientRect(),clientX=r.left+r.width/2,clientY=r.top+r.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
   {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 await until(()=>q('.leoFitchDialog[open]'));
 const proof=q('.leoFitchDialog .fitchProof');
 assert(!proof.querySelector('[data-origin=search]'),'A recap was sent to search');
 const words=row=>row.querySelector('.fitchSentence')?.textContent.replace(/\s/g,'')||'';
 const rows=[...proof.querySelectorAll('.fitchStep[data-origin=user]')];
 const recap=rows.find(row=>words(row).includes(endings[index].replace(/\s/g,'')));
 const status=recap?.querySelector('.fitchLineStatus');
 assert(status,'Fitch lost the original sentence '+endings[index]+' in '+rows.map(words).join(' / '));
 const premise=rows.find(row=>row.classList.contains('lastPremise'));
 assert(premise?.closest('.fitchScope')&&recap.closest('.fitchScope')===premise.closest('.fitchScope'),
   'The recap left its premise’s subproof on line '+recapLine);
 if(complete){
   assert(status.dataset.state==='confirmed','Unconfirmed recap '+endings[index]+' '+status.title);
   q('.leoFitchDialog button[data-language=ada]').click();
   const command=()=>recap.querySelector('.fitchCode')?.textContent||'';
   await until(()=>command(),20000);
   assert(/\bConclude\s+\[P\[a\]\]/.test(command()),'Expected an ordinary conclusion in '+command())
 }else{
   assert(status.dataset.state==='invalid'&&status.title.includes('State the conclusion'),
     'Missing conclusion diagnostic for '+endings[index]+' '+status.title)
 }
 q('.leoFitchClose').click();await until(()=>!q('.leoFitchDialog'))
}
assert(view.state.doc.toString()===original,'Fitch changed the proof');
return {checked:true,ellipsis:true,unicode:true,invalid:true,depth:true,direct:true,noSearch:true}
