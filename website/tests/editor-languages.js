const get=id=>document.getElementById(id),sel=s=>document.querySelector(s);
await until(()=>get('languageMode')&&get('stopCompute').disabled,30000);
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const input=get('upload'),dt=new DataTransfer();
const sample=`Theory 1 (A star chart).
# Section (Observations):
Formulators 1.1. Bright(), Near(), Listed().
Axiom 1.2. For any x, if Bright(x), Near(x) then Listed(x).
Theorem 1.3. For any x, if Bright(x) then (Near(x) implies Listed(x)).
Let x be such that Bright(x). Assume Near(x). Conclude by Axiom 1.2 with x: Listed(x). We have shown that if Near(x) then Listed(x). We have shown that for any x, if Bright(x) then (Near(x) implies Listed(x)). QED.`;
dt.items.add(new File([sample],'Sky.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(()=>get('stopCompute').disabled);
const change=lang=>{get('languageMode').value=lang;get('languageMode').dispatchEvent(new Event('change'))};
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const pane=get('languageView'),toolbar=sel('#source .toolbar'),node=sel('.cm-content');
const view=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
const original=view.state.doc,status=get('checkStatus').textContent;
const ready=async()=>until(()=>sel('.explicitRow .explicitExpression')||sel('#languageView .pythonProofCode'),45000);
get('viewMenu').click();
sel('[data-language="ada"].languageOption').click();
await ready();
// Changing the local x' to x also requires changing the rule's independent
// parameter and the corresponding input label. Reuse the open translation.
const kernel=get('proofKernel');
assert(kernel.value==='65','Expected v65 as the editor default');
for(const version of ['65','64','63','62','61','60','59','58','57','55','54','53','65']){
  if(kernel.value!==version){
    kernel.value=version;
    kernel.dispatchEvent(new Event('change',{bubbles:true}));
    await ready()
  }
  const nested=sel('.explicitScope .explicitScope .explicitScope [data-kind="conclude"]');
  const step=nested?.textContent.replace(/\s+/g,' ');
  const expected={
    '53':"Conclude[Listed[x']]Apply [x][Bright[x]][Near[x]]:[Listed[x]] x ← x'",
    '54':'Conclude[Listed[x]]Apply [y][Bright[y]][Near[y]]:[Listed[y]] y ← x'
  };
  // Kernels from v55 onward choose the spelling in the proof. Both occurrences of the input
  // and all five uses of the independent parameter must still agree.
  const pair=step?.match(/Conclude\[Listed\[([a-z][₀-₉]*)\]\]Apply \[([a-z][₀-₉]*)\]\[Bright\[\2\]\]\[Near\[\2\]\]:\[Listed\[\2\]\] \2 ← \1$/);
  assert(['55','57','58','59','60','61','62','63','64','65'].includes(version)?pair&&pair[1]!==pair[2]:step?.endsWith(expected[version]),
    'Wrong local binding in v'+version+' · '+step)
}
const colour=b=>getComputedStyle(b).backgroundColor;
assert(colour(pane)==='rgb(0, 0, 0)'&&sel('.explicitPremises')&&sel('.adaSlot'),'Fitch style missing');
assert(sel('.explicitRow[data-kind="qed"]').dataset.depth==='2','First discharge misplaced');
assert(get('copyLanguage').disabled===false&&pane.innerText.includes('Uses 1.1'),'Missing references or copy');
assert(toolbar.scrollWidth<=toolbar.clientWidth+1,'Toolbar overflow');
change('python');
await ready();
assert(colour(pane)==='rgb(241, 242, 244)','Python colour');
const python=pane.querySelector('.pythonProofCode').textContent;
for(const part of ['import ada','claim_5 =','proof_6_2_0.conclude(','.end()','theory.conclude(proof_6)','# Section (Observations):'])
  assert(python.includes(part),'Missing '+part);
assert(view.state.doc===original&&get('checkStatus').textContent===status,'Switching views modified the draft or its verdict');
change('ada');
const row=sel('.explicitRow[data-kind="conclude"]');
row.querySelector('.explicitRef').click();
await wait(150);
assert(pane.hidden&&original.sliceString(view.state.selection.main.head).trim().startsWith('Conclude by'),'Wrong source location');
get('viewMenu').click();
get('hideStructureBadges').click();
assert(document.body.classList.contains('hideStructureBadges')&&localStorage.getItem('ada-editor-hide-structure-badges')==='true','Preference was not saved');
get('hideStructureBadges').click();get('viewMenu').click();
assert(!document.body.classList.contains('hideStructureBadges'),'Could not show badges');
change('ada');
view.dispatch({changes:{from:original.length,insert:'\nTheorem 1.4. For any x, Bright(x).'}});
await until(()=>pane.hidden);
change('ada');await ready();
assert(sel('.explicitGap')||sel('.languageStatus'),'Missing proof treated as complete');
change('source');view.dispatch({changes:{from:original.length,to:view.state.doc.length,insert:''}});
await wait(100);
change('python');await ready();
assert(pane.textContent===python,'Stale commands after edit');
await wait(200);
return {width:innerWidth,python:python.length,placement:'pass'}
