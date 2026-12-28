// Run with tools/preview_test.py against the hosted and standalone editors.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const key of ['autoRecheck','insertSteps'])if(q('#'+key).getAttribute('aria-checked')==='true')q('#'+key).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),field=()=>q('.nbType');
const hit=n=>q('.nbHit[data-line="'+n+'"]'),left=n=>q('.nbLeft[data-line="'+n+'"]');
const del=n=>left(n)?.querySelector('.nbDelete');
const mode=q('#languageMode');
const show=value=>{mode.value=value;mode.dispatchEvent(new Event('change'))};
async function open(text,name){
  if(mode.value!=='source')show('source');
  const input=q('#upload'),dt=new DataTransfer();
  dt.items.add(new File([text],name+'.ada',{type:'text/plain'}));
  input.files=dt.files;await input.onchange({target:input});await until(idle);
  show('notebook');
  await until(()=>del(1),30000)
}
const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
function expect(text,msg){
  assert(source()===text,msg+'\n'+source());
  assert(!q('.nbNotice'),'Layout error '+q('.nbNotice')?.innerText)
}
async function select(n){
  await until(()=>hit(n)&&del(n));
  hit(n).click();await frame();
  const box=left(n),button=del(n),add=box.querySelector('.nbInsert');
  assert(box.hasAttribute('data-current')&&[button,add].every(b=>getComputedStyle(b).opacity==='1'),
    'Missing actions on active line '+n);
  assert(button.querySelector('svg')&&button.getAttribute('aria-label').includes('Delete')&&
    button.getBoundingClientRect().right<=add.getBoundingClientRect().left,'Delete target missing or overlaps +')
}
function history(redo=false){
  const event=new KeyboardEvent('keydown',{key:'z',metaKey:true,shiftKey:redo,bubbles:true,cancelable:true});
  field().dispatchEvent(event);
  assert(event.defaultPrevented,'Notebook did not handle history shortcut')
}
const lines=['# First note.','# A second paragraph.','# Final note.'];
await open(lines.join('\n'),'Notes');
await select(2);
assert(document.execCommand('insertText',false,'!'),'Typing failed');
const typed=source(),stale=del(2);
stale.click();
expect([lines[0],lines[2]].join('\n'),'Deleting middle paragraph affected another line');
stale.click();expect([lines[0],lines[2]].join('\n'),'Stale button deleted another line');
assert(field()===document.activeElement&&field().dataset.line==='2','Lost caret after deletion');
history();expect(typed,'Shortcut undo did not restore the edited paragraph');
history(true);expect([lines[0],lines[2]].join('\n'),'Shortcut redo failed');
q('#undo').click();expect(typed,'Toolbar undo failed');
q('#undo').click();expect(lines.join('\n'),'Typing was not separate from the deletion');
await until(()=>del(3)&&del(2)!==stale);
del(3).click();expect(lines.slice(0,2).join('\n'),'Trailing newline after last paragraph');
await until(()=>!del(3));del(1).click();
expect(lines[1],'Incorrect first paragraph deletion');
await until(()=>!del(2));del(1).click();
expect('','Only paragraph was not deleted');
history();expect(lines[1],'Undo after emptying the notebook');
history();history();expect(lines.join('\n'),'Consecutive deletions merged');
const formal=['Theory 1 (Base).','Formulators 1.1. P(), Q(), a.','Axiom 1.2. P(a).',
 'Axiom 1.3. For any x, if P(x) then Q(x).','Theorem 1.4. Q(a).',
 'Conclude by Axiom 1.3 with a: Q(a).','QED.','Theorem 1.5. Q(a) by Axiom 1.3 with a.',
 'Theorem 1.6. Q(a).','Conclude as in Theorem 1.4. Conclude by Axiom 1.3 with a: Q(a). QED.',
 'Theorem 1.7. Q(a).','Conclude as in Theorem 1.4. QED.'];
const displays={enabled:false,entries:[],definitionParagraphs:true,
 depthClasses:{metric:'depthUnits',limits:['8','12','16'],classes:'0011',source:'c.j3t95s',stamps:['1.4','1.5','1.6','1.7']}};
await open('// @displays v1 '+JSON.stringify(displays)+'\n'+formal.join('\n'),'Hidden');
await until(()=>del(5)&&del(8)&&!hit(6));
assert(!del(6)&&!del(7),'Exposed a delete control for an omitted proof');
const popup=label=>all('#dialog button').find(b=>b.textContent.trim()===label);
del(5).click();
assert(q('#dialog').open&&popup('Delete with proof'),'Missing hidden proof warning');
popup('Cancel').click();expect(formal.join('\n'),'Cancel changed the file');
await frame();del(5).click();popup('Delete with proof').click();
assert(view.state.doc.lines===9&&!source().includes('\nQED.')&&view.state.doc.line(5).text.includes('by Axiom 1.3'),
  'Deleted outside selected proof or left an orphan '+source());
history();expect(formal.join('\n'),'Undo did not restore the omitted proof and original references');
await until(()=>del(8)&&!hit(6));
del(8).click();
assert(q('#dialog').open&&popup('Delete line'),'No warning for hidden inline evidence');
popup('Delete line').click();
assert(view.state.doc.lines===11&&view.state.doc.line(7).text==='QED.','Deleted another proof');
q('#undo').click();expect(formal.join('\n'),'Undo failed on inline proof');
await until(()=>del(5)&&!hit(6));await select(5);
await wait(350);
assert(!hit(6)&&!hit(7)&&all('.nbPaper>svg').some(svg=>svg.textContent.replace(/\s/g,'').includes('Observation1.4.')),
  'Undo lost an observation label or exposed its hidden proof');
return {edges:true,undo:true,redo:true,hidden:true,inline:true};
