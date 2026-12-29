// tools/preview_test.py against the hosted or standalone editor, TIMEOUT=150000.
// Work in the live editor document, with no file round-trip or prior check.
const id=name=>document.getElementById(name),q=selector=>document.querySelector(selector);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>id('stopCompute').disabled;
const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
// Navigation here is tested against the editable Source selection.
const mode=id('languageMode');mode.value='source';mode.dispatchEvent(new Event('change'));
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const original=[
 'Theory 1 (Complexity).',
 'Formulators 1.1. P(), Q(), a, b.',
 'Axiom 1.2. P(a).',
 'Axiom 1.3. P(b).',
 'Axiom 1.4. For any x, if P(x) then Q(x).',
 'Theorem 1.5. Q(a).',
 'Conclude P(a). Conclude by Axiom 1.4 with a: Q(a). Conclude Q(a). QED.',
 'Theorem 1.6. Q(b).',
 'Conclude by Axiom 1.4 with b: Q(b). QED.'
].join('\n');
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const limit=id('limit');limit.value='30';
for(const event of ['input','change'])limit.dispatchEvent(new Event(event,{bubbles:true}));
view.dispatch({changes:{from:0,to:view.state.doc.length,insert:original},selection:{anchor:original.length}});
await until(()=>idle()&&source()===original);
const bar=i=>document.querySelectorAll('#am-chart .ac-bar')[i];
const substantiality=()=>q('#am-chart [data-metric=substantialityUnits]').click();
const total=()=>id('am-chart-total')?.textContent;
async function chart(){
 id('theoryMenu').click();
 assert(id('theoryMenuPanel').contains(id('theoryComplexity')),'Missing Complexity in Theory menu');
 id('theoryComplexity').click();
 await until(()=>id('am-chart')?.open&&total()&&!total().includes('Measuring'),30000);
 await frame();
 assert(id('am-chart').scrollWidth<=id('am-chart').clientWidth,'Dialog overflows horizontally');
}
await chart();
assert(total().includes('0.35')&&bar(0).title.includes('0.08')&&bar(1).title.includes('0.04')&&!bar(6),
 'Exact theory and proof scores '+total());
assert(source()===original,'Opening chart edited the manuscript');
bar(3).click();
assert(id('am-chart-improve').disabled,'Axioms have no proof to improve');
id('am-chart-show').click();await frame();
assert(!id('am-chart')&&view.state.doc.lineAt(view.state.selection.main.head).number===3,'Go to source');
await chart();
id('am-chart-fit').click();
assert(!q('#am-chart [data-metric=complexityUnits],#am-chart [data-column=complexityUnits]'),'No combined ranking');
q('#am-chart [data-metric=depthUnits]').click();
assert(bar(0).title.includes('Depth 0.08')&&id('am-chart-fit').getAttribute('aria-pressed')==='true','Depth keeps zoom');
substantiality();
assert(bar(0).title.includes('Substantiality 0.0064')&&bar(1).title.includes('Substantiality 0.0016'),
 'Square proof complexity when no other theorem is used');
bar(0).click();
assert(!id('am-chart-improve').disabled,'Eligible proof');
id('am-chart-improve').click();
await until(()=>idle()&&id('dialog').open&&id('shorterSummary'),60000);
assert(id('shorterSummary').textContent.includes('0.08 → 0.04')&&source()===original,
 'Improve must target the chart selection, even when the cursor is on an axiom. '+id('dialog').innerText);
id('applyShorter').click();
await until(()=>idle()&&source()!==original,30000);
await chart();
assert(total().includes('0.31')&&bar(0).title.includes('0.04'),'Chart stale after improvement '+total());
substantiality();
assert(bar(0).title.includes('Substantiality 0.0016'),'Recompute product after proof improvement');
id('am-chart-close').click();
view.dispatch({changes:{from:view.state.doc.length,insert:'\nTheorem 1.7. For any x, Q(x).'}});
await chart();
assert(total().includes('incomplete')&&bar(0).title.includes('0.04'),'An unfinished claim must leave known scores available');
substantiality();
assert([...document.querySelectorAll('#am-chart .ac-bar')].some(b=>b.title.includes('1.7')&&b.title.includes('Unscored')),
 'Unfinished proof has no product');
id('am-chart-close').click();
const repeated=source().split('Theorem 1.7.')[0]+[
 'Theorem 1.7. Q(a).',
 'Conclude as in Theorem 1.5. Conclude as in Theorem 1.5. QED.',
 'Theorem 1.8. Q(a).',
 'Conclude as in Theorem 1.7. QED.'
].join('\n');
view.dispatch({changes:{from:0,to:view.state.doc.length,insert:repeated}});
await chart();
id('am-chart-fit').click();
q('[data-metric=depthUnits]').click();await frame();
assert(bar(0).title.includes('1.8')&&bar(0).title.includes('Depth 0.18')&&bar(1).title.includes('Depth 0.14'),
 'Repeated and transitive uses '+[bar(0).title,bar(1).title,total()]);
assert(bar(2).title.includes('Depth 0.04')&&bar(4).title.includes('No proof'),'Axioms carry no independent proof cost');
substantiality();await frame();
assert(bar(0).title.includes('1.7')&&bar(0).title.includes('Substantiality 0.0084')&&
 bar(1).title.includes('1.8')&&bar(1).title.includes('Substantiality 0.0072'),
 'Products reverse the depth order even though both round to 0.01');
assert(bar(4).title.includes('No proof')&&q('#am-chart tbody tr').cells[4].title==='0.0084','Table and chart agree');
assert(id('am-chart-fit').getAttribute('aria-pressed')==='true'&&source()===repeated,'Keep zoom and draft');
return {width:innerWidth,local:0.35,improved:0.31,incomplete:true,depth:0.18,substantiality:0.0084};
