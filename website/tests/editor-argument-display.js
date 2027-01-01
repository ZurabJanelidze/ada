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
 const runs=model.blocks.filter(b=>b.kind==='proof').flatMap(b=>b.runs);
 assert(runs.filter(r=>r.leoStart).length===3&&!runs.some(r=>r.text?.includes('Proof.')),
   'Wiki lost or duplicated a typed proof header');
 assert(runs.filter(r=>r.leoShift).map(r=>r.leoShift).join()==='open,close','Missing wiki depth changes');
 q('#content').innerHTML='<div class="wrap reading published-work"><div id="chapter-label"></div><div id="theory-contents"></div><div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
 showPublication({id:'test',raw},model);
 q('[data-tool="proof"]').click();
 const proof=all('.drawer[data-kind="proof"] p');
 assert(/^Proof\. ■\s*Suppose that$/.test(proof[0]?.textContent.trim()),'Repeated wiki list preamble');
 const bullets=proof.map(p=>p.querySelector('.katex-html .mord')).filter(n=>n?.textContent==='∙');
 checkIndent(bullets.map(n=>n.getBoundingClientRect().left),'Wiki');
 assert(/▪.*▫.*□/.test(proof.at(-1).textContent),'Missing scope symbols or square in published proof');
 const marks=all('.drawer .leoShift');
 assert(marks.length===2&&marks.every(n=>getComputedStyle(n).textAlign==='center'&&
   getComputedStyle(n).verticalAlign==='middle'),'Misaligned wiki scope symbols');
 const [inside,outside]=marks.map(n=>n.closest('.leoProofLine'));
 assert(inside&&outside&&inside.getBoundingClientRect().bottom<=outside.getBoundingClientRect().top+.1&&
   Math.abs(parseFloat(getComputedStyle(inside).paddingInlineStart)-
     parseFloat(getComputedStyle(outside).paddingInlineStart)-.65*parseFloat(getComputedStyle(inside).fontSize))<.05,
   'Published subargument did not start and end on separate indented lines');
 q('[data-tool="fitch"]').click();
 assert(all('.fitchProof .leoShift').map(n=>n.textContent).join('')==='▪▫','Missing scope symbols in Fitch view');
 for(const button of all('[data-tool="proof"]').slice(1)){
   button.click();
   const panel=button.closest('.entry').querySelector('.drawer');
   assert(panel.querySelectorAll('.leoProofStart').length===1&&panel.textContent.match(/Proof\./g)?.length===1&&
     panel.textContent.includes('Suppose'),'Lost proof text or repeated a typed opening')
 }
 const other=await adaPublicationView(edition('anna'),[]);
 assert(!other.blocks.some(b=>b.runs?.some(r=>r.leoShift||r.leoStart||/\\(?:because|therefore|bullet)/.test(r.tex))),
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
// The inner argument and the return can occupy separate print steps.
const firstProof=proof.slice(0,proof.findIndex(p=>p.endsWith('\\adaendproof{}}'))+1).join('');
assert(/\\adadepthopen\{\}.*Suppose.*\\adadepthclose\{\}.*Then.*\\adaendproof\{\}\}$/.test(firstProof),
  'Wrong TeX depth transitions or proof ending '+proof);
assert(/\\adaproofstep\{5\.15\}\{\\adadepthopen\{\}/.test(firstProof)&&
  /\\adaproofstep\{4\.5\}\{\\adadepthclose\{\}/.test(firstProof),'Wrong TeX subargument insets '+firstProof);
assert(proof.join('').match(/\\adastartproof\{\}/g)?.length===3&&!proof.at(-1).includes('\\adaindent'),
  'Repeated heading or indented first line after explicit proof header '+proof);
const items=proof.filter(line=>line.includes('\\(\\bullet\\)'));
assert(items.map(line=>line.match(/\{([\d.]+)\}/)?.[1]).join()==='6,7.5,6'&&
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
// All three openings share the text margin. The inner pair have the
// same outside width even though the exit is a stroked rectangle.
const starts=[...ops.matchAll(/71 ([\d.]+) Td <50726f6f662e> Tj ET\s+q 0 g ([\d.]+) ([\d.]+) 7\.15 7\.15 re f Q/gi)];
assert(starts.length===3&&starts.every(m=>+m[2]>71&&m[1]===m[3]),
 'Expected three PDF proof labels followed by filled squares on the same baseline, got '+starts.length);
const firstOps=ops.slice(starts[0].index,starts[1].index);
const entry=firstOps.match(/q 0 g ([\d.]+) ([\d.]+) 3\.96 3\.96 re f Q/);
const exit=firstOps.match(/q 0 G 0\.5 w ([\d.]+) ([\d.]+) 3\.47 3\.47 re S Q/);
assert(entry&&exit,'Wrong PDF depth signs');
const near=(a,b)=>Math.abs(a-b)<.025;
// The outline is inset by half its stroke. Both marks align to the
// x-height of the words following them, on two distinct lines.
const suppose=firstOps.slice(entry.index).match(/([\d.]+) Td <537570706f7365> Tj/i);
const then=firstOps.slice(exit.index).match(/([\d.]+) Td <5468656e> Tj/i);
assert(suppose&&then&&+suppose[1]>+then[1]+10&&near(+entry[1]-(+exit[1]-.25),7.15)&&
  near(+entry[2]+3.96/2,+suppose[1]+2.75)&&near(+exit[2]+3.47/2,+then[1]+2.75),
  'PDF depth marks lost their separate lines, indentation, or adjacent words');
const signs=[...firstOps.matchAll(
  /\/(Math\d+) [\d.]+ Tf\n1 0 0 1 ([\d.]+) [\d.]+ Tm <([a-f0-9]+)> Tj\nET/gi)].slice(0,3);
const ids=signs.map(m=>m[1]+'-'+m[3]);
assert(signs.length===3&&new Set(ids).size===1,'Invalid bullet glyphs '+ids);
checkIndent(signs.map(m=>Number(m[2])),'PDF');
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const hit=n=>q('.nbHit[data-line="'+n+'"]');
await until(()=>hit(last)||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
const groups=all('.nbPaper>svg>g');
hit(last).scrollIntoView({block:'center'});await wait(75);
assert(groups.some(g=>g.querySelector('.nbProofStart')&&g.textContent==='Proof.Supposethat'),'Repeated notebook list preamble');
const openings=all('.nbPaper .nbProofStart');
assert(openings.length===3&&openings.every((n,i)=>n.previousElementSibling?.textContent==='Proof.'&&
  Math.abs(n.x.baseVal.value-Number(starts[i][2]))<.01)&&
  groups.map(g=>g.textContent).join('').match(/Proof\./g)?.length===3,
 'Misplaced or repeated Notebook heading');
checkIndent(groups.filter(g=>g.textContent.startsWith('∙')).map(g=>
  g.querySelector('text').getBoundingClientRect().left),'Notebook');
const open=q('.nbDepthOpen'),close=q('.nbDepthClose');
assert(open&&close&&!groups.some(g=>/[∵∴]/.test(g.textContent)),'Missing Notebook scope signs');
const size=n=>n.width.baseVal.value+Number(n.getAttribute('stroke-width'));
const mid=n=>n.y.baseVal.value+n.height.baseVal.value/2;
const left=n=>n.x.baseVal.value-Number(n.getAttribute('stroke-width'))/2;
const baseline=n=>Number(n.nextElementSibling?.getAttribute('y'));
assert(Math.abs(size(open)-size(close))<.01&&size(open)<size(openings[0])&&
  [open,close].every(n=>near(mid(n)+2.75,baseline(n))),'Depth symbols are not centered with the following text');
assert(open.nextElementSibling.textContent==='Suppose'&&close.nextElementSibling.textContent==='Then'&&
  mid(close)>mid(open)+10&&near(left(open)-left(close),size(openings[0])),
  'Notebook depth marks lost their separate lines or indentation');
assert(near(left(open),+entry[1])&&near(left(close),+exit[1]-.25),'Different PDF and Notebook depth insets');
assert(open.getAttribute('fill')==='black'&&close.getAttribute('fill')==='none','Wrong depth fills');
assert(groups.some(g=>g.textContent.includes('Leave\\+and\\-here.')),'Changed commentary');
assert(view.state.doc.toString()===source,'Display altered the manuscript');
return {notebook:true,tex:true,pdf:true}
