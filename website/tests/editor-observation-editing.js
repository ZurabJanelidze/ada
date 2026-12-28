// Run with tools/preview_test.py. Keep the printed page and caret stable
// across a hidden paragraph, an inline proof and an entirely omitted proof.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const key of ['autoRecheck','insertSteps'])if(q('#'+key).getAttribute('aria-checked')==='true')q('#'+key).click();
const lines=[
  'Theory 1 (Base).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a).',
  'QED.',
  'Theorem 1.5. Q(a) by Axiom 1.3 with a.',
  'Theorem 1.6. Q(a).',
  'Conclude as in Theorem 1.4. Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.7. Q(a).',
  'Conclude as in Theorem 1.4. QED.'
];
const original=lines.join('\n');
const displays={enabled:false,entries:[],definitionParagraphs:true,
  depthClasses:{metric:'depthUnits',limits:['8','12','16'],classes:'0011',source:'c.j3t95s',stamps:['1.4','1.5','1.6','1.7']}};
const input=q('#upload'),transfer=new DataTransfer();
transfer.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+original],'Editing.ada',{type:'text/plain'}));
input.files=transfer.files;await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),field=()=>q('.nbType'),hit=n=>q('.nbHit[data-line="'+n+'"]');
const paper=()=>all('.nbPaper>svg').map(node=>node.textContent).join('').replace(/\s/g,'');
const key=key=>field().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>hit(5)&&paper().includes('Observation1.4.'),30000);
function cursor(line,offset){
  const node=field(),sel=getSelection(),mark=q('.nbCaret')?.getBoundingClientRect();
  assert(node?.dataset.line===String(line)&&document.activeElement===node&&
    node.contains(sel.focusNode)&&sel.isCollapsed&&mark?.height,'Caret left line '+line+' for '+node?.dataset.line);
  if(offset!=null){
    const range=document.createRange();
    range.selectNodeContents(node);range.setEnd(sel.focusNode,sel.focusOffset);
    assert(range.toString().length===offset,'Unexpected insertion point on line '+line)
  }
  return mark.top
}
function intact(extra){
  const expected=lines.slice();
  if(extra!=null){
    // Automatic mode may classify a single letter as an expression
    // before the rest of the comment has been entered.
    const note=view.state.doc.line(8).text;
    assert(field().textContent===extra&&(extra?note.includes(extra):!note),'Incorrect text on the new line');
    expected.splice(7,0,note)
  }
  assert(source()===expected.join('\n'),'Modified the hidden proof or a neighbouring line '+source());
  const text=paper();
  for(const label of ['Observation1.4.','Observation1.5.','Lemma1.6.','Lemma1.7.'])
    assert(text.includes(label+'Q(a).'),'Lost '+label+' during editing '+text);
  assert(!hit(6)&&!hit(7)&&!hit(expected.length)&&!text.includes('asinObservation1.4.')&&
    text.split('Proof.').length===2&&text.split('QED').length===2&&
    text.includes('Lemma1.6.Q(a).Proof.ConcludebyAxiom1.3witha:Q(a).QED'),
    'Exposed a hidden proof, citation or empty proof shell '+text)
}
hit(5).click();await frame();
key('End');await frame();
const claimTop=cursor(5,field().textContent.length);
key('Delete');await frame();
cursor(8,0);intact();
key('Backspace');await frame();
cursor(5,field().textContent.length);intact();
key('ArrowDown');await frame();cursor(8);intact();
key('ArrowUp');await frame();cursor(5);intact();

// Enter at the statement belongs after its proof. Type and erase a short
// comment, checking the projection between keys and after deferred layout.
key('End');key('Enter');await frame();
const noteTop=cursor(8,0);
intact('');
async function checkNote(text){
  await frame();
  assert(Math.abs(cursor(8,text.length)-noteTop)<3,'Caret jumped while editing '+text);
  intact(text)
}
let note='';
for(const letter of 'Some'){
  assert(document.execCommand('insertText',false,letter),'Lost focus while typing');
  note+=letter;await checkNote(note)
}
await wait(650);await checkNote(note);
while(note){
  assert(document.execCommand('delete',false),'Lost focus while deleting');
  note=note.slice(0,-1);await checkNote(note)
}
key('Backspace');await frame();
assert(Math.abs(cursor(5,field().textContent.length)-claimTop)<3,'Caret did not return to the visible statement');
intact();
key('Escape');await frame();
assert(source()===original,'Notebook changed the source after edit completion');
return {navigation:true,stableLabels:true,caret:true,proofsPreserved:true};
