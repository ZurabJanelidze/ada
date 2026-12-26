// Run with tools/preview_test.py on public/publication.html.
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const raw=['Theory 12 (Paragraphs).','Formulators 12.1. P(), a.',
 'Theorem 12.2. If P(a) then P(a).',
 'We prove Outer identity.',
 '# Part: Preparation',
 'We prove Inner identity. Suppose P(a).',
 '# Subpart: Repetition',
 'Conclude P(a).',
 'Next, Conclude as in Inner identity.',
 'Next, Conclude as in Outer identity. QED.',
 'Theorem 12.3. If P(a) then P(a).',
 'We prove Main result. We prove Local result. We prove Last result. Assume P(a). Conclude P(a).',
 'This completes the proof of Main result. Conclude as in Main result. QED.'].join('\n');
const model=await adaReadingModel(raw,[]),snapshot=JSON.stringify(model);
document.getElementById('content').innerHTML='<div class="wrap reading published-work">'+
 '<div id="chapter-label"></div><div id="theory-contents"></div>'+
 '<div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
showPublication({id:'test',raw},model);
function open(n,tool){
 const entry=document.getElementById('item-12.'+n);
 entry.querySelector('[data-tool="'+tool+'"]').click();
 return entry.querySelector('.drawer')
}
const caption=n=>n?.textContent.trim().replace(/\s+/g,' ');
function checkDepths(panel,expected){
 const depths=[...panel.querySelectorAll('.fitchStep')].map(box=>{
   let depth=0;
   while(box=box.parentElement?.closest('.fitchScope'))depth++;
   return depth
 });
 assert(depths.join()===expected.join(),'Unexpected Fitch structure '+depths)
}
for(const kind of ['proof','fitch']){
 const panel=open(2,kind);
 for(const [id,title] of [['4.1','Outer identity'],['4.2','Inner identity']]){
   const link=panel.querySelector('a[href="#step-'+id+'"]');
   assert(caption(link)===title&&document.getElementById('step-'+id),'Missing '+kind+' link to '+title);
   link.click();
   const card=document.querySelector('#referencePreview');
   assert(caption(card?.querySelector('.math'))==='We prove '+title+'.','Wrong preview '+caption(card));
   card.querySelector('button').click()
 }
 if(kind==='fitch'){
   checkDepths(panel,[1,2,2,2,1,0,0]);
   panel.querySelector('.fitchHead button').click();
   await until(()=>panel.querySelector('.fitchDetail'));
   assert(caption(panel).includes('Named subproof'),'Missing named opener explanation')
 }
}
const last=open(3,'fitch');
checkDepths(last,[1,2,3,3,3,0,0,0]);
last.querySelector('.fitchHead button').click();
await until(()=>last.querySelectorAll('.fitchDetail').length===8);
const closing=last.querySelectorAll('.fitchDetail')[5];
assert(closing.querySelectorAll('a').length===3,'Incomplete closure '+caption(closing));
assert(last.querySelectorAll('summary a[href="#step-12.1"]').length===2,'Wrong result selected by name');
assert(JSON.stringify(model)===snapshot,'Reader modified the verification model');
return {nested:true,closure:true,links:true,preview:true};
