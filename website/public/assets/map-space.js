/* Spatial view of published theories. DOM labels face the viewer. Their
   positions and the SVG connections share the same perspective camera. */
(() => {
  'use strict';
  const readerURL=new URL('reader-model.js?v=19',document.currentScript.src);
  let reader;
  function loadReader(){
    if(window.adaReadingModel)return Promise.resolve();
    if(!reader)reader=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=readerURL;
      script.onload=resolve;
      script.onerror=()=>{reader=null;script.remove();reject(Error('Reader unavailable'))};
      document.head.append(script);
    });
    return reader;
  }

  // Reading a manuscript uses the public reader's sandbox. Retain just
  // section titles, addresses and references, never entire proof plans.
  async function readSections(id,signal){
    const response=await fetch('/api/publications/'+encodeURIComponent(id),{signal});
    if(!response.ok)throw Error('Edition unavailable');
    const {publication:p}=await response.json();
    if(!p||p.id!==id||typeof p.raw!=='string')throw Error('Invalid edition');
    await loadReader();
    signal.throwIfAborted();
    const model=await window.adaReadingModel(p.raw,p.ancestors);
    return {...window.adaMapSections(model,p.ancestors||[]),version:p.version,title:p.title,proofStats:p.proofStats,parents:p.parents,extends:p.extends,adaGenerated:p.adaGenerated===true,structure:p.structure,saturationVersion:p.saturationVersion,saturationBadge:p.saturationBadge};
  }

  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const centre=(i,n)=>i-(n-1)/2;
  const vector=(x=0,y=0,z=0)=>({x,y,z});
  const plus=(a,b)=>vector(a.x+b.x,a.y+b.y,a.z+b.z);
  const linear=(a,b,t)=>a+(b-a)*t;
  const colours={inherit:'#685681',extends:'#00766a',local:'#3871a0',cross:'#c32161',route:'#8048b5'};
  const captions={inherit:'Inheritance',extends:'Extends',local:'Within a theory',cross:'Direct citation',route:'Via another theory'};
  const svgNS='http://www.w3.org/2000/svg';
  const tools={
    fit:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5M9 9h6v6H9z',
    reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
    larger:'M5 12h14M12 5v14',smaller:'M5 12h14',
    expand:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
    shrink:'M3 9h6V3m6 0v6h6M9 21v-6H3m12 6v-6h6',
    pan:'M12 2v20M2 12h20M9 5l3-3 3 3m0 14-3 3-3-3M5 9l-3 3 3 3m14 0 3-3-3-3'
  };
  const glyph=name=>'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8"><path d="'+tools[name]+'"/></svg>';
  const control=(name,label)=>'<button type="button" data-action="'+name+'" aria-label="'+label+'" title="'+label+'">'+glyph(name)+'</button>';

  // The sections of each open book occupy their own volume, below its
  // title. Keep book order stable as data arrives and place the other
  // theories in smaller groups to either side of the comparison.
  function layout(books,opened,indexes,phone){
    const nodes=new Map(),layers=window.adaMapLayers(books,{spatial:true}),ordered=layers.flat();
    const groups=ordered.filter(t=>opened.has(t.slug)&&indexes.get(t.slug)?.sections.length);
    // Keep a clear strip for extension links under open titles.
    const strip=books.some(t=>t.extends?.length)?34:0;
    const paired=groups.length===2&&!phone&&groups.every(t=>indexes.get(t.slug).sections.length<=16);
    function place(t,x,y,z,section=null,small=false){
      const key=t.slug+(section?':'+section.id:'');
      const narrow=phone&&groups.length;
      const w=section?(paired?256:184):small||narrow?197:242;
      const h=section?(paired?40:44):small||narrow?80:91;
      if(narrow){small=!section;z*=.54}
      nodes.set(key,{key,book:t,section,small,paired,w,h,base:vector(x,y,z)});
    }
    if(!groups.length){
      layers.forEach((row,i)=>row.forEach((t,j)=>{
        const k=centre(j,row.length),level=centre(i,layers.length);
        place(t,k*310+Math.sin(level*1.6)*51,level*139,Math.cos(level*1.35)*108+k*58);
      }));
      return nodes;
    }
    // On portrait screens, compare two vertical columns. Move the other
    // theories to the top and bottom so labels can use the screen width.
    if(phone){
      const cols=groups.length===1?2:groups.length;
      const length=Math.max(...groups.map(t=>indexes.get(t.slug).sections.length));
      const step=groups.length>1?56:65;
      const high=Math.ceil(length*groups.length/cols)*step+94+strip;
      groups.forEach((t,g)=>{
        const centreX=centre(g,groups.length)*251;
        place(t,centreX,-high/2+31,0);
        indexes.get(t.slug).sections.forEach((s,i)=>{
          const x=groups.length===1?centre(i%2,2)*238:centreX;
          const row=groups.length===1?Math.floor(i/2):i;
          place(t,x,-high/2+118+strip+row*step,Math.sin(i)*21,s);
        });
      });
      const others=ordered.filter(t=>!groups.includes(t));
      const above=others.filter(t=>ordered.indexOf(t)<ordered.indexOf(groups[0]));
      const below=others.filter(t=>!above.includes(t));
      for(const [index,shelf] of [above,below].entries()){
        shelf.forEach((t,j)=>{
          const row=Math.floor(j/cols),y=high/2+63+row*90;
          place(t,centre(j%cols,Math.min(cols,shelf.length-row*cols))*242,index?y:-y,-50);
        });
      }
      return nodes;
    }
    // Face two ordinary section lists across a clear channel. Very long
    // manuscripts wrap into columns so the complete graph remains usable.
    const columns=groups.map(t=>{
      const sections=indexes.get(t.slug).sections;
      const n=paired?1:sections.length>24?3:sections.length>8?2:1;
      return {t,sections,n,width:paired?524:n*233+58,rows:Math.ceil(sections.length/n)};
    });
    const span=columns.reduce((sum,c)=>sum+c.width,0);
    const high=Math.max(...columns.map(c=>c.rows))*(paired?56:74)+88+strip;
    let left=-span/2;
    columns.forEach(({t,n,sections,width},i)=>{
      const x=left+width/2,z=centre(i,columns.length)*100;
      place(t,x,-high/2+32,z);
      sections.forEach((s,j)=>{
        const row=Math.floor(j/n),col=centre(j%n,n);
        const gap=paired?Math.min(109,(high-strip-143)/Math.max(1,sections.length-1)):74;
        place(t,x+col*233,-high/2+(paired?110:139)+strip+row*gap,z+Math.sin(row*1.25)*28+col*78,s);
      });
      left+=width;
    });
    const before=[],after=[],other=[];
    const younger=new Set(groups.map(t=>t.slug));
    for(const t of ordered)if(t.parentIds.some(id=>younger.has(id)))younger.add(t.slug);
    const older=new Set(groups.map(t=>t.slug));
    for(const t of [...ordered].reverse())if(older.has(t.slug))t.parentIds.forEach(id=>older.add(id));
    for(const t of ordered){
      if(groups.includes(t))continue;
      if(older.has(t.slug))before.push(t);
      else if(younger.has(t.slug))after.push(t);
      else other.push(t);
    }
    for(const t of other)(before.length<after.length?before:after).push(t);
    [before,after].forEach((side,i)=>side.forEach((t,j)=>{
      const dir=i?1:-1, row=j%8, col=Math.floor(j/8);
      const y=centre(row,Math.min(8,side.length-col*8))*110;
      place(t,dir*(span/2+(paired?95:180)+col*250),y,dir*75+Math.sin(j*2)*32,null,true);
    }));
    return nodes;
  }

  // Orbit about the graph centre. Inverting the same orthogonal rotation
  // makes dragging follow the pointer, even when viewed from behind.
  function camera(yaw,pitch,distance){
    const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch);
    return {
      project({x,y,z}){
        const depth=-x*b+z*a,Z=y*d+depth*c;
        const k=distance/(distance-Z);
        return {x:(x*a+z*b)*k,y:(y*c-depth*d)*k,z:Z,k};
      },
      inverse(x,y,z){
        const depth=z*c-y*d;
        return vector(x*a-depth*b,y*c+z*d,x*b+depth*a);
      }
    };
  }

  // Give curved edges a short straight terminal segment normal to the
  // receiving label. The arrow tip stays clear of the card at every zoom.
  function pathBetween(a,b,{kind,exit,entry,parallel},boxes){
    if(kind==='extends'){
      // Approach the underside of the earlier work even when the titles
      // are side by side. Offset any matching inheritance arrow.
      const port=(box,other,at)=>box.x+box.hw*(at??clamp((other.x-box.x)*.28/box.hw+(parallel ? .28 : 0),-.67,.67));
      const x=port(a,b,exit),y=a.y-a.hh,u=port(b,a,entry),v=b.y+b.hh+5;
      if(y>v+12){
        // Sweep past intervening rows on the nearer free side.
        if(y-v>(a.hh+b.hh)*1.6){
          let left=Infinity,right=-Infinity;
          for(const box of boxes.values()){
            if(box.y<=v||box.y>=y)continue;
            left=Math.min(left,box.x-box.hw-16);right=Math.max(right,box.x+box.hw+16);
          }
          if(left<right){
            const lane=(x+u<left+right)?left:right;
            const side=lane===left ? -.67 : .67,p=a.x+side*a.hw,q=b.x+side*b.hw;
            return `M${p} ${y} Q${p} ${y-13} ${lane} ${y-13} V${v+15} Q${q} ${v+15} ${q} ${v+7} V${v}`;
          }
        }
        const mid=(y+v)/2;
        return `M${x} ${y} C${x} ${mid} ${u} ${mid} ${u} ${v+7} V${v}`;
      }
      const start=a.y+a.hh,low=Math.max(start,v)+20;
      if(start>v+22&&Math.abs(a.x-b.x)>a.hw+b.hw+16){
        const side=Math.sign(b.x-a.x),p=a.x+side*a.hw;
        const track=v+21+side*(exit??0)*16;
        const q=a.y+clamp(track-a.y,-a.hh*.6,a.hh*.6);
        return `M${p} ${q} Q${p+side*18} ${q} ${p+side*18} ${track} H${u-side*12} Q${u} ${track} ${u} ${v+9} V${v}`;
      }
      if(Math.abs(a.x-b.x)<a.hw+b.hw&&b.y>a.y){
        const lane=Math.max(a.x+a.hw,b.x+b.hw)+22;
        return `M${a.x+a.hw} ${a.y} Q${lane} ${a.y} ${lane} ${a.y+22} V${low-10} Q${lane} ${low} ${u} ${low} V${v}`;
      }
      return `M${x} ${start} C${x} ${low} ${u} ${low} ${u} ${v+7} V${v}`;
    }
    const dx=b.x-a.x,dy=b.y-a.y;
    const horizontal=Math.abs(dx)>(a.hw+b.hw+13)&&
      (kind==='cross'||kind==='route'||Math.abs(dy)<a.hh+b.hh+28);
    const flip=(x,y)=>horizontal?x+','+y:y+','+x;
    const [u,v,du,dv,ha,hb,wa,wb]=horizontal?
      [a.x,a.y,dx,dy,a.hw,b.hw,a.hh,b.hh]:[a.y,a.x,dy,dx,a.hh,b.hh,a.hw,b.hw];
    const direction=du>=0?1:-1;
    const start=u+direction*ha,end=u+du-direction*(hb+5);
    const port=Math.tanh(dv/112)*.62;
    const p=v+(horizontal?(exit??port):port)*wa;
    const q=v+dv+(horizontal?(entry??-port):-port)*wb;
    // Let connections spanning several rows go around the column.
    if(!horizontal&&Math.abs(dy)>(a.hh+b.hh)*2.65&&Math.abs(dx)<Math.min(a.hw,b.hw)*1.25){
      const side=a.side|| (dx>0?1:-1);
      const x0=a.x+side*a.hw,x1=b.x+side*(b.hw+5),offset=side*Math.min(a.room??74,20+Math.min(55,Math.abs(dy)*.16));
      const lane=(side<0?Math.min(x0,x1):Math.max(x0,x1))+offset;
      return 'M'+x0+' '+a.y+' C'+lane+' '+a.y+' '+lane+' '+b.y+' '+(x1+side*8)+' '+b.y+' H'+x1;
    }
    if(Math.abs(du)<ha+hb+12){
      // A sideways detour keeps the head visible during foreshortening.
      const sign=dy<0?-1:1;
      const y=Math.max(a.y+a.hh,b.y+b.hh)+21,x=b.x+clamp(-dx/5,-b.hw*.6,b.hw*.6);
      if(Math.abs(dx)>a.hw+b.hw+4)
        return 'M'+a.x+' '+(a.y+a.hh)+' C'+a.x+' '+y+' '+x+' '+y+' '+x+' '+(b.y+b.hh+8)+' V'+(b.y+b.hh+4);
      const lane=Math.max(a.x+a.hw,b.x+b.hw)+28;
      return 'M'+(a.x+a.hw)+' '+(a.y+sign*a.hh*.5)+' C'+lane+' '+a.y+' '+lane+' '+b.y+' '+(b.x+b.hw+9)+' '+b.y+' H'+(b.x+b.hw+4);
    }
    const tail=end-direction*6,mid=(start+tail)/2;
    return 'M'+flip(start,p)+' C'+flip(mid,p)+' '+flip(mid,q)+' '+flip(tail,q)+' L'+flip(end,q);
  }

  window.adaSpatialMap=function(host,{esc,icon,mapCounts,url,publicationBadgesHTML}){
    const markers=Object.entries(colours).map(([kind,color])=>
      '<marker id="sp-'+kind+'" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="10" refX="7" refY="5" orient="auto">'+
      '<path fill="'+color+'" d="M0 1L10 5 0 9 1.9 5Z"/></marker>').join('');
    host.innerHTML='<div class="spaceRoot">'+
      '<div class="spaceTools"><div class="spaceLegend">'+Object.entries(captions).map(([kind,label])=>
        '<button data-filter="'+kind+'" aria-pressed="true" style="--edge:'+colours[kind]+'"><i></i>'+label+'</button>').join('')+'</div>'+
      '<div class="spaceControls">'+control('pan','Pan instead of rotating')+control('smaller','Zoom out')+
      control('larger','Zoom in')+control('fit','Fit to view')+control('reset','Reset positions and camera')+
      control('expand','Enlarge map')+'</div></div>'+
      '<div class="spaceStage" tabindex="0" role="region" aria-label="3D theory map" aria-describedby="spaceInstructions">'+
      '<svg class="spGroups" aria-hidden="true"></svg>'+
      '<svg class="spaceArcs" aria-hidden="true"><defs>'+markers+'</defs><g></g></svg>'+
      '<div class="spaceNodes"></div><svg class="orientation" viewBox="-34 -34 68 68" aria-hidden="true"></svg>'+
      '</div><div class="spaceStatus"><span role="status"></span><button data-action="retry" hidden>Retry</button>'+
      '<button data-action="collapse" hidden>Collapse all</button></div>'+
      '<div class="spaceDetail" hidden></div></div>'+
      '<p class="mapNote" id="spaceInstructions">Drag the background to rotate. Drag a theory to move it, or hold Alt while dragging to change its depth. Scroll or pinch to zoom. Select a section to follow its arrows.</p>';
    const root=host.firstChild,q=s=>root.querySelector(s);
    const stage=q('.spaceStage'),labels=q('.spaceNodes'),wires=q('.spaceArcs g'),compass=q('.orientation');
    const groups=q('.spGroups'),detail=q('.spaceDetail'),message=q('[role="status"]');
    const button=k=>q('[data-action="'+k+'"]');
    const view={yaw:0,pitch:0,scale:1,x:0,y:0};
    const home=()=>Object.assign(view,{yaw:.165,pitch:-.135});
    home();
    const expanded=new Set(),offsets=new Map(),indexes=new Map(),loading=new Map(),failed=new Set(),hidden=new Set();
    const listeners=new AbortController();
    let books=[],aliases=new Map(),chosen='',showExtensions=true,nodes=new Map(),edges=[],wanted=new Set(),pinned=new Map();
    let display=[],selection='',hover='',pan=false,disposed=false,frame,cam,fit=true,shape='';
    const latest=id=>aliases.get(id)||id;
    const pin=id=>pinned.get(id)||id;
    const portrait=()=>stage.clientWidth<720&&stage.clientHeight>stage.clientWidth;
    const isOpen=id=>expanded.has(latest(id))&&indexes.get(id)?.sections.length;
    const title=n=>n.section?.title||n.book.title;
    function requestData(){
      // On demand, start with the selected books, then check descendants
      // for their citations back to an open book. Ancestors' bodies are
      // needed only when tracing a route through an intervening edition.
      const needed=new Set(expanded),pins=new Map();
      const layers=window.adaMapLayers(books,{spatial:true,extensions:false}).flat();
      for(const t of layers){
        if(t.parentIds.some(id=>needed.has(id))||t.ancestorIds?.some(id=>expanded.has(latest(id))))needed.add(t.slug);
      }
      if(expanded.size>1){
        for(const t of [...layers].reverse())if(expanded.has(t.slug)){
          for(const id of t.ancestorIds||[]){
            const slug=latest(id);
            if(needed.has(slug)&&!pins.has(slug))pins.set(slug,id);
          }
        }
      }
      pinned=pins;
      const visible=new Set(books.map(t=>t.slug));
      display=window.adaMapHierarchy(books.map(t=>{
        const slug=pin(t.slug),index=indexes.get(slug);
        const edition=slug===t.slug?{}:{id:slug,v:index?.version||'Earlier edition',title:index?.title||t.title,
          proofStats:index?.proofStats,adaGenerated:index?.adaGenerated,structure:index?.structure,saturationVersion:index?.saturationVersion,saturationBadge:index?.saturationBadge};
        const parents=slug!==t.slug&&Array.isArray(index?.parents)?index.parents.map(latest):t.parentIds;
        // An extension never asks for an edition or changes any pins.
        // If a different edition is on display, use its own metadata.
        const earlier=slug===t.slug?t.extends:index?.extends;
        // A pinned edition can carry additional links. Keep its own
        // metadata but do not reintroduce nodes outside the current view.
        const links=showExtensions&&Array.isArray(earlier)?earlier.map(latest).filter(id=>visible.has(id)).map(pin):[];
        const parentIds=[...new Set(parents.filter(id=>visible.has(id)&&id!==t.slug).map(pin))];
        return {...t,...edition,slug,parentIds,extends:links};
      }));
      wanted=new Set(Array.from(needed,pin));
      for(const [id,controller] of loading)if(!wanted.has(id))controller.abort();
      pump();
      refresh();
    }
    function pump(){
      if(disposed)return;
      for(const id of wanted){
        if(loading.size>=2)break;
        if(indexes.has(id)||failed.has(id)||loading.has(id))continue;
        const control=new AbortController();
        loading.set(id,control);
        const timer=setTimeout(()=>control.abort('timeout'),90000);
        readSections(id,control.signal).then(index=>{
          if(!control.signal.aborted)indexes.set(id,index);
        }).catch(()=>{
          if(!control.signal.aborted)failed.add(id);
        }).finally(()=>{
          clearTimeout(timer);
          loading.delete(id);
          if(disposed)return;
          if(control.signal.reason==='timeout')failed.add(id);
          if(wanted.has(id)&&latest(id)!==id&&indexes.has(id))requestData();
          else {pump();refresh()}
        });
      }
    }
    function status(){
      const pending=[...wanted].filter(id=>!indexes.has(id)&&!failed.has(id)).length;
      const failures=[...wanted].filter(id=>failed.has(id));
      const empty=display.find(t=>expanded.has(latest(t.slug))&&indexes.get(t.slug)?.sections.length===0);
      const compare=edges.filter(e=>e.from.includes(':')&&e.to.includes(':')&&e.kind!=='local').length;
      const linked=edges.some(e=>e.kind==='extends'&&expanded.has(latest(e.from))&&expanded.has(latest(e.to)));
      const earlier=display.filter(t=>t.slug!==latest(t.slug)&&expanded.has(latest(t.slug)));
      const text=!expanded.size?'Select a theory to see its sections. Select a second to compare them.':
        pending?'Reading citations… '+(wanted.size-pending)+' of '+wanted.size+' theories':
        empty?empty.title+' has no sections or statements to display.':
        expanded.size===1?'Select another theory to see connections between sections.':
        compare?compare+' section connection'+(compare===1?'':'s')+' between expanded theories.':
        linked?'Theories are linked by extension. No citation path found between their sections.':
        'No citation path found between these sections.';
      message.textContent=(failures.length?'Some citations are unavailable. ':'')+text+
        (earlier.length?' Showing the inherited edition of '+earlier.map(t=>t.title).join(', ')+'.':'');
      button('retry').hidden=!failures.length;
      button('collapse').hidden=!expanded.size;
      for(const el of root.querySelectorAll('[data-filter]')){
        const kind=el.dataset.filter;
        el.hidden=kind!=='inherit'&&!edges.some(e=>e.kind===kind);
        el.title=(hidden.has(kind)?'Show ':'Hide ')+el.textContent.toLowerCase()+' arrows';
        el.setAttribute('aria-pressed',!hidden.has(kind));
      }
    }
    function refresh(){
      if(disposed)return;
      const opened=new Set(Array.from(expanded,pin));
      const phone=portrait();
      const id=phone+JSON.stringify(display.map(t=>[t.slug,t.title,t.v,t.outsideLibrary,t.adaGenerated,t.structure,t.saturationVersion,t.saturationBadge,t.proofStats?.axioms,
        t.proofStats?.theorems,t.proofStats?.formulators,t.proofStats?.theoremFormulators,
        opened.has(t.slug),isOpen(t.slug)||0,t.parentIds,t.extends,chosen]));
      if(shape!==id){
        shape=id;
        nodes=layout(display,opened,indexes,phone);
        if(!nodes.has(selection))selection='';
        hover='';
        const focusKey=document.activeElement?.closest('[data-key]')?.dataset.key;
        const fragment=document.createDocumentFragment();
        const byId=new Map(display.map(t=>[t.slug,t]));
        const extendedBy=new Map(display.map(t=>[t.slug,[]]));
        for(const t of display)for(const id of t.extends)extendedBy.get(id)?.push(t.title);
        for(const n of nodes.values()){
          const t=n.book,s=n.section,open=opened.has(t.slug);
          const box=document.createElement('div'),action=document.createElement('button');
          const expandedTitle=open?'Collapse ':'Expand ';
          box.className='spNode '+(s?'spSection':('spTheory'+(open?' open':'')+(n.small?' compactBook':'')));
          if(s&&n.paired)box.classList.add('pairColumn');
          box.dataset.key=n.key;
          if(t.outsideLibrary&&!s)box.classList.add('mapOutside');
          if(latest(t.slug)===chosen&&!s)box.classList.add('chosen');
          box.style.width=n.w+'px';box.style.height=n.h+'px';
          action.type='button';
          action.title=s?t.title+' · '+s.title:expandedTitle+t.title+' · '+t.v;
          action.setAttribute('aria-label',s?s.title+' in '+t.title:expandedTitle+t.title);
          if(s){
            action.innerHTML='<span>'+esc(s.title)+'</span>';
          }else{
            action.setAttribute('aria-expanded',open);
            action.innerHTML='<span class="spBookTitle">'+esc(t.title)+'</span><i aria-hidden="true">'+(open?'−':'+')+'</i>'+
              '<span class="spMeta"><small>'+esc(t.v)+'</small>'+mapCounts(t)+'</span>';
            const description=[action.querySelector('.mapCounts').textContent];
            if(t.outsideLibrary)description.push('Prerequisite outside this library');
            if(t.extends.length)description.push('Extends '+t.extends.map(id=>byId.get(id)?.title||'Unavailable theory').join(', '));
            if(extendedBy.get(t.slug).length)description.push('Extended by '+extendedBy.get(t.slug).join(', '));
            action.setAttribute('aria-description',description.join('. '));
            if(description.length>1)action.title+=' · '+description.slice(1).join('. ');
          }
          box.append(action);
          if(!s){
            const link=document.createElement('a');
            link.href=url(t);link.title='Read '+t.title;link.setAttribute('aria-label',link.title);
            link.innerHTML=icon('out',15);box.append(link);
            box.insertAdjacentHTML('beforeend',publicationBadgesHTML(t));
          }
          n.el=box;n.button=action;
          fragment.append(box);
        }
        labels.replaceChildren(fragment);
        nodes.get(focusKey)?.button.focus({preventScroll:true});
        fit=true;
      }
      edges=window.adaMapRoutes(display,opened,indexes,aliases).filter(e=>nodes.has(e.from)&&nodes.has(e.to));
      // Keep the structural graph faint when comparing two sections. Links
      // into and out of those sections are brought to the front on hover.
      const paths=document.createDocumentFragment();
      for(const e of edges){
        const path=document.createElementNS(svgNS,'path');
        if(e.kind==='extends')e.parallel=nodes.get(e.from).book.parentIds.includes(e.to);
        path.dataset.kind=e.kind;path.dataset.from=e.from;path.dataset.to=e.to;
        path.setAttribute('stroke',colours[e.kind]);
        path.setAttribute('marker-end','url(#sp-'+e.kind+')');
        e.path=path;
        paths.append(path);
      }
      // Give each comparison arrow its own attachment point. Freeze
      // the order in world space so ports do not jump as the view rotates.
      for(const [side,other,name] of [['from','to','exit'],['to','from','entry']]){
        const ports=new Map();
        for(const e of edges){
          if(e.kind!=='extends'&&(e.kind==='local'||!nodes.get(e.from).section||!nodes.get(e.to).section))continue;
          if(!ports.has(e[side]))ports.set(e[side],[]);
          ports.get(e[side]).push(e);
        }
        for(const group of ports.values()){
          const extension=group[0].kind==='extends';
          if(extension&&group.length===1)continue;
          const axis=extension?'x':'y';
          group.sort((a,b)=>nodes.get(a[other]).base[axis]-nodes.get(b[other]).base[axis]);
          group.forEach((e,i)=>e[name]=centre(i,group.length)*Math.min(.48,1.55/Math.max(1,group.length-1)));
        }
      }
      wires.replaceChildren(paths);
      status();emphasize();inspect();redraw();
    }
    function toggle(key){
      const n=nodes.get(key);
      if(!n)return;
      if(n.section){
        selection=selection===key?'':key;
        hover='';
        emphasize();inspect();
        return;
      }
      const id=latest(key);
      if(expanded.has(id))expanded.delete(id);
      else expanded.add(id);
      selection='';
      requestData();
    }
    function emphasize(){
      const key=selection||hover;
      const neighbours=new Set([key]);
      const related=id=>id===key||id.startsWith(key+':');
      for(const e of edges){
        const hide=hidden.has(e.kind);
        e.path.style.display=hide?'none':'';
        const hit=key&&!hide&&(related(e.from)||related(e.to));
        if(hit){neighbours.add(e.from);neighbours.add(e.to)}
        const between=expanded.size>1&&e.from.includes(':')&&e.to.includes(':')&&e.kind!=='local';
        e.path.classList.toggle('hot',!!hit);
        e.path.classList.toggle('quiet',key?!hit:expanded.size>1&&!between&&e.kind!=='extends');
        if(hit)wires.append(e.path);
      }
      for(const n of nodes.values()){
        n.el.classList.toggle('dim',!!key&&!neighbours.has(n.key)&&!related(n.key)&&!neighbours.has(n.book.slug));
        n.el.classList.toggle('picked',selection===n.key);
        if(n.section)n.button.setAttribute('aria-pressed',selection===n.key);
      }
    }
    function inspect(){
      const n=nodes.get(selection);
      detail.hidden=!n;
      if(!n)return;
      const href=url(n.book)+(n.section.stamp?'#item-'+encodeURIComponent(n.section.stamp):'');
      detail.innerHTML='<div class="spDetailTitle"><a href="'+esc(href)+'">'+esc(n.book.title)+' · '+esc(title(n))+' '+icon('out',15)+'</a>'+
        '<button data-action="close" aria-label="Clear selection">'+icon('x')+'</button></div>';
      for(const [field,label] of [['to','Uses'],['from','Used by']]){
        const items=edges.filter(e=>e[field]===selection);
        if(!items.length)continue;
        const row=document.createElement('div');
        const head=document.createElement('b');head.textContent=label;row.append(head);
        for(const e of items){
          const key=field==='to'?e.from:e.to,other=nodes.get(key);
          const target=document.createElement('button');
          target.dataset.jump=key;
          target.style.setProperty('--edge',colours[e.kind]);
          const prefix=other.section&&other.book!==n.book?other.book.title+' · ':'';
          const via=e.via?' via '+e.via.map(id=>nodes.get(pin(latest(id)))?.book.title||'another theory').join(' → '):'';
          target.textContent=prefix+title(other)+via;
          row.append(target);
        }
        detail.append(row);
      }
    }


    // The translucent envelope is a visual grouping, never a citation.
    function drawGroups(){
      const regions=[];
      for(const id of expanded){
        const members=[...nodes.values()].filter(n=>latest(n.book.slug)===id&&n.section);
        if(!members.length)continue;
        const boxes=members.map(n=>n.screen),parent=nodes.get(pin(id)).screen;
        const pad=Math.min(14,view.scale*15);
        const x1=Math.min(...boxes.map(p=>p.x-p.hw))-pad,x2=Math.max(...boxes.map(p=>p.x+p.hw))+pad;
        const y1=Math.min(...boxes.map(p=>p.y-p.hh))-pad,y2=Math.max(...boxes.map(p=>p.y+p.hh))+pad;
        const x=clamp(parent.x,x1,x2),y=clamp(parent.y,y1,y2);
        regions.push('<path d="M'+parent.x+' '+parent.y+'L'+x+' '+y+'"/>'+
          '<rect x="'+x1+'" y="'+y1+'" width="'+(x2-x1)+'" height="'+(y2-y1)+'" rx="'+pad+'"/>');
      }
      groups.innerHTML=regions.join('');
    }
    function redraw(){
      if(!frame&&!disposed)frame=requestAnimationFrame(render);
    }
    function render(){
      frame=0;
      if(!nodes.size)return;
      const width=stage.clientWidth,height=stage.clientHeight;
      if(!width||!height)return;
      let radius=0;
      for(const n of nodes.values()){
        const offset=offsets.get(n.book.slug)||vector();
        n.position=plus(n.base,offset);
        if(n.section&&offsets.has(n.key))n.position=plus(n.position,offsets.get(n.key));
        radius=Math.max(radius,Math.hypot(n.position.x,n.position.y,n.position.z));
      }
      cam=camera(view.yaw,view.pitch,Math.max(1800,radius*3));
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(const n of nodes.values()){
        const p=n.projection=cam.project(n.position);
        // The wide seals project past the left edge of their theory.
        const overhang=n.section?0:n.book.standard&&n.book.freeSlots?62:n.book.standard||n.book.freeSlots?24:0;
        left=Math.min(left,p.x-(n.w/2+overhang)*p.k);
        right=Math.max(right,p.x+n.w*p.k/2);
        top=Math.min(top,p.y-n.h*p.k/2);
        bottom=Math.max(bottom,p.y+n.h*p.k/2);
      }
      if(fit){
        const margin=portrait()?48:54;
        view.scale=Math.min(1.24,(width-margin)/(right-left),(height-margin)/(bottom-top));
        view.x=-(left+right)*view.scale/2;view.y=-(top+bottom)*view.scale/2;
        fit=false;
      }
      // Keep badges readable on small screens while respecting the space
      // between projected nodes when the full map is zoomed out.
      labels.style.setProperty('--map-badge-scale',clamp(1/view.scale,1,1.7));
      for(const n of nodes.values()){
        const p=n.projection,k=p.k*view.scale;
        const x=width/2+view.x+p.x*view.scale,y=height/2+view.y+p.y*view.scale;
        n.screen={x,y,hw:n.w*k/2,hh:n.h*k/2};
        n.el.style.transform='translate3d('+x+'px,'+y+'px,0) scale('+k+') translate(-50%,-50%)';
        n.el.style.zIndex=String(Math.max(1,Math.round(5000+p.z)));
      }
      drawGroups();
      // Keep arrow proportions legible across different fit scales.
      const unit=clamp(view.scale,.44,1.05);
      q('.spaceArcs').setAttribute('viewBox','0 0 '+width/unit+' '+height/unit);
      const normalized=({x,y,hw,hh})=>{
        const left=x-hw,right=width-x-hw;
        const side=left<36?1:right<36?-1:0;
        return {x:x/unit,y:y/unit,hw:hw/unit,hh:hh/unit,side,room:Math.max(left,right)/unit};
      };
      const boxes=new Map();
      for(const n of nodes.values())boxes.set(n.key,normalized(n.screen));
      for(const e of edges)e.path.setAttribute('d',pathBetween(boxes.get(e.from),boxes.get(e.to),e,boxes));
      const axes=[['X',vector(21), '#c32161'],['Y',vector(0,-21),'#3871a0'],['Z',vector(0,0,21),'#7044ac']];
      compass.innerHTML=axes.map(([label,v,color])=>{
        const {x,y}=cam.project(v);
        return '<path stroke="'+color+'" stroke-width="1.6" d="M0 0L'+x+' '+y+'"/>'+
          '<text fill="'+color+'" x="'+x*1.28+'" y="'+(y*1.28+3)+'" text-anchor="middle">'+label+'</text>';
      }).join('');
    }
    function zoom(factor,x=stage.clientWidth/2,y=stage.clientHeight/2){
      const scale=clamp(view.scale*factor,.03,4),ratio=scale/view.scale;
      view.x=linear(x-stage.clientWidth/2,view.x,ratio);
      view.y=linear(y-stage.clientHeight/2,view.y,ratio);
      view.scale=scale;redraw();
    }
    function move(key,dx,dy,dz){
      const n=nodes.get(key);
      if(!n?.projection)return;
      const k=n.projection.k*view.scale;
      const shift=cam.inverse(dx/k,dy/k,dz/k);
      offsets.set(key,plus(offsets.get(key)||vector(),shift));redraw();
    }
    const pointers=new Map();
    let drag,blockClick=false;
    const point=e=>({x:e.clientX,y:e.clientY});
    const keyAt=e=>e.target.closest('[data-key]')?.dataset.key;
    function pair(){
      const [a,b]=pointers.values(),rect=stage.getBoundingClientRect();
      return {x:(a.x+b.x)/2-rect.left,y:(a.y+b.y)/2-rect.top,d:Math.hypot(a.x-b.x,a.y-b.y)};
    }
    stage.addEventListener('pointerdown',e=>{
      if(e.target.closest('a')||e.button>2)return;
      blockClick=false;
      pointers.set(e.pointerId,point(e));
      const key=keyAt(e);
      drag={key,pan:pan||e.shiftKey||e.button!==0,depth:e.altKey,start:point(e)};
      if(pointers.size>1)blockClick=true;
      // Capture on the original control so native taps still click it.
      e.target.setPointerCapture?.(e.pointerId);
    });
    stage.addEventListener('pointermove',e=>{
      if(!pointers.has(e.pointerId)||!drag)return;
      const p=pointers.get(e.pointerId),touch=pointers.size>1&&pair();
      if(!blockClick&&Math.hypot(e.clientX-drag.start.x,e.clientY-drag.start.y)<5)return;
      pointers.set(e.pointerId,point(e));
      blockClick=true;
      stage.classList.add('dragging');
      const dx=e.clientX-p.x,dy=e.clientY-p.y;
      if(touch){
        const next=pair();
        zoom(next.d/Math.max(1,touch.d),touch.x,touch.y);
        view.x+=next.x-touch.x;view.y+=next.y-touch.y;
      }else if(drag.key){
        if(drag.depth)move(drag.key,0,0,-dy*2);
        else move(drag.key,dx,dy,0);
      }else if(drag.pan){
        view.x+=dx;view.y+=dy;
      }else{
        view.yaw+=dx*.008;
        view.pitch=clamp(view.pitch-dy*.008,-1.52,1.52);
      }
      redraw();
    });
    function release(e){
      pointers.delete(e.pointerId);
      if(!pointers.size){stage.classList.remove('dragging');drag=null}
      else if(blockClick)drag={pan:true};
    }
    stage.addEventListener('pointerup',release);
    stage.addEventListener('pointercancel',release);
    stage.addEventListener('lostpointercapture',e=>{if(pointers.has(e.pointerId))release(e)});
    stage.addEventListener('contextmenu',e=>{if(!e.target.closest('a'))e.preventDefault()});
    stage.addEventListener('wheel',e=>{
      e.preventDefault();
      const rect=stage.getBoundingClientRect();
      zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?15:1),-135,135)*.002),e.clientX-rect.left,e.clientY-rect.top);
    },{passive:false});
    function highlight(e){
      if(drag||e.pointerType==='touch')return;
      hover=keyAt(e)||'';
      emphasize();
    }
    stage.addEventListener('pointerover',highlight);
    stage.addEventListener('pointerleave',()=>{hover='';emphasize()});
    stage.addEventListener('focusin',highlight);
    stage.addEventListener('focusout',()=>{hover='';emphasize()});
    stage.addEventListener('keydown',e=>{
      const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
      if(direction){
        const [x,y]=direction;
        if(e.shiftKey&&keyAt(e))move(keyAt(e),x*22,y*22,0);
        else if(e.altKey&&keyAt(e))move(keyAt(e),0,0,(x-y)*24);
        else if(pan){view.x+=x*36;view.y+=y*36}
        else{view.yaw+=x*.15;view.pitch=clamp(view.pitch-y*.15,-1.52,1.52)}
        redraw();
      }else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?.82:1.22);
      else if(e.key==='Home'){fit=true;redraw()}
      else return;
      e.preventDefault();
    });
    function enlarge(on){
      root.classList.toggle('enlarged',on);
      document.body.classList.toggle('spaceEnlarged',on);
      const b=button('expand');
      b.innerHTML=glyph(on?'shrink':'expand');
      b.setAttribute('aria-label',b.title=on?'Exit enlarged view':'Enlarge map');
      b.setAttribute('aria-pressed',on);
      fit=true;redraw();
    }
    function clearSelection(){
      selection='';hover='';emphasize();inspect();
    }
    document.addEventListener('keydown',e=>{
      if(e.key!=='Escape')return;
      if(selection)clearSelection();
      else if(root.classList.contains('enlarged'))enlarge(false);
    },{signal:listeners.signal});
    button('pan').setAttribute('aria-pressed','false');
    root.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b)return;
      const key=keyAt(e);
      if(key){if(!blockClick||!e.detail)toggle(key);return}
      if(b.dataset.jump){toggle(b.dataset.jump);return}
      if(b.dataset.filter){
        const k=b.dataset.filter;
        if(hidden.has(k))hidden.delete(k);else hidden.add(k);
        status();emphasize();return;
      }
      switch(b.dataset.action){
        case 'pan':pan=!pan;b.setAttribute('aria-pressed',pan);stage.classList.toggle('panning',pan);break;
        case 'smaller':zoom(.8);break;
        case 'larger':zoom(1.25);break;
        case 'reset':home();offsets.clear();clearSelection();fit=true;redraw();break;
        case 'fit':fit=true;redraw();break;
        case 'expand':enlarge(!root.classList.contains('enlarged'));break;
        case 'close':clearSelection();break;
        case 'retry':failed.clear();requestData();break;
        case 'collapse':expanded.clear();clearSelection();requestData();break;
      }
    });
    stage.addEventListener('click',e=>{if(!keyAt(e)&&!blockClick)clearSelection()});
    const observer=new ResizeObserver(()=>{
      if(!shape.startsWith(String(portrait()))){refresh();return}
      fit=true;redraw();
    });
    observer.observe(stage);
    return {
      update(list,editionAliases,selected,includeExtensions=true){
        books=list;aliases=editionAliases;chosen=selected;showExtensions=includeExtensions;
        for(const slug of expanded)if(!books.some(t=>t.slug===slug))expanded.delete(slug);
        requestData();
      },
      dispose(){
        disposed=true;
        document.body.classList.remove('spaceEnlarged');
        listeners.abort();
        observer.disconnect();
        cancelAnimationFrame(frame);
        for(const controller of loading.values())controller.abort();
      }
    };
  };
})();
