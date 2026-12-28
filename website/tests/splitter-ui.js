// Run with tools/preview_test.py public/index.html /tmp/split.png 1360 870 tests/splitter-ui.js
// The callbacks are in-memory fixtures. This exercises no account or network.
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const q=s=>document.querySelector('#theory-splitter '+s);
const all=s=>[...document.querySelectorAll('#theory-splitter '+s)];
const click=s=>{const e=q(s);assert(e&&!e.disabled,'Unavailable '+s);e.click()};
const act=name=>click('[data-action="'+name+'"]');
await Promise.all(['css','js'].map(ext=>new Promise((ok,fail)=>{
  const el=document.createElement(ext==='css'?'link':'script');
  const url='assets/theory-splitter.'+ext;
  if(ext==='css'){el.rel='stylesheet';el.href=url}else el.src=url;
  el.onload=ok;el.onerror=fail;document.head.append(el);
})));
let reviewed,commits=0,failPreview=false,failCommit=false,abortTest=false,aborted=false;
const nodes=[],edges=[];
const sections=['Sets and elements','Subsets','Intersections','Unions','Complements','Ordered pairs'];
for(let i=0;i<sections.length;i++){
  nodes.push({id:'s'+i,parent:null,kind:'section',label:sections[i]},
    {id:'h'+i,parent:'s'+i,kind:'subsection',label:'Basic properties'},
    {id:'a'+i,parent:'h'+i,kind:'result',label:'Definition '+(i+1)+'.1',text:'A defining property'},
    {id:'b'+i,parent:'h'+i,kind:'result',label:'Theorem '+(i+1)+'.2',text:'An immediate consequence'});
  edges.push({from:'a'+i,to:'b'+i});
  if(i)edges.push({from:'b'+(i-1),to:'a'+i});
}
const dependents=[{id:'d1',title:'Relations',version:'v5',previousVersion:'v4'}];
const savedPlan={parts:[{id:'p1',title:'Sets',abstract:'Part one',msc:'03E10'},{id:'p2',title:'Pairs',abstract:'Part two',msc:'03E41'}],
  assignments:Object.fromEntries(nodes.filter(n=>n.kind==='result').map(n=>[n.id,+n.id.slice(1)>2?'p2':'p1']))};
await window.openTheorySplitter({
  item:{id:'sample',title:'Basic Theory of Sets',version:'v6'},
  load:async()=>({nodes,edges,dependents,savedPlan}),
  preview:async(plan,report,signal)=>{
    report('Checking the revised editions…');
    assert(!signal.aborted,'Review aborted');
    if(abortTest){
      await new Promise(ok=>signal.onabort=()=>{aborted=true;ok()});
      throw Error('Cancelled');
    }
    if(failPreview)throw Error('Unable to verify a proof');
    reviewed=plan;
    return {parts:plan.parts.map(p=>({...p,count:6,parents:p.id==='p2'?['p1']:[]})),dependents};
  },
  commit:async(plan,report)=>{
    assert(plan===reviewed,'Committing a different plan');
    report('Publishing…');
    if(failCommit)throw Error('Stale edition');
    commits++;
    return {parts:plan.parts,dependents};
  }
});
await wait(80);
const mode=new URL(location.href).searchParams.get('split');
const content=()=>q('#ts-aside').innerText;
const nodeCount=()=>all('.ts-node').length;
const board=q('#ts-board');
const node=i=>'[data-node="'+i+'"] ';
const part=i=>'[data-theory="p'+i+'"] ';
const choose=i=>click('[data-part="p'+i+'"] .ts-choose');
const contents=()=>q('#ts-contents:not([hidden])');
function inspect(selector){
  q(selector).dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
  const pane=contents();
  assert(pane&&pane.clientHeight>0,'Clicking '+selector+' did not show the contents tree');
  const [x,y]=center(selector),box=pane.getBoundingClientRect();
  assert(x<box.left||x>box.right||y<box.top||y>box.bottom,'The contents cover the selected node');
  return pane;
}
function escapeContents(){
  const pane=contents();
  const key=new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true});
  // Synthetic key events do not initiate the browser's dialog cancellation.
  if(pane.dispatchEvent(key)&&contents())
    document.getElementById('theory-splitter').dispatchEvent(new Event('cancel',{cancelable:true}));
  assert(!contents()&&document.getElementById('theory-splitter')?.open,'Escape should only close the contents');
}
function assign(i,id){
  click(node(i)+'.ts-pick');
  const sel=q('#ts-assign');
  sel.value=id;sel.dispatchEvent(new Event('change',{bubbles:true}));
}
function center(selector){
  const r=q(selector).getBoundingClientRect();
  return [r.x+r.width/2,r.y+r.height/2];
}
const closeTo=([x,y],[u,v])=>Math.hypot(x-u,y-v)<1.5;
function pointer(type,[clientX,clientY],el=board){
  el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:2,pointerType:'mouse',
    buttons:type==='pointerdown'||type==='pointermove'?1:0,clientX,clientY}));
}
function drawAround(i,scale=1){
  act('draw');
  const [x,y]=center(node(i)),pad=Math.max(10,q(node(i)).getBoundingClientRect().width*scale);
  pointer('pointerdown',[x-pad,y-pad]);
  pointer('pointermove',[x+pad,y+pad]);
  pointer('pointerup',[x+pad,y+pad]);
}
function loopAround(i){
  act('draw');
  const [x,y]=center(node(i)),radius=Math.max(16,q(node(i)).getBoundingClientRect().width);
  const start=[x+radius,y];
  pointer('pointerdown',start);
  for(let k=1;k<=12;k++){
    const angle=k*Math.PI/6;
    pointer('pointermove',[x+radius*Math.cos(angle),y+radius*Math.sin(angle)]);
  }
  pointer('pointerup',start);
  const shape=all('#ts-regions path').at(-1).getAttribute('d');
  assert(shape.endsWith('Z')&&!/[HV]/i.test(shape),'Closed freehand loop became a rectangle');
  assert(q(node(i)+'.ts-pick').textContent==='1','Freehand loop missed the enclosed node');
}
function paths(){
  return all('#ts-edges path').map(edge=>{
    const d=edge.getAttribute('d');
    assert(/[QC]/i.test(d)&&!/[HV]|NaN|Infinity/i.test(d),'Expected a smooth curve, got '+d);
    assert(edge.getAttribute('marker-end')||getComputedStyle(edge).markerEnd!=='none','Missing direction marker');
    return d;
  });
}
function checkName(selector,text){
  const dot=q(selector).getBoundingClientRect(),name=q(selector+'.ts-label');
  assert(Math.abs(dot.width-dot.height)<1&&dot.width>0&&q(selector).offsetWidth<48,'Expected a compact round node');
  assert(name&&name.textContent.includes(text),'Missing name next to '+selector);
  const [x,y]=center(selector+'.ts-label');
  assert(x<dot.left||x>dot.right||y<dot.top||y>dot.bottom,'Name sits inside the node');
}
async function moveName(i){
  const selector=node(i),caption=selector+'.ts-caption',name=selector+'.ts-label';
  const origin=center(selector),owner=q(selector+'.ts-pick').textContent,links=paths();
  const [x,y]=origin;
  // Force a side change even if automatic placement starts above the node.
  for(const side of [1,-1]){
    const target=[x,y+side*46];
    pointer('pointerdown',center(caption),q(caption));
    pointer('pointermove',target);pointer('pointerup',target);
    await wait(50);
    const [u,v]=center(name);
    assert(Math.abs(u-x)<1.5&&side*(v-y)>0,'Name did not move to the chosen side');
    assert(closeTo(center(selector),origin)&&q(selector+'.ts-pick').textContent===owner,
      'Moving a name changed the node position or its part');
    assert(paths().every(d=>links.includes(d)),'Moving a name displaced a connector');
  }
}
async function freeMove(selector,other,cancel=false){
  const start=center(selector),end=[start[0]+13,start[1]-9],fixed=center(other);
  const original=paths();
  pointer('pointerdown',start,q(selector+'.ts-pick'));
  pointer('pointermove',end);
  await wait(50);
  assert(closeTo(center(selector),end),'Node did not follow a small drag');
  const live=paths();
  assert(live.length===original.length&&original.filter(d=>!live.includes(d)).length===1,
    'Only the incident arrow should change during a drag');
  pointer(cancel?'pointercancel':'pointerup',end);
  await wait(50);
  assert(closeTo(center(selector),cancel?start:end),cancel?'Cancel lost the original position':'Node snapped on release');
  assert(closeTo(center(other),fixed),'A stationary node moved during the drag');
  assert(!contents(),'Dragging a node opened its contents');
  if(cancel)assert(paths().every(d=>original.includes(d)),'Cancelled drag left a displaced arrow');
}
const noOverflow=()=>{
  const d=document.getElementById('theory-splitter');
  assert(d.scrollWidth<=innerWidth+1,'Dialog overflows');
  for(const el of all('.ts-toolbar,.ts-head,#ts-aside,.ts-part,.ts-final')){
    if(el.offsetWidth)assert(el.scrollWidth<=el.clientWidth+1,'Overflowing '+el.className+' '+el.scrollWidth+' > '+el.clientWidth);
  }
};
assert(nodeCount()===6&&q('#ts-review').disabled,'Wrong initial graph');
assert(paths().length===5,'Wrong projected links');
checkName(node(0),sections[0]);
noOverflow();
if(mode==='initial')return {visible:nodeCount()};
await freeMove(node(0),node(4),true);
await freeMove(node(0),node(4));
checkName(node(0),sections[0]);
// Use the actual on-screen centers so these gestures also test zoomed views.
drawAround(0);loopAround(4);
assert(q('[data-part="p1"]').innerText.includes('4 results'),'Drawing did not assign both headings');
await moveName(4);
choose(2);drawAround(12,1.75);act('fill');
assert(!q('#ts-review').disabled&&q('.ts-valid'),'Expected valid partition');
assert(all('.ts-links li').length===1,'Expected one part link');
if(mode==='parts')return {visible:nodeCount(),paragraph:content()};
// Inspecting a heading or folding a branch inside the pane is independent
// of opening a branch of the graph or changing its owners.
await wait(0); // Allow the previous drag's click suppression to finish.
const beforeBrowse=paths(),owners=()=>all('.ts-pick').map(e=>e.textContent).join(',');
const originalOwners=owners();
const pane=inspect(node(0)+'.ts-pick');
assert(pane.innerText.includes(sections[0])&&pane.innerText.includes('Basic properties')&&
  pane.innerText.includes('Definition 1.1')&&pane.innerText.includes(nodes[2].text)&&
  pane.innerText.includes(nodes[3].text)&&!pane.innerText.includes('Definition 2.1'),
  'The contents tree should show only the selected section, with its full statements');
if(mode==='contents')return {visible:nodeCount(),contents:pane.innerText};
const branch=[...pane.querySelectorAll('details')].find(el=>el.querySelector('summary')?.textContent.includes('Basic properties'));
assert(branch?.open,'Expected an open subsection in the contents');
branch.querySelector('summary').click();
assert(!branch.open&&!pane.innerText.includes(nodes[2].text),'The subsection did not fold within the pane');
assert(nodeCount()===6&&q(node(0)+'.ts-toggle').getAttribute('aria-expanded')==='false'&&
  q(node(0)+'.ts-pick').getAttribute('aria-pressed')==='true'&&originalOwners===owners()&&
  paths().every(d=>beforeBrowse.includes(d)),'Browsing the contents changed the graph or assignments');
act('closeContents');assert(!contents(),'Close did not dismiss the contents');
assert(inspect(node(4)+'.ts-caption').innerText.includes('Theorem 2.2'),'A label click opened the wrong contents');
escapeContents();
act('tree');assert(all('[data-theory]').length===2&&paths().length===1,'Part graph did not aggregate');
checkName(part(1),'Part 1');
if(mode==='tree')return {visible:nodeCount()};
await freeMove(part(1),part(2));
const partPane=inspect(part(2)+'.ts-pick');
assert(partPane.innerText.includes('Theorem 3.2')&&partPane.innerText.includes('Theorem 6.2')&&
  !partPane.innerText.includes('Theorem 2.2'),'Part contents did not respect the partition');
const scroll=partPane.querySelector('.ts-contents-body');
assert(scroll&&['auto','scroll'].includes(getComputedStyle(scroll).overflowY),'Contents have no vertical scrolling');
if(mode==='part-contents')return {visible:nodeCount(),contents:partPane.innerText};
// Exercise independent scrolling even if the entire fixture fits a tall display.
const previousMaxHeight=scroll.style.maxHeight;
scroll.style.maxHeight='90px';
scroll.scrollTop=60;
assert(scroll.scrollTop>0,'The contents cannot scroll');
const zoom=q('#ts-zoom').textContent;
scroll.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:100}));
assert(q('#ts-zoom').textContent===zoom,'Scrolling the contents zoomed the graph');
scroll.style.maxHeight=previousMaxHeight;
act('closeContents');
act('tree');
// A drop on another node's region transfers ownership without a swap.
const target=center(node(12));
pointer('pointerdown',center(node(0)),q(node(0)+'.ts-pick'));
pointer('pointermove',target);pointer('pointerup',target);
await wait(50);
assert(closeTo(center(node(12)),target),'The target node swapped places');
assert(q('#ts-review').disabled&&content().includes('cycle'),'Opposing arrows must block a split');
act('undo');assert(!q('#ts-review').disabled,'Undo did not repair cycle');
act('redo');assert(q('#ts-review').disabled,'Redo did not restore cycle');
act('undo');
inspect(node(0)+'.ts-pick');
click(node(0)+'.ts-toggle');
assert(!contents()&&nodeCount()===7,'Expand should close the pane and open the graph branch');
click(node(1)+'.ts-toggle');
assert(nodeCount()===9,'Missing descendants');
const resultPane=inspect(node(3)+'.ts-pick');
assert(resultPane.innerText.includes(nodes[3].text)&&!resultPane.innerText.includes(nodes[2].text),
  'The result pane should contain the selected statement only');
act('closeContents');
assign(2,'p2');
assert(q('#ts-review').disabled,'Leaf assignment did not propagate');
click(node(0)+'.ts-toggle');
assert(nodeCount()===6&&!q('#ts-review').disabled,'Collapse did not reset descendants');
const find=q('#ts-find');
find.value='Theorem 1.2';find.dispatchEvent(new Event('input',{bubbles:true}));
click('[data-find="3"]');
assert(q(node(3)+'.ts-pick').getAttribute('aria-pressed')==='true','Search did not reveal result');
click('.ts-connections [data-find="2"]');
assert(q(node(2)+'.ts-pick').getAttribute('aria-pressed')==='true','Could not follow a dependency');
click('[data-level="2"]');
assert(nodeCount()===24&&paths().length===11,'Result projection');
if(mode==='results')return {visible:nodeCount()};
click('[data-level="0"]');
act('add');
assert(q('#ts-review').disabled,'Empty part must block a split');
click('[data-part="p3"] [data-action=edit]');act('remove');
act('review');
assert(q('#ts-cover input[name=title]')&&!reviewed,'Require a cover before reviewing');
function fill(id,title,continues=false){
  if(!q('#ts-cover'))click('[data-part="'+id+'"] [data-action=edit]');
  for(const [key,value] of Object.entries({title,abstract:'Foundations of set theory.',msc:'03E10'})){
    const input=q('[name="'+key+'"]');
    input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  if(continues)click('[name="series"]');
  click('#ts-cover [type=submit]');
}
noOverflow();
if(mode==='metadata')return {visible:nodeCount()};
fill('p1','Sets');fill('p2','Pairs',true);
assert(!q('#ts-cover'),'Cannot save details');
abortTest=true;act('review');act('cancel');await wait(10);
assert(aborted&&!q('#ts-work').hidden&&!commits,'Cancelled review must restore graph');
abortTest=false;failPreview=true;act('review');await wait(20);
assert(!q('#ts-notice').hidden&&!q('#ts-work').hidden&&!commits,'Failed review should preserve the plan');
failPreview=false;act('review');await wait(20);
assert(reviewed.parts[0].id==='p2'&&reviewed.parts[0].title==='Pairs'&&Object.values(reviewed.assignments).filter(s=>s==='p1').length===4,'Wrong plan');
assert(!commits&&q('[data-action=commit]'),'Review must precede commit');
noOverflow();
if(mode==='review')return {reviewed};
act('back');act('restore');act('review');await wait(20);
assert(JSON.stringify(reviewed)===JSON.stringify(savedPlan),'Staged review changed');
failCommit=true;act('commit');await wait(20);
assert(!q('#ts-notice').hidden&&!q('#ts-work').hidden&&!commits,'Failed publication lost the plan');
failCommit=false;act('review');await wait(20);act('commit');await wait(20);
assert(commits===1&&all('.ts-editions a').length===3,'Publication links missing');
noOverflow();
act('close');
await wait(100);
assert(!document.getElementById('theory-splitter'),'Did not close');
return {commits,reviewed};
