'use strict';
const t=current, sec=t.sections, edition=t.file, entity=Object.fromEntries(INDEX.map(e=>[e[0],e]));
const downloads=[['pdf','Typeset PDF'],['zip','LaTeX source'],['ada','[ADA] theory']];
const mathCache=new Map();
const hrefFor=id=>theoryById(id)===t?'#item-'+id:url(theoryById(id),id);
const expr=(tex,block)=>{
 const key=Number(block)+tex;
 if(mathCache.has(key))return mathCache.get(key);
 let html;
 try{
   const node=adaFormula(tex);
   html='<span class="'+(block?'display':'formula')+'">'+node.outerHTML+'</span>';
 }catch(error){
  console.warn('Formula error',tex.slice(0,100),error.message);
  html='<code class="unrendered">'+esc(tex)+'</code>'
 }
 mathCache.set(key,html);return html
};
function typeset(runs){
 // Keep closing punctuation on the same line as its display.
 if(runs.some(x=>x[0]===2)){
  runs=runs.slice();
  for(let i=0;i<runs.length;i++){
   if(runs[i][0]!==2)continue;
   let tail='';
   if(runs[i+1]?.[0]===1&&/^\)+$/.test(runs[i+1][1])){
    tail+=runs[i+1][1];runs.splice(i+1,1)
   }
   if(typeof runs[i+1]==='string'){
    const prefix=runs[i+1].match(/^[),.:;!?]+/)?.[0]||'';
    tail+=prefix;runs[i+1]=runs[i+1].slice(prefix.length)
   }
   if(tail)runs[i]=[2,runs[i][1]+tail]
  }
 }
 return runs.map(x=>{
   if(typeof x==='string')return esc(x);
   const [kind,value,label]=x;
   if(kind===1||kind===2)return expr(value,kind===2);
   if(kind===3)return `<a href="${hrefFor(value)}" title="${esc(entity[value]?.[1]||value)} · ${value}">${esc(label)}</a>`;
   if(kind===4)return `<a href="#step-${value}" class="localref">${esc(label)}</a>`;
   if(kind===5)return `<span class="step" id="step-${value}"></span>`;
   return ''
 }).join('')
}

function commentary(paragraphs){
 if(!paragraphs?.length)return '';
 return `<div class="math commentary">${paragraphs.map(runs=>'<p>'+typeset(runs)+'</p>').join('')}</div>`
}
function inheritedEditions(){
 const parents=t.parents.map(theoryById).filter(Boolean);
 if(!parents.length)return '';
 return '<i></i><span>Inherits '+parents.map(parent=>`<a href="${url(parent)}">${esc(parent.title)}</a>${proofBadgeHTML(parent)}`).join(', ')+'</span>'
}
function readerStats(){
 const stats=[status(t)];
 for(const [kind,name] of [['Definition','definition'],['Axiom','axiom']]){
  const count=t.counts[kind];
  if(count)stats.push(`<span>${count} ${name}${count===1?'':'s'}</span>`)
 }
 stats.push(`<span>${sec.length} sections</span>`);
 return stats.join('<i></i>')
}

function showHead(){
 content.innerHTML=`<div class="wrap reading ${t.slug}">
 <div class="crumb"><a href="${home}">Lab</a>${icon('right',14)}${t.title}</div>
 <div class="articleGrid">
 <aside class="side"><button id="toggleOutline" aria-controls="outline" type="button" aria-expanded="false">${icon('list',18)} Contents ${icon('down',15)}</button>
 <div id="outline"><a class="sideIntro" href="#overview" aria-label="${esc(t.title)} overview"><span class="thumb">${illustration(t)}</span>Overview</a><div class="sideTitle">Contents</div>
 ${sec.map((s,k)=>`<div class="sideGroup" data-s="${k}"><a href="#${s.id}">${esc(s.title)}</a><div class="subnav">${s.sub.map((v,j)=>v.title?`<a href="#${s.id}-${j+1}">${esc(v.title)}</a>`:'').join('')}</div></div>`).join('')}
 <div class="sideLinks"><a href="${base}map.html">${icon('map',17)}Theory map</a><a href="${home}">${icon('back',17)}Back to the Lab</a></div>
 </div></aside>
 <div class="column" id="overview">
 <div class="articleHeader"><div class="overline">Theory ${t.n} <span>·</span> ${t.v}${proofBadgeHTML(t)}</div>
 <div class="titleLine"><h1>${t.title}</h1><div class="articleActions">
 <details class="get"><summary class="btn">${icon('download',16)}Download${icon('down',15)}</summary>
 <div class="getMenu">${downloads.map(([ext,label])=>`<a href="${base}downloads/${edition}.${ext}" download="${edition}.${ext}">${icon(ext==='pdf'?'file':'code',17)}<span>${brandedText(label)}</span><small>.${ext}</small></a>`).join('')}</div></details>
 <a class="btn dark" target="_blank" rel="noopener" href="${editorUrl(t)}">Open in editor ${icon('out',16)}</a></div></div>
 <div class="author">${esc(t.author)}${inheritedEditions()}</div>
 <p class="abstract">${brandedText(t.abstract)}</p>
 <div class="readerStats">${readerStats()}</div></div>
 <div class="tools">${searchbox('Search in '+t.title,'inbook')}<select id="typeFilter" aria-label="Filter entries by type"><option value="">All entries</option>${Object.keys(t.counts).sort().map(k=>'<option value="'+k+'">'+k+(k==='Formulators'?'':'s')+'</option>').join('')}</select></div>
 <section id="article" aria-label="Theory text"></section>
 <section id="found" hidden></section>
 </div></div></div>`;
 const panel=$('.get');
 document.addEventListener('click',e=>{if(!panel.contains(e.target)||e.target.closest('.getMenu a'))panel.open=false});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){panel.open=false;setOutline(false)}});
 $('#toggleOutline').onclick=()=>setOutline(!$('#outline').classList.contains('open'));
}
function setOutline(open){
 $('#outline').classList.toggle('open',open);$('#toggleOutline').setAttribute('aria-expanded',open)
}
function entry(x){
 const {id,type,title,proof}=x, n=CITATIONS[id]?.length;
 return `${commentary(x.intro)}<article id="item-${id}" data-entry="${id}" class="entry ${type.toLowerCase()}">
 <div class="entryHeader"><a class="tag" href="#item-${id}">${type} ${id}</a>
 <div class="entryTools">
 <button data-tool="code" class="square" title="Show ADA source" aria-label="Show ADA source for ${id}" aria-expanded="false">${icon('code',17)}</button>
 <button data-tool="copy" class="square" title="Copy link" aria-label="Copy link to ${id}">${icon('link',16)}</button>
 <a class="square" target="_blank" rel="noopener" href="${editorUrl(t,id)}" title="Open ${id} in the editor" aria-label="Open ${id} in the editor">${icon('out',16)}</a>
 </div></div>
 ${type!=='Formulators'?'<h4>'+esc(title)+'</h4>':''}
 <div class="math readingText">${typeset(x.body)}</div>
 <div class="entryFoot">
 ${proof.length?`<button data-tool="proof" aria-expanded="false">${icon('right',16)}Proof ${icon('check',15)}</button>`:''}
 ${x.notes?.length?`<button data-tool="notes" aria-expanded="false">${icon('right',16)}Notation guide</button>`:''}
 ${n?'<button data-tool="cites" aria-expanded="false">Cited by '+n+' '+(n===1?'proof':'proofs')+'</button>':''}
 ${type==='Conjecture'?'<span>'+icon('clock',14)+' Open conjecture</span>':''}
 </div><div class="drawer" hidden></div></article>${commentary(x.after)}`
}
function drawer(article,kind){
 const item=BOOK[article.dataset.entry],panel=article.querySelector('.drawer');
 const already=panel.dataset.kind===kind&&!panel.hidden;
 article.querySelectorAll('[aria-expanded]').forEach(z=>z.setAttribute('aria-expanded',!already&&z.dataset.tool===kind));
 if(already){panel.hidden=true;return}
 panel.dataset.kind=kind;
 if(kind==='proof')panel.innerHTML='<div class="math prooftext">'+item.proof.map(block=>block.heading?'<h5>'+typeset(block.heading)+'</h5>':'<p>'+typeset(block)+'</p>').join('')+'</div>';
 if(kind==='notes')panel.innerHTML='<dl>'+item.notes.map(note=>'<dt>'+esc(note.token)+'</dt><dd>'+esc(note.text)+'</dd>').join('')+'</dl>';
 if(kind==='code')panel.innerHTML='<div class="rawtitle">'+wordmark+' source</div><pre>'+esc(item.src+(item.rawProof?'\n'+item.rawProof.trim():''))+'</pre>';
 if(kind==='cites')panel.innerHTML='<div class="rawtitle">Cited by</div>'+CITATIONS[item.id].map(id=>`<a class="citation" href="${hrefFor(id)}">${esc(entity[id][1])}<span>${theoryById(id).title} ${id} ${icon('arrow',15)}</span></a>`).join('');
 panel.hidden=false
}
async function copyLink(id,button){
 const link=location.href.split('#')[0]+'#item-'+id;
 let ok=false;
 try{await navigator.clipboard.writeText(link);ok=true}catch{
  const box=document.createElement('textarea');box.value=link;box.style.cssText='position:fixed;left:0;top:0;opacity:0';document.body.append(box);box.select();try{ok=document.execCommand('copy')}catch{}box.remove();button.focus({preventScroll:true})
 }
 if(!ok){window.prompt('Link to this entry',link);return}
 button.innerHTML=icon('check',17);button.classList.add('copied');button.title='Link copied';
 setTimeout(()=>{button.innerHTML=icon('link',16);button.classList.remove('copied');button.title='Copy link'},1750)
}
function nextSec(k){
 const s=sec[k];
 if(!s)return '<span></span>';
 const prev=k<visible;
 return `<a href="#${s.id}" class="turn ${prev?'prev':'next'}"><span>${prev?icon('back',15)+' Previous section':'Next section '+icon('arrow',15)}</span><strong>${esc(s.title)}</strong></a>`
}
let visible=-1;
function renderSection(k){
 if(visible===k)return;
 visible=k;
 const section=sec[k];
 const here=$('.sideGroup[data-s="'+k+'"]');
 $$('.sideGroup').forEach(group=>group.classList.toggle('active',group===here));
 $$('.sideGroup>a').forEach(a=>a.removeAttribute('aria-current'));
 here.querySelector('a').setAttribute('aria-current','location');
 const outline=$('#outline');
 if(here.offsetTop-outline.scrollTop>outline.offsetHeight-70||here.offsetTop-outline.scrollTop<0)outline.scrollTop=Math.max(0,here.offsetTop-80);
 $('#article').innerHTML=`<div id="${section.id}" class="secHead"><h2>${esc(section.title)}</h2></div>`+section.sub.map((sub,j)=>
 `<div class="subsection" id="${section.id}-${j+1}">${sub.title?'<h3>'+esc(sub.title)+'</h3>':''}${sub.ids.map(id=>entry(BOOK[id])).join('')}</div>`).join('')+
 '<div class="turns">'+nextSec(k-1)+nextSec(k+1)+'</div><a href="#overview" class="returnTop">'+icon('up',16)+' Back to overview</a>';
}
function applyFilter(){
 const q=$('#inbook').value.trim(),kind=$('#typeFilter').value,active=!!(q||kind);
 $('.clear').hidden=!q;$('kbd').hidden=!!q;
 $('#article').hidden=active;$('#found').hidden=!active;
 if(active){
  const list=resultsFor(q,t,kind);
  $('#found').innerHTML='<p class="message" role="status">'+(list.length===1?'1 entry':list.length+' entries')+' in '+t.title+'</p>';
  moreHits($('#found'),list,true)
 }
}
function resetFilters(){$('#inbook').value='';$('#typeFilter').value='';applyFilter()}
function handleHash(first=false){
 const hash=location.hash.slice(1);
 setOutline(false);
 if(hash.startsWith('step-')){
  const step=hash.slice(5);
  if(!document.getElementById(hash)){
   const parent=Object.values(BOOK).find(x=>x.proof.some(b=>Array.isArray(b)&&b.some(e=>e[0]===5&&e[1]===step)));
   if(parent){renderSection(parent.s);drawer(document.getElementById('item-'+parent.id),'proof')}
  }
 }else{
  resetFilters();
  const match=hash.match(/^s(\d+)(?:-\d+)?$/);
  const id=hash.startsWith('item-')&&BOOK[hash.slice(5)];
  const k=match?Number(match[1])-1:id?id.s:0;
  renderSection(sec[k]?k:0)
 }
 const target=hash&&document.getElementById(hash);
 $('.entry.selected')?.classList.remove('selected');
 if(target?.classList?.contains('entry'))target.classList.add('selected');
 if(target||!first)requestAnimationFrame(()=>{
  if(target&&hash!=='overview')target.scrollIntoView({block:'start'});
  else window.scrollTo(0,0)
 })
}
showHead();
$('#inbook').oninput=applyFilter;
$('#typeFilter').onchange=applyFilter;
$('.clear').onclick=()=>{resetFilters();$('#inbook').focus()};
hotkeys($('#inbook'),resetFilters);
$('#inbook').onkeydown=e=>{if(e.key==='Enter')$('#found .hit')?.click()};
content.addEventListener('click',e=>{
 const b=e.target.closest('[data-tool]');if(b){
  const el=b.closest('.entry'),op=b.dataset.tool;
  if(op==='copy')copyLink(el.dataset.entry,b);else drawer(el,op);return
 }
 const a=e.target.closest('a[href^="#"]');
 if(!a)return;
 if(a.getAttribute('href')===location.hash){e.preventDefault();handleHash()}
});
window.addEventListener('hashchange',()=>handleHash());
async function begin(){
 try{await Promise.all(['KaTeX_Main','KaTeX_Math','KaTeX_Size1','KaTeX_AMS'].map(face=>document.fonts.load('18px '+face)))}catch{}
 handleHash(true)
}
begin();
