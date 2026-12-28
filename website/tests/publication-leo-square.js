// Run on public/publication.html. Proof wording comes from the chosen writer,
// independently of which engine found the proof and whether it has a badge.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const source=['Theory 1 (Closing proofs).','Formulators 1.1. P(), a.',
 '# The word QED in commentary stays written as QED.',
 'Theorem 1.2. If P(a) then P(a).','Assume P(a). Conclude P(a). QED.',
 'Theorem 1.3. If P(a) then P(a).','Assume P(a).','Conclude P(a). QED.',
 'Theorem 1.4. If P(a) then P(a).','Assume P(a). Conclude P(a).','QED.',
 'Theorem 1.5. Truth.','Suppose u. Introduce w₁ = u. QED w₁.'].join('\n');
const rawFor=writer=>'// @displays v1 '+JSON.stringify({writer,renderAll:true,enabled:true,entries:[]})+'\n'+source;
async function render(writer){
 const raw=rawFor(writer),model=await adaPublicationView(raw,[]);
 q('#content').innerHTML='<div class="wrap reading published-work"><div id="chapter-label"></div><div id="theory-contents"></div><div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
 const stamps=model.verification.claims.map(c=>c.stamp);
 const item={id:'test',raw,proofStats:{...model.counts,stamps,confirmed:stamps.length,provenance:'publisher'},
  adaProofs:['1.2'],adaStrategies:{'1.2':{engine:'anna',version:'v22',strategy:'Direct proof',deductions:1}}};
 const snapshot=JSON.stringify(model.blocks);
 showPublication(item,model);
 assert(q('.commentary').textContent.includes('written as QED.'),'Changed a comment');
 return {snapshot,item,model}
}
function open(n,mode){
 const entry=document.getElementById('item-1.'+n);
 entry.querySelector('[data-tool="'+mode+'"]').click();
 return entry.querySelector('.drawer')
}
const {snapshot,item,model}=await render('leo');
for(const n of [2,3,4,5])for(const mode of ['proof','fitch']){
 const panel=open(n,mode),key=n+' '+mode;
 const mark=panel.querySelector('.leoSquare'),badge=panel.querySelector('.adaQedBadge');
 assert(mark&&panel.querySelectorAll('.leoSquare').length===1,'Missing or duplicate square '+key+' '+panel.textContent);
 const sentences=[...panel.querySelectorAll('p,.fitchSentence')].map(p=>p.textContent).join(' ');
 assert(mark.textContent==='□'&&!sentences.includes('QED'),'Wrong mark '+key+' '+sentences);
 const line=mark.closest('p,.fitchSentence').getBoundingClientRect(),box=mark.getBoundingClientRect();
 assert(Math.abs(line.right-box.right)<1&&box.width>5&&box.bottom<=line.bottom+1,'Unaligned square '+key+' '+JSON.stringify({box,line}));
 assert(!!badge===(n===2),'Badge status changed '+key);
 if(badge){
   badge.click();
   assert(q('#adaProofDetails')&&badge.getAttribute('aria-expanded')==='true'&&!badge.closest('details')?.open,'Lost certificate click '+key);
   badge.click();
   document.body.classList.add('hideCertificates');
   assert(!badge.getBoundingClientRect().width&&mark.getBoundingClientRect().width>5,'Hiding the certificate hid the square');
   document.body.classList.remove('hideCertificates')
 }
 if(n===5&&mode==='proof'){
   const visible=panel.cloneNode(true);
   for(const duplicate of visible.querySelectorAll('.katex-mathml'))duplicate.remove();
   assert((visible.textContent.match(/w/g)||[]).length===2,'Witness lost '+visible.textContent)
 }
}
const plain=open(2,'code');
assert(plain.textContent.includes('QED.')&&!plain.querySelector('.leoSquare'),'Changed source');
assert(JSON.stringify(model.blocks)===snapshot&&item.raw===rawFor('leo'),'Changed the manuscript or shared runs');
const excerpt=entry=>adaPublicationEntry(entry,'1.2','Theorem 1.2. If P(a) then P(a).').proof();
assert(excerpt(item).includes('leoSquare'),'Missing Leo mark in the excerpt');
const anna=excerpt((await render('anna')).item);
assert(!anna.includes('leoSquare')&&anna.includes('QED'),'Changed another writer');
return {wiki:true,proof:true,fitch:true,manual:true,certificate:true,witness:true,comments:true}
