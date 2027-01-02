/* Read an author edition using the editor's publication blocks.
   Links use source addresses. Numbering and names only affect captions. */
(() => {
  'use strict';
  // This hidden marker measures only its own column (including an open
  // proof drawer). The underlying runs and link targets never change.
  if(!customElements.get('ada-leo-fit'))customElements.define('ada-leo-fit',class extends HTMLElement{
    connectedCallback(){
      const parent=this.parentElement;
      let width;
      const update=()=>{
        cancelAnimationFrame(this.frame);
        this.frame=requestAnimationFrame(()=>{if(this.isConnected)this.fit(parent)})
      };
      this.resize=new ResizeObserver(([box])=>{
        if(width!==box.contentRect.width){width=box.contentRect.width;update()}
      });
      this.resize.observe(parent);
      document.fonts.ready.then(update)
    }
    disconnectedCallback(){cancelAnimationFrame(this.frame);this.resize?.disconnect()}
    fit(parent){
      if(!parent.clientWidth)return;
      parent.style.wordSpacing=parent.style.textAlignLast='';
      const labels=parent.querySelectorAll('abbr[data-leo-step]');
      for(const label of labels){
        if(!label.title)continue;
        label.textContent=label.dataset.leoStep;
        label.removeAttribute('title');
        label.removeAttribute('aria-label')
      }
      const style=getComputedStyle(parent),em=parseFloat(style.fontSize);
      const rect=parent.getBoundingClientRect();
      const col=parent.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      const right=rect.left+parent.clientLeft+parent.clientWidth-parseFloat(style.paddingRight);
      const range=document.createRange();
      function edge(node){
        for(;node;node=node.previousSibling){
          if(node.nodeType===Node.TEXT_NODE){
            const n=node.data.trimEnd().length;
            if(!n)continue;
            range.setStart(node,0);range.setEnd(node,n);
            return [...range.getClientRects()].at(-1)
          }
          if(node.getClientRects?.().length)return [...node.getClientRects()].at(-1)
        }
      }
      // Count actual, visible word gaps on the target baseline. KaTeX
      // also contains a hidden MathML copy, which must not affect this.
      function gaps(end){
        let count=0;
        const walk=document.createTreeWalker(parent,NodeFilter.SHOW_TEXT);
        while(walk.nextNode()){
          const node=walk.currentNode;
          if(node.parentElement.closest('.formula,.display,ada-colon,button,.structureBadge'))continue;
          for(const m of node.data.matchAll(/\s+/g)){
            range.setStart(node,m.index);range.setEnd(node,m.index+m[0].length);
            const box=range.getBoundingClientRect();
            if(box.width>0&&Math.abs(box.bottom-end.bottom)<em*.48)count++
          }
        }
        return count
      }
      const items=parent.querySelectorAll(':scope>ada-colon,:scope>.formula');
      function fitFormulas(){
        parent.style.wordSpacing='';
        let reduce=0;
        for(const item of items){
          const colon=item.localName==='ada-colon',box=item.getBoundingClientRect();
          if(colon&&box.width>=col-.5){item.dataset.layout='wrap';continue}
          // A final period can wrap alone even when the formula fits.
          if(!colon&&box.left>rect.left+em*2&&(!labels.length||box.right<right-em))continue;
          const before=()=>edge(item.previousSibling);
          if(!before())continue;
          const tail=item.nextSibling;
          const stop=tail?.nodeType===Node.TEXT_NODE&&tail.data.match(/^[.,;:!?]+/);
          let punctuation=0;
          if(stop){
            range.setStart(tail,0);range.setEnd(tail,stop[0].length);
            punctuation=range.getBoundingClientRect().width
          }
          const spill=()=>before().right+em*.25-reduce+box.width+punctuation-right;
          const over=spill();
          if(!reduce&&over>0&&over<=Math.min(em*.7,col*.02)&&box.width<=Math.min(em*14,col*.38)){
            const n=gaps(before());
            if(n>=2&&(over+.25)/n<=em*.05){
              reduce=(over+.25)/n;parent.style.wordSpacing=-reduce+'px';
              if(spill()>.2){parent.style.wordSpacing='';reduce=0}
            }
          }
          if(colon)item.dataset.layout=spill()>.2?'display':'inline'
        }
        return reduce
      }
      // Measure after normal word spacing has had its chance. A shorter
      // caption must save a line or bring a wrapped line up to the margin.
      // Use actual text fragments, ignoring KaTeX's hidden accessibility copy.
      function room(label){
        const line=label.getClientRects()[0];
        if(!line)return Infinity;
        let x=line.right;
        for(let n=label.closest('a')||label;n;n=n.nextSibling){
          if(n.nodeType===Node.TEXT_NODE)range.selectNodeContents(n);
          else if(n.matches?.('.display'))break;
          for(const box of (n.nodeType===Node.TEXT_NODE?range:n).getClientRects()){
            if(!box.width||!box.height)continue;
            if(box.top>=line.bottom)return right-x;
            x=Math.max(x,box.right)
          }
        }
        return Infinity
      }
      let reduce=fitFormulas(),changed=false;
      const colons=labels.length&&parent.querySelector(':scope>ada-colon');
      for(const label of labels){
        const height=parent.offsetHeight;
        if(height<2.5*em)break;
        const full=label.dataset.leoStep,space=room(label);
        const choices=full.startsWith('Assumption')?['Assump.','A.']:['Conc','C.'];
        let best=full;
        for(const name of choices){
          label.textContent=full.replace(/^\w+/,name);
          if(colons)reduce=fitFormulas();
          if(height-parent.offsetHeight>em){best=label.textContent;break}
          const gap=room(label);
          if(best===full&&Number.isFinite(space)&&gap>=-.5&&gap<=em&&gap<space-1)best=label.textContent
        }
        if(label.textContent!==best){
          label.textContent=best;
          if(colons)reduce=fitFormulas()
        }
        if(best!==full){
          changed=true;
          label.title=full;
          label.setAttribute('aria-label',full)
        }
      }
      if(changed&&!colons)reduce=fitFormulas();
      // Only justify a near-full last line. Proof ends have their own
      // floated marker at the right edge, and displays remain centered.
      const last=parent.lastChild;
      if(reduce||last?.matches?.('.leoProofEnd,.display,ada-colon:not([data-layout="inline"])'))return;
      const end=edge(last),leftover=right-end?.right;
      if(leftover>.2&&leftover<=em){
        const count=gaps(end);
        if(count>=2&&leftover/count<=em*.075)parent.style.textAlignLast='justify'
      }
    }
  });

  const plain = runs => runs.map(r=>r.text ?? r.tex ?? (r.quad?' ':'')).join('').trim();
  const fold = text => text.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,' ');
  const authorLink = (id,stamp='') => 'publication.html?id='+encodeURIComponent(id)+(stamp?'#item-'+encodeURIComponent(stamp):'');
  const label = r => r.kind+(r.visible?' '+r.visible:'');
  const originsURL=new URL('reader-origins.js?v=12',document.currentScript.src);
  const displayURL=new URL('reader-display.js?v=20',document.currentScript.src);
  // The checker pins the original reader. All wiki editions share one
  // display reader for proof labels, with notation chosen per edition.
  const hasWriterSettings=displays=>!!displays?.writer||[1,2,3].includes(displays?.logicConvention);
  let displayReader;
  async function editionReader(){
    if(typeof window.adaDisplayModel==='function')return window.adaDisplayModel;
    return displayReader??=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const fail=()=>reject(Error('Could not load the publication reader. Reload this publication to try again.'));
      script.src=displayURL.href;
      script.onload=()=>typeof window.adaDisplayModel==='function'?resolve(window.adaDisplayModel):fail();
      script.onerror=fail;
      document.head.append(script)
    }).catch(error=>{displayReader=null;throw error})
  }
  // Render first. A legacy log can require rebuilding the entire inherited
  // proof plan. Keep that off the UI thread and outside the public API.
  function recoverOrigins(item,confirmed,article,update){
    const credited=Array.isArray(item.adaProofs) ? item.adaProofs : item.adaGenerated===true ? [...confirmed] : [];
    const recoverProofOrigins=item.recoverProofOrigins===true && !credited.length;
    const missing=credited.filter(stamp=>confirmed.has(stamp)&&!item.adaStrategies?.[stamp]);
    if (!confirmed.size || (!recoverProofOrigins&&!missing.length) || typeof item.raw!=='string' ||
        !item.proofStats?.version || typeof Worker==='undefined') return;
    const {id,raw,proofStats:report}=item;
    let worker,timer,live=true,triedPrevious=false;
    const records={};
    const stop=()=>{
      live=false;
      clearTimeout(timer);
      window.removeEventListener('pagehide',stop);
      if(worker){worker.onmessage=null;worker.terminate()}
    };
    try{
      worker=new Worker(originsURL);
      window.addEventListener('pagehide',stop,{once:true});
      timer=setTimeout(stop,60000);
      worker.onerror=worker.onmessageerror=stop;
      worker.onmessage=async ({data})=>{
        if(!live)return;
        if(!article.isConnected || item.id!==id || item.raw!==raw || item.proofStats!==report)return stop();
        const stamps=recoverProofOrigins && Array.isArray(data.adaProofs)
          ? data.adaProofs.filter(stamp=>confirmed.has(stamp)) : [];
        for(const stamp of recoverProofOrigins?stamps:missing){
          const record=data.adaStrategies?.[stamp];
          if(record)records[stamp]=record;
        }
        update({stamps,records});
        // Only request a second snapshot if the current sealed log actually
        // lacks methods. Do not follow the predecessor's own history.
        const old=item.previousLog;
        if(!triedPrevious && old && !recoverProofOrigins && /^[a-z0-9_-]{1,64}$/i.test(old.id)){
          const gaps=missing.filter(stamp=>!records[stamp]);
          if(gaps.length)try{
            triedPrevious=true;
            const {publication:p}=await window.ADACloud.api('publications/'+old.id);
            if(live && p.id===old.id && p.proofStats?.sourceHash===old.sourceHash &&
                p.adaGenerated && p.manuscriptHash===item.manuscriptHash){
              worker.postMessage({raw:p.raw,report:p.proofStats,missing:gaps,sameBodyAs:raw});
              return
            }
          }catch{} // The publication can be opened even if history is unavailable.
        }
        stop();
      };
      worker.postMessage({raw,report,missing,recoverProofOrigins});
      return stop;
    } catch {stop()} // Metadata is optional. Keep all server-supplied badges.
  }
  // Derive an entry's proof from the same addresses used for checking.
  // This includes explicit arguments, nested proofs and a separate proof link.
  // The typesetter can omit an address (in particular the final QED).
  function structureIndex({rows,verification},lines,graded){
    const proofs=new Map(),links=new Map(),unsaturated=new Set();
    if(!window.ADAStructure || !Array.isArray(lines) || lines.length!==rows.length)return {proofs,links,unsaturated};
    const display=line=>graded?line?.saturationBadge:line?.value==='S'?'S':line?.value==='?'?null:'';
    const positions=new Map();
    for(const [i,r] of rows.entries()){
      positions.set(r.num,i);
      for(const n of r.steps||[])positions.set(n,i)
    }
    // A standalone proof link or inheritance line has no typeset
    // destination of its own. Address it by the references it contains.
    for(const [k,n] of verification.numbers.entries()){
      const i=positions.get(n),cmd=rows[i]?.cmd;
      if(cmd==='prooflink'||cmd==='inherit')links.set(verification.lines[k].toLowerCase(),display(lines[i]))
    }
    for(const {stamp,at} of verification.units||[]){
      const indices=new Set(at.slice(1).map(k=>positions.get(verification.numbers[k])));
      const body=[...indices].map(i=>lines[i]).filter(Boolean);
      if(!body.length)continue;
      const value=window.ADAStructure.combine(body.map(line=>line.value));
      proofs.set(stamp,window.ADAStructure.combineBadges(body.map(display)));
      // A known non-uniform step can decide the grade even when another
      // step was unreadable. Match the editor and skip incomplete proofs.
      if(body.some(line=>line.value==='?'||line.steps?.includes('?')))continue;
      if(value==='U'||value==='N')unsaturated.add(stamp);
    }
    // Earlier snapshots record only S/U/N at individual sentence positions.
    // Never infer a sentence's replacement mapping from the entire paragraph.
    lines=lines.map(line=>line&&{value:display(line),
      steps:line.stepBadges??line.steps?.map(v=>v==='S'?'S':null)});
    return {proofs,lines,links,unsaturated}
  }
  function structureBadge(value,scope){
    return value?window.ADAStructure?.badge(value,scope)?.outerHTML||'':''
  }
  // Leave both copyable text and the underlying .ada file unchanged. Never
  // shift badges to neighbouring lines if a legacy source was reformatted.
  function markSource(box,lines){
    if(!box||!lines)return;
    const raw=box.textContent.split(/(\r?\n)/);
    if(raw.length!==2*lines.length-1)return;
    const fragment=document.createDocumentFragment();
    for(let i=0;i<lines.length;i++){
      const row=document.createElement('span'),value=lines[i]?.value;
      row.className='sourceRow';
      const badge=value&&window.ADAStructure.badge(value,'Line');
      if(badge)row.append(badge);
      row.append(raw[2*i]);
      fragment.append(row,raw[2*i+1]||'')
    }
    box.replaceChildren(fragment);
    box.classList.add('structureSource')
  }
  // The versioned verification reader deliberately ignores newer display
  // options. Match the editor's source signature before using a saved rank.
  const rankNames=['Observation','Lemma','Proposition','Theorem'];
  function publicationDisplays(raw){
    const header=raw?.match(/^\uFEFF?(?:\/\/ @use ADA_Boolean\r?\n)?(?:\/\/ @imports [^\r\n]*\r?\n)?\/\/ @displays v1 ([^\r\n]*)\r?\n/);
    if(!header||header[1].length>8100000)return;
    try{return JSON.parse(header[1])}catch{return}
  }
  function checkedClasses(data,lines){
    const {limits,classes,source,metric='depthUnits'}=data||{};
    if(!['proofUnits','depthUnits','substantialityUnits'].includes(metric))return;
    if(typeof classes!=='string'||!/^[0123-]{1,1000000}$/.test(classes)||
       !Array.isArray(limits)||limits.length!==3||
       !limits.every(n=>typeof n==='string'&&/^[1-9]\d{0,8191}$/.test(n))||
       !(BigInt(limits[0])<BigInt(limits[1])&&BigInt(limits[1])<BigInt(limits[2])))return;
    if(source===sourceSignature(lines))return classes
  }
  function sourceSignature(lines){
    let sum=5381;
    for(const line of lines){
      for(let i=0;i<line.length;i++)sum=Math.imul(sum,33)^line.charCodeAt(i);
      sum=Math.imul(sum,33)^10
    }
    return lines.length.toString(36)+'.'+(sum>>>0).toString(36)
  }
  function publicationCaptions(data,rows,claims){
    const labels=new Map(),local=[],classes=data&&checkedClasses(data,rows.map(r=>r.line));
    let theory=false;
    for(const r of rows){
      if(r.depth)continue;
      if(r.cmd==='theory'||r.cmd==='argument'||r.cmd==='qed')theory=r.cmd==='theory';
      if(r.cmd==='introduce')labels.set(r.num,'Definition');
      else if(classes&&theory&&claims.has(r.stamp))local.push(r.num)
    }
    if(classes&&classes.length===local.length){
      local.forEach((num,i)=>{if(classes[i]!=='-')labels.set(num,rankNames[classes[i]])})
    }
    return labels
  }
  // Resolve by publication id and canonical stamp. The same number may
  // occur locally and in several imports, each with different cutoffs.
  async function inheritedPresentation(raw,model,displays){
    const refs=Object.entries(model.external||{}).filter(([,ref])=>ref.stamp);
    const recorded=displays?.observationUses?.steps;
    const premises=new Set();
    if(Array.isArray(recorded))for(const pair of recorded)if(Array.isArray(pair))premises.add(pair[1]);
    if(!refs.length&&!premises.size)return;
    const header=raw.match(/^\uFEFF?(?:\/\/ @use ADA_Boolean\r?\n)?\/\/ @imports ([^\r\n]*)\r?\n/);
    if(!header)return;
    const snapshots=await window.ADAArgumentLoader.unpack(JSON.parse(header[1]));
    const ranks=new Map(),inherited=new Map(),cited=new Set(refs.map(([,ref])=>ref.id));
    const importDisplays=new Map();
    for(const [i,item] of snapshots.entries()){
      const verified=model.verification.imports[i],id=verified?.publicationId;
      if(!item||!verified||(!cited.has(id)&&!premises.size)||item.alias!==verified.alias||item.source!==verified.source)continue;
      if(cited.has(id)&&hasWriterSettings(item.displays))importDisplays.set(id,item.displays);
      const data=item.displays?.depthClasses;
      if(!data)continue;
      const lines=item.source.split(/\r?\n/),classes=checkedClasses(data,lines);
      if(!classes)continue;
      // Older files carried just the bands. Recover their addresses only
      // when every classified item has an explicit numbered heading.
      const stamps=data.stamps??lines.flatMap(line=>{
        const m=/^\s*(?:Theorem|Lemma|Proposition|Corollary|Conclusion|Conclude)\s+(\d+\.\d+)\b/i.exec(line);
        return m?[m[1]]:[]
      });
      if(!Array.isArray(stamps)||stamps.length!==classes.length)continue;
      const labels=new Map();
      for(const [j,stamp] of stamps.entries())if(classes[j]!=='-')labels.set(stamp,rankNames[classes[j]]);
      if(premises.size)for(const [stamp,label] of labels){
        const key=item.alias+'.'+stamp;
        if(label==='Observation'&&premises.has(key))inherited.set(key,label)
      }
      ranks.set(id,labels)
    }
    for(const [key,{id,stamp}] of refs){
      const label=ranks.get(id)?.get(stamp);
      if(label)inherited.set(key,label)
    }
    return {importLabels:inherited,importDisplays}
  }
  // Only relabel numbered headings and resolved links, leaving named
  // references, mathematical expressions and the original runs untouched.
  function captionBlock(block,labels,hasImports){
    const {runs}=block;
    if(!runs||!labels.size&&!hasImports)return block;
    const dest=block.kind==='paragraph'?runs.find(r=>r.dest)?.dest:null;
    let copy;
    for(const [i,run] of runs.entries()){
      if(!run.text||!run.heading&&!run.link)continue;
      const name=labels.get(run.link||(run.heading&&dest));
      let text=run.text;
      if(name)text=text.replace(/^(\s*\(?(?:[A-Za-z_]\w*\.)?)(?:Theorem-Definition|Definition \(Theorem\)|Introduce|Theorem|Lemma|Proposition|Corollary|Conclusion)(?=\s+\d)/i,'$1'+name);
      // The name of an external definition is independent of this
      // manuscript's depth ranges. Keep the printed theory qualifier.
      else if(run.link?.startsWith('ext'))
        text=text.replace(/^(\s*\(?(?:[A-Za-z_]\w*\.)?)(?:Theorem-Definition|Definition \(Theorem\)|Introduce)(?=\s+\d)/i,'$1Definition');
      if(text!==run.text){
        copy??=runs.slice();
        copy[i]={...run,text}
      }
    }
    return copy?{...block,runs:copy}:block
  }
  function indexManuscript({rows,blocks,notes,verification,importLabels},claims,{proofs,lines,links},raw) {
    const displays=publicationDisplays(raw);
    const captions=publicationCaptions(displays?.depthClasses,rows,claims);
    if(importLabels)for(const [key,label] of importLabels)captions.set(key,label);
    const sections=[],entries=[],target=new Map(),byNumber=new Map(),steps=new Map(),anchors=new Map();
    // A subsection can end before the next typeset heading. Use the source
    // boundaries to collect the claims and grades for its badge.
    const subsectionStats=[];
    let stats,subsection=0;
    rows.forEach((r,i)=>{
      if(!r.depth){
        if(r.cluster==='Subsection'){stats={claims:[],grades:[]};subsectionStats.push(stats)}
        else if(r.cluster||r.cmd==='theory'||r.cmd==='end section'||r.cmd==='end subsection'||
            /^ *#+[ \t]+End[ \t]+(?:Supercluster|Section|Subsection)[.:]?[ \t]*$/i.test(r.line))stats=null;
        // Count the claim even when its proof is missing from the book.
        if(stats&&r.cmd!=='introduce'&&claims.has(r.stamp))stats.claims.push(r.stamp)
      }
      if(stats&&lines?.[i])stats.grades.push(lines[i].value);
      byNumber.set(r.num,{...r,i,structure:lines?.[i]})
    });
    const section = (title,runs=[])=>{
      const id='s'+(sections.length+1);
      const s={title,id,runs,parts:[],sub:[],index:sections.length};
      anchors.set(id,s);
      sections.push(s);
      return s;
    };
    let current,entry,chapter,front=true,sectionCount=0;
    for(const original of blocks){
      const block=captionBlock(original,captions,verification.imports?.length);
      const {kind,runs}=block;
      // The print model can start with unnumbered graph plates and insert
      // others at section headings. They are not the start of the back matter.
      if(block.plate)continue;
      if(kind==='chapter'){
        if(!block.label)break; // the PDF name index and bibliography
        chapter=plain(runs);
        if(!front)current=section(block.label+' · '+chapter);
        else front=false;
        if(block.id)target.set(block.id,current?.id||'overview');
        entry=null;
        continue
      }
      if(kind==='section'){
        // Count only manuscript headings, excluding the navigation overview
        // and the alphabetical headings in the print index.
        sectionCount++;
        current=section(block.bookmark||plain(runs),runs);
        entry=null;
        continue
      }
      if(kind==='page'||kind==='entry'||!runs)continue;
      if(kind==='paragraph'&&runs[0]?.text==='Inherited theories')continue;
      if(!current)current=section(sections.length?chapter:'Overview');
      if(kind==='subsection'){
        const id=current.id+'-'+(current.sub.length+1);
        const part={kind,runs,id,title:block.bookmark||plain(runs),stats:subsectionStats[subsection++]};
        current.sub.push(part);current.parts.push(part);anchors.set(id,current);entry=null;
        continue
      }
      if(kind==='proof'||kind==='proofHeading'){
        // A cached model can still contain the checked introduction.
        // Its source remains available through the definition's code tool.
        if(entry?.definition)continue;
        if(entry){
          let row=byNumber.get(runs.find(r=>r.dest)?.dest);
          // Numbered arguments end in a bare square without a destination.
          if(!row&&runs.some(r=>r.qed||r.tex==='\\square')){
            let i=entry.lastRow+1;
            while(rows[i]&&rows[i].depth&&!rows[i].cmd)i++;
            if(rows[i]?.cmd==='qed')row=byNumber.get(rows[i].num)
          }
          if(row)entry.lastRow=row.i;
          entry.proof.push({...block,row});
          for(const run of runs)if(run.dest){
            const key='step-'+run.dest;
            target.set(run.dest,key);steps.set(key,entry);anchors.set(key,current);
          }
          continue
        }
      }
      const dest=runs.find(r=>r.dest)?.dest;
      const row=byNumber.get(dest);
      if(kind==='paragraph'&&row?.stamp&&runs.some(r=>r.heading)){
        const h=plain(runs.filter(r=>r.heading));
        const type=h.match(/^(.+?)\s+\d+(?:\.\d+)*/)?.[1]||row.cmd.replace(/^./,s=>s.toUpperCase());
        const id='item-'+row.stamp;
        const body=runs.filter(r=>!r.heading&&!r.dest);
        const title=row.name||h.slice((type+' '+row.visible).length).replace(/\.$/,'').trim().replace(/^\((.*)\)$/,'$1');
        let end=row.i;
        if(rows[end+1]?.cmd==='proof'&&/^\s*Proof\b/i.test(rows[end+1].line))end++;
        while(rows[end+1]?.cmd==='paragraph'||rows[end+1]?.depth>0)end++;
        const definition=row.cmd==='introduce'||row.cmd==='definition';
        const statementValue=row.structure?.value,proofValue=proofs.get(row.stamp);
        const value=definition||!proofs.has(row.stamp)?statementValue:
          window.ADAStructure.combineBadges([statementValue,proofValue]);
        const source=rows.slice(row.i,end+1).map(r=>r.line).join('\n');
        entry={id,firstRow:row.i,position:entries.length,kind:type,visible:row.visible,stamp:row.stamp,title,body,source,proof:[],cited:new Set(),notes:[],
          sourceLines:lines?.slice(row.i,end+1),lastRow:row.i,value,statementValue,proofValue,definition,
          axiom:!row.depth&&(row.cmd==='axiom'||row.cmd==='definition'||row.cmd==='assume'&&type==='Axiom'),
          search:fold([type,row.visible,title,source,plain(body),current.title,current.sub.at(-1)?.title].join(' '))};
        entries.push(entry);current.parts.push({entry});
        target.set(dest,id);anchors.set(id,current);
        continue
      }
      const text=plain(runs);
      if(text){
        const proofOf=/^Proof of\s/i.test(text)?runs.find(r=>r.link)?.link:null;
        let value=row?.structure?.value;
        if(kind==='paragraph'&&!dest&&links.size){
          const [a,b]=runs.filter(r=>r.link).map(r=>r.link);
          if(/^Proof of\s/i.test(text))value=links.get('proof of @'+a+' by @'+b);
          if(/^Inherit\s/i.test(text))value=links.get('inherit @'+a)
        }
        // Older editions have no indent flags. Check the preceding visible
        // block in this section, which also handles a subsection boundary.
        const firstIndent=kind==='comment'?
          displays?.writer!=='leo'||current.parts.at(-1)?.kind==='comment':block.firstIndent;
        current.parts.push({kind,runs,value,proofOf,firstIndent})
      }
    }
    const byId=new Map(entries.map(e=>[e.id,e]));
    for (const e of entries) {
      const cite = run => {
        const linked=byId.get(target.get(run.link));
        if(linked&&linked!==e)linked.cited.add(e);
      };
      e.body.forEach(cite);
      for(const p of e.proof)p.runs.forEach(cite);
    }
    for(const note of notes||[]){
      if(!note?.token)continue;
      const e=entries.find(e=>/Definition|Formulators/.test(e.kind)&&
        e.source.split('\n')[0].replace(/\(,*\)/g,m=>'[]'.repeat(m.length-1)).includes(note.token));
      if(e)e.notes.push(note)
    }
    // Keep the canonical proof for badges, backlinks and the theory splitter.
    // Only the reader and its excerpts use the shortened paragraphs.
    for(const e of entries)e.completeProof=e.proof;
    const excerpts=new Map(),redirects=new Map();
    if(!['ada','leo'].includes(displays?.writer)&&[...captions.values()].includes('Observation')){
      const commands=new Map(verification.numbers.map((n,i)=>[n,verification.lines[i]]));
      const implicit=observationUses(displays?.observationUses,rows,captions);
      const omittedProofs=new Set();
      for(const e of entries){
        const observation=captions.get(rows[e.firstRow].num)==='Observation';
        if(observation){
          const statement=observationStatement(e.body,rows[e.firstRow].line);
          if(statement){
            e.originalBody=e.body;e.body=statement.runs;
            excerpts.set(e.firstRow,statement.line)
          }
        }else{
          e.proof=e.proof.flatMap(block=>visibleBlock(block,captions,commands,implicit,excerpts));
          if(e.proof.length===e.completeProof.length&&e.proof.every((block,i)=>block===e.completeProof[i]))continue
        }
        // Only shorten changed proofs. A remaining heading, argument opener
        // or closing QED alone does not warrant a Proof or Fitch drawer.
        if(observation||!e.proof.some(block=>hasProofStep(block,commands))){
          omittedProofs.add(rows[e.firstRow].num);
          e.proof=[];
          for(let i=e.firstRow+1;i<=e.lastRow;i++)excerpts.set(i,null)
        }
        const visible=new Set(e.proof.flatMap(b=>b.runs.map(r=>r.dest)));
        for(const block of e.completeProof)for(const {dest} of block.runs){
          if(!dest||visible.has(dest))continue;
          const key='step-'+dest;
          steps.delete(key);target.set(dest,e.id);redirects.set(key,e.id)
        }
      }
      // Legacy numbered arguments also have a separate proof attribution.
      if(omittedProofs.size){
        for(const section of sections)section.parts=section.parts.filter(p=>!omittedProofs.has(p.proofOf));
        for(const [i,row] of rows.entries())if(row.cmd==='prooflink'){
          const claim=/^Proof of @([\d.]+) by @/i.exec(commands.get(row.num))?.[1];
          if(omittedProofs.has(claim))excerpts.set(i,null)
        }
      }
    }
    return {sections,sectionCount,entries,target,steps,anchors,excerpts,redirects,leo:displays?.writer==='leo'}
  }

  // The published layout supplies the typeset sentences and references.
  // Bind them to the editor's step addresses and subproof boundaries.
  // This is a view of the saved proof, with no checker or search involved.
  function proofParts(row,runs,commands){
    if(!row?.steps)return [{runs,value:row?.structure?.value}];
    // A paragraph has a physical row anchor, then one destination per
    // numbered sentence. Its terminal QED shares the final text run.
    const parts=[];
    let part={runs:[]};
    for(const run of runs){
      if(run.dest&&run.dest!==row.num){
        if(part.id){parts.push(part);part={runs:[]}}
        part.id=run.dest
      }
      part.runs.push(run)
    }
    const last=row.steps.at(-1);
    if(last&&part.id&&part.id!==last&&/^QED\b/.test(commands.get(last))){
      const tail=part.runs.at(-1);
      const qed=tail?.text?.match(/\bQED\.?\s*$/i);
      if(qed){
        part.runs[part.runs.length-1]={...tail,text:tail.text.slice(0,qed.index)};
        parts.push(part);
        part={runs:[{text:qed[0]}]}
      }
    }
    parts.push(part);
    for(const p of parts){
      const i=row.steps.indexOf(p.id||last);
      if(i>=0)p.value=row.structure?.steps?.[i]
    }
    return parts
  }
  // A one-line result may include its justification before or after
  // the formula. Require a resolved citation and a surviving assertion.
  function observationStatement(runs,line){
    const link=runs.findIndex(r=>r.link);
    if(link<1)return;
    const lead=runs.findIndex((r,i)=>i<link&&/^\s*(?:by|from|as in)\s+/i.test(r.text));
    if(lead<0)return;
    if(runs.slice(0,lead).some(r=>r.formula)){
      const head=line.replace(/,?\s+(?:by|from)\s+.+$/i,'');
      if(head!==line)return {line:head.trimEnd()+'.',runs:[...runs.slice(0,lead),{text:'.'}]}
    }else{
      const colon=runs.findIndex((r,i)=>i>link&&/:\s/.test(r.tex||r.text));
      const match=/^(.*?\.\s+)(?:by|as in)\s+.+?:\s+(.+)/i.exec(line);
      if(colon<0||!match)return;
      const first={...runs[colon]},field=first.tex?'tex':'text';
      first[field]=first[field].replace(/^.*?:\s+/,'');
      return {line:match[1]+match[2],runs:[{text:' '},first,...runs.slice(colon+1)]}
    }
  }
  function proofFragments(row){
    // Only use separated source snippets when the editor's sentence
    // count agrees. Otherwise keep the complete original source line.
    // A “Step: ….” prefix is part of its deduction, even after “Next,”.
    // A citation without the colon still ends its sentence normally.
    const text=row.line.trim(),fragments=[];
    let start=0,marked=false;
    for(const stop of text.matchAll(/\.\s+/g)){
      const sentence=text.slice(start,stop.index+1);
      if(!marked&&/^(?:Next\s*,\s*)?Step\s*:/i.test(sentence)){marked=true;continue}
      fragments.push(sentence);
      start=stop.index+stop[0].length;
      marked=false
    }
    fragments.push(text.slice(start));
    return fragments
  }
  // A measured premise need not have a written citation. Resolve the
  // recorded stamp again, so stale ranks cannot hide an unrelated step.
  function observationUses(data,rows,captions){
    const result=new Set();
    if(!Array.isArray(data?.steps)||data.source!==sourceSignature(rows.map(r=>r.line)))return result;
    const stamps=new Set(rows.filter(r=>!r.depth&&captions.get(r.num)==='Observation').map(r=>r.stamp));
    for(const pair of data.steps)if(Array.isArray(pair)&&
        (stamps.has(pair[1])||captions.get(pair[1])==='Observation'))result.add(pair[0]);
    return result
  }
  function hasProofStep({kind,row,runs},commands){
    if(!row||kind==='proofHeading')return false;
    if(!row.steps)return row.cmd&&row.cmd!=='proof'&&row.cmd!=='qed';
    // Sentence destinations survive filtering. The original row.steps also
    // contains omitted sentences, and the physical row anchor is not a step.
    return runs.some(({dest})=>{
      if(!dest||dest===row.num)return false;
      const command=commands.get(dest)?.trim();
      return !/^(Proof|QED)$/.test(command)
    })
  }
  function visibleBlock(block,captions,commands,implicit,excerpts){
    const {row,runs}=block;
    if(!row||block.kind==='proofHeading')return [block];
    const uses=part=>implicit.has(part.id||row.num)||part.runs.some(r=>captions.get(r.link)==='Observation');
    if(!uses(block)&&!row.steps?.some(id=>implicit.has(id)))return [block];
    const parts=proofParts(row,runs,commands),kept=parts.filter(p=>!uses(p));
    if(kept.length===parts.length)return [block];
    if(!kept.length){excerpts.set(row.i,null);return []}
    const fragments=row.fragments||proofFragments(row);
    // Retain the author's clause order for excerpts of the printed proof.
    // Never fall back to displaying an unabridged line in a Fitch detail.
    const line=fragments.length===row.steps.length?
      kept.map(p=>fragments[row.steps.indexOf(p.id||row.steps.at(-1))]).join(' '):'';
    excerpts.set(row.i,line||null);
    return [{...block,row:{...row,line,fragments},runs:kept.flatMap(p=>p.runs)}]
  }
  function fitchLines(entry,commands){
    const lines=[],scopes=[];
    for(const block of entry.proof){
      // Only the step's own label moves to the margin. Its citations and
      // all address anchors stay in the typeset sentence.
      const runs=block.runs.filter(r=>!r.stepMark&&(!r.italic||r.text!=='Proof.'));
      const {row}=block;
      if(block.kind==='proofHeading'){
        lines.push({heading:true,runs,depth:scopes.length});
        continue
      }
      // Older manuscripts also permit an explicit, numbered Argument.
      if(!row?.steps){
        const qed=runs.some(r=>r.qed||r.tex==='\\square');
        lines.push({runs,depth:row?.depth||0,number:row?.stepLabel,source:row?.line,value:row?.structure?.value,
          rule:qed?'End of proof':row?.cmd==='proof'?'Argument':row?.cmd==='assume'?'Assumption':'Conclusion',
          premise:row?.cmd==='assume'});
        continue
      }
      const parts=proofParts(row,runs,commands);
      const last=row.steps.at(-1);
      // Only Fitch follows the checker's ordering. The manuscript and its
      // pagination continue to use the order in which clauses were written.
      if(row.fragments){
        const owners=new Map(parts.map(p=>[p.id,p]));
        for(const part of parts){
          part.runs=part.runs.filter(r=>{
            const owner=r.reasonFor&&owners.get(r.reasonFor);
            if(!owner||owner===part)return true;
            (owner[r.placement]??=[]).push(r);
            return false
          })
        }
        for(const p of parts){
          if(p.before)p.runs.unshift(...p.before,{text:' '});
          if(p.after)p.runs.push({text:' '},...p.after)
        }
        const order=new Map(row.steps.map((id,i)=>[id,i]));
        const rank=p=>order.get(p.id||last)??row.steps.length;
        parts.sort((a,b)=>rank(a)-rank(b))
      }
      const fragments=row.fragments||proofFragments(row);
      const separated=fragments.length===row.steps.length;
      for(const p of parts){
        const id=p.id||last,cmd=commands.get(id)?.trim()||'';
        const end=!p.id&&/^QED\b/.test(cmd),note=!p.id&&!end;
        // A named proof owns its address. An ordinary premise may instead
        // have a generated opener immediately before it. A transition can
        // discharge several inner scopes before the visible command runs.
        const named=cmd==='Proof',open=named||commands.get(id+'.0')==='Proof';
        const exits=[];
        while(scopes.length&&commands.get(id+'.0.'+exits.length)==='QED')exits.push(scopes.pop());
        const sibling=open&&exits.length>0;
        const close=p.id&&/^QED\b/.test(cmd);
        const premise=/^(Assume|Let)\b/i.test(cmd);
        const index=row.steps.indexOf(id),number=row.stepLabels?.[index];
        const fragment=separated?fragments[index]:row.line;
        const source=[p.before?.map(r=>r.text||r.tex).join(''),fragment,p.after?.map(r=>r.text||r.tex).join('')].filter(Boolean).join(' ');
        const line={...p,number,premise,open,source,note,sibling,exits};
        if(open)scopes.push(line);
        if(close)line.start=scopes.pop();
        if(end||/^Compute !rest\b/.test(cmd))scopes.length=0;
        line.depth=scopes.length;
        line.rule=note?'Comment':end?'End of proof':close?'Subproof conclusion':named?'Named subproof':
          premise?(/^Let\b/i.test(cmd)?'Arbitrary choice':'Assumption'):
          /^Introduce\b/i.test(cmd)?'Definition':/^Notation\b/i.test(cmd)?'Formulators':
          /^Goal\b/i.test(cmd)?'Goal':/^(Prove|Compute)\b/i.test(cmd)?'Proof request':'Conclusion';
        lines.push(line)
      }
    }
    return lines
  }

  // The versioned checker can fall back to literal comment fragments for
  // newer Xy-pic notation. Rejoin these for the same bounded adaFormula
  // path used for other displays. Never reinterpret statements or links.
  function previewBlock(block){
    if(block.kind!=='comment'||!block.runs?.every(r=>typeof r.text==='string'&&!r.link))return block;
    const text=plain(block.runs);
    if(!text.includes('\\xymatrix'))return block;
    const matches=/(\$\$|\\\[|\\\(|\$)\s*(\\xymatrix\b.*?)\s*(\$\$|\\\]|\\\)|\$)/g;
    const runs=[];
    let at=0;
    for(const match of text.matchAll(matches)){
      const [,open,tex,close]=match;
      if(({'\\[':'\\]','\\(':'\\)'})[open]!==close&&open!==close)continue;
      if(at<match.index)runs.push({text:text.slice(at,match.index)});
      runs.push({tex,block:open==='$$'||open==='\\[',formula:true});
      at=match.index+match[0].length
    }
    if(!at)return block;
    if(at<text.length)runs.push({text:text.slice(at)});
    return {...block,runs}
  }
  // Keep the original verification plan, addresses, source and import data.
  // Only comment layout needs a second pass for notebook TeX paragraphs.
  window.adaPublicationView = async (raw,ancestors)=>{
    const displays=publicationDisplays(raw);
    const read=await editionReader();
    const model=await read(raw,ancestors);
    let blocks=model.blocks;
    if(raw.includes('// @latex ')&&window.adaPreviewManuscript)try{
      const preview=window.adaPreviewManuscript(raw);
      if(preview!==raw){
        const display=await read(preview,ancestors);
        if(display.rows.length===model.rows.length&&display.rows.every((r,i)=>{
          const original=model.rows[i];
          return r.num===original.num&&r.cmd===original.cmd&&r.stamp===original.stamp&&
            (r.line===original.line||original.line.startsWith('// @latex ')&&r.line.startsWith('\t'))
        }))blocks=display.blocks
      }
    }catch{/* Keep the verified edition readable even with malformed TeX. */}
    let inherited;
    try{inherited=await inheritedPresentation(raw,model,displays)}catch{/* Keep original citations if metadata is unavailable. */}
    return {...model,...inherited,blocks:blocks.map(previewBlock)}
  };

  // Other views of this same publication can reuse the formatted runs
  // without duplicating the reader's anchors or linking out of the view.
  const entryViews=new WeakMap();
  window.adaPublicationEntry=(item,stamp,source)=>entryViews.get(item)?.(stamp,source);
  window.showPublication = (item,model)=>{
    const {external={},blocks}=model,cover=item.cover||model.cover;
    const claims=new Set(model.verification.claims.map(c=>c.stamp));
    const structure=structureIndex(model,item.structureLines,item.saturationVersion===60);
    const {sections,sectionCount,entries,target,steps,anchors,excerpts,redirects,leo}=indexManuscript(model,claims,structure,item.raw);
    function sourceExcerpt(text,lines,first){
      if(!excerpts.size)return {text,lines};
      const shown=[],grades=[];
      for(const [i,original] of text.split('\n').entries()){
        const line=excerpts.has(first+i)?excerpts.get(first+i):original;
        if(line===null)continue;
        shown.push(line);if(lines)grades.push(lines[i])
      }
      return {text:shown.join('\n'),lines:lines&&grades}
    }
    const source=$('.pub-source');
    if(source&&(structure.lines||excerpts.size)){
      const details=source.closest('details');
      const annotate=()=>{
        if(details&&!details.open)return;
        details?.removeEventListener('toggle',annotate);
        const from=model.rows.findIndex(r=>r.line.trim());
        let end=model.rows.length;
        while(end&&!model.rows[end-1].line.trim())end--;
        if(from<0)return;
        const text=excerpts.size?model.rows.slice(from,end).map(r=>r.line).join('\n'):source.textContent;
        const body=sourceExcerpt(text,structure.lines?.slice(from,end),from);
        source.textContent=body.text;
        if(excerpts.size&&details?.querySelector('summary'))details.querySelector('summary').textContent='View source';
        markSource(source,body.lines)
      };
      if(details&&!details.open)details.addEventListener('toggle',annotate);
      else annotate()
    }
    const article=$('#article'),outline=$('#theory-contents'),status=$('#reading-status');
    const renderedMath=new Map(),lookup=new Map(entries.map(e=>[e.id,e]));
    function math(tex,display=false){
      const key=Number(display)+tex;
      if(renderedMath.has(key))return renderedMath.get(key);
      let markup;
      try{markup='<span class="'+(display?'display':'formula')+'">'+adaFormula(tex).outerHTML+'</span>'}
      catch{markup='<code class="unrendered">'+esc(tex)+'</code>'}
      if(renderedMath.size<2000)renderedMath.set(key,markup);
      return markup
    }
    function reference(link){
      if(target.has(link))return '#'+target.get(link);
      const other=external[link];
      if(other?.id)return authorLink(other.id,other.stamp);
      return ''
    }
    const fit=leo?'<ada-leo-fit hidden></ada-leo-fit>':'';
    const paragraphTag=b=>(b.firstIndent?'<p class="firstIndent">':'<p>')+fit;
    function prose(runs,interactive=true,proof=false){
      if(interactive&&item.extends?.length&&runs[0]?.text?.startsWith('Extends [')){
        const tag=/^Extends \[([\w-]{1,128})\] (all|\d+\.\d+) · (.+)$/.exec(plain(runs));
        if(tag&&item.extends.includes(tag[1])){
          const stamp=tag[2]==='all'?'':tag[2];
          return 'Extends <a class="extensionSource" href="'+esc(authorLink(tag[1],stamp))+'">'+
            esc(tag[3])+(stamp?' · Theorem '+esc(stamp):'')+'</a>'
        }
      }
      let text='',link='',colon;
      for (let i=0;i<runs.length;i++){
        const r=runs[i];
        if(r.colon!==colon){
          if(link){text+='</a>';link=''}
          if(colon)text+='</ada-colon>';
          if(r.colon)text+='<ada-colon>';
          colon=r.colon
        }
        const href=interactive&&r.link?reference(r.link):'';
        if(link!==href){
          if(link)text+='</a>';
          if(href)text+='<a class="localref" href="'+esc(href)+'">';
          link=href
        }
        if(interactive&&r.dest&&steps.has(target.get(r.dest)))text+='<span class="step" id="'+esc(target.get(r.dest))+'"></span>';
        if(leo&&r.leoStart){
          text+='<span class="leoProofOpening"><i>Proof.</i> <span class="leoProofStart" aria-hidden="true">■</span></span>'
        }else if(leo&&r.leoShift){
          text+=r.leoShift==='open'
            ?'<span class="leoShift" role="img" aria-label="Start of subargument">▪</span>'
            :'<span class="leoShift" role="img" aria-label="End of subargument">▫</span>'
        }else if(typeof r.tex==='string'){
          let tex=r.tex;
          const tail=r.block&&runs[i+1]?.text?.match(/^[,.:;?!]+$/)?.[0];
          if(tail){tex+=tail;i++}
          text+=math(tex,r.block);
        }else if(leo&&proof&&r.text&&(r.stepMark||r.link&&steps.has(target.get(r.link)))&&
            /^\(?(?:Assumption|Conclusion) \d+(?:#\d+)?\)?$/.test(r.text)){
          // Match only numbered manuscript marks and resolved local links.
          text+=esc(r.text).replace(/(?:Assumption|Conclusion) \d+(?:#\d+)?/,caption=>
            '<abbr data-leo-step="'+caption+'">'+caption+'</abbr>')
        }else if(r.text)text+=esc(r.text);
        else if(r.quad)text+=' ';
        else if(r.qed)text+=' ∎';
      }
      return text+(link?'</a>':'')+(colon?'</ada-colon>':'')
    }
    entryViews.set(item,(stamp,source)=>{
      const entry=lookup.get('item-'+stamp);
      if(!entry||entry.source.split('\n',1)[0].trim()!==source?.trim())return;
      return {
        statement:prose(entry.originalBody||entry.body,false),
        proof:entry.completeProof.length?()=>entry.completeProof.map((b,i,all)=>
          proofParagraph(entry,b,[b],i===all.length-1,false)).join(''):null
      };
    });
    // Decorate just the outer close, after splitting Fitch sentences. Never
    // edit the shared typesetting runs or the downloadable manuscript.
    function proofProse(e,runs,last,interactive=true){
      const badge=interactive&&last&&generated.has(e.stamp);
      if(!badge&&(!leo||!last))return prose(runs,interactive,true);
      const tail=runs.at(-1),qed=tail?.text?.match(/\bQED\.?\s*$/i);
      let body,mark;
      if(qed){
        body=prose([...runs.slice(0,-1),{...tail,text:tail.text.slice(0,qed.index)}],interactive,true);
        mark=esc(qed[0].trim())
      }else if(tail?.qed||tail?.tex==='\\square'){
        body=prose(runs.slice(0,-1),interactive,true);
        mark=prose([tail],interactive,true)
      }else{
        // A compact automatic proof can have an implicit closing step.
        if(!badge)return prose(runs,interactive,true);
        body=prose(runs,interactive,true)+' ';
        mark='QED'
      }
      let certificate='';
      if(badge){
        const seal=window.ADAStructure.badge(credited(e,e.proofValue),'Proof');
        certificate='<button type="button" class="structureBadge adaQedBadge" data-structure="'+seal.dataset.structure+
          '" data-saturation-badge="'+seal.dataset.saturationBadge+'"></button>'
      }
      if(leo)return body+'<span class="adaProofEnd leoProofEnd">'+certificate+
        '<span class="leoSquare" role="img" aria-label="End of proof">□</span></span>';
      return body+'<span class="adaProofEnd">'+mark+certificate+'</span>'
    }
    // The opening square belongs to the proof, before any step badge.
    function proofStep(e,runs,value,last){
      const badge=structureBadge(value,'Step');
      if(badge&&runs[0]?.leoStart)return prose([runs[0]])+badge+proofProse(e,runs.slice(1),last);
      return badge+proofProse(e,runs,last)
    }
    function shiftedDepth(depth,shift){
      return shift==='open'?depth+1:Math.max(0,depth-1)
    }
    // Keep one paragraph per manuscript row. Split only its displayed
    // lines, preserving the addresses, step badges and outer proof end.
    function proofParagraph(e,block,parts,last,interactive=true,depth=block.proofDepth){
      const render=(items,end)=>items.map(({runs,value},i)=>{
        const final=end&&i===items.length-1;
        return interactive?proofStep(e,runs,value,final):proofProse(e,runs,final,false)
      }).join('');
      if(!leo||!Number.isInteger(depth)||!depth&&!parts.some(p=>p.runs.some(r=>
        r.leoShift||r.break||r.text?.includes('\u200a'))))
        return paragraphTag(block)+render(parts,last)+'</p>';
      const lines=[];
      let line=[],ink=false;
      function wrap(){
        // A row destination, a soft break and a shift may all occur at
        // the same position. They still start only one new line.
        if(!ink)return;
        lines.push({depth,line});
        line=[];ink=false
      }
      for(const part of parts){
        let fragment,value=part.value;
        function append(run){
          if(!fragment){
            fragment={runs:[],value};
            line.push(fragment);value=undefined
          }
          fragment.runs.push(run);
          if(run.leoStart||run.leoShift||run.tex||run.text?.trim()||run.qed)ink=true
        }
        for(const run of part.runs){
          if(run.leoShift||run.break){
            wrap();fragment=undefined;
            if(run.break)continue;
            depth=shiftedDepth(depth,run.leoShift)
          }
          if(run.text?.includes('\u200a')){
            for(const [j,text] of run.text.split('\u200a').entries()){
              if(j){wrap();fragment=undefined}
              if(text)append({...run,text})
            }
          }else append(run)
        }
      }
      if(!ink&&lines.length)lines.at(-1).line.push(...line);
      else lines.push({depth,line});
      return '<p class="leoProofLayout'+(block.firstIndent?' firstIndent':'')+'">'+
        lines.map(({depth,line},i)=>'<span class="leoProofLine" style="--proof-depth:'+depth+'">'+
          fit+render(line,last&&i===lines.length-1)+'</span>').join('')+'</p>'
    }
    const subhead = runs => prose(runs).replace(/:\s*$/,'');
    const citation = e => '<a class="citation" href="#'+esc(e.id)+'"><span>'+esc(label(e))+'</span> '+esc(e.title)+'</a>';
    function credited(e,grade){
      return (grade??'')+(!e.definition&&generated.has(e.stamp)?'A':'')
    }
    function statement(e){
      const id=esc(e.id),title=esc(label(e));
      const control = (kind,caption,symbol) => {
        const saved=kind==='proof'&&results.confirmed.has(e.stamp);
        const detail=saved?'Saved confirmation. '+results.source:'';
        return '<button data-tool="'+kind+'" aria-controls="extra-'+id+'" aria-expanded="false"'+
          (symbol?' class="square" title="'+caption+'" aria-label="'+caption+' for '+title+'"':'')+
          (saved?' class="checked" title="'+esc(detail)+'" aria-description="'+esc(detail)+'"':'')+
          '>'+icon(symbol||'right',16)+(symbol?'':caption)+(saved?icon('check',15):'')+'</button>'
      };
      return '<article id="'+id+'" data-entry="'+esc(e.stamp)+'" class="entry '+esc(e.kind.toLowerCase().replace(/[^a-z-]/g,''))+'">'+
        '<div class="entryHeader"><span class="entryLabel"><a class="tag" href="#'+id+'">'+title+'</a>'+
        structureBadge(credited(e,e.value),e.completeProof.length?e.kind+' and proof':e.kind)+'</span><div class="entryTools">'+
        control('code','Show ADA source','code')+
        '<button data-tool="copy" class="square" title="Copy link" aria-label="Copy link to '+title+'">'+icon('link',17)+'</button>'+
        '<a class="square" target="_blank" rel="noopener" href="editor/index.html?publication='+encodeURIComponent(item.id)+'&amp;item='+encodeURIComponent(e.stamp)+'" aria-label="Open '+title+' in editor" title="Open in editor">'+icon('out',17)+'</a></div></div>'+
        (e.title?'<h4>'+esc(e.title[0].toUpperCase()+e.title.slice(1))+'</h4>':'')+
        '<div class="math readingText">'+fit+(e.statementValue!==e.value?structureBadge(e.statementValue,'Statement'):'')+
        prose(e.body)+'</div><div class="entryFoot">'+
        (e.proof.length?'<span class="proofControl">'+control('proof','Proof')+structureBadge(credited(e,e.proofValue),'Proof')+
          '</span>'+control('fitch','Fitch'):'')+(e.notes.length?control('notes','Notation guide'):'')+
        (e.cited.size?control('cites','Cited by '+e.cited.size):'')+
        (e.kind==='Conjecture'?'<span>'+icon('clock',14)+' Open conjecture</span>':'')+
        '</div><div id="extra-'+id+'" class="drawer" hidden></div></article>'
    }
    let commands;
    function proofCommands(){
      if(!commands){
        const {numbers,lines}=model.verification;
        commands=new Map();
        numbers.forEach((n,i)=>commands.set(n,lines[i]))
      }
      return commands
    }
    // Use the saved addresses, including for a step inside a subproof.
    // The card must never duplicate an anchor or resolve a parent's local
    // references against the theory being read.
    const inheritedPreviews=new Map();
    function referenceContent(anchor){
      const key=anchor.hash.slice(1);
      if(!key)return;
      const entry=e=>e&&{title:label(e),name:e.title,runs:e.body};
      if(anchor.getAttribute('href').startsWith('#')){
        if(lookup.has(key))return entry(lookup.get(key));
        const owner=steps.get(key);
        if(!owner)return;
        const address=key.slice(5);
        const line=fitchLines(owner,proofCommands()).find(l=>l.id===address||l.runs.some(r=>r.dest===address));
        if(line)return {title:line.number,runs:line.runs,origin:label(owner)};
        return
      }
      const id=new URL(anchor.href).searchParams.get('id');
      const parent=model.verification.imports?.find(p=>p.publicationId===id);
      if(!id||!parent?.source||parent.python||!key.startsWith('item-'))return;
      // Typeset the embedded edition on first use. Never fetch a newer one.
      if(!inheritedPreviews.has(id)){
        const displays=model.importDisplays?.get(id);
        const raw=displays?'// @displays v1 '+JSON.stringify(displays)+'\n'+parent.source:parent.source;
        const pending=editionReader().then(read=>read(raw,[])).then(book=>{
          const indexed=indexManuscript(book,new Set(),structureIndex(book));
          return new Map(indexed.entries.map(e=>[e.id,{...entry(e),origin:parent.title}]))
        }).catch(()=>null);
        inheritedPreviews.set(id,pending)
      }
      return inheritedPreviews.get(id).then(entries=>entries?.get(key))
    }
    let dismissReference;
    function previewReference(event,anchor){
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return false;
      const content=referenceContent(anchor);
      if(!content)return false;
      event.preventDefault();
      dismissReference?.();
      const card=document.createElement('aside'),scope=new AbortController(),{signal}=scope;
      card.id='referencePreview';
      card.setAttribute('role','dialog');
      card.setAttribute('aria-labelledby','referenceTitle');
      card.innerHTML='<div class="referenceHeading"><span id="referenceTitle"></span>'+
        '<a>Open '+icon('arrow',15)+'</a><button type="button" aria-label="Close preview">×</button></div>'+
        '<div class="referenceOrigin"></div><div class="math" aria-live="polite"></div>';
      const link=card.querySelector('a'),body=card.querySelector('.math');
      link.href=anchor.href;
      // Part selectors share the item's destination. Use the displayed
      // selector, which may differ from the stored part number.
      const part=anchor.textContent.match(/#\d+$/)?.[0]||'';
      if(anchor.hash.startsWith('#step-')&&anchor.closest('.fitchProof'))body.classList.add('fitchSentence');
      document.body.append(card);
      const close=(restore=false)=>{
        scope.abort();
        card.remove();
        dismissReference=null;
        if(restore&&anchor.isConnected)anchor.focus({preventScroll:true})
      };
      dismissReference=close;
      const bounds=anchor.getBoundingClientRect(),x=event.detail?event.clientX:bounds.left,
        below=event.detail?event.clientY:bounds.bottom,above=event.detail?event.clientY:bounds.top;
      function render(detail){
        if(signal.aborted)return;
        const title=detail?.title?detail.title+part:anchor.textContent;
        card.querySelector('#referenceTitle').textContent=title+(detail?.name?' · '+detail.name:'');
        card.querySelector('.referenceOrigin').textContent=detail?.origin||'';
        if(detail?.runs)body.innerHTML=prose(detail.runs.map(({dest,link,...run})=>run));
        else body.textContent=detail===null?'Opening reference…':'Open the original item to read it in context.';
        const {width,height}=card.getBoundingClientRect();
        const top=below+10+height<=innerHeight-10?below+10:above-height-10;
        card.style.left=Math.max(10,Math.min(innerWidth-width-10,x-14))+'px';
        card.style.top=Math.max(10,top)+'px'
      }
      if(content.then){render(null);content.then(render)}else render(content);
      if(!event.detail)link.focus({preventScroll:true});
      card.querySelector('button').onclick=()=>close(true);
      link.onclick=e=>{
        if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
          close();
          if(anchor.getAttribute('href')===location.hash){e.preventDefault();navigate()}
        }
      };
      document.addEventListener('pointerdown',e=>{if(!card.contains(e.target))close()},{signal});
      document.addEventListener('keydown',e=>{if(e.key==='Escape')close(true)},{signal});
      for(const event of ['resize','scroll','hashchange'])window.addEventListener(event,()=>close(),{signal});
      return true
    }
    function showFitch(panel,e,lines=fitchLines(e,proofCommands()),first=0,end=lines.length){
      const depth=lines.reduce((d,l)=>Math.max(d,l.depth),1);
      panel.innerHTML='<div class="fitchHead"><strong>Fitch proof</strong>'+
        (results.confirmed.has(e.stamp)?'<span title="'+esc(results.source)+'">'+icon('check',15)+' Confirmed</span>':'')+
        '<button type="button">Expand all</button></div>'+
        '<div class="fitchProof" role="group" aria-label="'+esc('Fitch proof of '+label(e))+'"></div>';
      const tree=panel.querySelector('.fitchProof'),toggle=panel.querySelector('.fitchHead button');
      tree.style.setProperty('--inset','min(24px,'+(26/depth).toFixed(3)+'cqi)');
      const stack=[tree],boxes=[];
      for(let i=first;i<end;i++){
        const line=lines[i],{depth,runs,number,source}=line;
        stack.length=Math.min(stack.length,line.sibling&&depth?depth:depth+1);
        while(stack.length<=depth){
          const scope=document.createElement('div');
          scope.className='fitchScope';stack.at(-1).append(scope);stack.push(scope)
        }
        if(line.heading){
          const heading=document.createElement('h5');
          heading.className='math';heading.innerHTML=subhead(runs);stack.at(-1).append(heading);
          continue
        }
        const box=document.createElement('details'),next=lines[i+1];
        box.className='fitchStep';
        if(line.note)box.classList.add('note');
        if(number&&!/^(?:(?:Assumption|Conclusion|Argument) \d+|Step (?:\d+(?:\.\d+)*|\(\d+\)))$/.test(number))box.classList.add('titled');
        if(line.premise&&(!next?.premise||next.open))box.classList.add('lastPremise');
        const summary=document.createElement('summary');
        summary.innerHTML=icon('right',16)+'<span class="math fitchSentence">'+proofProse(e,runs,i===lines.length-1)+'</span>'+
          '<span class="fitchNumber">'+(number?esc(number):line.note?'Note':'')+structureBadge(line.value,'Step')+'</span>';
        box.append(summary);stack.at(-1).append(box);boxes.push(box);
        box.ontoggle=()=>{
          if(box.open&&!box.querySelector('.fitchDetail')){
            let detail='';
            if(line.start)detail='Closes the subproof begun at <a href="#step-'+esc(line.start.id)+'">'+esc(line.start.number)+'</a>.';
            else if(line.open)detail='Opens a subproof.';
            else if(line.premise)detail='Adds a premise to the current scope.';
            else if(line.rule==='End of proof')detail='Ends the proof of '+esc(label(e))+'.';
            else if(!line.note){
              const refs=runs.filter(r=>r.link&&reference(r.link));
              if(refs.length){
                const groups=[];
                for(const r of refs){
                  if(groups.at(-1)?.[0].link!==r.link)groups.push([]);
                  groups.at(-1).push(r)
                }
                detail='Cites '+groups.map(group=>prose(group)).join(', ')+'.'
              }
            }
            if(line.exits?.length){
              const links=line.exits.map(start=>'<a href="#step-'+esc(start.id)+'">'+esc(start.number)+'</a>');
              detail='Leaves the '+(links.length>1?'subproofs':'subproof')+' begun at '+links.join(', ')+'. '+detail
            }
            const body=document.createElement('div');
            body.className='fitchDetail';
            body.innerHTML='<strong>'+esc(line.rule)+'</strong> '+detail+
              (source?'<details class="fitchSource"><summary>'+icon('right',14)+wordmark+' source</summary><pre>'+esc(source)+'</pre></details>':'');
            box.append(body)
          }
          toggle.textContent=boxes.every(b=>b.open)?'Collapse all':'Expand all'
        }
      }
      toggle.hidden=!boxes.length;
      toggle.onclick=()=>{
        const expand=boxes.some(b=>!b.open);
        for(const box of boxes)box.open=expand
      }
    }
    // An extension can contain an entire earlier proof in a single paragraph.
    // Render a bounded group of sentences at a time, with both views cut
    // at the same step addresses. Keep the full model for references.
    function longProof(panel,e,kind,address){
      // Short proofs keep the original single-page view. For the rest,
      // count the formulas that expand into large KaTeX element trees.
      const minimumRuns=12000,targetFormulas=1350,minimumFormulas=120;
      if(e.proof.reduce((n,b)=>n+b.runs.length,0)<minimumRuns)return false;
      const fitch=kind==='fitch';
      const lines=fitch?fitchLines(e,proofCommands()):e.proof.flatMap(block=>{
        const runs=block.runs.filter(r=>!r.italic||r.text!=='Proof.');
        const parts=block.kind==='proofHeading'?[{runs}]:proofParts(block.row,runs,proofCommands());
        let depth=block.proofDepth;
        return parts.map(p=>{
          const start=depth;
          if(Number.isInteger(depth))for(const run of p.runs)if(run.leoShift)depth=shiftedDepth(depth,run.leoShift);
          return {...p,block,proofDepth:start}
        })
      });
      const starts=[0];
      let size=0,current=address?0:Number(panel.dataset.part||0);
      for(const [i,line] of lines.entries()){
        const weight=line.runs.reduce((n,r)=>n+(r.tex&&!r.stepMark?1:0),0);
        if(weight&&size>minimumFormulas&&size+weight>targetFormulas){starts.push(i);size=0}
        if(address&&line.runs.some(r=>r.dest===address))current=starts.length-1;
        size+=weight
      }
      if(starts.length<2)return false;
      const pane=document.createElement('div');
      function controls(page){
        const bar=document.createElement('div');
        bar.className='fitchHead';
        bar.setAttribute('role','group');
        bar.setAttribute('aria-label','Proof navigation');
        const chooser=document.createElement('select');
        chooser.setAttribute('aria-label','Part of the proof');
        for(const i of starts.keys()){
          const option=document.createElement('option');
          option.textContent='Part '+(i+1)+' of '+starts.length;
          option.selected=i===page;
          chooser.append(option)
        }
        chooser.onchange=()=>paint(chooser.selectedIndex,true);
        function button(text,move){
          const b=document.createElement('button');
          b.type='button';b.textContent=text;
          b.disabled=page+move<0||page+move>=starts.length;
          if(b.disabled)b.style.opacity='.45';
          b.onclick=()=>paint(page+move,true);
          return b
        }
        bar.append(button('Previous',-1),chooser,button('Next',1));
        return bar
      }
      function paint(page,scroll){
        const start=starts[page],end=starts[page+1]??lines.length;
        panel.dataset.part=page;
        pane.replaceChildren();
        const top=controls(page);
        panel.replaceChildren(top,pane,controls(page));
        if(fitch)showFitch(pane,e,lines,start,end);
        else{
          let html='';
          for(let i=start;i<end;){
            const {block,runs,value,proofDepth}=lines[i];
            let next=i+1;
            while(next<end&&lines[next].block===block)next++;
            html+=block.kind==='proofHeading'?'<h5>'+proofStep(e,runs,value,next===lines.length)+'</h5>':
              proofParagraph(e,block,lines.slice(i,next),next===lines.length,true,proofDepth);
            i=next
          }
          pane.innerHTML='<div class="math">'+html+'</div>';
        }
        attachProofBadge(panel,e);
        if(scroll){
          top.querySelector('select').focus({preventScroll:true});
          top.scrollIntoView({block:'center'})
        }
      }
      paint(Math.min(current,starts.length-1),false);
      return true
    }
    function openDrawer(node,kind,force=false,address){
      const e=lookup.get(node.id),panel=node.querySelector('.drawer');
      const open=force||panel.hidden||panel.dataset.kind!==kind;
      panel.hidden=!open;panel.dataset.kind=kind;
      node.querySelectorAll('button[data-tool][aria-expanded]').forEach(b=>b.setAttribute('aria-expanded',String(open&&b.dataset.tool===kind)));
      panel.replaceChildren();
      if(!open)return;
      if((kind==='proof'||kind==='fitch')&&longProof(panel,e,kind,address))return;
      if(kind==='code'){
        const body=sourceExcerpt(e.source,e.sourceLines,e.firstRow);
        const pre=document.createElement('pre');pre.textContent=body.text;markSource(pre,body.lines);panel.append(pre)
      }else if(kind==='fitch'){
        showFitch(panel,e)
      }else if(kind==='proof'){
        panel.innerHTML='<div class="math">'+e.proof.map(({kind,runs,row},i)=>{
          const body=runs.filter(r=>!r.italic||r.text!=='Proof.');
          if(kind==='proofHeading')return '<h5>'+prose(body)+'</h5>';
          const parts=row?.structure?proofParts(row,body,proofCommands()):[{runs:body}];
          return proofParagraph(e,e.proof[i],parts,i===e.proof.length-1)
        }).join('')+'</div>';
      }else if(kind==='cites')panel.innerHTML=Array.from(e.cited,citation).join('');
      else panel.innerHTML='<dl>'+e.notes.map(n=>'<dt>'+esc(n.token)+'</dt><dd>'+esc(n.text||n.explanation||'')+'</dd>').join('')+'</dl>';
      attachProofBadge(panel,e)
    }
    function attachProofBadge(panel,e){
      const badge=panel.querySelector('.adaQedBadge');
      if(badge)window.ADAProofBadge.attach(badge,()=>item.adaStrategies?.[e.stamp]??recovered?.records[e.stamp],()=>({
        label:label(e)+(results.kernel?' · ada.py v'+results.kernel:'')+(e.title?' · '+e.title:''),
        state:results.confirmed.has(e.stamp)?'confirmed':null,
        source:results.source
      }))
    }
    $('#chapter-label').textContent=blocks.find(b=>b.kind==='chapter'&&b.label)?.label||'Theory';
    if(cover?.author){const author=$('#cover-author');author.textContent=cover.author;author.hidden=false}
    const summary=item.summary||cover?.abstract;
    if(summary){
      const abstract=$('.abstract');abstract.hidden=false;
      abstract.innerHTML=summary.split(/(\$[^$\n]+\$)/g).map((s,i)=>i%2?math(s.slice(1,-1)):brandedText(s)).join('')
    }
    status.classList.add('edition-counts');
    status.dataset.sections=sectionCount||sections.length;
    const readResults=()=>window.adaEditionStats.reader(status,item.proofStats,model.counts,item.kernel);
    let results=readResults();
    // The publication service supplies local source stamps. Older responses
    // marked only entire editions, so only those can use the full stamp list.
    // Keep legacy records local to this rendering. Never modify the
    // publication, exported source, checker verdicts or editor state.
    let recovered;
    const credits=()=>new Set(recovered?.stamps.length?recovered.stamps:
      Array.isArray(item.adaProofs)?item.adaProofs:item.adaGenerated===true?results.confirmed:[]);
    let generated=credits();
    if(!sections.length){
      article.textContent='This edition has no formatted entries yet.';$('#original-file').open=true;return
    }
    const counts=new Map();
    for(const e of entries)counts.set(e.kind,(counts.get(e.kind)||0)+1);
    const axioms=entries.filter(e=>e.axiom);
    const proofFilters=[
      {key:'unbadged',label:'proof without [ADA] credit',detail:'without [ADA] credit',matches:e=>!generated.has(e.stamp)},
      {key:'unsaturated',label:'non-saturated proof',detail:'with unsaturated deductions',matches:e=>structure.unsaturated.has(e.stamp)}
    ];
    outline.innerHTML='<div class="sideTitle">Contents</div>'+
      '<div id="axiom-contents" hidden><a href="#axioms">Axioms and axiom-definitions</a></div>'+sections.map(s=>
      '<div class="sideGroup"><a href="#'+s.id+'">'+esc(s.title)+'</a><div class="subnav">'+s.sub.map(p=>
      '<a href="#'+p.id+'">'+esc(p.title)+'</a>').join('')+'</div></div>').join('');
    $('#reading-tools').innerHTML='<div class="tools">'+searchbox('Search this theory','inbook')+
      '<select id="typeFilter" aria-label="Filter entries by type"><option value="">All entries</option>'+
      [...counts.keys()].sort().map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join('')+'</select>'+
      '<button type="button" id="axioms-first" role="switch" aria-checked="false" aria-controls="article" '+
      'title="Show all axioms and axiom-definitions at the start of this theory"><span></span>Axioms first</button>'+
      '<button type="button" id="hide-certificates" role="switch" aria-checked="false"><span></span>Hide certificates</button>'+
      '<div class="proofNavigation" role="group" aria-label="Find confirmed proofs">'+
      proofFilters.map(({key,label})=>'<button type="button" class="nextProof" id="next-'+key+'-proof" hidden>Next '+
        label+' <span></span>'+icon('arrow',15)+'</button>').join('')+'</div></div>';
    const input=$('#inbook'),kind=$('#typeFilter'),clear=$('.tools .clear');
    // A reading aid only. Use the original typeset runs and link to the
    // canonical entry so source addresses, citations and proof counts stay unique.
    window.ADAProofBadge.visibility($('#hide-certificates'));
    const axiomSwitch=$('#axioms-first'),axiomLink=$('#axiom-contents');
    axiomSwitch.hidden=!axioms.length;
    let axiomsFirst=false,previousHash='';
    function axiomOverview(){
      return '<section id="axioms" aria-labelledby="axioms-title"><div class="secHead">'+
        '<h2 id="axioms-title">Axioms and axiom-definitions</h2></div>'+
        axioms.map(e=>'<div data-axiom="'+esc(e.stamp)+'">'+
          '<a class="axiomRef" href="#'+esc(e.id)+'" title="View in context">'+
          '<span class="tag">'+esc(label(e))+'</span>'+(e.title?'<span>'+esc(e.title)+'</span>':'')+
          icon('arrow',15)+'</a>'+structureBadge(e.value,e.kind)+'<div class="math readingText">'+fit+prose(e.body)+'</div></div>').join('')+
        '</section>'
    }
    function setAxioms(on){
      axiomsFirst=on;
      axiomSwitch.setAttribute('aria-checked',String(on));
      axiomLink.hidden=!on;
      if(!on)document.getElementById('axioms')?.remove();
      else if(active===sections[0]&&!document.getElementById('axioms'))
        article.insertAdjacentHTML('afterbegin',axiomOverview())
    }
    axiomSwitch.onclick=()=>{
      if(!axiomsFirst){
        previousHash=location.hash;
        history.pushState(history.state,'','#axioms');
        navigate()
      }else{
        setAxioms(false);
        if(location.hash==='#axioms'){
          const url=new URL(location.href);url.hash=previousHash;
          history.replaceState(history.state,'',url.href);
          navigate(false)
        }
      }
    };
    // Only confirmed, local proof paragraphs qualify. The manuscript inventory
    // excludes imports even if their visible numbers happen to match.
    const candidates=entries.filter(e=>e.completeProof.length&&claims.has(e.stamp));
    let localProofs=candidates.filter(e=>results.confirmed.has(e.stamp));
    let proved=new Set(localProofs.map(e=>e.stamp));
    const subsections=sections.flatMap(s=>s.sub),subLinks=outline.querySelectorAll('.subnav a');
    function updateSubsectionBadges(){
      subsections.forEach(({id,stats},i)=>{
        const all=stats?.claims.length&&stats.claims.every(s=>proved.has(s)&&generated.has(s));
        for(const title of [subLinks[i],document.getElementById(id)?.querySelector('h3')]){
          if(!title)continue;
          const base=window.ADAStructure.combineBadges(stats?.grades||[])??'';
          const mark=base+(all?'A':'');
          const existing=title.querySelector('.structureBadge');
          if(existing&&existing.dataset.saturationBadge===mark)continue;
          existing?.remove();
          const link=window.ADAStructure.badge(mark,'Subsection');
          if(!link)continue;
          const insideLink=title.matches('a');
          const seal=insideLink?document.createElement('span'):link;
          if(insideLink){
            seal.className=link.className;
            seal.title=link.title;
            Object.assign(seal.dataset,link.dataset);
            seal.setAttribute('role','img');
            seal.setAttribute('aria-label',seal.title)
          }
          title.append(seal);
        }
      })
    }
    function refreshEntryBadges(){
      for(const node of article.querySelectorAll('.entry[data-entry]')){
        const e=lookup.get(node.id);
        if(!e?.completeProof.length)continue;
        for(const [holder,value,scope] of [
            [node.querySelector('.entryLabel'),e.value,e.kind+' and proof'],
            [node.querySelector('.proofControl'),e.proofValue,'Proof']]){
          if(!holder)continue;
          holder.querySelector('.structureBadge')?.remove();
          holder.insertAdjacentHTML('beforeend',structureBadge(credited(e,value),scope))
        }
      }
    }
    function updateProofCount(){
      for(const {key,label,detail,matches} of proofFilters){
        const button=$('#next-'+key+'-proof'),targets=localProofs.filter(e=>e.proof.length&&matches(e)),n=targets.length;
        button.hidden=!n;
        button.querySelector('span').textContent=n;
        button.title=n+' confirmed proof'+(n===1?'':'s')+' '+detail+' in this theory.';
        button.setAttribute('aria-label','Next '+label+', '+n+' in this theory');
        button.onclick=()=>nextProof(targets)
      }
    }
    updateProofCount();
    function nextProof(targets){
      const hash=location.hash.slice(1),current=lookup.get(hash)||steps.get(hash),section=anchors.get(hash);
      const next=targets.find(e=>current?e.position>current.position:
        !section||anchors.get(e.id).index>=section.index)||targets[0];
      if(!next)return;
      if(hash!==next.id)history.pushState(history.state,'','#'+next.id);
      navigate();
      openDrawer(document.getElementById(next.id),'proof',true)
    }
    let active;
    function render(s){
      if(active===s)return;
      active=s;
      $$('#theory-contents .sideGroup').forEach((node,i)=>{
        node.classList.toggle('active',i===s.index);
        if(i===s.index)node.firstChild.setAttribute('aria-current','location');
        else node.firstChild.removeAttribute('aria-current')
      });
      const turn=(dir)=>{
        const neighbor=sections[s.index+dir];
        if(!neighbor)return '<span></span>';
        return '<a class="turn '+(dir>0?'next':'prev')+'" href="#'+neighbor.id+'"><span>'+
          (dir>0?'Next section '+icon('arrow',15):icon('back',15)+' Previous section')+'</span><strong>'+esc(neighbor.title)+'</strong></a>'
      };
      article.innerHTML=(axiomsFirst&&s===sections[0]?axiomOverview():'')+
        '<div id="'+s.id+'" class="secHead">'+(s.title!=='Overview'?'<h2>'+(s.runs.length?subhead(s.runs):esc(s.title))+'</h2>':'')+'</div>'+
        s.parts.map(p=>p.entry?statement(p.entry):p.kind==='subsection'?'<div class="subsection" id="'+p.id+'"><h3>'+subhead(p.runs)+'</h3></div>':
          '<div class="math commentary">'+paragraphTag(p)+structureBadge(p.value,'Line')+prose(p.runs)+'</p></div>').join('')+
        (sections.length>1?'<div class="turns">'+turn(-1)+turn(1)+'</div>':'')+
        '<a href="#overview" class="returnTop">'+icon('up',16)+' Back to overview</a>';
      updateSubsectionBadges();
    }
    function navigate(scroll=true){
      const key=location.hash.slice(1),hash=redirects.get(key)||key,s=anchors.get(hash)||sections[0];
      if(hash==='axioms'&&axioms.length)setAxioms(true);
      input.value=kind.value='';clear.hidden=true;$('.tools kbd').hidden=false;
      render(s);
      $('.entry.selected')?.classList.remove('selected');
      if(steps.has(hash)&&!document.getElementById(hash)){
        const node=document.getElementById(steps.get(hash).id);
        const view=node.querySelector('.drawer[data-kind="fitch"]:not([hidden])')?'fitch':'proof';
        openDrawer(node,view,true,hash.slice(5))
      }
      const goal=document.getElementById(hash);
      goal?.closest('.entry')?.classList.add('selected');
      if(scroll||goal)requestAnimationFrame(()=>goal&&hash!=='overview'?goal.scrollIntoView({block:'start'}):window.scrollTo(0,0));
    }
    function filter(){
      const query=fold(input.value.trim());
      clear.hidden=!query;$('.tools kbd').hidden=!!query;
      if(!query&&!kind.value){navigate(false);return}
      const hits=entries.filter(e=>(!kind.value||e.kind===kind.value)&&e.search.includes(query));
      active=null;
      article.innerHTML='<p class="message" role="status">'+hits.length+(hits.length===1?' entry':' entries')+'</p>'+
        hits.map(e=>'<a class="hit" href="#'+esc(e.id)+'"><span class="tag">'+esc(label(e))+'</span><strong>'+esc(e.title||plain(e.body).slice(0,145))+'</strong></a>').join('')
    }
    input.oninput=kind.onchange=filter;
    clear.onclick=()=>{navigate(false);input.focus()};
    hotkeys(input,()=>navigate(false));
    input.onkeydown=e=>{if(e.key==='Enter')$('#article .hit')?.click()};
    content.addEventListener('click',async event=>{
      const citation=event.target.closest('a.localref,.fitchDetail a[href^="#step-"]');
      if(citation&&previewReference(event,citation))return;
      const control=event.target.closest('[data-tool]'),a=event.target.closest('a[href^="#"]');
      if(a&&a.hash===location.hash&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();navigate();return}
      if(!control)return;
      const node=control.closest('.entry'),op=control.dataset.tool;
      if(op!=='copy')return openDrawer(node,op);
      const url=new URL(location.href);url.hash=node.id;
      try{await navigator.clipboard.writeText(url.href);control.innerHTML=icon('check',17);setTimeout(()=>control.innerHTML=icon('link',17),1500)}
      catch{window.prompt('Copy this link',url.href)}
    });
    window.addEventListener('hashchange',()=>navigate());navigate(false);
    // A saved proof can earn credit in another tab without changing a single
    // line. Keep the active section, search and expanded deductions in place.
    function refreshCredits(rechecked=false){
      const before=generated;
      generated=credits();
      refreshEntryBadges();
      updateProofCount();
      updateSubsectionBadges();
      for(const panel of article.querySelectorAll('.drawer:not([hidden])')){
        const kind=panel.dataset.kind;
        if(kind!=='proof'&&kind!=='fitch')continue;
        const node=panel.closest('.entry'),stamp=node.dataset.entry;
        if(before.has(stamp)===generated.has(stamp)&&!(rechecked&&kind==='fitch'))continue;
        const expanded=Array.from(panel.querySelectorAll('.fitchStep'),step=>step.open);
        openDrawer(node,kind,true);
        panel.querySelectorAll('.fitchStep').forEach((step,i)=>step.open=expanded[i])
      }
    }
    const recover=()=>recoverOrigins(item,results.confirmed,article,records=>{
      recovered=records;
      if(records.stamps.length)refreshCredits();
    });
    let stopRecovery=recover();
    return ()=>{
      stopRecovery?.();
      recovered=undefined;
      // An in-place update may have changed the verification certificate
      // without changing the manuscript or its generation credits.
      const next=readResults();
      const changed=next.source!==results.source||next.confirmed.size!==results.confirmed.size||
        [...next.confirmed].some(stamp=>!results.confirmed.has(stamp));
      if(changed){
        results=next;
        localProofs=candidates.filter(e=>results.confirmed.has(e.stamp));
        proved=new Set(localProofs.map(e=>e.stamp));
        document.querySelector('#adaProofDetails .adaProofDismiss')?.click();
        for(const button of article.querySelectorAll('[data-tool="proof"]')){
          const saved=results.confirmed.has(button.closest('.entry').dataset.entry);
          if(saved!==button.classList.contains('checked')){
            button.classList.toggle('checked',saved);
            button.innerHTML=icon('right',16)+'Proof'+(saved?icon('check',15):'')
          }
          if(saved){
            button.title='Saved confirmation. '+results.source;
            button.setAttribute('aria-description',button.title)
          }else{
            button.removeAttribute('title');
            button.removeAttribute('aria-description')
          }
        }
      }
      refreshCredits(changed);
      stopRecovery=recover();
    };
  };
})();
