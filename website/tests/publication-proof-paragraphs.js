// Run with tools/preview_test.py on public/publication.html.
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const header=['Theory 12 (Paragraphs).','Formulators 12.1. P(), a.','Theorem 12.2. If P(a) then P(a).'];
const first='[12.2.1] Assume P(a).',last='Conclude as in [12.2.1]. QED.';
const split=['# Part: First implication',first,'','## Subpart (Application):',last];
const tail=['# Part: Ordinary comment','# Section (Next section):',
 'Theorem 12.3. If P(a) then P(a).','Assume P(a). Conclude P(a). QED.'];
const raw=[...header,...split,...tail].join('\n');
const model=await adaPublicationView(raw,[]);
const flat=await adaPublicationView([...header,first+' '+last,...tail].join('\n'),[]);
function commands({verification:{units,lines,numbers}}){
 const unit=units.find(u=>u.stamp==='12.2');
 return unit.at.map(i=>[numbers[i],lines[i].trim()])
}
assert(!model.verification.unfinished&&model.verification.claims.length===2,'Proof boundaries changed');
assert(JSON.stringify(commands(model))===JSON.stringify(commands(flat)),'Headings or breaks changed formal steps');
assert(model.rows[3].depth===1&&model.rows[3].cluster==='Section'&&
 model.rows[6].depth===1&&model.rows[6].cluster==='Subsection','Missing proof headings');
assert(model.rows[8].depth===0&&!model.rows[8].cluster&&model.rows[9].cluster==='Section','A proof heading escaped into the theory');
assert(model.rows[4].stepLabels[0]==='Assumption 1'&&model.rows[7].stepLabels[0]==='Conclusion 1','Discontinuous step labels');
const proof=model.blocks.filter(b=>b.kind.startsWith('proof')).slice(0,4);
assert(proof.map(b=>b.kind).join()==='proofHeading,proof,proofHeading,proof','Merged paragraphs');
assert(proof.flatMap(b=>b.runs).filter(r=>r.text==='Proof.').length===1,'Repeated proof heading');
const stamps=model.verification.claims.map(c=>c.stamp);
document.getElementById('content').innerHTML='<div class="wrap reading published-work"><div class="articleGrid">'+
 '<aside class="side"><div id="outline"><div id="theory-contents"></div></div></aside>'+
 '<div class="column"><div id="chapter-label"></div><div id="reading-status"></div>'+
 '<div id="reading-tools"></div><section id="article"></section></div></div></div>';
showPublication({id:'wiki',raw,adaGenerated:false,proofStats:{...model.counts,stamps,confirmed:stamps.length,provenance:'publisher'}},model);
const entry=document.getElementById('item-12.2');
entry.querySelector('[data-tool="proof"]').click();
const drawer=entry.querySelector('.drawer');
assert(drawer.querySelectorAll('h5').length===2&&drawer.querySelectorAll('p').length===2,'Reader collapsed proof paragraphs');
assert(drawer.querySelector('a[href="#step-4.1"]')?.textContent==='Assumption 1','Citation across paragraphs failed');
assert(!document.getElementById('theory-contents').textContent.includes('Application'),'Local heading leaked into contents');
const script=document.createElement('script');script.src='assets/publication-export.js';document.head.append(script);
await until(()=>window.adaExportEdition);
const tex=await (await adaExportEdition(raw,'tex')).text();
assert(tex.split('\n').filter(s=>s.startsWith('\\adaproofheading{')).length===2,'LaTeX proof headings lost');
assert(tex.split('\n').filter(s=>s.startsWith('\\adaproofstep{')).length===3,'LaTeX merged proof rows');
return {proofHeadings:2,paragraphs:2,formalStepsPreserved:true,links:true,latex:true}
