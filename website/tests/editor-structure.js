// Exercise in a fresh, offline profile using tools/preview_test.py.
const id=name=>document.getElementById(name),find=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>id('stopCompute').disabled;
await until(()=>find('.cm-content')&&idle());
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const source=[
 'Theory 1 (Scope).',
 'Formulators 1.1. P(), M(,), a.',
 'Axiom 1.2. M(P(a),P(a)).',
 'Axiom 1.3. M(P(),P()).',
 'Axiom 1.4. M(P(),P(a)).'
];
async function load(lines){
 const transfer=new DataTransfer(),input=id('upload');
 transfer.items.add(new File([lines.join('\n')],'Scope.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>idle()&&find('.cm-content').textContent.includes(lines.at(-1)));
 const e=find('.cm-content');
 return e.cmView?.view||e.cmView?.rootView?.view||e.cmTile?.root?.view
}
async function scan(){
 id('assignBadges').click();
 await until(()=>idle()&&id('dialog').open,25000);
 const text=id('dialog').innerText;
 id('close').click();
 await wait(60)
 return text
}
const view=await load(source);
const report=await scan();
assert(!find('.uniformCount')&&find('#proofOptionsPanel #nextNonuniform')&&
  find('#proofOptionsPanel #nextUnsaturated'),'Missing on-demand warning navigation');
assert(report.includes('1 non-uniform line')&&report.includes('2 unsaturated lines')&&
 !report.includes('Scan incomplete'),report);
assert(find('#editor .uniformAlert')&&find('#editor .saturationAlert'),'Missing distinct gutter markers');
const activeLine=()=>view.state.doc.lineAt(view.state.selection.main.head).number;
id('nextUnsaturated').click();
assert(activeLine()===4,'Expected the uniform but unsaturated line');
id('nextNonuniform').click();
assert(activeLine()===5,'Expected the mixed line');
for(const [num,slots,scope] of [[2,'Saturated','Uniform'],[3,'Saturated','Uniform'],
                                [4,'Unsaturated','Uniform'],[5,'Unsaturated','Non-uniform']]){
  view.dispatch({selection:{anchor:view.state.doc.line(num).from}});
  id('expression').click();
  await until(()=>find('#dialog .structureVerdict')||!find('#dialog .expressionView')?.textContent.includes('Translating'),18000);
  const status=Array.from(document.querySelectorAll('#dialog .structureVerdict span'),x=>x.textContent);
  assert(status.join(',')===[slots,scope].join(','),'Line '+num+' · '+id('dialog').innerText);
  id('close').click();await wait(60)
}
assert(view.state.doc.toString()===source.join('\n'),'Inspection modified the text');
function replace(lines){
 view.dispatch({changes:{from:0,to:view.state.doc.length,insert:lines.join('\n')}})
}
replace(source.slice(0,4));
const partly=await scan();
assert(partly.includes('1 unsaturated line')&&partly.includes('Uniform')&&!find('#editor .uniformAlert'),partly);
replace(source.slice(0,3));
const clean=await scan();
assert(clean.includes('Saturated')&&clean.includes('Uniform')&&!find('#editor .uniformAlert')&&!find('#editor .saturationAlert'),clean);
replace([...source.slice(0,3),'Theorem 1.3. P(a).']);
const partial=await scan();
assert(partial.includes('Scan incomplete')&&partial.includes('undetermined'),partial);
return {separateCounts:true,expressionViewer:true,partialScan:true,readOnly:true}
