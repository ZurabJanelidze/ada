// Run with tools/preview_test.py against an editor. An inherited observation
// is used on a whole proof line and beside a visible sentence on another.
const id=name=>document.getElementById(name),q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>id('stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
for(const key of ['autoRecheck','insertSteps'])if(id(key).getAttribute('aria-checked')==='true')id(key).click();
const parent=[
  'Theory 1 (Base).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.5. Q(a).',
  'Conclude as in Theorem 1.4.',
  'Conclude as in Theorem 1.4. Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.6. Q(a).',
  'Conclude as in Theorem 1.5. QED.'
].join('\n');
const displays={enabled:false,entries:[],definitionParagraphs:true,
  depthClasses:{metric:'depthUnits',limits:['8','18','22'],classes:'012',source:'b.1yissrh',stamps:['1.4','1.5','1.6']}};
const child=['Theory 2 (Child).','Theorem 2.1. Q(a).',
  'Conclude as in Base.Theorem 1.4.',
  'Conclude as in Base.Theorem 1.4. Conclude as in Base.Theorem 1.5. QED.'].join('\n');
const input=id('upload'),transfer=new DataTransfer();
const header='// @imports '+JSON.stringify([{alias:'Base',parents:[],inherited:true,title:'Base',filename:'Base.ada',source:parent,displays}]);
transfer.items.add(new File([header+'\n'+child],'Example.ada',{type:'text/plain'}));
input.files=transfer.files;await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const doc=view.state.doc;
function toggle(){
  if(id('viewMenuPanel').hidden)id('viewMenu').click();
  id('showObservationSteps').click();
  if(!id('viewMenuPanel').hidden)id('viewMenu').click()
}
function mode(value){
  id('languageMode').value=value;
  id('languageMode').dispatchEvent(new Event('change',{bubbles:true}))
}
const source=()=>cm.textContent.replace(/\s/g,'');
await until(()=>source().includes('Base.Lemma1.5'));
assert(!source().includes('1.4.'),'Source leaked a hidden citation');
toggle();await until(()=>source().split('Base.Observation1.4').length===3);
toggle();await until(()=>!source().includes('1.4.'));
mode('notebook');
const paper=()=>all('.nbPaper').map(p=>p.textContent).join('').replace(/\s/g,'');
await until(()=>paper().includes('QED'),30000);
const before=paper();
assert(!before.includes('1.4.')&&before.includes('Proof.ConcludeasinBase.Lemma1.5'),'Wrong visible sentence or proof heading');
assert(!q('.nbHit[data-line="3"]')&&q('.nbHit[data-line="4"]'),'Unexpected Notebook hit targets');
// Editing that line should expose both sentences, then restore its abridged view.
q('.nbHit[data-line="4"]').click();
await until(()=>paper().includes('Base.Observation1.4'));
const edit=q('.nbType[data-line="4"]');
assert(edit.textContent===child.split('\n')[3]&&!q('.nbHit[data-line="3"]'),'Edited the wrong proof sentence');
edit.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
await until(()=>paper()===before);
toggle();await until(()=>paper().split('Base.Observation1.4').length===3);
assert(q('.nbHit[data-line="3"]'),'Missing revealed whole line');
toggle();await until(()=>paper()===before);
mode('ada');
await until(()=>q('.explicitLocal .explicitExpression'),45000);
q('.explicitImport').open=true;
await until(()=>q('.explicitImport .explicitExpression'));
const steps=()=>all('.explicitRow[data-kind="conclude"]').length;
const names=all('.explicitImport [data-kind="theorem"] .explicitKind').map(node=>node.textContent);
assert(names.join()==='Observation,Lemma,Proposition','Wrong inherited result labels '+names);
assert(steps()===4&&!q('.explicitRow[data-source-line="3"][data-kind="conclude"]'),'Wrong [ADA] omissions');
toggle();await until(()=>steps()===8);
toggle();await until(()=>steps()===4);
mode('python');await until(()=>q('.pythonProofCode'));
const python=q('.pythonProofCode').textContent;
assert((python.match(/\.restate\(/g)||[]).length>=3,'Hidden commands absent from Python');
assert(view.state.doc===doc&&doc.toString()===child,'Browsing changed the manuscript');
return {source:true,notebook:true,ada:true,python:true,inherited:names};
