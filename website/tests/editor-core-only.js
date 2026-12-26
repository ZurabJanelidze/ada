// Run with tools/preview_test.py on public/editor/index.html in a fresh profile.
// Check the interactive editor independently of historical publication files.
const find=s=>document.querySelector(s);
const assert=(condition,message)=>{if(!condition)throw Error(message)};
const idle=()=>find('#stopCompute').disabled;
const click=selector=>find(selector).click();
const upload=async(selector,name,source)=>{
  const transfer=new DataTransfer(),input=find(selector);
  transfer.items.add(new File([source],name,{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});
  await until(idle);
};
await until(()=>find('.cm-content')&&idle());
assert(!find('#boolean,#showRules,#rules,#rulequery,#ruleinfo,#rulelist,#packageFiles'),
  'The add-on still has controls in the editor');
assert(!find('#boolean-package,#boolean-source'),'The editor still bundles the add-on');
assert(!find('#catalogue')||!JSON.parse(find('#catalogue').textContent).length,'Built-in rule list still embedded');
assert(!/ADA_Boolean\s*:\s*["']/.test(find('#editor-source').textContent),'Add-on still embedded in Python export');
if(find('#autoRecheck').getAttribute('aria-checked')==='true')click('#autoRecheck');
if(find('#insertSteps').getAttribute('aria-checked')==='true')click('#insertSteps');
const limit=find('#limit');
limit.value='2';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));

click('#about');
assert(find('#body').textContent.includes('ada.py')&&!/ADA_Boolean\.(zip|py)/.test(find('#body').textContent),
  'Check About downloads');
click('#close');
click('#more');
for(const symbol of '∀∃¬∧∨⇒⇔')assert(find('#body .mathgrid').textContent.includes(symbol),'Missing symbol '+symbol);
click('#close');
click('#guide');
const search=find('#body .adSearch input');
const lookup=phrase=>{
  search.value=phrase;
  search.dispatchEvent(new Event('input'));
  return find('#body .adPaper');
};
assert(lookup('Conclude by').querySelector('.adEntry'),'Ordinary guidance unavailable');
assert(!lookup('Prove Boolean').querySelector('.adEntry,.adNote'),'Guide still offers add-on commands');
click('#close');
click('#examples');
assert(!/ADA_Boolean|Boolean counterexample/.test(find('#body').textContent),'Add-on examples still offered');
const example=[...document.querySelectorAll('.example')].find(b=>b.textContent.includes('Leibniz equality'));
assert(example,'Missing ordinary equality example');
example.click();
assert(find('.cm-content').innerText.includes('Prove a = a.'),'Could not open equality example');

const workers=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...args){
  if(packet.sources)workers.push(Object.keys(packet.sources));
  return post.call(this,packet,...args);
};
try{
  await upload('#upload','Universal.ada',[
    'Theory 1 (Universal rules).',
    'Theorem (universal instantiation) 1.1. For any R(), a, we have ∀(x)(R(x)) ⇒ R(a).',
    'Let R(), a be arbitrary. [1.1.2] Assume ∀(x)(R(x)). Conclude by [1.1.2] with a: R(a). We have shown that ∀(x)(R(x)) ⇒ R(a). QED.'
  ].join('\n'));
  click('#run');
  await until(idle,30000);
  click('#openOutput');
  assert(find('#output').open&&!find('#proof').hidden&&find('#banner').textContent.includes('1 of 1 proof verified'),
    'First-order proof output unavailable: '+find('#banner').textContent);
  assert(!/Boolean rules/i.test(find('#openOutput').title+' '+find('#output').getAttribute('aria-label')),
    'Obsolete proof output label');
  click('#closeOutput');
  // Imported $ names must continue to work. Also exercise an actual search
  // with a positive time budget, which used to import the add-on at startup.
  await upload('#upload','Derived.ada',[
    'Theory 1 (Rule use).',
    'Theorem 1.1. Q(a).',
    'Conclude $Rules.advance(a). QED.',
    'Theorem 1.2. R(a).',
    'Then R(a). QED.'
  ].join('\n'));
  await upload('#importFiles','Rules.ada',[
    'Theory 1 (Simple rules).',
    'Formulators 1.1. P(), Q(), R(), a.',
    'Axiom 1.2 (advance). For any x, if P(x) then Q(x).',
    'Axiom 1.3. P(a).',
    'Axiom 1.4. For any x, if Q(x) then R(x).'
  ].join('\n'));
  await until(()=>find('.importFoot .primary:enabled'));
  click('.importFoot .primary');
  await until(()=>!find('#dialog').open&&find('#imports').textContent.includes('Simple rules'));
  click('#run');
  await until(idle,30000);
  assert(find('#banner').textContent.includes('2 of 2 proofs verified')&&find('#sentence-5-1 .stepVerified'),
    'Imported citation or proof search failed: '+find('#steps').textContent);
  assert(workers.length&&workers.every(keys=>keys.includes('ada.py')&&!keys.includes('ADA_Boolean.py')),
    'Unexpected worker modules: '+JSON.stringify(workers));
  const before=find('.cm-content').innerText,legacy='// @use ADA_Boolean\nTheory 1 (Legacy).';
  await upload('#upload','Legacy.ada',legacy);
  assert(find('#toast').textContent.includes('retired Boolean')&&find('.cm-content').innerText===before,
    'Opening a legacy document replaced the current draft');
  await upload('#importFiles','Legacy.ada',legacy);
  await until(()=>find('#dialog').open&&find('#body .importError')?.textContent.includes('retired Boolean'));
  assert(find('.importFoot .primary').disabled&&find('#imports').textContent.includes('Simple rules'),
    'A legacy import was accepted or replaced the current imports');
  click('#close');
  return {examples:true,guide:true,firstOrder:true,imports:true,search:true,legacy:true,modules:workers[0]};
}finally{
  Worker.prototype.postMessage=post;
}
