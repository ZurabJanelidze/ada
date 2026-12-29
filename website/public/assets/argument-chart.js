// Rank only the chosen edition's own declarations. Keep exact integer
// scores through sorting and scaling, including products of two scores.
(() => {
  'use strict';
  const numbers=new Intl.NumberFormat('en');
  const metrics={proofUnits:'Proof',depthUnits:'Depth',substantialityUnits:'Substantiality',statementUnits:'Statement'};
  const depthMetrics={
    depthUnits:'Depth adds the proof’s complexity and each cited local theorem’s depth, once per use. Inherited theorems add no depth.',
    substantialityUnits:'Substantiality = depth × proof complexity.'
  };
  const decimals=key=>key==='substantialityUnits'?4:2;
  function format(n,key){
    const places=decimals(key),unit=places===4?10000n:100n,value=BigInt(n);
    return numbers.format(value/unit)+'.'+String(value%unit).padStart(places,'0');
  }
  const columnWidth=58;
  const measured=n=>(typeof n==='bigint'||Number.isSafeInteger(n))&&n>=0;
  const element=(tag,text='',css='')=>{
    const el=document.createElement(tag);
    if(css)el.className=css;
    el.textContent=text;
    return el;
  };
  // A chain of repeated citations can outgrow even the floating-point
  // exponent range. Compute tick intervals in the active metric's units.
  function scale(value){
    const max=value>0?BigInt(value):0n,span=(max+3n)/4n;
    const base=10n**BigInt(String(span).length-1);
    const step=[base,2n*base,5n*base/2n,5n*base,10n*base].find(n=>n>=span);
    return {step,count:Math.max(2,Number((max+step-1n)/step))};
  }
  // Only shorten display labels. Titles and the selected declaration
  // retain every digit of the exact result.
  function compact(value,text,key,limit=7){
    if(text.length<=limit)return text;
    const plain=text.replaceAll(',','');
    if(plain.length<=limit)return plain;
    // Use ordinary decimal notation while a rounded label still fits.
    if(key==='substantialityUnits'&&plain.length<=limit+2){
      const shorter=format((BigInt(value)+50n)/100n).replaceAll(',','');
      if(shorter.length<=limit)return shorter;
    }
    const digits=String(value);
    let exponent=digits.length-1-decimals(key),leading=Math.round(Number(digits.slice(0,4))/10);
    if(leading===1000){leading=100;exponent++}
    return leading/100+'e'+exponent;
  }
  let active;
  function open({graph,docId,jump,pending=false,editorActions,glyph=icon}){
    if(active)active.close();
    const dialog=element('dialog');
    dialog.id='am-chart';
    dialog.setAttribute('aria-labelledby','am-chart-title');
    // Only fixed markup goes here. Manuscript text and labels use textContent.
    dialog.innerHTML=`
      <div class="ac-header">
        <h2 id="am-chart-title">Complexity</h2>
        <label>Theory <select id="am-chart-book"></select></label>
        <button id="am-chart-close" class="square" aria-label="Close complexity chart" autofocus>${glyph('x',20)}</button>
      </div>
      <div class="ac-controls">
        <div class="ac-metrics" role="group" aria-label="Rank declarations by complexity">
          <span>Rank by</span>
          <div>${Object.entries(metrics).map(([key,name])=>`<button data-metric="${key}">${name}</button>`).join('')}</div>
        </div>
        <label class="ac-search">${glyph('search',16)}<input type="search" id="am-chart-find" placeholder="Find a declaration…" aria-label="Find a declaration"></label>
      </div>
      <p id="am-chart-depth-help" hidden></p>
      <section class="ac-plot" aria-labelledby="am-chart-axis">
        <div class="ac-legend">
          <h3 id="am-chart-axis"></h3>
          <span><i></i>Theorems</span><span><i class="ac-axiom"></i>Axioms</span>
          <div class="ac-tools">
            <div class="ac-zoom" role="group" aria-label="Horizontal zoom">
              <button id="am-chart-zoom-out" title="Zoom out horizontally" aria-label="Zoom out horizontally">${glyph('minus',17)}</button>
              <button id="am-chart-reset" title="Reset horizontal zoom" aria-label="Reset horizontal zoom">100%</button>
              <button id="am-chart-zoom-in" title="Zoom in horizontally" aria-label="Zoom in horizontally">${glyph('plus',17)}</button>
              <button id="am-chart-fit" title="Fit all bars to the chart" aria-pressed="false">Fit all</button>
            </div>
            <div id="am-chart-nav">
              <button aria-label="Previous bars">${glyph('back',16)}</button>
              <button aria-label="Next bars">${glyph('arrow',16)}</button>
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
        <button id="am-chart-show" class="btn dark">Show on map ${glyph('arrow',16)}</button>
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
    const help=get('#am-chart-depth-help');
    for(const [key,description] of Object.entries(depthMetrics))
      get('[data-metric="'+key+'"]').title=get('[data-column="'+key+'"]').title=description;
    const book=get('#am-chart-book'),search=get('#am-chart-find'),plot=get('.ac-plot'),
      grid=get('.ac-grid'),bars=get('.ac-bars'),scroller=get('.ac-scroll'),
      list=get('.ac-list'),rows=get('tbody'),nav=get('#am-chart-nav'),
      prev=nav.firstElementChild,next=nav.lastElementChild,
      zoomOut=get('#am-chart-zoom-out'),zoomIn=get('#am-chart-zoom-in'),
      reset=get('#am-chart-reset'),fit=get('#am-chart-fit');
    const classification=editorActions?.classification;
    let metric=classification?.metric||'proofUnits',items=[],index=-1,waiting=false,manual=false;
    let zoom=1; // null keeps the entire ranking fitted as the viewport or data changes.
    let improve,total,revise;
    if(editorActions){
      dialog.classList.add('ac-editor');
      if(classification){
        plot.after(classification.panel);
        const preview=element('span','','ac-preview');
        preview.hidden=true;
        get('.ac-source').prepend(preview);
        get('.ac-legend span').lastChild.textContent='Other results';
        classification.rank=key=>{if(key!==metric){metric=key;render(false)}};
        classification.paint=paintBands;
      }
      book.parentElement.hidden=true;
      const name=element('span',graph.nodes.get(graph.root).label,'ac-title');
      total=element('strong');
      total.id='am-chart-total';
      total.setAttribute('role','status');
      get('#am-chart-close').before(name,total);
      const go=get('#am-chart-show');
      go.textContent='Go to source';
      improve=element('button','Improve proof');
      improve.id='am-chart-improve';
      const actions=element('div','','ac-actions');
      go.before(actions);
      actions.append(go,improve);
      if(editorActions.revise){
        revise=element('button','Revise all proofs…','btn');
        revise.id='am-chart-revise';
        revise.title='Review all eligible proofs in the theory, including those outside this filter.';
        actions.append(revise);
      }
    }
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
      if(measured(n[key]))return format(n[key],key);
      if(waiting)return '…';
      if(key==='proofUnits'||depthMetrics[key]){
        if(n.proofPending)return 'Unscored';
        if(depthMetrics[key]&&measured(n.proofUnits))return 'Missing dependency';
        if(measured(n.complexityUnits))return 'No proof';
      }
      return 'Unavailable';
    }
    function scoreCell(n,key){
      const exact=score(n,key),cell=element('td',exact);
      if(measured(n[key])){
        cell.textContent=compact(n[key],exact,key,14);
        const narrow=compact(n[key],exact,key);
        if(narrow!==cell.textContent){
          cell.replaceChildren(element('span',cell.textContent,'ac-full'),element('span',narrow,'ac-short'));
        }
        cell.title=exact;
        cell.setAttribute('aria-label',exact);
      }
      if(exact==='Unscored'){
        const why='Measurement finished. This proof or one of its prerequisites could not be replayed.';
        cell.title=why;
        cell.setAttribute('aria-label',exact+'. '+why)
      }
      if(key==='depthUnits')cell.className='ac-depth';
      return cell;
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
    // Preview changes are confined to this chart. Leave the manuscript
    // labels and table, current selection, filter and zoom untouched.
    function paintBands(){
      if(!classification?.bands)return;
      for(const [i,n] of items.entries()){
        const bar=bars.children[i],label=classification.bands.get(n.id);
        if(bar.dataset.band===(label||''))continue;
        bar.dataset.band=label||'';
        bar.title=caption(n)+(label?' · Preview as '+label:'');
        bar.setAttribute('aria-label',bar.title);
      }
      const selection=items[index];
      if(selection)previewBand(selection);
    }
    function previewBand(n){
      if(!classification)return;
      const name=classification.bands?.get(n.id);
      const indicator=get('.ac-preview');
      indicator.hidden=!name;
      indicator.dataset.band=name||'';
      indicator.textContent=name?'Preview · '+name:'';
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
      if(improve){
        improve.disabled=!n.improvable||!measured(n.proofUnits);
        improve.title=!measured(n.proofUnits)?'Select a completed theorem proof.':
          !n.improvable?'This proof cannot be replaced independently.':'Search for a proof with lower complexity';
      }
      if(origin!=='initial')manual=true;
      bar.tabIndex=0;
      bar.setAttribute('aria-pressed','true');
      row.setAttribute('aria-selected','true');
      const heading=get('.ac-source strong');
      const factors=metric==='substantialityUnits'&&measured(n[metric])
        ?' = '+score(n,'depthUnits')+' × '+score(n,'proofUnits'):'';
      heading.textContent=heading.title=caption(n)+factors;
      previewBand(n);
      heading.scrollTop=0;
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
      if(total){
        const amount=graph.nodes.get(graph.root).complexityUnits;
        total.textContent=waiting?'Measuring…':measured(amount)?'Theory · '+format(amount):
          graph.error||'Theory incomplete';
        total.title='The local argument excludes inherited theories. Unfinished proofs leave the theory total open.';
      }
      items=all.filter(n=>!term||[n.label,n.text,n.stamp].some(text=>String(text||'').toLowerCase().includes(term)));
      const value=n=>measured(n[metric])?n[metric]:-1;
      items.sort((a,b)=>value(a)>value(b)?-1:value(a)<value(b)?1:0);
      index=-1;
      for(const btn of dialog.querySelectorAll('[data-metric]'))
        btn.setAttribute('aria-pressed',String(btn.dataset.metric===metric));
      for(const th of dialog.querySelectorAll('[data-column]')){
        if(th.dataset.column===metric)th.setAttribute('aria-sort','descending');
        else th.removeAttribute('aria-sort');
      }
      help.textContent=depthMetrics[metric]||'';
      help.hidden=!depthMetrics[metric];
      get('#am-chart-axis').textContent=metric==='depthUnits'?'Proof depth':
        metric==='substantialityUnits'?'Substantiality':metrics[metric]+' complexity';
      dialog.classList.toggle('ac-depth-view',!!depthMetrics[metric]);
      get('.ac-area').hidden=get('.ac-list').hidden=get('.ac-detail').hidden=!items.length;
      get('.ac-empty').hidden=!!items.length;
      get('.ac-empty').textContent=all.length?'No matching declarations.':'This theory has no declarations.';
      const {count,step}=scale(items.length?value(items[0]):0);
      grid.replaceChildren();
      const max=BigInt(count)*step;
      let gutter=5;
      for(let j=count;j>=0;j--){
        const tick=BigInt(j)*step,exact=format(tick,metric);
        const short=metric==='substantialityUnits'?exact.replace(/\.?0+$/,''):
          step%100n===0n?exact.slice(0,-3):exact;
        const label=compact(tick,short,metric);
        const mark=element('span',label);
        mark.title=exact;
        grid.append(mark);
        gutter=Math.max(gutter,label.length+1);
      }
      plot.style.setProperty('--ac-gutter',gutter+'ch');
      const columns=document.createDocumentFragment(),lines=document.createDocumentFragment();
      let absent=0,unknown=0,unresolved=0;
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
          if(missing)absent++;
          else if(name==='Missing dependency')unresolved++;
          else unknown++;
          fill.append(element('span',missing?'—':waiting?'…':'?'));
        }else{
          fill.style.height=(Number(BigInt(v)*100000000n/max)/1000000)+'%';
          if(v>0)fill.style.minHeight='1px';
          fill.append(element('span',compact(v,name,metric)));
        }
        bar.append(fill,element('span',stamp,'ac-label'));
        columns.append(bar);
        const tr=element('tr'),label=element('td'),button=element('button',n.label);
        tr.dataset.index=j;
        button.title=n.label;
        label.append(button);
        tr.append(element('td',v<0?'—':String(j+1)),label);
        for(const key in metrics)tr.append(scoreCell(n,key));
        lines.append(tr);
      }
      bars.replaceChildren(columns);
      rows.replaceChildren(lines);
      paintBands();
      const summary=[(term?items.length+' of ': '')+all.length+(all.length===1?' declaration':' declarations'),'Highest first'];
      if(waiting)summary.push('Calculating…');
      else{
        if(unresolved)summary.push('? Missing dependency ('+unresolved+')');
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
      if(classification&&metric!=='statementUnits'&&classification.metric!==metric){
        classification.metric=metric;
        classification.onrank?.(metric);
      }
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
      if(active?.close!==close)return;
      active=null;
      editorActions?.dispose();
      observer.disconnect();
      if(dialog.open)dialog.close();
      dialog.remove();
    };
    get('#am-chart-close').onclick=dialog.onclose=close;
    get('#am-chart-show').onclick=()=>{
      const n=items[index];
      if(n){close();jump(n.id)}
    };
    if(revise)revise.onclick=()=>{close();editorActions.revise()};
    if(improve)improve.onclick=()=>{
      const n=items[index];
      if(n?.improvable&&measured(n.proofUnits)){close();editorActions.improve(n.id)}
    };
    active={close,refresh(update){
      const changed=graph!==update.graph;
      graph=update.graph;
      pending=!!update.pending;
      // Measurements in other editions cannot affect this book's scores.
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
