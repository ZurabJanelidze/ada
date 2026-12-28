// The graph has one movable card per visible heading or result. A collapsed
// heading owns every result below it. The server derives the edges again
// from the manuscript and receives only the final result-to-part map.
(() => {
  'use strict';
  const W=226,H=116;
  const cell=([x,y])=>x+','+y;
  const count=(n,s)=>n+' '+s+(n===1?'':'s');
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const path=(d,size=17)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+d+'"/></svg>';
  const icons={
    split:path('M4 12h5q3 0 3-3V8q0-3 3-3h6m-3-3 3 3-3 3M9 12q3 0 3 3v1q0 3 3 3h6m-3-3 3 3-3 3',24),
    close:path('M6 6l12 12M6 18 18 6',21),undo:path('M8 4 3 9l5 5M4 9h10a6 6 0 0 1 0 12h-4'),
    redo:path('M16 4l5 5-5 5M20 9H10a6 6 0 0 0 0 12h4'),
    draw:path('M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4M12 4h.1M12 20h.1M4 12h.1M20 12h.1'),
    fit:path('M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M9 9h6v6H9z'),
    edit:path('m4 15 13-13 5 5L9 20l-6 1 1-6zm10-10 5 5'),
    add:path('M5 12h14M12 5v14'),less:path('M5 12h14'),
    next:path('M4 12h16m-7-7 7 7-7 7'),back:path('M20 12H4m7-7-7 7 7 7'),
    tick:path('M4 12l5 5L20 6'),zoom:path('M20 20l-4-4m2-6a7 7 0 1 1-14 0 7 7 0 0 1 14 0')
  };
  const palette=['#66dece','#ff9ec3','#ffcc73','#bda6ff','#84c8ff','#c3e383','#ff987e'];
  const tint=i=>palette[i]||'hsl('+Math.round(i*137.508%360)+' 75% 76%)';
  const complete=part=>part.title.trim()&&part.abstract.trim()&&part.msc.trim();
  const normalizeTitle=value=>value.trim().normalize('NFC').toLowerCase().replace(/\s+/g,' ');
  const edition=version=>version?'v'+String(version).replace(/^v/i,''):'';
  const link=entry=>'<a href="publication.html?id='+encodeURIComponent(entry.id)+'">'+esc(entry.title)+'</a>';

  // No orientation is imposed on a tree. A join is valid. Opposing arrows
  // and longer cycles, even if created only by folding results, are not.
  function treeStatus(ids,links,counts,remaining){
    if(remaining)return count(remaining,'result')+' still need'+(remaining===1?'s':'')+' a part.';
    if(ids.some(id=>!counts.get(id)))return 'Each part needs at least one result.';
    const parent=new Map(ids.map(id=>[id,id]));
    function root(id){while(parent.get(id)!==id)id=parent.get(id);return id}
    for(const {from,to} of links){
      if(root(from)===root(to))return 'These parts form a cycle. Move results until there is a single path between each pair of parts.';
      parent.set(root(from),root(to));
    }
    return links.length===ids.length-1?'':'The parts are disconnected. Each part must connect to the tree through a citation or a formulator.';
  }

  // Route longer arrows through the space between cards.
  function route(a,b,index){
    const [x,y]=[a[0]*W,a[1]*H],[u,v]=[b[0]*W,b[1]*H];
    const dx=Math.sign(u-x),dy=Math.sign(v-y),k=(index%5-2)*3;
    if(y===v&&Math.abs(x-u)===W)return 'M'+(x+dx*90)+' '+(y+k)+'H'+(u-dx*94);
    if(x===u&&Math.abs(y-v)===H)return 'M'+(x+k)+' '+(y+dy*36)+'V'+(v-dy*40);
    if(x===u){
      const mid=x+dy*(W/2+k);
      return 'M'+(x+dy*90)+' '+(y+k)+'H'+mid+'V'+(v-k)+'H'+(u+dy*94);
    }
    const side=dy||-dx,mid=v-side*(H/2+k);
    return 'M'+(x+dx*90)+' '+(y+k)+'H'+(x+dx*(W/2+k))+'V'+mid+'H'+(u+k)+'V'+(v-side*40);
  }
  function marker(name,color){
    return '<marker id="ts-'+name+'" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10L2 5Z" fill="'+color+'"/></marker>';
  }

  window.openTheorySplitter=async function({item,load,preview,commit}){
    if(document.getElementById('theory-splitter'))return;
    const dialog=document.createElement('dialog');
    dialog.id='theory-splitter';
    dialog.setAttribute('aria-labelledby','ts-title');
    const $=id=>dialog.querySelector('#ts-'+id);
    const action=(id,label,html,cls='ts-icon')=>'<button type="button" class="'+cls+'" data-action="'+id+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+html+'</button>';
    const version=edition(item.version);
    dialog.innerHTML=`
      <div class="ts-head">
        <span class="ts-symbol">${icons.split}</span>
        <div class="ts-heading"><h2 id="ts-title">Split theory</h2><p>${esc(item.title)} ${esc(version)}</p></div>
        <div id="ts-tools" hidden>
          ${action('undo','Undo graph change',icons.undo)}${action('redo','Redo graph change',icons.redo)}
          <button type="button" id="ts-review" data-action="review" class="btn dark">Review split ${icons.next}</button>
        </div>
        ${action('close','Close theory splitter',icons.close)}
      </div>
      <div id="ts-work" hidden>
        <div class="ts-main">
          <div class="ts-toolbar">
            <div class="ts-switch" role="group" aria-label="Expand to">
              <button data-level="0">Sections</button><button data-level="1">Subsections</button><button data-level="2">Results</button>
              <button id="ts-tree" data-action="tree" title="View dependencies between parts">Parts</button>
            </div>
            <button type="button" data-action="draw" id="ts-draw" aria-pressed="false">${icons.draw}<span>Draw region</span></button>
          </div>
          <div id="ts-board" role="group" aria-label="Dependence graph" tabindex="0">
            ${action('skip','Skip to part controls','Skip to part controls','ts-shortcut btn')}
            <div id="ts-plane">
              <svg id="ts-overlay" width="1" height="1" aria-hidden="true">
                <defs>${marker('arrow','#b2bad6')}${marker('focus','#fff4ad')}</defs>
                <g id="ts-regions"></g><g id="ts-edges"></g><g id="ts-ghost"></g>
              </svg>
              <div id="ts-nodes"></div>
            </div>
            <div id="ts-guide"></div>
            <div class="ts-camera">
              ${action('out','Zoom out',icons.less)}<span id="ts-zoom"></span>${action('in','Zoom in',icons.add)}
              ${action('fit','Fit graph to window',icons.fit)}
            </div>
          </div>
          <div id="ts-detail"></div>
        </div>
        <aside id="ts-aside" aria-label="New theories"></aside>
      </div>
      <div id="ts-screen" tabindex="-1"></div>
      <div id="ts-notice" role="alert" hidden><span></span>${action('hide','Dismiss message',icons.close)}</div>`;
    document.body.append(dialog);
    const board=$('board'),plane=$('plane'),aside=$('aside'),screen=$('screen');
    let phase='load',request=null,dirty=false;
    const history=[],future=[];
    let nodes=[],source=[],tops=[],leaves=[],edges=[],warnings=[],dependents=[],saved;
    let positions=new Map(),regions=new Map(),expanded=new Set(),selected=null;
    let ids=[],registry=new Map(),serial=0,active,continuation,editing,draw=false;
    let projected=[],summary,drag=null,reviewed=null;
    let partGraph=false,partPositions=new Map();
    const point={x:0,y:0,z:1};
    const meta=id=>registry.get(id);
    const number=id=>ids.indexOf(id)+1;
    const color=id=>id?tint(number(id)-1):'#bec6de';
    const name=id=>meta(id).title.trim()||'Part '+number(id);
    const chip=id=>'<span class="ts-chip" style="--tint:'+color(id)+'">'+number(id)+'</span>';
    const group=i=>nodes[i].kind!=='result';
    const label=i=>nodes[i].label||nodes[i].text||nodes[i].kind;
    const assigned=i=>regions.get(cell(positions.get(i)))||'';
    function changePhase(next){
      phase=next;
      $('work').hidden=$('tools').hidden=phase!=='graph';
      screen.hidden=phase==='graph';
      dialog.querySelector('[data-action="close"]').disabled=phase==='commit';
      $('notice').hidden=true;
      if(!screen.hidden){screen.scrollTop=0;screen.focus({preventScroll:true})}
    }
    function notice(message){
      $('notice').firstElementChild.textContent=message;
      $('notice').hidden=!message;
    }
    function loading(next,message){
      changePhase(next);
      screen.innerHTML='<div class="ts-wait"><progress aria-label="Working"></progress><h3 role="status"></h3>'+
        (next==='commit'?'<p>Keep this window open until all changes are saved.</p>':
          next==='preview'?action('cancel','Return to graph','Cancel review','btn'):'')+'</div>';
      const status=screen.querySelector('h3');
      return text=>{status.textContent=text||message};
    }
    function dismiss(){
      if(phase==='commit')return;
      if(dirty&&phase!=='done'&&!window.confirm('Discard this split plan?'))return;
      request?.abort();
      dialog.close();
    }
    let lastWidth=0;
    const observer=new ResizeObserver(()=>{
      if(phase==='graph'&&board.clientWidth&&!drag&&board.clientWidth!==lastWidth){
        lastWidth=board.clientWidth;fit();
      }
    });
    observer.observe(board);
    function guard(event){
      if(dialog.open&&dirty){event.preventDefault();event.returnValue=true}
    }
    window.addEventListener('beforeunload',guard);
    dialog.addEventListener('close',()=>{
      window.removeEventListener('beforeunload',guard);
      observer.disconnect();request?.abort();dialog.remove();
    });
    dialog.addEventListener('cancel',e=>{e.preventDefault();if(draw){draw=false;renderAside();toolbar()}else dismiss()});
    dialog.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.target.matches('input,textarea,select')||phase!=='graph')return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo(e.shiftKey)}
      if(e.key==='Escape'&&drag){e.preventDefault();endDrag(true)}
    });
    dialog.showModal();

    function newPart(){
      let id;
      do{id='p'+(++serial)}while(registry.has(id));
      registry.set(id,{id,title:'',abstract:'',msc:''});
      ids.push(id);
      return id;
    }
    function initialise(data){
      const byId=new Map();
      nodes=data.nodes.map((n,i)=>{byId.set(n.id,i);return {...n,children:[],count:0}});
      nodes.forEach((n,i)=>{
        if(n.parent==null)tops.push(i);
        else{n.up=byId.get(n.parent);nodes[n.up].children.push(i)}
        if(!group(i))leaves.push(i);
      });
      function totals(i){
        const n=nodes[i];
        return n.count=group(i)?n.children.reduce((sum,j)=>sum+totals(j),0):1;
      }
      tops.forEach(totals);
      if(leaves.length<2)throw Error('A split needs at least two results or formulator declarations.');
      for(const [depth,kind] of ['section','subsection'].entries()){
        dialog.querySelector('[data-level="'+depth+'"]').disabled=!nodes.some(n=>n.kind===kind&&n.count);
      }
      source=data.edges.map(e=>[byId.get(e.from),byId.get(e.to)]);
      if(source.some(e=>e.includes(undefined)))throw Error('Some dependencies do not match this publication. Reload the page and try again.');
      warnings=data.warnings||[];
      dependents=data.dependents||[];
      saved=data.savedPlan;
      active=continuation=newPart();
      newPart();
      changePhase('graph');
      place(tops.filter(i=>nodes[i].count));
      redraw(true);
    }
    function place(indices,destination=positions){
      const ratio=board.clientWidth/Math.max(board.clientHeight-120,220);
      const cols=Math.min(indices.length,Math.max(2,Math.round(Math.sqrt(indices.length*ratio*H/W))));
      indices.forEach((i,j)=>{
        const y=Math.floor(j/cols);
        destination.set(i,[y%2?cols-1-j%cols:j%cols,y]);
      });
    }
    function restore(){
      const valid=new Set(saved.parts.map(p=>p.id));
      if(leaves.some(i=>!valid.has(saved.assignments[nodes[i].id]))){
        notice('The review no longer matches this edition. Please draw a new partition.');return;
      }
      record();
      ids=saved.parts.map(p=>p.id);
      registry=new Map(saved.parts.map(p=>[p.id,{...p}]));
      active=continuation=ids[0];
      positions.clear();regions.clear();expanded.clear();selected=null;editing=null;
      // Expand only the headings whose descendants have different parts.
      const parts=new Map();
      function part(i){
        const n=nodes[i];
        const children=new Set(n.children.filter(j=>nodes[j].count).map(part));
        const value=group(i)?(children.size===1?[...children][0]:''):saved.assignments[n.id];
        parts.set(i,value);
        return value;
      }
      tops.forEach(part);
      const present=[];
      function show(i){
        if(!nodes[i].count)return;
        present.push(i);
        if(!parts.get(i)){expanded.add(i);nodes[i].children.forEach(show)}
      }
      tops.forEach(show);
      place(present);
      for(const i of present)if(parts.get(i))regions.set(cell(positions.get(i)),parts.get(i));
      redraw(true);
    }
    function snapshot(){
      return {positions:new Map(positions),regions:new Map(regions),expanded:new Set(expanded),
        ids:[...ids],registry:new Map(registry),active,continuation,selected};
    }
    function record(){
      history.push(snapshot());
      if(history.length>40)history.shift();
      future.length=0;
      dirty=true;
      notice('');
    }
    function undo(redo=false){
      const entry=(redo?future:history).pop();
      if(!entry)return;
      (redo?history:future).push(snapshot());
      ({positions,regions,expanded,ids,registry,active,continuation,selected}=entry);
      draw=false;editing=null;notice('');redraw(true);
    }
    // Opening a heading puts its children in nearby vacant cells. Keep
    // every other node, including hand-placed ones, where it was.
    function expand(i,occupied){
      if(!group(i)||expanded.has(i))return;
      expanded.add(i);
      const [cx,cy]=positions.get(i),id=assigned(i);
      const children=nodes[i].children.filter(j=>nodes[j].count);
      let next=0;
      for(let r=1;next<children.length;r++){
        for(let y=r;y>=-r&&next<children.length;y--){
          for(let x=-r;x<=r&&next<children.length;x+=Math.abs(y)===r?1:2*r){
            const pos=[cx+x,cy+y],key=cell(pos);
            if(occupied.has(key)||(regions.has(key)&&regions.get(key)!==id))continue;
            occupied.add(key);positions.set(children[next++],pos);
            if(id)regions.set(key,id);
          }
        }
      }
    }
    function fold(i){
      if(!expanded.delete(i))return;
      for(const j of nodes[i].children)if(positions.has(j)){
        fold(j);regions.delete(cell(positions.get(j)));positions.delete(j);if(selected===j)selected=i;
      }
    }
    function toggle(i){
      record();selected=i;
      if(expanded.has(i))fold(i);
      else expand(i,new Set([...positions.values()].map(cell)));
      redraw(true);
    }
    function level(depth){
      partGraph=draw=false;
      if(atLevel(depth)){redraw(true);return}
      record();
      // Lay out whole-level views in manuscript order. Expanding one
      // heading with its + button leaves the hand-arranged layout alone.
      const order=[],parts=new Map();
      expanded.clear();
      function visit(i,parentPart){
        if(!nodes[i].count)return;
        const id=positions.has(i)?assigned(i):parentPart;
        parts.set(i,id);order.push(i);
        if(group(i)&&depth>(nodes[i].kind==='section'?0:1)){
          expanded.add(i);nodes[i].children.forEach(j=>visit(j,id));
        }
      }
      tops.forEach(i=>visit(i,''));
      positions.clear();regions.clear();place(order);
      if(selected!=null&&!positions.has(selected))selected=null;
      for(const i of order)assign(i,parts.get(i));
      redraw(true);
    }
    function atLevel(depth){
      return [...positions.keys()].every(i=>!group(i)||expanded.has(i)===(depth>(nodes[i].kind==='section'?0:1)));
    }
    function reveal(i){
      if(!positions.has(i)){
        record();
        const family=[];
        for(let j=nodes[i].up;j!=null;j=nodes[j].up)family.unshift(j);
        const occupied=new Set([...positions.values()].map(cell));
        for(const j of family)expand(j,occupied);
      }
      draw=partGraph=false;editing=null;selected=i;
      redraw();center(i);board.focus({preventScroll:true});
      $('work').scrollTop=0;
    }
    function assign(i,id){
      const key=cell(positions.get(i));
      if(id)regions.set(key,id);
      else regions.delete(key);
    }
    // Projection is always derived from leaf assignments, even when an
    // expanded heading and its visible descendants occupy different parts.
    function project(){
      const owners=[];
      function visit(i,owner){
        if(owner==null&&!expanded.has(i))owner=i;
        if(group(i))nodes[i].children.forEach(j=>visit(j,owner));
        else owners[i]=owner;
      }
      tops.forEach(i=>visit(i,null));
      const counts=new Map(ids.map(id=>[id,0]));
      let remaining=0;
      const pairs=new Map(),across=new Map();
      const assignments=Object.create(null);
      for(const i of leaves){
        const id=assigned(owners[i]);
        assignments[nodes[i].id]=id;
        if(id)counts.set(id,counts.get(id)+1);
        else remaining++;
      }
      for(const [from,to] of source){
        const a=owners[from],b=owners[to];
        if(a===b)continue;
        const key=a+'-'+b;
        if(!pairs.has(key))pairs.set(key,{from:a,to:b,n:0});
        pairs.get(key).n++;
        const u=assignments[nodes[from].id],v=assignments[nodes[to].id];
        if(u&&v&&u!==v){
          const partKey=u+'-'+v;
          if(!across.has(partKey))across.set(partKey,{from:u,to:v,n:0});
          across.get(partKey).n++;
        }
      }
      projected=[...pairs.values()];
      edges=[...across.values()];
      summary={remaining,counts,assignments,issue:treeStatus(ids,edges,counts,remaining)};
    }

    function camera(){
      plane.style.transform='translate('+point.x+'px,'+point.y+'px) scale('+point.z+')';
      $('zoom').textContent=Math.round(point.z*100)+'%';
    }
    function fit(){
      if(!positions.size)return;
      let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
      for(const [x,y] of (partGraph?partPositions:positions).values()){
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      }
      const w=board.clientWidth,h=board.clientHeight;
      point.z=Math.min(1.18,(w-32)/((r-l+1)*W),Math.max(80,h-102)/((b-t+1)*H));
      point.x=(w-(l+r)*W*point.z)/2;
      point.y=(h-(t+b)*H*point.z)/2;
      camera();
    }
    function zoom(factor,x=board.clientWidth/2,y=board.clientHeight/2){
      const z=Math.min(2.6,Math.max(.035,point.z*factor));
      point.x=x-(x-point.x)*z/point.z;point.y=y-(y-point.y)*z/point.z;
      point.z=z;camera();
    }
    function center(i){
      const [x,y]=(partGraph?partPositions:positions).get(i);
      point.z=Math.max(.85,point.z);
      point.x=board.clientWidth/2-x*W*point.z;point.y=board.clientHeight/2-y*H*point.z;
      camera();
    }
    function renderRegions(){
      const shapes=new Map(ids.map(id=>[id,{fill:'',border:'',labels:''}]));
      for(const [key,id] of regions){
        const [x,y]=key.split(',').map(Number),shape=shapes.get(id);
        const a=x*W-W/2,b=y*H-H/2;
        const different=(u,v)=>regions.get(u+','+v)!==id;
        shape.fill+='M'+a+' '+b+'h'+W+'v'+H+'h-'+W+'Z';
        if(different(x-1,y)){
          shape.border+='M'+a+' '+b+'v'+H;
          if(different(x,y-1))shape.labels+='<text x="'+(a+7)+'" y="'+(b+14)+'">PART '+number(id)+'</text>';
        }
        if(different(x+1,y))shape.border+='M'+(a+W)+' '+b+'v'+H;
        if(different(x,y-1))shape.border+='M'+a+' '+b+'h'+W;
        if(different(x,y+1))shape.border+='M'+a+' '+(b+H)+'h'+W;
      }
      $('regions').innerHTML=ids.map(id=>{
        const s=shapes.get(id);
        return '<g fill="'+color(id)+'"><path opacity=".115" d="'+s.fill+'"/><path stroke="'+color(id)+'" fill="none" stroke-width="1.7" d="'+s.border+'"/>'+s.labels+'</g>';
      }).join('');
    }
    function renderEdges(){
      let regular='',highlight='';
      const family=selection();
      projected.forEach(({from,to,n},index)=>{
        const focus=family.has(from)||family.has(to);
        const d=route(positions.get(from),positions.get(to),index);
        const attr=focus?'stroke="#fff4ad" stroke-width="2.4" marker-end="url(#ts-focus)"':'stroke="#b2bad6" stroke-width="1.6" marker-end="url(#ts-arrow)"';
        const edge='<path d="'+d+'" '+attr+'><title>'+esc(label(from))+' → '+esc(label(to))+' · '+n+'</title></path>';
        if(focus)highlight+=edge;
        else regular+=edge;
      });
      $('edges').innerHTML='<g opacity="'+(selected!=null?'.22':'.84')+'">'+regular+'</g>'+highlight;
    }
    function selection(){
      const family=new Set();
      function include(i){family.add(i);if(expanded.has(i))nodes[i].children.forEach(include)}
      if(selected!=null)include(selected);
      return family;
    }
    // Give each prerequisite a column before its dependents. Even when
    // there is a cycle, keep all parts visible for diagnosis.
    function drawParts(){
      partPositions=new Map();
      const pending=new Map(ids.map(id=>[id,0])),levels=[];
      for(const {to} of edges)pending.set(to,pending.get(to)+1);
      while(pending.size){
        const row=[...pending].filter(([,n])=>!n).map(([id])=>id);
        if(!row.length)break;
        levels.push(row);
        for(const id of row)pending.delete(id);
        for(const {from,to} of edges)if(row.includes(from))pending.set(to,pending.get(to)-1);
      }
      if(pending.size||levels.length<2)place(ids,partPositions);
      else levels.forEach((row,x)=>row.forEach((id,y)=>partPositions.set(id,[x,y])));
      $('regions').replaceChildren();
      $('edges').innerHTML=edges.map(({from,to,n},k)=>{
        const d=route(partPositions.get(from),partPositions.get(to),k);
        return '<path d="'+d+'" stroke="#b2bad6" stroke-width="2.3" marker-end="url(#ts-arrow)"><title>'+
          esc(name(from))+' → '+esc(name(to))+' · '+n+'</title></path>';
      }).join('');
      $('nodes').innerHTML=ids.map(id=>{
        const [x,y]=partPositions.get(id);
        return '<div class="ts-node" data-theory="'+esc(id)+'" style="left:'+x*W+'px;top:'+y*H+'px;--tint:'+color(id)+'">'+
          '<button class="ts-pick" aria-pressed="'+(active===id)+'" title="'+esc(name(id))+'"><span><b>'+number(id)+'</b>'+
          count(summary.counts.get(id),'result')+'</span><strong>'+esc(name(id))+'</strong></button></div>';
      }).join('');
    }
    function renderNodes(){
      if(partGraph){drawParts();return}
      $('nodes').innerHTML=[...positions].map(([i,[x,y]])=>{
        const n=nodes[i],id=assigned(i),open=expanded.has(i);
        const head=group(i)?(n.kind==='section'?'Section':'Subsection')+' · '+count(n.count,'result'):n.label||'Result';
        const body=group(i)?label(i):n.text||label(i);
        const hint=group(i)?(open?'Collapse and move all descendants to this card’s part':'Expand')+' '+label(i):'';
        return `<div class="ts-node" data-node="${i}" style="left:${x*W}px;top:${y*H}px;--tint:${color(id)}" data-open="${open}">
          <button type="button" class="ts-pick" aria-pressed="${selected===i}" title="${esc(head+' · '+body+' · '+(id?name(id):'Unassigned'))}">
            <span>${id?'<b>'+number(id)+'</b>':''}${esc(head)}</span><strong>${esc(body)}</strong>
          </button>
          ${group(i)?'<button type="button" class="ts-toggle" aria-expanded="'+open+'" title="'+esc(hint)+'" aria-label="'+esc(hint)+'">'+(open?icons.less:icons.add)+'</button>':''}
        </div>`;
      }).join('');
    }
    function toolbar(){
      const drawButton=$('draw');
      drawButton.setAttribute('aria-pressed',draw);
      drawButton.setAttribute('aria-label',draw?'Cancel drawing':partGraph?'Back to nodes':'Draw region');
      $('tree').setAttribute('aria-pressed',partGraph);
      drawButton.style.setProperty('--tint',color(active));
      drawButton.lastElementChild.textContent=draw?'Cancel':partGraph?'Back':'Draw region';
      board.classList.toggle('ts-drawing',draw);
      $('guide').textContent=draw?'Drag a rectangle to mark Part '+number(active)+'. It will include each card you touch.':'A → B means B cites A or uses a formulator from A.';
      if(partGraph)$('guide').textContent='A → B means Part B inherits Part A.';
      dialog.querySelector('[data-action="undo"]').disabled=!history.length;
      dialog.querySelector('[data-action="redo"]').disabled=!future.length;
      dialog.querySelectorAll('[data-level]').forEach(button=>{
        const depth=Number(button.dataset.level);
        const on=!partGraph&&!button.disabled&&atLevel(depth);
        button.setAttribute('aria-pressed',on);
        if(depth<2)button.title='Folding a heading assigns all descendants to its part.';
      });
      $('review').disabled=!!summary.issue;
      $('review').title=summary.issue||'Check the partition and review all affected editions';
    }
    function connections(){
      // Offer a text equivalent of each highlighted connection, especially
      // useful on crowded graphs with many overlapping arrows.
      const family=selection(),uses=new Set(),usedBy=new Set();
      for(const {from,to} of projected){
        if(family.has(to)&&!family.has(from))uses.add(from);
        if(family.has(from)&&!family.has(to))usedBy.add(to);
      }
      if(!uses.size&&!usedBy.size)return '';
      const links=(targets,relation)=>[...targets].map(j=>'<button type="button" data-find="'+j+'">'+relation+' '+esc(label(j))+'</button>').join('');
      const summary=[uses.size?'Uses '+uses.size:'',usedBy.size?'Used by '+usedBy.size:''].filter(Boolean).join(' · ');
      return '<details class="ts-connections"><summary>'+summary+'</summary>'+links(uses,'Uses')+links(usedBy,'Used by')+'</details>';
    }
    function renderDetail(){
      const detail=$('detail');
      if(partGraph){
        const related=edges.filter(e=>e.from===active||e.to===active);
        const info=related.map(e=>number(e.from)+' → '+number(e.to)+' ('+e.n+')').join(' · ');
        detail.innerHTML='<div class="ts-selection"><strong>'+esc(name(active))+'</strong><p>'+
          (info?'Cross-part dependencies · '+info:'No dependencies between this part and another part.')+'</p></div>'+
          action('editActive','Edit details of '+name(active),icons.edit+' Edit part','btn');
        return;
      }
      if(selected==null){
        detail.innerHTML='<p><strong>Choose a part, then draw around its cards.</strong> Drag cards to rearrange them, or select one to assign it. Use + to expand. Collapsing a heading moves all its results into its part.</p>';
        return;
      }
      const i=selected,n=nodes[i],id=assigned(i);
      const info=expanded.has(i)?'Collapsing assigns all '+count(n.count,'result')+' to this part.':group(i)?'Moving this card assigns all '+count(n.count,'result')+'.':n.text||'';
      const trail=[label(i)];
      for(let j=n.up;j!=null;j=nodes[j].up)trail.unshift(label(j));
      detail.innerHTML='<div class="ts-selection"><strong>'+esc(trail.join(' › '))+'</strong>'+connections()+'<p>'+esc(info)+'</p></div>'+
        '<label>Assign to<select id="ts-assign"><option value="">Unassigned</option>'+ids.map(p=>'<option '+(p===id?'selected ':'')+'value="'+esc(p)+'">'+number(p)+' · '+esc(name(p))+'</option>').join('')+
        '</select></label>'+action('deselect','Clear selection',icons.close);
    }
    // Each distinct arrow appears once. Part numbers remain visible for
    // long titles and for readers who cannot distinguish the swatches.
    function inheritance(){
      const destinations=new Map(ids.map(id=>[id,[]]));
      for(const edge of edges)destinations.get(edge.from).push(edge);
      const flow=ids.map(from=>{
        const links=destinations.get(from);
        if(!links.length)return '';
        return '<li><span title="'+esc(name(from))+'">'+chip(from)+'</span>'+icons.next+'<div>'+links.map(({to,n})=>
          '<span title="'+esc(name(from)+' → '+name(to)+' · '+(n===1?'1 dependency':n+' dependencies'))+'">'+chip(to)+'</span>').join('')+'</div></li>';
      }).join('');
      return '<section class="ts-section"><div class="ts-row"><h3>Inheritance</h3>'+
        (!summary.issue?'<span class="ts-valid">'+icons.tick+' Tree</span>':'')+'</div>'+
        (flow?'<ul class="ts-links" aria-label="Part dependency arrows">'+flow+'</ul>':'')+
        '<p class="ts-copy" role="status">'+esc(summary.issue||'Each arrow points to the part that inherits the other.')+'</p>'+
        '<details class="ts-changes"><summary>'+count(dependents.length,'edition')+' to revise</summary>'+
        (dependents.length?'<p>The Lab will update inheritance and citations in these publications.</p>'+editionList(dependents):'<p>No current edition inherits this theory.</p>')+
        '</details></section>';
    }
    function renderAside(){
      if(editing){editPart(editing);return}
      const scroll=aside.scrollTop;
      const unassigned=summary.remaining;
      const incomplete=ids.filter(id=>!complete(meta(id))).length;
      aside.innerHTML='<section class="ts-search"><label>'+icons.zoom+'<input type="search" id="ts-find" placeholder="Find a section or result…" aria-label="Find a section or result"></label><div id="ts-matches" hidden></div></section>'+
        '<section class="ts-section"><div class="ts-row"><h3>Parts</h3>'+action('add','Add part',icons.add+' Add part','ts-text')+'</div>'+
        (saved?'<button class="ts-text ts-restore" data-action="restore">Restore last review '+icons.next+'</button>':'')+
        '<div class="ts-parts">'+ids.map(id=>{
          const chosen=active===id;
          return `<div class="ts-part" style="--tint:${color(id)}" data-part="${esc(id)}" data-active="${chosen}">
            <button class="ts-choose" aria-pressed="${chosen}" title="Select ${esc(name(id))}">
              ${chip(id)}<span><strong>${esc(name(id))}</strong>
              <small>${count(summary.counts.get(id),'result')} · ${id===continuation?'Continues series':'New series'}</small></span>
            </button>
            ${action('edit','Edit details of '+name(id),icons.edit,complete(meta(id))?'ts-icon ts-filled':'ts-icon')}
          </div>`;
        }).join('')+'</div>'+
        '<button type="button" class="ts-region" data-action="draw" style="--tint:'+color(active)+'" aria-pressed="'+draw+'">'+icons.draw+(draw?' Cancel drawing':' Draw Part '+number(active))+'</button>'+
        (unassigned?'<button class="ts-text ts-fill" data-action="fill">Assign remaining '+unassigned+' to Part '+number(active)+'</button>':'')+
        '<p class="ts-copy">'+(incomplete?'Use the pencil to add a title, abstract and MSC for each part.':'All publication details are complete.')+'</p></section>'+
        inheritance()+warnings.map(w=>'<p class="ts-warning">'+esc(w)+'</p>').join('');
      const search=$('find'),results=$('matches');
      search.oninput=()=>{
        const q=search.value.toLowerCase().trim();
        results.hidden=!q;
        if(!q)return;
        const matches=[];
        for(const [i,n] of nodes.entries()){
          if(n.count&&(label(i)+' '+(n.text||'')).toLowerCase().includes(q))matches.push(i);
          if(matches.length===25)break;
        }
        results.innerHTML=matches.map(i=>'<button data-find="'+i+'">'+esc(label(i))+'</button>').join('')||'<p>No matches</p>';
      };
      search.onkeydown=e=>{
        if(e.key==='Enter'&&search.value.trim()){e.preventDefault();results.querySelector('button')?.click()}
      };
      aside.scrollTop=scroll;
    }
    function editPart(id,focus=false){
      editing=active=id;draw=false;
      const p=meta(id);
      aside.innerHTML=`<form id="ts-cover">
        ${action('parts','Back to parts',icons.back+' All parts','ts-text')}
        <h3>${chip(id)}Part ${number(id)}</h3>
        <label>Title<input name="title" required maxlength="140" value="${esc(p.title)}" autocomplete="off"></label>
        <label>Abstract<textarea name="abstract" required rows="5" maxlength="12000">${esc(p.abstract)}</textarea></label>
        <label>Mathematics Subject Classification<input name="msc" required maxlength="1000" value="${esc(p.msc)}" placeholder="e.g. 03B10, 03E10"></label>
        <label class="ts-series"><input type="checkbox" name="series" ${continuation===id?'checked disabled':''}>Continue the original series</label>
        <p class="ts-copy">${continuation===id?'This part will be the next edition of the original theory.':'Part '+number(continuation)+' currently continues the original series.'} The author and address carry over to every part.</p>
        <button type="submit" class="btn dark">Save details</button>
        ${ids.length>2?action('remove','Remove this part','Remove part','ts-text'):''}
      </form>`;
      const form=$('cover');
      form.oninput=event=>{
        const field=event.target;
        if(field.name==='series'){
          if(field.checked&&continuation!==id){record();continuation=id;editPart(id);toolbar()}
          return;
        }
        field.setCustomValidity('');
        p[field.name]=field.value;dirty=true;
        if(field.name==='title')renderDetail();
      };
      form.onsubmit=event=>{
        event.preventDefault();
        for(const key of ['title','abstract','msc']){
          const field=form.elements.namedItem(key);
          p[key]=field.value.trim();
          const duplicate=key==='title'&&ids.some(other=>other!==id&&normalizeTitle(meta(other).title)===normalizeTitle(p.title));
          if(!p[key]||duplicate){
            field.setCustomValidity(duplicate?'Give each part a different title.':'Enter a value.');
            field.reportValidity();return;
          }
        }
        editing=null;
        renderAside();renderNodes();renderDetail();notice('');
      };
      aside.scrollTop=0;
      toolbar();
      if(focus){
        form.querySelector('input').focus({preventScroll:true});
        if(matchMedia('(max-width: 760px)').matches)aside.scrollIntoView({block:'start'});
      }
    }
    function redraw(rescale=false){
      project();
      if(!partGraph){renderRegions();renderEdges()}
      renderNodes();renderDetail();renderAside();toolbar();
      if(rescale)fit();
    }
    function select(i,focus=false){
      selected=i;
      for(const el of $('nodes').querySelectorAll('.ts-node'))el.firstElementChild.setAttribute('aria-pressed',Number(el.dataset.node)===selected);
      renderEdges();renderDetail();
      if(focus&&selected!=null)center(i);
    }
    function editionList(entries,linked=false){
      return '<ul class="ts-editions">'+entries.map(entry=>'<li><span>'+(linked?link(entry):esc(entry.title))+'</span><small>'+
        (entry.previousVersion?esc(edition(entry.previousVersion))+' → ':'')+esc(edition(entry.version))+'</small></li>').join('')+'</ul>';
    }
    function plan(){
      const order=[continuation,...ids.filter(id=>id!==continuation)];
      const parts=order.map(id=>{
        const {title,abstract,msc}=meta(id);
        return {id,title:title.trim(),abstract:abstract.trim(),msc:msc.trim()};
      });
      return {parts,assignments:{...summary.assignments}};
    }
    function reviewPage(result){
      changePhase('review');
      const depend=result.dependents||[];
      screen.innerHTML=`<div class="ts-report">
        <h3>Review split</h3>
        <p>The Lab will publish ${count(result.parts.length,'part')} and revise ${count(depend.length,'dependent edition')}.
Older editions will stay available. Existing private drafts will stay unchanged.</p>
        ${result.parts.map(part=>{
          const id=part.id,p=meta(id);
          const parents=(part.parents||[]).filter(parent=>ids.includes(parent));
          return `<article>
            <h4>${chip(id)}${esc(p.title)}</h4>
            <p>${id===continuation?'Continues the original series':'New series'} ${esc(edition(part.version))} · ${count(part.count??summary.counts.get(id),'result')}</p>
            ${parents.length?'<p>Inherits '+parents.map(parent=>esc(name(parent))).join(', ')+'</p>':''}
            <p>MSC ${esc(p.msc)}</p>
            <details><summary>Abstract</summary><p>${esc(p.abstract)}</p></details>
          </article>`;
        }).join('')}
        ${depend.length?'<h4>Revised editions</h4>'+editionList(depend):''}
        ${[...warnings,...(result.warnings||[])].map(w=>'<p class="ts-warning">'+esc(w)+'</p>').join('')}
        <div class="ts-final">${action('back','Back to graph',icons.back+' Back to graph','btn')}
          <button class="btn dark" data-action="commit">Publish ${result.parts.length} parts${depend.length?' and revise '+count(depend.length,'edition'):''}</button>
        </div>
      </div>`;
    }
    function back(){
      request?.abort();request=null;
      changePhase('graph');redraw();board.focus({preventScroll:true});
    }
    async function runPreview(){
      if(phase!=='graph'||summary.issue)return;
      const seen=new Set();
      for(const id of ids){
        if(!complete(meta(id))||seen.has(normalizeTitle(meta(id).title))){
          editPart(id,true);$('cover').requestSubmit();return;
        }
        seen.add(normalizeTitle(meta(id).title));
      }
      reviewed=plan();
      const job=request=new AbortController();
      const progress=loading('preview','Checking all affected theories…');
      progress();
      try{
        const result=await preview(reviewed,progress,job.signal);
        if(!job.signal.aborted)reviewPage(result);
      }catch(error){
        if(!job.signal.aborted){back();notice(error.message||String(error))}
      }
    }
    async function publish(){
      if(phase!=='review')return;
      const progress=loading('commit','Publishing the split…');
      progress();
      try{
        const result=await commit(reviewed,progress);
        changePhase('done');
        dirty=false;
        screen.innerHTML='<div class="ts-report"><h3>Split published</h3><p>'+count(result.parts.length,'part')+' published. '+
          count(result.dependents?.length||0,'dependent edition')+' revised.</p><h4>Parts</h4>'+editionList(result.parts,true)+
          (result.dependents?.length?'<h4>Revised editions</h4>'+editionList(result.dependents,true):'')+
          '<div class="ts-final"><a class="btn" href="workspace.html#published-editions">Workspace</a>'+
          '<a class="btn dark" href="publication.html?id='+encodeURIComponent(result.parts[0].id)+'">Open first part '+icons.next+'</a></div></div>';
      }catch(error){
        back();notice(error.message||String(error));
      }
    }

    function handle(actionName,target){
      if(actionName==='hide'){notice('');return}
      if(actionName==='close'){dismiss();return}
      if(actionName==='cancel'||actionName==='back'){back();return}
      if(actionName==='commit'){publish();return}
      if(phase!=='graph')return;
      switch(actionName){
        case 'skip':aside.querySelector('input')?.focus();break;
        case 'review':runPreview();break;
        case 'undo':undo();break;
        case 'redo':undo(true);break;
        case 'tree':partGraph=!partGraph;draw=false;redraw(true);break;
        case 'editActive':editPart(active,true);break;
        case 'edit':editPart(target.closest('[data-part]').dataset.part,true);break;
        case 'parts':editing=null;renderAside();renderNodes();break;
        case 'restore':restore();break;
        case 'add':record();active=newPart();draw=false;redraw();aside.querySelector('[data-active=true]').scrollIntoView({block:'nearest'});break;
        case 'remove':{
          record();
          for(const [key,id] of regions)if(id===editing)regions.delete(key);
          ids=ids.filter(id=>id!==editing);
          if(continuation===editing)continuation=ids[0];
          active=ids[0];editing=null;redraw();break;
        }
        case 'fill':record();for(const i of positions.keys())if(!assigned(i))assign(i,active);draw=false;redraw();break;
        case 'draw':{
          const backToNodes=partGraph;
          draw=partGraph&&target===$('draw')?false:!draw;
          editing=null;partGraph=false;redraw(backToNodes);
          if(draw)$('work').scrollTop=0;
          break;
        }
        case 'fit':fit();break;
        case 'in':zoom(1.25);break;
        case 'out':zoom(.8);break;
        case 'deselect':select(null);break;
      }
    }
    dialog.addEventListener('click',e=>{
      const button=e.target.closest('button');
      if(!button||button.disabled)return;
      if(button.dataset.action){handle(button.dataset.action,button);return}
      if(button.dataset.level!=null){level(Number(button.dataset.level));return}
      if(button.dataset.find!=null){reveal(Number(button.dataset.find));return}
      const part=button.closest('[data-theory]');
      if(button.matches('.ts-choose')||part){
        active=part?part.dataset.theory:button.closest('[data-part]').dataset.part;
        editing=null;
        if(partGraph){renderNodes();renderDetail()}
        renderAside();toolbar();return;
      }
      const node=button.closest('[data-node]');
      if(node&&phase==='graph'){
        const i=Number(node.dataset.node);
        if(button.matches('.ts-toggle')){
          toggle(i);
          if(e.detail===0)$('nodes').querySelector('[data-node="'+i+'"] .ts-toggle').focus({preventScroll:true});
        }else select(i,e.detail===0);
      }
    });
    dialog.addEventListener('change',e=>{
      if(e.target.id==='ts-assign'&&selected!=null){
        record();assign(selected,e.target.value);redraw();
        $('assign').focus({preventScroll:true});
      }
    });
    // A rectangle paints whole cells. Adjacent rectangles of the same
    // part form one region, and the last stroke wins on shared cells.
    function locationInBoard(e){
      const rect=board.getBoundingClientRect();
      const x=e.clientX-rect.left,y=e.clientY-rect.top;
      const col=Math.round((x-point.x)/point.z/W),row=Math.round((y-point.y)/point.z/H);
      return {x,y,slot:[col,row]};
    }
    function rectangle(a,b){
      const x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]);
      return {x,y,w:Math.abs(a[0]-b[0])+1,h:Math.abs(a[1]-b[1])+1};
    }
    let suppressClick=false;
    board.addEventListener('pointerdown',e=>{
      if(e.button!==0||drag||e.target.closest('.ts-camera')||!draw&&e.target.closest('.ts-toggle'))return;
      const node=e.target.closest('[data-node]');
      const start=locationInBoard(e);
      drag={pointer:e.pointerId,start,end:start,origin:{...point},node,index:node?Number(node.dataset.node):null,
        kind:draw?'draw':node?'move':'pan',moved:false};
      // Capture on the pressed element so a stationary button still clicks.
      if(e.target.setPointerCapture&&e.isTrusted)e.target.setPointerCapture(e.pointerId);
    });
    board.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.pointer)return;
      const end=drag.end=locationInBoard(e),dx=end.x-drag.start.x,dy=end.y-drag.start.y;
      if(!drag.moved&&Math.hypot(dx,dy)<4)return;
      drag.moved=true;
      if(drag.kind==='pan'){
        point.x=drag.origin.x+dx;point.y=drag.origin.y+dy;camera();return;
      }
      const moving=drag.kind==='move';
      if(moving){
        drag.node.classList.add('ts-moving');
        drag.node.style.translate=dx/point.z+'px '+dy/point.z+'px';
      }
      const box=rectangle(moving?end.slot:drag.start.slot,end.slot);
      const stroke=moving?'#ffffff':color(active);
      $('ghost').innerHTML='<rect x="'+((box.x-.5)*W)+'" y="'+((box.y-.5)*H)+'" width="'+box.w*W+
        '" height="'+box.h*H+'" fill="'+stroke+'" fill-opacity=".2" stroke="'+stroke+'" stroke-width="2" stroke-dasharray="7 5"/>';
    });
    function endDrag(cancel){
      const d=drag;drag=null;
      $('ghost').replaceChildren();
      if(d.node){d.node.classList.remove('ts-moving');d.node.style.translate=''}
      if(cancel||(!d.moved&&d.kind!=='draw'))return;
      suppressClick=true;setTimeout(()=>{suppressClick=false},0);
      if(d.kind==='pan')return;
      if(d.kind==='move'){
        const target=d.end.slot,prior=positions.get(d.index);
        if(cell(target)!==cell(prior)){
          record();
          for(const [i,pos] of positions)if(cell(pos)===cell(target))positions.set(i,prior);
          positions.set(d.index,target);
        }
        selected=d.index;
      }else{
        const {x,y,w,h}=rectangle(d.start.slot,d.end.slot);
        if(w*h>Math.max(nodes.length*4,10000)){
          notice('Zoom in and draw a smaller region.');return;
        }
        record();
        for(let u=x;u<x+w;u++)for(let v=y;v<y+h;v++)regions.set(u+','+v,active);
        draw=false;
      }
      redraw();
    }
    board.addEventListener('click',e=>{if(suppressClick&&e.detail!==0){e.stopPropagation();e.preventDefault()}},true);
    board.addEventListener('pointerup',e=>{
      if(drag&&drag.pointer===e.pointerId){drag.end=locationInBoard(e);endDrag(false)}
    });
    board.addEventListener('pointercancel',()=>{if(drag)endDrag(true)});
    board.addEventListener('lostpointercapture',e=>{if(drag&&drag.pointer===e.pointerId)endDrag(true)});
    board.addEventListener('wheel',e=>{
      e.preventDefault();
      if(drag)return;
      const p=locationInBoard(e);
      zoom(Math.exp(-Math.max(-120,Math.min(120,e.deltaY))*.002),p.x,p.y);
    },{passive:false});
    board.addEventListener('focusin',e=>{
      const node=e.target.closest('[data-node],[data-theory]');
      if(!node||drag)return;
      const a=node.getBoundingClientRect(),r=board.getBoundingClientRect();
      if(a.left<r.left||a.right>r.right||a.top<r.top+40||a.bottom>r.bottom-44)center(node.dataset.theory||Number(node.dataset.node));
    });
    request=new AbortController();
    const progress=loading('load','Reading results and dependencies…');
    progress();
    try{
      const data=await load(request.signal);
      if(!request.signal.aborted)initialise(data);
    }catch(error){
      if(request.signal.aborted)return;
      changePhase('error');
      screen.innerHTML='<div class="ts-wait"><h3>Cannot open the splitter</h3><p role="alert">'+esc(error.message||error)+'</p>'+
        action('close','Close','Close','btn')+'</div>';
    }
  };
})();
