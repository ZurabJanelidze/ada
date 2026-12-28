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
const cards=()=>all('.ts-node').length;
const board=q('#ts-board');
const node=i=>'[data-node="'+i+'"] ';
const choose=i=>click('[data-part="p'+i+'"] .ts-choose');
function assign(i,id){
  click(node(i)+'.ts-pick');
  const sel=q('#ts-assign');
  sel.value=id;sel.dispatchEvent(new Event('change',{bubbles:true}));
}
function drag(a,b){
  const at=(type,i)=>{
    const el=q(node(i)),r=el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:2,clientX:r.x+r.width/2,clientY:r.y+r.height/2}));
  };
  at('pointerdown',a);at('pointermove',b);at('pointerup',b);
}
const noOverflow=()=>{
  const d=document.getElementById('theory-splitter');
  assert(d.scrollWidth<=innerWidth+1,'Dialog overflows');
  for(const el of all('.ts-toolbar,.ts-head,#ts-aside,.ts-part,.ts-final')){
    if(el.offsetWidth)assert(el.scrollWidth<=el.clientWidth+1,'Overflowing '+el.className+' '+el.scrollWidth+' > '+el.clientWidth);
  }
};
assert(cards()===6&&q('#ts-review').disabled,'Wrong initial graph');
assert(all('#ts-edges path').length===5,'Wrong projected links');
noOverflow();
if(mode==='initial')return {visible:cards()};
act('draw');drag(0,4);
assert(content().includes('4 results'),'Drawing missed neighbouring cells');
choose(2);act('fill');
assert(!q('#ts-review').disabled&&q('.ts-valid'),'Expected valid partition');
assert(all('.ts-links li').length===1,'Expected one part link');
if(mode==='parts')return {visible:cards(),paragraph:content()};
act('tree');assert(all('[data-theory]').length===2&&all('#ts-edges path').length===1,'Part graph did not aggregate');
if(mode==='tree')return {visible:cards()};
act('tree');
drag(0,12);
assert(q('#ts-review').disabled&&content().includes('cycle'),'Opposing arrows must block a split');
act('undo');assert(!q('#ts-review').disabled,'Undo did not repair cycle');
act('redo');assert(q('#ts-review').disabled,'Redo did not restore cycle');
act('undo');
click(node(0)+'.ts-toggle');click(node(1)+'.ts-toggle');
assert(cards()===9,'Missing descendants');
assign(2,'p2');
assert(q('#ts-review').disabled,'Leaf assignment did not propagate');
click(node(0)+'.ts-toggle');
assert(cards()===6&&!q('#ts-review').disabled,'Collapse did not reset descendants');
const find=q('#ts-find');
find.value='Theorem 1.2';find.dispatchEvent(new Event('input',{bubbles:true}));
click('[data-find="3"]');
assert(q(node(3)+'.ts-pick').getAttribute('aria-pressed')==='true','Search did not reveal result');
click('.ts-connections [data-find="2"]');
assert(q(node(2)+'.ts-pick').getAttribute('aria-pressed')==='true','Could not follow a dependency');
click('[data-level="2"]');
assert(cards()===24&&all('#ts-edges path').length===11,'Result projection');
if(mode==='results')return {visible:cards()};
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
if(mode==='metadata')return {visible:cards()};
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
