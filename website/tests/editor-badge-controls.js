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
const full=gutter(),structure='hideStructureBadges';
function check(hidden){
 assert(id(structure).getAttribute('aria-checked')===String(hidden),'Wrong switch state');
 assert(all('.structureBadge').some(visible)===!hidden,'Wrong structure visibility');
 assert(!q('.freeSlotsBadge,.standardBadge,.adaBadgePortrait.adaQedBadge'),'Legacy badge');
 assert(all('.adaQedBadge').some(visible)===!hidden,'Wrong QED visibility');
 assert(before===view.state.doc&&report===JSON.stringify(window.adaCurrentStructure()),'Manuscript or report changed')
}
const code=s=>q(s)?.dataset.saturationBadge;
for(const selector of ['#manuscriptStructure .structureBadge','.adaSubsectionBadge','.adaQedBadge','.cm-line a[title^="Theorem"]'])
 assert(code(selector)==='S0I0A',selector+' missing combined badge '+code(selector));
assert(q('#manuscriptStructure').children.length===1,'Multiple badges for a theory');
check(false);
click('viewMenu');
const panel=id('viewMenuPanel');
assert(!id('hideCertificates')&&visible(id(structure))&&panel.scrollWidth<=panel.clientWidth+1,'View menu clipped');
click(structure);check(true);
const reduced=gutter();
assert(reduced<full&&!visible(q('#editor .adaSubsectionBadge')),'Gutter or subsection');
assert(localStorage.getItem('ada-editor-hide-structure-badges')==='true','Settings not saved');
if(!panel.hidden)click('viewMenu');
q('.fitchButton').click();
await until(()=>q('.fitchHeading .structureBadge')&&q('.fitchStep .structureBadge'));
assert(!all('.fitchPage .structureBadge,.fitchPage .adaQedBadge').some(visible),'Fitch badges leaked');
click(structure);
assert(code('.fitchHeading .structureBadge')==='S0I0A','Wrong Fitch badge');
assert(visible(q('.fitchHeading .structureBadge'))&&visible(q('.fitchStep .structureBadge')),'Missing Fitch marks');
click(structure);
id('languageMode').value='notebook';id('languageMode').dispatchEvent(new Event('change'));
await until(()=>q('.nbLeft .structureBadge')&&q('.nbRight .adaQedBadge'),30000);
check(true);
assert(visible(q('.nbRight .nbVerdict')),'Proof control hidden with badges');
click(structure);check(false);
assert(visible(q('.nbLeft .structureBadge'))&&code('.nbRight .adaQedBadge')==='S0I0A','Notebook badges not restored');
window.dispatchEvent(new StorageEvent('storage',{key:'ada-editor-hide-structure-badges',newValue:'true'}));
check(true);
return {source:true,fitch:true,notebook:true,gutterWidth:full,hiddenWidth:reduced}
