// Use the same claim states as Proof output. Folded and off-screen results
// need not have a badge in the DOM. Empty states belong to non-results.
const previousResult=$('#prevUnproved'),nextResult=$('#nextUnproved');
const proofFilters={
 unbadged:{button:$('#nextUnbadged'),caption:'No badge',detail:'Without [ADA] credit',description:'proof without an ADA badge',label:'unbadged'},
 unsaturated:{button:$('#nextUnsaturatedProof'),caption:'No S',detail:'Non-saturated proofs',description:'non-saturated proof',label:'non-saturated'},
 nonstandard:{button:$('#nextNonstandardProof'),caption:'No Std',detail:'Non-standard specialisations',description:'proof with a non-standard specialisation',label:'non-standard'},
 noFreeSlots:{button:$('#nextNoFreeSlotsProof'),caption:'No FS',detail:'Outside the FS convention',description:'proof outside the free-slot convention',label:'outside the free-slot convention'}
};
function unitHasWrittenProof(view,u){
 if(!view.states[u.index])return false;
 if(view.states[u.index]==='confirmed')return true;
 const {meta}=view.layout;
 // A pending Prove command isn't yet a written proof. An unchecked or
 // invalid paragraph still belongs to its author and must be reachable.
 const g=meta[u.claim].proofGroup;
 // Section markers and notes can surround a pending search. They do
 // not turn the request into a written deduction.
 if(g?.automatic)return g.steps.some(s=>!s.comment&&(!s.easy||s.rest));
 if(u.body.length)return !wholeRequest(view.layout,u);
 if(g)return true;
 const body=citationBody(meta[u.claim]);
 return inlineProofStart(meta,u.claim,body)>=0||proofPrefixLength(body.s)>0
}
function matchesProofFilter(view,u,scope,reading){
 if(scope==='unbadged')return !view.generated?.has(u.index)&&unitHasWrittenProof(view,u);
 return !!reading?.proofs[scope].has(u.claim)
}
function matchingProofs(view,scope,reading=liveStructure()){
 return view.layout.units.filter(u=>matchesProofFilter(view,u,scope,reading))
}
function unresolvedResult(state){
 return !!state&&state!=='confirmed'
}
function setProofCount(scope,count,extra=''){
 const {button,description,option}=proofFilters[scope],counter=button.querySelector('.badgeCount');
 button.disabled=!(count>0);
 const text=String(count);
 if(counter.textContent!==text){
   counter.textContent=text;
   if(option)option.querySelector('.badgeCount').textContent=text
 }
 if(option)option.title=extra.replace(/^ · /,'');
 const label='Next '+description+(typeof count==='number'?' · '+count+' in this theory':'')+extra;
 button.title=label;
 button.setAttribute('aria-label',label)
}
function refreshProofCounts(reading){
 for(const scope of ['unsaturated','nonstandard','noFreeSlots']){
   if(scope==='nonstandard'&&!supportsStandard()){
     setProofCount(scope,'–',' · Select kernel v57 or later to check specialisations.');
     continue
   }
   if(scope==='noFreeSlots'&&!supportsFreeSlots()){
     setProofCount(scope,'–',' · Select kernel v58 or later to check for free-slot specialisations.');
     continue
   }
   if(!reading){setProofCount(scope,'…',' · Awaiting the structure scan.');continue}
   const {proofs}=reading,unknown=proofs.unknown[scope],count=proofs[scope].size;
   const note=unknown?' · '+unknown+' unassessed proof'+(unknown===1?'':'s')+' excluded.':'';
   setProofCount(scope,unknown&&!count&&unknown===proofs.total?'–':count,note)
 }
}
function updateProofNavigation(view){
 previousResult.disabled=nextResult.disabled=!view.states.some(unresolvedResult);
 setProofCount('unbadged',matchingProofs(view,'unbadged').length);
 refreshProofCounts(liveStructure())
}
function goToProof(direction,scope){
 const view=currentProofView();
 if(!view)return;
 const {units,meta}=view.layout;
 const targets=scope?matchingProofs(view,scope):units.filter(u=>unresolvedResult(view.states[u.index]));
 if(!targets.length)return;

 const state=editor.state,{doc}=state,folds=foldedRanges(state);
 const pos=state.selection.main.head;
 // Both edges of a collapsed range are displayed on its heading.
 let cursor=pos;
 folds.between(pos,pos,(from,to)=>{if(from<pos&&pos<=to)cursor=Math.min(cursor,from)});
 const line=chosenProof?.doc===doc?chosenProof.i:doc.lineAt(cursor).number-1;
 // Moving back from the middle of a proof skips its own statement.
 const group=meta[line].paragraph;
 const current=group?.attached?group.claim:targets.find(u=>u.rows.includes(line))?.claim??line;
 const target=direction>0?targets.find(u=>u.claim>current)||targets[0]:
   targets.findLast(u=>u.claim<current)||targets.at(-1);

 if(languageMode==='notebook'){
   notebookGo(target.claim);return
 }
 chooseView('source');
 const heading=doc.line(target.claim+1),effects=[];
 // Include the fold starting at the end of the claim as well as all
 // enclosing sections. Explicit Proof blocks have their own fold edge.
 const edges=new Set([heading.to]);
 for(const i of target.rows)if(meta[i].cmd==='proof')edges.add(doc.line(i+1).to);
 const opened=new Set();
 for(const edge of edges)folds.between(edge,edge,(from,to)=>{
   if(from<=edge&&edge<=to&&!opened.has(from)){
     effects.push(unfoldEffect.of({from,to}));
     opened.add(from)
   }
 });
 effects.push(EditorView.scrollIntoView(heading.from,{y:'start',yMargin:24}));
 editor.dispatch({selection:{anchor:heading.from},effects});
 editor.focus()
}
previousResult.onclick=()=>goToProof(-1);
nextResult.onclick=()=>goToProof(1);
for(const [scope,{button}] of Object.entries(proofFilters))button.onclick=()=>goToProof(1,scope);
