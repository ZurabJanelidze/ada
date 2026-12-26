// Run with tools/preview_test.py. Two definitions and three goals from
// Relations exercise nested existential binders and substitutions.
const find=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>find('#stopCompute').disabled;
await until(()=>find('.cm-content')&&idle());
for(const id of ['autoRecheck','insertSteps']){
  const button=find('#'+id);
  if(button.getAttribute('aria-checked')==='true')button.click();
}
const limit=find('#limit');
function budget(seconds){
  limit.value=String(seconds);
  for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
}
budget(6);
const lines=[
  "Theory X.",
  "Formulators () is a set, M(,), Sub(,), Big(), Pair(,), One().",
  "Axiom For any a, if a is a set then (One(a)) is a set.",
  "Axiom For any a, b, if a is a set, b is a set then (Pair(a,b)) is a set.",
  "Axiom For any a, b, if a is a set, b is a set then M(a,Pair(a,b)).",
  "Axiom For any a, b, if a is a set, b is a set then M(b,Pair(a,b)).",
  "Axiom For any a, if a is a set then M(a,One(a)).",
  "Axiom For any A, B, x, if M(B,A), M(x,B) then M(x,Big(A)).",
  "Axiom For any A, B, if M(B,A) then Sub(B,Big(A)).",
  "Axiom For any A, B, x, if Sub(A,B), M(x,A) then M(x,B).",
  "Theorem-Definition Op(a,b) = Pair(One(a),Pair(a,b)).",
  "Introduce Op(a,b) = Pair(One(a),Pair(a,b)). QED.",
  "Theorem For any R, a, b, if a is a set, b is a set, M(Op(a,b),R) then M(a,Big(Big(R))) and M(b,Big(Big(R))).",
  "Theorem-Definition Rect(A,B,t) = (there exists x, y such that M(x,A) and M(y,B) and t = Op(x,y)).",
  "Introduce Rect(A,B,t) = (there exists x, y such that M(x,A) and M(y,B) and t = Op(x,y)). QED.",
  "Theorem For any A, B, t, a, b, if M(a,A), M(b,B), t = Op(a,b) then Rect(A,B,t).",
  "Theorem For any A, B, t, if Rect(A,B,t) then there exists x, y such that M(x,A) and M(y,B) and t = Op(x,y)."
];
const transfer=new DataTransfer(),input=find('#upload');
transfer.items.add(new File([lines.join('\n')],'LocalNames.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
await until(idle);
const content=find('.cm-content');
const view=content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
function record(){
  const drafts=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
  return drafts.docs.find(d=>d.id===drafts.current).proofs;
}
const before=source().split('\n');
find('#computeAllProofs').click();
await until(idle,40000);
const written=source();
const inserted=written.split('\n').filter(line=>!before.includes(line));
assert(inserted.length===3&&inserted.every(line=>line.endsWith('QED.')),'Expected three complete proof paragraphs');
const leaks=written.match(/b\d+v\d+|[a-z][ᵐᵇᵢ]\d+|\bj\d+\b/gu);
assert(!leaks,'Search labels appeared in the manuscript: '+leaks);
assert(written.includes('↦')&&written.includes('there is some'),'Missing substitution or nested existential');
assert(before.every(line=>written.split('\n').includes(line)),'The original declarations changed');
assert(record().generated==='----------01011','Only the three computed proofs have an automatic origin');
budget(0);
find('#run').click();
await until(idle,30000);
assert(record().codes==='----------ccccc'&&source()===written,'Written proof failed independent checking');
return {proofs:record().codes,origins:record().generated,opening:inserted[0].split('.')[0]};
