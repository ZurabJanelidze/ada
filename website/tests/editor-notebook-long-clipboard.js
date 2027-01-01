// Run with tools/preview_test.py. Long proofs can shorten Assumption to
// A. on several different lines. Both old and newly typed openings must
// copy identically, even near the middle of the paragraph.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const phrase='Let p, q, P(), Q() be arbitrary and assume the Law of Excluded Middle.';
const legacy='Let p, q, P(), Q() be such that Law of Excluded Middle.';
const proof=Array.from({length:15},(_,i)=>{
 const ref='[1.1.'+(i*3+2)+']';
 return '\\+ '+ref+' '+(i%2?legacy:phrase)+' Conclude by '+ref+': Law of Excluded Middle. \\- Conclude by citation. '
}).join('');
const lines=['Theory 1 (Clipboard).','# Section (Examples):','Theorem 1.1. [:].','Assume Dan. '+proof+'QED.','# Done.'];

const settings={writer:'leo',enabled:true,renderAll:true,entries:[],logicConvention:3,numberSections:true,nestItemNumbers:true};
const source=lines.join('\n'),upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+source],'Copy.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode'),hit=n=>q('.nbHit[data-line="'+n+'"]'),field=()=>q('.nbType');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>hit(5)||q('.nbNotice'),30000);
assert(hit(5),q('.nbNotice')?.textContent);
hit(4).scrollIntoView({block:'center'});await wait(100);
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
function pointer(type,point,target=document.elementFromPoint(point.clientX,point.clientY)){
 target.dispatchEvent(new PointerEvent(type,{...point,button:0,buttons:type==='pointerup'?0:1,detail:1,
   pointerType:'mouse',isPrimary:true,bubbles:true,cancelable:true}))
}


const reading=await focus(4);
select();
const clipboard=copy();
assert(/\((A\.|Assump\.)/.test(clipboard),'Fixture did not abbreviate a label');
assert(reading.split(phrase).length===16,'Fixture did not contain 15 phrases');
assert(clipboard.split(phrase).length===16,'Spacing changed in abbreviated proof '+clipboard.slice(0,310));
assert(!/  |Lawof|Letp/.test(clipboard),'Extra or missing inter-word space '+clipboard.slice(0,310));
const at=reading.indexOf(phrase,Math.floor(reading.length/2));
assert(at>=0,'No opening in the latter half of the proof');
select(at+phrase.length,at);
assert(copy()===phrase,'Wrong backwards selection '+copy());
select(at+4,at+17);
assert(copy()===phrase.slice(4,17),'Wrong variable list '+copy());
assert(view.state.doc.toString()===source,'Copy changed the source');
return {abbreviatedProof:true,sentences:15,backwards:true,partial:true};
