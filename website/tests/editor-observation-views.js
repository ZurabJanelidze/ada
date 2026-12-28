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
function completeReplay(){
  const names=all('.explicitImport [data-kind="theorem"] .explicitKind').map(node=>node.textContent);
  assert(names.join()==='Observation,Lemma,Proposition','Wrong inherited result labels '+names);
  for(const [section,proofs,steps] of [['.explicitImport',3,5],['.explicitLocal',1,3]]){
    for(const kind of ['proof','qed','prooflink','conclude']){
      const count=all(section+' .explicitRow[data-kind="'+kind+'"]').length;
      assert(count===(kind==='conclude'?steps:proofs),'Incomplete [ADA] '+section+' '+kind+' '+count)
    }
  }
  assert(q('.explicitLocal [data-source-line="3"][data-kind="conclude"]'),'Missing inherited observation citation');
  return names
}
const names=completeReplay();
for(const checked of ['true','false']){
  toggle();
  await until(()=>id('showObservationSteps').getAttribute('aria-checked')===checked);
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  completeReplay()
}
mode('python');await until(()=>q('.pythonProofCode'));
const python=q('.pythonProofCode').textContent;
assert((python.match(/\.restate\(/g)||[]).length>=3,'Hidden commands absent from Python');
assert(view.state.doc===doc&&doc.toString()===child,'Browsing changed the manuscript');

// A saved classification hides an entire multi-line proof, an inline
// justification, and only the citing sentence in a later lemma.
mode('source');
const local=[...parent.split('\n').slice(0,5),
  'Conclude by Axiom 1.3 with a: Q(a).',
  'QED.',
  'Theorem 1.5. Q(a) by Axiom 1.3 with a.',
  'Theorem 1.6. Q(a).',
  'Conclude as in Theorem 1.4. Conclude by Axiom 1.3 with a: Q(a). QED.'
].join('\n');
const saved={...displays,depthClasses:{...displays.depthClasses,limits:['8','12','16'],classes:'001',source:'a.43zv2m'}};
const upload=new DataTransfer();
upload.items.add(new File(['// @displays v1 '+JSON.stringify(saved)+'\n'+local],'Local.ada',{type:'text/plain'}));
input.files=upload.files;await input.onchange({target:input});await until(idle);
await until(()=>source().includes('Observation1.5.Q(a).')&&source().includes('Lemma1.6.'));
assert(source().split('QED').length===2&&!source().includes('asinObservation1.4.'),'Source leaked a proof');
mode('notebook');
const statements='Observation1.4.Q(a).Observation1.5.Q(a).Lemma1.6.Q(a).';
await until(()=>paper().includes(statements+'Proof.ConcludebyAxiom1.3witha:Q(a).QED'));
assert(!q('.nbHit[data-line="6"],.nbHit[data-line="7"]'),'Hidden proof still has a hit target');
const keypress=key=>q('.nbType').dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
q('.nbHit[data-line="5"]').click();
keypress('ArrowDown');
await until(()=>q('.nbType[data-line="8"]')&&paper().includes('Observation1.5.Q(a).'));
q('.nbHit[data-line="8"]').click();
await until(()=>paper().includes('Observation1.5.Q(a)byAxiom1.3'));
keypress('Escape');
await until(()=>paper().includes(statements));
toggle();await until(()=>q('.nbHit[data-line="7"]')&&paper().includes('Observation1.5.Q(a)byAxiom1.3'));
assert(paper().split('QED').length===3&&paper().includes('asinObservation1.4.'),'Missing revealed proof');
toggle();await until(()=>paper().includes(statements)&&!q('.nbHit[data-line="7"]'));
assert(view.state.doc.toString()===local,'Omitting a proof changed the manuscript');
return {source:true,notebook:true,ada:true,python:true,inherited:names,local:true};
