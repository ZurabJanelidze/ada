// Exercise the publication reader with tools/preview_test.py on
// public/publication.html. Only the display runs of a tiny proof grow.
const assert=(test,message)=>{if(!test)throw Error(message)};
const raw=['Theory 1 (Size).','Formulators 1.1. P(), a.','Theorem 1.2. If P(a) then P(a).',
  '[1.2.1] Assume P(a). Conclude as in [1.2.1]. QED.'].join('\n');
const model=await adaReadingModel(raw,[]),proof=model.blocks.find(b=>b.kind==='proof');
const row=model.rows.find(r=>r.cmd==='paragraph'&&r.steps);
const steps=proof.runs.filter(r=>r.dest).map(r=>r.dest);
const pieces=Array.from({length:3000},()=>[{tex:'x',formula:true},{text:' '}]).flat();
for(const dest of row.steps.slice(0,2).reverse()){
  const i=proof.runs.findIndex(r=>r.dest===dest);
  assert(i>=0,'Missing destination '+dest);
  proof.runs.splice(i+1,0,...pieces)
}
document.getElementById('content').innerHTML='<div class="wrap reading published-work"><div class="articleGrid">'+
 '<aside class="side"><div id="outline"><div id="theory-contents"></div></div></aside>'+
 '<div class="column"><div id="chapter-label"></div><div id="reading-status"></div>'+
 '<div id="reading-tools"></div><section id="article"></section></div></div></div>';
showPublication({id:'wiki',raw,adaGenerated:false},model);
const entry=document.getElementById('item-1.2'),drawer=entry.querySelector('.drawer');
const parts=()=>drawer.querySelector('select[aria-label="Part of the proof"]');
for(const view of ['proof','fitch']){
 const toggle=entry.querySelector('[data-tool="'+view+'"]');
 toggle.click();
 const ids=[];
 assert(parts()?.length>=2,'Expected multiple parts for '+view);
 for(let i=0;i<parts().length;i++){
   assert(parts().selectedIndex===i,'Wrong current part');
   ids.push(...[...drawer.querySelectorAll('.step')].map(el=>el.id.slice(5)));
   if(i+1<parts().length)parts().nextElementSibling.click()
 }
 assert(ids.join()===steps.join(),'Missing, duplicated or reordered step addresses');
 parts().previousElementSibling.click();
 assert(parts().selectedIndex===parts().length-2,'Previous did not move');
 location.hash='#step-'+row.steps[1];
 await until(()=>document.getElementById('step-'+row.steps[1]));
 location.hash='#step-'+row.steps[0];
 await until(()=>document.getElementById('step-'+row.steps[0]));
 assert(drawer.dataset.kind===view&&parts().selectedIndex===0,'Citation lost the requested view');
 toggle.click()
}
return {bothViews:true,stepAddresses:steps.length}
