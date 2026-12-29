// Run with tools/preview_test.py. Editing Leo's printed reading should change
// just the selected characters, including during an unfinished expression.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),field=()=>q('.nbType'),hit=n=>q('.nbHit[data-line="'+n+'"]');
const source=()=>view.state.doc.toString();
const compact=s=>s.replace(/\s/g,'');
function ink(index){
 const paper=compact(all('.nbPaper>svg').map(n=>n.textContent).join(''));
 return paper.split('Theorem'+(index+1)+'.')[1]?.split(/Theorem\d+\.|TheoryNotation/)[0]
}
// Each row specifies the stored formula, the initial printed wording and
// the edited operand. Two rows delete it and the others insert a single '('.
const cases=[
 ['For any x, y, F() if x = y, F(x) then F(y).','If x = y and F(x), then F(y).','F(x)',true],
 ['For any x, P(), we have P(x) iff P(x).','The following always holds: P(x) iff P(x).','P(x)'],
 ['For any x, we have P(x) implies Q(x).','The following always holds: if P(x), then Q(x).','Q(x)'],
 ['If P(a) then (Q(a) ⇒ R(a)).','If P(a), then Q(a) ⇒ R(a).','P(a)'],
 ['P(x) ∨ (Q(x) ∧ R(x)).','P(x) or Q(x) ∧ R(x).','P(x)'],
 ['((P(x) ∨ Q(x))) ∧ R(x).','P(x) ∨ Q(x) and R(x).','R(x)'],
 ['For any x, y, X(), Y() if X(x), Y(y) then X(x).','If X(x) and Y(y), then X(x).','Y(y)',true]
];
const prefix=i=>'Theorem 1.'+(i+1)+'. ';
const lines=['Theory 1 (Notation).','# Intro.',...cases.map(([s],i)=>prefix(i)+s)];
const expected=cases.map(([,wording])=>wording);
async function open(raw){
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([raw],'Brackets.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>hit(lines.length))
}
async function select(n){
 hit(n).click();await until(()=>field()?.dataset.line===String(n)&&document.activeElement===field())
}
async function download(){
 const click=HTMLAnchorElement.prototype.click;
 let file;
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 try{
   q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
   await until(()=>file);return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
function verify(i,stage){
 const label=prefix(i)+stage,actual=field()?.textContent;
 assert(actual===prefix(i)+expected[i],label+' changed the editable wording to '+actual);
 assert(ink(i)===compact(expected[i]),label+' changed the printed wording to '+ink(i));
 assert(source()===lines.join('\n'),label+' changed the source to '+source())
}
const settings={writer:'leo',enabled:true,entries:[],renderAll:true};
await open('// @displays v1 '+JSON.stringify(settings)+'\n'+lines.join('\n'));
for(const [i,[formula,wording,operand,remove]] of cases.entries()){
 await select(i+3);
 verify(i,'before editing');
 const node=field().firstChild,at=field().textContent.indexOf(operand);
 assert(at>=0,'Missing '+operand+' in '+field().textContent);
 getSelection().setBaseAndExtent(node,at,node,at+(remove?operand.length:0));
 assert(document.execCommand(remove?'delete':'insertText',false,remove?'':'('),'Edit failed for '+prefix(i));
 const replacement=remove?'':'('+operand;
 expected[i]=wording.replace(operand,replacement);
 lines[i+2]=prefix(i)+formula.replace(operand,replacement);
 assert(field().textContent===prefix(i)+expected[i],prefix(i)+' changed during input');
 await until(()=>view.state.doc.line(i+3).text===lines[i+2]);
 await wait(420);verify(i,'after the typing pause');
 await select(2);await wait(105);await select(i+3);
 verify(i,'after reselecting')
}
await select(2);
const saved=await download();
assert(saved.endsWith(lines.join('\n')),'Download changed the source');
await open(saved);
for(let i=0;i<cases.length;i++){
 await select(i+3);
 verify(i,'after reopening')
}
return {insertions:5,deletions:2,reopened:cases.length}
