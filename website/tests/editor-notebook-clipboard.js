// Run with tools/preview_test.py. The clipboard uses the assumption and
// numbers printed on the page. The checker counts all declared inputs.
const q=s=>document.querySelector(s),assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const settings={enabled:true,templateSyntax:'latex',entries:[],showPartNumbers:true,
 implicitPremises:[{theory:'1',enabled:true},{theory:'3',enabled:true,exceptTokens:['y']},
   {theory:'4',enabled:true}]};
const theorem='Theorem 1.4. For any x, y, F() if x = y, F(x) then F(y).';
const assumption='[1.4.1] Let x, y, F() be such that x = y, F(x).';
const given='(Assumption 1) Assume we are given x = y, F(x).';
const canonical=assumption+' Conclude as in [1.4.1]#5. Conclude by [1.4.1]#4 with F(): F(y). QED.';
const printed=canonical.replace('[1.4.1]','(Assumption 1)').replaceAll('[1.4.1]','Assumption 1');
const visible='Proof. '+given+' Conclude as in Assumption 1#2. Conclude by Assumption 1#1 with F(): F(y). QED.';
const literal='A literal '+assumption+' See [1.4.1]#4 in prose.';
const expanded=canonical.replaceAll('1.4.1','2.1.1');
const partial=canonical.replaceAll('1.4.1','3.1.1');
const reordered=canonical.replaceAll('1.4.1','4.1.1').replace('Let x, y, F()', 'Let F(), x, y');
const initial=['Theory 1 (Substitution).','Formulators 1.1. a.','Formulators 1.2. b.','Formulators 1.3. c.',
 theorem,canonical,'# '+literal,'Theory 2 (Expanded).',theorem.replace('1.4','2.1'),expanded,
 'Theory 3 (Partial).',theorem.replace('1.4','3.1'),partial,
 'Theory 4 (Order).',theorem.replace('1.4','4.1').replace('any x, y, F()', 'any F(), x, y'),reordered].join('\n');
const input=q('#upload'),dt=new DataTransfer();
dt.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+initial],'Clipboard.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const buffer=()=>q('.nbType'),source=()=>view.state.doc.toString();
// Handwritten “Assume we are given” is valid source in its own right.
// Allow either form of this step, but compare every other character.
const stored=()=>source().replace('\n[1.4.1] Assume we are given x = y, F(x).','\n'+assumption);
async function focus(i){
 const selector='.nbHit[data-line="'+i+'"]';
 await until(()=>q(selector),20000);q(selector).click();
 await until(()=>buffer()&&document.activeElement===buffer())
}
const select=(a=0,b=buffer().textContent.length)=>getSelection().setBaseAndExtent(buffer().firstChild,a,buffer().firstChild,b);
function transfer(type,payload=''){
 const clipboardData=new DataTransfer();
 if(payload)clipboardData.setData('text/plain',payload);
 const handled=!buffer().dispatchEvent(new ClipboardEvent(type,{clipboardData,bubbles:true,cancelable:true}));
 assert(handled,'No handler for '+type);
 return clipboardData.getData('text/plain')
}
await focus(10);select();
assert(transfer('copy')==='Proof. '+printed,'An expanded assumption or its numbering was shortened');
await focus(7);select();
assert(transfer('copy')===literal,'A quoted proof in prose was rewritten');
await focus(6);
// Drag over the printed assumption itself, from “Assume” to its period.
q('.nbHit[data-line="6"]').scrollIntoView({block:'center'});await wait(150);
const hit=q('.nbHit[data-line="6"]');
const rect=hit.getBoundingClientRect();
const words=[...document.querySelectorAll('.nbPaper>svg text')].filter(t=>{
  const box=t.getBoundingClientRect();
  return box.top<rect.bottom&&box.bottom>rect.top&&box.left>=rect.left-2
});
function point(t,end=false){
 const p=(end?t.getEndPositionOfChar(t.getNumberOfChars()-1):t.getStartPositionOfChar(0)).matrixTransform(t.getScreenCTM());
 return {clientX:p.x,clientY:p.y-4,button:0,buttons:1,bubbles:true,cancelable:true,pointerType:'mouse'}
}
const startWord=words.find(t=>t.textContent==='Assume'),endWord=words.find(t=>t.textContent.endsWith(').'));
assert(startWord&&endWord,'Missing printed assumption');
hit.dispatchEvent(new PointerEvent('pointerdown',point(startWord)));
document.dispatchEvent(new PointerEvent('pointermove',point(endWord,true)));
document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'mouse'}));
assert(transfer('copy')==='Assume we are given x = y, F(x).','Dragging a printed assumption copied something else');
// The inferred order of fresh names can differ from their declaration
// order. Preserve the latter on an exact paste back into the same proof.
for(const [i,expected] of [
 [13,'Proof. '+printed.replace('Let x, y, F() be such that','Let y be such that we are given').replace('#5','#3').replace('#4','#2')],
 [16,visible]
]){
 await focus(i);select();
 const clip=transfer('cut');
 assert(clip===expected,'Wrong displayed premise on line '+i+' '+clip);
 transfer('paste',clip);
 assert(source()===initial,'Changed declaration order on line '+i+' '+source())
}
await focus(6);select();
const copied=transfer('copy');
assert(copied===visible,'Clipboard contained '+copied);
assert(source()===initial,'Copy changed the manuscript');
// Select by offsets in the editing buffer, whose first step can be longer
// than the visible assumption. Include a backwards selection without a label.
const editText=buffer().textContent,end=editText.indexOf(' Conclude as');
select(7,end);
assert(transfer('copy')===given,'The labelled step was not copied as displayed');
select(end,'Proof. (Assumption 1) '.length);
assert(transfer('copy')==='Assume we are given x = y, F(x).','The selected assumption leaked its declarations');
select(end+1);
assert(transfer('copy')===visible.slice(visible.indexOf('Conclude as')),'An earlier abbreviation shifted the selection');
assert(buffer().textContent===editText&&source()===initial,'Selecting text altered the manuscript');
const pos=editText.indexOf('#1');
select(pos+2,pos);
const one=transfer('cut');
assert(one==='#1'&&!buffer().textContent.includes('#1'),'Cut omitted or rewrote #1');
transfer('paste',one);
assert(source()===initial,'Pasting the cut reference did not restore #4. '+source());
select(7);
transfer('paste',copied);
assert(stored()===initial,'Proof opener repeated on paste. '+source());
select();
assert(transfer('cut')===copied&&!view.state.doc.line(6).text,'Cut left steps behind');
transfer('paste',copied);
assert(stored()===initial,'Pasting all steps changed a reference. '+source());
select();
assert(transfer('copy')===visible,'A second copy changed the abbreviated proof');
// The lengths of visible and stored selectors can differ.
transfer('paste',copied.replace('#1','#7'));
assert(stored()===initial.replace(']#4',']#10'),'Pasted #7 did not select #10');
select();
assert(transfer('copy')===copied.replace('#1','#7'),'Copied hidden #10');
transfer('paste',copied);
assert(stored()===initial,'Restoring the edited paragraph changed its source');
select();
const split=copied.replace(' Conclude as','\nConclude as').replace(' Conclude by','\nConclude by');
transfer('paste',split);
const expected=initial.replace(canonical,canonical.replace(' Conclude as','\nConclude as').replace(' Conclude by','\nConclude by'));
assert(stored()===expected,'A multiline paste changed the proof. '+source());
assert(buffer().textContent.includes('Assumption 1#1'),'Pasted paragraph exposed internal selector');
const pasted=source();
// Inside a proof Run checks only that proof. Leave it before checking the full fixture.
await focus(2);q('#run').click();await until(idle,30000);
await until(()=>document.querySelectorAll('.nbVerdict[data-state="confirmed"]').length===4,20000);
assert(source()===pasted,'Checking a pasted proof changed its source');
// A polished proof has its own labels. Copying it must use the same
// convention as a selection without applying the proposed replacement.
let written='';
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{written=text}}});
await focus(6);
q('#display').click();
[...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Polish current proof')).click();
await until(()=>q('.copyPolished'));
q('.copyPolished').click();await until(()=>written);
assert(written.startsWith('Proof. '+given)&&written.includes('Assumption 1#1')&&!written.includes('Assumption 1#4'),
 'Polished proof did not use the displayed assumption and numbers. '+written);
assert(source()===pasted,'Copy applied the polished proof');
assert(written.includes('Conclude F(x).')&&written.includes('with F(): F(y).')&&
  !/[₀-₉]/.test(written+q('.polishPreview').innerText),'Internal names escaped into the polished proof');
[...document.querySelectorAll('#dialog button')].find(b=>b.textContent==='Cancel').click();
// Replace the three original paragraphs with one editable destination,
// then paste the actual clipboard payload through the Notebook handler.
view.dispatch({changes:{from:view.state.doc.line(6).from,to:view.state.doc.line(8).to,insert:assumption},
  userEvent:'input.type'});
await until(()=>source()===initial.replace(canonical,assumption)&&q('.nbHit[data-line="6"]'));
await wait(350);
await focus(6);select();transfer('paste',written);
const rewritten=source().slice(source().indexOf(theorem)+theorem.length,source().indexOf('# '+literal));
assert(rewritten.includes('Conclude F(x).')&&rewritten.includes('by [1.4.1]#4 with F(): F(y).')&&!/[₀-₉]/.test(rewritten),
 'Pasting changed the variables in the polished proof. '+rewritten);
// Inside a proof Run checks only that proof. Leave it before checking the full fixture.
await focus(2);q('#run').click();await until(idle,30000);
await until(()=>document.querySelectorAll('.nbVerdict[data-state="confirmed"]').length===4,20000);
return {polishedPaste:true,copy:true,cut:true,paste:true,assumption:true,expanded:true,partial:true,multipleDigits:true,opener:true,multiline:true,polished:true,declarationOrder:true,confirmed:4};
