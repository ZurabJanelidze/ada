// Run via tools/preview_test.py on either build. Check the printed glyphs
// while the editable paragraph still owns the caret, with rechecking off.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString(),field=()=>q('.nbType');
async function open(pinned){
 const source=[
   'Theory 1 ('+(pinned?'Pinned':'Plain')+').',
   'Formulators 1.1. a, P()'+(pinned?', x, () is red':'')+'.',
   'Axiom 1.2. P(a).',
   'Theorem 1.3. '+(pinned?'If x is red then':'For any x, we have')+' P(a).',
   'Proof. Suppose x is red. Conclude as in Axiom 1.2. QED.',
   '# Commentary about red.'
 ].join('\n');
 const files=new DataTransfer(),upload=q('#upload');
 const settings={writer:'leo',enabled:true,entries:[],renderAll:pinned,logicConvention:pinned?3:0};
 files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+source],pinned?'Pinned.ada':'Plain.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>q('.nbHit[data-line="6"]')&&q('.nbProofStart'),30000);
 q('.nbHit[data-line="5"]').scrollIntoView({block:'center'});await wait(80);
 assert(raw()===source,'Upload changed the proof');
 return source
}

// A real menu press moves focus unless the Notebook cancels mousedown.
function mouse(selector){
 const control=q(selector);
 assert(control?.getClientRects().length&&!control.disabled,'Unavailable control '+selector);
 const init={bubbles:true,cancelable:true,detail:1,button:0,pointerType:'mouse',isPrimary:true};
 const press={...init,buttons:1};
 if(control.dispatchEvent(new PointerEvent('pointerdown',press))&&
    control.dispatchEvent(new MouseEvent('mousedown',press)))control.focus({preventScroll:true});
 control.dispatchEvent(new PointerEvent('pointerup',init));
 control.dispatchEvent(new MouseEvent('mouseup',init));
 control.dispatchEvent(new MouseEvent('click',init))
}
async function toggle(on){
 mouse('#viewMenu');await wait(100);
 const selector='#viewMenuPanel #leoNotebookInk',control=q(selector);
 assert(control?.getAttribute('role')==='switch','Missing Leo switch under View');
 assert(control.getAttribute('aria-checked')===String(!on),'Unexpected initial switch state');
 mouse(selector);await wait(100);
 assert(control.getAttribute('aria-checked')===String(on),'Switch did not change');
 if(!q('#viewMenuPanel').hidden)mouse('#viewMenu');
 await wait(80)
}

// Typesetting can combine "is red" in a single SVG run, or split the
// phrase into several runs. Inspect the effective fill of each letter.
const black='rgb(0, 0, 0)',green='rgb(6, 112, 79)',pink='rgb(176, 16, 99)',orange='rgb(188, 80, 0)';
function ink(group){
 let text='';
 const fills=[],walker=document.createTreeWalker(group,NodeFilter.SHOW_TEXT);
 for(let n;n=walker.nextNode();){
   if(!n.parentElement.closest('text'))continue;
   const part=n.textContent.replace(/\s/g,'');
   text+=part;
   fills.push(...Array(part.length).fill(getComputedStyle(n.parentElement).fill))
 }
 return {text,fills}
}
async function check(on,pinned,word='red',stop='.'){
 const phrase='Supposexis'+word+stop,status=on?(pinned?'pinned':'plain'):'off';
 let details;
 for(let n=0;n<80;n++){
   const groups=all('.nbPaper>svg>g');
   const proof=groups.find(g=>g.textContent.replace(/\s/g,'').includes(phrase));
   const comment=groups.find(g=>g.textContent.replace(/\s/g,'').includes('Commentaryaboutred.'));
   if(proof&&comment){
     const {text,fills}=ink(proof),start=text.indexOf(phrase);
     const expected=['Suppose', 'x', 'is'+word].flatMap((s,i)=>
       Array(s.length).fill(on?[green,pink,pinned?pink:orange][i]:black));
     const actual=fills.slice(start,start+expected.length);
     details=JSON.stringify({text,actual,expected});
     if(start>=0&&actual.length===expected.length&&actual.every((c,i)=>c===expected[i])){
       assert(ink(comment).fills.every(c=>c===black),'Coloured the commentary');
       return
     }
   }
   await wait(50)
 }
 throw Error('Wrong Notebook ink for '+phrase+' ('+status+') '+(details||'Missing proof or commentary'))
}
function caret(at){
 const sel=getSelection();
 assert(document.activeElement===field()&&sel.isCollapsed&&sel.focusNode===field().firstChild&&sel.focusOffset===at,
   'Lost the Notebook caret at '+at+' in '+field()?.textContent)
}

for(const pinned of [false,true]){
 const source=await open(pinned);
 await check(false,pinned);
 q('.nbHit[data-line="5"]').click();await until(()=>field()?.dataset.line==='5');
 const at=field().textContent.indexOf('red.')+3;
 assert(at>2,'Cannot locate the assumption');
 getSelection().collapse(field().firstChild,at);await wait(80);
 await toggle(true);
 await check(true,pinned);
 caret(at);
 assert(raw()===source,'Showing the reading changed the manuscript');
 // Extend the predicate in place. This breaks the exact pin, so the
 // existing "is" and the newly typed letters must both turn orange.
 assert(document.execCommand('insertText',false,'der'),'Cannot edit in the middle of the proof');
 await check(true,false,'redder');
 caret(at+3);
 const edited=source.replace('Suppose x is red.','Suppose x is redder.');
 assert(raw()===edited&&idle(),'Live recognition changed the text or started checking');
 getSelection().setBaseAndExtent(field().firstChild,at-3,field().firstChild,at+3);
 await wait(80);
 await toggle(false);
 await check(false,false,'redder');
 assert(document.activeElement===field()&&getSelection().toString()==='redder','Hiding the reading lost the selection');
 assert(raw()===edited,'Hiding the reading changed the manuscript');
 if(!pinned){
   // Delete the tail and read before the full stop is typed. No other
   // sentence, editor blur, or verification should be needed.
   const s=field().textContent;
   getSelection().setBaseAndExtent(field().firstChild,s.indexOf('redder'),field().firstChild,s.indexOf(' QED.'));
   await toggle(true);
   assert(document.execCommand('insertText',false,'blue'),'Cannot edit the unfinished proof');
   await check(true,false,'blue','');
   assert(raw().includes('Suppose x is blue QED.')&&idle(),'An unfinished sentence changed');
   await toggle(false)
 }
}
// A word that is part of the proposition is mathematical ink, even
// though the source tokenizer also knows its role as a logical operator.
const mode=q('#languageMode'),upload=q('#upload'),files=new DataTransfer();
const source=['Theory 1 (Ink).','Formulators 1.1. x, y, X(), Y().',
 'Theorem 1.2. If X(x) or Y(y) then X(x) or Y(y).',
 'Proof. Suppose X(x) or Y(y). Then X(x) or Y(y). QED.'].join('\n');
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"renderAll":true,"entries":[]}\n'+source],'Ink.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbProofStart')&&q('.nbHit[data-line="4"]'));
q('.nbHit[data-line="4"]').click();await until(()=>field()?.dataset.line==='4');
await toggle(true);
const para=()=>all('.nbPaper>svg>g').find(g=>g.textContent.replace(/\s/g,'').includes('SupposeX(x)orY(y)'));
await until(()=>para()&&ink(para()).fills.includes(green));
const printed=ink(para());
for(const lead of ['Suppose','Then']){
 const formula='X(x)orY(y)',start=printed.text.indexOf(lead+formula);
 assert(start>=0&&printed.fills.slice(start,start+lead.length).every(c=>c===green),lead+' lost instruction colour');
 const at=start+lead.length;
 assert(printed.fills.slice(at,at+formula.length).every(c=>c===pink),'Split expression colour after '+lead)
}
const mark=q('.nbProofStart');mark.scrollIntoView({block:'center'});await wait(80);
const rect=mark.getBoundingClientRect(),clientX=rect.left+rect.width/2,clientY=rect.top+rect.height/2;
document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',{clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
const user='.leoFitchDialog[open] .fitchStep[data-origin=user] .leoReading ';
const matches=word=>all(user+'span').filter(n=>n.textContent===word);
await until(()=>matches('or').length===2,12000);
assert(matches('or').every(n=>getComputedStyle(n).color===pink),'Fitch treated or as an instruction');
for(const lead of ['Suppose','Then'])assert(getComputedStyle(matches(lead)[0]).color===green,lead+' lost Fitch instruction colour');
assert(raw()===source,'Colouring changed the disjunction');
return {defaultOff:true,live:true,pinned:true,typeset:true,commentary:true,selection:true,notebookOr:true,fitchOr:true}
