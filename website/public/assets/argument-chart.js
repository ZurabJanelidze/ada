// Rank only the chosen edition's own declarations. The map and chart share
// integer hundredths, including for ordering ties and computing tick marks.
(() => {
  'use strict';
  const numbers=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:2});
  const format=n=>numbers.format(n/100);
  const metrics={proofUnits:'Proof',statementUnits:'Statement',complexityUnits:'Total'};
  const columnWidth=58;
  const measured=n=>Number.isSafeInteger(n)&&n>=0;
  const element=(tag,text='',css='')=>{
    const el=document.createElement(tag);
    if(css)el.className=css;
    el.textContent=text;
    return el;
  };
  // Keep evenly spaced ticks on exact hundredths, even for very small proofs.
  function scale(max){
    const span=Math.max(1,max/4),base=10**Math.floor(Math.log10(span));
    const step=[1,2,2.5,5,10].map(n=>n*base).find(n=>n>=span&&Number.isInteger(n));
    return {step,count:Math.max(2,Math.ceil(max/step))};
  }
  let active;
  function open({graph,docId,jump,pending=false}){
    if(active)active.close();
    const dialog=element('dialog');
    dialog.id='am-chart';
    dialog.setAttribute('aria-labelledby','am-chart-title');
    // Only fixed markup goes here. Manuscript text and labels use textContent.
    dialog.innerHTML=`
      <header class="ac-header">
        <h2 id="am-chart-title">Complexity</h2>
        <label>Theory <select id="am-chart-book"></select></label>
        <button id="am-chart-close" class="square" aria-label="Close complexity chart" autofocus>${icon('x',20)}</button>
      </header>
      <div class="ac-controls">
        <div class="ac-metrics" role="group" aria-label="Rank declarations by complexity">
          <span>Rank by</span>
          <div>${Object.entries(metrics).map(([key,name])=>`<button data-metric="${key}">${name}</button>`).join('')}</div>
        </div>
        <label class="ac-search">${icon('search',16)}<input type="search" id="am-chart-find" placeholder="Find a declaration…" aria-label="Find a declaration"></label>
      </div>
      <section class="ac-plot" aria-labelledby="am-chart-axis">
        <div class="ac-legend">
          <h3 id="am-chart-axis"></h3>
          <span><i></i>Theorems</span><span><i class="ac-axiom"></i>Axioms</span>
          <div class="ac-tools">
            <div class="ac-zoom" role="group" aria-label="Horizontal zoom">
              <button id="am-chart-zoom-out" title="Zoom out horizontally" aria-label="Zoom out horizontally">${icon('minus',17)}</button>
              <button id="am-chart-reset" title="Reset horizontal zoom" aria-label="Reset horizontal zoom">100%</button>
              <button id="am-chart-zoom-in" title="Zoom in horizontally" aria-label="Zoom in horizontally">${icon('plus',17)}</button>
              <button id="am-chart-fit" title="Fit all bars to the chart" aria-pressed="false">Fit all</button>
            </div>
            <div id="am-chart-nav">
              <button aria-label="Previous bars">${icon('back',16)}</button>
              <button aria-label="Next bars">${icon('arrow',16)}</button>
            </div>
          </div>
        </div>
        <div class="ac-area">
          <div class="ac-grid" aria-hidden="true"></div>
          <div class="ac-scroll" role="group" aria-labelledby="am-chart-axis" tabindex="-1"><div class="ac-bars"></div></div>
        </div>
        <p class="ac-empty"></p>
      </section>
      <section class="ac-detail">
        <div class="ac-source" aria-live="polite"><strong></strong><p></p></div>
        <button id="am-chart-show" class="btn dark">Show on map ${icon('arrow',16)}</button>
      </section>
      <p class="ac-count" role="status"></p>
      <div class="ac-list">
        <table aria-label="Declarations ranked by complexity">
          <thead><tr><th scope="col">Rank</th><th scope="col">Declaration</th>
            ${Object.entries(metrics).map(([key,name])=>`<th scope="col" data-column="${key}">${name}</th>`).join('')}
          </tr></thead>
          <tbody></tbody>
        </table>
      </div>`;
    const get=s=>dialog.querySelector(s);
    const book=get('#am-chart-book'),search=get('#am-chart-find'),plot=get('.ac-plot'),
      grid=get('.ac-grid'),bars=get('.ac-bars'),scroller=get('.ac-scroll'),
      list=get('.ac-list'),rows=get('tbody'),nav=get('#am-chart-nav'),
      prev=nav.firstElementChild,next=nav.lastElementChild,
      zoomOut=get('#am-chart-zoom-out'),zoomIn=get('#am-chart-zoom-in'),
      reset=get('#am-chart-reset'),fit=get('#am-chart-fit');
    let metric='proofUnits',items=[],index=-1,waiting=false,manual=false;
    let zoom=1; // null keeps the entire ranking fitted as the viewport or data changes.
    const books=new Map();
    function collect(preferred){
      const groups=new Map();
      books.clear();
      for(const n of graph.nodes.values()){
        if(n.kind==='root'||n.kind==='import'||n.kind==='inheritor')books.set(n.docId,{label:n.label});
        if(n.declaration){
          if(!groups.has(n.docId))groups.set(n.docId,[]);
          groups.get(n.docId).push(n);
        }
      }
      book.replaceChildren();
      for(const [id,record] of books){
        record.entries=groups.get(id)||[];
        book.add(new Option(record.label,id));
      }
      book.value=books.has(preferred)?preferred:graph.nodes.get(graph.root).docId;
    }
    function score(n,key){
      if(measured(n[key]))return format(n[key]);
      if(waiting)return '…';
      if(key==='proofUnits'){
        if(n.proofPending)return 'Pending';
        if(measured(n.complexityUnits))return 'No proof';
      }
      return 'Unavailable';
    }
    function navigation(){
      const end=scroller.scrollWidth-scroller.clientWidth;
      prev.disabled=scroller.scrollLeft<=1;
      next.disabled=scroller.scrollLeft>=end-1;
      if(index>=0&&bars.classList.contains('ac-compact')){
        // The selected score extends beyond a narrow column. Keep it
        // inside the plot even for the first or last declaration.
        const bar=bars.children[index],label=bar.querySelector('.ac-fill span');
        const pane=scroller.getBoundingClientRect(),column=bar.getBoundingClientRect();
        const x=column.left+column.width/2,half=label.getBoundingClientRect().width/2+1;
        const offset=Math.max(pane.left+half,Math.min(pane.right-half,x))-x;
        label.style.setProperty('--ac-offset',x>=pane.left&&x<=pane.right?offset+'px':'0px');
      }
    }
    function fitZoom(){
      return scroller.clientWidth/(columnWidth*items.length);
    }
    function layout(){
      const count=items.length;
      fit.setAttribute('aria-pressed',String(zoom===null));
      fit.disabled=reset.disabled=zoomOut.disabled=zoomIn.disabled=!count;
      if(!count){navigation();return}
      const full=fitZoom(),ratio=zoom??Math.min(full,1);
      bars.style.minWidth=zoom===null?'0':count*columnWidth*zoom+'px';
      reset.textContent=(ratio<.01?'<1':Math.round(100*ratio))+'%';
      zoomOut.disabled=zoom===null||zoom<=full;
      zoomIn.disabled=Math.max(ratio,full)>=2;
      // Thin the labels, never the data. Every declaration still has its
      // own button, keyboard position, title and exact score in the list.
      const width=bars.getBoundingClientRect().width/count;
      bars.classList.toggle('ac-compact',width<48);
      bars.classList.toggle('ac-dense',width<12);
      bars.classList.toggle('ac-continuous',width<3);
      for(const bar of bars.querySelectorAll('.ac-tick'))bar.classList.remove('ac-tick');
      if(width<48){
        const stride=Math.ceil(columnWidth/width);
        for(let j=Math.floor(stride/2);(j+.5)*width<=count*width-27;j+=stride)
          bars.children[j]?.classList.add('ac-tick');
      }
      navigation();
    }
    function setZoom(value){
      if(!items.length)return;
      // Keep the selected bar in view. If the user paged away from the
      // selection, zoom the part of the ranking they are looking at.
      const center=scroller.scrollLeft+scroller.clientWidth/2;
      const selected=(index+.5)/items.length;
      const anchor=Math.abs(selected*bars.offsetWidth-center)<=scroller.clientWidth/2
        ?selected:center/bars.offsetWidth;
      zoom=value;
      layout();
      scroller.scrollLeft=anchor*bars.offsetWidth-scroller.clientWidth/2;
      navigation();
    }
    zoomOut.onclick=()=>{
      const target=zoom>1?Math.max(1,zoom/1.5):zoom/1.5;
      setZoom(target<=fitZoom()?null:target);
    };
    zoomIn.onclick=()=>{
      const current=Math.max(zoom??0,fitZoom());
      setZoom(Math.min(current<1?1:2,current*1.5));
    };
    fit.onclick=()=>setZoom(zoom===null?1:null);
    reset.onclick=()=>setZoom(1);
    function caption(n){
      const result=score(n,metric);
      return n.label+' · '+(result==='No proof'?result:metrics[metric]+' '+result);
    }
    function select(i,origin){
      if(i<0||i>=items.length)return;
      if(index!==-1){
        const old=bars.children[index];
        old.tabIndex=-1;
        old.setAttribute('aria-pressed','false');
        rows.children[index].removeAttribute('aria-selected');
      }
      const n=items[i],bar=bars.children[i],row=rows.children[i];
      index=i;
      if(origin!=='initial')manual=true;
      bar.tabIndex=0;
      bar.setAttribute('aria-pressed','true');
      row.setAttribute('aria-selected','true');
      get('.ac-source strong').textContent=caption(n);
      get('.ac-source p').textContent=n.statementText||n.text||'';
      get('.ac-source p').scrollTop=0;
      // Move only the internal scroll panes, leaving the document and map still.
      if(origin!=='bar'){
        const left=bar.offsetLeft,right=left+bar.offsetWidth;
        if(left<scroller.scrollLeft)scroller.scrollLeft=left;
        else if(right>scroller.scrollLeft+scroller.clientWidth)scroller.scrollLeft=right-scroller.clientWidth;
      }
      if(origin!=='list'){
        const top=row.offsetTop-get('thead').offsetHeight,bottom=row.offsetTop+row.offsetHeight;
        if(top<list.scrollTop)list.scrollTop=top;
        else if(bottom>list.scrollTop+list.clientHeight)list.scrollTop=bottom-list.clientHeight;
      }
      if(origin==='keys')bar.focus({preventScroll:true});
      navigation();
    }
    function render(keep){
      // Opening during measurement should still lead with the highest
      // score when it arrives, unless the user picked a specific item.
      if(!keep)manual=false;
      const selected=manual&&items[index]?.id;
      const term=search.value.trim().toLowerCase(),all=books.get(book.value)?.entries||[];
      waiting=graph.measuring?.has(book.value)??pending;
      items=all.filter(n=>!term||[n.label,n.text,n.stamp].some(text=>String(text||'').toLowerCase().includes(term)));
      const value=n=>measured(n[metric])?n[metric]:-1;
      items.sort((a,b)=>value(b)-value(a));
      index=-1;
      for(const btn of dialog.querySelectorAll('[data-metric]'))
        btn.setAttribute('aria-pressed',String(btn.dataset.metric===metric));
      for(const th of dialog.querySelectorAll('[data-column]')){
        if(th.dataset.column===metric)th.setAttribute('aria-sort','descending');
        else th.removeAttribute('aria-sort');
      }
      get('#am-chart-axis').textContent=metrics[metric]+' complexity';
      get('.ac-area').hidden=get('.ac-list').hidden=get('.ac-detail').hidden=!items.length;
      get('.ac-empty').hidden=!!items.length;
      get('.ac-empty').textContent=all.length?'No matching declarations.':'This theory has no declarations.';
      const {count,step}=scale(items.length?value(items[0]):0);
      grid.replaceChildren();
      const max=count*step;
      for(let j=count;j>=0;j--){
        const label=format(j*step);
        grid.append(element('span',step%100===0?label.slice(0,-3):label));
      }
      plot.style.setProperty('--ac-gutter',Math.max(5,grid.firstElementChild.textContent.length+1)+'ch');
      const columns=document.createDocumentFragment(),lines=document.createDocumentFragment();
      let absent=0,unknown=0;
      for(const [j,n] of items.entries()){
        const bar=element('button','','ac-bar'),v=value(n);
        const name=score(n,metric),title=caption(n);
        const stamp=n.label.match(/\d+(?:\.\d+)+/)?.[0]||n.stamp||String(j+1);
        bar.dataset.index=j;
        bar.title=title;
        bar.setAttribute('aria-label',title);
        bar.setAttribute('aria-pressed','false');
        bar.tabIndex=-1;
        if(n.kind==='axiom'||n.kind==='assumption')bar.classList.add('ac-axiom');
        const fill=element('span','','ac-fill');
        if(v<0){
          fill.classList.add('ac-missing');
          const missing=name==='No proof';
          if(missing)absent++;else unknown++;
          fill.append(element('span',missing?'—':waiting?'…':'?'));
        }else{
          fill.style.height=(v*100/max)+'%';
          fill.append(element('span',name));
        }
        bar.append(fill,element('span',stamp,'ac-label'));
        columns.append(bar);
        const tr=element('tr'),label=element('td'),button=element('button',n.label);
        tr.dataset.index=j;
        button.title=n.label;
        label.append(button);
        tr.append(element('td',v<0?'—':String(j+1)),label);
        for(const key in metrics)tr.append(element('td',score(n,key)));
        lines.append(tr);
      }
      bars.replaceChildren(columns);
      rows.replaceChildren(lines);
      const summary=[(term?items.length+' of ': '')+all.length+(all.length===1?' declaration':' declarations'),'Highest first'];
      if(waiting)summary.push('Calculating…');
      else{
        if(absent)summary.push('— No proof ('+absent+')');
        if(unknown)summary.push('? Unmeasured ('+unknown+')');
      }
      get('.ac-count').textContent=summary.join('  ·  ').replaceAll(' (','\u00a0(');
      scroller.scrollLeft=list.scrollTop=0;
      layout();
      select(Math.max(0,items.findIndex(n=>n.id===selected)),'initial');
    }
    book.onchange=()=>render(false);
    search.oninput=()=>render(false);
    for(const b of dialog.querySelectorAll('[data-metric]'))b.onclick=()=>{
      metric=b.dataset.metric;
      render(false);
    };
    bars.onclick=e=>{
      const bar=e.target.closest('.ac-bar');
      if(bar)select(+bar.dataset.index,'bar');
    };
    bars.onkeydown=e=>{
      const position={Home:0,End:items.length-1,ArrowLeft:index-1,ArrowRight:index+1}[e.key];
      if(typeof position!=='number')return;
      e.preventDefault();
      select(position,'keys');
    };
    rows.onclick=e=>{
      const row=e.target.closest('tr');
      if(row)select(+row.dataset.index,'list');
    };
    prev.onclick=()=>scroller.scrollLeft-=scroller.clientWidth*.85;
    next.onclick=()=>scroller.scrollLeft+=scroller.clientWidth*.85;
    scroller.onscroll=navigation;
    const observer=new ResizeObserver(layout);
    observer.observe(scroller);
    // The mapper has its own Escape shortcut for leaving full screen.
    dialog.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation()};
    const close=()=>{
      if(active?.close===close)active=null;
      observer.disconnect();
      if(dialog.open)dialog.close();
      dialog.remove();
    };
    get('#am-chart-close').onclick=dialog.onclose=close;
    get('#am-chart-show').onclick=()=>{
      const n=items[index];
      if(n){close();jump(n.id)}
    };
    active={close,refresh(update){
      const changed=graph!==update.graph;
      graph=update.graph;
      pending=!!update.pending;
      if(!changed&&waiting===(graph.measuring?.has(book.value)??pending))return;
      const chosen=book.value;
      if(changed)collect(chosen);
      const focused=bars.contains(document.activeElement);
      render(true);
      if(focused)bars.children[index]?.focus({preventScroll:true});
    }};
    collect(docId);
    document.body.append(dialog);
    dialog.showModal();
    render(false);
  }
  globalThis.ADAArgumentChart={open,refresh:update=>active?.refresh(update),close:()=>active?.close()};
})();
