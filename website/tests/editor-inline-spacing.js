// Run with tools/preview_test.py on the editor. Add ?wikiExport=1 for the
// wiki downloader. Check physical positions, not just extracted text.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const text=['Theory 1 (Spacing).','# a{{1}}.','# a{{1}}{{2}}.','# a {{1}} {{2}} .','# b{{x}},','# c{{1}}:{{2}}!','# Fraction $\\frac{1}{2}$.'].join('\n');
const upload=q('#upload'),dt=new DataTransfer();
dt.items.add(new File([text],'Spacing.ada',{type:'text/plain'}));
upload.files=dt.files;await upload.onchange({target:upload});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const wiki=new URLSearchParams(location.search).has('wikiExport');
if(wiki){
 const script=document.createElement('script');
 script.src='../assets/publication-export.js';
 document.head.append(script);
 await until(()=>window.adaExportEdition)
}
async function download(format){
 if(wiki)return window.adaExportEdition(text,format);
 let file;
 const original=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){file=fetch(this.href).then(r=>r.blob())};
 try{
   q(format==='tex'?'#exportLatex':'#exportPDF').click();
   await until(()=>file||q('.importError'),60000);
   assert(file,q('.importError')?.textContent||'Missing '+format);
   return await file
 }finally{HTMLAnchorElement.prototype.click=original}
}
const tex=await (await download('tex')).text();
const pdf=await window.PDFLib.PDFDocument.load(await (await download('pdf')).arrayBuffer());
const content=[];
for(const page of pdf.getPages()){
 const streams=page.node.Contents();
 if(!streams)continue;
 for(const stream of streams.asArray?.()||[streams]){
   const data=new Blob([pdf.context.lookup(stream).getContents()]);
   const ops=await new Response(data.stream().pipeThrough(new DecompressionStream('deflate'))).text();
   if(ops.includes('<61> Tj'))content.push(ops)
 }
}
assert(tex.includes('\\adacomment{\\adaindent{}a\\adaexpr{1}{}\\adaexpr{2}{.}}')&&
       tex.includes('\\adacomment{\\adaindent{}a \\adaexpr{1}{} \\adaexpr{2}{} .}'),'TeX altered expression boundaries');
// At 11 pt, a and each digit have a 5.5 pt advance. Each word space is 2.75 pt.
const expected=[[0,5.5,11],[0,5.5,11,16.5],[0,8.25,16.5,24.75]];
function check(rows,name){
 assert(rows.length===3,'Missing '+name+' test lines');
 rows.forEach((xs,i)=>{
   assert(xs.length===expected[i].length&&xs.every((x,k)=>Math.abs(x-xs[0]-expected[i][k])<.025),
      name+' misplaced text in case '+i+' at '+xs)
 })
}
const pdfLines=[];
for(const [,x,hex] of content.join('\n').matchAll(/([.\d]+) [.\d]+ T[dm] <([\da-f]+)> Tj/gi)){
 if(hex==='61')pdfLines.push([]);
 if(pdfLines.length)pdfLines.at(-1).push(+x);
 if(pdfLines.length===3&&hex==='2e')break
}
check(pdfLines,'PDF');
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="7"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
const groups=all('.nbPaper>svg>g');
const runs=g=>[...g.querySelectorAll('text')];
const starts=g=>runs(g).map(n=>n.getStartPositionOfChar(0).x);
const samples=groups.filter(g=>/^a12?\.$/.test(g.textContent));
check(samples.map(starts),'Notebook');
for(const expected of ['bx,','c1:2!']){
 const group=groups.find(g=>g.textContent===expected);
 assert(group,'Missing punctuation in '+expected);
 const xs=starts(group);
 runs(group).slice(0,-1).forEach((node,i)=>{
   const end=node.getEndPositionOfChar(node.getNumberOfChars()-1).x;
   assert(Math.abs(xs[i+1]-end)<.03,'Extra gap next to '+node.textContent+' in '+expected)
 })
}
assert(groups.find(g=>g.textContent.startsWith('Fraction'))?.querySelector('image'),'Missing fraction rule');
q('.nbHit[data-line="4"]').click();
await until(()=>q('.nbType')===document.activeElement&&q('.nbCaret'));
const field=q('.nbType');
assert(field.textContent==='a {{1}} {{2}} .','Lost original delimiters');
async function point(i){
 getSelection().collapse(field.firstChild,i);
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 return parseFloat(q('.nbCaret').style.left)
}
for(const start of [2,5,8,11]){
 const outer=await point(start);
 for(const i of [start+1,start+2])assert(Math.abs(await point(i)-outer)<.02,'Caret drifted inside delimiter at '+start)
}
assert(Math.abs(await point(2)-await point(1)-2.75)<.025,'Lost authored space at caret');
assert(view.state.doc.toString()===text,'Rendering modified the original manuscript');
return {wiki,notebook:true,pdf:true,latex:true,caret:true}
