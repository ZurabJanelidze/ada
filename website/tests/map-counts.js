// Run via tools/preview_test.py on public/map.html at desktop and phone widths.
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const find=s=>document.querySelector(s);
const book=(id,title,parents,axioms,theorems,formulators,theoremFormulators)=>({
  id,title,version:'v2',author:'author',parents,publishedAt:'2026-12-20T04:05:00Z',
  proofStats:{formulators,theoremFormulators,axioms,theorems,confirmed:theorems,provenance:'library'}
});
const fixtures=[
  {...book('old','Earlier edition',[],5,31),latestId:'logic'},
  book('logic','Basic Logic',[],0,185,0,0),
  book('sets','Basic Theory of Sets',['old'],6,167,4,17),
  book('arithmetic','Foundations of Arithmetic',['sets'],1,1,5,0),
  book('ordinals','Ordinals',['sets'],2,1000),
  {...book('other','Other Theory',['sets']),proofStats:null}
];
window.liveCatalogue=render=>render(catalogue(fixtures),new Map([['old','logic']]));
mapPage();
await wait(100);
function checkCounts(type,id,expected){
  const link=find(type+'[href$="id='+id+'"]'),counts=link?.querySelector('.mapCounts');
  assert(counts?.textContent===expected,id+' counts '+counts?.textContent);
  const outer=link.getBoundingClientRect();
  for(const part of [counts,...counts.children]){
    const box=part.getBoundingClientRect();
    assert(box.height>0&&box.left>=outer.left&&box.right<=outer.right&&
      box.top>=outer.top&&box.bottom<=outer.bottom,id+' counts outside '+type);
  }
}
function checkAll(type){
  assert(document.querySelectorAll(type).length===5,'Only current editions should appear');
  checkCounts(type,'logic','0+0 formulators 0 axioms 185 theorems');
  checkCounts(type,'sets','4+17 formulators 6 axioms 167 theorems');
  checkCounts(type,'arithmetic','5+0 formulators 1 axiom 1 theorem');
  checkCounts(type,'ordinals','— formulators 2 axioms 1,000 theorems');
  checkCounts(type,'other','Counts unavailable');
  assert(document.documentElement.scrollWidth<=innerWidth,'Page overflows');
}
checkAll('.mapnode');
assert(document.querySelectorAll('.mapEdge').length===4,'Missing pinned edge');
find('#tableView').click();
checkAll('.mapTitle');
find('#diagramView').click();
const focus=find('#scope');
focus.value='arithmetic';
focus.dispatchEvent(new Event('change'));
assert(document.querySelectorAll('.mapnode').length===3,'Focus excludes siblings');
checkCounts('.mapnode.chosen','arithmetic','5+0 formulators 1 axiom 1 theorem');
checkCounts('.mapnode','logic','0+0 formulators 0 axioms 185 theorems');
return {width:innerWidth};
