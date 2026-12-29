// Run with tools/preview_test.py. A proof must stay confirmed when a
// Notebook edit changes only the text around hidden observations.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const key of ['autoRecheck','insertSteps'])if(q('#'+key).getAttribute('aria-checked')==='true')q('#'+key).click();
const lines=[
  'Theory 1 (Confirmed).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  '# First note.',
  'Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  '# Second note.',
  'Theorem 1.5. Q(a).',
  'Conclude as in Theorem 1.4. QED.',
  'Theorem 1.6. Q(a).',
  'Conclude as in Theorem 1.5. QED.',
  'Theorem 1.7. Q(a).',
  'Conclude as in Theorem 1.6. QED.'
];
const displays={enabled:false,entries:[],definitionParagraphs:true,
  depthClasses:{metric:'depthUnits',limits:['8','12','16'],classes:'0123',source:'e.10blwx4',stamps:['1.4','1.5','1.6','1.7']}};
const input=q('#upload'),transfer=new DataTransfer();
transfer.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+lines.join('\n')],'Confirmed.ada',{type:'text/plain'}));
input.files=transfer.files;await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const field=()=>q('.nbType'),hit=n=>q('.nbHit[data-line="'+n+'"]');
const key=key=>field().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const write=text=>assert(document.execCommand('insertText',false,text),'Lost focus typing '+text);
const states=()=>all('.nbVerdict').map(node=>node.dataset.state);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>hit(5)&&hit(14),30000);
q('#run').click();
await until(()=>idle()&&all('.nbVerdict[data-state=confirmed]').length===4,30000);
assert(q('#autoRecheck').getAttribute('aria-checked')==='false','Automatic rechecking must be off');
const confirmed=()=>all('.nbVerdict').length===4&&all('.nbVerdict').every(button=>
  button.dataset.state==='confirmed'&&button.textContent!=='Confirm');
let frame,lost;
function monitor(){
  if(!confirmed())lost??=states().join(',')||'missing';
  frame=requestAnimationFrame(monitor)
}
async function check(stage){
  assert(confirmed(),stage+' immediately lost confirmation '+states());
  await wait(700);
  assert(!lost&&confirmed()&&idle(),stage+' lost confirmation '+(lost||states()));
  assert(view.state.doc.toString()===lines.join('\n'),stage+' changed a proof or neighbouring line');
  assert(!hit(7)&&q('.nbPaper>svg')&&all('.nbPaper>svg').some(svg=>svg.textContent.replace(/\s/g,'').includes('Observation1.4.')),
    stage+' exposed the observation proof')
}
monitor();
try{
  hit(6).click();key('End');key('Enter');
  lines.splice(7,0,'');
  await check('Inserting a blank after the observation');
  write('Some text.');lines[7]='# Some text.';
  await check('Writing a comment');
  getSelection().selectAllChildren(field());
  assert(document.execCommand('delete',false),'Could not clear the new comment');
  lines[7]='';
  await check('Erasing a comment');
  key('Backspace');lines.splice(7,1);
  await check('Removing the blank across the hidden proof');
  hit(8).click();key('Home');write('Revised ');lines[7]='# Revised Second note.';
  await check('Editing a comment after the observation');
  hit(5).click();key('Home');write('New ');lines[4]='# New First note.';
  await check('Editing a comment before the observation')
}finally{cancelAnimationFrame(frame)}

// Genuine proof changes still invalidate the affected check.
hit(14).click();getSelection().selectAllChildren(field());write('Proof. Conclude P(a). QED.');
assert(view.state.doc.line(14).text==='Conclude P(a). QED.','Did not change the final deduction');
hit(13).click();
await until(()=>states().join()==='confirmed,confirmed,confirmed,review');
return {confirmed:4,comments:true,blanks:true,invalidated:1};
