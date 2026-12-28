// Run tools/preview_test.py on public/publication.html at desktop and mobile widths.
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const parent={title:'Parent',alias:'Parent',filename:'Parent.ada',publicationId:'parent',inherited:true,parents:[],
  source:'Theory 1 (Parent).\nFormulators 1.1. P(), Q(), a.\nAxiom 1.2. P(a).\nTheorem 1.3 (Parent result). P(a).\nConclude P(a). QED.'};
const raw=['// @imports '+JSON.stringify([parent]),'Theory 2 (Reader).',
 '# Section (First):','Axiom 2.1 (First result). P(a).','# Section (Second):',
 'Theorem 2.2. P(a) implies P(a).',
 '[2.2.1] Assume P(a). Conclude by [2.2.1]: P(a). Conclude by Axiom 2.1: P(a). Conclude by Parent.Theorem 1.3: P(a). QED.',
 'Theorem 2.3. If P(a), Q(a) then Q(a).',
 'Assume P(a), Q(a).',
 'Conclude by Assumption 2.3.1#2: Q(a). Conclude as in Conclusion 2.3.2. We have shown that if P(a), Q(a) then Q(a). QED.'].join('\n');
const model=await adaPublicationView(raw,['parent']),snapshot=JSON.stringify(model);
document.getElementById('content').innerHTML='<div class="wrap reading published-work">'+
 '<div id="chapter-label"></div><div id="theory-contents"></div>'+
 '<div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
history.replaceState(null,'','#item-2.2');
showPublication({id:'child',raw},model);
const entry=document.getElementById('item-2.2');
const popup=()=>document.getElementById('referencePreview');
const press=(a,x=125,y=85,extra={})=>a.dispatchEvent(new MouseEvent('click',{clientX:x,clientY:y,bubbles:true,cancelable:true,detail:1,...extra}));
const escape=()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
function checkTypesetting(original){
 const copy=popup().querySelector('.math');
 assert(original.querySelector('.formula').isEqualNode(copy.querySelector('.formula')),'Formula markup changed');
 for(const selector of ['', '.katex-html .mathnormal']){
   const before=getComputedStyle(selector?original.querySelector(selector):original);
   const after=getComputedStyle(selector?copy.querySelector(selector):copy);
   for(const key of ['fontFamily','fontStyle','fontSize','fontWeight','lineHeight'])
     assert(before[key]===after[key],'Preview '+selector+' changed '+key+' from '+before[key]+' to '+after[key]);
 }
}
entry.querySelector('[data-tool="proof"]').click();
await wait(300);
const a=entry.querySelector('a[href="#item-2.1"].localref');
const step=entry.querySelector('a[href^="#step-"].localref');
const external=entry.querySelector('a[href^="publication.html"].localref');
assert(a&&step&&external,'Missing fixtures '+entry.innerText);
const prior=scrollY;
assert(!press(a),'Default navigation occurred');
assert(popup()?.innerText.includes('First result')&&popup().querySelector('.math .formula'),'Wrong statement');
checkTypesetting(entry.querySelector('.readingText'));
assert(popup().getBoundingClientRect().top===95,'Not below mouse');
assert(location.hash==='#item-2.2'&&scrollY===prior,'Reading position changed');
escape();
assert(!popup()&&document.activeElement===a,'Escape did not restore focus');
step.click();
assert(popup()?.querySelector('.math').textContent.includes('Assume')&&!popup().querySelector('[id^="step-"]'),'Wrong step');
checkTypesetting(entry.querySelector('.drawer .math'));
assert(document.activeElement===popup().querySelector('a'),'Keyboard focus');
popup().querySelector('button').click();
assert(!popup(),'Close failed');
for(const modifier of ['ctrlKey','metaKey','shiftKey','altKey']){
 let native=false;
 document.addEventListener('click',e=>{native=!e.defaultPrevented;e.preventDefault()},{once:true});
 press(a,10,10,{[modifier]:true});assert(native&&!popup(),'Modified click '+modifier);
}
press(external,innerWidth-5,innerHeight-10);
await until(()=>popup()?.innerText.includes('Parent result'));
const pos=popup().getBoundingClientRect();
assert(pos.right<=innerWidth&&pos.bottom<=innerHeight&&pos.left>=0&&pos.top>=0,'Off screen');
assert(popup().querySelector('a').href===external.href,'Inherited target changed');
document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
assert(!popup(),'Outside dismissal');
// The same Assumption 1 occurs in both proofs. Resolve these unmarked sentences
// by address even when the nested conclusion begins a new paragraph.
const other=document.getElementById('item-2.3');
for(const kind of ['proof','fitch']){
 other.querySelector('[data-tool="'+kind+'"]').click();
 const [part,nested]=other.querySelectorAll('a[href^="#step-"].localref');
 assert(part?.textContent==='Assumption 1#2'&&nested?.textContent==='Conclusion 1','Missing unmarked links in '+kind);
 for(const [link,expected] of [[part,'Assume'],[nested,'Conclude by Assumption 1#2']]){
   const original=document.getElementById(link.hash.slice(1));
   assert(!press(link)&&popup()?.querySelector('#referenceTitle').textContent===link.textContent,'Lost '+link.textContent);
   const text=popup().querySelector('.math').textContent.trim();
   assert(text.startsWith(expected)&&!text.includes('Conclude as in')&&!text.includes('We have shown'),'Wrong step '+text);
   assert(popup().querySelector('.formula annotation').textContent.includes('Q(a)'),'Wrong proof for '+link.textContent);
   checkTypesetting(original.closest('.fitchSentence,p'));
   escape();
 }
}
entry.querySelector('[data-tool="fitch"]').click();
const fitch=entry.querySelector('.fitchSentence a[href="#item-2.1"]');
press(fitch);assert(popup()&&!fitch.closest('details').open,'Fitch citation expanded a step');
popup().querySelector('a').click();
await until(()=>document.getElementById('item-2.1')?.classList.contains('selected'));
assert(!popup()&&location.hash==='#item-2.1','Open did not follow link');
assert(JSON.stringify(model)===snapshot,'Reader changed manuscript');
return {width:innerWidth,statement:true,step:true,nested:true,part:true,typography:true,inherited:true,fitch:true,navigation:true}
