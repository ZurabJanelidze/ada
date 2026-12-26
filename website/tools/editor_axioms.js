// This preference belongs to the open editor. The document, proof plan,
// saved display settings and folds are independent of this projection.
let axiomsFirst=false;
const refreshAxioms=StateEffect.define();

function revealAxiom(view,i){
 const {state}=view,line=state.doc.line(i+1),effects=[];
 foldedRanges(state).between(line.from,line.from,(from,to)=>{
   if(from<line.from&&line.from<=to)effects.push(unfoldEffect.of({from,to}))
 });
 effects.push(EditorView.scrollIntoView(line.from,{y:'center'}));
 view.dispatch({selection:{anchor:line.from},effects});
 view.focus()
}

class AxiomOverview extends WidgetType{
 constructor(rows,indices){
   super();this.rows=rows;this.indices=indices
 }
 toDOM(view){
   const box=el('section','axiomOverview'),list=el('div','axiomList'),{rows,indices}=this;
   box.setAttribute('aria-label','Axioms and axiom-definitions');
   const title=el('div','axiomHeading','Axioms and axiom-definitions');
   title.append(el('span','',String(indices.length)));
   list.append(title);
   box.append(list);
   for(const i of indices){
     const r=rows[i],item=el('div','clusterPeek'),marks=[];
     item.dataset.axiom=r.stamp;
     rowMarks(rows,i,(from,len,cls)=>{if(len)marks.push({from,to:from+len,cls})});
     const jump=button('','arrow-up-right',null,'axiomJump');
     jump.title='Go to '+displayNumbering(rows).citation(r,resultLabel(r))+' in the source';
     jump.setAttribute('aria-label',jump.title);
     clusterControl(jump,()=>revealAxiom(view,i));
     // Render at the declaration's original position so later notation
     // and section numbering resolve exactly as they do in the source.
     item.append(displayWords(r.line.text,marks,i),jump);
     list.append(item)
   }
   return box
 }
}

function axiomDecorations(state){
 if(!axiomsFirst)return Decoration.none;
 const {rows}=structure(state.doc),chapters=new Map();
 for(const [i,r] of rows.entries()){
   if(r.hidden||r.waiting||r.depth||r.paragraph||!r.stamp||r.root>=0&&!r.theory)continue;
   const kind=resultKind(r);
   if(kind!=='axiom'&&kind!=='definition')continue;
   if(!chapters.has(r.root))chapters.set(r.root,[]);
   chapters.get(r.root).push(i)
 }
 const blocks=[];
 for(const [root,indices] of chapters){
   const end=rows[root]?.line.to??0;
   const at=folded(state,end)?.to??end;
   blocks.push(Decoration.widget({widget:new AxiomOverview(rows,indices),block:true,side:root<0?-1:4}).range(at))
 }
 return Decoration.set(blocks,true)
}
const axiomPreviews=StateField.define({
 create:axiomDecorations,
 update(previous,tr){
   if(!tr.effects.some(e=>e.is(refreshAxioms)||e.is(visualRefresh))&&
      !tr.docChanged&&foldedRanges(tr.startState)===foldedRanges(tr.state))return previous;
   return axiomDecorations(tr.state)
 },
 provide:f=>EditorView.decorations.from(f)
});

function axiomControl(){
 const toggle=button('Axioms first',null,()=>{
   axiomsFirst=!axiomsFirst;
   toggle.setAttribute('aria-checked',String(axiomsFirst));
   editor.dispatch({effects:refreshAxioms.of(null)});
   if(!axiomsFirst)return;
   const {state}=editor,{doc}=state,at=state.selection.main.head;
   const blocks=state.field(axiomPreviews);
   if(!blocks.size){blink('No axioms or axiom-definitions in this document.');return}
   const rows=structure(doc).rows,root=rows[doc.lineAt(at).number-1].root;
   let header;
   blocks.between(0,doc.length,(_from,_to,d)=>{
     const owner=rows[d.spec.widget.indices[0]].root;
     if(header===undefined||owner===root)header=rows[owner]?.line.from??0
   });
   editor.dispatch({effects:EditorView.scrollIntoView(header,{y:'start',yMargin:8})})
 });
 toggle.type='button';toggle.id='axiomsFirst';
 toggle.title='Show all axioms and axiom-definitions at the start of each theory';
 toggle.setAttribute('role','switch');toggle.setAttribute('aria-checked',String(axiomsFirst));
 toggle.setAttribute('aria-controls','editor');toggle.append(el('span','switch'));
 return toggle
}
