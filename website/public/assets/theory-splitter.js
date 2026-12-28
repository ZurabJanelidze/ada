// The graph has one movable node per visible heading or result. A collapsed
// heading owns every result below it. The server derives the edges again
// from the manuscript and receives only the final result-to-part map.
(() => {
  'use strict';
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

  // Bend in the moving edge's own frame. Reversing direction puts a
  // reciprocal arrow on the other side, even as nodes pass one another.
  function route(a,b,r1,r2,opposite=false){
    const [x,y]=a,[u,v]=b,dx=u-x,dy=v-y,d=Math.hypot(dx,dy);
    if(d<1)return null;
    const clearance=Math.max(r1,r2)+15;
    const bow=Math.max(d*(opposite ? .34 : .2)/(1+d/980),
      Math.sqrt(Math.max(0,clearance*clearance-d*d/4)));
    const cx=(x+u)/2+dy*bow/d,cy=(y+v)/2-dx*bow/d;
    // Clip along the two tangents so that the arrow points directly at
    // its node and leaves room for the marker tip, even at close range.
    const reach=Math.hypot(d/2,bow),start=(r1+2)/reach,end=(r2+5)/reach;
    return [[x+(cx-x)*start,y+(cy-y)*start],[cx,cy],[u+(cx-u)*end,v+(cy-v)*end]];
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
          <div class="ts-viewport">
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
            <section id="ts-contents" aria-labelledby="ts-contents-title" hidden></section>
          </div>
          <div id="ts-detail"></div>
        </div>
        <aside id="ts-aside" aria-label="New theories"></aside>
      </div>
      <div id="ts-screen" tabindex="-1"></div>
      <div id="ts-notice" role="alert" hidden><span></span>${action('hide','Dismiss message',icons.close)}</div>`;
    document.body.append(dialog);
    const board=$('board'),plane=$('plane'),aside=$('aside'),screen=$('screen');
    const contents=$('contents');
    let contentsTrigger=null;
    let phase='load',request=null,dirty=false;
    const history=[],future=[];
    let nodes=[],source=[],tops=[],leaves=[],edges=[],warnings=[],dependents=[],saved;
    let positions=new Map(),members=new Map(),regions=[],expanded=new Set(),selected=null;
    let labelSides=new Map(),partLayout='';
    const hitTest=document.createElement('canvas').getContext('2d');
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
    const assigned=i=>members.get(i)||'';
    const graph=()=>partGraph?partPositions:positions;
    const radius=i=>typeof i==='string'?20:({section:15,subsection:12,result:9}[nodes[i].kind]||10);
    const keyOf=el=>el.dataset.theory||Number(el.dataset.node);
    function changePhase(next){
      closeContents();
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
      }else dockContents();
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
    dialog.addEventListener('cancel',e=>{
      e.preventDefault();
      if(!contents.hidden)closeContents(true);
      else if(draw){draw=false;renderAside();toolbar()}
      else dismiss();
    });
    dialog.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.key==='Escape'&&!contents.hidden){
        e.preventDefault();closeContents(true);return;
      }
      if(e.target.matches('input,textarea,select')||phase!=='graph')return;
      if(!drag&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo(e.shiftKey)}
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
    // Only the starting layout uses manuscript order. Coordinates are in
    // graph pixels and never rounded to a slot when the author moves a node.
    function place(indices,destination=positions){
      const ratio=board.clientWidth/Math.max(board.clientHeight-100,220);
      const cols=Math.min(indices.length,Math.max(2,Math.round(Math.sqrt(indices.length*ratio*.65))));
      const compact=board.clientWidth<=510;
      // For a dense set of headings, leave the centre open for arrows.
      if(!compact&&indices.length>=7&&indices.length<=20&&source.length>indices.length*2){
        const w=Math.max(334,indices.length*23),h=Math.max(205,indices.length*14);
        indices.forEach((i,j)=>{
          const a=2*Math.PI*(j+.5)/indices.length-Math.PI;
          destination.set(i,[w*Math.cos(a),h*Math.sin(a)]);
        });
        return;
      }
      const width=compact?165:indices.length<=8?230:192;
      const rise=compact?116:indices.length<=8?170:130;
      indices.forEach((i,j)=>{
        const row=Math.floor(j/cols),n=Math.min(cols,indices.length-row*cols);
        const col=row%2?n-1-j%cols:j%cols;
        destination.set(i,[(col+(cols-n)/2+.26*(row%2))*width,
          row*rise+Math.cos((col+.55*row)*Math.PI*.8)*rise*.14]);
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
      positions.clear();members.clear();regions=[];labelSides.clear();expanded.clear();selected=null;editing=null;partGraph=false;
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
      for(const i of present)if(parts.get(i))assign(i,parts.get(i));
      redraw(true);
    }
    function snapshot(){
      return {camera:{...point},positions:new Map(positions),members:new Map(members),regions:[...regions],expanded:new Set(expanded),
        partGraph,partPositions:new Map(partPositions),partLayout,labelSides:new Map(labelSides),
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
      ({positions,members,regions,expanded,ids,registry,active,continuation,selected,partGraph,partPositions,partLayout,labelSides}=entry);
      Object.assign(point,entry.camera);
      draw=false;editing=null;notice('');redraw();camera();
    }
    // Fan out around a heading, leaving every hand-placed node in place.
    function expand(i){
      if(!group(i)||expanded.has(i))return;
      expanded.add(i);
      const [cx,cy]=positions.get(i),id=assigned(i);
      const children=nodes[i].children.filter(j=>nodes[j].count);
      let k=0;
      for(const j of children){
        let pos;
        do{
          const angle=k*2.39996323+Math.PI/2,r=Math.sqrt(1+k++/3);
          pos=[cx+Math.cos(angle)*168*r,cy+Math.sin(angle)*103*r];
        }while(crowded(pos));
        positions.set(j,pos);assign(j,id);
      }
    }
    function crowded([x,y]){
      for(const [a,b] of positions.values()){
        if(Math.abs(x-a)<140&&Math.abs(y-b)<85)return true;
      }
      return false;
    }
    function fold(i){
      if(!expanded.delete(i))return;
      for(const j of nodes[i].children)if(positions.has(j)){
        fold(j);members.delete(j);positions.delete(j);if(selected===j)selected=i;
      }
    }
    function toggle(i){
      record();selected=i;
      if(expanded.has(i))fold(i);else expand(i);
      redraw(true);
    }
    function level(depth){
      partGraph=draw=false;
      if(atLevel(depth)){redraw(true);return}
      record();
      function visit(i){
        if(!nodes[i].count||!group(i))return;
        if(depth>(nodes[i].kind==='section'?0:1)){
          expand(i);nodes[i].children.forEach(visit);
        }else fold(i);
      }
      tops.forEach(visit);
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
        for(const j of family)expand(j);
      }
      draw=partGraph=false;editing=null;selected=i;
      redraw();center(i);board.focus({preventScroll:true});
      $('work').scrollTop=0;
    }
    function assign(i,id){
      if(id)members.set(i,id);
      else members.delete(i);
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
      plane.style.setProperty('--ts-enlarge',Math.min(5,Math.max(1,.95/point.z)));
      plane.classList.toggle('ts-dense',point.z<.48&&graph().size>30);
      $('zoom').textContent=Math.round(point.z*100)+'%';
      dockContents();
    }
    function fit(){
      if(!graph().size)return;
      let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
      for(const [i,[x,y]] of graph()){
        const rad=radius(i)+6,box=tags.get(i).box;
        l=Math.min(l,x-rad,box.l);r=Math.max(r,x+rad,box.r);
        t=Math.min(t,y-rad,box.t);b=Math.max(b,y+rad,box.b);
      }
      const w=board.clientWidth,h=board.clientHeight;
      point.z=w<510?Math.min(1.2,(w-16)/(r-l+16),Math.max(90,h-86)/(b-t+14)):
        Math.min(1.25,(w-32)/(r-l+45),Math.max(90,h-106)/(b-t+46));
      point.x=(w-(l+r)*point.z)/2;
      point.y=(h-(t+b)*point.z)/2-6;
      camera();
    }
    function zoom(factor,x=board.clientWidth/2,y=board.clientHeight/2){
      const z=Math.min(2.6,Math.max(.035,point.z*factor));
      point.x=x-(x-point.x)*z/point.z;point.y=y-(y-point.y)*z/point.z;
      point.z=z;camera();
    }
    function center(i){
      const [x,y]=graph().get(i);
      point.z=Math.max(.85,point.z);
      point.x=board.clientWidth/2-x*point.z;point.y=board.clientHeight/2-y*point.z;
      camera();
    }
    function renderRegions(){
      $('regions').innerHTML=regions.map(({id,d})=>
        '<path d="'+d+'" fill-rule="evenodd" stroke="'+color(id)+'" fill="'+color(id)+
        '" fill-opacity=".11" stroke-width="1.7"><title>'+esc(name(id))+'</title></path>').join('');
    }

    // Keep path elements and an adjacency index. Only incident curves need
    // to change while moving one node, even in a large results graph.
    const incident=new Map();
    function connect(line){
      const {from,to,opposite,el}=line;
      const curve=route(graph().get(from),graph().get(to),radius(from),radius(to),opposite);
      line.curve=curve;
      el.setAttribute('d',curve?'M'+curve[0]+'Q'+curve[1]+' '+curve[2]:'');
    }
    function renderEdges(){
      const links=partGraph?edges:projected,family=partGraph?new Set():selection();
      const directed=new Set(links.map(e=>e.from+'>'+e.to));
      const normal=[],focus=[];
      for(const edge of links)(family.has(edge.from)||family.has(edge.to)?focus:normal).push(edge);
      const edgeHTML=({from,to,n})=>{
        const title=partGraph?name:label;
        return '<path><title>'+esc(title(from))+' → '+esc(title(to))+' · '+n+'</title></path>';
      };
      const opacity=family.size ? .2 : Math.min(.83,Math.max(.32,3.9/Math.sqrt(links.length||1)));
      $('edges').innerHTML='<g stroke="#b2bad6" stroke-width="'+(partGraph?2.25:1.65)+'" marker-end="url(#ts-arrow)" style="--ts-fade:'+
        opacity+'">'+normal.map(edgeHTML).join('')+'</g>'+
        '<g stroke="#fff4ad" stroke-width="2.3" marker-end="url(#ts-focus)">'+focus.map(edgeHTML).join('')+'</g>';
      incident.clear();
      const paths=$('edges').querySelectorAll('path');
      [...normal,...focus].forEach(({from,to},k)=>{
        const line={from,to,opposite:directed.has(to+'>'+from),el:paths[k]};
        for(const key of [from,to]){
          if(!incident.has(key))incident.set(key,[]);
          incident.get(key).push(line);
        }
        connect(line);
      });
    }
    // Hovering traces one node without disturbing the selected result.
    function traceIncident(e,on){
      const node=e.target.closest('.ts-node');
      if(!node||node.contains(e.relatedTarget)||draw||(!partGraph&&selected!=null))return;
      for(const {el} of incident.get(keyOf(node))||[])el.classList.toggle('ts-near',on);
    }
    board.addEventListener('pointerover',e=>traceIncident(e,true));
    board.addEventListener('pointerout',e=>traceIncident(e,false));
    function selection(){
      const family=new Set();
      function include(i){family.add(i);if(expanded.has(i))nodes[i].children.forEach(include)}
      if(selected!=null)include(selected);
      return family;
    }
    // Place prerequisites before their dependents. Preserve adjustments
    // to the parts view while its set of nodes and connections is unchanged.
    function layoutParts(){
      const key=ids.join(',')+'|'+edges.map(e=>e.from+'>'+e.to).sort().join(',');
      if(key===partLayout)return;
      partLayout=key;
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
      else levels.forEach((row,x)=>row.forEach((id,y)=>partPositions.set(id,[x*250,(y-(row.length-1)/2)*144])));
    }

    // Float labels around the node. Prefer unobstructed space, then avoid
    // the curve leaving the node and the incoming arrowheads. Dragging a
    // name chooses a side explicitly, independent of the partition.
    const tags=new Map();
    let narrow=false;
    const sides=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
    function tagBox(i,side){
      const {w,h}=tags.get(i),[x,y]=graph().get(i);
      const [dx,dy]=Array.isArray(side)?side:sides[side];
      const gap=radius(i)+7;
      const l=x+dx*(gap+w/2)-w/2;
      const t=y+dy*(gap+h/2)-h/2;
      return {l,t,r:l+w,b:t+h};
    }
    function edgePenalty(i,box){
      let score=0;
      for(const {from,curve} of incident.get(i)||[]){
        if(!curve)continue;
        const [a,c,b]=curve;
        for(const d of [.04,.18,.36,.55,.75]){
          const v=i===from?d:1-d,u=1-v;
          const x=u*u*a[0]+2*u*v*c[0]+v*v*b[0],y=u*u*a[1]+2*u*v*c[1]+v*v*b[1];
          if(x>box.l-4&&x<box.r+4&&y>box.t-4&&y<box.b+4){score+=d<.2?14:6;break}
        }
      }
      return score;
    }
    function placeTag(i,nearby){
      const tag=tags.get(i),[x,y]=graph().get(i);
      let box,best=Infinity;
      if(labelSides.has(i))box=tagBox(i,labelSides.get(i));
      else for(const side of [2,6,0,4,1,3,7,5]){
        const option=tagBox(i,side);
        let score=edgePenalty(i,option);
        if(narrow&&sides[side][0])score+=28;
        for(const other of nearby){
          if(other.i===i||option.r+4<other.l||option.l-4>other.r||option.b+4<other.t||option.t-4>other.b)continue;
          score+=other.disc?1000:120;
        }
        if(score<best){box=option;best=score}
        if(!score)break;
      }
      tag.box={i,...box};
      tag.el.style.transformOrigin=(x<box.l?'left':x>box.r?'right':'center')+' '+
        (y<box.t?'top':y>box.b?'bottom':'center');
      tag.el.style.left=(box.l-x+radius(i))+'px';
      tag.el.style.top=(box.t-y+radius(i))+'px';
    }
    function arrangeTags(){
      tags.clear();
      narrow=board.clientWidth<=510;
      for(const node of $('nodes').children){
        const el=node.querySelector('.ts-label');
        tags.set(keyOf(node),{el,w:el.offsetWidth,h:el.offsetHeight});
      }
      const obstacles=[];
      for(const [i,[x,y]] of graph()){
        const r=radius(i)+4;
        obstacles.push({i,disc:true,l:x-r,r:x+r,t:y-r,b:y+r});
      }
      // An explicitly placed name takes precedence over automatic ones.
      for(const manual of [true,false])for(const i of graph().keys()){
        if(labelSides.has(i)!==manual)continue;
        placeTag(i,obstacles);
        obstacles.push(tags.get(i).box);
      }
    }
    function nodeHTML(i,[x,y]){
      const part=typeof i==='string',heading=!part&&group(i);
      const id=part?i:assigned(i),open=!part&&expanded.has(i);
      const text=part?name(i):label(i);
      const n=nodes[i];
      const info=part?count(summary.counts.get(id),'result'):heading?
        (n.kind==='section'?'Section':'Subsection')+' · '+count(n.count,'result'):n.text||'';
      const title=esc([text,info,part?'':id?name(id):'Unassigned'].filter(Boolean).join(' · '));
      const hint=(open?'Collapse and assign all descendants to this node’s part':'Expand')+' '+text;
      return '<div class="ts-node" '+(part?'data-theory="'+esc(i)+'"':'data-node="'+i+'"')+
        ' data-kind="'+(part?'part':n.kind)+'" data-open="'+open+'" style="left:'+x+'px;top:'+y+
        'px;--r:'+radius(i)+'px;--tint:'+color(id)+'">'+
        '<button type="button" class="ts-pick" aria-controls="ts-contents" aria-pressed="'+(part?active===i:selected===i)+
        '" title="'+title+'" aria-label="'+title+'">'+(id?number(id):'')+'</button>'+
        '<span class="ts-label" title="'+title+' · Drag to place the name. Alt-click for automatic placement."><button type="button" class="ts-caption" tabindex="-1">'+esc(text)+'</button>'+
        (heading?'<button type="button" class="ts-toggle" aria-expanded="'+open+'" title="'+esc(hint)+'" aria-label="'+esc(hint)+'">'+
          (open?icons.less:icons.add)+'</button>':'')+'</span></div>';
    }
    function renderNodes(){
      closeContents();
      if(partGraph){layoutParts();$('regions').replaceChildren()}
      renderEdges();
      $('nodes').innerHTML=Array.from(graph(),([i,pos])=>nodeHTML(i,pos)).join('');
      arrangeTags();
    }
    function toolbar(){
      const drawButton=$('draw');
      drawButton.setAttribute('aria-pressed',draw);
      drawButton.setAttribute('aria-label',draw?'Cancel drawing':partGraph?'Back to nodes':'Draw region');
      $('tree').setAttribute('aria-pressed',partGraph);
      drawButton.style.setProperty('--tint',color(active));
      drawButton.lastElementChild.textContent=draw?'Cancel':partGraph?'Back':'Draw region';
      board.classList.toggle('ts-drawing',draw);
      $('guide').textContent=draw?'Draw a loop or drag a rectangle around the nodes for Part '+number(active)+'.':'A → B means B cites A or uses a formulator from A.';
      if(partGraph)$('guide').textContent='A → B means Part B inherits Part A. Drag nodes to rearrange the tree.';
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
    // Inspect the manuscript hierarchy directly. Folding this outline never
    // touches the set of expanded graph nodes or the ownership of a result.
    function closeContents(restoreFocus=false){
      if(contents.hidden)return;
      contents.hidden=true;
      contents.replaceChildren();
      if(restoreFocus)contentsTrigger?.focus({preventScroll:true});
      contentsTrigger=null;
    }
    function dockContents(){
      if(contents.hidden||!contentsTrigger?.isConnected)return;
      const dot=contentsTrigger.getBoundingClientRect(),area=board.getBoundingClientRect();
      const label=contentsTrigger.nextElementSibling.getBoundingClientRect();
      if(area.width>=650){
        // Leave the node's expansion control accessible beside the pane.
        const left=Math.min(dot.left,label.left)-area.left,right=area.right-Math.max(dot.right,label.right);
        contents.dataset.dock=left>right?'left':'right';
        contents.style.setProperty('--ts-room',Math.max(left,right)-26+'px');
        return;
      }
      const above=Math.min(dot.top,label.top)-area.top,below=area.bottom-Math.max(dot.bottom,label.bottom);
      contents.dataset.dock=above>below?'above':'below';
      contents.style.setProperty('--ts-room',Math.max(above,below)-21+'px');
    }
    function showContents(key,keyboard){
      const part=typeof key==='string';
      const title=part?name(key):label(key);
      const total=part?summary.counts.get(key):nodes[key].count;
      const kind=part?'Part '+number(key):nodes[key].kind==='section'?'Section':
        nodes[key].kind==='subsection'?'Subsection':'Result';
      const proofs=new Map();
      function statement(i){
        const n=nodes[i],entry=window.adaPublicationEntry?.(item,n.id,n.text);
        const text=entry?.statement||esc(n.text||label(i));
        let html='<div class="math ts-statement">'+text+'</div>';
        if(entry?.proof){
          proofs.set(i,entry.proof);
          html+='<details class="ts-proof" data-proof="'+i+'"><summary>Proof</summary><div class="math"></div></details>';
        }
        return html;
      }
      function branch(i){
        const node=nodes[i];
        if(!group(i)){
          if(part&&summary.assignments[node.id]!==key)return '';
          return '<li class="ts-leaf"><strong>'+esc(label(i))+'</strong>'+statement(i)+'</li>';
        }
        const children=node.children.map(branch).join('');
        if(!children)return '';
        return '<li><details open><summary>'+esc(label(i))+'</summary><ul>'+children+'</ul></details></li>';
      }
      let tree;
      if(!part&&!group(key))tree=statement(key);
      else if(!total)tree='<p>No results assigned to this part yet.</p>';
      else tree='<ul class="ts-outline">'+(part?tops:nodes[key].children).map(branch).join('')+'</ul>';
      contentsTrigger=$('nodes').querySelector((part?'[data-theory="'+key+'"]':'[data-node="'+key+'"]')+' .ts-pick');
      contents.style.setProperty('--tint',color(part?key:assigned(key)));
      const caption=part||group(key)?(title===kind?'Contents':kind)+' · '+count(total,'result'):'Result';
      contents.innerHTML='<div class="ts-contents-head"><div><div class="ts-contents-kind">'+esc(caption)+'</div>'+
        '<h3 id="ts-contents-title">'+esc(title)+'</h3></div>'+action('closeContents','Close contents',icons.close)+'</div>'+
        '<div class="ts-contents-body" tabindex="0" role="region" aria-label="Contents of '+esc(title)+'">'+tree+'</div>';
      for(const proof of contents.querySelectorAll('[data-proof]')){
        proof.addEventListener('toggle',()=>{
          if(!proof.open||!proof.isConnected)return;
          const render=proofs.get(Number(proof.dataset.proof));
          if(render){
            proof.lastElementChild.innerHTML=render();
            proofs.delete(Number(proof.dataset.proof));
          }
        });
      }
      contents.hidden=false;
      dockContents();
      if(keyboard)contents.lastElementChild.focus({preventScroll:true});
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
        detail.innerHTML='<p><strong>Click a node to browse its contents.</strong> Use + to expand it on the graph. Drag a node or its name to reposition it.</p>';
        return;
      }
      const i=selected,n=nodes[i],id=assigned(i);
      const info=expanded.has(i)?'Collapsing assigns all '+count(n.count,'result')+' to this part.':group(i)?'Moving this node assigns all '+count(n.count,'result')+'.':n.text||'';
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
      closeContents();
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
      if(!partGraph)renderRegions();
      renderNodes();renderDetail();renderAside();toolbar();
      if(rescale)fit();
    }
    function select(i,keyboard=false){
      selected=i;
      for(const el of $('nodes').querySelectorAll('.ts-node'))el.firstElementChild.setAttribute('aria-pressed',Number(el.dataset.node)===selected);
      renderEdges();renderDetail();
      if(i==null)closeContents();else showContents(i,keyboard);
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
        case 'closeContents':closeContents(true);break;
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
          regions=regions.filter(region=>region.id!==editing);
          for(const [i,id] of members)if(id===editing)members.delete(i);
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
      if(button.matches('.ts-caption')&&e.altKey){
        const i=keyOf(button.closest('.ts-node'));
        if(labelSides.has(i)){record();labelSides.delete(i);arrangeTags();toolbar()}
        return;
      }
      const part=button.closest('[data-theory]');
      if(button.matches('.ts-choose')||part){
        active=part?part.dataset.theory:button.closest('[data-part]').dataset.part;
        editing=null;
        if(partGraph){renderNodes();renderDetail()}
        renderAside();toolbar();
        if(part)showContents(active,e.detail===0);
        return;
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
    // Use the very same path for the preview, the boundary and containment.
    // A direct drag draws a rounded rectangle. Closing a loop keeps the
    // actual contour traced by the pointer, including concave boundaries.
    function locationInBoard(e){
      const rect=board.getBoundingClientRect();
      const x=e.clientX-rect.left,y=e.clientY-rect.top;
      return {x,y,world:[(x-point.x)/point.z,(y-point.y)/point.z]};
    }
    function outline(d){
      const [a,b]=d.start.world,[x,y]=d.end.world;
      const loop=d.trace.length>=5&&d.extent>14/point.z&&Math.hypot(x-a,y-b)<d.extent*.53;
      if(loop){
        let path='M'+a+' '+b;
        for(let k=1;k<d.trace.length;k++){
          const [u,v]=d.trace[k],[p,q]=d.trace[k+1]||[x,y];
          path+='Q'+u+' '+v+' '+(u+p)/2+' '+(v+q)/2;
        }
        return path+'Q'+x+' '+y+' '+a+' '+b+'Z';
      }
      const pad=d.moved?5:26;
      const l=Math.min(a,x)-pad,r=Math.max(a,x)+pad,t=Math.min(b,y)-pad,h=Math.max(b,y)+pad;
      const k=Math.min(24,(r-l)/2,(h-t)/2);
      return 'M'+(l+k)+' '+t+'H'+(r-k)+'Q'+r+' '+t+' '+r+' '+(t+k)+'V'+(h-k)+'Q'+r+' '+h+' '+(r-k)+' '+h+
        'H'+(l+k)+'Q'+l+' '+h+' '+l+' '+(h-k)+'V'+(t+k)+'Q'+l+' '+t+' '+(l+k)+' '+t+'Z';
    }
    const contains=(region,[x,y])=>hitTest.isPointInPath(region.path,x,y,'evenodd');
    function regionAt(pos){
      for(let i=regions.length-1;i>=0;i--)if(contains(regions[i],pos))return regions[i].id;
      return '';
    }
    function droppedPart(d,pos){
      const id=regionAt(pos);
      return id===regionAt(d.anchor)?assigned(d.index):id;
    }
    // Leave stationary nodes alone. Only adjust a drop that would hide
    // another node, preferring free space inside the requested region.
    function freePoint(i,pos){
      const available=([x,y])=>{
        for(const [j,[u,v]] of graph()){
          if(i!==j&&Math.hypot(x-u,y-v)<radius(i)+radius(j)+8)return false;
        }
        return true;
      };
      if(available(pos))return pos;
      const zone=!partGraph&&regionAt(pos);
      let fallback;
      for(let r=6;r<400;r+=6){
        for(let k=0;k<16;k++){
          const angle=k*Math.PI/8;
          const attempt=[pos[0]+r*Math.cos(angle),pos[1]+r*Math.sin(angle)];
          if(!available(attempt))continue;
          if(partGraph||regionAt(attempt)===zone)return attempt;
          fallback??=attempt;
        }
        if(r>70&&fallback)break;
      }
      return fallback||pos;
    }
    let suppressClick=false,frame=0;
    board.addEventListener('pointerdown',e=>{
      if(e.button!==0||drag||e.target.closest('.ts-camera,.ts-shortcut')||!draw&&e.target.closest('.ts-toggle'))return;
      const node=e.target.closest('.ts-node');
      if(!node)closeContents();
      const start=locationInBoard(e),index=node?keyOf(node):null;
      const kind=draw?'draw':!node?'pan':e.target.closest('.ts-label')?'label':'move';
      drag={pointer:e.pointerId,start,end:start,origin:{...point},node,index,kind,moved:false,
        anchor:graph().get(index),side:labelSides.get(index),trace:[start.world],extent:0};
      if(e.target.setPointerCapture&&e.isTrusted)e.target.setPointerCapture(e.pointerId);
    });
    function moveTag(i){
      const nearby=[];
      for(const [j,[x,y]] of graph()){
        if(i===j)continue;
        const rad=radius(j)+4;
        nearby.push(tags.get(j).box,{l:x-rad,r:x+rad,t:y-rad,b:y+rad,disc:true});
      }
      placeTag(i,nearby);
    }
    function paintDrag(){
      frame=0;
      const d=drag;
      if(!d||!d.moved)return;
      const {index:i,end,start}=d,dx=end.x-start.x,dy=end.y-start.y;
      if(d.kind==='pan'){
        point.x=d.origin.x+dx;point.y=d.origin.y+dy;camera();return;
      }
      if(d.kind==='draw'){
        $('ghost').innerHTML='<path d="'+outline(d)+'" fill-rule="evenodd" fill="'+color(active)+
          '" fill-opacity=".17" stroke="'+color(active)+'" stroke-width="2" stroke-dasharray="7 5"/>';
        return;
      }
      d.node.classList.add('ts-moving');
      if(d.kind==='label'){
        const {w,h}=tags.get(i),gap=radius(i)+7;
        const u=(end.world[0]-d.anchor[0])/(gap+w/2),v=(end.world[1]-d.anchor[1])/(gap+h/2);
        const scale=Math.max(Math.abs(u),Math.abs(v));
        if(scale>.05)labelSides.set(i,[u/scale,v/scale]);
      }else{
        const pos=[d.anchor[0]+dx/point.z,d.anchor[1]+dy/point.z];
        graph().set(i,pos);
        d.node.style.left=pos[0]+'px';d.node.style.top=pos[1]+'px';
        if(!partGraph){
          const part=droppedPart(d,pos);
          d.node.style.setProperty('--tint',color(part));
          d.node.firstElementChild.textContent=part?number(part):'';
        }
        for(const line of incident.get(i)||[])connect(line);
      }
      moveTag(i);
    }
    function updateDrag(e){
      const end=drag.end=locationInBoard(e);
      const distance=Math.hypot(end.x-drag.start.x,end.y-drag.start.y);
      if(!drag.moved&&distance<3)return;
      const first=!drag.moved;
      if(first)closeContents();
      drag.moved=true;
      if(drag.kind==='draw'){
        const [x,y]=drag.trace.at(-1);
        drag.extent=Math.max(drag.extent,distance/point.z);
        if(Math.hypot(end.world[0]-x,end.world[1]-y)*point.z>4)drag.trace.push(end.world);
      }
      if(first)paintDrag();
      else if(!frame)frame=requestAnimationFrame(paintDrag);
    }
    board.addEventListener('pointermove',e=>{
      if(drag&&e.pointerId===drag.pointer)updateDrag(e);
    });
    function endDrag(cancel){
      const d=drag;
      if(frame){cancelAnimationFrame(frame);frame=0}
      if(!cancel)paintDrag();
      drag=null;
      $('ghost').replaceChildren();
      if(!d.moved&&(cancel||d.kind!=='draw'))return;
      suppressClick=true;setTimeout(()=>{suppressClick=false},0);
      if(d.kind==='pan'){
        if(cancel){Object.assign(point,d.origin);camera()}
        return;
      }
      if(d.kind==='move'){
        const target=graph().get(d.index);
        graph().set(d.index,d.anchor);
        if(!cancel){
          record();
          graph().set(d.index,freePoint(d.index,target));
          if(!partGraph)assign(d.index,droppedPart(d,target));
        }
      }else if(d.kind==='label'){
        const side=labelSides.get(d.index);
        if(d.side===undefined)labelSides.delete(d.index);else labelSides.set(d.index,d.side);
        if(!cancel&&side!==undefined){record();labelSides.set(d.index,side)}
      }else if(!cancel){
        const path=outline(d),region={id:active,d:path,path:new Path2D(path)};
        record();regions.push(region);
        for(const [i,pos] of positions)if(contains(region,pos))assign(i,active);
        draw=false;
      }
      redraw();
    }
    board.addEventListener('click',e=>{if(suppressClick&&e.detail!==0){e.stopPropagation();e.preventDefault()}},true);
    board.addEventListener('pointerup',e=>{
      if(drag&&drag.pointer===e.pointerId){updateDrag(e);endDrag(false)}
    });
    board.addEventListener('pointercancel',e=>{if(drag&&drag.pointer===e.pointerId)endDrag(true)});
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
