// Run via tools/preview_test.py on public/map.html at desktop and phone widths.
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const find=s=>document.querySelector(s);
const all=s=>Array.from(document.querySelectorAll(s));
const book=(id,title,earlier=[],parents=[])=>({id,title,parents,extends:earlier,version:2,raw:id,
  proofStats:{axioms:0,theorems:45,formulators:2,theoremFormulators:3}});
const books=[
  book('star','The star inequality',['one','early']),
  book('one','One-sided bound',['old','early']),
  book('early','Prime sums'),
  book('logic','Logic'),
  book('sets','Sets',['logic'],['logic'])
];
const requests=[];
window.liveCatalogue=render=>render(catalogue(books),new Map([['old','early']]));
window.fetch=async url=>{
  const id=url.split('/').at(-1);requests.push(id);
  return {ok:true,json:async()=>({publication:books.find(t=>t.id===id)})};
};
window.adaReadingModel=async()=>({
  rows:[{cmd:'theorem',num:'1',stamp:'1.1'}],blocks:[],external:{},
  verification:{numbers:['1'],units:[{stamp:'1.1',at:[0],refs:[]}],imports:[]}
});
mapPage();
await wait(100);
const rect=id=>find('.mapnode[href$="id='+id+'"]').getBoundingClientRect();
const geometry=line=>{
  const length=line.getTotalLength(),matrix=line.getScreenCTM();
  const point=d=>line.getPointAtLength(d).matrixTransform(matrix);
  return {length,point,start:point(0),end:point(length),stem:point(length-11)};
};
function inspect(){
  for(const line of all('.mapEdge')){
    const {kind,from,to}=line.dataset,up=kind==='extends';
    const {length,point,start,end,stem}=geometry(line);
    assert(Math.abs(start.y-rect(from)[up?'top':'bottom'])<1,'Wrong source '+from);
    assert(Math.abs(end.y-rect(to)[up?'bottom':'top']-(up?8:-8))<1,'Wrong target '+to);
    assert(line.hasAttribute('marker-end')&&Math.abs(stem.x-end.x)<.15&&(up?stem.y-end.y>10.8:end.y-stem.y>10.8),'Wrong direction '+from);
    const cards=all('.mapnode').map(node=>node.getBoundingClientRect());
    for(let d=1;d<length;d+=4){
      const p=point(d);
      assert(cards.every(r=>p.x<=r.left||p.x>=r.right||p.y<=r.top||p.y>=r.bottom),'Line underneath a card');
    }
  }
}
inspect();
const ext='.mapEdge[data-kind=extends]',inh='.mapEdge[data-kind=inherit]';
assert(all(ext).length===4&&all(inh).length===1,'Missing or repeated connections');
assert(getComputedStyle(find(ext)).stroke!==getComputedStyle(find(inh)).stroke,'Extension colour');
assert(getComputedStyle(find(ext)).stroke===getComputedStyle(find('#mapExtensionHead path')).fill,'Arrowhead colour');
assert(find('.mapnode[href$="id=one"] .visuallyHidden').textContent.includes('Extends Prime sums'),'Accessible 2D relation');
assert(find('.mapnode[href$="id=early"] .visuallyHidden').textContent.includes('Extended by'),'Accessible inverse');
find('#scope').value='sets';find('#scope').dispatchEvent(new Event('change'));
const direction=find('#scopeDirection');
direction.value='inherits';direction.dispatchEvent(new Event('change'));
assert(all('.mapnode').length===2&&find(inh)&&!find(ext),'One direction excludes even parallel extensions');
find('#tableView').click();
assert(!find('.mapExtension'),'Extension in directional list');
find('#diagramView').click();
direction.value='both';direction.dispatchEvent(new Event('change'));
assert(find(ext)&&find(inh),'Both directions restores extensions');
find('#scope').value='one';find('#scope').dispatchEvent(new Event('change'));
assert(all('.mapnode').length===3&&all(ext).length===3&&!find(inh),'Focus includes only extension chain');
inspect();
find('#tableView').click();
const row=find('.mapTitle[href$="id=one"]').closest('.mapRow');
assert(row.querySelector('.mapExtension').textContent.includes('Extends Prime sums'),'List extension');
assert(row.textContent.includes('Extended by The star inequality'),'List inverse');
assert(row.textContent.includes('Inherits —'),'An extension must not become inheritance');
assert(document.documentElement.scrollWidth<=innerWidth,'List overflows');
find('#spaceView').click();
const arc='.spaceArcs [data-kind=extends][data-from=one][data-to=early]';
await until(()=>find(arc)?.getAttribute('d'));
const {start,end,stem}=geometry(find(arc));
assert(start.y>end.y&&stem.y>end.y,'3D extension direction');
assert(find('.spNode[data-key=one] button').getAttribute('aria-description').includes('Extends Prime sums'),'Accessible 3D relation');
find('[data-filter=extends]').click();
assert(getComputedStyle(find(arc)).display==='none','Filter extensions');
find('[data-filter=extends]').click();
find('.spNode[data-key=early] button').click();
await until(()=>find('.spSection'));
assert(requests.join()==='early','Extending theories must not load as descendants');
find('.spNode[data-key=one] button').click();
await until(()=>all('.spSection').length===2&&find(arc)?.getAttribute('d'));
assert(requests.join()==='early,one','Extensions never request a pinned edition');
assert(!find('.spaceArcs path[data-kind=cross]')&&find(arc),'No inferred section dependencies');
assert(document.documentElement.scrollWidth<=innerWidth,'3D overflows');
find('#diagramView').click();
find('#scope').value='';find('#scope').dispatchEvent(new Event('change'));
inspect();
assert(document.documentElement.scrollWidth<=innerWidth,'Diagram overflows');
find('.mapPage h1').scrollIntoView({block:'start'});
return {width:innerWidth,extensions:all(ext).length,requests};
