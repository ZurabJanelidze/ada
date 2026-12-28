// Run via tools/preview_test.py with public/arguments.html. Use the real
// embedded kernel and the bundled Paths manuscript, including Cycles.
const el=id=>document.getElementById('am-'+id);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
await until(()=>!el('complexity').disabled);
let space;
const proto=ADAArgumentSpace.Space.prototype,old=proto.paint;
proto.paint=function(){space=this;return old.call(this)};
el('fit').click();
await frame();
const g=space.graph;
el('complexity').click();
assert(el('chart').open,'Open chart');
await until(()=>!g.measuring.size,30000);
await frame();
const book=el('chart-book'),bar=i=>document.querySelectorAll('.ac-bar')[i];
const byLabel=label=>g.order.find(n=>n.label===label);
assert(g.nodes.get(g.root).complexityUnits===167,'Paths transcript');
assert(byLabel('Cycles').complexityUnits===16,'No parent cost');
assert(byLabel('Reachability').complexityUnits===37,'Section sum');
assert(byLabel('Short paths').complexityUnits===37,'Subsections counted once');
assert(byLabel('Subargument 1').complexityUnits===11,'Nested proof');
const a=byLabel('Theorem 1.10 · continuation'),b=byLabel('Theorem-Definition 1.11 · return');
assert(a.statementUnits===11&&a.proofUnits===22&&a.complexityUnits===33,'Separate expression and proof');
const radius=n=>space.points.get(n.id).r;
assert(Math.abs((radius(a)/radius(b))**2-33/43)<.00001,'Projected area follows complexity');
assert(book.value==='paths'&&document.querySelectorAll('.ac-bar').length===12,'One book');
assert(bar(0).title.includes('0.22')&&bar(6).title.includes('No proof'),'Descending proof order and no-proof marker');
assert(parseFloat(bar(0).firstChild.style.height)>parseFloat(bar(2).firstChild.style.height),'Scale');
document.querySelector('[data-metric="depthUnits"]').click();
assert(a.depthUnits===34n&&bar(0).title.includes('Depth 0.34'),'Continuation needs 1.9, which needs 1.7');
assert(b.depthUnits===22n&&byLabel('Axiom 1.2 · identity').depthUnits===null,'Theorem-definition and axiom');
assert(el('chart-axis').textContent==='Proof depth'&&document.querySelector('[data-column="depthUnits"]').getAttribute('aria-sort')==='descending','Rank by depth');
const substantiality=()=>document.querySelector('[data-metric="substantialityUnits"]').click();
substantiality();
assert(el('chart').querySelector('.ac-source strong').textContent.includes('0.0748 = 0.34 × 0.22'),'Show both factors');
assert(el('chart-axis').textContent==='Substantiality','Product axis');
assert(a.substantialityUnits===748n&&b.substantialityUnits===484n,'Proof complexity times depth in ten-thousandths');
assert(bar(0).title.includes('Substantiality 0.0748')&&bar(1).title.includes('Substantiality 0.0484'),'Rank tied proof complexities by their products');
assert(document.querySelector('[data-column="substantialityUnits"]').getAttribute('aria-sort')==='descending','Rank by substantiality');
assert(byLabel('Axiom 1.2 · identity').substantialityUnits===null&&bar(6).title.includes('No proof'),'No substantiality without a proof');
document.querySelector('[data-metric="statementUnits"]').click();
assert(bar(0).title.includes('0.21'),'Expression ranking');
for(const selector of ['[data-metric]','[data-column]']){
  const names=Array.from(el('chart').querySelectorAll(selector),cell=>cell.textContent);
  assert(names.join()==='Proof,Depth,Substantiality,Statement','Ranking controls and columns match '+names);
}
assert(el('chart').querySelector('tbody tr').cells.length===6,'Rank, declaration and four scores');
book.value='cycles';book.dispatchEvent(new Event('change',{bubbles:true}));
assert(document.querySelectorAll('.ac-bar').length===2,'Switch theory');
document.querySelector('[data-metric="depthUnits"]').click();
const round=byLabel('Theorem 2.2 · round trip');
assert(g.edges.some(e=>e.kind==='citation'&&e.to===a.id&&g.contains(round.id,e.from)),
  'Cross-theory citations remain visible on the map');
assert(round.proofUnits===5&&round.depthUnits===5n&&bar(0).title.includes('Depth 0.05')&&bar(1).title.includes('No proof'),
  'The local step costs 0.05 and the inherited proof adds no depth');
substantiality();
assert(round.substantialityUnits===25n&&bar(0).title.includes('Substantiality 0.0025')&&
       el('chart').querySelector('tbody tr').cells[4].title==='0.0025','Local depth times local proof complexity');
const search=el('chart-find');
search.value='round trip';search.dispatchEvent(new Event('input'));
assert(bar(0)&&!bar(1),'Search the ranking');
bar(0).click();el('chart-show').click();await frame();
assert(g.selected.has(byLabel('Theorem 2.2 · round trip').id),'Jump into a folded branch');
assert(el('detail').textContent.includes('0.09'),'Selected value');
el('overview').click();el('inheritors').click();await frame();
assert(space.graph.direction==='inheritors'&&space.graph.nodes.get(space.graph.root).complexityUnits===167,'Theory branch retains its own score');
space.actions.select(['cycles']);
el('complexity').click();await frame();
assert(el('chart-book').value==='cycles','Rank the selected inheritor');
// A long ranking exercises subpixel columns on a phone without having
// to load a published theory. The two metrics reverse the order.
const nodes=new Map([['long',{kind:'root',docId:'long',label:'Long ranking'}]]);
for(let j=0;j<364;j++){
  const proofUnits=364-j,depthUnits=10n**400n+BigInt(j);
  nodes.set(j,{id:j,docId:'long',declaration:true,kind:'theorem',
    label:'Theorem 1.'+(j+1),text:j%2?'odd':'even',proofUnits,depthUnits,
    substantialityUnits:BigInt(proofUnits)*depthUnits,statementUnits:j+1,complexityUnits:365});
}
ADAArgumentChart.open({graph:{root:'long',nodes},docId:'long',jump(){}});
await frame();
const pane=document.querySelector('.ac-scroll'),fit=el('chart-fit');
const visible=i=>{
  const b=bar(i).getBoundingClientRect(),p=pane.getBoundingClientRect();
  return b.width>0&&b.left>=p.left-1&&b.right<=p.right+1;
};
function fitted(count){
  assert(fit.getAttribute('aria-pressed')==='true','Fit all stays active');
  assert(visible(0)&&visible(count-1)&&!bar(count),'Show every column including both endpoints');
  assert(pane.scrollWidth<=pane.clientWidth&&el('chart').scrollWidth<=el('chart').clientWidth,'No horizontal overflow');
}
const width=pane.scrollWidth,height=bar(290).firstChild.getBoundingClientRect().height;
el('chart-zoom-out').click();await frame();
assert(pane.scrollWidth<width,'Zoom out narrows the ranking');
fit.click();await frame();fitted(364);
bar(0).dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));await frame();
const score=bar(363).querySelector('.ac-fill span').getBoundingClientRect();
assert(score.width>0&&score.right<=pane.getBoundingClientRect().right+1,'Last score is visible in the compact view');
const dialog=el('chart');
dialog.style.width='80vw';await frame();fitted(364);
dialog.style.removeProperty('width');await frame();fitted(364);
bar(290).click();el('chart-zoom-in').click();await frame();
assert(pane.scrollWidth>pane.clientWidth&&visible(290)&&bar(290).getAttribute('aria-pressed')==='true',
  'Zoom in keeps the selected bar in view');
assert(bar(290).firstChild.getBoundingClientRect().height===height,'Horizontal zoom preserves bar height');
el('chart-reset').click();await frame();
assert(pane.scrollWidth===width&&visible(290),'Restore the original width at the selection');
fit.click();await frame();fitted(364);
const filter=el('chart-find');
filter.value='even';filter.dispatchEvent(new Event('input'));await frame();fitted(182);
document.querySelector('[data-metric="statementUnits"]').click();await frame();fitted(182);
filter.value='';filter.dispatchEvent(new Event('input'));await frame();fitted(364);
document.querySelector('[data-metric="depthUnits"]').click();await frame();fitted(364);
assert(bar(0).title.startsWith('Theorem 1.364')&&bar(0).title.endsWith('.63'),'Order and display exact large values');
assert(!bar(0).firstChild.style.height.includes('NaN')&&parseFloat(bar(0).firstChild.style.height)>0,'Scale large depths');
substantiality();await frame();fitted(364);
assert(bar(0).title.startsWith('Theorem 1.1 ·')&&bar(363).title.endsWith('.0363'),'Exact large substantiality values');
assert(parseFloat(bar(0).firstChild.style.height)>parseFloat(bar(363).firstChild.style.height),'Scale large products');
el('chart-close').click();el('overview').click();el('complexity').click();await frame();
substantiality();await frame();
assert(document.documentElement.scrollWidth<=innerWidth,'No viewport overflow');
assert(el('chart').getBoundingClientRect().width<=innerWidth,'Chart fits on screen');
return {width:innerWidth,paths:g.nodes.get(g.root).complexityUnits,ranked:document.querySelectorAll('.ac-bar').length};
