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
sets.structure='U';
const editions=[
  {...logic,id:'old',latestId:'logic'},
  logic,sets,{...book('numbers','Numbers',['sets'],'true'),structure:'N'}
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
function checkEditions(selector){
  assert(document.querySelectorAll(selector).length===3,'Only current editions');
  assert(document.querySelectorAll(selector+' + .adaProofBadge').length===1,'Only explicit generation claims');
  checkBadge(selector+'[href$="id=logic"]');
  assert(document.querySelectorAll(selector+' ~ .structureBadge').length===2,'Only positive theory badges');
  checkStructure(selector+'[href$="id=logic"]','S');
  checkStructure(selector+'[href$="id=sets"]','U');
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
  render([{...logic,adaGenerated:false,structure:'?'}]);
  assert(!find('#cards .structureBadge'),'Stale structure badge');
  assert(!find('#cards .adaProofBadge'),'Stale catalogue badge');
}else{
  mapPage();
  checkEditions('.mapnode');
  assert(document.querySelectorAll('.mapEdge').length===2,'Missing inheritance arrows');
  const focus=find('#scope');
  focus.value='logic';
  focus.dispatchEvent(new Event('change'));
  checkBadge('#scope');
  checkStructure('#scope','S');
  checkBadge('.mapnode.chosen');
  find('#tableView').click();
  checkEditions('.mapTitle');
  checkBadge('.mapRow div a[href$="id=logic"]');
  focus.value='sets';
  focus.dispatchEvent(new Event('change'));
  assert(!find('#scope + .adaProofBadge'),'Stale focus badge');
  checkStructure('#scope','U');
  render([logic]);
  assert(find('#mapDescription .adaProofBadge'),'Missing single theory badge');
}
return {width:innerWidth,page:document.body.dataset.page};
