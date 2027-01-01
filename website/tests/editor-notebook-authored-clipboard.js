// Run with tools/preview_test.py. Enter by pointer so the editable buffer
// contains Leo's paraphrases, unlike a programmatic click on the line.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=['Theory 1 (Clipboard).','# Intro.',
 'Theorem 1.1. P(x) ∨ Q(x).',
 'Assume P(z) ∨ Q(z). Conclude R(z) or S(z). QED.',
 'Theorem 1.2. P(x) ⇔ Q(x).',
 'Theorem 1.3. ∀(x)(∃(y)(P(x) ⇒ Q(y))).'];
const settings={writer:'leo',enabled:true,entries:[],renderAll:true};
const upload=q('#upload'),transfer=new DataTransfer(),source=lines.join('\n');
transfer.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+source],'Clipboard.ada',{type:'text/plain'}));
upload.files=transfer.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode'),hit=n=>q('.nbHit[data-line="'+n+'"]'),field=()=>q('.nbType');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>hit(6),30000);
async function focus(n){
 hit(n).scrollIntoView({block:'center'});await wait(60);
 const box=hit(n).getBoundingClientRect();
 for(const type of ['pointerdown','pointerup','click'])
   hit(n).dispatchEvent(new PointerEvent(type,{clientX:box.left+18,clientY:box.top+box.height/2,
     button:0,buttons:type==='pointerdown'?1:0,pointerType:'mouse',isPrimary:true,detail:1,bubbles:true,cancelable:true}));
 await until(()=>field()?.dataset.line===String(n))
}
function select(a=0,b=field().textContent.length){
 getSelection().setBaseAndExtent(field().firstChild,a,field().firstChild,b)
}
function clipboard(type='copy',value=''){
 const clipboardData=new DataTransfer();
 if(value)clipboardData.setData('text/plain',value);
 assert(!field().dispatchEvent(new ClipboardEvent(type,{clipboardData,cancelable:true,bubbles:true})),'Missing '+type);
 return clipboardData.getData('text/plain')
}
await focus(3);
const at=field().textContent.indexOf(' or ')+1;
assert(at>0,'Missing paraphrase '+field().textContent);
select(at+2,at);assert(clipboard()==='or','Lost the displayed disjunction');
select(at,at+1);assert(clipboard()==='o','Expanded a partial selection');
select();assert(clipboard()==='Theorem 1. P(x) or Q(x).','Changed the printed statement '+clipboard());
await focus(4);
const proof=field().textContent;
assert(proof.includes('Suppose that')&&proof.includes('Thus'),'Missing proof paraphrases '+proof);
select(proof.indexOf('Suppose'),proof.indexOf(' QED.'));
assert(clipboard()==='Proof. ■ Suppose that P(z) or Q(z). Thus R(z) or S(z). □','Changed the proof wording '+clipboard());
const literal=proof.lastIndexOf('or');
select(literal,literal+2);assert(clipboard()==='or','Replaced a literal word with a symbol');
await focus(6);select();
const quantified='Theorem 3. For every x, there exists y such that if P(x), then Q(y).';
assert(clipboard()===quantified,'Lost the quantifiers '+clipboard());
assert(view.state.doc.toString()===source,'Copy changed the manuscript');
await focus(5);
select(0,0);
for(const key of ['ArrowDown','End'])
 field().dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey:true,cancelable:true,bubbles:true}));
assert(clipboard()==='Theorem 2. P(x) iff Q(x).\n'+quantified,'Wrong multiline selection '+clipboard());
field().dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',cancelable:true,bubbles:true}));
const iff=field().textContent.indexOf('iff');
assert(iff>0,'Missing equivalence');
select(iff,iff+3);
const symbol=clipboard('cut');
assert(symbol==='iff','Cut lost the displayed equivalence');
clipboard('paste',symbol);
await focus(3);
assert(view.state.doc.toString()===source,'Paste changed the manuscript '+view.state.doc.toString());
await focus(4);
// Copy from the live input before the deferred manuscript write.
let pos=field().textContent.indexOf('S(z).')+4;
const start=pos,typed=' ∧ T(z)';
for(const data of typed){
 field().firstChild.insertData(pos++,data);
 select(pos,pos);
 field().dispatchEvent(new InputEvent('input',{inputType:'insertText',data,bubbles:true}))
}
select(start,pos);
assert(clipboard()===typed,'Lost unsaved input '+clipboard());
return {symbol:true,literal:true,partial:true,proof:true,quantifiers:true,cutPaste:true,multiline:true,typing:true}
