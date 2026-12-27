// Run via tools/preview_test.py on public/index.html and public/map.html.
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const find=s=>document.querySelector(s);
const book=(id,title,parents,adaGenerated)=>({
  id,title,parents,adaGenerated,version:'2',author:'author',publishedAt:'2026-12-20T04:05:00Z',
  proofStats:{axioms:2,theorems:42,confirmed:42,provenance:'library'}
});
const logic={...book('logic','Basic Logic',[],true),structure:'S',standard:true,freeSlots:true};
const sets={...book('sets','Basic Theory of Sets',['old'],false),structure:'U'};
const editions=[
  {...logic,id:'old',latestId:'logic'},logic,sets,
  {...book('numbers','Numbers',['sets'],'true'),structure:'N',standard:'true',freeSlots:'true'}
];
let render;
window.liveCatalogue=show=>{
  render=entries=>show(catalogue(entries),new Map([['old','logic']]));
  render(editions);
};
function checkStructure(selector,value){
  const badges=document.querySelectorAll(selector+' ~ .structureBadge');
  assert(badges.length===Number(!!value),selector+' expected one combined badge or none');
  if(!value)return;
  const badge=badges[0];
  assert(badge.matches('a[href]')&&(badge.dataset.saturationBadge||badge.dataset.structure)===value,
    selector+' expected '+value+', found '+badge.outerHTML);
  assert(badge.pathname.endsWith('/structure.html')&&badge.target==='_blank',selector+' structure guide');
  assert(badge.title===badge.getAttribute('aria-label')&&!badge.parentElement.closest('a'),selector+' accessible link');
  assert(getComputedStyle(badge,'::before').content.includes(value),selector+' visible badge text');
  if(value.includes('A'))assert(badge.title.includes('[ADA]'),selector+' generation credit');
  if(value.startsWith('S'))assert(/saturated/i.test(badge.title),selector+' saturation');
  badge.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
  const box=badge.getBoundingClientRect();
  assert(box.width>=20&&box.height>=20&&badge.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)),
    selector+' structure badge obscured');
  const art=badge.parentElement.querySelector('.monogram')?.getBoundingClientRect();
  if(art?.width)assert(art.bottom<=box.top||art.top>=box.bottom||art.right<=box.left||art.left>=box.right,
    selector+' badge overlaps the cover');
  assert(document.documentElement.scrollWidth<=innerWidth,'Page overflows');
}
function checkEditions(selector){
  assert(document.querySelectorAll(selector).length===3,'Only current editions');
  assert(!find('.adaProofBadge,.freeSlotsBadge,.standardBadge'),'Retired badges still present');
  checkStructure(selector+'[href$="id=logic"]','SA');
  checkStructure(selector+'[href$="id=sets"]','');
  checkStructure(selector+'[href$="id=numbers"]','');
}
if(document.body.dataset.page==='index'){
  library();
  for(const view of ['list','grid']){
    find('#'+view).click();
    checkEditions('#cards.'+view+' .card');
  }
  find('#query').value='logic';
  find('#query').dispatchEvent(new Event('input'));
  const selector='#cards.single .card';
  checkStructure(selector,'SA');
  for(const [record,value] of [
    [{saturationVersion:60,saturationBadge:'S12I1'},'S12I1A'],
    [{saturationVersion:60,saturationBadge:'I2',structure:'U'},'I2A'],
    [{saturationVersion:60,saturationBadge:'S2',adaGenerated:false},'S2'],
    [{structure:'U'},'A'],
    [{adaGenerated:false},'S'],
    [{adaGenerated:false,structure:'?'},'']
  ]){
    render([{...logic,...record}]);
    checkStructure(selector,value);
    assert(!find('.adaProofBadge,.standardBadge,.freeSlotsBadge'),'Stale badges');
  }
}else{
  mapPage();
  checkEditions('.mapnode');
  assert(document.querySelectorAll('.mapEdge').length===2,'Missing inheritance arrows');
  const focus=find('#scope');
  focus.value='logic';
  focus.dispatchEvent(new Event('change'));
  checkStructure('#scope','SA');
  checkStructure('.mapnode.chosen','SA');
  find('#tableView').click();
  checkEditions('.mapTitle');
  checkStructure('.mapRow div a[href$="id=logic"]','SA');
  focus.value='sets';
  focus.dispatchEvent(new Event('change'));
  checkStructure('#scope','');
  render([{...logic,saturationVersion:60,saturationBadge:'S12I1'}]);
  assert(find('#mapDescription [data-saturation-badge="S12I1A"]'),'Missing single theory badge');
}
return {width:innerWidth,page:document.body.dataset.page};
