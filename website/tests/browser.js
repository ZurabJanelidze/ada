const select = s => document.querySelector(s);
const appear = s => until(()=>select(s),10000);
const assert = (ok,message) => { if (!ok) throw Error(message); };
const publisher = 'Mathematical Theory Lab [ADA]';
function usePublicationKernel(version) {
  const picker=select('#proofKernel');
  assert(!picker.disabled,'release the kernel after a previous check');
  picker.value=version;
  picker.dispatchEvent(new Event('change',{bubbles:true}));
  assert(picker.value===version,'choose ada.py v'+version);
}
function assertKernelPinned() {
  const picker=select('#proofKernel'),version=picker.value;
  assert(picker.disabled&&select('.cloud-kernel')?.textContent==='ada.py v'+version,
    'show and lock the selected publication kernel');
  picker.value=version==='55'?'53':'55';
  picker.dispatchEvent(new Event('change',{bubbles:true}));
  assert(picker.value===version,'publication allowed a kernel change');
}
function checkEditionKernel(item,kernel) {
  assert(item.kernel===kernel&&item.proofStats?.kernel===kernel&&
    item.proofStats.version===window.adaCheckerVersions[kernel],
    'wrong kernel or report version for '+item.title+' '+item.version);
}
function whyLink() {
  const menu=select('.mobMenu'),mobile=menu.getClientRects().length>0;
  if(mobile)menu.click();
  const link=select('#nav a[href="why.html"]');
  assert(link?.textContent.trim()==='Why [ADA]?'&&link.querySelector('.wordmark')?.textContent==='[ADA]',
    'Why [ADA]? in the main navigation with the shared wordmark');
  const box=link.getBoundingClientRect();
  assert(box.width>0&&box.left>=0&&box.right<=innerWidth,'Why [ADA]? fits in the navigation');
  if(mobile)menu.click();
  return link;
}
function checkLatexPublisher(tex,expected) {
  assert(tex.includes('pdfcreator={'+publisher+'}'),'LaTeX PDF creator');
  assert(tex.includes('\\ada@head{\\ada@accent{\\ada@series}}{\\ada@headname}'),'text-only publisher in cover header');
  assert(tex.includes('\\def\\ADALab{'+publisher+'}'),'LaTeX publisher in bookmarks');
  const front=tex.split('\\begin{document}')[1].split('\\mainmatter')[0];
  const contents=front.indexOf('\\adacontents');
  assert(contents>=0&&front.indexOf('\\begin{adaacknowledgements}')>contents&&
    front.indexOf('\\end{adaacknowledgements}')<front.indexOf('\\adaimprint'),
    'LaTeX acknowledgements follow contents and precede imprint for '+expected.version);
  const credits=tex.match(/\\begin\{adaacknowledgements\}([\s\S]*?)\\end\{adaacknowledgements\}/)?.[1];
  assert(credits?.includes('\\par')&&expected.acknowledgements.split('\n\n').every(p=>credits.includes(p)),
    'LaTeX acknowledgements for '+expected.version);
}
// Return the actual download to the Qt driver for PDF and Python ZIP checks.
function downloadData(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
function logicPython(title) {
  return {boolean:false,bodies:["# Theory\ntheory = ada.argument(name='"+title+"', theme='theory', auto_declare=True)\n"+
    "theory.assume('[Q[]]')\ntheories = (theory,)\n"]};
}
async function emptyReport(raw){
  if(!window.adaCheckerVersion)await new Promise((resolve,reject)=>{
    const js=document.createElement('script');js.src='../assets/checker-version.js';
    js.onload=resolve;js.onerror=reject;document.head.append(js)
  });
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
  return {version:window.adaCheckerVersion,sourceHash:[...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join(''),
    axioms:0,theorems:0,confirmed:0,stamps:[],complete:true}
}
const step = Number(window.name||0);
window.name = String(step+1);
const first = {version:'v1',title:'Order and equality I',summary:'Equality & order with a published parent.',theorem:'reflexivity',
  acknowledgements:'Thanks to the logic seminar.\n\nFurther reading at https://example.org/logic.'};
const second = {version:'v2',title:'Order and equality II',summary:'A revision with < and > in the abstract.',theorem:'reflexivity of equality',
  acknowledgements:'Thanks to the equality seminar.\n\nAI assisted with typesetting. See https://example.org/equality.'};
const third = {...first,version:'v3',title:'A fresh look at equality',summary:'A revision based on the original edition.'};
const savedCover=raw=>JSON.parse(raw.match(/^\/\/ @cover v1 (.+)$/m)[1]);
function checkBadge(container) {
  const badge=container?.querySelector('a.structureBadge[data-saturation-badge$="A"]');
  assert(badge&&!badge.parentElement.closest('a'),'badge must be a separate link');
  assert(badge.title.includes('[ADA]')&&badge.title.includes('every local proof')&&
    badge.getAttribute('aria-label')===badge.title,'proof generation explanation');
  assert(badge.pathname.endsWith('/structure.html')&&badge.hash==='#saturation-badges','link to the badge guide');
  assert(getComputedStyle(badge,'::before').content.includes('A'),'visible generation qualifier');
}
function checkEditionCode(link, publications) {
  const id=new URL(link.href).searchParams.get('id');
  const item=publications.find(p=>p.id===id);
  const initials=new Map([['Basic Logic','BL'],[second.title,'OAEI']]).get(item?.title);
  assert(initials,'unexpected edition in catalogue or map');
  const day=new Date(item.publishedAt).toLocaleDateString('en-GB',{timeZone:'Africa/Johannesburg',day:'2-digit',month:'2-digit',year:'numeric'})
    .split('/').reverse().join('');
  const mark=link.querySelector('.monogram');
  assert(mark?.textContent==='['+initials+'['+day+']]','all title initials and edition date for '+item.title);
  const art=mark.parentElement.getBoundingClientRect();
  for (const child of [mark,mark.querySelector('.initials'),mark.querySelector('.markDate')]) {
    const box=child.getBoundingClientRect();
    assert(box.width>0&&box.height>0&&box.left>=art.left-1&&box.right<=art.right+1&&
      box.top>=art.top-1&&box.bottom<=art.bottom+1,'edition code clipped for '+item.title);
  }
}
async function enterTheory(title) {
  const doc=select('.cm-content');
  doc.focus();
  document.execCommand('selectAll');
  const clipboardData=new DataTransfer();
  clipboardData.setData('text/plain',[
    'Theory 1 (Order).',
    '# Section (Basic laws):',
    '## Subsection (Equality):',
    'Theorem ('+title+') 1.1. For any x we have x = x.',
    'Let x be arbitrary. Let F() be such that F(x). Conclude F(x). We have shown x = x. We have shown that for any x, we have x = x. QED.',
    ''
  ].join('\n'));
  doc.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData}));
  await until(()=>doc.textContent.includes(title));
}
async function applyCover({title,summary,acknowledgements=''}) {
  await appear('#dialog[open] #coverTitle');
  select('#coverTitle').value=title;
  select('#coverAbstract').value=summary;
  const credits=select('#coverAcknowledgements');
  assert(credits,'Edit cover includes acknowledgements');
  credits.value=acknowledgements;
  credits.dispatchEvent(new Event('input',{bubbles:true}));
  const preview=select('.coverPaper').textContent;
  assert(preview.includes('Acknowledgements')===!!acknowledgements,'optional acknowledgements heading');
  if(acknowledgements)assert(acknowledgements.split('\n\n').every(p=>preview.includes(p)),'cover preview credits');
  select('#applyCover').click();
  await until(()=>!select('#dialog').open);
  assert((savedCover(testEditor.saveSource()).acknowledgements||'')===acknowledgements,'credits saved in draft source');
}
async function reviewPublication({title,summary}) {
  await appear('#workspacePublish:enabled');
  select('#workspacePublish').click();
  await appear('.cloud-edit-cover');
  await appear('.cloud-form .cloud-submit:enabled');
  assertKernelPinned();
  assert(!select('.cloud-form input[name=title],.cloud-form textarea'),'Publish must reuse Edit cover');
  assert(select('.cloud-cover-title').textContent.trim()===title,'cover title in confirmation');
  assert(select('.cloud-cover-abstract').textContent.trim()===summary,'cover abstract in confirmation');
}
function checkPublicationTarget(version, previousId='', locked=false) {
  const choice=select('.cloud-form select[name=continueFrom]');
  assert(locked ? !choice : choice?.value===previousId,'version history selection for '+version);
  assert(select('.cloud-next-version')?.textContent.trim()===version&&select('.cloud-form .cloud-submit:enabled'),
    'publish review must show the upcoming '+version);
  const previous=select('a.cloud-previous:not([hidden])');
  assert(previousId ? previous&&new URL(previous.href).searchParams.get('id')===previousId : !previous,
    'previous edition link for '+version);
}
// Observe the live UI between worker messages, including fast proofs
// that finish before a polling loop could sample an intermediate value.
function trackProofs(container) {
  const entries=[];
  const observer=new MutationObserver(records=>{
    for(const {target} of records) {
      if(!target.matches(container+' .proofProgress progress'))continue;
      const meter=target.parentElement;
      if(meter.hidden||!meter.getClientRects().length)continue;
      const state=target.value+'/'+target.max+' '+meter.textContent;
      if(entries.at(-1)!==state)entries.push(state);
    }
  });
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['value']});
  return ()=>{observer.disconnect();return entries};
}
async function refusePublication(expected, tally) {
  const published=async()=> (await ADACloud.api('publications?history=1')).publications.map(p=>p.id).sort().join(',');
  const before=await published();
  await reviewPublication(expected);
  select('.cloud-form .cloud-submit').click();
  await until(()=>select('.cloud-form h2')?.textContent==='Unconfirmed proofs'||
    select('.cloud-form > a')||select('.cloud-form h2')?.textContent.startsWith('Draft saved'),30000);
  const form=select('.cloud-form');
  assert(/\d+\+\d+ formulators/.test(form.textContent),'Missing draft counts '+form.textContent);
  assert(form.textContent.includes(tally)&&form.querySelector('.cloud-cancel')&&!form.querySelector('.cloud-submit'),
    'an incomplete report must have no publication override: '+form.innerText);
  form.querySelector('.cloud-cancel').click();
  await appear('#workspacePublish:enabled');
  assert(await published()===before,'unconfirmed manuscript changed the public editions');
}
function checkerLoaded() {
  return !!(window.adaCheckPythonEdition||window.adaCheckEdition||
    select('script[src*="python-export"],script[src*="publication-checker"]'));
}
async function failedChecker(expected,mismatchedReplay=false) {
  const kernel=select('#proofKernel').value;
  const entry='adaCheckPythonEdition'+(kernel==='53'?'':'V'+kernel);
  let check=window[entry],fallback=0;
  const message=mismatchedReplay?'must both use ada.py v'+kernel:'Simulated checker interruption';
  try {
    // The standalone draft may fall back to the independent worker.
    // A hosted checker interruption on a child must leave it private.
    window.testEditor.forceFresh=mismatchedReplay;
    window.testEditor.failInherited=mismatchedReplay?null:message;
    const failure=async()=>{
      fallback++;
      if(!mismatchedReplay)throw Error('Unexpected inherited replay');
      return {kernel,python:{kernel:'55'}}
    };
    // A cache hit may have deferred loading the independent worker until now.
    Object.defineProperty(window,entry,{configurable:true,get:()=>failure,set:value=>{check=value}});
    await reviewPublication(expected);
    select('.cloud-form .cloud-submit').click();
    await appear('.cloud-form > a');
    assert(select('.cloud-form').textContent.includes(message)&&
      !select('.cloud-form a[href*="publication.html"]'),'a saved confirmation cannot replace a failed publication check');
    assert(fallback===(mismatchedReplay?1:0),'unexpected independent checker invocation');
    select('.cloud-form .cloud-submit').click();
    await appear('#workspacePublish:enabled');
  } finally {
    delete window[entry];window[entry]=check;
    window.testEditor.forceFresh=false;window.testEditor.failInherited=null;
  }
}
async function checkedProof() {
  await until(()=>window.testEditor.result()?.rows.some(row=>row?.verdict?.state==='confirmed'),20000);
  assert(window.testEditor.packets>0,'manual check ran the editor checker');
}
async function edition(id) {
  return (await ADACloud.api('publications/'+encodeURIComponent(id))).publication;
}
async function publishCover(expected, previousId, locked) {
  await reviewPublication(expected);
  checkPublicationTarget(expected.version,previousId,locked);
  select('.cloud-form .cloud-submit').click();
  await until(()=>select('.cloud-form > a'),30000);
  const url=new URL(select('.cloud-form > a').href);
  if(!url.pathname.endsWith('/publication.html'))throw Error(select('.cloud-form').innerText);
  const item=await edition(url.searchParams.get('id'));
  checkEditionKernel(item,select('#proofKernel').value);
  assert(item.pythonReady===true,'Python ZIP saved at publication for '+expected.version);
  assert(item.proofStats?.confirmed===1&&item.proofStats?.stamps?.[0]==='1.1','published proof report');
  assert(item.proofStats.formulators===0&&item.proofStats.theoremFormulators===0&&
    select('.cloud-form').textContent.includes('0+0 formulators'),'Counted an inherited or bound name');
  assert(item.version===expected.version && item.author==='paper_test','version and author');
  assert(item.title===expected.title && item.summary===expected.summary,'public cover metadata');
  const cover=savedCover(item.raw);
  assert(cover.title===item.title && cover.abstract===item.summary,'cover in the published file');
  assert(cover.acknowledgements===expected.acknowledgements&&item.cover.acknowledgements===expected.acknowledgements,
    'published acknowledgements for '+expected.version);
  return item;
}
async function fillAccount(){
  await appear('.cloud-form input[name=username]');
  select('[name=username]').value='paper_test';
  select('[name=password]').value='sample password for local tests';
  select('.cloud-form .cloud-submit').click();
  await appear('#logout');
}
if(window.testEditor) {
  const route=new URLSearchParams(location.search);
  assert(testEditor.initiallyCovered,'The initial editor layout was exposed before opening the document');
  if(route.has('draft')||route.has('publication')){
    await until(()=>testEditor.resume);
    assert(testEditor.covered(),'Loading screen disappeared while waiting for the manuscript');
    const portrait=select('#editorSplash img'),gem=select('#editorSplash canvas');
    await until(()=>portrait?.naturalWidth&&portrait.getBoundingClientRect().width>0);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      assert(gem?.getBoundingClientRect().width>0,'Missing animated gem');
      const initial=gem.toDataURL();
      await until(()=>gem.toDataURL()!==initial);
    }
    assert(testEditor.covered(),'Loading screen disappeared before the manuscript arrived');
    testEditor.resume();
  }
  await until(()=>!select('html[data-editor-loading],#editorSplash'));
  if(!select('.workspaceFailure')){
    assert(testEditor.firstTitle&&testEditor.firstTitle===select('#title').value&&select('.cm-content'),
      'First visible view must already contain the selected manuscript');
  }
}
if(step===0) {
  await appear('.cloud-form .cloud-text');
  select('.cloud-form .cloud-text').click();
  await fillAccount();
  return {step:'registered',next:'editor/index.html?new=1'};
}
if(step===1) {
  await appear('.cm-content');
  select('#autoRecheck').click();
  await enterTheory(first.theorem);
  select('#run').click();
  await checkedProof();
  select('#workspaceSave').click();
  await appear('.cloud-form input[name=title]');
  select('.cloud-form input').value='Order and equality';
  select('.cloud-form .cloud-submit').click();
  await until(()=>!select('#workspaceSave').disabled);
  const {drafts} = await ADACloud.api('drafts');
  assert(drafts.length===1 && drafts[0].title==='Order and equality','draft title');
  assert(new URL(location.href).searchParams.get('draft')===drafts[0].id &&
    !location.search.includes('new=') && history.state?.workspaceKey===drafts[0].id,
    'new workspace save must bind this tab to the saved private draft');
  return {step:'saved',next:'../workspace.html'};
}
if(step===2) {
  await appear('.document-list a');
  assert(select('.document-list a').textContent.includes('Order and equality'),'draft in dashboard');
  // A clean profile must recover the verdict from the workspace file alone.
  localStorage.clear();
  sessionStorage.clear();
  return {step:'dashboard',next:select('.document-list a').getAttribute('href')};
}
if(step===3) {
  await appear('.cm-content');
  assert(select('#title').value==='Order and equality','reopened title');
  const instrument=window.testEditor;
  await wait(500);
  assert(!instrument.checking&&instrument.packets===0&&instrument.verdicts.join()==='confirmed',
    'saved confirmation must reopen without checking');
  assert(!checkerLoaded(),'private load started the publication checker');
  // This first edition uses v54, including an inherited v53 theory.
  usePublicationKernel('54');
  assert(instrument.verdicts.join()==='review','v57 verdict reused with the earlier kernel');
  select('#autoRecheck').click();
  const {view}=instrument,proof=view.state.doc.line(5);
  const at=proof.from+proof.text.indexOf('Conclude F(x)')+'Conclude F('.length;
  view.dispatch({changes:{from:at,to:at+1,insert:'y'},userEvent:'input.type'});
  assert(!instrument.verdicts.includes('confirmed'),'editing the proof must immediately remove its confirmation');
  await until(()=>instrument.verdicts.join()==='review',2000);
  view.dispatch({changes:{from:proof.from,to:proof.to,insert:''},userEvent:'input.type'});
  const cover={title:'Order and equality',summary:'No abstract on the cover.'};
  // A release between opening this tab and publishing must preserve the edit
  // privately and offer the saved draft in a fresh editor before loading scripts.
  const id=new URL(location.href).searchParams.get('draft');
  const snapshot=()=>ADACloud.api('drafts/'+encodeURIComponent(id)+'?snapshot=1');
  const {draft:before}=await snapshot(),version=window.adaCheckerVersions['54'];
  try {
    window.adaCheckerVersions['54']='0'.repeat(64);
    await reviewPublication(cover);
    select('.cloud-form .cloud-submit').click();
    await until(()=>select('.cloud-form h2')?.textContent==='Draft saved · Still private');
    const form=select('.cloud-form'),link=form.querySelector('a[href*="draft="]');
    assert(/updated/i.test(form.textContent)&&link?.target==='_blank'&&
      new URL(link.href).searchParams.get('draft')===id,'stale checker must offer this draft in a new tab');
    const {draft,published}=await snapshot();
    assert(!published&&draft.revision>before.revision&&!draft.raw.includes('Conclude F(x)')&&
      !(await ADACloud.api('publications?history=1')).publications.length,'save the changed draft privately');
    assert(!checkerLoaded()&&!select('script[src*="reader-model"]'),'stale tab loaded checker scripts');
    form.querySelector('.cloud-submit').click();
    await appear('#workspacePublish:enabled');
  } finally { window.adaCheckerVersions['54']=version; }
  // Fail only the first request, then let the real v54 checker run on retry.
  const head=document.head,append=head.append;
  let attempts=0;
  try {
    head.append=function(...nodes){
      const script=nodes.find(n=>n.matches?.('script[src*="python-export-v54.js"]'));
      if(script&&++attempts===1) {
        queueMicrotask(()=>script.dispatchEvent(new Event('error')));
        return;
      }
      return append.apply(this,nodes);
    };
    await refusePublication(cover,'0 confirmed proofs');
    assert(attempts===2,'retry the failed checker request once');
  } finally { delete head.append; }
  assert(instrument.packets===0,'publishing a private draft should use the independent checker');
  assert(instrument.verdicts.join()==='missing','missing proof after rejected publication: '+instrument.verdicts);
  await failedChecker({title:'Order and equality',summary:'No abstract on the cover.'},true);
  assert(instrument.verdicts.join()==='missing','incorrect Python replay changed editor verdicts');
  view.dispatch({changes:{from:proof.from,insert:proof.text},userEvent:'input.type'});
  select('#run').click();
  await checkedProof();
  select('#importFolder').click();
  await until(()=>select('#dialog')?.textContent.includes('There are no published theories to inherit yet.'));
  assert(!select('.editionChoice') && !select('.editionFoot .primary:enabled'),'empty catalogue');
  select('.editionFoot button').click();
  await until(()=>!select('#dialog').open);
  // Publish a separate, minimal manuscript in the signed-in test account.
  const {draft}=await ADACloud.api('drafts','POST',{title:'Logic',raw:'Theory 1 (Logic).\nFormulators 1.1. Q().\n'});
  const proofStats=await emptyReport(draft.raw);
  const {publication}=await ADACloud.api('publications','POST',{draftId:draft.id,revision:draft.revision,proofStats,python:logicPython('Logic')});
  assert(publication.id!=='logic' && publication.author==='paper_test','account owns Logic');
  select('#importFolder').click();
  await appear('.editionChoice input');
  assert(!select('.editionList').textContent.includes('Order and equality'),'Draft leaked into picker');
  assert(document.querySelectorAll('.editionChoice').length===1,'first publication');
  assert(select('.editionChoice input').value===publication.id,'account edition in picker');
  select('.editionChoice input').click();
  select('.editionFoot .primary').click();
  await until(()=>!select('#dialog').open);
  await wait(150);
  await reviewPublication({title:'Order and equality',summary:'No abstract on the cover.'});
  select('.cloud-cancel').click();
  await appear('#workspacePublish:enabled');
  assert((await ADACloud.api('publications')).publications.length===1,'cancel left the draft private');
  select('#editCover').click();
  await applyCover(first);
  const v1=await publishCover(first);
  assert(!select('#docname [data-saturation-badge$="A"],.cloud-form [data-saturation-badge$="A"]')&&
    select('.cloud-form .cloud-help,.cloud-form .publicationCredit'),
    'a checked manual proof gets an explanation and no generation badge');
  assert(v1.parents.length===1 && v1.parents[0]===publication.id,'snapshot includes the correct parent');
  return {step:'published',next:'../workspace.html'};
}
if(step===4) {
  await appear('#logout');
  const draft=Array.from(document.querySelectorAll('.document-list a[href*="?draft="]'))
    .find(a=>a.textContent.includes(first.title));
  assert(draft,'reopen the original draft to publish its next edition');
  return {step:'reopen-draft',next:draft.getAttribute('href')};
}
if(step===5) {
  await appear('.cm-content');
  assert(select('#proofKernel').value==='54','retain the publication kernel preference');
  usePublicationKernel('53');
  const {publications}=await ADACloud.api('publications');
  const v1=await edition(publications.find(item=>item.title===first.title).id);
  const instrument=window.testEditor;
  // Copying published credits into an older working copy is optional and local.
  select('#editCover').click();
  await applyCover({...first,acknowledgements:''});
  select('#editCover').click();
  await appear('.publishedCoverLinks button');
  assert(!select('#coverAcknowledgements').value,'published cover did not overwrite the draft');
  assert(new URL(select('.publishedCoverLinks a').href).searchParams.get('id')===v1.id,'edit the correct published cover');
  select('.publishedCoverLinks button').click();
  assert(select('#coverAcknowledgements').value===first.acknowledgements,'explicitly copied published credits');
  select('#applyCover').click();
  await until(()=>!select('#dialog').open);
  assert(instrument.packets===0,'cover-only changes cannot invoke the checker');
  const badProof='\nTheorem (symmetry) 1.2. For any x, y we have x = y.\nLet x be arbitrary. Conclude x = x. QED.\n';
  instrument.view.dispatch({changes:{from:instrument.view.state.doc.length,insert:badProof},userEvent:'input.type'});
  // Stop a running publication check, then verify that retry starts fresh.
  await reviewPublication(first);
  select('.cloud-submit').click();
  await appear('.cloud-dialog .proofProgress:not([hidden]) progress');
  assertKernelPinned();
  select('.cloud-cancel').click();
  await appear('#workspacePublish:enabled');
  assert(!select('.cloud-dialog')&&(await ADACloud.api('publications')).publications.length===publications.length,
    'cancelling the live check must keep the draft private');
  const progress=trackProofs('.cloud-dialog');
  await refusePublication(first,'1 confirmed proof');
  const counts=progress();
  assert(counts.includes('0/2 0 of 2 proofs verified')&&counts.includes('1/2 1 of 2 proofs verified')&&
    counts.at(-1)==='2/2 1 of 2 proofs verified · 2 checked','publication progress: '+counts);
  assert(!select('.cloud-dialog .proofProgress'),'dismissed check left a progress bar');
  assert(instrument.verdicts.join()==='confirmed,invalid','per-proof feedback after rejected update: '+instrument.verdicts);
  await enterTheory(second.theorem);
  select('#run').click();
  await checkedProof();
  const {view,packets}=instrument;
  const from=view.state.doc.line(1).text.indexOf('(Order)')+1;
  assert(from>0&&packets>0,'checked original theory');
  view.dispatch({changes:{from,to:from+5,insert:'Revised order'},userEvent:'input.type'});
  assert(instrument.result()?.rows.some(row=>row?.verdict?.state==='confirmed'),'kept proof confirmation during rename');
  await wait(500);
  assert(instrument.packets===packets&&instrument.result()?.meta[0].name==='Revised order','renamed theory without checking again');
  await failedChecker(first);
  select('#displaySettings').click();
  await appear('#dialog[open] #dsApply');
  for(const id of ['dsShowTheoryNumbers','dsNumberSections','dsNumberSubsections','dsNestItemNumbers'])
    select('#'+id).click();
  select('#dsApply').click();
  await until(()=>!select('#dialog').open);
  assert(select('.cm-content').textContent.includes('1.1.1.'),'nested numbering in the manuscript');
  await reviewPublication(first);
  select('.cloud-edit-cover').click();
  await appear('#dialog[open] #coverAcknowledgements');
  assert(select('#coverAcknowledgements').value===first.acknowledgements,'reopened draft retained its credits');
  await applyCover(second);
  checkLatexPublisher(testEditor.latex(),second);
  const pdf=await downloadData(await testEditor.pdf());
  // Downloads and the reader must see later corrections, even after a draft
  // with its own acknowledgements has already been published.
  const submitted=await publishCover(second,v1.id,true);
  const v2=(await ADACloud.api('publications/'+submitted.id+'/cover','PUT',{
    coverRevision:submitted.coverRevision,cover:{...submitted.cover,msc:'03B10'}
  })).publication;
  assert(v2.pythonReady===true,'cover changes retain the Python ZIP');
  assert(v2.version===submitted.version&&v2.publishedAt===submitted.publishedAt&&
    v2.id===submitted.id&&v2.proofStats.sourceHash===submitted.proofStats.sourceHash&&
    v2.raw!==submitted.raw&&savedCover(v2.raw).msc==='03B10','cover correction retains the checked edition');
  assert(v2.id!==v1.id && v2.raw!==v1.raw,'distinct snapshots');
  const settings=JSON.parse(v2.raw.match(/^\/\/ @displays v1 (.+)$/m)[1]);
  assert(settings.showTheoryNumbers===false && settings.numberSections && settings.numberSubsections &&
    settings.nestItemNumbers,'publication retains numbering choices');
  const original=await edition(v1.id);
  for(const key of ['raw','title','summary','version','author','publishedAt'])
    assert(original[key]===v1[key],'publishing an update changed '+key+' in v1');
  for(const item of [original,v2])
    assert(item.editions.map(e=>e.id).join(',')===[v2.id,v1.id].join(','),'related editions newest first');
  assert((await ADACloud.api('drafts')).drafts.length===2,'update reused original draft');
  // Publish a renamed parent after the child was frozen against Logic v1.
  const parent=(await ADACloud.api('drafts')).drafts.find(d=>d.title==='Logic');
  const parentRaw='Theory 1 (Basic Logic).\nFormulators 1.1. Q().\n';
  const newer=(await ADACloud.api('drafts/'+parent.id,'PUT',{...parent,raw:parentRaw,title:'Basic Logic'})).draft;
  const report=await emptyReport(newer.raw);
  const latest=(await ADACloud.api('publications','POST',{draftId:newer.id,revision:newer.revision,proofStats:report,python:logicPython('Basic Logic')})).publication;
  assert(latest.version==='v2'&&latest.title==='Basic Logic','renamed parent');
  assert((await edition(v2.id)).parents[0]===v1.parents[0],'pin still refers to original parent');
  return {step:'republished',pdf,next:'../publication.html?id='+encodeURIComponent(v1.id)};
}
if(step===6 || step===7) {
  await appear('.pub-source');
  const current=step===6?first:second,other=step===6?second:first;
  await until(()=>select('#article .entry'),25000);
  await until(()=>select('#reading-status .confirmed-count'),25000);
  const tally=Array.from(document.querySelectorAll('#reading-status span'),n=>n.textContent);
  assert(tally.includes('0+0 formulators')&&tally.includes('0 axioms')&&tally.includes('1 theorem')&&tally.includes('1 confirmed proof'),'checked edition counts '+tally.join(', '));
  assert(!checkerLoaded(),'reader uses stored proof reports');
  const label=step===6?'Theorem 1.1':'Theorem 1.1.1';
  const entry=select('#article .entry');
  assert(entry.querySelector('.tag')?.textContent.trim()===label,'reader numbering for '+current.version);
  assert(entry.querySelector('h4')?.textContent.toLowerCase()===current.theorem,'formatted theorem title');
  assert(select('#chapter-label').textContent===(step===6?'Theory 1':'Theory'),'reader chapter numbering');
  assert(!select('.published-work [data-saturation-badge$="A"]'),'manual proofs and empty parents have no generation badge');
  assert(entry.querySelector('.readingText').textContent.includes('For any'),'formatted theorem text');
  assert(new URL(entry.querySelector('.entryTools a').href).searchParams.get('item')==='1.1','canonical editor link');
  const proof=entry.querySelector('.entryFoot [data-tool=proof]');
  proof.click();
  assert(proof.getAttribute('aria-expanded')==='true' && entry.querySelector('.drawer:not([hidden]) .math')
    ?.textContent.includes('We have shown'),'formatted proof');
  const fitch=entry.querySelector('.entryFoot [data-tool=fitch]');
  assert(fitch?.getAttribute('aria-expanded')==='false','Fitch starts collapsed');
  fitch.click();
  const tree=entry.querySelector('.drawer[data-kind=fitch]:not([hidden]) .fitchProof');
  assert(tree&&fitch.getAttribute('aria-expanded')==='true'&&proof.getAttribute('aria-expanded')==='false',
    'Fitch replaces the paragraph proof');
  const lines=Array.from(tree.querySelectorAll('details.fitchStep'));
  assert(lines.length===6&&lines[5].querySelector('summary').textContent.includes('QED'),'six Fitch steps including QED');
  assert(tree.querySelector('.fitchScope .fitchScope')&&!lines[5].closest('.fitchScope'),'nested scopes close before QED');
  // A missing stylesheet leaves the DOM nested but displays every line flush left.
  const positions=()=>lines.map(line=>line.querySelector('.fitchSentence').getBoundingClientRect().left);
  const x=positions();
  assert(x[1]>x[0]+10&&x[0]>x[4]+10&&x[2]===x[1]&&x[3]===x[0]&&x[5]===x[4],
    'Fitch indentation follows the two subproofs and their conclusions: '+x);
  for(const level of [tree,...tree.querySelectorAll('.fitchScope')])
    assert(parseFloat(getComputedStyle(level).borderLeftWidth)>0,'visible Fitch scope rule');
  for(const premise of lines.slice(0,2)){
    const rule=getComputedStyle(premise.querySelector('summary'),'::after');
    assert(parseFloat(rule.borderBottomWidth)>0&&parseFloat(rule.width)>20,'visible Fitch premise rule');
  }
  const numbers=['Assumption 1','Assumption 2','Conclusion 1','Conclusion 2','Conclusion 3',''];
  assert(lines.every((line,i)=>line.querySelector('.fitchNumber')?.textContent.trim()===numbers[i]),
    'Fitch follows the numbering of '+current.version);
  const opening=lines[0];
  opening.querySelector('summary').click();
  await until(()=>opening.querySelector('.fitchDetail .fitchSource summary'));
  const source=opening.querySelector('.fitchSource');
  assert(opening.open&&opening.querySelector('.fitchDetail').getClientRects().length&&!source.open,
    'opening a Fitch line reveals details before the source');
  source.querySelector('summary').click();
  assert(source.open&&source.innerText.includes('Let x be arbitrary.'),'Fitch shows the authored source');
  assert(positions().join()===x.join(),'expanding a proof line preserves indentation');
  fitch.click();
  assert(fitch.getAttribute('aria-expanded')==='false'&&entry.querySelector('.drawer').hidden,'Fitch closes');
  fitch.click();
  proof.click();
  assert(proof.getAttribute('aria-expanded')==='true'&&fitch.getAttribute('aria-expanded')==='false'&&
    !entry.querySelector('.fitchProof')&&entry.querySelector('.drawer .math')?.textContent.includes('We have shown'),
    'returning to paragraph view restores the proof');
  assert(!checkerLoaded(),'Fitch never loads the proof checker');
  assert(!select('#original-file').open,'the reader initially hides the source');
  assert(select('.published-work h1').textContent===current.title,'public edition title');
  assert(document.title===current.title+' · '+publisher,'publication tab title');
  assert(select('.published-work .lead').textContent===current.summary,'public edition abstract');
  if(step===7)assert(select('#cover-msc')?.textContent.includes('03B10'),'corrected MSC in the reader');
  const credits=select('#cover-acknowledgements');
  assert(credits?.querySelector('p').textContent===current.acknowledgements,'wiki acknowledgements for '+current.version);
  assert(credits.querySelector('a')?.href===current.acknowledgements.match(/https:\S+/)[0].slice(0,-1),
    'wiki literature link excludes punctuation');
  await appear('#edit-cover');
  select('#edit-cover').click();
  const creditField=select('#publication-cover[open] textarea[name=acknowledgements]');
  assert(creditField?.value===current.acknowledgements,'publisher can edit the selected edition’s credits');
  creditField.value='Unsaved corrections';
  select('#cancel-cover').click();
  const discard=select('#publication-cover .cover-discard:not([hidden]) .cloud-submit');
  assert(discard,'discarding modified credits requires confirmation');
  discard.click();
  await until(()=>!select('#publication-cover'));
  assert(credits.querySelector('p').textContent===current.acknowledgements,'discard keeps published credits');
  assert(select('.pub-source').textContent.startsWith('Theory 1'),'theory content');
  assert(select('.pub-source').textContent.includes('('+current.theorem+')'),'edition-specific source');
  assert(select('.parent-links').textContent.includes('Logic v1'),'account parent');
  assert(select('.byline').textContent.includes('@paper_test'),'published by account');
  assert(select('.edition-history [aria-current="page"]')?.textContent.includes(current.version),'active version');
  const menu=select('#edition-downloads'),summary=menu.querySelector('summary');
  assert(!window.adaExportEdition,'export tools load only on request');
  const downloads=[];
  let pdf,pythonZip;
  function intercept(event) {
    if (event.target.matches('a[download]')) {
      event.preventDefault();
      downloads.push({filename:event.target.download,href:event.target.href});
    }
  }
  document.addEventListener('click',intercept,true);
  // Both editions were frozen against Logic v1. The link must be ready
  // immediately, even after later publications and cover corrections.
  const python=menu.querySelector('a#download-python[download]');
  const id=new URL(location.href).searchParams.get('id');
  const path='/api/publications/'+encodeURIComponent(id)+'/python.zip';
  assert(python?.textContent.includes('.zip')&&python.getAttribute('href')===path,'direct edition ZIP link');
  summary.click();
  python.click();
  assert(!menu.open&&downloads.length===1&&select('#export-status').hidden,'immediate Python ZIP download');
  const archive=downloads.shift();
  assert(archive.filename===current.title.replaceAll(' ','_')+'_'+current.version+'_Python.zip'&&
    new URL(archive.href).pathname===path,'edition-specific Python ZIP');
  const response=await fetch(path);
  const file=await response.blob();
  assert(response.ok&&file.type==='application/zip'&&await file.slice(0,2).text()==='PK','stored Python ZIP response');
  pythonZip=await downloadData(file);
  assert(!window.adaPythonArchive&&!window.adaExportEdition&&!checkerLoaded(),
    'the Python download must not load any proof checker or exporter');
  for (const format of ['ada','pdf','tex']) {
    summary.click();
    assert(menu.open,'download menu opens');
    menu.querySelector(format==='ada'?'#download-source':'[data-format='+format+']').click();
    await until(()=>downloads.length||select('#export-status').textContent.startsWith('Could not'),20000);
    assert(!menu.open&&downloads.length===1,format+' download '+select('#export-status').textContent);
    const {filename,href}=downloads.shift();
    assert(filename===current.title.replaceAll(' ','_')+'_'+current.version+'.'+format,'edition filename '+filename);
    const blob=await (await fetch(href)).blob();
    if (format==='ada') {
      const raw=await blob.text();
      assert(raw.includes('('+current.theorem+')'),'original source download');
      assert(savedCover(raw).acknowledgements===current.acknowledgements,'downloaded credits for '+current.version);
    } else if (format==='pdf') {
      assert(blob.type==='application/pdf' && await blob.slice(0,5).text()==='%PDF-','PDF download');
      pdf=await downloadData(blob);
    } else {
      assert(select('#export-status [download="ada-logo.png"]'),'LaTeX cover portrait download');
      const tex=await blob.text();
      checkLatexPublisher(tex,current);
      assert(tex.includes('\\title{'+current.title+'}')&&tex.includes('\\ADAversion{'+current.version+'}'),'LaTeX cover');
      assert(tex.includes(label+' ('+current.theorem+')'),'LaTeX numbering for '+current.version);
    }
  }
  document.removeEventListener('click',intercept,true);
  assert(!document.querySelector('iframe')&&proof.getAttribute('aria-expanded')==='true','downloads preserve the open proof');
  assert(!checkerLoaded(),'the wiki never loads a checker for the other formats either');
  summary.click();
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  assert(!menu.open,'Escape closes downloads');
  summary.click();
  const box=menu.querySelector('.getMenu').getBoundingClientRect();
  assert(box.left>=0&&box.right<=innerWidth,'download menu fits within the viewport');
  // History now also contains separate links to the badge guides.
  const link=select('.edition-history li > a:first-child:not([aria-current])');
  if(current.structure==='S'){
    const seal=select('.edition-history [aria-current] ~ .structureBadge');
    assert(seal?.dataset.structure===current.structure&&seal.href.endsWith('/structure.html#saturation-badges'),'current version badge');
  }
  assert(link?.textContent.includes(other.version),'other version link');
  const linked=await edition(new URL(link.href).searchParams.get('id'));
  assert(linked.title===other.title && linked.version===other.version,'version URL');
  return {step:'reading-'+current.version,pdf,pythonZip,next:step===6?link.getAttribute('href'):'workspace.html'};
}
if(step===8) {
  await appear('#logout');
  assert(document.querySelectorAll('.document-list li').length===6,'public and private documents');
  const edits=Array.from(document.querySelectorAll('.document-list .edit-cover-link'));
  assert(edits.length===4&&edits.every(link=>new URL(link.href).searchParams.get('editCover')==='1'),
    'workspace has an Edit cover link for every published edition');
  select('#logout').click();
  await appear('.cloud-form');
  assert(!(await ADACloud.api('session')).user,'logout');
  return {step:'logged-out',next:'editor/index.html?new=1'};
}
if(step===9) {
  await appear('.cm-content');
  select('#importFolder').click();
  await appear('.editionChoice input');
  const choices=Array.from(document.querySelectorAll('.editionChoice'));
  assert(choices.length===2&&!choices.some(c=>c.querySelector('strong').textContent===first.title),'only the latest editions in picker');
  assert(choices.every(c=>c.querySelector('.editionVersion').textContent==='v2'),'no earlier parents in new choices');
  for(const item of [second]){
    const row=choices.find(el=>el.querySelector('strong').textContent===item.title);
    assert(row?.querySelector('.editionVersion').textContent===item.version,'current publication available');
    row.querySelector('input').click();
    assert(row.querySelector('input').checked,'latest edition selectable');
  }
  await wait(150);
  return {step:'published-only',next:'../index.html'};
}
if(step===10) {
  const boundary=catalogue([{id:'midnight',title:'Basic Theory of Sets',publishedAt:'2026-12-18T22:30:00Z'}])
    .find(item=>item.slug==='midnight');
  assert(boundary?.dateCode==='20261219'&&boundary.dateLabel==='19 December 2026','same publication day across time zones');
  await until(()=>document.body.textContent.includes('Order and equality'));
  assert(document.title===publisher,'home page title');
  whyLink();
  const qualifier=select('.hero h1 .labTitle em'), mark=select('.hero h1 .wordmark');
  assert(qualifier.textContent==='Mathematical'&&getComputedStyle(qualifier).fontStyle==='italic',
    'italic Mathematical in the title');
  const upper=qualifier.getBoundingClientRect(),lower=qualifier.nextElementSibling.getBoundingClientRect();
  const initials=mark.getBoundingClientRect();
  assert(upper.bottom<=lower.top+1&&Math.abs(upper.left-lower.left)<1&&Math.abs(upper.right-lower.right)<1,
    'Mathematical and Theory Lab line up at both edges');
  assert(initials.left>lower.right&&Math.abs(initials.top-upper.top)<4&&Math.abs(initials.bottom-lower.bottom)<4,
    '[ADA] spans the full height of the two title lines');
  for(const selector of ['.hero h1','.footBrand'])
    assert(select(selector).textContent.replace(/\s+/g,' ').trim()===publisher,'publisher in '+selector);
  const cards=Array.from(document.querySelectorAll('#cards .card'));
  assert(cards.length===2&&cards.every(c=>c.querySelector('time[datetime]')?.textContent.startsWith('Published ')),'publication dates on catalogue');
  assert(cards.every(c=>c.textContent.includes('v2')&&!c.textContent.includes('v1')),'current cards only');
  assert(cards.filter(c=>c.querySelector('.confirmed-count')?.textContent==='1 confirmed proof').length===1,'already checked when loaded');
  assert(!checkerLoaded()&&!window.adaReadingModel,'home never loads the reader or checks proofs');
  assert(!cards.some(c=>c.querySelector('h3')?.textContent===first.title),'earlier editions removed from catalogue');
  for(const c of cards)c.scrollIntoView({block:'center'});
  await until(()=>cards.every(c=>c.querySelector('.confirmed-count')),20000);
  assert(cards.some(c=>c.querySelector('.confirmed-count').textContent==='0 confirmed proofs'),'theory with no statements');
  const {publications}=await (await fetch('/api/publications?history=1')).json();
  cards.forEach(c=>checkEditionCode(c,publications));
  select('#list').click();
  const listed=[...document.querySelectorAll('#cards.list .card')];
  assert(listed.length===2,'list view shows both current publications');
  listed.forEach(c=>checkEditionCode(c,publications));
  select('#grid').click();
  const search=select('#query');
  search.value='equality';
  search.dispatchEvent(new Event('input'));
  checkEditionCode(select('#cards.single .card'),publications);
  search.value='';
  search.dispatchEvent(new Event('input'));
  const old=publications.find(x=>x.title===first.title);
  return {step:'catalogue',next:'map.html?focus='+old.id};
}
if(step===11) {
  assert(document.title==='Theory map · '+publisher,'map tab title');
  whyLink();
  await until(()=>document.body.textContent.includes('Order and equality'));
  const nodes=[...document.querySelectorAll('.mapnode')];
  assert(nodes.length===2&&select('#scope').options.length===3,'map contains only latest editions');
  const {publications}=await (await fetch('/api/publications')).json();
  nodes.forEach(n=>checkEditionCode(n,publications));
  assert(nodes.every(n=>n.querySelector('small').textContent==='v2'),'both nodes current');
  assert(select('.mapnode.chosen strong').textContent===second.title,'old focus resolves to current edition');
  assert(document.querySelectorAll('.edges path[marker-end]').length===1,'one inheritance relationship');
  select('#tableView').click();
  assert(document.querySelectorAll('.mapTitle').length===2,'latest only in table');
  assert(!select('#mapContent').textContent.includes('Unavailable edition'),'preserved link to inherited family');
  select('#diagramView').click();
  return {step:'map',next:'workspace.html'};
}
if(step===12) {
  await fillAccount();
  assert(document.querySelectorAll('.document-list li').length===6,'restored account');
  localStorage.clear();
  sessionStorage.clear();
  return {step:'signed-in',next:'editor/index.html?new=1'};
}
if(step===13) {
  await appear('.cm-content');
  const {publications}=await ADACloud.api('publications');
  const {raw}=await edition(publications.find(item=>item.title===second.title).id);
  const open=async text=>{
    const before=testEditor.packets;
    const transfer=new DataTransfer();
    transfer.items.add(new File([text],'Example.ada',{type:'text/plain'}));
    const input=select('#upload');
    input.files=transfer.files;
    await input.onchange({target:input});
    await wait(300);
    assert(!testEditor.checking&&testEditor.packets===before,'opening an .ada file initiated a check');
    assert(testEditor.view.state.doc.toString().includes(second.theorem),'uploaded manuscript is visible');
    return testEditor.verdicts.join();
  };
  assert(/^\/\/ @proofs v1 /m.test(raw),'downloaded publication must retain proof status');
  assert(await open(raw)==='review','v57 reused a published v53 verdict');
  usePublicationKernel('54');
  assert(await open(raw)==='confirmed','restore a confirmed proof from the published file');
  assert(savedCover(testEditor.saveSource()).acknowledgements===second.acknowledgements,'uploaded credits survive a save');
  // A matching cover on a local upload should suggest a continuation, but
  // the author can still deliberately choose to start a separate theory.
  await reviewPublication(second);
  checkPublicationTarget('v2',publications.find(item=>item.title===second.title).id);
  assert(select('.cloud-submit').textContent==='Update v2','Matching an unchanged theory must not allocate v3');
  const choiceOfHistory=select('select[name=continueFrom]');
  choiceOfHistory.value='';
  choiceOfHistory.dispatchEvent(new Event('change',{bubbles:true}));
  checkPublicationTarget('v1');
  select('.cloud-cancel').click();
  await appear('#workspacePublish:enabled');
  const changed=raw.replace('Conclude F(x).','Conclude F(y).');
  assert(changed!==raw&&await open(changed)==='review','flag an externally changed proof for review');
  assert(testEditor.view.state.doc.toString().includes('Conclude F(y).'),'loaded changed proof');
  const legacy=raw.replace(/^\/\/ @proofs v1 .+\n/m,'');
  assert(await open(legacy)==='unchecked','show unchecked for legacy files without proof status');
  const chain=legacy.trimEnd()+'\n'+[
    'Theorem (reuse) 1.2. For any x we have x = x.',
    'Conclude by Theorem 1.1: for any x we have x = x. QED.',
    'Theorem (second reuse) 1.3. For any x we have x = x.',
    'Conclude by Theorem 1.2: for any x we have x = x. QED.',
    'Lemma (independent) 1.4. For any x, y, z if x = y, y = z then x = z.',
    '[1.4.1] Let x, y, z be such that x = y, y = z. Let F() be such that F(x). Conclude by [1.4.1]#4 with F(): F(y). Conclude by [1.4.1]#5 with F(): F(z). We have shown x = z. We have shown that for any x, y, z, if x = y and y = z then x = z. QED.'
  ].join('\n');
  await open(chain);
  if(select('#autoRecheck').getAttribute('aria-checked')==='true')select('#autoRecheck').click();
  const all=trackProofs('#openOutput');
  select('#run').click();
  await until(()=>!testEditor.checking);
  const counts=all();
  assert(counts.join()===[0,1,2,3,4].map(n=>n+'/4 '+n+' of 4 proofs verified').join(),
    'whole-proof progress with nested steps: '+counts);
  assert(select('#openOutput .proofProgress').hidden&&select('#checkStatus').textContent.includes('4 of 4 proofs verified'),
    'replace progress with a final tally');
  for(const auto of [false,true]){
    if(auto)select('#autoRecheck').click();
    const {view,packets}=testEditor;
    const line=view.state.doc.lineAt(view.state.doc.toString().indexOf(auto?'Conclude G(x).':'Conclude F(x).'));
    const edit=trackProofs('#openOutput');
    view.dispatch({changes:{from:line.from,to:line.to,insert:line.text.replaceAll(auto?'G(':'F(',auto?'F(':'G(')},userEvent:'input.type'});
    if(!auto)select('#checkEdit').click();
    await until(()=>testEditor.packets>packets&&!testEditor.checking);
    const local=edit();
    assert(local.join()==='0/1 0 of 1 proof verified,1/1 1 of 1 proof verified','edited proof progress: '+local);
    if(auto)select('#autoRecheck').click();
  }
  select('#run').click();
  assert(!select('#openOutput .proofProgress').hidden,'recheck did not reset the meter');
  select('#stopCompute').click();
  assert(!testEditor.checking&&select('#openOutput .proofProgress').hidden,'stop did not clear the progress bar');
  assert(await open(testEditor.saveSource())==='confirmed,confirmed,confirmed,confirmed','saved dependency chain');
  const at=testEditor.view.state.doc.toString().indexOf('Conclude F(x).');
  testEditor.view.dispatch({changes:{from:at,to:at+14,insert:'Conclude F(y).'},userEvent:'input.type'});
  // Save in the same tick, before the typing debounce can update the badges.
  assert(await open(testEditor.saveSource())==='review,review,review,confirmed','only affected proofs need review');
  // A declarations-only child must reuse the parent statements without
  // counting the inherited proofs as part of the local check.
  const parent={title:second.title,filename:'Parent.ada',alias:'Parent',inherited:true,
    parents:[],source:legacy.slice(legacy.search(/^Theory 1/m))};
  await open('// @imports '+JSON.stringify([parent])+'\nTheory 2 ('+second.theorem+').\nFormulators 2.1. S().\n');
  const imported=trackProofs('#openOutput');
  select('#run').click();
  await until(()=>!testEditor.checking);
  const inherited=imported();
  assert(!inherited.length&&testEditor.result()?.response.reusedImports===1,
    'The prepared parent was checked again: '+inherited);
  assert(select('#openOutput .proofProgress').hidden&&select('#checkStatus').textContent==='2 lines checked',
    'declarations must stay out of the proof tally');
  // Load the actual published edition again, including its pinned parent.
  // A fresh editor tab must find the context saved after successful publication.
  const id=publications.find(item=>item.title===second.title).id;
  const next={title:'Use equality',summary:'An inherited theorem.'};
  await open('Theory 2 ('+second.theorem+').\nTheorem (another proof) 2.1. For any x we have x = x.\n'+
    'Conclude by '+second.theorem+': for any x we have x = x. QED.\n');
  select('#importFolder').click();
  const choice='.editionChoice input[value="'+id+'"]';
  await appear(choice);
  select(choice).click();
  select('.editionFoot .primary').click();
  await until(()=>!select('#dialog').open);
  const own=trackProofs('#openOutput');
  select('#run').click();
  await until(()=>!testEditor.checking);
  const localCounts=own();
  assert(testEditor.result()?.response.reusedImports===2&&testEditor.verdicts.join()==='confirmed',
    'editor failed to reuse the pinned parent chain: '+localCounts+' '+testEditor.verdicts);
  assert(localCounts.join()==='0/1 0 of 1 proof verified,1/1 1 of 1 proof verified',
    'restored imports appeared in editor progress: '+localCounts);
  // Losing access to the publication cache must not invalidate a
  // prepared editor context. Both parents stay available offline.
  const {resolve,remember}=window.adaContexts;
  let transient=false;
  window.adaContexts.resolve=async()=>[];
  window.adaContexts.remember=(items,mode,value,options)=>{
    transient=!!options?.sessionOnly&&items.length===2&&!!value?.gzip;
    return remember(items,mode,value,options)
  };
  try{
    select('#run').click();
    await until(()=>!testEditor.checking);
    assert(testEditor.result()?.response.reusedImports===2&&testEditor.verdicts.join()==='confirmed',
      'The editor lost its prepared context without the publication cache');
    assert(!transient,'Repeated checks must not store the same parents again');
  }finally{Object.assign(window.adaContexts,{resolve,remember})}
  select('#run').click();
  await until(()=>!testEditor.checking);
  assert(testEditor.result()?.response.reusedImports===2,'the editor lost its verified imports');
  // An explicit Python export needs the original proof commands. A
  // cancelled export must leave ordinary context reuse intact.
  const anchor=HTMLAnchorElement.prototype,click=anchor.click,downloads=[];
  try{
    anchor.click=function(){
      if(this.download?.endsWith('.py'))downloads.push(this.href);
      else click.call(this)
    };
    testEditor.exportPython();
    assert(testEditor.checking,'Python export must request a replay');
    select('#stopCompute').click();
    select('#run').click();
    await until(()=>!testEditor.checking);
    assert(testEditor.result()?.response.reusedImports===2&&!downloads.length,'cancelled export leaked into a check');
    testEditor.exportPython();
    await until(()=>!testEditor.checking);
    assert(downloads.length===1&&testEditor.result()?.response.reusedImports===2&&
      testEditor.result()?.response.pythonTheory,'Python export omitted procedural proofs '+JSON.stringify([downloads.length,testEditor.result()?.response.reusedImports,testEditor.result()?.response.pythonTheoryError,testEditor.preparedKernel]));
  }finally{anchor.click=click}
  select('#editCover').click();
  await applyCover(next);
  testEditor.view.dispatch({changes:{from:testEditor.view.state.doc.length,
    insert:'\nTheorem (unproved) 2.2. For any x, y we have x = y.\n'},userEvent:'input.type'});
  // The editor has already prepared this chain under v54. Publication
  // must reuse that exact replay even though the parent was issued on v53.
  const independent=trackProofs('.cloud-dialog');
  await refusePublication(next,'1 confirmed proof');
  assert(testEditor.preparedKernel==='54'&&!independent().some(text=>text.includes('Inherited')),
    'v54 publication did not reuse the editor’s v54 import context');
  usePublicationKernel('53');
  const submitted=trackProofs('.cloud-dialog');
  await refusePublication(next,'1 confirmed proof');
  const publicationCounts=submitted();
  assert(!publicationCounts.some(text=>text.includes('Inherited'))&&publicationCounts.at(-1)?.startsWith('2/2 1 of 2'),
    'publication should check only the new proofs: '+publicationCounts);
  const original=(await ADACloud.api('publications?history=1')).publications.find(p=>p.title===first.title);
  return {step:'local-proof-status-and-inheritance',next:'index.html?publication='+encodeURIComponent(original.id)};
}
if(step===14) {
  // Opening one's own v1 should suggest continuing from v2, even after
  // changing the cover to a title that has never been published.
  await appear('.cm-content');
  assert(select('#title').value===first.title,'opened the original publication in the editor');
  select('#editCover').click();
  await applyCover(third);
  const latest=(await ADACloud.api('publications')).publications.find(p=>p.title===second.title);
  await reviewPublication(third);
  checkPublicationTarget('v3',latest.id);
  select('.cloud-cancel').click();
  await appear('#workspaceSave:enabled');
  // Recreate the same proof through ADA before saving the independent draft.
  // The two earlier, hand-written versions must retain their own attribution.
  if(select('#autoRecheck').getAttribute('aria-checked')==='true')select('#autoRecheck').click();
  select('#deleteProofs').click();
  await appear('#keepNoProofs:enabled');
  select('#keepNoProofs').click();
  select('#confirmDeleteProofs').click();
  select('#computeAllProofs').click();
  // The proof completes after the save dialog opens. Clearing storage below
  // makes the next page depend entirely on the server's saved manuscript.
  select('#workspaceSave').click();
  await appear('.cloud-form input[name=title]');
  await until(()=>select('#stopCompute').disabled,30000);
  await checkedProof();
  select('form.cloud-form').requestSubmit();
  await appear('#workspaceSave:enabled');
  const {drafts}=await ADACloud.api('drafts');
  const copy=drafts.find(d=>d.title===third.title);
  assert(copy&&drafts.some(d=>d.title===second.title&&d.id!==copy.id),'saved an independent workspace draft');
  localStorage.clear();
  sessionStorage.clear();
  assert(new URL(location.href).searchParams.get('draft')===copy.id &&
    !location.search.includes('publication=') && history.state?.adaRoute==='draft:'+copy.id,
    'reload would return to the publication instead of the saved draft');
  const {draft}=await ADACloud.api('drafts/'+copy.id+'?snapshot=1');
  assert(draft.raw===await testEditor.saveSource(),'workspace omitted a proof completed during the save dialog');
  return {step:'saved-revision-from-publication',next:'index.html'+location.search};
}
if(step===15) {
  await appear('.cm-content');
  const {publications}=await ADACloud.api('publications');
  const v2=await edition(publications.find(p=>p.title===second.title).id);
  assert(!select('#docname [data-saturation-badge$="A"]'),'private copy marked as public');
  assert(select('#proofKernel').value==='61','use the new default after clearing preferences');
  const v3=await publishCover(third,v2.id);
  const archive=await fetch('/api/publications/'+encodeURIComponent(v3.id)+'/python.zip');
  assert(archive.ok,'missing v61 Python archive');
  const pythonZip=await downloadData(await archive.blob());
  checkBadge(select('.cloud-form'));
  const record=JSON.parse(v3.raw.match(/^\/\/ @proofs v1 (.+)$/m)[1]);
  assert(record.generated.endsWith('1')&&record.checkContext&&testEditor.verdicts.join()==='confirmed',
    'published .ada lost its generation record or the v61 verdict');
  const old=await edition(v2.id);
  assert(v3.adaGenerated&&!old.adaGenerated,'automatic generation is specific to the published version');
  assert(old.raw===v2.raw&&old.publishedAt===v2.publishedAt&&old.version==='v2','v2 snapshot preserved');
  for(const item of [old,v3])
    assert(item.editions.map(p=>p.id).join()===[v3.id,...v2.editions.map(p=>p.id)].join(),
      'the new workspace draft continued the existing version history');
  const latest=(await ADACloud.api('publications')).publications;
  assert(latest.length===publications.length&&latest.some(p=>p.id===v3.id)&&!latest.some(p=>p.id===v2.id),
    'only the latest edition of the continued theory appears in the catalogue');
  return {step:'continued-from-another-draft',pythonZip,next:'../publication.html?id='+encodeURIComponent(v2.id)};
}
if(step===16) {
  await appear('.pub-source');
  assert(select('.published-work h1').textContent===second.title&&select('.pub-source').textContent.includes('('+second.theorem+')')&&
    select('.edition-history [aria-current="page"]')?.textContent.includes('v2'),'the v2 URL still opens v2');
  const newest=select('.edition-history li > a:first-child');
  assert(newest?.textContent.includes('v3')&&(await edition(new URL(newest.href).searchParams.get('id'))).title===third.title,
    'the previous publication links to the latest revision from another draft');
  checkBadge(newest.closest('li'));
  assert(document.querySelectorAll('.edition-history [data-saturation-badge$="A"]').length===1,'only v3 earned the badge');
  await appear('.byline .delete-edition');
  select('.byline .delete-edition').click();
  await appear('#confirm-delete:enabled');
  assert(select('#confirm-delete').textContent==='Delete v2','Delete the selected edition from the reader');
  select('#cancel-delete').click();
  await until(()=>!select('#delete-publication'));
  return {step:'preserved-edition-url',next:newest.getAttribute('href')};
}
if(step===17) {
  await appear('#edit-cover');
  checkBadge(select('.published-work .overline'));
  checkBadge(select('.edition-history [aria-current="page"]').closest('li'));
  assert(!select('.parent-links [data-saturation-badge$="A"]'),'generation does not transfer to the inherited edition');
  select('#edit-cover').click();
  checkBadge(select('#cover-heading'));
  select('#cancel-cover').click();
  await until(()=>!select('#publication-cover'));
  const guide=select('.published-work .overline [data-saturation-badge$="A"]').href;
  return {step:'generated-edition',next:guide};
}
if(step===18) {
  const intro=select('#saturation-badges');
  assert(intro?.textContent.includes('I0')&&intro.textContent.includes('I2'),'guide explains combined badges');
  return {step:'badge-documentation',next:'editor/index.html?new=1'};
}
if(step===19) {
  await appear('.cm-content');
  assert(!select('#docname [data-saturation-badge$="A"]'),'new manuscript marked as published');
  const {publications}=await ADACloud.api('publications');
  const latest=publications.find(p=>p.title===third.title);
  select('#importFolder').click();
  const choice='.editionChoice input[value="'+latest.id+'"]';
  await appear(choice);
  const row=select(choice).closest('.editionChoice');
  checkBadge(row);
  assert(!row.querySelector('label a')&&document.querySelectorAll('.editionChoice [data-saturation-badge$="A"]').length===1,
    'badge must be independent of the Inherit action and limited to eligible publications');
  select(choice).click();
  select('.editionFoot .primary').click();
  await until(()=>!select('#dialog').open);
  select('#importFolder').click();
  await appear('.inheritLine [data-saturation-badge$="A"]');
  checkBadge([...document.querySelectorAll('.inheritLine')].find(el=>el.textContent.includes(third.title)));
  assert(!select('#docname [data-saturation-badge$="A"]'),'inheriting a generated edition labelled the draft');
  return {step:'badge-inheritance',next:'index.html?publication='+latest.id};
}
if(step===20) {
  await appear('.cm-content');
  await appear('#manuscriptStructure [data-saturation-badge$="A"]');
  checkBadge(select('#manuscriptStructure'));
  testEditor.view.dispatch({changes:{from:testEditor.view.state.doc.length,insert:'\n// Editing the draft.'},userEvent:'input.type'});
  assert(!select('#docname [data-saturation-badge$="A"]'),'publication badge remained on a modified draft');
  return {step:'badge-publication-in-editor',next:'../why.html'};
}
if(step===21) {
  assert(document.body.dataset.page==='why'&&whyLink().getAttribute('aria-current')==='page',
    'Why [ADA]? is the active tab');
  const article=select('#content article');
  const text=node=>node.textContent.replace(/\s+/g,' ').trim();
  assert(article&&text(article).includes('What if the proof you write for a fellow mathematician were also the proof a computer checks?'),
    'opening question');
  assert(Array.from(article.querySelectorAll('h2'),text).join('|')===
    'A different mathematical foundation|Mathematics written for mathematicians|Mathematics as an evolving body of theories',
    'three Why [ADA]? sections in order');
  assert(article.querySelector('.wordmark')?.textContent==='[ADA]'&&
    Array.from(article.querySelectorAll('strong'),text).some(t=>t.includes('as natural to write, read and share as mathematics itself.')),
    'shared article wordmark and bold closing statement');
  const equation=article.querySelector('.katex-display .katex-html');
  assert(equation&&/X=Y[⟹⇒]1X=1Y/.test(text(equation).replace(/[\s\u200b]/g,''))&&
    article.querySelectorAll('.katex').length>=3&&!article.querySelector('.katex-error'),
    'typeset objects and implication for the identity morphisms');
  await document.fonts.ready;
  assert(document.documentElement.scrollWidth<=innerWidth&&equation.getBoundingClientRect().width>0,
    'Why [ADA]? renders the formula without page overflow');
  return {step:'why-ada',next:'workspace.html'};
}
if(step===22) {
  await appear('#logout');
  const list=async()=> (await ADACloud.api('publications?history=1')).publications;
  const books=await list();
  const drafts=(await ADACloud.api('drafts')).drafts;
  const parent=books.find(p=>p.title==='Basic Logic');
  const old=books.find(p=>p.title===first.title);
  const newest=books.find(p=>p.title===third.title);
  const generatedRow=select('.published-row .delete-edition[data-publication="'+newest.id+'"]').closest('li');
  checkBadge(generatedRow);
  assert(document.querySelectorAll('.published-row [data-saturation-badge$="A"]').length===1,
    'older editions do not receive the latest edition’s badge');
  const review=async p=>{
    const button=select('.published-row .delete-edition[data-publication="'+p.id+'"]');
    assert(button,'Deletion action for '+p.title);
    button.click();
    await appear('#delete-publication[open] .delete-book:not(:empty)');
    assert(select('#delete-publication [value=version]').checked,'Default to a single edition');
    assert(select('#delete-publication').scrollWidth<=select('#delete-publication').clientWidth,'No horizontal dialog overflow');
  };
  const all=()=>select('#delete-publication [value=all]').click();
  const commit=async n=>{
    select('#confirm-delete').click();
    await until(()=>!select('#delete-publication')&&document.querySelectorAll('.published-row').length===n);
    assert((await list()).length===n,'The API and workspace should agree');
  };
  await review(parent);
  assert(!select('#confirm-delete').disabled,'The latest parent has no dependents');
  all();
  assert(select('#confirm-delete').disabled&&select('.delete-blocked a')?.textContent.includes('equality'),
    'Removing the full history must be blocked by an import from an older version');
  checkBadge(select('.delete-blocked'));
  select('#cancel-delete').click();
  await until(()=>!select('#delete-publication'));
  assert((await list()).length===books.length,'No changes on cancel');
  await review(newest);
  checkBadge(select('.delete-book'));
  assert(select('.delete-preview').textContent.includes(second.title+' v2'),'Preview the surviving current version');
  await commit(books.length-1);
  assert((await list()).find(p=>p.id===old.id).latestId===books.find(p=>p.title===second.title).id,'Previous version becomes current');
  await review(old);
  all();
  assert(select('.delete-versions').children.length===2,'Both remaining versions in the preview');
  await commit(books.length-3);
  assert(JSON.stringify((await ADACloud.api('drafts')).drafts)===JSON.stringify(drafts),'Deletion changed private drafts');
  await review(parent);
  all();
  assert(!select('#confirm-delete').disabled,'Deleting the child unblocks the parent');
  return {step:'deleted-editions',next:'editor/index.html?new=1'};
}
if(step===23) {
  // Publish directly after generation, with no intervening save or reload.
  await appear('.cm-content');
  if(select('#autoRecheck').getAttribute('aria-checked')==='true')select('#autoRecheck').click();
  usePublicationKernel('54');
  const cover={title:'First publication',summary:'One generated proof.'};
  const beforeDrafts=(await ADACloud.api('drafts')).drafts;
  const view=testEditor.view;
  view.dispatch({changes:{from:0,to:view.state.doc.length,insert:[
    'Theory 1 (First publication).',
    'Formulators 1.1. P(), Q(), a.',
    'Axiom 1.2. P(a).',
    'Axiom 1.3. For any x, if P(x) then Q(x).',
    'Theorem 1.4. Q(a).'
  ].join('\n')},userEvent:'input.type'});
  select('#editCover').click();
  await applyCover(cover);
  select('#computeAllProofs').click();
  await until(()=>select('#stopCompute').disabled,30000);
  assert(!select('#docname [data-saturation-badge$="A"]'),'a generated draft is still private');
  assert(JSON.stringify((await ADACloud.api('drafts')).drafts)===JSON.stringify(beforeDrafts),
    'proof generation on an unbound document must not create a private draft');
  const channel=new BroadcastChannel('ada-library-publications');
  let notified=false;
  channel.onmessage=()=>{notified=true};
  await reviewPublication(cover);
  checkPublicationTarget('v1');
  select('.cloud-form .cloud-submit').click();
  await until(()=>select('.cloud-form > a'),30000);
  const {publications}=await ADACloud.api('publications');
  const fresh=publications.filter(p=>p.title===cover.title);
  assert(fresh.length===1&&fresh[0].version==='v1'&&fresh[0].adaGenerated,
    'first publication should carry generation credit immediately');
  checkEditionKernel(await edition(fresh[0].id),'54');
  checkBadge(select('.cloud-form'));
  assert(select('.publicationCredit')?.textContent.includes('[ADA] generated every proof'),
    'the first confirmation should explicitly identify the generated proofs');
  select('.cloud-form .cloud-submit').click();
  await appear('#workspacePublish:enabled');
  await appear('#manuscriptStructure [data-saturation-badge$="A"]');
  checkBadge(select('#manuscriptStructure'));
  select('#title').focus();
  select('#title').blur();
  await appear('#manuscriptStructure [data-saturation-badge$="A"]');
  checkBadge(select('#manuscriptStructure'));
  await until(()=>notified,2000);
  channel.close();
  // Update in the same tab with the earlier checker still loaded.
  usePublicationKernel('55');
  assert(testEditor.verdicts.join()==='review','reusing the v54 publication verdict in v55');
  view.dispatch({changes:{from:view.state.doc.length,insert:'\n// New draft'},userEvent:'input.type'});
  assert(!select('#docname [data-saturation-badge$="A"]'),'a changed draft must lose the published badge');
  assert(select('#workspacePublish').textContent==='Review publication','The launcher must wait for review before promising an update');
  const extra='\nConclude P(a). QED.';
  view.dispatch({changes:{from:view.state.doc.length,insert:'\nFormulators 1.5. X().\nAxiom 1.6. X(a).\nTheorem 1.7. P(a).'+extra},userEvent:'input.type'});
  // A transient, non-JSON response must not make the selected history a
  // dead end. A stale revision, however, still requires a new review.
  const normalFetch = window.fetch;
  let comparisonStatus = 503, comparisons = 0;
  try {
    window.fetch=async(path,options)=>{
      if (!String(path).endsWith('/update-options')) return normalFetch(path,options);
      comparisons++;
      if (comparisonStatus===0) {
        comparisonStatus=200;
        throw Error('Connection interrupted');
      }
      if (comparisonStatus===200) return normalFetch(path,options);
      if (comparisonStatus===503) return new Response('Service unavailable',
        {status:503,headers:{'cf-error-type':'1102'}});
      return new Response('{"error":"Stale edition"}',{status:comparisonStatus});
    };
    await reviewPublication(cover);
    assert(comparisons===2 && select('.cloud-change').textContent.includes('HTTP 503') &&
      select('.cloud-change').textContent.includes('Cloudflare error 1102'),
      'Retry once and show the HTTP and edge failure codes');
    assert(select('.cloud-submit').textContent==='Try comparison again','Comparison can be retried');
    const fallback=select('.cloud-new-edition');
    assert(!fallback.hidden && fallback.textContent==='Publish v2 as a new edition','Keep the selected history');
    comparisonStatus=409;
    select('.cloud-submit').click();
    await until(()=>select('.cloud-change').textContent==='Stale edition');
    assert(comparisons===3 && fallback.hidden && !fallback.onclick,'A stale publication cannot retry or use the old action');
    comparisonStatus=0;
    select('.cloud-submit').click();
    await appear('.cloud-form .cloud-submit:enabled');
    assert(comparisons===5 && fallback.hidden,'Recover from a lost connection in the same review');
  } finally { window.fetch=normalFetch; }
  checkPublicationTarget('v1',fresh[0].id,true);
  assert(select('.cloud-submit').textContent==='Update v1','Adding primitives, axioms and theorems should preserve v1');
  // Simulate a private save whose reply never reached this tab. Then lose
  // the public response too. The update must be committed exactly once.
  const publicationPath='/api/publications/'+fresh[0].id;
  let stale=true, commits=0,receipts=0;
  try {
    window.fetch=async(path,options)=>{
      if (stale && String(path).startsWith('/api/drafts/') && options?.method==='PUT') {
        stale=false;
        const saved=JSON.parse(options.body);
        assert(saved.forPublication && !saved.structureReport,'Private publication save defers metadata');
        assert((await normalFetch(path,options)).status===200,'intervening identical save');
      }
      if(String(path)===publicationPath&&options?.method==='PUT'){
        const packet=JSON.parse(options.body);
        assert(packet.proofStats.kernel==='55'&&packet.python.kernel==='55'&&
          packet.proofStats.version===window.adaCheckerVersions['55'],'stale check or Python replay during an update')
      }
      if (String(path).includes('?receipt=')) receipts++;
      const response=await normalFetch(path,options);
      if (String(path)===publicationPath && options?.method==='PUT' && response.ok) {
        commits++;
        throw Error('Lost publication response');
      }
      return response;
    };
    select('.cloud-submit').click();
    await until(()=>select('.cloud-form > a'),30000);
    assert(!stale && commits===1 && receipts===1,'recover identical draft and confirm one update');
  } finally { window.fetch=normalFetch; }
  assert(select('.cloud-form h2').textContent==='Updated','In-place update failed: '+select('.cloud-form').innerText);
  const changed=await edition(fresh[0].id);
  checkEditionKernel(changed,'55');
  assert(testEditor.verdicts.join()==='confirmed,confirmed','missing v55 publication feedback');
  assert(changed.version==='v1'&&changed.editions.length===1&&changed.publishedAt===fresh[0].publishedAt&&
    !changed.adaGenerated&&changed.adaProofs.join()==='1.4'&&changed.proofStats.confirmed===2&&changed.pythonReady&&
    changed.raw.includes('// New draft')&&changed.raw.includes('Formulators 1.5. X().')&&
    changed.raw.includes('Axiom 1.6. X(a).')&&changed.raw.includes('Theorem 1.7. P(a).'),
    'An update should preserve the link, publication date and attribution while refreshing the manuscript and ZIP');
  select('.cloud-submit').click();
  await appear('#workspacePublish:enabled');
  // Generate the same previously handwritten deduction. The private save
  // can now establish authorship without publishing any private changes.
  const end=view.state.doc.length;
  assert(view.state.doc.toString().endsWith(extra),'Missing handwritten proof');
  view.dispatch({changes:{from:end-extra.length,to:end,insert:''},userEvent:'input.type'});
  select('#computeAllProofs').click();
  await until(()=>select('#stopCompute').disabled,30000);
  assert(view.state.doc.toString().endsWith(extra),'Generated proof must match the published proof');
  await appear('#workspaceSave[data-proof-save="saved"]');
  const draftId=new URL(location.href).searchParams.get('draft');
  const {draft:automatic}=await ADACloud.api('drafts/'+draftId+'?snapshot=1');
  assert(automatic.raw===await testEditor.saveSource(),'automatic save omitted proof text or metadata');
  assert(!(await edition(fresh[0].id)).adaGenerated,'automatic proof save changed public credit');
  view.dispatch({changes:{from:view.state.doc.length,insert:'\n// Private edit'},userEvent:'input.type'});
  const credit=new BroadcastChannel('ada-library-publications');
  let message;
  credit.onmessage=e=>{message=e.data};
  select('#workspaceSave').click();
  await until(()=>select('#workspaceSave:enabled')&&message,10000);
  credit.close();
  const credited=await edition(fresh[0].id);
  assert(message==='published'&&credited.raw===changed.raw&&credited.version==='v1'&&
    credited.adaGenerated&&credited.adaProofs.join()==='1.4,1.7',
    'A private save should restore matching public credits and refresh the catalogue without republishing');
  const at=view.state.doc.toString().indexOf('P(a).');
  assert(at>0,'Missing original axiom');
  view.dispatch({changes:{from:at,to:at+1,insert:'Q'},userEvent:'input.type'});
  await reviewPublication(cover);
  checkPublicationTarget('v2',fresh[0].id,true);
  assert(select('.cloud-submit').textContent==='Publish v2'&&select('.cloud-change').textContent.includes('1.2'),
    'An existing axiom change needs an explicit new version');
  // A genuinely different draft cannot be replaced. A separate copy can
  // continue in the reviewed version history without changing the title.
  const saved=(await ADACloud.api('drafts')).drafts.find(d=>d.title===cover.title);
  const remote=testEditor.saveSource()+'\n# Remote change';
  await ADACloud.api('drafts/'+saved.id,'PUT',{...saved,raw:remote});
  select('.cloud-submit').click();
  await appear('.cloud-dialog[aria-label="Draft versions differ"]');
  select('.cloud-cancel').click();
  await appear('#workspacePublish:enabled');
  assert((await edition(fresh[0].id)).editions.length===1,'cancel kept draft private');
  // Restore the previous axiom so the proof passes, then check the update path.
  view.dispatch({changes:{from:at,to:at+1,insert:'P'},userEvent:'input.type'});
  await reviewPublication(cover);
  checkPublicationTarget('v1',fresh[0].id,true);
  select('.cloud-submit').click();
  await appear('.cloud-dialog[aria-label="Draft versions differ"]');
  select('.cloud-submit').click();
  await appear('.cloud-dialog[aria-label="Updated"]');
  assert((await ADACloud.api('drafts/'+saved.id)).draft.raw===remote,'preserve divergent workspace draft');
  const latest=await edition(fresh[0].id);
  assert(latest.title===cover.title&&latest.editions.length===1&&latest.adaGenerated,'copy updated the reviewed edition');
  select('.cloud-submit').click();
  await appear('#workspacePublish:enabled');
  return {step:'first-publication',next:'../index.html'};
}
if(step>=24&&step<=26) {
  const selector=['#cards','#mapContent','#published-editions'][step-24];
  await appear(selector+' [data-saturation-badge$="A"]');
  // A catalogue request begun before publication must not overwrite a
  // newer response or make the page ignore the publication notification.
  const fetchOriginal=window.fetch;
  let release,requests=0;
  window.fetch=(url,options)=>{
    if(!String(url).startsWith('/api/publications')||++requests>1)return fetchOriginal(url,options);
    return new Promise(resolve=>{release=()=>resolve(Response.json({publications:[]}))});
  };
  const channel=new BroadcastChannel('ada-library-publications');
  channel.postMessage('published');
  await until(()=>release,2000);
  channel.postMessage('published');
  await until(()=>requests>=2,2000);
  release();
  await wait(200);
  checkBadge(select(selector));
  channel.close();
  window.fetch=fetchOriginal;
  return {step:'publication-refresh-'+document.body.dataset.page,next:['map.html','workspace.html','editor/index.html?new=1'][step-24]};
}
if(step===27) {
  await appear('.cm-content');
  if(select('#autoRecheck').getAttribute('aria-checked')==='true')select('#autoRecheck').click();
  usePublicationKernel('57');
  const cover={title:'Abbreviated proofs',summary:'Two laws of equality.'};
  const view=testEditor.view;
  view.dispatch({changes:{from:0,to:view.state.doc.length,insert:[
    'Theory 1 (Abbreviated proofs).',
    'Theorem 1.1. For any x we have x = x.',
    'Let x be arbitrary. Assume we are given F(x). Conclude F(x) by citation. We have shown x = x. We have shown that for any x, we have x = x. QED.',
    'Theorem 1.2. For any x, y if x = y then y = x.',
    'Assume we are given x = y. Conclude by Theorem 1.1 with x: x = x. Then y = x. QED.'
  ].join('\n')},userEvent:'input.type'});
  select('#editCover').click();
  await applyCover(cover);
  const source=view.state.doc.toString();
  await reviewPublication(cover);
  checkPublicationTarget('v1');
  select('.cloud-submit').click();
  await until(()=>select('.cloud-form > a')||select('.cloud-form h2')?.textContent==='Unconfirmed proofs',45000);
  const link=select('.cloud-form a[href*="publication.html"]');
  assert(link,'Failed to publish abbreviated proofs: '+select('.cloud-form').innerText);
  const published=await edition(new URL(link.href).searchParams.get('id'));
  checkEditionKernel(published,'57');
  assert(published.pythonReady&&published.proofStats.confirmed===2&&
    published.proofStats.stamps.join(',')==='1.1,1.2','both abbreviated proofs must pass before publishing');
  assert(published.raw.endsWith(source)&&view.state.doc.toString()===source,
    'publication must preserve the author’s proof text');
  const saved=JSON.parse(published.raw.match(/^\/\/ @proofs v1 (.+)$/m)[1]);
  assert(Object.keys(saved.replayLines||{}).length===2,'save both derivations with the manuscript');
  // An independent worker must verify the saved edition without the editor's
  // search engine. A forged assumption must never satisfy an abbreviation.
  const model=await window.adaReadingModel(published.raw,[]);
  // The editor now loads the standalone exporter only on a fallback.
  if(!window.adaCheckPythonEditionV57)await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='../assets/python-export-v57.js';
    script.onload=resolve;script.onerror=()=>reject(Error('Unable to load independent v57 verifier'));
    document.head.append(script)
  });
  const proof=await window.adaCheckPythonEditionV57(model);
  assert(proof.complete&&proof.confirmed===2&&proof.python,'standalone verification of the saved proofs');
  const plan=model.verification;
  const citation=plan.numbers[plan.lines.findIndex(line=>/^Prove F\(x\) by using citation$/i.test(line))];
  assert(plan.replayLines?.[citation]?.length,'missing replay for the citation');
  plan.replayLines[citation].unshift(['assume','[F[x]]']);
  const altered=await window.adaCheckPythonEditionV57(model);
  assert(!altered.complete&&!altered.python&&!altered.stamps.includes('1.1'),'rejected an extra premise');
  // The independent local scan may complete after the manuscript upload.
  let savedReading=published;
  for(let i=0;i<30&&savedReading.saturationBadge==null;i++){
    await wait(300);
    savedReading=await edition(published.id)
  }
  assert(savedReading.saturationKernel==='57'&&savedReading.saturationBadge?.startsWith('S')&&
    savedReading.editions[0].saturationBadge===savedReading.saturationBadge,
    'The saved v57 publication needs a matching grade. '+JSON.stringify([savedReading.structure,savedReading.saturationBadge]));
  select('.cloud-submit').click();
  await appear('#workspacePublish:enabled');
  // A comment shifts both stored command numbers. Confirmations should
  // survive the edit immediately and the saved steps must still verify.
  const packets=testEditor.packets;
  view.dispatch({changes:{from:view.state.doc.line(2).from,insert:'# A comment.\n'},userEvent:'input.type'});
  assert(testEditor.verdicts.join(',')==='confirmed,confirmed','comments must preserve live confirmations');
  const edited=await window.adaReadingModel(testEditor.saveSource(),[]);
  const moved=edited.verification;
  const renumbered=moved.numbers[moved.lines.findIndex(line=>/^Prove F\(x\) by using citation$/i.test(line))];
  assert(renumbered!==citation&&moved.replayLines?.[renumbered]?.length,'move saved deductions with their commands');
  const again=await window.adaCheckPythonEditionV57(edited);
  assert(again.complete&&again.confirmed===2&&testEditor.packets===packets,'saved steps must survive a comment edit');
  return {step:'abbreviated-proof-publication',next:'index.html?publication='+encodeURIComponent(published.id)};
}
if(step===28) {
  await appear('.cm-content');
  assert(select('#title').value==='Abbreviated proofs','reopen the published edition');
  const before=testEditor.saveSource(),verdicts=testEditor.verdicts.join(',');
  assert(verdicts==='confirmed,confirmed','load both published proofs');
  const complete=()=>{
    const current=window.adaCurrentStructure();
    return current?.structure==='S'&&current.saturationKernel==='57'&&select('#manuscriptStructure [data-structure=S]')&&current.structureLines.every(line=>
      !line||line.value==='S'&&!line.steps?.includes('?'));
  };
  await until(()=>window.adaCurrentStructure(),30000);
  assert(complete(),'the automatic scan must inspect all published steps');
  const scans=[],post=Worker.prototype.postMessage;
  Worker.prototype.postMessage=function(data,...options){
    if(data?.structureReplay)scans.push(data);
    return post.call(this,data,...options);
  };
  try {
    select('#assignBadges').click();
    await until(()=>select('#dialog').open&&select('#stopCompute').disabled,30000);
    const report=select('#dialog').innerText;
    assert(report.includes('Saturated')&&report.includes('Uniform')&&select('#dialog [data-structure=S]')&&!report.includes('Scan incomplete'),report);
    assert(complete()&&scans.some(p=>p.seconds===0&&p.searchLines?.length===0&&p.strictInsertion&&
       Object.keys(p.structureReplay).length===2),'scan the recorded deductions without searching');
    assert(testEditor.saveSource()===before&&testEditor.verdicts.join(',')===verdicts,
      'structure checks must leave the edition and proof verdicts unchanged');
    select('#close').click();
  } finally { Worker.prototype.postMessage=post; }
  return {step:'published-saturation-scan',next:'index.html?draft=missing-draft'};
}
if(step===29) {
  assert(select('.workspaceFailure')?.innerText.includes('Could not open this draft')&&
    !select('.cm-content,#editorSplash,html[data-editor-loading]'),
    'An unavailable private draft must expose only the error and recovery actions');
  // The curator has never published anything. All choices must come from
  // the public catalogue, including theories by the original test account.
  await ADACloud.api('register','POST',{username:'library_curator',password:'sample password for local tests'});
  return {step:'missing-draft',next:'../libraries.html?mine=1'};
}
// Each successful write loads a new document, which runs the next step.
// If a form stays on screen, fail here instead of timing out the whole suite.
async function libraryWrite(button) {
  await appear(button+':enabled');
  select(button).click();
  await wait(8000);
  throw Error('Expected to navigate after '+button);
}
const libraryName='Logic & proofs', libraryDescription='A < B and B < C.';
const choice=id=>'#libraryChoices input[type=checkbox][value="'+id+'"]';
if(step===30) {
  await appear('#newLibrary');
  select('#newLibrary').click();
  const {publications}=await ADACloud.api('publications');
  await appear(choice(publications[0].id));
  assert(publications.length>=2&&publications.every(p=>p.author==='paper_test')&&
    document.querySelectorAll('#libraryChoices input[type=checkbox]').length===publications.length,
    'offer each current theory once, including those published by other accounts');
  assert(!select('#libraryPublic').checked,'start with a private library');
  select('#libraryName').value=libraryName;
  select('#libraryName').dispatchEvent(new Event('input',{bubbles:true}));
  select('#libraryDescription').value=libraryDescription;
  select('#libraryPublic').click();
  for(const p of publications.slice(0,2))select(choice(p.id)).click();
  await libraryWrite('#saveLibrary');
}
if(step===31) {
  await appear('#cards .card');
  assert(select('#libraryTitle').textContent.trim()===libraryName&&
    document.body.textContent.includes(libraryDescription)&&document.querySelectorAll('#cards .card').length===2,
    'show the saved description and just the chosen theories');
  assert(select('#copyLibrary'),'public libraries offer a sharable link');
  await ADACloud.api('logout','POST',{});
  return {step:'library-created',next:'libraries.html'};
}
if(step===32) {
  await appear('#librarySearch');
  const search=select('#librarySearch');
  search.value='no matching library';
  search.dispatchEvent(new Event('input'));
  assert(!select('.libraryCard'),'filter the library list');
  search.value='@paper_test';
  search.dispatchEvent(new Event('input'));
  assert(select('.libraryCard'),'find a library by the author of one of its theories');
  return {step:'library-public',next:select('.libraryCard').getAttribute('href')};
}
if(step===33) {
  await appear('#cards .card');
  assert(!select('#editLibrary,#deleteLibrary')&&select('#copyLibrary')&&
    document.querySelectorAll('#cards .card').length===2,'a guest can read the collection without editing');
  return {step:'library-guest',next:'libraries.html?mine=1'};
}
if(step===34) {
  await appear('#newLibrary');
  select('#newLibrary').click();
  await appear('dialog[open] .cloud-form');
  select('[name=username]').value='library_curator';
  select('[name=password]').value='sample password for local tests';
  select('.cloud-form .cloud-submit').click();
  await appear('dialog[open] #libraryName');
  assert(select('#libraryName').value===''&&!select('#libraryPublic').checked,'sign-in resumes private library creation');
  select('#libraryForm [data-dismiss]').click();
  await appear('main a[href*="libraries.html?id="]');
  const link=[...document.querySelectorAll('main a[href*="libraries.html?id="]')].find(a=>a.textContent.includes(libraryName));
  assert(link,'find the saved library on return');
  return {step:'library-listed',next:link.getAttribute('href')};
}
if(step===35) {
  await appear('#editLibrary');
  select('#editLibrary').click();
  await appear('#libraryChoices input:checked');
  const selected=[...document.querySelectorAll('#libraryChoices input:checked')];
  assert(select('#libraryPublic').checked&&select('#libraryName').value===libraryName&&
    select('#libraryDescription').value===libraryDescription&&selected.length===2,
    'reopen the public library with its saved membership');
  select('#libraryName').value='Selected proofs';
  select('#libraryPublic').click();
  selected[0].click();
  await libraryWrite('#saveLibrary');
}
if(step===36) {
  await appear('#cards .card');
  const {libraries}=await ADACloud.api('libraries');
  const library=libraries.find(l=>l.id===new URLSearchParams(location.search).get('id'));
  assert(library?.mine&&!library.isPublic&&library.publicationIds.length===1&&
    select('#libraryTitle').textContent.trim()==='Selected proofs'&&document.querySelectorAll('#cards .card').length===1&&
    new URL(select('#cards .card').href).searchParams.get('id')===library.publicationIds[0],
    'persist name, privacy and membership edits with links to the original publication');
  assert(!select('#copyLibrary'),'private libraries do not invite sharing');
  const other=(await ADACloud.api('publications')).publications.find(p=>!library.publicationIds.includes(p.id));
  return {step:'library-private',next:'publication.html?id='+other.id};
}
if(step===37) {
  await appear('#addToLibrary');
  select('#addToLibrary').click();
  await appear('.libraryPicker .btn');
  select('.libraryPicker .btn').click();
  await appear('dialog[open] a.libraryText');
  const saved=select('dialog[open] a.libraryText');
  assert(saved.textContent.includes('Selected proofs'),'link to the chosen library without leaving the reader');
  return {step:'library-reader',next:saved.getAttribute('href')};
}
if(step===38) {
  await appear('#cards .card');
  assert(document.querySelectorAll('#cards .card').length===2,'add from another author’s reading page');
  select('#deleteLibrary').click();
  await libraryWrite('#confirmLibraryDelete');
}
if(step===39) {
  await appear('#newLibrary');
  assert(!(await ADACloud.api('libraries')).libraries.length&&
    (await ADACloud.api('publications')).publications.length>=2,'deleting a library keeps the published theories intact');
  return {step:'library-deleted'};
}
throw Error('Unrecognised browser step '+step);
