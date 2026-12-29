// Use the same claim states as Proof output. Folded and off-screen results
// need not have a badge in the DOM. Empty states belong to non-results.
const previousResult=$('#prevUnproved'),nextResult=$('#nextUnproved');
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
function unresolvedResult(state){
 return !!state&&state!=='confirmed'
}
function updateProofNavigation(view){
 const disabled=!view.states.some(unresolvedResult);
 if(previousResult.disabled!==disabled)previousResult.disabled=nextResult.disabled=disabled
}
// A filter is an explicit navigation request. Never inspect proof bodies
// or enumerate structure warnings just to repaint the toolbar.
function proofJumpControls(){
 return [
   ['nextUnbadged','Next proof without A','chevron-down',()=>goToProof(1,'unbadged')],
   ['nextUnsaturatedProof','Next proof without S','chevron-down',()=>goToProof(1,'unsaturated')],
   ['nextUnsaturated','Next unsaturated line','circle-dashed',()=>nextStructureLine('saturation')],
   ['nextNonuniform','Next non-uniform line','triangle-alert',()=>nextStructureLine('uniformity')]
 ].map(([id,label,glyph,jump])=>{
   const control=button(label,glyph,jump);
   control.type='button';control.id=id;
   return control
 })
}
function goToProof(direction,scope){
 const view=currentProofView();
 if(!view)return blink('No proof to navigate to.');
 const {units,meta}=view.layout;
 const reading=scope==='unsaturated'?liveStructure():null;
 if(scope==='unsaturated'&&!reading)return blink('Use Proof → Assign badges to assess saturation.');
 const targets=units.filter(u=>scope==='unbadged'?!view.generated?.has(u.index)&&unitHasWrittenProof(view,u):
   scope==='unsaturated'?reading.proofs.unsaturated.has(u.claim):unresolvedResult(view.states[u.index]));
 if(!targets.length){
   if(scope)blink(scope==='unbadged'?'No written proof without A.':'No assessed proof without S.');
   return
 }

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
