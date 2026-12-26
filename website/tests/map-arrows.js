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
  book('categories','Categories','functions','sets'),
  book('ordinals','Ordinals','posets','logic','relations'),
  book('cardinals','Cardinals','ordinals','posets')
];
window.liveCatalogue=render=>render(catalogue(books),new Map());
mapPage();
await wait(100);
const cards=books.map(b=>({...b,rect:document.querySelector('.mapnode[href$="id='+b.id+'"]').getBoundingClientRect()}));
const missing=new Set(books.flatMap(b=>b.parents.map(p=>p+'>'+b.id)));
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
document.querySelector('.graph').scrollIntoView({block:'start'});
return {width:innerWidth,connections:ports.length};
