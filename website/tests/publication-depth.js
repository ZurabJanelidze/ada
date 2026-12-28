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
  'Conclude as in Theorem 1.5. QED.',
  'Lemma 1.7. Q(a).',
  'Conclude as in Theorem 1.6. QED.',
  'Theorem-Definition 1.8. Test(x) = P(x).',
  'Introduce Test(x) = P(x). QED.'
].join('\n');
const display={enabled:false,entries:[],definitionParagraphs:true,
 depthClasses:{limits:['8','12','16'],classes:'0123',source:'e.1s1a0xu'}};
const raw='// @displays v1 '+JSON.stringify(display)+'\n'+original;
const model=await window.adaReadingModel(raw,[]),before=JSON.stringify(model);
const claims=model.verification.claims.map(c=>c.stamp);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
document.getElementById('content').innerHTML='<div class="wrap reading published-work"><div class="articleGrid">'+
  '<aside class="side"><div id="outline"><div id="theory-contents"></div></div></aside>'+
  '<div class="column"><div id="chapter-label"></div><div id="reading-status"></div>'+
  '<div id="reading-tools"></div><section id="article"></section></div></div></div>';
const item={id:'depth',raw,extends:[],adaProofs:[],proofStats:{...model.counts,confirmed:claims.length,stamps:claims,provenance:'publisher'}};
window.showPublication(item,model);
const article=document.querySelector('#article'),text=article.textContent.replace(/\s+/g,' ');
for(const label of ['Observation 1.4','Lemma 1.5','Proposition 1.6','Theorem 1.7','Definition 1.8']){
 assert(text.includes(label),'No '+label+' in '+text.slice(0,620))
}
assert(claims.length===5&&JSON.stringify(model)===before,'Presentation altered verification data');
return {claims,labels:true};
