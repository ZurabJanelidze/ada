'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const page=document.body.dataset.page, current=THEORIES.find(t=>t.slug===page), base=current?'../':'';
const content=$('#content');
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const pict={
 libraries:'M3 4h4v16H3zM10 4h3v16h-3zM16 5l3-1 3 15-3 1z',
 plus:'M5 12h14M12 5v14',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
 team:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1c0-3 3-5 7-5s7 2 7 5v1m-1-15.5a3.5 3.5 0 0 1 0 7M18 14c2.4.7 4 2.5 4 5v1"/>',
 person:'<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="9" r="3"/><path d="M5.5 18.8c1.9-6 11.1-6 13 0"/>',
 arrow:'M5 12h14m-6-6 6 6-6 6',back:'M19 12H5m6-6-6 6 6 6',out:'M6 18 18 6M6 6h12v12',
 search:'<circle cx="10.5" cy="10.5" r="7.25"/><path d="m16.2 16.2 5 5"/>',
 grid:'M3.5 3.5h6.4v6.4H3.5zm10.6 0h6.4v6.4h-6.4zM3.5 14.1h6.4v6.4H3.5zm10.6 0h6.4v6.4h-6.4z',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
 check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.6 2.6 5.5-5.6"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.4 2"/>',
 file:'M6 3h8l5 5v13H5V3zM14 3v6h5M9 13h6M9 17h4',
 book:'M12 6v14c-3-2-6-2.5-10-1V5c4-1.5 7-1 10 1 3-2 6-2.5 10-1v14c-4-1.5-7-1-10 1',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',up:'m6 15 6-6 6 6',
 link:'M9.8 14.2c1.5 1.5 4 1.3 5.6-.3l4.1-4.1a4.1 4.1 0 0 0-5.8-5.8l-2.2 2.2M14.2 9.8c-1.5-1.5-4-1.3-5.6.3l-4.1 4.1a4.1 4.1 0 0 0 5.8 5.8l2.2-2.2',
 code:'m7.5 6-6 6 6 6m9-12 6 6-6 6M14 3l-4 18',
 x:'M6 6l12 12M18 6 6 18',menu:'M3 6h18M3 12h18M3 18h18',
 arguments:'<circle cx="6" cy="6" r="3"/><circle cx="18" cy="9" r="3"/><circle cx="9" cy="19" r="3"/><path d="m9 7 6 1.3M7 9l1.4 7M11 17l5-6"/>',
 map:'M9 3h6v5H9zM3 16h6v5H3zm12 0h6v5h-6zM12 8v4m-6 4v-4h12v4',
 write:'M15 5l4 4M4 20l4.5-1 12-12a2.8 2.8 0 0 0-4-4l-12 12L4 20zM12 20h9',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-5m0-3v-.2"/>',
 cap:'M2 9l10-5 10 5-10 5L2 9zM6 11v5q6 5 12 0v-5m4-2v7',
 copy:'M9 9h11v12H9zM5 16H3V3h12v2',
};
function icon(name,size=18){
 const d=pict[name];
 return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d.startsWith('<')?d:'<path d="'+d+'"/>'}</svg>`
}

const url=(t,id='')=>t.community
 ? base+'publication.html?id='+encodeURIComponent(t.slug)
 : base+'theories/'+t.slug+'.html'+(id?'#item-'+id:'');
const theoryById=id=>THEORIES.find(t=>t.n===Number(String(id).split('.')[0]));
const editorUrl=(t,id)=>base+'editor/index.html'+(t?'?theory='+t.slug+(id?'&amp;item='+id:''):'');
const home=base+'index.html';
const adaMark=cls=>`<span class="${cls}"><span>[</span>ADA<span>]</span></span>`;
const wordmark=adaMark('wordmark'),brand=adaMark('wordmark logo');
const labName=`<span class="labTitle"><em>Mathematical</em> <span>Theory Lab</span></span> ${wordmark}`;
const brandedText=text=>esc(text).replaceAll('[ADA]',wordmark);
function adaPortrait(sizeClass,alt=''){
 return `<span class="adaPortrait ${sizeClass}"><img src="${base}assets/ada-logo.png" width="2098" height="749" fetchpriority="high" alt="${esc(alt)}"></span>`
}
function shell(){
 const selected=current||page==='publication'?'index':page;
 function link(slug,label,symbol){
  const create=slug==='editor';
  return `<a href="${create?editorUrl():base+slug+'.html'}" ${create?'target="_blank" rel="noopener"':''} ${selected===slug?'aria-current="page"':''}>${symbol?icon(symbol,17):''}<span>${brandedText(label)}</span>${create?icon('out',14):''}</a>`;
 }
 function group(id,label,items){
  return `<div class="navGroup">
   <button type="button" class="navTrigger" aria-controls="${id}" aria-expanded="false">${label}${icon('down',15)}</button>
   <div class="navLinks" id="${id}" hidden>${items.join('')}</div>
  </div>`;
 }
 const links=group('navLab','The Lab',[
  link('index','Browse','grid'),link('libraries','Libraries','libraries'),link('editor','Create','write'),
  link('map','Theory map','map'),link('arguments','Argument mapper','arguments'),link('team','Meet the team','team'),
  link('milo','Train Milo','cap'),link('about','About','info')
 ])+group('navLearn','Learn',[
  link('manual','Documentation','book'),link('kernel','The [ADA] kernel','code'),
  link('deduction','Deduction rules','file'),
  link('tutorial','Tutorial','book'),link('masterclass','Masterclass','cap'),
  link('strategies/index','Proof strategies','book'),link('structure','Saturation and uniformity','info')
 ])+link('why','Why [ADA]?');
 $('#header').innerHTML=`<div class="wrap topRow">
 <a class="brand" href="${home}" aria-label="Mathematical Theory Lab [ADA] home">${adaPortrait('brandArt')}${brand}</a>
 <nav id="nav" aria-label="Main">${links}<a href="${base}workspace.html" class="mobileWorkspace" ${page==='workspace'?'aria-current="page"':''}>Workspace</a></nav>
 <div class="actions">
 ${page!=='index'?`<a class="small-search" title="Search the Lab" aria-label="Search the Lab" href="${home}#search">${icon('search',19)}</a>`:''}
 <a class="workspaceLink" href="${base}workspace.html" ${page==='workspace'?'aria-current="page"':''} aria-label="Workspace" title="Workspace">${icon('person',19)}<span>Workspace</span></a>
 <a class="btn dark" href="${editorUrl()}" target="_blank" rel="noopener">Open editor ${icon('out',17)}</a>
 <button class="mobMenu square" aria-label="Navigation" aria-controls="nav" aria-expanded="false">${icon('menu',22)}</button></div></div>`;
 const toggle=$('.mobMenu'), menu=$('#nav'), triggers=$$('#nav .navTrigger');
 let activeGroup=null;
 function showGroup(active){
  if(activeGroup===active)return;
  activeGroup=active;
  for(const button of triggers){
   button.setAttribute('aria-expanded',button===active);
   document.getElementById(button.getAttribute('aria-controls')).hidden=button!==active;
  }
 }
 for(const button of triggers)button.onclick=()=>{
  showGroup(activeGroup===button?null:button);
 };
 menu.addEventListener('keydown',e=>{
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
  const group=e.target.closest('.navGroup');
  if(!group)return;
  e.preventDefault();
  const button=group.querySelector('button'),items=Array.from(group.querySelectorAll('a'));
  showGroup(button);
  const up=e.key==='ArrowUp',at=items.indexOf(e.target);
  const next=at<0?(up?items.length-1:0):(at+(up?-1:1)+items.length)%items.length;
  items[next].focus();
 });
 function setMenu(open){
  if(!open)showGroup(null);
  menu.classList.toggle('shown',open);
  toggle.setAttribute('aria-expanded',open);
  toggle.innerHTML=icon(open?'x':'menu',22)
 }
 toggle.onclick=e=>{
  const open=!menu.classList.contains('shown');
  setMenu(open);
  if(open&&!e.detail)triggers[0].focus()
 };
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  if(activeGroup){activeGroup.focus();showGroup(null)}
  else if(menu.classList.contains('shown')){setMenu(false);toggle.focus()}
 });
 for(const type of ['focusin','click'])document.addEventListener(type,e=>{
  const mobileOpen=menu.classList.contains('shown');
  if((!activeGroup&&!mobileOpen)||e.composedPath().includes(toggle))return;
  if(!menu.contains(e.target)||(type==='click'&&e.target.closest('a'))){
   if(mobileOpen)setMenu(false);
   else showGroup(null);
  }else if(type==='focusin'&&!mobileOpen&&!activeGroup.parentElement.contains(e.target)){
   // On mobile, wait for the click so the next target stays under the finger.
   showGroup(null);
  }
 });
 window.matchMedia('(max-width:755px)').addEventListener('change',()=>setMenu(false));
 $('#footer').innerHTML=`<div class="wrap foot">
 <a class="footBrand" href="${home}">${labName}</a>
 <span>Assembler of Deductive Arguments</span>
 <span class="footRight"><a href="${base}map.html">Theory map</a><a href="${base}tutorial.html">Tutorial</a><a href="${base}about.html">About</a><a href="${base}privacy.html">Privacy</a><a href="${base}terms.html">Terms of Service</a>
 <a href="${base}workspace.html">Workspace</a><a href="${editorUrl()}" target="_blank" rel="noopener">Editor ${icon('out',14)}</a></span></div>`
}
shell();

const catalogueProofKinds=['Theorem','Lemma','Proposition','Corollary','Theorem-Definition'];
function status(t){
 if(t.community)return `<span class="status">${icon('book',16)}<span>${t.author?'@'+esc(t.author):'Published'}</span></span>`;
 const open=t.counts.Conjecture,proved=catalogueProofKinds.reduce((n,kind)=>n+(t.counts[kind]||0),0);
 return `<span class="status ${open?'pending':''}">${icon(open?'clock':'check',16)}${open?open+' conjectures':proved+' verified proofs'}</span>`
}
function illustration(t){
 if(!t.community)return `<img src="${base}assets/ada-${t.slug}.svg" alt="">`;
 const words=t.title.normalize('NFC').match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{M}\p{N}]+)*/gu)||[];
 const initials=words.map(word=>Array.from(word)[0]).join('').toUpperCase()||Array.from(t.title)[0];
 const day=t.dateCode?`<span class="markDate"><span>[</span>${t.dateCode}<span>]</span></span>`:'';
 return `<span class="monogram" style="--letters:${Array.from(initials).length}" aria-hidden="true"><span>[</span><span class="markText"><span class="initials">${esc(initials)}</span>${day}</span><span>]</span></span>`
}
function editionDetails(t){
 if(!t.community)return '';
 const date=t.dateLabel?'<time datetime="'+esc(t.publishedAt)+'">Published '+esc(t.dateLabel)+'</time>':'';
 return '<div class="edition-data">'+date+'<div class="edition-counts" data-edition="'+esc(t.slug)+'"></div></div>'
}
function structureBadgeHTML(record,scope='Theory'){
 return window.ADAStructure?.editionBadge(record,scope)?.outerHTML||''
}
// The reader for bundled books uses this older name.
const proofBadgeHTML=t=>structureBadgeHTML(t);
function publicationBadgesHTML(t){
 return structureBadgeHTML(t)
}
// Give the guide and the edition separate links, while keeping each card
// or map node a single layout item for the grid and inheritance arrows.
function badgedPublication(t,link){
 const badge=publicationBadgesHTML(t);
 return badge?`<div class="badgedPublication">${link}${badge}</div>`:link
}
function theoryCard(t,single){
 if(single)return `<a class="card ${t.community?'community':t.slug}" href="${url(t)}">
 <div class="thumb">${illustration(t)}</div>
 <div class="cardbody"><div class="cardheading"><h3>${brandedText(t.title)}</h3><span class="edition">${esc(t.v)}</span></div>
 <p>${brandedText(t.desc)}</p>${editionDetails(t)}
 <div class="meta">${status(t)}${t.sections?`<span class="bookSections">${icon('list',16)}${t.sections.length} sections</span>`:''}<span class="readEdition">Read theory ${icon('arrow',18)}</span></div>
 </div></a>`;
 return `<a class="card ${t.community?'community':t.slug}" href="${url(t)}">
 <div class="thumb">${illustration(t)}</div>
 <div class="cardbody"><div class="cardheading"><h3>${brandedText(t.title)}</h3>${icon('arrow',21)}</div><p>${brandedText(t.desc)}</p>${editionDetails(t)}
 <div class="meta">${status(t)}<span>${esc(t.v)}</span></div></div></a>`
}

// Keep published editions separate from the local statement index. Entry
// numbers and citations in that index are relative to the bundled books.
// Give each edition the same date on the card, map and imprint, even
// when readers visit from opposite sides of midnight.
const editionZone='Africa/Johannesburg';
const editionDate=new Intl.DateTimeFormat('en-GB',{timeZone:editionZone,day:'numeric',month:'long',year:'numeric'});
const editionDay=new Intl.DateTimeFormat('en-GB',{timeZone:editionZone,day:'2-digit',month:'2-digit',year:'numeric'});
function catalogue(publications=[]){
 const books=THEORIES.map(t=>({...t,parentIds:t.parentIds||t.parents.map(n=>theoryById(n)?.slug).filter(Boolean)}));
 const seen=new Set(books.map(t=>t.slug));
 for(const p of publications){
  if(!p||p.builtin||(p.latestId&&p.latestId!==p.id)||typeof p.id!=='string'||!/^[a-z0-9-]{1,64}$/i.test(p.id)||seen.has(p.id)||typeof p.title!=='string'||!p.title.trim())continue;
  const version=String(p.version??'');
  const parents=Array.isArray(p.parents)?p.parents.filter(id=>typeof id==='string'&&id!==p.id):[];
  const date=new Date(p.publishedAt);
  const dateLabel=p.publishedAt&&Number.isFinite(date.getTime())?editionDate.format(date):'';
  const dateCode=dateLabel?editionDay.format(date).split('/').reverse().join(''):'';
  books.push({id:p.id,slug:p.id,community:true,adaGenerated:p.adaGenerated===true,structure:p.structure,saturationVersion:p.saturationVersion,saturationBadge:p.saturationBadge,title:p.title.trim(),v:/^\d+$/.test(version)?'v'+version:version,
   extends:Array.isArray(p.extends)?p.extends.filter(id=>typeof id==='string'&&id!==p.id):[],
   parentIds:[...new Set(parents)],ancestorIds:Array.isArray(p.ancestors)?p.ancestors.filter(id=>typeof id==="string"):[],
   publishedAt:p.publishedAt,dateLabel,dateCode,proofStats:p.proofStats,deductions:p.deductions,desc:String(p.summary||''),author:String(p.author||'')});
  seen.add(p.id)
 }
 return books
}
// An editor in another tab has committed an edition. Always reload the
// authoritative edition list, including attribution, from the service.
function watchPublications(refresh){
 try{
  const channel=new BroadcastChannel('ada-library-publications');
  channel.onmessage=event=>{if(event.data==='published')refresh()}
 }catch{} // Restoring the page or switching back to it also reloads the list.
}
function liveCatalogue(render){
 const notice=$('#catalogueNotice');
 function show(books,aliases={}){
  render(books,new Map(Object.entries(aliases)));
  notice.innerHTML=books.length?'':'No theories have been published yet. <a href="workspace.html">Go to your workspace</a> to publish the first one.';
 }
 if(!/^https?:$/.test(location.protocol)){show(catalogue());return}
 let pending;
 async function load(){
  pending?.abort();
  notice.textContent='Loading published theories…';
  const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),12000);
  pending=controller;
  try{
   const response=await fetch('/api/publications'+(page==='map'?'?map=1':''),{cache:'no-store',signal:controller.signal});
   if(!response.ok)throw Error();
   const data=await response.json();
   if(!Array.isArray(data.publications))throw Error();
   if(pending===controller)show(catalogue(data.publications),data.aliases)
  }catch{
   if(pending!==controller)return;
   notice.innerHTML='Unable to load published theories. <button type="button">Try again</button>';
   notice.querySelector('button').onclick=load
  }finally{clearTimeout(timeout);if(pending===controller)pending=null}
 }
 watchPublications(load);
 load();
 window.addEventListener('pageshow',e=>{if(e.persisted)load()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()})
}

function norm(v){return String(v).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[–—-]/g,' ').replace(/\s+/g,' ').trim()}
function resultsFor(query,only,kind){
 const s=norm(query); const terms=s.split(' ').filter(Boolean);
 const matches=[];
 for(const e of INDEX){
  const [id,title,ty,src,section,sub]=e;
  const t=theoryById(id);
  if(!t||only&&only!==t||kind&&kind!==ty)continue;
  const name=norm(title),text=norm([ty,id,title,section,sub,src,t.title].join(' '));
  if(!terms.every(v=>text.includes(v)))continue;
  const rank= !s?0:id===s||name===s||norm(ty+' '+id)===s?1:name.startsWith(s)||id.startsWith(s+'.')?2:name.includes(s)?3:terms.every(v=>name.includes(v))?4:norm(src).includes(s)?5:6;
  matches.push({e,rank})
 }
 return matches.sort((a,b)=>a.rank-b.rank).map(x=>x.e)
}
function hit(e,local=false){
 const [id,name,kind,src,section,sub]=e,t=theoryById(id);
 return `<a class="hit" href="${local?'#item-'+id:url(t,id)}"><span class="hitType ${t.slug}">${local?'':t.title+' · '}${kind} ${id}</span>
 <span class="hitText"><strong>${esc(name)}</strong><span>${esc(section)}${sub?' / '+esc(sub):''}</span></span>${icon('right',17)}</a>`
}
function searchbox(placeholder,id='query'){
 return `<div class="searchbox">${icon('search',21)}<input type="search" id="${id}" aria-label="${placeholder}" placeholder="${placeholder}" autocomplete="off" spellcheck="false"><button type="button" class="clear square" hidden aria-label="Clear search">${icon('x')}</button><kbd>/</kbd></div>`
}
function hotkeys(input,escape){
 document.addEventListener('keydown',e=>{
  if((e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')){
   e.preventDefault();input.focus();input.select()
  }
  if(e.key==='Escape'&&document.activeElement===input)escape()
 })
}
function moreHits(el,hits,local=false){
 let cursor=0;
 const more=()=>{const end=Math.min(hits.length,cursor+32);el.insertAdjacentHTML('beforeend',hits.slice(cursor,end).map(e=>hit(e,local)).join(''));cursor=end;
  if(cursor<hits.length){
    let button=document.createElement('button');button.className='btn nextHits';button.textContent='Show more results';button.onclick=()=>{button.remove();more()};el.append(button)
  }};
 more()
}
function fitLabTitle(){
 // Measure the two lines at the same size in the browser's actual serif face.
 // The ratio stays valid when the heading resizes with its container.
 const top=$('.hero h1 .labTitle em'),bottom=top.nextElementSibling;
 const width=top.getBoundingClientRect().width;
 if(width)top.style.fontSize=bottom.getBoundingClientRect().width/width+'em';
}
function library(){
 content.innerHTML=`<div class="wrap">
 <section class="hero">
  <div class="heroText"><h1>${labName}</h1>
  <p>An encyclopedia of formalized mathematics. Explore theories, trace proofs and work directly in the ${wordmark} editor. <a class="tutorialInvite" href="tutorial.html#first-proof">Try your first proof ${icon('arrow',16)}</a></p>
  ${searchbox(INDEX.length?'Search theories, definitions, theorems…':'Search by title, author or keyword…')}
  <div id="catalogueTotals" role="group" aria-label="Totals for all current theories" hidden>
   <dl>
    <div title="Distinct publishing accounts"><dt>Authors:</dt><dd></dd></div>
    <div title="Latest edition of each theory"><dt>Theories:</dt><dd></dd></div>
    <div title="${esc(window.adaEditionStats.formulatorTitle)}"><dt>Formulators:</dt><dd></dd></div>
    <div title="Includes axiom-definitions"><dt>Axioms:</dt><dd></dd></div>
    <div title="Theorems include lemmas, propositions, corollaries and theorem-definitions. A single number means every theorem has a confirmed proof."><dt>Theorems/Proofs:</dt><dd></dd></div>
    <div title="Deductions in this edition’s proofs. In v60 a rewrite applying several rules counts once."><dt>Deductions:</dt><dd></dd></div>
   </dl>
  </div></div>
  ${adaPortrait('heroArt','A woman with a glowing graph on her face holds a diamond of connected points')}
 </section>
 <section class="collection" id="collection" aria-labelledby="ctitle">
 <div class="bar"><h2 id="ctitle">Theories</h2>
 <a class="librariesLink" href="libraries.html">${icon('libraries',17)} Libraries</a>
 <div class="viewSwitch" aria-label="View" role="group">
 <button id="grid" aria-label="Grid view" title="Grid view" aria-pressed="true">${icon('grid',18)}</button><button id="list" aria-label="List view" title="List view" aria-pressed="false">${icon('list',18)}</button></div></div>
 <div id="cards" class="grid"></div><div id="catalogueNotice" role="status"></div>
 <div id="results" hidden><div class="resultTop"><span id="total" role="status"></span><select aria-label="Filter by entry type" id="filter"><option value="">All entries</option>${[...new Set(INDEX.map(e=>e[2]))].sort().map(k=>'<option value="'+k+'">'+k+(k==='Formulators'?'':'s')+'</option>').join('')}</select></div><div id="hits"></div></div>
 </section></div>`;
 fitLabTitle();
 let books=[],view='grid';
 const field=$('#query'),cards=$('#cards'),clear=$('.clear'),filter=$('#filter');
 function switchView(mode){
  view=mode;
  cards.className=mode;
  for(const k of ['list','grid'])$('#'+k).setAttribute('aria-pressed',k===mode);
  try{localStorage.setItem('ada-library-view',mode)}catch{}
 }
 ['grid','list'].forEach(mode=>$('#'+mode).onclick=()=>switchView(mode));
 try{if(localStorage.getItem('ada-library-view')==='list')switchView('list')}catch{}
 function update(){
  const q=field.value.trim();
  clear.hidden=!q;$('kbd').hidden=!!q;
  const words=norm(q).split(' ');
  const ts=books.filter(t=>{
   if(!q||t.n&&norm('Theory '+t.n)===norm(q))return true;
   const text=norm([t.title,t.community?'@'+t.author:t.author,t.v,t.community?t.desc:''].join(' '));
   return words.every(w=>text.includes(w))
  });
  const single=ts.length===1;
  cards.className=single?'single':view;
  cards.innerHTML=ts.map(t=>badgedPublication(t,theoryCard(t,single))).join('');
  cards.hidden=!ts.length;
  window.adaEditionStats?.cards(cards,ts);
  $('#ctitle').textContent=q?'Search results':single?'Published theory':'Theories';
  $('.viewSwitch').hidden=ts.length<2;
  $('#results').hidden=!q||!books.length;
  if(!q){filter.value='';return}
  if(!books.length)return;
  const matches=resultsFor(q,null,filter.value);
  $('#total').textContent=matches.length===1?'1 entry':matches.length+' entries';
  $('#results').hidden=!!ts.length&&!matches.length&&!filter.value;
  $('.resultTop').hidden=!INDEX.length;
  $('#hits').innerHTML=matches.length||ts.length?'':'<p class="message" role="status">No matches. Try another title, author or keyword.</p>';
  moreHits($('#hits'),matches)
 }
 function locationQuery(){
  const h=location.hash;
  if(h.startsWith('#search=')){try{field.value=decodeURIComponent(h.slice(8))}catch{}}
  if(h==='#search'){field.focus();field.select()}
  update()
 }
 function remember(){
  try{history.replaceState(null,'',location.pathname.split('/').pop() && !location.search && location.protocol!=='file:' ? location.pathname+(field.value?'#search='+encodeURIComponent(field.value):'') : location.href.split('#')[0]+(field.value?'#search='+encodeURIComponent(field.value):''))}catch{}
 }
 function reset(){field.value='';update();remember();field.focus()}
 field.oninput=()=>{update();remember()};filter.onchange=update;
 field.onkeydown=e=>{if(e.key==='Enter'&&field.value.trim()){let first=$('.card')||$('.hit');if(first)first.click()}};
 clear.onclick=reset;hotkeys(field,reset);
 liveCatalogue(all=>{
  books=all;
  window.adaEditionStats?.totals($('#catalogueTotals'),books);
  update()
 });
 locationQuery();
 window.addEventListener('pageshow',locationQuery)
}

function mapPage(){
 content.innerHTML=`<div class="wrap inner mapPage">
 <div class="crumb"><a href="index.html">Lab</a>${icon('right',14)}Theory map</div>
 <h1>Theory map</h1></div>`;
 const map=createTheoryMap($('.mapPage'),{
  focus:new URLSearchParams(location.search).get('focus'),
  onChange({focus}){
   const href=new URL(location.href);
   if(focus)href.searchParams.set('focus',focus);
   else href.searchParams.delete('focus');
   try{history.replaceState(null,'',href)}catch{}
  }
 });
 liveCatalogue(map.render)
}

// The full Lab and the open library share the same renderer. A library
// supplies its own authorised snapshot and owns the map's lifetime.
function createTheoryMap(host,{members=null,mode='diagramView',focus='',onChange}={}){
 const $=selector=>host.querySelector(selector), $$=selector=>host.querySelectorAll(selector);
 host.insertAdjacentHTML('beforeend',`
 <p class="lead" id="mapDescription"></p>
 <div class="mapControls" hidden>
  <label for="scope">Focus on</label><select id="scope"></select>
  <select id="scopeDirection" aria-label="Inheritance direction" hidden>
   <option value="both">Both directions</option>
   <option value="inherits">Inherits</option>
   <option value="inheritors">Inherited by</option>
  </select>
  <div class="viewSwitch" aria-label="Map view" role="group">
   <button id="diagramView" aria-label="2D diagram view" title="2D diagram" aria-pressed="true">2D</button>
   <button id="spaceView" aria-label="Interactive 3D view" title="Interactive 3D map" aria-pressed="false">3D</button>
   <button id="tableView" aria-label="List view" title="List view" aria-pressed="false">${icon('list')}</button>
  </div>
 </div>
 <div id="mapContent"></div>
 ${members?'':'<div id="catalogueNotice" role="status"></div>'}`);
 const scope=$('#scope'), direction=$('#scopeDirection'), el=$('#mapContent');
 const number=new Intl.NumberFormat('en-GB');
 function mapCounts(t){
  // Use this edition's own declarations, even when a link points through a
  // previous edition. A missing report must not suggest an axiom-free theory.
  const count=(key,kinds)=>t.community?t.proofStats?.[key]:
    t.counts&&kinds.reduce((n,kind)=>n+(t.counts[kind]||0),0);
  const axioms=count('axioms',['Axiom','Definition','Axiom-Definition']);
  const theorems=count('theorems',catalogueProofKinds);
  const {formulators,formulatorTitle}=window.adaEditionStats;
  const vocabulary='<span class="mapFormulators" title="'+esc(formulatorTitle)+'"><b>'+
    formulators(t.proofStats)+'</b> formulators</span>';
  const term=(n,name)=>'<span><b>'+number.format(n)+'</b> '+name+(n===1?'':'s')+'</span>';
  const text=[axioms,theorems].every(n=>Number.isSafeInteger(n)&&n>=0)
   ?vocabulary+' '+term(axioms,'axiom')+' '+term(theorems,'theorem'):'Counts unavailable';
  return '<span class="mapCounts">'+text+'</span>'
 }
 let books=[],aliases=new Map(),observer,space,requested=focus;
 function update(){
  observer?.disconnect();
  if(space&&(mode!=='spaceView'||!books.length)){space.dispose();space=null}
  for(const badge of $$('.mapControls > .structureBadge'))badge.remove();
  host.classList.toggle('spatial',mode==='spaceView'&&!!books.length);
  if(!books.length){el.replaceChildren();return}
  for(const button of $$('.mapControls .viewSwitch button'))button.setAttribute('aria-pressed',button.id===mode);
  const selected=scope.value;
  direction.hidden=!selected;
  if(!selected)direction.value='both';
  const both=direction.value==='both';
  const extensionKey=$('#mapDescription .mapExtensionKey');
  if(extensionKey)extensionKey.hidden=!both;
  const byId=new Map(books.map(t=>[t.slug,t]));
  if(selected)scope.insertAdjacentHTML('afterend',publicationBadgesHTML(byId.get(selected)));
  const children=new Map(books.map(t=>[t.slug,[]]));
  const extendedBy=new Map(books.map(t=>[t.slug,[]]));
  for(const t of books){
   for(const id of t.parentIds)children.get(id)?.push(t.slug);
   for(const id of t.extends)extendedBy.get(id)?.push(t.slug)
  }
  const visible=new Set();
  function follow(next){
   const queue=[selected],seen=new Set();
   while(queue.length){
    const id=queue.pop();
    if(seen.has(id)||!byId.has(id))continue;
    seen.add(id);visible.add(id);
    for(const other of next(id))queue.push(other)
   }
  }
  if(direction.value!=='inheritors')follow(id=>byId.get(id).parentIds);
  if(direction.value!=='inherits')follow(id=>children.get(id));
  // Extensions are separate lines of development, never inheritance.
  if(both){
   follow(id=>byId.get(id).extends);
   follow(id=>extendedBy.get(id));
  }
  // Trim links as well as cards so list entries, tooltips and 3D arrows
  // agree even when a descendant also inherits an unrelated theory.
  const inView=id=>visible.has(id);
  const list=books.filter(t=>!selected||inView(t.slug)).map(t=>both?t:{
   ...t,parentIds:t.parentIds.filter(inView),extends:[]
  });
  const label=id=>byId.get(id)?.title||'Unavailable edition';
  const links=ids=>(both?ids:ids.filter(inView)).map(id=>{
   const book=byId.get(id);
   return book?`<a href="${url(book)}">${esc(book.title)}</a>${publicationBadgesHTML(book)}`:'Unavailable edition'
  }).join(', ')||'—';
  const extensions=t=>both?[['Extends',t.extends],['Extended by',extendedBy.get(t.slug)]].filter(([,ids])=>ids.length):[];
  const relations=t=>[t.outsideLibrary?'Prerequisite outside this library':'',
   ...[['Inherits',t.parentIds],...extensions(t)].filter(([,ids])=>ids.length)
    .map(([kind,ids])=>kind+' '+ids.map(label).join(', '))].filter(Boolean).join('. ');
  function showList(){
   el.innerHTML=`<div class="mapList"><div class="mapRow mapLabels"><span>Publication</span><span>Inherits</span><span>Inherited by</span></div>${list.map(t=>`
    <div class="mapRow"><span><span class="mapPublication"><a class="mapTitle" href="${url(t)}">${brandedText(t.title)} <small>${esc(t.v)}</small>${mapCounts(t)}</a>${publicationBadgesHTML(t)}</span>
    ${t.outsideLibrary?'<small class="mapOutsideLabel">Outside this library</small>':''}
    ${extensions(t).map(([kind,ids])=>`<span class="mapExtension"><b>${kind}</b> ${links(ids)}</span>`).join('')}</span>
    <div><strong>Inherits</strong> ${links(t.parentIds)}</div>
    <div><strong>Inherited by</strong> ${links(children.get(t.slug))}</div></div>`).join('')}</div>`
  }
  if(mode==='tableView'){showList();return}
  if(mode==='spaceView'){
   space??=window.adaSpatialMap(el,{esc,icon,mapCounts,url,publicationBadgesHTML});
   space.update(list,aliases,selected,both);
   return
  }
  const rows=window.adaMapLayers(list);
  if(!rows){
   // Dependencies between earlier editions can reverse a series order.
   $('#diagramView').setAttribute('aria-pressed','false');
   $('#tableView').setAttribute('aria-pressed','true');
   showList();return
  }
  el.innerHTML=`<div class="graph" tabindex="0" role="region" aria-label="Scrollable theory map">
   <div class="mapCanvas"><svg class="edges" aria-hidden="true"></svg>
   ${rows.flat().map(t=>badgedPublication(t,`<a class="mapnode ${t.outsideLibrary?'mapOutside ':''}${t.community?'community':t.slug} ${t.slug===selected?'chosen':''}" href="${url(t)}"
      title="${esc([t.title,t.v,t.author,relations(t)].filter(Boolean).join(' · '))}">
      <span class="mapArt">${illustration(t)}</span>
      <span class="nodeText"><strong>${brandedText(t.title)}</strong><small>${esc(t.v)}</small>${mapCounts(t)}</span>
      ${icon('arrow',17)}<span class="visuallyHidden">${esc(relations(t))}</span>
    </a>`)).join('')}</div></div>
   <p class="mapNote" hidden>Scroll sideways to see the full map, or switch to list view.</p>`;
  const graph=el.querySelector('.graph'),canvas=el.querySelector('.mapCanvas'),edges=el.querySelector('.edges');
  const nodes=new Map(rows.flat().map((t,i)=>[t.slug,canvas.children[i+1]]));
  const widest=Math.max(1,...rows.map(row=>row.length));
  // Reuse a lane only when two spans are disjoint. This keeps long edges
  // distinct down the sides and crowded bends separate between rows.
  function lane(lanes,a,b){
   const lo=Math.min(a,b),hi=Math.max(a,b);
   let i=0;
   while(lanes[i]?.some(([l,r])=>lo<=r&&hi>=l))i++;
   (lanes[i]??=[]).push([lo,hi]);
   return i
  }
  const slots=new Map(),routes=[],left=[],right=[];
  rows.forEach((row,level)=>row.forEach((t,i)=>{
   const above=[...new Set([...t.parentIds,...t.extends])].filter(id=>slots.has(id));
   const x=row.length===1&&above.length===1?slots.get(above[0]).x:i-(row.length-1)/2;
   slots.set(t.slug,{x,node:nodes.get(t.slug),level,incoming:[],outgoing:[]})
  }));
  // Reserve separate ports even when a pair shares both relations.
  // The lanes run from the earlier theory to the later one. Only the
  // extension arrows traverse them in reverse.
  for(const t of list){
   const to=slots.get(t.slug);
   for(const [kind,ids] of [['inherit',t.parentIds],['extends',t.extends]])for(const id of ids){
    const from=slots.get(id);
    if(!from)continue;
    const up=kind==='extends';
    const edge={from,to,kind,up,source:up?t.slug:id,target:up?id:t.slug};
    from.outgoing.push(edge);to.incoming.push(edge);routes.push(edge)
   }
  }
  for(const edge of routes){
   const {from,to}=edge;
   if(to.level===from.level+1)continue;
   const sum=from.x+to.x;
   edge.left=sum<0||sum===0&&left.length<=right.length;
   edge.rail=lane(edge.left?left:right,from.level,to.level-1)
  }
  const minWidth=Math.max(...Array.from(slots.values(),s=>32+12*(Math.max(s.incoming.length,s.outgoing.length)-1)));
  let prevWidth=0;
  function layout(){
   const width=graph.clientWidth;
   if(!width||width===prevWidth)return;
   prevWidth=width;
   const small=width<570, gap=small?12:widest>2?24:46;
   const side=Math.max(small?10:36,10+Math.max(left.length,right.length)*10);
   const available=(width-side*2+gap)/Math.max(2,widest)-gap;
   const w=Math.max(minWidth,small?Math.min(175,Math.max(121,available)):Math.min(310,Math.max(220,available)));
   canvas.classList.toggle('compact',small);
   canvas.classList.toggle('narrow',!small&&w<290);
   // Allow counts to wrap on narrow screens. Measure once per layout so
   // every arrow still begins and ends at the edge of its node.
   for(const node of nodes.values())Object.assign(node.style,{width:w+'px',height:'auto'});
   const h=Math.ceil(Math.max(small?124:88,...Array.from(nodes.values(),node=>node.getBoundingClientRect().height)));
   const step=w+gap,W=Math.max(width,widest*step-gap+2*side);
   const center=s=>W/2+s.x*step;
   for(const edge of routes)if(edge.rail!=null){
    const inset=10+edge.rail*10;
    edge.via=edge.left?inset:W-inset
   }
   // Keep the ports in visual order, including connections around the sides.
   function ports(slot,group,other,key){
    if(!group.length)return;
    const target=e=>e.via??center(e[other]);
    group.sort((a,b)=>target(a)-target(b));
    const aligned=group.findIndex(e=>target(e)===center(slot));
    const radius=w/2-16;
    const canAlign=aligned>=0&&Math.max(aligned,group.length-1-aligned)*12<=radius;
    const origin=canAlign?aligned:(group.length-1)/2;
    const delta=Math.min(46,radius/Math.max(1,origin,group.length-1-origin));
    group.forEach((e,i)=>{e[key]=center(slot)+(i-origin)*delta})
   }
   for(const s of slots.values()){
    ports(s,s.incoming,'from','end');
    ports(s,s.outgoing,'to','start')
   }
   // A conflicting layout preference can require an outside lane.
   const bands=[[],...rows.map(()=>[])],bends=[];
   const extra=routes.some(e=>e.up)?8:0;
   function bend(level,x1,x2){
    const part={level,x1,x2};
    if(x1!==x2)bends.push(part);
    return part
   }
   for(const e of routes)e.bends=e.via==null?[bend(e.from.level,e.start,e.end)]:
    [bend(e.from.level,e.start,e.via),bend(e.to.level-1,e.via,e.end)];
   // Turn the outermost port first so outgoing branches do not cross.
   const priority=b=>b.x2>b.x1?W-b.x1:b.x1;
   bends.sort((a,b)=>priority(a)-priority(b));
   for(const b of bends)b.track=lane(bands[b.level+1],b.x1,b.x2);
   const pad=small?12:32;
   const outside=band=>band.length?32+band.length*10:0;
   const tops=[pad+outside(bands[0])];
   for(let i=1;i<rows.length;i++)
    tops.push(tops[i-1]+h+(small?54:62)+extra+Math.max(0,bands[i].length-1)*10);
   const H=tops.at(-1)+h+pad+outside(bands.at(-1));
   canvas.style.width=W+'px';canvas.style.height=H+'px';
   edges.setAttribute('viewBox',`0 0 ${W} ${H}`);
   el.querySelector('.mapNote').hidden=W<=width+1;
   for(const s of slots.values())Object.assign(s.node.style,{
    left:(center(s)-w/2)+'px',top:tops[s.level]+'px',height:h+'px'
   });
   // The shaft ends inside the head. Leave a straight run after every
   // bend so even a very wide fan has a clean, vertical terminal tangent.
   const marker=id=>`<marker id="${id}" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" refX="7" refY="6" orient="auto">
    <path d="M1 1.4L11 6 1 10.6 2.8 6Z" fill="currentColor"/></marker>`;
   let lines=`<defs>${marker('mapHead')}${marker('mapExtensionHead')}</defs>`;
   for(const e of routes){
    const dir=e.up?-1:1,x=e.up?e.end:e.start,y=e.up?tops[e.to.level]:tops[e.from.level]+h;
    let path=`M${x} ${y}`;
    for(const bend of e.up?[...e.bends].reverse():e.bends){
     const {level,track}=bend;
     const [x1,x2]=e.up?[bend.x2,bend.x1]:[bend.x1,bend.x2];
     if(x1===x2)continue;
     const middle=level<0?pad+16+track*10:tops[level]+h+(small?22:26)+extra+track*10;
     const r=Math.min(small?11:14,Math.abs(x2-x1)/2),dx=Math.sign(x2-x1)*r,dy=dir*r;
     const outside=e.from.level>=e.to.level;
     const enter=outside&&bend===e.bends[0]?-dy:dy,leave=outside&&bend===e.bends[1]?-dy:dy;
     path+=` V${middle-enter} q0 ${enter} ${dx} ${enter} H${x2-dx} q${dx} 0 ${dx} ${leave}`
    }
    path+=` V${e.up?tops[e.from.level]+h+8:tops[e.to.level]-8}`;
    // A narrow halo distinguishes crossings from junctions.
    lines+=`<path d="${path}" fill="none" stroke="#fffcfe" stroke-width="6"/>
     <path class="mapEdge" data-kind="${e.kind}" data-from="${esc(e.source)}" data-to="${esc(e.target)}"
      d="${path}" marker-end="url(#${e.up?'mapExtensionHead':'mapHead'})"/><circle data-kind="${e.kind}" cx="${x}" cy="${y}" r="3"/>`
   }
   edges.innerHTML=lines;
   graph.scrollLeft=(slots.has(selected)?center(slots.get(selected)):W/2)-width/2
  }
  layout();
  observer=new ResizeObserver(layout);
  observer.observe(graph)
 }
 direction.onchange=update;
 scope.onchange=()=>{
  requested=scope.value;
  onChange?.({mode,focus:requested});
  update()
 };
 for(const id of ['diagramView','spaceView','tableView'])$('#'+id).onclick=()=>{
  mode=id;
  onChange?.({mode,focus:scope.value});
  update()
 };
 function render(all,editionAliases,includePrerequisites=false){
  aliases=editionAliases;
  const projection=window.adaMapProjection(all,aliases,members,includePrerequisites);
  const {hasPins,outside}=projection;
  books=projection.books;
  const hasExtensions=books.some(t=>t.extends.length);
  $('.mapControls').hidden=!books.length;
  const description=$('#mapDescription');
  description.innerHTML=!books.length?'':books.length===1
   ?(members?'Switch to 3D to explore this theory’s sections.':
     esc(books[0].title)+publicationBadgesHTML(books[0])+' has no dependencies. Switch to 3D to explore its sections.')
   :members&&!hasExtensions&&!books.some(t=>t.parentIds.length)?'These theories have no direct links within this library.'
   :(hasExtensions?'<span class="mapInheritKey"><span aria-hidden="true">↓</span> Inheritance</span> points to the theory that inherits. '+
    '<span class="mapExtensionKey"><span class="mapExtendKey"><span aria-hidden="true">↑</span> Extends</span> points back to the earlier theory.</span>':
    'Arrows point from a theory to the theories that inherit it.')+
    (hasPins?' The map shows the latest editions. Open a theory to see the exact editions it inherits.':'');
  if(outside&&includePrerequisites)
   description.insertAdjacentHTML('beforeend','<span class="mapOutsideKey"> Dashed borders mark prerequisites outside this library.</span>');
  const currentId=aliases.get(requested)||requested;
  scope.replaceChildren(new Option(members?(outside&&includePrerequisites?'All shown theories':'All in this library'):'All theories',''));
  for(const t of books)scope.add(new Option([t.title,t.v,t.community?t.author:'',t.outsideLibrary?'Outside library':''].filter(Boolean).join(' · '),t.slug));
  if(books.some(t=>t.slug===currentId))scope.value=currentId;
  if(requested&&scope.value!==requested)scope.onchange();
  else update();
  return outside
 }
 function dispose(){
  observer?.disconnect();
  space?.dispose();
  host.classList.remove('spatial');
  host.replaceChildren()
 }
 return {render,dispose}
}

function aboutPage(){
 content.innerHTML=`<div class="wrap inner">
 <div class="crumb"><a href="index.html">Lab</a>${icon('right',14)}About</div>
 <div class="info">
  <div><h1>${labName}</h1>
  <p class="lead">Read a proof, inspect its source or publish a theory that others can build on.</p>
  <p>${wordmark} stands for Assembler of Deductive Arguments, a proof system developed by Zurab Janelidze. Each theory introduces its own notation, definitions and results. The <a href="map.html">theory map</a> shows how one theory inherits results from another.</p>
  <h2>Learning the v60 rules</h2>
  <p>In <a href="manual.html#v60">the first joint deduction</a>, two rules use the same fact. Both can run in one rewrite. A third rule needs the two results, so it must wait. Try <a href="tutorial.html#together">the exercise</a>, then compare <a href="deduction.html#rewriting">rewriting</a> with introduction by equality.</p>
  <p>Choose Ada’s portrait and ask “What’s new in v60?” or paste a badge such as <b>S2I1A</b>. To see where the numbers come from, <a href="structure.html#try-a-replacement">change the inputs of a replacement</a>.</p>
  <h2>Following a proof</h2>
  <p>Search the <a href="index.html#search">Lab</a> by title, author or keyword. Open an edition to read the typeset theory, search its statements and expand individual proofs. You can also inspect its source and see which theories it inherits. Choose <b>Open in editor</b> to check its proofs or <b>Download .ada</b> to keep a local copy.</p>
  <p>To replay the proofs offline, choose <b>Download → Python sources (.zip)</b>. The Lab prepares the ZIP at publication so you can download it immediately. It includes <b>ada.py</b> and a separate Python file for the selected edition and each edition it inherits. Extract the ZIP, keep the files together and run the Python 3 command in <b>README.txt</b>. This file also identifies any inherited editions whose published statements serve as premises in the download.</p>
  <p>Opening a saved file restores its proof status. Use <b>Recheck all</b> for a fresh check. When you publish or update an edition, your browser reuses matching confirmations and checks any remaining local proofs. It matches inherited statements to their published editions without rerunning those proofs. If you used proof search, insert the generated steps before publishing. A failed check keeps the draft private. Each edition keeps its results. The Lab can also check the published source independently.</p>
  <p>Each edition counts its own declarations. A formulator count of <b>5+2</b> means that theorem-definitions introduced two new formulators. The other five came from declarations such as <b>Formulators</b>, axioms and axiom-definitions. Axiom-definitions count as axioms. The theorem total includes lemmas, propositions, corollaries and theorem-definitions. Conjectures are listed separately. Only theorems that pass the check count as confirmed.</p>
  <h2>Publishing a theory</h2>
  <p>Sign in to your <a href="workspace.html">workspace</a> and choose <b>New theory</b>. To work with an existing .ada file, choose <b>File → Open file…</b> in the editor. Use <b>Inherit theory</b> to build on a published edition.</p>
  <p>Use <b>Edit cover</b> for your title, abstract and Mathematics Subject Classification. In <b>Acknowledgements</b>, cite relevant literature and describe any AI assistance. <b>Save to workspace</b> keeps your draft private. When you’re ready, choose <b>Publish</b>, review the cover and version number, then confirm publication. The Lab lists the edition under your username and shows its dependencies on the map.</p>
  <p>To correct a published cover, choose <b>Edit cover</b> beside the edition in your workspace or on its reading page. <b>Save cover</b> makes the correction public and keeps the same version, date and proof results.</p>
  <p>Reopen your published theory or its private draft and choose <b>Update</b> to revise proofs, comments or display settings, or to add new material, including primitives, axioms and theorems. The version and link stay the same. Other theories continue to inherit the edition.</p>
  <p>If you change, remove or renumber existing declarations, the editor explains why and offers <b>Publish</b> for a new version. For an uploaded copy, check the suggested <b>Version history</b> or choose <b>Start a separate theory (v1)</b> for independent work.</p>
  <p>The <a href="structure.html#saturation-badges">badge</a> can record saturation, the use of arguments in replacements and the origin of a proof. A final <b>A</b> means that [ADA] generated the proof. Open the proof certificate beside QED to see the engine, search time and strategy tree where recorded. A published theory receives A if it has local proofs and [ADA] generated them all. Inherited proofs count in their own theories. The badges stay out of LaTeX and PDF exports.</p>
  <p>To remove a publication, choose <b>Delete…</b> beside an edition in your workspace or on its reading page. You can delete one version or all versions together. The Lab lists any other published editions that inherit your selection and blocks deletion until those dependencies are gone. Your private drafts stay in your workspace.</p>
  <a class="btn dark" href="editor/index.html" target="_blank" rel="noopener">Open editor ${icon('out')}</a></div>
  <aside>${adaPortrait('aboutPortrait')}
  <h3>In the Lab</h3>
  <a href="team.html">Meet the team ${icon('arrow',15)}</a>
  <a href="tutorial.html">Interactive tutorial ${icon('arrow',15)}</a>
  <a href="masterclass.html">Proof masterclass ${icon('arrow',15)}</a>
  <a href="index.html#search">Search theories ${icon('arrow',15)}</a>
  <a href="libraries.html">Libraries ${icon('arrow',15)}</a>
  <a href="map.html">Theory map ${icon('arrow',15)}</a>
  <a href="workspace.html">Your workspace ${icon('arrow',15)}</a>
  </aside>
 </div></div>`
}
if(page==='index')library();
if(page==='map')mapPage();
if(page==='about')aboutPage();
if(page==='why'&&window.katex){
 for(const el of $$('#content [data-tex]'))
   katex.render(el.dataset.tex,el,{displayMode:el.classList.contains('identity')});
}

