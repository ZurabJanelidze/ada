// Run with tools/preview_test.py. No proof search or automatic rechecking.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const field=()=>q('.nbType'),focused=i=>Number(field()?.dataset.line)===i&&document.activeElement===field();
const margin=i=>q('.nbRight[data-line="'+i+'"] .nbVerdict');
const notes=()=>all('.nbVerdict,.nbWarning').map(el=>el.title).join(' / ');
function set(id,value){
 const picker=q('#'+id);picker.value=value;
 for(const event of ['input','change'])picker.dispatchEvent(new Event(event,{bubbles:true}))
}
for(const id of ['autoRecheck','insertSteps','nbSuggest'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
set('limit','0');
set('proofKernel','63');
assert(q('#proofKernel').value==='63','Missing kernel 63');
const inner='[[[]]:[[]]]',outer='[:'+inner+']';
const proof='\\+ Assume [[]]. Conclude [[]]. \\- This proves '+inner+'.';
async function load(name,body){
 const file='Theory 1 ('+name+').\nArgument 1.1 (Nested).\nProof. '+body+' QED.';
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+file],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 set('languageMode','notebook');
 await until(()=>source()===file&&margin(2)?.textContent==='Confirm')
}
async function check(expected){
 const before=source();
 await until(()=>idle()&&margin(2)?.textContent==='Confirm');
 margin(2).click();
 await until(()=>idle()&&['confirmed','invalid'].includes(margin(2)?.dataset.state),30000);
 assert(margin(2).dataset.state===expected,source()+' '+notes());
 assert(source()===before,'Confirm changed the manuscript')
}
async function state(expect,format='Raw'){
 q('#nbWrite').click();await until(()=>focused(4));
 assert(document.execCommand('insertText',false,'Theorem.'),'Lost heading');
 await until(()=>margin(4)?.textContent==='State');
 margin(4).click();
 for(const choice of ['(Nested)',format])all('#pop:not([hidden]) button').find(b=>b.textContent.includes(choice)).click();
 await until(()=>idle()&&view.state.doc.lines===5,30000);
 assert(view.state.doc.line(4).text==='Theorem 1.2. '+expect+'.','Wrong statement '+source());
 assert(source().endsWith('Proof of Theorem 1.2 by Argument 1.1.'),'Lost link');
 await until(()=>idle()&&margin(4)?.dataset.state==='confirmed',15000)
}
await load('Truth','Assume nothing. Conclude nothing.');
await check('confirmed');await state('[:]');
await load('In words','Assume nothing. Conclude nothing.');
await check('confirmed');await state('Truth','Leo');
await load('No outputs','Assume [][]. Conclude nothing.');
await check('confirmed');await state('[[][]:]');
await load('No assumptions','Conclude nothing.');
await check('confirmed');
await load('No stale result','Assume nothing. '+proof+' \\+ Conclude nothing. \\-');
await check('confirmed');await state('[:]');
await load('Direct',proof);
await check('confirmed');await state(inner);
await load('Empty block','Assume nothing. '+proof);
await check('confirmed');await state(outer);
await load('One open slot','Assume []. '+proof);
await check('confirmed');await state('[[]:'+inner+']');
await load('Direct subargument','\\+ '+proof+' \\- This proves '+inner+'.');
await check('confirmed');await state(inner);
await load('Discharged subargument','\\+ Assume nothing. '+proof+' \\- This proves '+outer+'.');
await check('confirmed');await state(outer);
await load('No extra implication','\\+ '+proof+' \\- This proves '+outer+'.');
await check('invalid');
await load('Two empty blocks','Assume nothing. \\+ Assume nothing. '+proof+' \\- This proves '+outer+'.');
await check('confirmed');await state('[:'+outer+']');
await load('Leo wording','Assume nothing. '+proof);
await check('confirmed');await state('We have ((()) implies (()))','Leo');
set('proofKernel','62');
await load('Earlier kernel',proof);
await check('confirmed');await state(outer);
assert(q('#limit').value==='0','Unexpected search');
return {direct:inner,empty:outer,slot:'[[]:'+inner+']',v62:outer,search:false};
