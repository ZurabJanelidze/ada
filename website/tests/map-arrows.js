// Run via tools/preview_test.py on public/map.html at desktop and phone widths.
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const book=(id,title,...parents)=>({id,title,parents,version:2,adaGenerated:id==='functions',
  proofStats:{axioms:0,theorems:154,confirmed:154,provenance:'library'}});
const books=[
  book('logic','Basic Logic'),
  book('sets','Basic Theory of Sets','logic'),
  book('relations','Relations','sets'),
  book('arithmetic','Arithmetic','logic'),
  book('reals','Real Numbers','arithmetic'),
  book('functions','Functions','relations'),
  book('equivalence','Equivalence Relations','relations','functions'),
  book('posets','Posets','functions'),
  book('categories','Categories','functions','sets','reals'),
  book('ordinals','Ordinals','posets','logic','relations'),
  book('cardinals','Cardinals','ordinals','posets')
];
window.liveCatalogue=render=>render(catalogue(books),new Map());
mapPage();
await wait(100);
const cards=books.map(b=>({...b,rect:document.querySelector('.mapnode[href$="id='+b.id+'"]').getBoundingClientRect()}));
// Some incoming lists include ancestors. Keep both independent parents of
// Categories but omit every shortcut, even across more than two levels.
const missing=new Set([
  'logic>sets','sets>relations','logic>arithmetic','arithmetic>reals',
  'relations>functions','functions>equivalence','functions>posets',
  'functions>categories','reals>categories','posets>ordinals','ordinals>cardinals'
]);
const ports=[];
for(const line of document.querySelectorAll('.mapEdge')){
  const length=line.getTotalLength(),matrix=line.getScreenCTM();
  const point=d=>line.getPointAtLength(d).matrixTransform(matrix);
  const from=point(0),end=point(length),stem=point(length-11);
  const src=cards.find(({rect:r})=>Math.abs(r.bottom-from.y)<1&&from.x>r.left&&from.x<r.right);
  const dst=cards.find(({rect:r})=>r.top-end.y>=6&&r.top-end.y<=12&&end.x>r.left&&end.x<r.right);
  const key=src?.id+'>'+dst?.id;
  assert(missing.delete(key),'Unexpected or repeated connection '+key);
  assert(line.getAttribute('marker-end')&&Math.abs(end.x-stem.x)<.15&&end.y-stem.y>10.8,'Bent tip at '+key);
  assert(ports.every(p=>Math.hypot(p.x-end.x,p.y-end.y)>10),'Overlapping heads at '+key);
  ports.push(end);
  for(let d=1;d<length;d+=5){
    const {x,y}=point(d);
    assert(cards.every(({rect:r})=>x<=r.left||x>=r.right||y<=r.top||y>=r.bottom),'Arrow under a node at '+key)
  }
}
assert(!missing.size,'Missing arrows '+[...missing]);
assert(document.documentElement.scrollWidth<=innerWidth,'Page overflows');
const find=s=>document.querySelector(s);
function choose(selector,value){
  const control=find(selector);
  control.value=value;
  control.dispatchEvent(new Event('change'));
  assert(document.documentElement.scrollWidth<=innerWidth,'Focus controls overflow');
}
const shown=selector=>[...document.querySelectorAll(selector)].map(n=>n.dataset.key||new URL(n.href).searchParams.get('id')).sort().join();
assert(find('#scopeDirection').hidden,'Direction requires a focus');
choose('#scope','functions');
assert(!find('#scopeDirection').hidden&&find('#scopeDirection').value==='both','Default focus should show both directions');
choose('#scopeDirection','inherits');
const parents='functions,logic,relations,sets',children='cardinals,categories,equivalence,functions,ordinals,posets';
assert(shown('.mapnode')===parents&&document.querySelectorAll('.mapEdge').length===3,'Show only prerequisites');
choose('#scopeDirection','inheritors');
assert(shown('.mapnode')===children&&document.querySelectorAll('.mapEdge').length===5,'Show only inheritors');
assert(!find('.mapnode[href$="id=categories"]').title.includes('Real Numbers'),'Unrelated parent in tooltip');
find('#tableView').click();
assert(shown('.mapTitle')===children&&!/Real Numbers|Basic Logic/.test(find('.mapList').textContent),'List reveals a hidden theory');
find('#spaceView').click();
await until(()=>find('.spTheory[data-key=functions]')?.style.transform);
assert(shown('.spTheory')===children,'3D lost direction');
choose('#scopeDirection','inherits');
assert(shown('.spTheory')===parents,'3D should switch direction in place');
choose('#scope','logic');
assert(shown('.spTheory')==='logic','A theory with no prerequisites remains visible');
find('#diagramView').click();
choose('#scope','');
assert(find('#scopeDirection').hidden&&document.querySelectorAll('.mapnode').length===books.length,'Clear focus');
document.querySelector('.graph').scrollIntoView({block:'start'});
return {width:innerWidth,connections:ports.length};
