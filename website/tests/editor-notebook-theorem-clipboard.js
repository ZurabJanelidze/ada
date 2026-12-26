// Run with tools/preview_test.py. Drag over the actual printed statement
// to catch selection offsets across omitted quantifiers and a named heading.
const q=s=>document.querySelector(s),assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const settings={enabled:true,templateSyntax:'latex',entries:[],implicitPremises:[{theory:'1',enabled:true},
 {theory:'3',enabled:true,exceptTokens:['y']},{theory:'4',enabled:true}]};
const title='Theorem 1.4 (Substitution). ',body='For any x, y, F() if x = y, F(x) then F(y).';
const printed='If we are given x = y, F(x) then F(y).';
const proof='[1.4.1] Let x, y, F() be such that x = y, F(x). Conclude by [1.4.1]#4 with F(): F(y). QED.';
const literal='For example, '+title+body,expanded='Theorem 2.1. '+body;
const partial='Lemma 3.1. ',ordered='Corollary 4.1. ';
const initial=['Theory 1 (Implicit).','Formulators 1.1. a.','Formulators 1.2. b.','Formulators 1.3. c.',
 title+body,proof,'# '+literal,'Theory 2 (Expanded).',expanded,proof.replaceAll('1.4.1','2.1.1'),
 'Theory 3 (Partial).',partial+body,proof.replaceAll('1.4.1','3.1.1'),
 'Theory 4 (Order).',ordered+body.replace('x, y, F()', 'F(), x, y'),
 proof.replace('x, y, F()', 'F(), x, y').replaceAll('1.4.1','4.1.1')].join('\n');
const input=q('#upload'),dt=new DataTransfer();
dt.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+initial],'Statements.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
const buffer=()=>q('.nbType'),source=()=>view.state.doc.toString();
const select=(a=0,b=buffer().textContent.length)=>getSelection().setBaseAndExtent(buffer().firstChild,a,buffer().firstChild,b);
async function focus(i){
 const selector='.nbHit[data-line="'+i+'"]';
 await until(()=>q(selector),20000);q(selector).click();
 await until(()=>buffer()&&document.activeElement===buffer())
}
function transfer(type,payload=''){
 const clipboardData=new DataTransfer();
 if(payload)clipboardData.setData('text/plain',payload);
 const handled=!buffer().dispatchEvent(new ClipboardEvent(type,{clipboardData,bubbles:true,cancelable:true}));
 assert(handled,'No handler for '+type);
 return clipboardData.getData('text/plain')
}
await focus(9);select();
assert(transfer('copy')===expanded,'An expanded theorem was shortened');
await focus(7);select();
assert(transfer('copy')===literal,'A quotation in prose was rewritten');
await focus(5);
q('.nbHit[data-line="5"]').scrollIntoView({block:'center'});await wait(150);
const hit=q('.nbHit[data-line="5"]'),rect=hit.getBoundingClientRect();
const words=[...document.querySelectorAll('.nbPaper>svg text')].filter(t=>{
 const box=t.getBoundingClientRect();
 return box.top<rect.bottom&&box.bottom>rect.top&&box.left>=rect.left-2
});
function point(t,end=false){
 const p=(end?t.getEndPositionOfChar(t.getNumberOfChars()-1):t.getStartPositionOfChar(0)).matrixTransform(t.getScreenCTM());
 return {clientX:p.x,clientY:p.y-4,button:0,buttons:1,bubbles:true,cancelable:true,pointerType:'mouse'}
}
function drag(from,to){
 hit.dispatchEvent(new PointerEvent('pointerdown',point(from)));
 document.dispatchEvent(new PointerEvent('pointermove',point(to,true)));
 document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'mouse'}));
 return transfer('copy')
}
const start=words.find(t=>t.textContent==='If'),end=words.findLast(t=>t.textContent.endsWith(').'));
assert(start&&end&&words[0]?.textContent==='Theorem','Missing printed theorem');
const whole=drag(words[0],end),statement=drag(start,end);
assert(statement===printed,'Dragging the statement copied '+statement);
assert(whole===title+printed,'Dragging the whole theorem copied '+whole);
assert(source()===initial,'Copy altered the manuscript');
// The declaration order can differ from first use. An exact paste
// after the heading must preserve the author's ordering.
const restored=()=>source().replace(title+printed,title+body)===initial;
transfer('paste',statement);
assert(restored(),'Replacing the body changed the heading or proof');
select(buffer().textContent.length,title.length);
assert(transfer('copy')===printed,'Backwards selection changed the statement');
select();
const cut=transfer('cut');
assert(cut===whole&&!view.state.doc.line(5).text,'Cut failed to remove or abbreviate the theorem');
transfer('paste',cut);
assert(restored(),'Cut and paste damaged the statement or its references');
for(const [line,heading,expected] of [[12,partial,'For any y if we are given x = y, F(x) then F(y).'],[15,ordered,printed]]){
 await focus(line);select(heading.length);
 const clip=transfer('copy');
 assert(clip===expected,'Wrong formulation on line '+line+' '+clip);
 transfer('paste',clip);
 assert(restored(),'Pasting changed the inputs on line '+line);
}
await focus(5);
// A paste from another application has no remembered source. Copy a
// different selection first, then replace just the statement.
select(0,title.length);
assert(transfer('copy')===title,'Copying only the heading included other words');
select(title.length);
transfer('paste',printed);
assert(restored(),'A plain-text statement changed the heading or proof');
select();
assert(transfer('copy')===whole,'A second copy changed the statement');
const pasted=source();
q('#run').click();await until(idle,30000);
await until(()=>document.querySelectorAll('.nbVerdict[data-state="confirmed"]').length===4,20000);
assert(source()===pasted,'Checking a pasted theorem changed the manuscript');
return {drag:true,body:true,named:true,cut:true,plain:true,expanded:true,prose:true,partial:true,order:true,confirmed:4};
