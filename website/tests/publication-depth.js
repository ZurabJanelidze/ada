// Exercise the public wiki against the real, versioned reader in public/publication.html.
const original=[
  'Theory 1 (Depth).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.5. Q(a).',
  'Conclude as in Theorem 1.4. QED.',
  'Theorem 1.6. Q(a).',
  'Conclude as in Theorem 1.4. Conclude as in Theorem 1.5. QED.',
  'Lemma 1.7. Q(a).',
  'Conclude as in Theorem 1.6. QED.',
  'Theorem-Definition 1.8. Test(x) = P(x).',
  'Introduce Test(x) = P(x). QED.',
  'Theorem 1.9. Q(a) by Axiom 1.3 with a.',
  'Theorem 1.10. by Axiom 1.3 with a: Q(a).',
  'Formulators 1.11. R().',
  'Axiom 1.12. For any x, if Q(x) then R(x).',
  'Theorem 1.13. R(a).',
  'Conclude by Axiom 1.12 with a: R(a). QED.'
].join('\n');
let sum=5381;
for(const c of original+'\n')sum=Math.imul(sum,33)^c.charCodeAt(0);
const source=original.split('\n').length.toString(36)+'.'+(sum>>>0).toString(36);
const display={enabled:false,entries:[],definitionParagraphs:true,
 depthClasses:{limits:['8','12','16'],classes:'0123003',source},observationUses:{source,steps:[['20.1','1.4']]}};
const raw='// @displays v1 '+JSON.stringify(display)+'\n'+original;
const model=await window.adaReadingModel(raw,[]),before=JSON.stringify(model);
const claims=model.verification.claims.map(c=>c.stamp);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
document.getElementById('content').innerHTML='<div class="wrap reading published-work"><div class="articleGrid">'+
  '<aside class="side"><div id="outline"><div id="theory-contents"></div></div></aside>'+
  '<div class="column"><div id="chapter-label"></div><div id="reading-status"></div>'+
  '<div id="reading-tools"></div><section id="article"></section></div></div></div>';
const item={id:'depth',raw,extends:[],adaProofs:claims,proofStats:{...model.counts,confirmed:claims.length,stamps:claims,provenance:'publisher'}};
const full=document.createElement('pre');
full.className='pub-source';full.textContent=original;document.getElementById('content').append(full);
window.showPublication(item,model);
const article=document.querySelector('#article'),text=article.textContent.replace(/\s+/g,' ');
for(const label of ['Observation 1.4','Lemma 1.5','Proposition 1.6','Theorem 1.7','Definition 1.8']){
 assert(text.includes(label),'No '+label+' in '+text.slice(0,620))
}
const entry=stamp=>document.getElementById('item-'+stamp);
const observation=entry('1.4');
assert(observation.querySelector('.readingText').textContent.includes('Q(a)'),'Lost observation statement');
assert(observation.querySelector('.entryLabel [data-saturation-badge="A"]'),'Lost observation credit');
assert(document.getElementById('reading-status').textContent.includes('8 confirmed proofs'),'Changed proof count');
for(const kind of ['proof','fitch']){
 const selector='[data-tool="'+kind+'"]';
 assert(!observation.querySelector(selector),'Observation offers '+kind);
 // The only deduction in this lemma invokes the observation.
 const lemma=entry('1.5');
 lemma.querySelector(selector)?.click();
 assert(!/Conclude|Observation 1\.4/.test(lemma.querySelector('.drawer').textContent),'Observation step in '+kind);
 const proposition=entry('1.6');
 proposition.querySelector(selector).click();
 const panel=proposition.querySelector('.drawer');
 assert(panel.querySelector('a.localref')?.hash==='#item-1.5'&&panel.textContent.includes('Lemma 1.5'),'Lost lemma citation in '+kind);
 assert((panel.textContent.match(/Conclude as in/g)||[]).length===1&&!panel.textContent.includes('1.4'),'Wrong mixed line in '+kind);
 assert(panel.querySelector('.adaQedBadge'),'Lost proof badge in '+kind)
}
const code=stamp=>{
 const node=entry(stamp);
 node.querySelector('[data-tool="code"]').click();
 return node.querySelector('.drawer pre').textContent
};
const statement=code('1.4');
assert(statement.includes('Q(a)')&&!/Conclude|QED/.test(statement),'Wrong observation source in wiki');
assert(!code('1.5').includes('Conclude'),'Observation step leaked into wiki source');
const mixed=code('1.6');
assert(mixed.includes('1.5')&&!mixed.includes('1.4'),'Wrong mixed line in wiki source');
assert(code('1.7').includes('Conclude as in'),'Lost ordinary wiki proof source');
for(const stamp of ['1.9','1.10']){
 const statement=entry(stamp).querySelector('.readingText').textContent;
 assert(statement.includes('Q(a)')&&!statement.includes('Axiom 1.3'),'Wrong inline statement '+stamp+' '+statement);
 const excerpt=code(stamp);
 assert(excerpt.endsWith('Q(a).')&&!excerpt.includes('Axiom 1.3'),'Wrong inline source '+stamp+' '+excerpt)
}
assert(!code('1.13').includes('Conclude'),'Implicit observation dependency still visible');
assert(!full.textContent.includes('by Axiom 1.3')&&!full.textContent.includes('by Axiom 1.12')&&
  full.textContent.includes('as in Theorem 1.5.'),'Wrong wiki source excerpt '+full.textContent);
assert(window.adaPublicationEntry(item,'1.4','Theorem 1.4. Q(a).')?.proof().includes('Conclude'),'Theory splitter lost the full proof');
assert(item.raw===raw&&claims.length===8&&JSON.stringify(model)===before,'Presentation altered the manuscript or verification data');
return {claims,labels:true,observations:true};
