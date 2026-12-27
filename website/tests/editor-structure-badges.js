// Run with tools/preview_test.py in a clean profile. Exercise automatic
// structure diagnostics with the editor's own proof checker switched off.
const one=q=>document.querySelector(q),all=q=>[...document.querySelectorAll(q)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const badge=q=>one(q+' .structureBadge')?.dataset.saturationBadge;
const read=()=>window.adaCurrentStructure();
const ready=async()=>{await until(()=>read(),25000);return read()};
await until(()=>one('.cm-content')&&one('#stopCompute').disabled);
if(one('#autoRecheck').getAttribute('aria-checked')==='true')one('#autoRecheck').click();
let requests=0;
const send=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...args){
 if(packet.id==='structure'){
   assert(packet.seconds===0&&!packet.searchLines.length,'Structure requested proof search');
   requests++
 }
 return send.call(this,packet,...args)
};
const source=[
 'Theory 1 (Test).',
 'Formulators 1.1. M(,), P(), a.',
 '# Section (Scope):',
 'Axiom 1.2. M(P(a),P(a)).',
 'Axiom 1.3. M(P(),P()).',
 'Axiom 1.4. M(P(),P(a)).'
];
const transfer=new DataTransfer(),input=one('#upload');
transfer.items.add(new File([source.join('\n')],'Test.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
const e=one('.cm-content'),view=e.cmView?.view||e.cmView?.rootView?.view||e.cmTile?.root?.view;
const replace=lines=>view.dispatch({changes:{from:0,to:view.state.doc.length,insert:lines.join('\n')}});
const record=await ready();
assert(record.structure==='N'&&badge('#manuscriptStructure')==='I0',JSON.stringify(record));
assert(record.structureLines.map(r=>r?.value||'-').join('')==='SS-SUN',JSON.stringify(record));
assert(window.adaStructureForFile(record.source)?.structure==='N'&&
 !window.adaStructureForFile('// @imports []\n'+record.source),'File binding mismatch');
assert(all('.gutterbox>.structureBadge').map(n=>n.dataset.structure).join('')==='SSS','Missing gutter badges');
assert(all('.structureBadge').every(n=>n.title&&n.href.includes('structure.html')&&n.target==='_blank'),'Missing link or hover text');
replace(source.slice(0,-1));
assert(!read()&&!badge('#manuscriptStructure'),'Stale structure visible after edit');
assert(!window.adaRestoreStructure(record),'Accepted outdated report');
const uniform=await ready();
assert(uniform.structure==='U'&&badge('#manuscriptStructure')==='I0',JSON.stringify(uniform));
replace(source.slice(0,-2));
const saturated=await ready();
assert(saturated.structure==='S'&&badge('#manuscriptStructure')==='S0I0',JSON.stringify(saturated));
replace(source.slice(0,-1));
assert(window.adaRestoreStructure(uniform)&&badge('#manuscriptStructure')==='I0','Lost local reading on undo');
const draft=[...source.slice(0,-2),'Theorem 1.3. P(a).'];
replace(draft);
const incomplete=await ready();
assert(incomplete.structure==='?'&&!badge('#manuscriptStructure')&&incomplete.structureLines.at(-1)?.value==='S',
 'Did not distinguish an inspectable statement from its missing proof '+JSON.stringify(incomplete));
// The closed inference also appears on the implicit proof header. It
// belongs to QED and must not contaminate the first assumption.
replace([
 'Theory 1 (R).','Formulators 1.1. T(), N(), c.','Axiom 1.2. T(N()).',
 'Theorem 1.3. If N(c) then T(N()).','Assume N(c).','Conclude T(N()).','QED.'
]);
const closing=await ready();
assert(closing.structureLines.slice(-3).map(r=>r.steps[0]).join('')==='SUN',JSON.stringify(closing));
// v58 and later inspect V() as a free slot. In v57 the unreduced
// template has a conflict between the empty and filled uses of V().
replace([
 'Theory 1 (Templates).','Formulators 1.1. a, V(), d.',
 'Axiom 1.2. For any F(), if F(d) then F(a).','Axiom 1.3. V(d) implies V(d).',
 'Theorem 1.4. V(a) implies V(d).',
 'Conclude by Axiom 1.2 with (V() implies V(d)): V(a) implies V(d). QED.'
]);
const slots=await ready();
assert(slots.structure==='S'&&slots.saturationBadge==='S1I0'&&slots.structureLines.at(-1).steps.join('')==='SS',
 JSON.stringify(slots));
function switchKernel(version){
 const picker=one('#proofKernel');
 picker.value=version;
 picker.dispatchEvent(new Event('change',{bubbles:true}))
}
switchKernel('57');
const mixed=await ready();
assert(mixed.structure==='N'&&badge('#manuscriptStructure')==='I0'&&
 mixed.structureLines.at(-2).value==='S'&&mixed.structureLines.at(-1).steps.join('')==='NS'&&
 one('.cm-line a[title^="Theorem"]').dataset.saturationBadge==='I0',JSON.stringify(mixed));
switchKernel('60');
await ready();
replace([...source.slice(0,2),'Axiom 1.2. P(a).','Theorem 1.3. P(a).',
 'Assume M(P(),P(a)).','# Note',
 'Conclude P(a). We have shown that M(P(),P(a)) implies P(a). Conclude P(a). QED.'
]);
const nested=await ready();
assert(nested.structure==='N'&&nested.structureLines.map(r=>r?.value||'-').join('')==='SSSSN-N'&&
 nested.structureLines.at(-1).steps.join('')==='SNSS',JSON.stringify(nested));
one('.fitchButton').click();
await until(()=>one('.fitchPage'));
assert(badge('.fitchHeading')==='I0'&&one('.fitchScope .structureBadge[data-structure="I"]'),'Missing nested badges');
one('.proofDisclosure').click();
await until(()=>!one('.fitchPage'));
assert(read().structure==='N'&&badge('#manuscriptStructure')==='I0','Folding excluded a nonuniform subproof');
one('.proofDisclosure').click();
replace([...source.slice(0,2),'Axiom 1.2. P(a).','Theorem 1.3. P(a).',
 'Proof 1.4.','Proof 1.4.1.','Assume 1.4.1.1. M(P(),P(a)).',
 'Conclude 1.4.1.2. P(a).','QED.','Conclude 1.4.2. P(a).','QED.'
]);
const explicit=await ready();
assert(explicit.structure==='N'&&explicit.structureLines.map(r=>r?.value||'-').join('')==='SSSSSNNSNSS',
 JSON.stringify(explicit));
replace([...source.slice(0,2),
 'Theorem 1.2. If M(P(),P()) then M(P(),P()).',
 'Assume M(P(),P()). Conclude M(P(),P()). QED.'
]);
const theorem=await ready();
assert(theorem.structure==='U'&&theorem.structureLines.at(-1)?.steps.length===3,JSON.stringify(theorem));
assert(one('.proofBadge').dataset.state!=='confirmed','Inspection altered proof confirmation');
assert(one('.cm-line a[title^="Theorem"]')&&all('.cm-line a[title^="Step"]').length===0,'Missing step or theorem badge');
one('.fitchButton').click();
await until(()=>one('.fitchPage'));
assert(all('.fitchStep .structureBadge').length===3&&badge('.fitchHeading')==='I0','Missing Fitch badges');
assert(view.state.doc.toString()===theorem.source,'Inspection changed text');
assert(requests>0&&one('#stopCompute').disabled,'Inspection triggered an ordinary check');
Worker.prototype.postMessage=send;
return {requests,structure:theorem.structure,lines:theorem.structureLines};
