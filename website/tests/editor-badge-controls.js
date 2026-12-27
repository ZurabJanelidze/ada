// Run with tools/preview_test.py against either editor build in a clean profile.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const id=n=>document.getElementById(n),click=n=>id(n).click();
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const visible=x=>!!x?.getClientRects().length;
const idle=()=>id('stopCompute').disabled;
await until(()=>id('hideStructureBadges')&&idle(),30000);
for(const key of ['autoRecheck','insertSteps'])if(id(key).getAttribute('aria-checked')==='true')click(key);
const input=id('upload'),dt=new DataTransfer();
dt.items.add(new File([[
 'Theory 1 (Arrows).','# Section (Reversal):','Formulators 1.1. a, b, R(,).',
 'Axiom 1.2. R(a,b).','## Subsection (Facts):','Theorem 1.3. R(a,b).'
].join('\n')],'Arrows.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);await wait(250);
click('computeAllProofs');await until(idle,45000);
if(!q('#editor .adaQedBadge'))click('renderAll');
await until(()=>q('#editor .adaQedBadge')&&q('.gutterbox .structureBadge')&&
 q('#editor .adaSubsectionBadge')&&window.adaCurrentStructure?.(),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const before=view.state.doc,report=JSON.stringify(window.adaCurrentStructure());
const gutter=()=>q('.gutterbox').getBoundingClientRect().width;
const full=gutter(),proof='hideCertificates',structure='hideStructureBadges';
function check(hideS,hideP){
 for(const [toggle,hidden] of [[structure,hideS],[proof,hideP]]){
   assert(id(toggle).getAttribute('aria-checked')===String(hidden),'Wrong switch state '+toggle);
 }
 assert(all('.structureBadge').some(visible)===!hideS,'Wrong structure visibility');
 assert(all('.freeSlotsBadge').some(visible)===!hideS,'Wrong FS visibility');
 assert(all('.adaQedBadge').some(visible)===!hideP,'Wrong QED visibility');
 assert(before===view.state.doc&&report===JSON.stringify(window.adaCurrentStructure()),'Manuscript or report changed')
}
check(false,false);
click('viewMenu');
const panel=id('viewMenuPanel');
assert(visible(id(proof))&&visible(id(structure))&&panel.scrollWidth<=panel.clientWidth+1,'View menu clipped');
click(structure);check(true,false);
const reduced=gutter();
assert(reduced<full&&visible(q('#editor .adaSubsectionBadge')),'Gutter or subsection');
click(proof);check(true,true);
assert(!all('.adaSubsectionBadge,.adaProofBadge').some(visible),'Visible generation badge');
assert(localStorage.getItem('ada-hide-certificates')==='true'&&
 localStorage.getItem('ada-editor-hide-structure-badges')==='true','Settings not saved');
click(structure);check(false,true);
assert(gutter()===full,'Gutter width not restored');
click(structure);
if(!panel.hidden)click('viewMenu');
q('.fitchButton').click();
await until(()=>q('.fitchHeading .structureBadge')&&q('.fitchStep .structureBadge'));
assert(!all('.fitchPage .structureBadge,.fitchPage .adaQedBadge').some(visible),'Fitch badges leaked');
click(structure);
assert(visible(q('.fitchHeading .freeSlotsBadge')),'Missing Fitch FS badge');
assert(visible(q('.fitchHeading .structureBadge'))&&visible(q('.fitchStep .structureBadge')),'Missing Fitch marks');
click(structure);
id('languageMode').value='notebook';id('languageMode').dispatchEvent(new Event('change'));
await until(()=>q('.nbLeft .structureBadge')&&q('.nbRight .adaQedBadge'),30000);
check(true,true);
assert(visible(q('.nbRight .nbVerdict')),'Proof control hidden with badges');
click(proof);check(true,false);
assert(visible(q('.nbRight .adaQedBadge')),'Notebook proof badge not restored');
click(structure);check(false,false);
assert(visible(q('.nbLeft .structureBadge')),'Notebook saturation badge not restored');
assert(visible(q('.nbRight .freeSlotsBadge')),'Notebook FS badge not restored');
window.dispatchEvent(new StorageEvent('storage',{key:'ada-editor-hide-structure-badges',newValue:'true'}));
check(true,false);
click('viewMenu');
return {source:true,fitch:true,notebook:true,gutterWidth:full,hiddenWidth:reduced,controls:panel.innerText}
