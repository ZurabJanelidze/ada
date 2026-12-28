// Run with tools/preview_test.py on public/publication.html.
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const raw=[
  'Theory 12 (Targeted applications).',
  'Formulators 12.1. P(), Q(), a.',
  'Axiom 12.2. P(a).',
  'Axiom 12.3 (Implication). For any x, if P(x) then Q(x).',
  'Theorem 12.4. Q(a).',
  '[12.4.1] Conclude as in Implication. Then Q(a) by application of Step 1.',
  'Step: (7). Conclude as in Implication. This yields Q(a) by application of Step (7).',
  'Step: First rule. Conclude as in Implication. Then Q(a) by application of Step First rule.',
  'We prove Local law. Let x be such that P(x). Conclude by Implication with x: Q(x).',
  'Next, Then Q(a) by application of Local law. Then Q(a) by application of Implication. QED.'
].join('\n');
const model=await adaPublicationView(raw,[]),snapshot=JSON.stringify(model);
const targets=[['6.2','6.1'],['6.4','6.3'],['6.6','6.5'],['6.10','6.7'],['6.11','4']];
for(const plan of [model.verification,model.verification.exportItem]){
  const commands=new Map(plan.numbers.map((n,i)=>[n,plan.lines[i].trim()]));
  for(const [from,to] of targets){
    const command=commands.get(from);
    assert(command==='Prove Q(a) by using application of @'+to,
           'Unexpected verification command at '+from+' '+command)
  }
}
// The next theorem must not be able to reuse the first theorem's local rule.
for(const title of ['Local law','Step First rule','Step (7)','Step 1','Conclusion 1']){
  const bad=await adaPublicationView(raw+'\nTheorem 12.5. Q(a).\nThen Q(a) by application of '+title+'. QED.',[]);
  const {numbers,lines}=bad.verification,command=lines[numbers.indexOf('12.1')];
  assert(command?.startsWith('!citation-error '),'Reference escaped its proof '+title+' '+command)
}
document.getElementById('content').innerHTML='<div class="wrap reading published-work">'+
  '<div id="chapter-label"></div><div id="theory-contents"></div>'+
  '<div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
showPublication({id:'test',raw},model);
const entry=document.getElementById('item-12.4');
const text=node=>node.textContent.trim().replace(/\s+/g,' ');
for(const kind of ['proof','fitch']){
  entry.querySelector('[data-tool="'+kind+'"]').click();
  const panel=entry.querySelector('.drawer');
  for(const [target,label] of [['step-6.1','Conclusion 1'],['step-6.3','Step (7)'],['step-6.5','Step First rule'],
                               ['step-6.7','Local law'],['item-12.3','Implication']]){
    const links=panel.querySelectorAll('a[href="#'+target+'"]');
    assert([...links].some(link=>text(link)===label)&&document.getElementById(target),
           'Missing '+kind+' link to '+label);
    assert(text(panel).includes('by application of '+label+'.'),'Missing hint in '+kind+' '+label)
  }
}
assert(JSON.stringify(model)===snapshot,'Reading a proof changed the verification model');
return {targets:targets.length,exported:true,scope:true,links:true};
