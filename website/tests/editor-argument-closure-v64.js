// Run with tools/preview_test.py on public/editor/index.html?new=1.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),60000);
for(const id of ['autoRecheck','insertSteps','nbSuggest'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const picker=q('#proofKernel');picker.value='64';picker.dispatchEvent(new Event('change'));
assert(picker.value==='64','Missing kernel 64');
const mode=q('#languageMode'),upload=q('#upload'),files=new DataTransfer();
const settings='// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n';
const doc=['Theory 1 (Closure).',
 'Argument 1.1.','Proof. Assume [[]]. Conclude [[]]. QED.',
 'Theorem 1.2. [[[]]:[[]]].','Proof of Theorem 1.2 is given by Argument 1.1.',
 'Argument 1.3.',
 'Proof. Assume [[]]. By Argument 1.1, [[[]]:[[]]]. Conclude as in Theorem 1.2. Conclude [[]] by applying Argument 1.1. QED.',
 'Argument 1.4.','Proof. Assume nothing. Conclude nothing. QED.',
 'Argument 1.5.',
 'Proof. Conclude nothing by citation. By closure, [:]. Conclude [:] by citation. '+
 '\\+ Assume nothing. Conclude [:] by Argument 1.4. \\- By closure, [:[:]]. QED.'
].join('\n');
files.items.add(new File([settings+doc],'Closure.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const limit=q('#limit');limit.value='0';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
q('#run').click();await until(idle,30000);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>all('.nbPaper .nbProofStart').length===4);
const marks=all('.nbVerdict');
assert(marks.length===5&&marks.every(m=>m.dataset.state==='confirmed'),
 'Expected four confirmed arguments and one theorem. '+marks.map(m=>m.title).join(' / '));
const dialog='.leoFitchDialog[open]',page=()=>q(dialog+' .fitchPage');
const text=selector=>all(dialog+' .fitchStep '+selector).filter(n=>n.getClientRects().length)
 .map(n=>n.textContent.trim()).join(' ');
async function inspect(index){
 const mark=all('.nbPaper .nbProofStart')[index];
 mark.scrollIntoView({block:'center',inline:'nearest'});await wait(50);
 const r=mark.getBoundingClientRect(),clientX=r.left+r.width/2,clientY=r.top+r.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
   {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 await until(()=>page()?.querySelector('.fitchReasonToggle'));
 page().querySelector('.fitchReasonToggle').click();
 await until(()=>text('.fitchReasonText'));
 return text('.fitchReasonText')
}
async function close(){
 q(dialog+' .leoFitchClose').click();
 await until(()=>!q(dialog))
}
async function rules(){
 const rows=all(dialog+' .fitchStep[data-origin="user"]');
 for(const row of rows)row.open=true;
 await until(()=>rows.every(r=>r.querySelector('.fitchRule')));
 return rows.map(r=>r.querySelector('.fitchRule').textContent)
}
async function native(){
 page().querySelector('[data-language="ada"]').click();
 await until(()=>text('.fitchCode'));
 return text('.fitchCode')
}
// The theorem and its proof give identical statements. A reference to
// either one must still use the rule selected by the author.
const first=await inspect(1),names=await rules();
assert(names.includes('Citation')&&names.includes('Closure')&&names.includes('Closure and application'),
 'Missing distinct Fitch rules '+names);
assert(/Restates the result from Theorem (?:1\.)?2\./.test(first)&&
 /Closure of Argument (?:1\.)?1\./.test(first)&&/Closure of Argument (?:1\.)?1 followed by application/.test(first),
 'Wrong sources in the Fitch explanation '+first);
const ada=await native();
assert(ada.includes('Restate')&&ada.includes('Closure of Argument 1.1')&&
 ada.includes('Closure of Argument 1.1 followed by application'),'Wrong native reading '+ada);
await close();
const second=await inspect(2);
assert(second.includes('Citation of the empty statement')&&(await rules()).includes('Citation'),
 'An unqualified empty conclusion should be citation '+second);
await close();
const third=await inspect(3),reasons=await rules();
assert(/Closure of Argument (?:1\.)?4\./.test(third)&&third.includes('Citation of the empty statement')&&
 third.includes('Closure of the subargument beginning at Assumption 1.')&&reasons.filter(r=>r==='Citation').length===2,'Explicit reasons were lost '+third+' / '+reasons);
const zero=await native();
assert(zero.includes('Citation of the empty statement')&&zero.includes('Closure of Argument 1.4')&&
 zero.includes('Closure of the subargument beginning at Assumption 1'),
 'Wrong native reading of the explicit reasons '+zero);
await close();
assert(view.state.doc.toString()===doc&&limit.value==='0','Fitch changed the proof or search budget');
return {closure:true,localClosure:true,application:true,theoremCitation:true,emptyCitation:true,explicitReasons:true}
