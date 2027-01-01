(() => {
  'use strict';
  const el=name=>document.getElementById('am-'+name);
  const {ArgumentGraph}=ADAArgumentGraph,{Space,colors}=ADAArgumentSpace;
  const loader=ADAArgumentLoader;
  const symbols={
    chart:'M3 3v18h18M8 16V6m5 10V9m5 7v-4',
    minus:'M5 12h14',expand:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
    shrink:'M3 9h6V3m6 0v6h6M9 21v-6H3m12 6v-6h6',
    fit:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5M9 9h6v6H9z',
    reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
    pan:'M12 2v20M2 12h20M9 5l3-3 3 3m0 14-3 3-3-3M5 9l-3 3 3 3m14 0 3-3-3-3',
    orbit:'<ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-35 12 12)"/><circle cx="12" cy="12" r="1.5"/><path d="M6 6a9 9 0 0 1 11 13"/>',
    box:'M8 4H4v4m8-4h2m3 0h3v4M4 12v2m0 3v3h4m4 0h2m3 0h3v-3m0-5v2'
  };
  Object.assign(pict,symbols);
  for(const button of document.querySelectorAll('[data-icon]'))button.insertAdjacentHTML('afterbegin',icon(button.dataset.icon,17));
  const kindNames={root:'Loaded theory',inheritor:'Inheriting theory',import:'Prerequisite',
    section:'Section',subsection:'Subsection',axiom:'Axiom',assumption:'Assumption',
    theorem:'Theorem',conclusion:'Conclusion',subargument:'Subargument',
    axiomFormulator:'Axiom formulator',theoremFormulator:'Theorem formulator'};
  function element(tag,text,cls){
    const item=document.createElement(tag);
    if(text!==undefined)item.textContent=text;
    if(cls)item.className=cls;
    return item;
  }
  function dot(kind){
    const mark=element('i','','am-dot');
    mark.style.setProperty('--color',colors[kind]);
    return mark;
  }
  const theoryKinds=['root','import','inheritor'];
  for(const [kind,label] of Object.entries({root:'Theory',import:'Prerequisite',inheritor:'Inheriting theory',
      section:'Section',subsection:'Subsection',
      axiom:'Axiom / assumption',subargument:'Subargument',theorem:'Theorem / conclusion',
      axiomFormulator:'Axiom formulator',theoremFormulator:'Theorem formulator'})){
    const item=element('span',label);
    if(!theoryKinds.includes(kind))item.dataset.proofLayer='';
    item.prepend(dot(kind));el('key').append(item);
  }
  const format=n=>n.toLocaleString('en');
  const book=el('book'),input=el('file'),find=el('find'),results=el('results'),detail=el('detail');
  const layers=['hierarchy','dependence','direct'];
  const directions={};
  let graph,manuscript,books,editions=[],recursive=false,controller,current='',hovered,worker;
  const score=ADAArgumentComplexity.format;
  let measuring;
  const metricText=n=>manuscript?.measuring?.has(n.docId)?'Measuring…':score(n.complexityUnits);
  function scoreDetail(n){
    if(!manuscript.theories.has(n.docId)){
      detail.append(element('p','Choose Complexity to open this edition and measure its declarations.'));
      return;
    }
    const line=element('div',undefined,'am-score');
    line.append(element('span','Complexity'),element('strong',metricText(n)));
    if(n.declaration&&n.statementUnits!=null){
      const proof=n.proofPending?'Unscored':n.proofUnits==null?'No proof':score(n.proofUnits);
      line.append(element('small','Statement '+score(n.statementUnits)+' · Proof '+proof));
    }
    detail.append(line);
    measuring?.prioritize(n.docId);
  }
  const space=new Space(el('cloud'),{
    select,toggle,
    zoom(value){el('zoom').textContent=value+'%'},
    hover(n,x,y){
      const tip=el('tooltip');
      tip.hidden=!n;
      if(hovered!==n?.id){
        hovered=n?.id;
        if(graph&&!graph.selected.size&&layers.some(k=>directions[k]!=='all'))filterArrows();
        if(!n)return;
        tip.replaceChildren(element('strong',n.label.slice(0,155)),element('p','Complexity · '+metricText(n)));
        if(n.text&&n.text!==n.label)tip.append(element('p',n.text.slice(0,200)+(n.text.length>200?'…':'')));
        if(n.children.length)tip.append(element('p',graph.open.has(n.id)?'Double-click to collapse':'Double-click to expand'));
      }
      if(!n)return;
      tip.style.left=Math.max(4,Math.min(x+18,space.w-tip.offsetWidth-8))+'px';
      tip.style.top=Math.max(4,y+24+tip.offsetHeight>space.h?y-tip.offsetHeight-16:y+24)+'px';
    }
  });
  function select(ids,add=false,toggle=false){
    if(!graph)return;
    if(!add)graph.selected.clear();
    for(const id of ids){
      if(toggle&&graph.selected.has(id))graph.selected.delete(id);
      else graph.selected.add(id);
    }
    updateControls();
    space.draw();
  }
  function toggle(id){
    if(!graph?.nodes.get(id)?.children.length)return;
    graph.selected=new Set([id]);
    graph.toggle(id);
    project();
  }
  function project(rearrange=true,reset=false){
    if(!graph)return;
    graph.project({hierarchy:el('hierarchy').checked,direct:el('direct').checked,dependence:el('dependence').checked,
      formulators:el('formulators').checked});
    if(rearrange)space.setGraph(graph,reset);
    else space.draw();
    updateControls();
  }
  function filterArrows(){
    graph.filterArrows(directions,hovered);
    const arrows=graph.tree.length+graph.links.length;
    el('stats').textContent=format(graph.shown.length)+' of '+format(graph.nodes.size)+' nodes · '+
      format(arrows)+(arrows===1?' arrow':' arrows');
  }
  function jump(id){
    graph.reveal(id);
    project();
    space.focus(id);
    results.hidden=true;
    find.value='';
    el('cloud').focus({preventScroll:true});
  }
  function nodename(n){
    if(n.depth===0)return n.label;
    const parent=graph.nodes.get(n.parent);
    if(n.component)return parent.label+' / '+n.label;
    if(n.kind==='assumption'||n.kind==='conclusion'||n.kind==='subargument'){
      const theorem=graph.path(n.id).find(p=>p.kind==='theorem');
      if(theorem)return theorem.label+' / '+n.label;
    }
    return n.label;
  }
  function linkList(title,pairs,trace){
    if(!pairs.length)return;
    detail.append(element('h3',title+' ('+format(pairs.length)+')'));
    let offset=0;
    const more=element('button','Show more','am-jump');
    const page=()=>{
      more.remove();
      for(const [id,note] of pairs.slice(offset,offset+12)){
        const n=graph.nodes.get(id);
        const b=element('button','','am-jump');
        b.title=nodename(n)+'\n'+(n.text||'');
        b.append(dot(n.kind),element('span',nodename(n)));
        if(note&&!trace)b.append(element('small',note));
        b.onclick=()=>jump(id);
        if(trace){
          const row=element('div','','am-pair');
          const button=element('button',note,'am-trace');
          button.title='Show individual citations';
          button.setAttribute('aria-label','Show individual citations for '+n.label);
          button.setAttribute('aria-expanded','false');
          const list=element('div','','am-lines');
          list.hidden=true;
          button.onclick=()=>{
            list.hidden=!list.hidden;
            button.setAttribute('aria-expanded',String(!list.hidden));
            if(!list.hidden&&!list.children.length)showCitations(list,...trace(id));
          };
          row.append(b,button);detail.append(row,list);
        }else detail.append(b);
      }
      offset+=12;
      if(offset<pairs.length)detail.append(more);
    };
    more.onclick=page;page();
  }
  function showCitations(list,from,to){
    const lines=graph.trace(from,to,el('formulators').checked);
    const more=element('button','Show more','am-jump');
    let start=0;
    function fill(){
      more.remove();
      for(const e of lines.slice(start,start+8)){
        const a=graph.nodes.get(e.from),b=graph.nodes.get(e.to);
        const label=e.kind==='formulator'?' uses ':' cites ';
        const item=element('button',nodename(a)+label+nodename(b));
        item.title=b.text+' → '+a.text;
        item.onclick=()=>{
          graph.reveal(a.id,b.id);
          el('direct').checked=true;
          project();
          space.framePair(a.id,b.id);
        };
        list.append(item);
      }
      start+=8;
      if(start<lines.length)list.append(more);
    }
    more.onclick=fill;fill();
  }
  function contents(node){
    const imports=[],inheritors=[],children=[],sources=[],users=[];
    const extracted=(consumer,source)=>books.find(b=>b.id===consumer.docId)?.extractions?.includes(source.docId);
    const input=id=>(extracted(node,graph.nodes.get(id))?sources:imports).push([id]);
    const output=id=>(extracted(graph.nodes.get(id),node)?users:inheritors).push([id]);
    if(node.kind==='inheritor')for(const id of node.parents||[node.parent])input(id);
    if(node.kind==='import')for(const id of node.parents||[node.parent])output(id);
    for(const id of node.children){
      const kind=graph.nodes.get(id).kind;
      if(kind==='import')input(id);
      else if(kind==='inheritor')output(id);
      else children.push([id]);
    }
    linkList('Inherits',imports);
    linkList('Extracts from',sources);
    linkList('Used by extraction in',users);
    if(node.kind!=='import'&&inheritors.length&&!graph.open.has(node.id)){
      const label=inheritors.length===1?'1 inheriting theory':format(inheritors.length)+' inheriting theories';
      const expand=element('button','Expand to see '+label,'am-jump');
      expand.prepend(dot('inheritor'));
      expand.onclick=()=>toggle(node.id);
      detail.append(expand);
    }else linkList('Inherited by',inheritors);
    linkList('Contents',children);
    if(graph.direction&&node.id===graph.root&&!node.children.length){
      detail.append(element('p',graph.direction==='inherits'?'No directly inherited theories.':
        'No direct inheriting theories found.'));
    }
  }
  function focusTheory(){
    if(graph.selected.size>1)return;
    const node=graph.nodes.get(graph.selected.size?[...graph.selected][0]:graph.root);
    if(theoryKinds.includes(node.kind))return node;
  }
  function updateControls(){
    const ids=graph.selected,count=ids.size;
    for(const k of layers){
      const menu=el(k+'-direction');
      menu.disabled=!el(k).checked||!!graph.direction&&k!=='hierarchy';
      directions[k]=menu.disabled?'all':menu.value;
    }
    const focus=focusTheory();
    el('theories').hidden=!focus&&!graph.direction;
    el('back').hidden=!graph.direction;
    el('branches').hidden=!focus;
    for(const direction of ['inherits','inheritors'])
      el(direction).setAttribute('aria-pressed',String(graph.direction===direction));
    el('direction-hint').hidden=!!count||layers.every(k=>directions[k]==='all');
    filterArrows();
    el('count').textContent=count?format(count)+' selected':'Whole map';
    el('clear').hidden=!count;
    const targets=graph.targets();
    el('open').disabled=!graph.canExpand();
    el('close').disabled=!targets.some(id=>graph.open.has(id));
    detail.replaceChildren();
    if(!count){
      const root=graph.nodes.get(graph.root);
      detail.append(element('h2',root.label),element('p',graph.direction?
        'Select a theory to explore from it. Double-click to expand or collapse a branch.':
        'Select a node to see its source and citations. Shift-click to select several nodes.'));
      scoreDetail(root);
      contents(root);
      return;
    }
    if(count>1){
      if(count===2){
        for(const p of graph.links)if(ids.has(p.from)&&ids.has(p.to)){
          const a=graph.nodes.get(p.from),b=graph.nodes.get(p.to);
          detail.append(element('p',nodename(b)+(p.formulators&&!p.citations?' uses ':' cites ')+nodename(a)));
        }
      }
      const parents=new Set();
      for(const id of ids){
        const parent=graph.nodes.get(id).parent;
        if(parent)parents.add(parent);
      }
      if(parents.size){
        const up=element('button','Select enclosing branches ('+format(parents.size)+')','am-jump');
        up.onclick=()=>select(parents);
        detail.append(up);
      }
      linkList('Selection',Array.from(ids,id=>[id]));
      return;
    }
    const id=[...ids][0],n=graph.nodes.get(id);
    const tag=element('div',graph.direction&&n.id===graph.root?'Focus theory':kindNames[n.kind]||n.kind,'am-tag');
    tag.prepend(dot(n.kind));
    detail.append(tag,element('h2',n.label));
    scoreDetail(n);
    if(n.text&&n.text!==n.label)detail.append(element('p',n.text,'am-source'));
    const row=element('div','','am-sub');
    const locate=element('button','Centre');
    locate.onclick=()=>space.focus(id);
    row.append(locate);
    if(n.parent!=null&&n.kind!=='import'&&n.kind!=='inheritor'){
      const up=element('button','Go to parent');
      up.onclick=()=>jump(n.parent);
      row.append(' · ',up);
    }
    if(n.line)row.append(' · Line '+n.line);
    detail.append(row);
    const outgoing=[],incoming=[],targetsOut=[],targetsIn=[];
    for(const e of graph.edges){
      if(e.kind==='formulator'&&!el('formulators').checked)continue;
      const label=e.kind==='formulator'?'Formulator':'';
      if(e.from===id&&directions.direct!=='outgoing')outgoing.push([e.to,label]);
      if(e.to===id&&directions.direct!=='incoming')incoming.push([e.from,label]);
    }
    for(const p of graph.links){
      const note=format(p.citations+p.formulators)+' ↗';
      if(p.from===id&&(!p.direct||p.citations+p.formulators>1))targetsOut.push([p.to,note]);
      if(p.to===id&&(!p.direct||p.citations+p.formulators>1))targetsIn.push([p.from,note]);
    }
    linkList('Cites',outgoing);
    linkList('Cited by',incoming);
    linkList('Depends on',targetsIn,other=>[other,id]);
    linkList('Used by',targetsOut,other=>[id,other]);
    contents(n);
  }

  function search(){
    results.replaceChildren();
    const term=find.value.trim().toLowerCase();
    results.hidden=!graph||!term;
    if(results.hidden)return;
    const second=[];
    let count=0;
    const show=n=>{
      const b=element('button');
      b.append(dot(n.kind),element('span',n.label.slice(0,200)),
        element('small',graph.path(n.id).slice(0,-1).map(p=>p.label).join(' › ')||kindNames[n.kind]));
      b.onclick=()=>jump(n.id);
      results.append(b);
      count++;
    };
    for(const n of graph.order){
      if(n.label.toLowerCase().includes(term))show(n);
      else if(second.length<40&&n.text?.toLowerCase().includes(term))second.push(n);
      if(count===40)break;
    }
    for(const n of second.slice(0,40-count))show(n);
    if(!count)results.append(element('p','No matching nodes.'));
    if(count===40)results.append(element('p','Showing the first 40 matches.'));
  }
  find.oninput=search;
  find.onfocus=search;
  document.querySelector('.am-search').onkeydown=e=>{
    if(e.key==='Escape'){results.hidden=true;find.blur()}
    if(e.key==='Enter'&&e.target===find)results.querySelector('button')?.click();
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      const items=[find,...results.querySelectorAll('button')];
      items[(items.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
    }
  };
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.am-search'))results.hidden=true});
  el('clear').onclick=()=>select([]);
  function syncBranch(){
    if(!graph?.direction)return;
    for(const n of graph.nodes.values())n.complexityUnits=manuscript.theories.get(n.docId)?.complexityUnits;
  }
  function measured(id){
    syncBranch();
    space.draw();
    const focus=graph.nodes.get(graph.selected.size===1?[...graph.selected][0]:graph.root);
    if(focus.docId===id)updateControls();
    const target=graph.nodes.get(hovered);
    if(target?.docId===id){
      el('tooltip').querySelector('strong').textContent=target.label.slice(0,155);
      el('tooltip').querySelector('p').textContent='Complexity · '+metricText(target);
    }
    ADAArgumentChart.refresh({graph:manuscript,pending:!!manuscript.measuring.size});
  }
  el('complexity').onclick=async()=>{
    const {docId}=graph.nodes.get(graph.selected.size===1?[...graph.selected][0]:graph.root);
    // Reversing direction at a prerequisite can expose a catalogue entry
    // outside the opened manuscript. Rank that exact edition on request.
    if(!manuscript.theories.has(docId)){
      await load(docId);
      if(current!==docId)return;
    }
    measuring?.prioritize(docId);
    ADAArgumentChart.open({graph:manuscript,docId,pending:!!manuscript.measuring?.size,
      jump(id){if(graph!==manuscript)showGraph(manuscript);jump(id)}});
  };
  document.addEventListener('change',e=>{
    if(e.target.id==='am-chart-book')measuring?.prioritize(e.target.value);
  });
  function showGraph(next){
    graph=next;
    syncBranch();
    for(const item of document.querySelectorAll('[data-proof-layer]'))item.hidden=!!graph.direction;
    results.hidden=true;
    find.value='';
    project(true,true);
  }
  for(const direction of ['inherits','inheritors'])el(direction).onclick=()=>{
    const focus=focusTheory();
    if(!focus)return;
    if(graph.direction===direction&&focus.id===graph.root){
      graph.fold(true,recursive);
      project();
      return;
    }
    // Re-root at the selected edition, even if it was a folded prerequisite
    // in the manuscript. Leave that manuscript and its proof folds intact.
    try{
      const branch=loader.theoryBranch(books,editions,focus.docId,direction);
      const next=ArgumentGraph.theoryBranch(branch,focus.docId,direction);
      if(recursive)next.fold(true,true);
      showGraph(next);
    }catch(e){notice(e.message||'Could not open this theory branch.')}
  };
  el('back').onclick=()=>showGraph(manuscript);
  function overview(isExample){
    manuscript.overview();
    if(isExample){
      const a=manuscript.order.find(n=>n.stamp==='1.10'&&n.kind==='theorem');
      if(a)manuscript.fold(true,false,new Set([a.id]));
    }
    showGraph(manuscript);
  }
  el('overview').onclick=()=>{if(graph)overview(!current)};
  for(const id of ['one','all'])el(id).onclick=()=>{
    recursive=id==='all';
    el('all').setAttribute('aria-pressed',String(recursive));
    el('one').setAttribute('aria-pressed',String(!recursive));
  };
  for(const id of ['open','close'])el(id).onclick=()=>{
    if(!graph)return;
    graph.fold(id==='open',recursive);project();
  };
  for(const id of [...layers,'formulators'])el(id).onchange=()=>project(false);
  for(const id of layers)el(id+'-direction').onchange=()=>{
    if(!graph)return;
    updateControls();
    space.draw();
  };
  el('labels').onchange=()=>{space.labels=el('labels').checked;space.draw()};
  el('out').onclick=()=>space.zoom(.8);
  el('in').onclick=()=>space.zoom(1.25);
  el('fit').onclick=()=>space.fit();
  el('reset').onclick=()=>space.reset();
  const modes=[...document.querySelectorAll('[data-mode]')];
  for(const b of modes)b.onclick=()=>{
    space.mode=b.dataset.mode;
    for(const m of modes)m.setAttribute('aria-pressed',String(m===b));
    space.canvas.style.cursor=space.mode==='box'?'crosshair':space.mode==='pan'?'move':'grab';
  };
  el('guide').onclick=()=>el('dialog').showModal();
  el('dialog').querySelector('button').onclick=()=>el('dialog').close();
  el('full').onclick=()=>{
    const wide=document.getElementById('content').classList.toggle('am-wide');
    const b=el('full');
    b.setAttribute('aria-pressed',String(wide));b.innerHTML=icon(wide?'shrink':'expand');
    b.title=wide?'Exit full screen':'Full screen';b.setAttribute('aria-label',b.title);
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!el('dialog').open&&el('full').getAttribute('aria-pressed')==='true')el('full').click();
  });

  // These are ordinary source examples. Their map goes through the same
  // parser, lookup rules and renderer as a loaded manuscript.
  const paths=`Theory 1 (Paths).
# Section (Reachability):
Formulators 1.1 (vertices). a, b, c, d, R(,).
Axiom 1.2 (identity). For any x, R(x,x).
Axiom 1.3 (composition). For any x, y, z, if R(x,y), R(y,z) then R(x,z).
# Section (Short paths):
## Subsection (Edges):
Axiom 1.4 (first edge). R(a,b).
Axiom 1.5 (second edge). R(b,c).
Axiom 1.6 (third edge). R(c,d).
## Subsection (Two edges):
Lemma 1.7 (from a to c). R(a,c).
Conclude by Axiom 1.3 with a, b, c: R(a,c). QED.
Lemma 1.8 (from b to d). R(b,d).
Conclude by Axiom 1.3 with b, c, d: R(b,d). QED.
# Section (Longer paths):
Theorem 1.9 (from a to d). R(a,d).
Conclude by Axiom 1.3 with a, c, d: R(a,d). QED.
Theorem 1.10 (continuation). For any x, if R(d,x) then R(a,x).
Let x be such that R(d,x). Conclude by Axiom 1.3 with a, d, x: R(a,x). We have shown that for any x, if R(d,x) then R(a,x). QED.
# Section (Return paths):
Theorem-Definition 1.11 (return). Back(x,y) = R(y,x).
Introduce Back(x,y) = R(y,x). QED.
Theorem 1.12 (closed path). R(a,a) and R(b,b).
Conclude by Axiom 1.2 with a: R(a,a). Conclude by Axiom 1.2 with b: R(b,b). Conclude R(a,a) and R(b,b). QED.`;
  const cycles=`Theory 2 (Cycles).
Axiom 2.1 (return edge). R(d,a).
Theorem 2.2 (round trip). R(a,a).
Conclude by Theorem 1.10 with a: R(a,a). QED.`;

  function example(){
    return {documents:[
      {id:'paths',title:'Paths',role:'root',source:paths,imports:[]},
      {id:'cycles',title:'Cycles',role:'inheritor',source:cycles,imports:['paths'],aliases:['Paths']}
    ]};
  }
  function notice(message=''){
    const box=el('notice');
    box.querySelector('span').textContent=message;
    box.hidden=!message;
  }
  el('notice').querySelector('button').onclick=()=>notice();
  const loading=el('loading');
  const status=text=>{loading.querySelector('span').textContent=text};
  function parse(documents,signal){
    const fallback=async()=>{
      for(const name of ['parser','model'])if(!globalThis['ADAArgument'+(name==='parser'?'Parser':'Model')]){
        await new Promise((resolve,reject)=>{
          const tag=document.createElement('script');
          tag.onload=resolve;tag.onerror=()=>reject(Error('The argument parser could not be loaded.'));
          tag.src='assets/argument-'+name+'.js?v=12';document.head.append(tag);
        });
      }
      signal.throwIfAborted();
      return ADAArgumentModel.build(documents);
    };
    if(location.protocol==='file:'||!globalThis.Worker)return fallback();
    return new Promise((resolve,reject)=>{
      worker=new Worker('assets/argument-worker.js?v=14');
      const active=worker;
      signal.addEventListener('abort',()=>{active.terminate();reject(signal.reason)},{once:true});
      active.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.model);
      active.onerror=e=>{e.preventDefault();active.terminate();fallback().then(resolve,reject)};
      active.postMessage(documents);
    });
  }
  let offline=false;
  const catalogue=loader.catalogue().then(items=>{
    const sorted=[...items].sort((a,b)=>a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
    const currentId=new URLSearchParams(location.search).get('id');
    for(const row of sorted)if(row.id===row.latestId||row.id===currentId){
      const label=[row.title,row.version,row.author].filter(Boolean).join(' · ');
      book.add(new Option(label,row.id));
    }
    return items;
  }).catch(()=>{
    offline=true;book.add(new Option('Catalogue unavailable','offline'));book.lastElementChild.disabled=true;
    return [];
  });
  async function load(id='',local){
    controller?.abort();
    controller=new AbortController();
    const {signal}=controller;
    const options={signal,onProgress:status,title:local?.title,filename:local?.filename,publicationId:local?.publicationId};
    loading.hidden=false;status('Opening the theory…');notice();find.value='';results.hidden=true;
    try{
      const items=id||local?await catalogue:[];
      const pack=local?await loader.local(local.text,items,options):
        id?await loader.published(id,items,options):example();
      signal.throwIfAborted();
      status('Mapping statements and citations across '+pack.documents.length+(pack.documents.length===1?' theory…':' theories…'));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      signal.throwIfAborted();
      const model=await parse(pack.documents,signal);
      signal.throwIfAborted();
      const next=new ArgumentGraph(model);
      measuring?.cancel();
      ADAArgumentChart.close();
      manuscript=next;
      manuscript.theories=new Map(manuscript.order.filter(n=>theoryKinds.includes(n.kind)).map(n=>[n.docId,n]));
      manuscript.measuring=new Set(model.plans.map(p=>p.id));
      el('complexity').disabled=false;
      editions=items;
      // The full proof map keeps every source for its citation links. The
      // inheritance-only controls follow the published logical parents.
      books=pack.documents.map(({id,title,version,directParents,imports,aliases,source})=>{
        const edition=items.find(p=>p.id===id);
        const extracted=imports?.at(-1);
        const alias=source?.match(/^ *Extract +from +Theory +(.+?)\. *$/im)?.[1];
        const via=extracted&&(edition?.extractions?.includes(extracted)||alias&&alias===aliases?.at(-1));
        const parents=via?(edition?.parents??pack.documents.find(p=>p.id===extracted)?.directParents):null;
        return {id,title,version,directParents:parents??directParents??imports,extractions:via?[extracted]:[]};
      });
      overview(!id&&!local);
      measuring=ADAArgumentMeasure.start(manuscript,model.plans,measured,message=>{
        const target=el('measure');
        target.hidden=!message;target.textContent=message;
      });
      const root=pack.documents[0];
      current=local?'@file':id;
      book.querySelector('option[value="@file"]')?.remove();
      if(local)book.add(new Option(root.title+' · '+(local.editor?'Editor':'Local file'),current));
      if(id&&![...book.options].some(o=>o.value===id))book.add(new Option(root.title,id));
      book.value=current;
      const messages=[...(pack.warnings||[]),...(model.warnings||[])];
      if(offline&&(id||local))messages.push('Catalogue unavailable. Inheriting publications could not be looked up.');
      notice(messages.join(' '));
      document.title=root.title+' · Argument mapper · Mathematical Theory Lab [ADA]';
      if(location.protocol!=='file:')history.replaceState(null,'',location.pathname+(id?'?id='+encodeURIComponent(id):''));
      el('tools').scrollTop=0;
    }catch(e){
      if(!signal.aborted){
        book.value=current;
        if(!graph&&(local||id))await load();
        notice(e.message||'Unable to open this theory.');
      }
    }finally{
      if(controller.signal===signal){
        worker?.terminate();worker=null;loading.hidden=true;
      }
    }
  }
  loading.querySelector('button').onclick=()=>{
    controller?.abort();book.value=current;loading.hidden=true;
    if(!graph)load();
  };
  book.onchange=()=>{if(book.value!=='@file')load(book.value)};
  el('local').onclick=()=>input.click();
  async function openFile(file){
    if(!file)return;
    try{await load('',{text:await file.text(),filename:file.name})}catch(e){notice(e.message)}
  }
  input.onchange=()=>{openFile(input.files[0]);input.value=''};
  const stage=el('stage');
  stage.ondragover=e=>{e.preventDefault();el('drop').hidden=false};
  stage.ondragleave=()=>{el('drop').hidden=true};
  stage.ondrop=e=>{e.preventDefault();el('drop').hidden=true;openFile(e.dataTransfer.files[0])};
  if(location.hash==='#editor'&&window.opener&&location.origin!=='null'){
    const editor=window.opener;
    const timeout=setTimeout(()=>finish(null),15000);
    function finish(data){
      window.removeEventListener('message',receive);
      clearTimeout(timeout);window.opener=null;
      if(controller)return;
      if(typeof data?.text==='string')load('',{...data,editor:true});
      else load().then(()=>notice(data?.message||'The editor did not send a manuscript. Reopen the mapper from the Theory menu.'));
    }
    function receive(e){
      if(e.origin!==location.origin||e.source!==editor)return;
      if(['ada-argument-source','ada-argument-error'].includes(e.data?.type))finish(e.data);
    }
    window.addEventListener('message',receive);
    editor.postMessage({type:'ada-argument-ready'},location.origin);
  }else load(new URLSearchParams(location.search).get('id')||'');
})();
