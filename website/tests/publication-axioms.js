// Run with tools/preview_test.py on public/publication.html at desktop and phone widths.
// Nested captions differ from the source addresses used for links and verification.
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const settings={enabled:true,entries:[],numberSections:true,numberSubsections:true,
  showTheoryNumbers:false,nestItemNumbers:true};
const raw=[
  '// @displays v1 '+JSON.stringify(settings),
  'Theory 12 (Predicates).','# Section (Basic laws):','## Subsection (Inputs):',
  'Formulators 12.1. P(), Q(), a.','Axiom 12.2 (Start). P(a).',
  'Theorem 12.3. P(a).','Conclude P(a). QED.',
  'Theorem-Definition 12.4. Test(x) = P(x).','Introduce Test(x) = P(x). QED.',
  '# Section (Further laws):','## Subsection (Consequences):',
  'Axiom-Definition 12.5 (Choice). Pick(x) = Q(x).','Conjecture 12.6. Pick(a).',
  'Axiom 12.7. For any x, if P(x) then Q(x).',
  'Theorem 12.8. Q(a).','Conclude by Axiom 12.7 with a: Q(a). QED.'
].join('\n');
const model=await window.adaReadingModel(raw,[]),snapshot=JSON.stringify(model);
const stamps=model.verification.claims.map(c=>c.stamp);
const item={id:'predicates',raw,adaProofs:stamps,proofStats:{
  ...model.counts,confirmed:stamps.length,stamps,provenance:'publisher'
}};
document.getElementById('content').innerHTML='<div class="wrap reading published-work"><div class="articleGrid">'+
  '<aside class="side"><div id="outline"><div id="theory-contents"></div></div></aside>'+
  '<div class="column" id="overview"><div id="chapter-label"></div><div id="reading-status"></div>'+
  '<div id="reading-tools"></div><section id="article"></section></div></div></div>';
window.showPublication(item,model);
const get=id=>document.getElementById(id),toggle=get('axioms-first');
const enabled=()=>toggle.getAttribute('aria-checked')==='true';
const summary=()=>get('axioms')?.getClientRects().length;
const entries=()=>Array.from(document.querySelectorAll('#article [data-entry]'),e=>e.dataset.entry).join();
const titles=()=>Array.from(document.querySelectorAll('#theory-contents .subnav a'),e=>e.textContent).join();
const originalTitles=titles(),first=entries();
assert(originalTitles==='1.1 Inputs,2.1 Consequences','Unexpected subsection titles '+originalTitles);
assert(toggle?.getAttribute('role')==='switch'&&!enabled()&&!summary(),'Expected an off switch');
assert(first==='12.1,12.2,12.3,12.4','Unexpected first section '+first);
const next=document.querySelector('#theory-contents a[href="#s2-1"]');
next.click();
await until(()=>get('item-12.5'));
const second=entries(),originalLabel=get('item-12.5').querySelector('.tag').textContent;
assert(second==='12.5,12.6,12.7,12.8','Unexpected second section '+second);
toggle.click();
await until(()=>enabled()&&summary()&&get('item-12.1'));
assert(get('axioms').compareDocumentPosition(get('item-12.1')) & Node.DOCUMENT_POSITION_FOLLOWING,
  'The summary should precede the original entries');
assert(entries()===first,'Original entries moved or duplicated');
const rows=[...document.querySelectorAll('#axioms [data-axiom]')];
const expected=['12.2','12.5','12.7'];
assert(rows.map(r=>r.dataset.axiom).join()===expected.join(),'Wrong axioms or source order');
for(const [i,row] of rows.entries()){
  const stamp=expected[i],caption=model.rows.find(r=>r.stamp===stamp).visible;
  const selector='a[href="#item-'+stamp+'"]';
  assert(caption!==stamp&&row.textContent.includes(caption),'Wrong displayed number for '+stamp);
  assert(row.matches(selector)||row.querySelector(selector),'Missing original link for '+stamp);
}
assert(document.querySelectorAll('[id="item-12.2"]').length===1,'Duplicate source anchor');
assert(titles()===originalTitles,'Axiom display changed subsection titles');
assert(get('reading-tools').scrollWidth<=get('reading-tools').clientWidth+1,'Reader toolbar overflow');
const sourceLink='a[href="#item-12.5"]';
(rows[1].matches(sourceLink)?rows[1]:rows[1].querySelector(sourceLink)).click();
await until(()=>get('item-12.5')?.classList.contains('selected'));
assert(location.hash==='#item-12.5'&&enabled()&&entries()===second,'Link did not reach the original section');
assert(get('item-12.5').querySelector('.tag').textContent===originalLabel,'Original caption changed');
get('item-12.5').querySelector('[data-tool="code"]').click();
assert(get('item-12.5').querySelector('.drawer').textContent.includes('Pick(x) = Q(x)'),'Wrong source shown');
document.querySelector('#theory-contents a[href="#s1-1"]').click();
await until(()=>summary()&&get('item-12.2'));
toggle.click();
await until(()=>!enabled()&&!summary());
assert(entries()===first&&titles()===originalTitles,'The switch did not restore the theory view');
assert(JSON.stringify(model)===snapshot&&item.raw===raw,'Reader changed the manuscript or export model');
return {axioms:expected,titles:originalTitles};
