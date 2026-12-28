// Run with tools/preview_test.py on public/publication.html. The same
// proof is shown in the reader, Fitch, raw source, PDF and LaTeX.
const raw=[
 'Theory 12 (Step numbers).',
 '# Section (Deduction):',
 'Formulators 12.1. P(), a.',
 'Axiom 12.2. P(a).',
 'Theorem 12.3. P(a) implies P(a).',
 '[12.3.1] Conclude by Axiom 12.2: P(a). Conclude by [12.3.1]: P(a). [12.3.3] Assume P(a).',
 '# A note about [12.3.1].',
 'Conclude P(a). Conclude P(a). Conclude P(a). [12.3.7] Conclude by [12.3.3]#1: P(a).',
 'Conclude by [12.3.7]: P(a). [12.3.9] We have shown P(a) implies P(a). QED.',
 'Theorem 12.4. P(a).',
 '[12.4.1] Conclude by Axiom 12.2: P(a). Conclude by [12.4.1]: P(a). QED.',
 'Theorem 12.5. P(a).',
 'Proof 12.6.',
 'Proof 12.6.1.',
 'Conclude 12.6.1.1. P(a).',
 'QED.',
 'Conclude 12.6.2. P(a).',
 'QED.',
 'Proof of Theorem 12.5 by Argument 12.6.'
].join('\n');
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const model=await adaPublicationView(raw,[]),snapshot=JSON.stringify(model);
const stamps=model.verification.claims.map(c=>c.stamp);
const item={id:'wiki',raw,adaGenerated:false,proofStats:{...model.counts,stamps,confirmed:stamps.length,provenance:'publisher'}};
document.getElementById('content').innerHTML='<div class="wrap reading published-work"><div class="articleGrid">'+
  '<aside class="side"><div id="outline"><div id="theory-contents"></div></div></aside>'+
  '<div class="column"><div id="chapter-label"></div><div id="reading-status"></div>'+
  '<div id="reading-tools"></div><section id="article"></section></div></div></div>';
showPublication(item,model);
function open(n,kind){
 const e=document.getElementById('item-12.'+n);
 e.querySelector('[data-tool="'+kind+'"]').click();
 return e.querySelector('.drawer')
}
const text=n=>n.textContent.replace(/\s+/g,' ').trim();
const proof=open(3,'proof');
assert(text(proof).includes('(Conclusion 6) Conclude by Assumption 1#1'),'Missing local mark or part '+text(proof));
assert(text(proof).includes('(Conclusion 8) We have shown'),'Closing step stayed inside the subproof');
assert(text(proof).includes('A note about [12.3.1].'),'Comment renumbered as a proof label');
assert(proof.querySelector('a[href="#item-12.2"]')?.textContent==='Axiom 12.2','Statement citation changed');
function links(panel){
 for(const [id,caption] of [['6.8','Conclusion 6'],['6.3','Assumption 1#1']]){
   const target='step-'+id;
   assert(document.getElementById(target)&&panel.querySelector('a[href="#'+target+'"]')?.textContent===caption,'Lost '+caption+' or its anchor');
 }
}
links(proof);
const numbers=panel=>Array.from(panel.querySelectorAll('.fitchNumber'),text).filter(s=>/^(Assumption|Conclusion|Argument) \d+$/.test(s));
const fitch=open(3,'fitch');
links(fitch);
const actual=numbers(fitch);
assert(actual.join()===['Conclusion 1','Conclusion 2','Assumption 1','Conclusion 3','Conclusion 4',
 'Conclusion 5','Conclusion 6','Conclusion 7','Conclusion 8'].join(),'Unexpected Fitch labels '+actual);
assert(!Array.from(fitch.querySelectorAll('.fitchSentence'),text).some(s=>/\((Assumption|Conclusion|Argument) \d+\)/.test(s)),'Fitch repeated a margin number');
fitch.querySelector('.fitchHead button').click();
await until(()=>fitch.querySelector('a[href="#step-6.3"]')&&fitch.querySelector('.fitchDetail a[href="#step-6.3"]'));
assert(text(fitch).includes('Closes the subproof begun at Assumption 1.'),'Incorrect subproof link');
assert(text(open(3,'code')).includes('[12.3.7] Conclude by [12.3.3]#1'),'Canonical source changed');
assert(numbers(open(4,'fitch')).join()==='Conclusion 1,Conclusion 2','Two proofs shared a counter');
assert(numbers(open(5,'fitch')).join()==='Conclusion 1,Conclusion 2,Conclusion 3','Explicit proof not local');
assert(JSON.stringify(model)===snapshot,'Rendering mutated the checked model');
const opts={enabled:true,entries:[],showPartNumbers:false,showTheoryNumbers:false,numberSections:true,nestItemNumbers:true};
const nested=await adaPublicationView('// @displays v1 '+JSON.stringify(opts)+'\n'+raw,[]);
const printed=nested.blocks.filter(b=>b.kind==='proof').flatMap(b=>b.runs).map(r=>r.text||r.tex||'').join(' ');
assert(printed.includes('Axiom 1.2')&&printed.includes('(Conclusion 6)')&&!printed.includes('#'),'Proof numbering affected publication options');
assert(JSON.stringify(model.verification.lines)===JSON.stringify(nested.verification.lines),'Display options changed checker commands');
const script=document.createElement('script');
script.src='assets/publication-export.js';document.head.append(script);
await until(()=>window.adaExportEdition);
const tex=await (await adaExportEdition(raw,'tex')).text();
assert(tex.includes('\\adadest{6.8}(Conclusion 6)')&&tex.includes('\\adaref{6.8}{Conclusion 6}')&&tex.includes('\\adaref{6.3}{Assumption 1\\#1}'),'LaTeX lost local numbers or destinations');
assert(tex.includes('(Conclusion 8)')&&!tex.includes('(Argument 1)'),'LaTeX split the conclusion counter');
const pdf=await adaExportEdition(raw,'pdf');
assert((await pdf.slice(0,5).text())==='%PDF-','PDF creation failed');
return {labels:actual,source:true,anchors:true,latex:true,pdf:pdf.size}
