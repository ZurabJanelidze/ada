// Run via tools/preview_test.py on public/index.html and public/map.html.
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const find=s=>document.querySelector(s);
const book=(id,title,parents,adaGenerated)=>({
  id,title,parents,adaGenerated,version:'2',author:'author',publishedAt:'2026-12-20T04:05:00Z',
  proofStats:{axioms:2,theorems:42,confirmed:42,provenance:'library'}
});
const logic=book('logic','Basic Logic',[],true);
const sets=book('sets','Basic Theory of Sets',['old'],false);
logic.structure='S';
logic.standard=true;
logic.freeSlots=true;
sets.structure='U';
const editions=[
  {...logic,id:'old',latestId:'logic'},
  logic,sets,{...book('numbers','Numbers',['sets'],'true'),structure:'N',standard:'true',freeSlots:'true'}
];
let render;
window.liveCatalogue=show=>{
  render=entries=>show(catalogue(entries),new Map([['old','logic']]));
  render(editions);
};
function checkBadge(selector){
  const badge=find(selector+' + .adaProofBadge');
  assert(badge?.matches('a[href]')&&/\/strategies\/(index\.html)?$/.test(badge.pathname),selector+' guide');
  assert(/ADA/.test(badge.title)&&!badge.parentElement.closest('a'),selector+' tooltip and independent link');
  badge.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
  const box=badge.getBoundingClientRect();
  const target=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
  assert(box.width>=24&&box.height>=24&&badge.contains(target),selector+' badge obscured');
  assert(document.documentElement.scrollWidth<=innerWidth,'Page overflows');
}
function checkStructure(selector,value){
  const badge=find(selector+' ~ .structureBadge');
  assert(badge?.matches('a[href]')&&badge.dataset.structure===value,selector+' classification');
  assert(badge.pathname.endsWith('/structure.html')&&badge.target==='_blank',selector+' structure guide');
  assert(badge.title===badge.getAttribute('aria-label')&&/saturat|uniform/i.test(badge.title)&&
    !badge.parentElement.closest('a'),selector+' tooltip and independent link');
  badge.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
  const box=badge.getBoundingClientRect();
  assert(box.width>=20&&box.height>=20&&badge.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)),
    selector+' structure badge obscured');
}
function checkSlots(selector){
  const badge=find(selector+' ~ .freeSlotsBadge');
  assert(badge?.hash==='#free-slots'&&badge.target==='_blank'&&badge.title===badge.getAttribute('aria-label'),
    selector+' FS guide');
  badge.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
  const box=badge.getBoundingClientRect();
  assert(box.width>=30&&box.height>=20&&badge.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)),
    selector+' FS badge obscured');
  for(const other of badge.parentElement.querySelectorAll(':scope > :is(.adaProofBadge,.structureBadge,.standardBadge)')){
    const r=other.getBoundingClientRect();
    assert(r.bottom<=box.top||r.top>=box.bottom||r.right<=box.left||r.left>=box.right,selector+' overlapping FS badges');
  }
}
function checkStandard(selector){
  const badge=find(selector+' ~ .standardBadge');
  assert(badge?.matches('a[href]')&&badge.pathname.endsWith('/structure.html')&&
    badge.hash==='#standard-specialisation'&&badge.target==='_blank',selector+' standard guide');
  assert(badge.title===badge.getAttribute('aria-label')&&badge.title.includes('Standard specialisation')&&
    !badge.parentElement.closest('a'),selector+' independent accessible link');
  badge.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
  const box=badge.getBoundingClientRect();
  assert(box.width>=30&&box.height>=20&&badge.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)),
    selector+' standard badge obscured');
  const art=badge.parentElement.querySelector('.monogram')?.getBoundingClientRect();
  if(art?.width)assert(art.bottom<=box.top||art.top>=box.bottom||art.right<=box.left||art.left>=box.right,
    selector+' badge overlaps the cover');
  for(const other of badge.parentElement.querySelectorAll(':scope > :is(.adaProofBadge,.structureBadge)')){
    const r=other.getBoundingClientRect();
    assert(r.bottom<=box.top||r.top>=box.bottom||r.right<=box.left||r.left>=box.right,selector+' overlapping badges');
  }
}
assert(!ADAStructure.standardBadge(true,'Line'),'Std is a whole-manuscript badge');
assert(!ADAStructure.standardBadge(false)&&!ADAStructure.standardBadge(undefined),'Missing or negative status');
assert(ADAStructure.standardBadge(true,'Draft')?.title.startsWith('Draft'),'Draft title');
function checkEditions(selector){
  assert(document.querySelectorAll(selector).length===3,'Only current editions');
  assert(document.querySelectorAll(selector+' + .adaProofBadge').length===1,'Only explicit generation claims');
  checkBadge(selector+'[href$="id=logic"]');
  assert(document.querySelectorAll(selector+' ~ .structureBadge').length===2,'Only positive theory badges');
  checkStructure(selector+'[href$="id=logic"]','S');
  checkStructure(selector+'[href$="id=sets"]','U');
  assert(document.querySelectorAll(selector+' ~ .standardBadge').length===1,'Only explicit standard claims');
  checkStandard(selector+'[href$="id=logic"]');
  assert(document.querySelectorAll(selector+' ~ .freeSlotsBadge').length===1,'Only explicit FS claims');
  checkSlots(selector+'[href$="id=logic"]');
}
if(document.body.dataset.page==='index'){
  library();
  for(const view of ['list','grid']){
    find('#'+view).click();
    checkEditions('#cards.'+view+' .card');
  }
  find('#query').value='logic';
  find('#query').dispatchEvent(new Event('input'));
  checkBadge('#cards.single .card');
  checkStructure('#cards.single .card','S');
  checkStandard('#cards.single .card');
  render([{...logic,adaGenerated:false,structure:'?',standard:true}]);
  checkStandard('#cards.single .card');
  assert(!find('#cards .structureBadge'),'Stale structure badge');
  assert(!find('#cards .adaProofBadge'),'Stale catalogue badge');
  render([{...logic,standard:undefined}]);
  assert(!find('#cards .standardBadge'),'Stale standard badge');
  checkSlots('#cards.single .card');
}else{
  mapPage();
  checkEditions('.mapnode');
  assert(document.querySelectorAll('.mapEdge').length===2,'Missing inheritance arrows');
  const focus=find('#scope');
  focus.value='logic';
  focus.dispatchEvent(new Event('change'));
  checkBadge('#scope');
  checkStructure('#scope','S');
  checkStandard('#scope');
  checkSlots('#scope');
  checkBadge('.mapnode.chosen');
  find('#tableView').click();
  checkEditions('.mapTitle');
  checkBadge('.mapRow div a[href$="id=logic"]');
  focus.value='sets';
  focus.dispatchEvent(new Event('change'));
  assert(!find('#scope + .adaProofBadge'),'Stale focus badge');
  checkStructure('#scope','U');
  assert(!find('#scope ~ .standardBadge,#scope ~ .freeSlotsBadge'),'Stale focus specialisation badge');
  render([logic]);
  assert(find('#mapDescription .adaProofBadge'),'Missing single theory badge');
  assert(find('#mapDescription .standardBadge'),'Missing single theory standard badge');
}
return {width:innerWidth,page:document.body.dataset.page};
