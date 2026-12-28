// First launch, including the example shown in a new browser profile.
const q=s=>document.querySelector(s);
const ready=()=>q('.cm-content')&&!q('#editorSplash')&&q('#stopCompute').disabled;
await until(ready,30000);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
assert(!q('script[src],link[rel=stylesheet]'),'External resources');
assert(!q('#workspaceSave,#workspacePublish'),'Hosted workspace controls');
assert(q('#title').value==='Transitivity','Unexpected initial draft');
assert(q('#editorHeader').scrollWidth<=innerWidth+1,'Header overflow');
assert(q('#editor .proofBadge').textContent==='Find proof','The opening example needs an open goal');
q('#editor .proofBadge').click();
await until(ready,30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const original=view.state.doc.toString();
assert(q('#editor .proofBadge').dataset.state==='confirmed',q('#checkStatus').textContent);
await until(()=>q('#saveStatus').textContent==='Browser draft');
q('#localNew').click();
await until(()=>view.state.doc.length===0);
q('#localDrafts').click();
await until(()=>q('.draftResults .inheritDraft'));
[...document.querySelectorAll('.openDraft')].find(n=>n.querySelector('strong').textContent==='Transitivity').click();
await until(()=>view.state.doc.toString()===original);
assert(q('#editor .proofBadge').dataset.state==='confirmed','Lost the proof on draft switch');
return {engine:q('#searchEngine').value,kernel:q('#proofKernel').value,proof:original.split('\n').slice(6)}
