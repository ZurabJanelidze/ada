// Run with tools/preview_test.py against the editor and public/publication.html.
// The reader fixture contains a historical introduction. In the editor the
// same introduction is supplied automatically for a compact declaration.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const settings={writer:'leo',enabled:true,entries:[{theory:'1',token:'℘[]',tex:'$\\mathcal P(#1)$',alternatives:[]}],
  renderAll:true,templateSyntax:'latex',definitionParagraphs:true};
const source=[
 'Theory 1 (Definitions).',
 'Formulators 1.1. M(,), P(), a.',
 'Theorem-Definition 1.2 (Diagonal). D(x) = M(x,x).',
 'Introduce D(x) = M(x,x). QED.',
 'Axiom-Definition 1.3 (Power set). Let ℘() be such that for any x, if P(x) then P(℘(x)).',
 'Theorem 1.4 (Identity). If P(a) then P(a).',
 'Assume P(a). Conclude P(a). QED.'
].join('\n');
const raw='// @displays v1 '+JSON.stringify(settings)+'\n'+source;
function checkTeX(tex){
 const lines=tex.split('\n').filter(s=>/^\\ada(?:proof)?step\{/.test(s));
 const proof=lines.filter(s=>s.startsWith('\\adaproofstep{'));
 assert(proof.length===1&&proof[0].includes('\\adastartproof{}'),'Wrong TeX proof count '+proof);
 assert(!/Introduce |be such that|℘\(\)/.test(lines.join(''))&&lines.some(s=>s.includes('\\mathcal P')),
  'Unexpected TeX definition '+lines)
}
if(location.pathname.endsWith('/publication.html')){
 const model=await adaPublicationView(raw,[]);
 q('#content').innerHTML='<div class="wrap reading published-work"><div id="chapter-label"></div><div id="theory-contents"></div><div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
 const stamps=model.verification.claims.map(c=>c.stamp);
 showPublication({id:'definitions',raw,adaProofs:stamps,
   proofStats:{...model.counts,stamps,confirmed:stamps.length,provenance:'publisher'}},model);
 const entry=n=>document.getElementById('item-1.'+n);
 assert(entry(2)&&entry(3)&&entry(4),'Missing entry');
 for(const n of [2,3]){
   assert(!entry(n).querySelector('[data-tool="proof"], [data-tool="fitch"], .proofControl, .structureBadge'),
     'Proof tool or credit on a definition');
   assert(!/be such that|Introduce |QED/.test(entry(n).textContent),'Unwanted definition text '+entry(n).textContent)
 }
 assert(entry(4).querySelector('[data-tool="proof"]')&&entry(4).querySelector('[data-tool="fitch"]'),'Missing ordinary proof');
 entry(4).querySelector('[data-tool="proof"]').click();
 assert(entry(4).querySelector('.drawer .leoProofStart'),'Cannot read theorem proof');
 entry(2).querySelector('[data-tool="code"]').click();
 assert(entry(2).querySelector('.drawer').textContent.includes('D(x) = M(x,x)'),'Missing original definition');
 const script=document.createElement('script');script.src='assets/publication-export.js';document.head.append(script);
 await until(()=>window.adaExportEdition);
 checkTeX(await (await adaExportEdition(raw,'tex')).text());
 return {wiki:true,tex:true}
}
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const upload=q('#upload'),files=new DataTransfer();
const compact=raw.replace('Introduce D(x) = M(x,x). QED.\n','');
files.items.add(new File([compact],'Definitions.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const before=view.state.doc.toString();
assert(before.includes('Introduce D(x)')&&before.includes('Let ℘() be such that'),'Missing editable source');
async function download(id){
 let file;
 const click=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){file=fetch(this.href).then(r=>r.blob())};
 try{
   q(id).click();await until(()=>file||q('.importError'),60000);
   assert(file,q('.importError')?.textContent||'Download failed');return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
checkTeX(await (await download('#exportLatex')).text());
const pdf=await PDFLib.PDFDocument.load(await (await download('#exportPDF')).arrayBuffer());
let ops='';
for(const page of pdf.getPages()){
 const streams=page.node.Contents();
 if(!streams)continue;
 for(const stream of streams.asArray?.()||[streams]){
   const data=new Blob([pdf.context.lookup(stream).getContents()]);
   ops+=await new Response(data.stream().pipeThrough(new DecompressionStream('deflate'))).text()
 }
}
assert(ops.match(/<50726f6f662e> Tj/gi)?.length===1,'Expected only one Proof. label in the PDF');
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const hit=n=>q('.nbHit[data-line="'+n+'"]');
await until(()=>hit(7)||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
const ink=()=>all('.nbPaper>svg').map(n=>n.textContent).join('').replace(/\s/g,'');
assert(hit(3)&&!hit(4)&&hit(5)&&hit(6),'Hidden the wrong Notebook paragraph');
assert(all('.nbProofStart').length===1&&!/Introduce|besuchthat|℘\(\)/.test(ink()),'Unexpected Notebook text '+ink());
for(const n of [3,5]){
 const side=q('.nbRight[data-line="'+n+'"]');
 assert(side&&!side.querySelector('.nbVerdict,.nbRemoveProof,.proofUnitBadge'),'Proof affordance on definition '+n)
}
assert(q('.nbRight[data-line="6"] .nbVerdict'),'No ordinary theorem verdict');
assert(view.state.doc.toString()===before,'Viewing or exporting changed the proof');
// Keyboard navigation must not open the unprinted introduction. Editing
// visible wording must still preserve the declaration at its source offset.
const field=()=>q('.nbType'),focused=n=>field()?.dataset.line===String(n)&&document.activeElement===field();
const key=k=>field().dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
hit(3).click();await until(()=>focused(3));
key('ArrowDown');await until(()=>focused(5));
assert(!hit(4)&&!field().textContent.includes('be such that'),'Revealed hidden text during editing');
const pos=field().textContent.indexOf('Power set');
assert(pos>=0,'Missing title in editor');
getSelection().collapse(field().firstChild,pos+5);
assert(document.execCommand('insertText',false,'ful'),'Title edit failed');
const edited=before.replace('Power set','Powerful set');
await until(()=>view.state.doc.toString()===edited);
key('ArrowUp');await until(()=>focused(3));
assert(view.state.doc.toString()===edited&&!hit(4),'Editing removed the declaration or exposed the naming proof');
q('.nbLeft[data-line="3"] .nbDelete').click();
const remove=()=>all('dialog[open] button').find(b=>b.textContent==='Delete definition');
await until(remove);remove().click();
await until(()=>!view.state.doc.toString().includes('Diagonal'));
const shorter=edited.split('\n').filter((_,i)=>i!==2&&i!==3).join('\n').replace('1.3','1.2').replace('1.4','1.3');
assert(view.state.doc.toString()===shorter,
 'Deleting a definition left its introduction behind or changed other text');
q('#undo').click();await until(()=>view.state.doc.toString()===edited&&hit(7));
assert(!hit(4)&&all('.nbProofStart').length===1,'Undo exposed the hidden derivation');
hit(3).click();await until(()=>focused(3));
const name=field().textContent.indexOf('D(x)');
getSelection().collapse(field().firstChild,name);
getSelection().extend(field().firstChild,name+1);
assert(document.execCommand('insertText',false,'S'),'Definition edit failed');
await until(()=>view.state.doc.toString()===edited.replaceAll('D(x)','S(x)'));
assert(!hit(4)&&!ink().includes('Introduce'),'Editing the equation revealed its introduction');

// A mismatched legacy introduction must still be reported, once, on
// the visible definition. An ordinary theorem can be checked as usual.
mode.value='source';mode.dispatchEvent(new Event('change'));
const invalid=new DataTransfer();
invalid.items.add(new File([raw.replace('Introduce D(x)','Introduce E(x)')],'Mismatch.ada',{type:'text/plain'}));
upload.files=invalid.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>hit(7),30000);
q('#run').click();await until(idle,40000);
await until(()=>q('.nbLeft[data-line="3"] .nbWarning')&&q('.nbRight[data-line="6"] .nbVerdict[data-state="confirmed"]'));
assert(!q('.nbLeft[data-line="4"],.nbRight[data-line="3"] .nbVerdict')&&!hit(4),
 'Error feedback created controls on the hidden line');
return {notebook:true,pdf:true,tex:true,editing:true,invalid:true}
