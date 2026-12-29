// Run on public/publication.html. Resize an actual proof drawer without
// changing the source or the reader model.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const source=['Theory 1 (Labels).','Formulators 1.1. P(), a.',
 '# Assumption 1 and Conclusion 1 are mentioned here.',
 'Theorem 1.2. If P(a) then P(a).',
 '[1.2.1] Assume P(a).','[1.2.2] Conclude P(a).',
 'Conclude by [1.2.1]: P(a).','Conclude by [1.2.2]: P(a).','Conclude P(a). QED.'
].join('\n');
const settle=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const raw='// @displays v1 '+JSON.stringify({writer:'leo',enabled:true,renderAll:true,entries:[]})+'\n'+source;
const model=await adaPublicationView(raw,[]);
q('#content').innerHTML='<div class="wrap reading published-work"><div id="chapter-label"></div><div id="theory-contents"></div><div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
showPublication({id:'test',raw},model);
await settle();
q('[data-tool="proof"]').click();
await document.fonts.ready;
await settle();
const snapshot=JSON.stringify(model);
assert(!q('.commentary abbr')&&q('.commentary').textContent.includes('Assumption 1 and Conclusion 1'),'Changed a comment');
const rows=[...document.querySelectorAll('.drawer p')].slice(0,4);
const labels=rows.map(p=>p.querySelector('abbr[data-leo-step]'));
assert(labels.length===4&&labels.every(Boolean),'Missing a mark or local citation '+rows.map(p=>p.textContent));
for(const p of rows)p.style.width='1000px';
await settle();
const options=[['Assumption 1','Assump. 1','A. 1'],['Conclusion 1','Conc 1','C. 1']];
const heights=rows.map(p=>p.offsetHeight);
const widths=rows.map((p,i)=>{
 const range=document.createRange();
 range.selectNodeContents(p.lastChild);
 const full=range.getBoundingClientRect().right-p.getBoundingClientRect().left;
 const measure=labels[i].cloneNode(true);
 measure.style.cssText='position:absolute;text-indent:0;white-space:nowrap';
 p.append(measure);
 const measures=options[i%2].map(caption=>{
   measure.textContent=caption;
   return Math.ceil(full-labels[i].getBoundingClientRect().width+measure.getBoundingClientRect().width+2)
 });
 measure.remove();
 return measures
});
for(const level of [0,1,2,0]){
 rows.forEach((p,i)=>p.style.width=widths[i][level]+'px');
 await settle();
 labels.forEach((label,i)=>{
   const names=options[i%2];
   assert(label.textContent===names[level]&&rows[i].offsetHeight===heights[i],
     'Unexpected fit '+i+' '+level+' '+label.textContent+' '+rows[i].offsetHeight);
   if(level)assert(label.title===names[0]&&label.getAttribute('aria-label')===names[0],'Lost the full caption')
 });
 if(level===2){
   labels[3].click();
   assert(q('#referenceTitle')?.textContent==='Conclusion 1','Lost citation target or expanded title');
   q('#referencePreview button').click()
 }
}
assert(JSON.stringify(model)===snapshot,'Reflow edited the published model');
return 'Leo proof labels and links resize with the wiki column'
