// Run tools/preview_test.py on either editor or public/publication.html.
// Check actual line positions, including after a reader column resize.
const source=['Theory 1 (Lines).',
 '# Inline: red orange yellow.',
 '# This explanatory sentence is long enough to leave very little room for what follows: red orange yellow green blue.',
 '# Overflow: '+('red orange yellow green blue '.repeat(6)).trim()+'.',
 '# A parenthetical phrase (like this: yellow) by itself.',
 '# Inline: {{1}}. Next: {{2}}.',
 'Formulators 1.1. P(), a.',
 'Theorem 1.2. If P(a) then P(a).',
 '[1.2.1] Assume P(a). Conclude by [1.2.1]: P(a). QED.',
 'Theorem 1.3. For any x, F(), F(x) iff F(x).',
 'Axiom 1.4. For any x, F(), F(x) iff F(x).'].join('\n');
const manuscript=n=>'// @displays v1 '+JSON.stringify({enabled:true,entries:[],logicConvention:n,renderAll:true,implicitPremises:[{theory:'1',enabled:true}]})+'\n'+source;
const raw=manuscript(3);
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
if(location.pathname.endsWith('/publication.html')){
 const model=await adaPublicationView(raw,[]),old=await adaPublicationView(manuscript(2),[]);
 assert(!old.blocks.some(b=>b.runs.some(r=>r.colon)),'Convention 2 changed');
 assert(JSON.stringify(model.verification.lines)===JSON.stringify(old.verification.lines),'The proof changed');
 q('#content').innerHTML='<div class="wrap reading published-work"><div id="chapter-label"></div><div id="theory-contents"></div><div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
 showPublication({id:'test',raw},model);
 q('[data-tool="proof"]').click();
 const tails=all('ada-colon');
 assert(tails.length===8,'Incorrect outer colons '+tails.map(t=>t.textContent));
 for(const t of tails)t.parentElement.style.width='380px';
 assert(q('#item-1\\.3 .readingText').textContent.includes('We always have: ')&&
   q('#item-1\\.4 .readingText').textContent.includes('We define: '),'Lost generated colon');
 const [short,mid,wide]=tails;
 await document.fonts.ready;
 await until(()=>short.dataset.layout==='inline'&&mid.dataset.layout==='display'&&wide.dataset.layout==='wrap');
 const box=mid.getBoundingClientRect(),parent=mid.parentElement.getBoundingClientRect();
 assert(Math.abs(box.left+box.right-parent.left-parent.right)<2,'Display not centered');
 assert(wide.clientHeight>short.clientHeight*2,'Long sentence was forced onto one line');
 mid.parentElement.style.width='1100px';
 await until(()=>mid.dataset.layout==='inline');
 assert(q('a[href="#step-9.1"]')?.textContent==='Assumption 1','Lost the proof reference');
 return {wiki:true,resize:true,nested:true,convention2:true}
}
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const upload=q('#upload'),dt=new DataTransfer();
dt.items.add(new File([raw],'Lines.ada',{type:'text/plain'}));
upload.files=dt.files;await upload.onchange({target:upload});await until(idle);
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
assert(tex.includes('\\adacolon{red orange yellow.}')&&tex.includes('\\adacolon{red orange yellow green blue.}'),'Missing TeX groups');
assert(!tex.includes('this: \\adacolon')&&tex.includes('\\adaref{9.1}{Assumption 1}: \\adacolon{'),'Nested colon or link changed');
assert(tex.includes('We always have: \\adacolon{')&&tex.includes('We define: \\adacolon{'),'Lost generated colon');
assert(tex.includes('{.~QED}}'),'QED detached from colon group');
const pdf=await window.PDFLib.PDFDocument.load(await (await download('#exportPDF')).arrayBuffer());
const hex=[...'red orange yellow green blue.'].map(c=>c.charCodeAt(0).toString(16)).join('');
let printed;
for(const page of pdf.getPages()){
 const streams=page.node.Contents();
 if(!streams)continue;
 for(const stream of streams.asArray?.()||[streams]){
   const data=new Blob([pdf.context.lookup(stream).getContents()]);
   const ops=await new Response(data.stream().pipeThrough(new DecompressionStream('deflate'))).text();
   const match=ops.match(new RegExp('([.0-9]+) [.0-9]+ T[dm] <'+hex+'> Tj','i'));
   if(match)printed=Number(match[1])
 }
}
assert(printed>215&&printed<240,'PDF tail was not centered '+printed);
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="6"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
const groups=all('.nbPaper>svg>g');
function lines(prefix){
 const group=groups.find(g=>g.textContent.startsWith(prefix)),starts=new Map();
 for(const t of group.querySelectorAll('text')){
   const y=Number(t.getAttribute('y'));
   if(!starts.has(y))starts.set(y,Number(t.getAttribute('x')))
 }
 return [...starts.values()]
}
assert(lines('Inline:').length===1,'Short tail wrapped');
const display=lines('Thisexplanatory'),flow=lines('Overflow:');
assert(display.length===2&&Math.abs(display[1]-printed)<.03,'Notebook and PDF line positions disagree '+display);
assert(flow.length>=3&&flow.every(x=>Math.abs(x-flow[0])<.03),'Oversized tail did not wrap normally '+flow);
return {inline:true,display:true,wrap:true,tex:true,pdf:true,notebook:true}
