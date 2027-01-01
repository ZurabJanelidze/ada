// Run with tools/preview_test.py. Enter each paragraph by pointer so that
// the Notebook is editing Leo's visible reading.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=['Theory 1 (Reading).','# Section (A first proof):',
 'Formulators 1.1. [Dan].','Formulators 1.2. [Kate].','Formulators 1.3. [[] is a cat].',
 'Formulators 1.4. [[] feeds []].','Formulators 1.5. [A].','Formulators 1.6. [B].',
 '# First\u200a- Dan is a cat.\u200a- Kate feeds Dan.',
 'Theorem 1.7. Dan is a cat ⇒ Dan is a cat.',
 'Proof. Assume Dan is a cat. Conclude that Dan is a cat by citation. QED.',
 '# Afterwards.',
 'Argument 1.8.',
 'Proof. \\+ Assume nothing. Conclude [:] by citation. \\- This proves [:[:]] by closure. QED.',
 '# Finish. We write “Kate feeds {{t}}”.',
 'Theorem 1.9. (Dan is a cat) ⇒ (Dan is a cat).',
 '# The conclusion reads\u200a\u2003\u2003[[Dan] is a cat][[Dan] meows at [Kate]].\u200aWe use {{[[] meows at []]}}.',
 '# From {{[:]}} we get\u200a\u2003\u2003[:]\u200a\u2003\u2003[:[:]].\u200aWe write {{P ∧ Q}}. Literal <b> & text.'];
const settings={writer:'leo',enabled:true,renderAll:true,entries:[],logicConvention:3,numberSections:true,nestItemNumbers:true};
const source=lines.join('\n'),upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+source],'Copy.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode'),hit=n=>q('.nbHit[data-line="'+n+'"]'),field=()=>q('.nbType');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>hit(18)||q('.nbNotice'),30000);
assert(hit(18),q('.nbNotice')?.textContent);
hit(10).scrollIntoView({block:'center'});await wait(100);
async function focus(n){
 const box=hit(n).getBoundingClientRect();
 const point={clientX:box.left+18,clientY:box.top+5};
 pointer('pointerdown',point,hit(n));pointer('pointerup',point,hit(n));
 await until(()=>field()?.dataset.line===String(n));
 return field().textContent
}
function select(a=0,b=field().textContent.length){
 getSelection().setBaseAndExtent(field().firstChild,a,field().firstChild,b)
}
function copyData(){
 const clipboardData=new DataTransfer();
 assert(!field().dispatchEvent(new ClipboardEvent('copy',{clipboardData,cancelable:true,bubbles:true})),'Missing copy handler');
 return clipboardData
}
const copy=()=>copyData().getData('text/plain');
const list='First\n• Dan is a cat.\n• Kate feeds Dan.';
const body='If Dan is a cat, then Dan is a cat.',theorem='Theorem 1.7. '+body;
const proof='Proof. ■ Assume Dan is a cat. Conclude that Dan is a cat by citation. □';
const nested='Proof. ■ ▪ Assume nothing. Conclude [:] by citation. ▫ This proves [:[:]] by closure. □';
const ink=all('.nbPaper>svg>g text').map(node=>node.textContent).join('').replace(/\s/g,'');
assert(ink.includes(theorem.replace(/\s/g,'')),'The theorem did not render as prose '+ink);
assert((ink.match(/[•∙]/g)||[]).length===2,'Missing printed bullets');
assert(all('.nbProofLabel').length===2&&all('.nbProofStart').length===2&&all('.nbProofSquare').length===2&&
 q('.nbDepthOpen')&&q('.nbDepthClose'),'Missing proof glyphs');
const failures=[];
function check(label,expected){
 const actual=copy();
 if(actual!==expected)failures.push(label+' copied '+JSON.stringify(actual)+' instead of '+JSON.stringify(expected))
}
const visible=await focus(10);
assert(visible===theorem,'Expected Leo’s prose in the selection '+visible);
select(visible.length,visible.indexOf('If'));check('Backwards implication',body);
select();check('Theorem',theorem);
await focus(9);select();check('List',list);
const steps=await focus(11);select();check('Proof',proof);
select(steps.indexOf('Assume'),steps.indexOf('Assume')+6);check('First word','Assume');
select(steps.indexOf(' QED.'),steps.indexOf('Assume'));check('Protected boundaries',proof);
await focus(14);select();check('Subargument',nested);
await focus(15);select();check('Inline formula','Finish. We write “Kate feeds t”.');
await focus(16);select();check('Parenthesised source','Theorem 1.9. '+body);
await focus(17);select();
check('Display with continuation','The conclusion reads\n[[Dan] is a cat][[Dan] meows at [Kate]].\nWe use [[] meows at []].');
await focus(18);select();
const data=copyData(),html=document.createElement('div');
const expected='From [:] we get\n[:]\n[:[:]].\nWe write P ∧ Q. Literal <b> & text.';
assert(data.getData('text/plain')===expected,'Formatting leaked into plain text '+data.getData('text/plain'));
html.innerHTML=data.getData('text/html');
assert(!html.querySelector('b')&&[...html.children].map(n=>n.textContent).join('\n')===expected,
 'HTML changed the text '+html.innerHTML);
assert([...html.children].map(n=>n.style.textAlign).join(',')===',center,center,','Wrong display alignment');
assert(!data.types.some(type=>/\{\{|\}\}|\\$|&#x9;|\t/m.test(data.getData(type))),'Unexpected clipboard markup');
// Drag by the first and last printed words. This crosses the entire proof,
// including the protected squares outside the editable part of the line.
function at(word,index){
 const node=all('.nbPaper>svg>g text').find(n=>n.textContent===word);
 assert(node,'Missing word '+word);
 const point=node.getStartPositionOfChar(index).matrixTransform(node.getScreenCTM());
 return {clientX:point.x+.5,clientY:point.y-5}
}
function pointer(type,point,target=document.elementFromPoint(point.clientX,point.clientY)){
 target.dispatchEvent(new PointerEvent(type,{...point,button:0,buttons:type==='pointerup'?0:1,detail:1,
   pointerType:'mouse',isPrimary:true,bubbles:true,cancelable:true}))
}
for(const reverse of [false,true]){
 const a=at('First',0),b=at('Afterwards.',5);
 pointer('pointerdown',reverse?b:a);
 pointer('pointermove',reverse?a:b);
 pointer('pointerup',reverse?a:b);
 await wait(60);
 assert(all('.nbSelection').length>=4,'Incomplete cross-paragraph selection');
 check(reverse?'Reverse drag':'Forward drag',[list,theorem,proof,'After'].join('\n'))
}
assert(view.state.doc.toString()===source,'Copy changed the manuscript');
assert(!failures.length,failures.join('\n'));
return {theorem:true,bullets:true,proof:true,subargument:true,forward:true,reverse:true}
