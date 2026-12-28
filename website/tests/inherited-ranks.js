// Run tools/preview_test.py on both public/editor/index.html and
// public/publication.html. The child has no display options of its own.
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const original=[
  'Theory 1 (Depth).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.5. Q(a).',
  'Conclude as in Theorem 1.4. QED.',
  'Theorem 1.6. Q(a).',
  'Conclude as in Theorem 1.5. QED.',
  'Lemma 1.7. Q(a).',
  'Conclude as in Theorem 1.6. QED.',
  'Theorem-Definition 1.8. Test(x) = P(x).',
  'Introduce Test(x) = P(x). QED.'
].join('\n');
const ranks={metric:'substantialityUnits',limits:['32','48','64'],classes:'0123',
  stamps:['1.4','1.5','1.6','1.7'],source:'e.1s1a0xu'};
const parent={title:'Parent',alias:'Parent',filename:'Parent.ada',publicationId:'parent',
  inherited:true,parents:[],source:original,
  displays:{enabled:false,entries:[],definitionParagraphs:true,depthClasses:ranks}};
const child=['Theory 2 (Next).','Theorem 2.1. Q(a).',
  'Conclude as in Parent.Theorem 1.5. Conclude as in Theorem 1.4. QED.'].join('\n');
const compressed=new Blob([JSON.stringify([parent])]).stream().pipeThrough(new CompressionStream('gzip'));
const bytes=new Uint8Array(await new Response(compressed).arrayBuffer());
const raw='// @imports '+JSON.stringify({gzip:btoa(String.fromCharCode(...bytes))})+'\n'+child;
if(window.adaPublicationView){
  const model=await adaPublicationView(raw,['parent']);
  const canonical=JSON.stringify(model.verification);
  document.getElementById('content').innerHTML='<div class="wrap reading published-work">'+
    '<div id="chapter-label"></div><div id="theory-contents"></div>'+
    '<div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
  history.replaceState(null,'','#item-2.1');
  showPublication({id:'child',raw},model);
  const entry=document.getElementById('item-2.1');
  // Both citations share a source line. Only the sentence citing the inherited lemma survives.
  for(const kind of ['proof','fitch']){
    entry.querySelector('[data-tool="'+kind+'"]').click();
    const panel=entry.querySelector('.drawer'),text=panel.textContent;
    const link=panel.querySelector('a.localref');
    assert(link?.textContent.includes('Parent.Lemma 1.5')&&link.href.endsWith('#item-1.5'),'Lost inherited lemma in '+kind);
    assert((text.match(/Conclude as in/g)||[]).length===1&&!text.includes('1.4'),'Inherited observation step in '+kind+' '+text);
    if(kind==='fitch'){
      panel.querySelector('.fitchHead button').click();
      await until(()=>panel.querySelector('.fitchDetail'));
      assert(!panel.textContent.includes('1.4'),'Inherited observation step in expanded Fitch source')
    }
  }
  entry.querySelector('[data-tool="code"]').click();
  const code=entry.querySelector('.drawer pre').textContent;
  assert(code.includes('1.5')&&code.includes('QED')&&!code.includes('1.4'),'Incorrectly filtered inherited wiki source '+code);
  assert(JSON.stringify(model.verification)===canonical,'Wiki changed the verification plan');
  const stale=await adaPublicationView('// @imports '+JSON.stringify([{...parent,source:original+'\n# More'}])+'\n'+child,['parent']);
  assert(!stale.importLabels?.size,'Applied stale imported labels');
  return {wiki:true,compressed:true,stale:true}
}
const id=name=>document.getElementById(name),q=selector=>document.querySelector(selector);
const idle=()=>id('stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const transfer=new DataTransfer(),input=id('upload');
transfer.items.add(new File([raw],'Inherited.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
view.dispatch({selection:{anchor:0}});
await until(()=>cm.textContent.includes('Parent.Lemma 1.5'));
assert(view.state.doc.toString()===child&&!cm.textContent.includes('1.4'),'Wrong imported observation visibility');
const append=(insert,userEvent='input.type')=>view.dispatch({changes:{from:view.state.doc.length,insert},userEvent});
append('\nTheorem 2.2. Q(a).\nConclude as in Parent.Proposition 1.6. Conclude as in Parent.Observation 1.4. QED.\n'+
  '# The literal Parent.Lemma 1.5 should stay unchanged.','input.paste');
append('\nTheorem 2.3. Q(a).\nConclude as in ');
for(const c of 'Parent.Lemma 1.5. QED.')append(c);
view.dispatch({selection:{anchor:0}});
const source=view.state.doc.toString();
assert(source.includes('Conclude as in Parent.Theorem 1.6. Conclude as in Parent.Theorem 1.4. QED.')&&
  source.endsWith('Conclude as in Parent.Theorem 1.5. QED.'),'Displayed references did not return to canonical commands');
assert(source.includes('# The literal Parent.Lemma 1.5'),'Rewrote a comment');
assert(cm.textContent.includes('Parent.Proposition 1.6')&&!cm.textContent.includes('1.4'),'Lost inherited labels on edit');
id('showObservationSteps').click();
await until(()=>cm.textContent.includes('Parent.Observation 1.4.'));
assert(view.state.doc.toString()===source,'Showing omitted steps mutated the draft');
return {editor:true,compressed:true,typed:true,pasted:true};
