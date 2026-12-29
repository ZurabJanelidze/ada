// Run each reading without preceding observations. Verify the actual
// notebook, not just the command text it sent for checking.
const q=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const mode=q('#languageMode'),upload=q('#upload'),limit=q('#limit');
const proofs=[
 'Let x be any. From F(x) we can conclude F(x). Therefore, x=x.',
 'Let x be arbitrary. Suppose F(x). Conclude F(x). So x=x.',
 'Let x be arbitrary. Suppose F(x) is true. Conclude F(x). So x=x.',
 'Let x be any. \\+ Assuming F(x) we can conclude F(x). \\- Therefore, x=x.',
 'Let x be any. \\+ Assuming F(x) we get F(x). \\- Then x=x.',
 'Let x be arbitrary. \\subproof Assuming K(x) we obtain K(x). \\qed Hence x=x.',
 'We first suppose we have any x and then conclude x=x.'
];
const checks=[];
for(const [i,body] of proofs.entries()){
 const needsSearch=i===proofs.length-1,implicit=!needsSearch&&!body.includes('\\');
 const doc=['Theory 1 (Reading '+(i+1)+').','Theorem 1.1. For any x, we have x=x.','Proof. '+body+' QED.'].join('\n');
 const files=new DataTransfer();
 files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+doc],'Reading'+i+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>q('.nbProofStart'));
 const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
 limit.value=needsSearch?'3':'0';
 for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
 q('#run').click();await until(idle,30000);await wait(300);
 const verdict=q('.nbVerdict')?.dataset.state;
 assert(verdict==='confirmed',body+' received '+verdict+' '+all('.nbVerdict,.nbWarning').map(n=>n.title).join(' / ')+' '+q('#output')?.innerText.slice(-440));
 const mark=q('.nbProofStart');mark.scrollIntoView({block:'center'});await wait(90);
 const rect=mark.getBoundingClientRect(),clientX=rect.left+rect.width/2,clientY=rect.top+rect.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
  {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 const page='.leoFitchDialog[open] ';
 await until(()=>q(page+'.fitchStep[data-origin=user]'));await wait(100);
 const shown=sel=>all(page+sel).filter(n=>n.getClientRects().length);
 const visible=shown('.fitchStep[data-origin=user]').filter(n=>/[FxK]/.test(n.querySelector('.fitchSentence')?.textContent||''));
 const searched=shown('.fitchStep[data-origin=search]').length;
 const boundaries=shown('.fitchBoundary').length;
 assert(visible.length===(needsSearch?2:4),'Wrong Fitch lines '+visible.map(n=>n.innerText).join(' / '));
 assert(visible.every(n=>n.querySelector('.fitchLineStatus')?.dataset.state==='confirmed'),'Unconfirmed Fitch line for '+body);
 assert((searched>0)===needsSearch,'Wrong searched steps for '+body+' '+searched);
 assert(boundaries===(implicit?2:0),'Wrong inferred boundaries '+body+' '+boundaries);
 q(page+'.fitchReasonToggle').click();
 const reason=visible.at(-1).querySelector('.fitchReasonText')?.textContent;
 if(!needsSearch)assert(/preceding subargument/i.test(reason),'Wrong discharge reason '+reason);
 q(page+'[data-filter=visible]').click();
 assert(!shown('.fitchStep[data-origin=search]').length&&!shown('.fitchBoundary').length,'Visible mode included hidden content');
 q(page+'[data-filter=searched]').click();
 q(page+'[data-language=python]').click();
 const replay=()=>shown('.fitchCode').map(n=>n.textContent).join('\n');
 await until(()=>replay().includes('.assume('),20000);
 assert(replay().includes('ada.argument(')&&replay().includes('.end('),'Missing checked argument '+replay());
 q(page+'.leoFitchClose').click();await until(()=>!q('.leoFitchDialog[open]'));
 assert(view.state.doc.toString()===doc,'Changed source for '+body);
 checks.push({i,verdict,reason,boundaries,searched})
}
return checks
