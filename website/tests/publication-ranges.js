// Run on public/publication.html with tools/preview_test.py, also with ?nested=1
// and ?short=1. Use the real publication model so proof headings, nested
// numbering and raw source addresses are independent of the reader captions.
const params=new URLSearchParams(location.search),nested=params.has('nested'),short=params.has('short');
const settings={enabled:true,entries:[],numberSections:nested,numberSubsections:nested,
  showTheoryNumbers:!nested&&!short,nestItemNumbers:nested};
// A saved graph appears before the first theory, with no chapter label.
// Exercise both graph chapters in the default run and plain editions in the others.
if(!nested&&!short){
  settings.dependence={v:1,include:true,points:[]};
  settings.clusterDependence={v:1,include:true,points:[]};
  settings.localGraphs={sectionSubsections:true};
}
const raw=[
  '// @displays v1 '+JSON.stringify(settings),
  'Theory 12 (Sets).','# Section (Basic laws):','# Extends [earlier] 1.5 · Earlier v1','## Subsection (Membership and inclusion):',
  'Formulators 12.1. P(), a.','Axiom 12.2. P(a).','Theorem 12.3. P(a).',
  'Proof 12.4.','## Subsection (Proof detail):','Conclude 12.4.1. P(a).','QED.',
  '## Subsection ((One definition)):', 'Theorem-Definition 12.5. Test(x) = P(x).','Introduce Test(x) = P(x). QED.',
  '## End Subsection.','Axiom 12.6. P(a).','## Subsection (Notes):','# No statements here.',
  '# Section (More laws):','## Subsection (Membership and inclusion):',
  'Axiom-Definition 12.7. Test2(x) = P(x).','Conjecture 12.8. Test2(a).',
  '## Subsection (When is a set empty?):','Theorem 12.9. P(a).','Conclude P(a). QED.',
  'Theorem 12.10. P(a).','Conclude P(a). QED.',
  '## Subsection ((Incomplete!)):','Theorem 12.11. P(a).','Conclude P(a). QED.',
  'Theorem 12.12. P(a).'
].join('\n');
const model=await window.adaReadingModel(raw,[]),snapshot=JSON.stringify(model);
const stamps=model.verification.claims.map(c=>c.stamp);
const checked=stamps.filter(s=>s!=='12.12');
const item={id:'wiki',extends:['earlier'],raw,adaGenerated:false,adaProofs:checked.filter(s=>s!=='12.10'),
  proofStats:{...model.counts,confirmed:checked.length,stamps:checked,provenance:'publisher'}};
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
if(settings.dependence){
  assert(model.blocks.slice(0,2).every(b=>b.kind==='chapter'&&b.plate&&!b.label),
    'Expected both graph chapters ahead of the theory');
  assert(model.blocks.some(b=>b.kind==='localGraph'&&b.plate),'Missing section graph');
}
document.getElementById('content').innerHTML='<div class="wrap reading published-work"><div class="articleGrid">'+
  '<aside class="side"><div id="outline"><div id="theory-contents"></div></div></aside>'+
  '<div class="column"><div id="chapter-label"></div><div id="reading-status"></div>'+
  '<div id="reading-tools"></div><section id="article"></section></div></div></div>';
const refresh=window.showPublication(item,model);
assert(document.querySelector('#article a.extensionSource')?.getAttribute('href')==='publication.html?id=earlier#item-1.5','Missing direct link to the source result');
if(settings.dependence){
  assert(document.getElementById('chapter-label').textContent==='Theory 12','Graph hid the theory label');
  assert(document.querySelectorAll('#theory-contents .sideGroup').length===2,'Wrong section count with graphs');
}
const expected=nested?['1.1.1–1.1.3','1.2.1','','2.1.1–2.1.2','2.2.1–2.2.2','2.3.1–2.3.2']:
  short?['1–3','5','','7–8','9–10','11–12']:['12.1–12.3','12.5','','12.7–12.8','12.9–12.10','12.11–12.12'];
const labels=selector=>Array.from(document.querySelectorAll(selector),n=>n.querySelector('.subsectionRange')?.textContent||'');
const check=(selector,want)=>{
  const got=labels(selector);
  assert(JSON.stringify(got)===JSON.stringify(want),'Unexpected ranges '+selector+' '+JSON.stringify(got))
};
check('#theory-contents .subnav a',expected);
check('#article .subsection h3',expected.slice(0,3));
const badgeFlags=selector=>Array.from(document.querySelectorAll(selector),n=>Number(!!n.querySelector('[data-saturation-badge$="A"]'))).join('');
const checkBadges=(all,section)=>{
  assert(badgeFlags('#theory-contents .subnav a')===all,'Wrong contents badges '+badgeFlags('#theory-contents .subnav a'));
  assert(badgeFlags('#article .subsection h3')===section,'Wrong subsection badges');
  for(const badge of document.querySelectorAll('.subnav .structureBadge,.subsection h3 .structureBadge'))
    assert(/subsection/i.test(badge.title)&&(badge.getAttribute('role')==='img'||badge.matches('a'))&&!badge.matches('.adaQedBadge,.adaProofBadge'),
      'A subsection badge changed a proof or publication count')
};
checkBadges('110000','110');
for(const selector of ['#theory-contents .subnav a','#article .subsection h3']){
  const [plain,wrapped,empty]=document.querySelectorAll(selector);
  assert(plain.textContent.endsWith('Membership and inclusion, '+expected[0]),'Comma outside an unbracketed title');
  assert(wrapped.textContent.endsWith('(One definition, '+expected[1]+')'),'Range outside title '+wrapped.textContent);
  assert(empty.textContent.endsWith('Notes'),'Extra punctuation after empty title')
}
const proof=document.getElementById('item-12.3');
proof.querySelector('[data-tool=proof]').click();
assert(proof.querySelector('.drawer h5')?.textContent.includes('Proof detail')&&!proof.querySelector('.subsectionRange'),'Proof heading altered');
const link=document.querySelector('#theory-contents a[href="#s2-1"]');
assert(link.textContent.endsWith(', '+expected[3]),'Wrong range on a repeated title');
link.click();
await until(()=>document.getElementById('item-12.8'));
check('#article .subsection h3',expected.slice(3));
for(const selector of ['#theory-contents .subnav a','#article .subsection h3']){
  const [question,exclamation]=Array.from(document.querySelectorAll(selector)).slice(-2);
  assert(question.textContent.endsWith('When is a set empty? '+expected[4]),question.textContent);
  assert(exclamation.textContent.endsWith('(Incomplete! '+expected[5]+')'),exclamation.textContent)
}
checkBadges('110000','000');
item.adaProofs=stamps;refresh();
checkBadges('110010','010');
item.adaProofs=stamps.filter(s=>s!=='12.5');refresh();
checkBadges('100010','010');
assert(JSON.stringify(model)===snapshot&&raw===item.raw,'Reader mutated shared source or export model');
document.querySelector('#theory-contents a[href="#s1-1"]').click();
await until(()=>document.getElementById('item-12.3'));
check('#article .subsection h3',expected.slice(0,3));
checkBadges('100010','100');
assert(document.getElementById('article').scrollWidth<=document.getElementById('article').clientWidth+1,'Mobile overflow');
return {nested,short,expected};
