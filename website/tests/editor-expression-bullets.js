// Run with tools/preview_test.py against the hosted and standalone editors.
const q=s=>document.querySelector(s),assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),60000);
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
const soft='\u200a',indent='\u2003',feeds='Jane feeds Robin',meows='Robin meows at Jane',cat='Robin is a cat';
const rule='('+meows+' and '+cat+') ⇒ ('+feeds+')';
const premises=[rule,meows,cat];
const original='If '+premises.map(p=>soft+'- '+p+',').join('')+soft+'then  '+feeds+'.';
const symbolic=rule.replace(' and ',' ∧ ');
const plain='If'+[symbolic,meows,cat].map(p=>soft+indent+'- '+p).join('')+soft+'then'+soft+'- '+feeds+'.';
const source=['Theory 1 (Cats).','Formulators 1.5. [[] is a cat][Jane][Robin][[] feeds []][[] meows at []].',
 'Theorem 1.6. '+original,'Theorem 1.7. '+plain].join('\n');
const files=new DataTransfer(),upload=q('#upload');
const displays={enabled:true,writer:'leo',renderAll:true,entries:[],groupedConjunction:true};
files.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+source],'Cats.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const hit=n=>q('.nbHit[data-line="'+n+'"]'),open=()=>q('#expressionTreeDialog')?.open;
await until(()=>hit(4),30000);
// Import assigns consecutive declaration numbers to this isolated example.
const saved=raw();
assert(saved.includes(original)&&saved.includes(plain),'Loading lost the original list formatting');
const nodes=()=>[...document.querySelectorAll('#expressionTreeDialog .etNode')];
const label=n=>n.querySelector('.etLabel')?.textContent.trim();
const clean=s=>s.replace(/[\s()]/g,'');
async function inspect(inner,apply=false){
 q('#viewMenu').click();await wait(120);q('#viewMenuPanel #expressionTree').click();
 await until(()=>open()&&nodes().length);
 const preview=q('#etPreview').textContent;
 const byPath=new Map(nodes().map(n=>[n.dataset.path,n]));
 const bad=nodes().map(label).filter(t=>/[-•∙]/.test(t));
 assert(!bad.length,'Bullet became a tree operand '+bad);
 assert(!/[-•∙]/.test(preview),'Marker leaked into the expression preview '+preview);
 assert(q('#etApply').disabled,'Opening the tree has already changed the expression');
 for(const [path,want] of [['','⇒'],['0',','],['0.0','⇒'],['0.0.0',inner===rule?'and':'∧']]){
   const node=byPath.get(path);
   assert(node&&label(node)===want,'Wrong grouping at '+(path||'root')+' in '+preview)
 }
 // The implication ends at the first bullet. Its consequent is not
 // a list containing the other two premises of the outer theorem.
 for(const [path,want] of [['0.0.0.0',meows],['0.0.0.1',cat],['0.0.1',feeds],
                           ['0.1',meows],['0.2',cat],['1',feeds],['0.0',inner]]){
   const node=byPath.get(path);
   assert(node,'Missing operand '+path+' in '+preview);
   node.click();
   const value=q('#etValue').value;
   assert(clean(value)===clean(want),'Wrong editable branch '+path+' '+value)
 }
 for(const node of byPath.values()){
   node.click();
   assert(!/[-•∙]/.test(q('#etValue').value),'Bullet leaked into editable branch '+node.dataset.path)
 }
 assert(raw()===saved,'Inspecting a branch rewrote the notebook');
 if(apply){
   // Edit only the first Robin. All other occurrences, including the
   // same phrase on the next bullet, must retain their own coordinates.
   const leaf=byPath.get('0.0.0.0.0');
   assert(leaf&&label(leaf)==='Robin','Cannot select the first Robin inside the implication');
   leaf.click();
   const input=q('#etValue');
   assert(input.value==='Robin','Wrong leaf selected');
   input.focus();input.value='Jane';input.dispatchEvent(new Event('input',{bubbles:true}));
   q('#etSet').click();
   assert(!q('#etApply').disabled&&raw()===saved,'Draft did not stay private');
   q('#etApply').click();await until(()=>!open());await wait(150);
   assert(raw()===saved.replace(meows,'Jane meows at Jane'),'A leaf edit changed the list or a neighbouring formula '+raw());
   q('#undo').click();await until(()=>raw()===saved);
   return
 }
 q('#etCancel').click();await until(()=>!open());await wait(120)
}
for(const n of [4,3]){
 hit(n).click();await until(()=>field()?.dataset.line===String(n));
 const paragraph=field().textContent,at=paragraph.lastIndexOf(cat)+2;
 assert(at>1,'Missing third premise');
 getSelection().collapse(field().firstChild,at);await wait(140);
 for(let i=0;i<2;i++){
   await inspect(n===3?rule:symbolic);
   assert(raw()===saved&&field()?.textContent===paragraph&&field()===document.activeElement&&
     getSelection().focusOffset===at,'Cancel or reopen changed the source, bullet layout or caret')
 }
}
await inspect(rule,true);
return {trailingCommas:true,implicitCommas:true,nestedImplication:true,editableNodes:true,reopened:true,leafEdit:true,undo:true}
