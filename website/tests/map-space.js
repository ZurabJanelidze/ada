// Use tools/preview_test.py on public/map.html at desktop and phone widths.
// Exercise the real section index and route projection with a small reader model.
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const find=s=>document.querySelector(s);
const count=s=>document.querySelectorAll(s).length;
const node=id=>find('.spNode[data-key="'+id+'"]');
const control=id=>find('button[data-action="'+id+'"]');
const edge=(from,to)=>find('.spaceArcs path[data-from="'+from+'"][data-to="'+to+'"]');
const click=id=>node(id).querySelector('button').click();
const book=(id,title,ancestors=[],version='v2')=>({
  id,title,version,ancestors,parents:ancestors.slice(-1),raw:id,
  proofStats:{formulators:version==='v1'?5:4,theoremFormulators:6,axioms:0,theorems:2,confirmed:2,provenance:'library'}
});
const books=[
  book('logic','Logic'),
  book('sets','Sets',['old']),
  book('functions','Functions',['old','sets'])
];
// Both the catalogue and the section response name the indirect parent.
books[2].parents.push('old');
books[0].structure='U';
books[1].structure='S';
books[1].standard=true;
books[1].freeSlots=true;
books[1].adaGenerated=true;
books[2].structure='N';
books[2].saturationVersion=60;
books[2].saturationBadge='I2';
const earlier={...book('old','Earlier Logic',[],'v1'),structure:'S',standard:true};
window.liveCatalogue=render=>render(catalogue(books),new Map([['old','logic']]));
const requests=[];
let fail=true;
window.fetch=async path=>{
  const id=path.split('/').pop();
  requests.push(id);
  if(id==='sets'&&fail){fail=false;return {ok:false}}
  const publication=[...books,earlier].find(t=>t.id===id);
  return {ok:!!publication,json:async()=>({publication})};
};
window.adaReadingModel=async(id,ancestors)=>{
  const depth=ancestors.length+1;
  const stamp=n=>depth+'.'+n;
  const rows=['Inputs','Outputs'].flatMap((title,i)=>[
    {cluster:'Section',line:'# Section ('+title+'):'},
    {cmd:'theorem',num:String(i+1),stamp:stamp(i+1)}
  ]);
  const units=[{stamp:stamp(1),at:[0],refs:[]},{stamp:stamp(2),at:[1],refs:['1']}];
  // Each book uses its parent's second statement to derive its first.
  const blocks=ancestors.length?[{kind:'proof',runs:[{dest:'1'},{link:'citation'}]}]:[];
  return {rows,blocks,external:{citation:{id:ancestors.at(-1),stamp:(depth-1)+'.2'}},
    verification:{numbers:['1','2'],units,imports:ancestors.map(publicationId=>({publicationId}))}};
};

mapPage();
find('#spaceView').click();
const stage=find('.spaceStage');
const position=id=>node(id).style.transform;
await until(()=>position('sets'));
assert(!requests.length,'Opening 3D must not download all the manuscripts');
assert(count('.spTheory')===3&&count('[data-kind="inherit"]')===2,'Incorrect overview');
assert(edge('logic','sets')&&edge('sets','functions')&&!edge('logic','functions'),
  'Only immediate parents should be linked after resolving edition aliases');
assert(find('.spTheory .mapCounts').textContent==='4+6 formulators 0 axioms 2 theorems','Missing counts');
assert(node('sets').querySelector('a').href.endsWith('id=sets'),'Missing edition link');
assert(count('.spTheory .structureBadge')===2&&!node('logic').querySelector('.structureBadge'),
  'A historical uniformity verdict alone does not justify a current badge');
assert(!find('.spTheory :is(.standardBadge,.freeSlotsBadge,.adaProofBadge)'),'Retired badges shown on 3D map');
const badge=node('sets').querySelector('a.structureBadge[data-saturation-badge="SA"]');
assert(badge?.title&&badge.pathname.endsWith('/structure.html'),'Missing combined badge or guide link');
assert(node('functions').querySelector('[data-saturation-badge="I2"]'),'An unsaturated edition can carry I2');
badge.addEventListener('click',e=>e.preventDefault(),{once:true});
badge.click();
assert(!requests.length&&!node('sets').classList.contains('open'),'Badge opened the theory node');
const direction=(target,key,extra={})=>target.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,...extra}));
function drag(target,x,y){
  // Synthetic events have no native pointer to capture. Send all three
  // events to the same control, as the browser would after capture.
  target.setPointerCapture=()=>{};
  try{
    for(const type of ['pointerdown','pointermove','pointerup']){
      const moving=type!=='pointerdown';
      target.dispatchEvent(new PointerEvent(type,{pointerId:77,bubbles:true,
        clientX:100+(moving?x:0),clientY:100+(moving?y:0)}));
    }
    target.dispatchEvent(new MouseEvent('click',{detail:1,bubbles:true}));
  }finally{delete target.setPointerCapture}
}
const initial=position('sets');
drag(stage,40,20);
await until(()=>position('sets')!==initial);
const afterOrbit=position('sets'),beforeDrag=node('sets').getBoundingClientRect();
drag(node('sets').querySelector('button'),18,-11);
await until(()=>position('sets')!==afterOrbit);
const moved=node('sets').getBoundingClientRect();
assert(Math.abs(moved.x-beforeDrag.x-18)<1&&Math.abs(moved.y-beforeDrag.y+11)<1,
  'Dragging in a rotated view should track the pointer');
assert(!requests.length,'A drag must not toggle the theory');
control('reset').click();
await until(()=>position('sets')===initial);
direction(stage,'ArrowRight');
await until(()=>position('sets')!==initial);
const rotated=position('sets');
control('larger').click();
await until(()=>position('sets')!==rotated);
control('reset').click();
await until(()=>position('sets')===initial);
click('sets');
await until(()=>!control('retry').hidden);
control('retry').click();
await until(()=>edge('sets:s2','functions')?.getAttribute('d'));
assert(requests.filter(id=>id==='sets').length===2,'Retry failed');
assert(count('.spSection')===2&&edge('logic','sets:s1')&&edge('sets:s1','sets:s2'),
  'Missing incoming or internal section dependency');
assert(node('sets:s1').getBoundingClientRect().top>node('sets').getBoundingClientRect().bottom,
  'Sections should appear below the theory');
const group=position('sets'),child=position('sets:s1'),other=position('logic');
direction(node('sets').querySelector('button'),'ArrowRight',{shiftKey:true});
await until(()=>position('sets')!==group);
assert(position('sets:s1')!==child&&position('logic')===other,'Moving a theory should move its own sections');
click('functions');
await until(()=>edge('sets:s2','functions:s1')?.getAttribute('d'));
assert(edge('sets:s2','functions:s1').dataset.kind==='cross','Expected a direct section citation');
click('sets');
click('logic');
await until(()=>edge('old:s2','functions:s1')?.getAttribute('d'));
const route=edge('old:s2','functions:s1');
assert(route.dataset.kind==='route'&&route.getAttribute('marker-end'),'Missing route arrow');
assert(!edge('old','functions'),'Expansion restored an indirect inheritance arrow');
assert(!edge('old:s1','functions:s1'),'Unrelated section included in the comparison');
assert(node('old').querySelector('a').href.endsWith('id=old'),'Must open the exact inherited edition');
assert(!node('old').querySelector('.standardBadge')&&!find('.spSection .structureBadge'),'Incorrect inherited badges');
const previous=node('old').querySelector('.structureBadge');
assert((previous?.dataset.saturationBadge||previous?.dataset.structure)==='S','Earlier edition inherited the latest badge');
assert(node('old').querySelector('.mapFormulators').textContent==='5+6 formulators','Inherited formulator counts');
find('[data-filter="route"]').click();
assert(getComputedStyle(route).display==='none','Route filter does not hide the edge');
find('[data-filter="route"]').click();
assert(getComputedStyle(route).display!=='none','Route filter does not restore the edge');
click('functions:s1');
assert(find('.spaceDetail [data-jump="old:s2"]').textContent.includes('via Sets'),'Missing intermediate theory');
assert(find('.spaceDetail a').href.endsWith('id=functions#item-3.1'),'Incorrect section link');
control('close').click();
control('expand').click();
assert(find('.spaceRoot.enlarged'),'Map failed to enlarge');
direction(stage,'Escape');
assert(!find('.spaceRoot.enlarged'),'Escape failed to restore the map');
assert(document.documentElement.scrollWidth<=innerWidth,'Page overflows');
control('collapse').click();
assert(!count('.spSection')&&count('[data-kind="inherit"]')===2,'Collapse did not restore inheritance');
find('#tableView').click();
assert(!find('.spaceRoot')&&count('.mapTitle')===3,'List not restored');
const row=find('.mapTitle[href$="id=functions"]').closest('.mapRow');
assert(row.querySelector('a[href$="id=sets"]')&&!row.querySelector('a[href$="id=logic"]'),
  'The list should show only the immediate parent of Functions');
find('#diagramView').click();
assert(count('.mapEdge')===2,'2D not restored');
return {width:innerWidth,requests};
