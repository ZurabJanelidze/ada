// Run with tools/preview_test.py against the built editor. Both inner
// openings and the innermost close share one line. The second proof has
// its own QED line whose square is printed beside the preceding sentence.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),upload=q('#upload'),files=new DataTransfer();
const settings={writer:'leo',enabled:true,entries:[]};
const lines=[
 'Theory 1 (Inspect arguments).',
 'Formulators 1.1. a, P(), Q(), R(), S().',
 'Theorem 1.2. If P(a) then P(a).',
 'Proof. Assume P(a).',
 '# Keep the two conditions separate.',
 '\\subproof Suppose Q(a). \\+ Suppose R(a). Conclude R(a). \\-',
 'Conclude Q(a). \\qed',
 'Then P(a). QED.',
 'Theorem 1.3. If R(a) then S(a).',
 'Proof. Assume R(a). Conclude S(a).',
 'QED.',
 'Theorem 1.4. For any x, X() if X(x) then X(x).',
 'Proof. Assume we are given X(x). Conclude X(x). QED.'
];
const original=lines.join('\n');
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+original],'Inspect.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const limit=q('#limit');limit.value='4';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const squares=kind=>all('.nbPaper .nb'+kind);
const dialog='.leoFitchDialog[open]',page=dialog+' .fitchPage';
const visible=()=>squares('ProofStart').length===3&&squares('ProofSquare').length===3&&
 squares('DepthOpen').length===2&&squares('DepthClose').length===2;
await until(()=>visible()||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.textContent);

async function doubleClick(kind,index){
 const mark=squares(kind)[index],name=kind+' '+index;
 mark.scrollIntoView({block:'center',inline:'nearest'});await wait(50);
 const rect=mark.getBoundingClientRect(),clientX=rect.left+rect.width/2,clientY=rect.top+rect.height/2;
 // Exercise the hit area on top of the SVG. A single click must keep
 // the paragraph editable. Dispatch the second click at the same spot.
 const emit=(type,detail)=>{
   const node=document.elementFromPoint(clientX,clientY);
   assert(node?.closest('.nbPaper'),'Missed the paper at '+name+' on '+type);
   node.dispatchEvent(new PointerEvent(type,{clientX,clientY,detail,pointerType:'mouse',isPrimary:true,
     button:0,buttons:type==='pointerdown'?1:0,bubbles:true,cancelable:true}))
 };
 for(const detail of [1,2]){
   for(const type of ['pointerdown','pointerup','click'])emit(type,detail);
   if(detail===1)assert(!q(dialog),'Single click opened Fitch at '+name)
 }
 if(!q(dialog))emit('dblclick',2);
 await wait(40)
}
function entries(root){
 return [...root.querySelectorAll('.fitchStep')].map(step=>({
   step,text:step.querySelector('.fitchSentence').textContent.replace(/\s+/g,' ').trim(),
   state:step.querySelector('.fitchLineStatus')?.dataset.state
 }))
}
async function inspect(kind,index){
 await doubleClick(kind,index);
 assert(all(page).length===1&&mode.value==='notebook'&&!q('#expressionTreeDialog[open]'),
   'Expected one Notebook Fitch view for '+kind+' '+index);
 return entries(q(page))
}
async function close(){
 q(dialog+' .leoFitchClose').click();
 // Wait for the close handler to remove the dialog and restore the caret.
 await until(()=>!q('.leoFitchDialog')&&visible());
 assert(view.state.doc.toString()===original&&mode.value==='notebook','Inspecting a proof edited the manuscript or changed modes')
}
const outer=['Assume P(a).','Suppose Q(a).','Suppose R(a).','Conclude R(a).','Conclude Q(a).','Then P(a).'];
const middle=outer.slice(1,-1),inner=middle.slice(1,-1),bad=['Assume R(a).','Conclude S(a).'];
const implicit=['Assume we are given X(x).','Conclude X(x).'];
function check(rows,expected,states){
 const actual=rows.filter(r=>r.step.dataset.origin==='user'&&/^(?:Assume|Suppose|Conclude|Then) /.test(r.text));
 assert(actual.map(r=>r.text).join('|')===expected.join('|'),'Wrong Fitch scope '+rows.map(r=>r.text).join('|'));
 for(const [i,r] of actual.entries()){
   const want=Array.isArray(states)?states[i]:states;
   assert(r.state===want,r.text+' expected '+want+' but got '+r.state)
 }
}
// Keep the written request white. The inferred inputs and the derivation
// that ADA supplied for "Then P(a)." are separate gray rows.
function origins(rows,scope){
 const extra=rows.filter(r=>r.step.dataset.origin==='ada');
 const searched=rows.filter(r=>r.step.dataset.origin==='search');
 assert(extra.length===(scope===implicit?1:0),'Unexpected inferred steps '+extra.map(r=>r.text));
 if(scope===outer){
   assert(searched.length&&searched.some(r=>r.text.includes('P(a)'))&&
     searched.every(r=>r.state==='confirmed'&&r.step.getClientRects().length),
     'Missing visible derivation for Then P(a). '+searched.map(r=>r.text))
 }else assert(!searched.length,'Search details leaked into a different scope');
 if(scope===implicit){
   const row=extra[0];
   assert(/\bx\b/.test(row.text)&&/\bX\(\)/.test(row.text)&&rows.indexOf(row)<rows.findIndex(r=>r.text===scope[0]),
     'Missing implicit inputs before the original assumption '+row.text);
   assert(row.state==='confirmed','Implicit inputs did not inherit the verified status')
 }
 for(const {step,text} of rows.filter(r=>scope.includes(r.text)||extra.includes(r)||searched.includes(r))){
   const origin=step.dataset.origin;
   if(scope.includes(text))assert(origin==='user','Wrong origin for '+text+' '+origin);
   let node=step.querySelector('.fitchSentence'),color=getComputedStyle(node).backgroundColor;
   while(color==='rgba(0, 0, 0, 0)'&&node.parentElement){
     node=node.parentElement;color=getComputedStyle(node).backgroundColor
   }
   const rgb=color.match(/\d+/g).slice(0,3).map(Number);
   const gray=Math.min(...rgb)>0&&Math.max(...rgb)<255&&Math.max(...rgb)-Math.min(...rgb)<12;
   assert(origin==='user'?rgb.every(c=>c===255):gray,'Wrong background for '+text+' '+color)
 }
}
const unchecked=await inspect('ProofStart',0);
check(unchecked,outer,'pending');
assert(unchecked.some(r=>r.text.includes('Keep the two conditions')&&r.state==='note'),'Comment treated as a deduction');
await close();
// Recheck all should update every proof directly after closing Fitch.
q('#run').click();
await until(()=>idle()&&all('.nbVerdict[data-state="confirmed"]').length===2&&q('.nbVerdict[data-state="invalid"]')&&visible(),30000);

for(const [kind,index,scope] of [
 ['ProofStart',0,outer],['DepthOpen',0,middle],['DepthOpen',1,inner],['ProofStart',1,bad],['ProofStart',2,implicit]
]){
 const rows=await inspect(kind,index);
 check(rows,scope,scope===bad?['confirmed','invalid']:'confirmed');
 origins(rows,scope);
 if(scope===inner||scope===bad){
   const deduction=rows.find(r=>r.text===scope[1]).step;
   deduction.querySelector('summary').click();
   await until(()=>deduction.open&&deduction.querySelector('.fitchRule'));
   const why=deduction.querySelector('.fitchExplanation')?.textContent;
   if(scope===bad)assert(deduction.querySelector('.fitchRule.invalid')&&why,'Missing error on the failed deduction');
   else{
     assert(why?.includes('Assumption 3'),'Lost original numbering or justification '+why);
     deduction.querySelector('.fitchSourceButton').click();
     assert(deduction.querySelector('.fitchSource:not([hidden]) code')?.textContent,'Missing checked expression')
   }
 }
 await close()
}
// Closing squares are not shortcuts for the corresponding arguments.
for(const kind of ['DepthClose','ProofSquare']){
 await doubleClick(kind,0);
 assert(!q(dialog),'A hollow square opened an argument');
 q('#expressionTreeDialog[open]')?.close()
}
mode.value='source';mode.dispatchEvent(new Event('change'));
await until(()=>all('.fitchButton').length===3);
for(const button of all('.fitchButton'))if(button.getAttribute('aria-expanded')==='false')button.click();
await until(()=>all('#editor .fitchPage').length===3);
const panels=all('#editor .fitchPage');
origins(entries(panels[0]),outer);
origins(entries(panels[2]),implicit);
assert(view.state.doc.toString()===original,'Switching to Source changed the manuscript');

// The two physical lines of a deduction have one checker address. The
// continuation must not erase either a failed check or a later success.
const wrong='[[[[]]:[[[]]]][[]]:[[]]]',correct='[[[[]]:[[[]]]][[]]:[[[]]]]';
const argument=end=>[
 'Theory 1 (Split conclusion).','Argument 1.1.',
 'Proof. \\+ Assume [[[]]:[[[]]]] and [[]]. Then [[[]]]. \\- This proves',
 '  '+end+'. QED.'
].join('\n');
const split=new DataTransfer();
split.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+argument(wrong)],'Split.ada',{type:'text/plain'}));
upload.files=split.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const margin=()=>q('.nbRight[data-line="2"] .nbVerdict');
async function checkSplit(end,state){
 await until(()=>idle()&&margin()?.textContent==='Confirm');
 margin().click();
 await until(()=>idle()&&margin()?.dataset.state===state,30000);
 const rows=await inspect('ProofStart',0);
 const parts=rows.filter(r=>r.text==='This proves'||r.text===end+'.');
 assert(parts.length===2&&parts.every(r=>r.state===state),'Wrong split conclusion status '+rows.map(r=>r.text+' '+r.state));
 assert(q(page+' .fitchStatus').classList.contains(state),'Argument verdict missing in Fitch');
 if(state==='confirmed'){
   assert(rows.every(r=>r.state==='confirmed'),'Unexpected unchecked step');
   q(page+' .fitchReasonToggle').click();
   const reasons=parts.map(r=>r.step.querySelector('.fitchReasonText').textContent);
   assert(reasons[0]&&reasons[0]===reasons[1],'Continuation cited itself '+reasons);
   const end=rows.find(r=>r.text==='QED.').step;
   end.querySelector('summary').click();
   await until(()=>end.querySelector('.fitchExplanation')?.textContent.includes('deductions'));
 }
 for(const {step} of parts){
   step.querySelector('summary').click();
   await until(()=>step.querySelector('.fitchRule'));
   const rule=step.querySelector('.fitchRule');
   assert(state==='invalid'?rule.classList.contains('invalid'):rule.textContent==='Citation',
     'Missing checked justification '+rule.textContent)
 }
 q(dialog+' .leoFitchClose').click();await until(()=>!q('.leoFitchDialog'));
 assert(view.state.doc.toString()===argument(end),'Fitch changed the argument')
}
await checkSplit(wrong,'invalid');
q('.nbHit[data-line="4"]').click();
await until(()=>q('.nbType')?.dataset.line==='4'&&document.activeElement===q('.nbType'));
const field=q('.nbType'),start=field.textContent.indexOf(wrong);
assert(start>=0,'Missing conclusion in Notebook');
getSelection().setBaseAndExtent(field.firstChild,start,field.firstChild,start+wrong.length);
assert(document.execCommand('insertText',false,correct),'Could not correct the conclusion');
field.blur();await until(()=>!q('.nbType')&&view.state.doc.toString()===argument(correct));
await checkSplit(correct,'confirmed');
return {outer:true,nested:true,innermost:true,filledOnly:true,pending:true,note:true,confirmed:true,invalid:true,details:true,origins:true,search:true,split:true,rechecked:true}
