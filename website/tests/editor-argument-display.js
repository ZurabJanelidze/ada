// Run with preview_test.py against both the editor and public/publication.html.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const lines=['Theory 1 (Argument display).',
 '# Leave \\+ and \\- here.',
 'Formulators 1.1. P(), Q(), a.',
 'Theorem 1.2. If P(a) then P(a).',
 'Suppose that',
 '- P(a)',
 '-- Q(a)',
 '- P(a).',
 '\\+ Suppose P(a). Hence P(a). \\- Then P(a). QED.',
 'Theorem 1.3. If P(a) then P(a).',
 'Proof. Suppose P(a). Then P(a). QED.',
 'Theorem 1.4. If P(a) then P(a).',
 'Proof.',
 'Suppose P(a). Then P(a). QED.'];
const source=lines.join('\n'),last=lines.length;
const edition=writer=>'// @displays v1 '+JSON.stringify({writer,renderAll:true,enabled:true,entries:[]})+'\n'+source;
const raw=edition('leo');
function checkIndent(xs,where){
 assert(xs.length===3&&Math.abs(xs[0]-xs[2])<1&&xs[1]>xs[0]+8,
   where+' lost the nested list or its return to the outer level '+xs)
}
if(location.pathname.endsWith('/publication.html')){
 const model=await adaPublicationView(raw,[]);
 const printed=model.blocks.filter(b=>b.kind==='proof').map(b=>b.runs.map(r=>r.text||'').join(''));
 assert(printed.filter(p=>p.startsWith('Proof.')).length===3&&!printed.some(p=>p.trim()==='Proof.'||
    p.includes('Proof. Proof.')),'Wiki duplicated a typed proof header '+printed);
 q('#content').innerHTML='<div class="wrap reading published-work"><div id="chapter-label"></div><div id="theory-contents"></div><div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
 showPublication({id:'test',raw},model);
 q('[data-tool="proof"]').click();
 const proof=all('.drawer[data-kind="proof"] p');
 assert(proof[0]?.textContent.trim()==='Suppose that','Repeated wiki list preamble');
 const bullets=proof.map(p=>p.querySelector('.katex-html .mord')).filter(n=>n?.textContent==='∙');
 checkIndent(bullets.map(n=>n.getBoundingClientRect().left),'Wiki');
 assert(/∵.*∴.*□/.test(proof.at(-1).textContent),'Missing scope symbols or square in published proof');
 const other=await adaPublicationView(edition('anna'),[]);
 assert(!other.blocks.some(b=>b.runs?.some(r=>/\\(?:because|therefore|bullet)/.test(r.tex))),
   'Interpreted argument controls for another writer');
 return {wiki:true}
}
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File([raw],'Arguments.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
async function download(id){
 let file;
 const click=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){file=fetch(this.href).then(r=>r.blob())};
 try{
   q(id).click();
   await until(()=>file||q('.importError'),60000);
   assert(file,q('.importError')?.textContent||'Download failed');
   return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
const tex=await (await download('#exportLatex')).text();
const proof=tex.split('\n').filter(s=>s.startsWith('\\adaproofstep{'));
assert(proof[0]?.endsWith('Suppose that}'),'Repeated TeX list preamble '+proof[0]);
assert(proof.some(p=>p.includes('\\(\\because\\)')&&p.includes('\\(\\therefore\\)')&&
  p.endsWith('\\adaendproof{}}')),'Wrong TeX proof ending '+proof);
assert(proof.join('').match(/Proof\./g)?.length===3&&!proof.at(-1).includes('\\adaindent'),
  'Repeated heading or indented first line after explicit proof header '+proof);
const items=proof.filter(line=>line.includes('\\(\\bullet\\)'));
assert(items.map(line=>line.match(/\{([\d.]+)\}/)?.[1]).join()==='3,4.5,3'&&
  !items.some(line=>line.includes('\\adaindent')),'Wrong TeX list insets '+items);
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
// These five glyphs are the only single-character formulas in this proof.
// Compare their font and glyph id, independent of PDF font subsetting.
const signs=[...ops.slice(ops.indexOf('<50726f6f662e>')).matchAll(
  /\/(Math\d+) [\d.]+ Tf\n1 0 0 1 ([\d.]+) [\d.]+ Tm <([a-f0-9]+)> Tj\nET/gi)].slice(0,5);
const ids=signs.map(m=>m[1]+'-'+m[3]);
assert(signs.length===5&&new Set(ids.slice(0,3)).size===1&&new Set(ids).size===3,
  'Wrong number or order of PDF markers '+ids);
checkIndent(signs.slice(0,3).map(m=>Number(m[2])),'PDF');
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const hit=n=>q('.nbHit[data-line="'+n+'"]');
await until(()=>hit(last)||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
const groups=all('.nbPaper>svg>g');
hit(last).scrollIntoView({block:'center'});await wait(75);
assert(groups.some(g=>g.textContent==='Proof.Supposethat'),'Repeated notebook list preamble');
assert(groups.map(g=>g.textContent).join('').match(/Proof\./g)?.length===3,'Repeated Notebook heading');
checkIndent(groups.filter(g=>g.textContent.startsWith('∙')).map(g=>
  g.querySelector('text').getBoundingClientRect().left),'Notebook');
assert(groups.some(g=>/∵.*∴/.test(g.textContent)),'Missing Notebook scope signs');
assert(groups.some(g=>g.textContent.includes('Leave\\+and\\-here.')),'Changed commentary');
assert(view.state.doc.toString()===source,'Display altered the manuscript');
return {notebook:true,tex:true,pdf:true}
