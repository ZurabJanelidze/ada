/* The catalogue receives summaries. Only the immutable edition detail
   includes the source stamps for its individual proof confirmations. */
(() => {
  'use strict';
  const term=(n,name)=>n+' '+name+(n===1?'':'s');
  const total=n=>Number.isSafeInteger(n)&&n>=0;
  const hasCounts=data=>total(data?.axioms)&&total(data?.theorems);
  const numbers=new Intl.NumberFormat('en-GB');
  const format=n=>total(n)?numbers.format(n):'—';
  const formulatorTitle='The first number counts new formulators from declarations, axioms, axiom-definitions and other steps. The second counts formulators introduced by theorem-definitions.';
  const hasFormulators=data=>total(data?.formulators)&&total(data?.theoremFormulators);
  const formulators=data=>hasFormulators(data)
    ?format(data.formulators)+'+'+format(data.theoremFormulators):'—';
  // A certificate describes the check performed for this edition. A later
  // checker build cannot change its recorded version or proof identities.
  const kernelOf=data=>data?.kernel===undefined?'53':data.kernel;
  function description(data,pinned){
    const kernel=kernelOf(data);
    if(!hasCounts(data)||!total(data.confirmed)||data.confirmed>data.theorems||
       !['53','54','55','57','58','59','60'].includes(kernel)||(pinned!==undefined&&pinned!==kernel))return '';
    const version=typeof data.version==='string'&&/^[a-f0-9]{64}$/.test(data.version)
      ?' Checker '+data.version+'.':'';
    const details=' Checked with ada.py v'+kernel+'.'+version;
    if(data.provenance==='publisher')
      return 'The author’s browser reported these ADA checker results at publication.'+details;
    if(data.provenance==='library')
      return 'Mathematical Theory Lab [ADA] independently rechecked this edition offline.'+details;
    return ''
  }
  function describe(box,data,source,counts,kernel){
    const parts=[];
    function add(text,detail){
      const span=document.createElement('span');
      span.textContent=text;
      if(detail){
        span.title=detail;
        span.setAttribute('aria-description',detail)
      }
      parts.push(span);
      return span
    }
    if(box.dataset.sections)add(term(+box.dataset.sections,'section'));
    const vocabulary=hasFormulators(data)?data:counts;
    if(source||!hasCounts(counts))counts=data;
    if(hasCounts(counts)){
      add(formulators(vocabulary)+' formulators',formulatorTitle);
      add(term(counts.axioms,'axiom'),'Includes axiom-definitions.');
      add(term(counts.theorems,'theorem'),'Includes lemmas, propositions, corollaries and theorem-definitions.')
    }
    if(source){
      const badge=add(term(data.confirmed,'confirmed proof'),source);
      badge.className='confirmed-count';
      badge.setAttribute('role','img');
      badge.setAttribute('aria-label',badge.textContent);
      if(kernel)add('ada.py v'+kernel,source).className='edition-kernel'
    }else add('Proof results unavailable','No saved proof results are available for this edition.');
    box.replaceChildren(...parts)
  }
  // Count each current edition once. The catalogue already excludes older
  // versions and the per-edition counts exclude inherited declarations.
  function totals(host,books){
    const authors=new Set(books.map(t=>t.author?.trim().toLowerCase()).filter(Boolean));
    function sum(read){
      let result=0;
      for(const book of books){
        const n=read(book);
        if(!total(n))return null;
        result+=n
      }
      return result
    }
    const vocabulary=formulators({
      formulators:sum(t=>t.proofStats?.formulators),
      theoremFormulators:sum(t=>t.proofStats?.theoremFormulators)
    });
    const axioms=sum(t=>t.proofStats?.axioms);
    const theorems=sum(t=>t.proofStats?.theorems);
    const proofs=sum(t=>description(t.proofStats)?t.proofStats.confirmed:null);
    const deductions=sum(t=>t.deductions);
    const values=[format(authors.size),format(books.length),vocabulary,format(axioms),
      theorems===proofs?format(theorems):format(theorems)+' / '+format(proofs),format(deductions)];
    const fields=host.querySelectorAll('dd');
    fields.forEach((field,i)=>{
      field.textContent=values[i];
      if(values[i].includes('—'))field.setAttribute('aria-label',values[i].replace('—','unavailable'));
      else field.removeAttribute('aria-label')
    });
    host.hidden=false
  }
  function cards(host,books=[]){
    const byId=new Map(books.map(book=>[book.slug,book.proofStats]));
    for(const box of host.querySelectorAll('[data-edition]')){
      const data=byId.get(box.dataset.edition);
      describe(box,data,description(data))
    }
  }
  function reader(box,data,counts,pinned){
    // Never infer proof identities from a displayed number, a total, or a
    // different edition. A partial or malformed report has no usable badges.
    const source=description(data,pinned),stamps=data?.stamps;
    if(source&&Array.isArray(stamps)&&stamps.length===data.confirmed&&
       stamps.every(s=>typeof s==='string'&&/^\d+(?:\.\d+)+$/.test(s))){
      const confirmed=new Set(stamps);
      if(confirmed.size===data.confirmed){
        const kernel=kernelOf(data);
        describe(box,data,source,counts,kernel);
        return {confirmed,source,kernel}
      }
    }
    describe(box,data,'',counts);
    return {confirmed:new Set(),source:''}
  }
  window.adaEditionStats={cards,reader,totals,formulators,formulatorTitle}
})();

// A publication's generation record is independent of its checker verdict.
(() => {
  'use strict';
  if (typeof document==='undefined'||!document.currentScript?.src) return;
  const guide=new URL('../strategies/',document.currentScript.src);
  if(guide.protocol==='file:')guide.pathname+='index.html';
  const label='[ADA] generated every proof in this published edition. Open the proof search strategies guide.';
  window.adaProofBadge=edition=>{
    if(!edition?.id||edition.adaGenerated!==true)return null;
    const link=document.createElement('a');
    link.className='adaProofBadge';
    link.href=guide.href;
    link.target='_blank';
    link.rel='noopener';
    link.title=label;
    link.setAttribute('aria-label',label);
    return link;
  };
})();
