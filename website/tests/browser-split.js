// Run with tests/browser.py --split. Exercise a complete, private review
// against the real Worker, strict Python checker and a disposable database.
const q=selector=>document.querySelector(selector);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const {api}=window.ADACloud;
const step=Number(window.name||0);
window.name=String(step+1);
if(step===0){
  await until(()=>q('.cloud-form'));
  await api('register','POST',{username:'split_author',password:'test splitting theories'});
  for(const name of ['reader-model','checker-version','contexts','split-check'])await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='assets/'+name+'.js';script.onload=resolve;script.onerror=reject;document.head.append(script);
  });
  const publish=async(title,source,imports=[])=>{
    const raw=(imports.length?'// @imports '+JSON.stringify(imports)+'\n':'')+
      '// @cover v1 '+JSON.stringify({title,author:'Test author',address:'Stellenbosch',msc:'03C10'})+'\n'+source;
    const {draft}=await api('drafts','POST',{title,raw});
    const checked=await checkSplitEdition({raw,title,kernel:'60',ancestors:imports.map(o=>o.publicationId)});
    const {publication}=await api('publications','POST',{draftId:draft.id,revision:1,summary:title,...checked});
    return {title,source,alias:title,filename:title+'.ada',inherited:true,publicationId:publication.id,parents:imports.map(o=>o.alias)};
  };
  const base=await publish('Base',[
    'Theory 1 (Base).','# Section (Assumptions):','Formulators 1.1. P(), Q(), a.',
    'Axiom 1.2. P(a).','Axiom 1.3 (lifting). For any x, if P(x) then Q(x).',
    '# Section (Consequences):','Theorem 1.4 (image). Q(a).','Conclude by lifting with a: Q(a). QED.'
  ].join('\n'));
  const child=await publish('Child','Theory 2 (Child).\nTheorem 2.1 (result). Q(a).\nConclude as in Base.image. QED.',[base]);
  await publish('Top','Theory 3 (Top).\nTheorem 3.1. Q(a).\nConclude as in Child.result. QED.\nTheorem 3.2. Q(a).\nConclude as in Base.Theorem 1.4. QED.',[base,child]);
  return {step:'published-before-split',next:'workspace.html'};
}
if(step===1){
  const selector='.split-link[aria-label="Split Base"]';
  await until(()=>q(selector));
  return {step:'workspace-with-split',next:q(selector).getAttribute('href')};
}
const notice=()=>q('#ts-notice:not([hidden])')?.textContent;
const ready=async selector=>{
  await until(()=>q(selector)||notice(),95000);
  assert(q(selector),notice()||'Missing '+selector);
};
const click=s=>{assert(q(s)&&!q(s).disabled,'Unavailable '+s);q(s).click()};
// On a refresh the publication URL no longer includes the split action.
// Open it again with a saved review, and start a different plan from scratch.
const requests=[];
if(step===3){
  const fetch=window.fetch;
  window.fetch=(url,options)=>{
    if(String(url).includes('/split')&&options?.method==='GET')requests.push(String(url));
    return fetch(url,options);
  };
  await ready('#split-theory');
  click('#split-theory');
}
await ready('.ts-node');
if(step===3){
  assert(requests.length===1&&requests[0].endsWith('/split?graph=local'),'Expected local preview, got '+requests);
  assert(q('.ts-restore')&&q('#ts-review').disabled&&!q('.ts-filled'),'A previous review was applied on refresh');
}
await ready('#reading-tools .tools');
assert(document.querySelectorAll('.ts-node').length===2,'Expected two sections');
for(const [title,pid] of [['Assumptions','p1'],['Consequences','p2']]){
  const node=[...document.querySelectorAll('.ts-node')].find(e=>e.textContent.includes(title));
  node.querySelector('.ts-pick').click();
  const pane=q('#ts-contents:not([hidden])');
  assert(pane&&document.querySelectorAll('.ts-node').length===2,'Inspecting a section expanded the graph');
  if(pid==='p2'){
    const proof=pane.querySelector('.ts-proof');
    assert(proof,'Missing published proof in '+pane.textContent);
    assert(pane.querySelector('.ts-statement .katex'),'Expected formatted mathematics');
    assert(!proof.open&&!proof.querySelector('.math').textContent,'Proof should load on demand');
    proof.querySelector('summary').click();
    await until(()=>proof.querySelector('.math').textContent.trim());
    assert(!pane.querySelector('a,[id^="step-"]'),'Contents should not add reader anchors');
  }
  click('[data-action=closeContents]');
  const sel=q('#ts-assign');sel.value=pid;sel.dispatchEvent(new Event('change',{bubbles:true}));
  click('[data-part="'+pid+'"] [data-action=edit]');
  for(const [k,v] of Object.entries({title:step===2?'Old '+title:title,abstract:'The '+title.toLowerCase()+'.',msc:'03C10'})){
    const input=q('#ts-cover [name='+k+']');
    input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  click('#ts-cover [type=submit]');
}
click('#ts-review');
await ready('[data-action=commit]');
assert((await api('publications')).publications.length===3,'Review changed the catalogue');
if(step===2)return {step:'review-before-refresh',next:location.href};
click('[data-action=commit]');
await ready('.ts-editions a');
assert(document.querySelectorAll('.ts-editions a').length===4,'Missing new edition links');
const {publications}=await api('publications');
assert(publications.length===4,'Incorrect catalogue size');
const top=publications.find(p=>p.title==='Top');
const {publication}=await api('publications/'+top.id);
assert(publication.version==='v2'&&publication.proofStats.confirmed===2&&publication.pythonReady,'Missing confirmations');
assert(publication.raw.includes('Consequences.Theorem 1.1')&&publication.raw.includes('Consequences.image')&&!publication.raw.includes('Base.image'),'Stale inherited citation');
const zip=await fetch('/api/publications/'+top.id+'/python.zip');
assert(zip.ok&&(await zip.blob()).size>1000,'Replay ZIP unavailable');
return {step:'completed-theory-split'};
