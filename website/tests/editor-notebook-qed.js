// Run with tools/preview_test.py against the built editor.
// Measure printed glyphs, since a leading space in an SVG text node can collapse.
const q=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('#languageMode')&&q('#stopCompute').disabled,30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const settings={enabled:true,templateSyntax:'latex',entries:[],renderAll:true};
const cases=[
 'Conclude F(a).QED.',
 'Conclude F(a). QED.',
 'Conclude F(a).\nQED.',
 'Conclude F(a).   QED.',
 'Conclude as in Theorem 1.3.QED.',
 'Conclude as in Theorem 1.3. QED.'
];
const body=['Theory 1 (Spacing).','Formulators 1.1. a, F().','Axiom 1.2. F(a).',
 ...cases.flatMap((proof,i)=>['Theorem 1.'+(3+i)+'. F(a).',proof])].join('\n');
const upload=q('#upload'),data=new DataTransfer();
data.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+body],'Proofs.ada',{type:'text/plain'}));
upload.files=data.files;await upload.onchange({target:upload});await until(()=>q('#stopCompute').disabled);
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="5"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
assert(view.state.doc.toString()===body,'Rendering altered the proof source');
const ink=[...document.querySelectorAll('.nbPaper>svg text')].filter(n=>n.textContent.trim());
const markers=ink.filter(n=>n.textContent.endsWith('QED'));
assert(markers.length===cases.length,'Missing proof markers: '+markers.length);
assert(ink.some(n=>n.getAttribute('font-family')==='KaTeX_Math'&&n.textContent==='F'),'Expected typeset mathematics');
const failures=[];
const gaps=markers.map((node,i)=>{
 const proof=cases[i],start=node.getNumberOfChars()-3;
 const q=node.getStartPositionOfChar(start);
 // The period can share a text run with QED or follow an inline formula or link.
 const suffix=node.textContent.match(/\.\s*QED$/);
 const previous=suffix?node:ink[ink.indexOf(node)-1];
 assert(suffix||previous.textContent.trimEnd().endsWith('.'),'Missing full stop in '+proof);
 const index=suffix?node.getNumberOfChars()-suffix[0].length:previous.getNumberOfChars()-1;
 const dot=previous.getEndPositionOfChar(index);
 if(proof.includes('\n')&&q.y>dot.y)return 'next line';
 const gap=q.x-dot.x,em=Number(node.getAttribute('font-size'));
 if(Math.abs(q.y-dot.y)>.1||Math.abs(gap/em-.25)>.06)failures.push(proof+' (gap '+gap.toFixed(2)+' pt)');
 return Number(gap.toFixed(2))
});
assert(!failures.length,'Expected a word space before QED in '+failures.join(', '));
return {gaps};
