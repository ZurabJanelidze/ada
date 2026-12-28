// Run with tools/preview_test.py on the editor and on public/publication.html.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const raw=['Theory 1 (Paragraphs).',
 '# Opening sentence. '+('A few more words make this paragraph wrap. '.repeat(6)).trim(),
 '# Another paragraph.',
 'Formulators 1.1. P(), a.',
 'Theorem 1.2. If P(a) then P(a).',
 'Assume P(a).',
 'Conclude P(a). QED.',
 '# Closing paragraph.'].join('\n');
if(location.pathname.endsWith('/publication.html')){
 const model=await adaPublicationView(raw,[]);
 q('#content').innerHTML='<div class="wrap reading published-work"><div id="chapter-label"></div><div id="theory-contents"></div><div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
 showPublication({id:'test',raw},model);
 q('[data-tool="proof"]').click();
 const inset=p=>parseFloat(getComputedStyle(p).textIndent)/parseFloat(getComputedStyle(p).fontSize);
 const prose=all('.commentary p'),proof=all('.drawer[data-kind="proof"] p');
 assert(prose.length===3&&prose.every(p=>inset(p)===1.5),'Missing wiki commentary indent');
 assert(proof.length===2&&!inset(proof[0])&&inset(proof[1])===1.5,'Wrong wiki proof paragraph indent');
 return {wiki:true}
}
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const upload=q('#upload'),dt=new DataTransfer();
dt.items.add(new File([raw],'Indent.ada',{type:'text/plain'}));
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
const proof=tex.split('\n').filter(s=>s.startsWith('\\adaproofstep{'));
assert(tex.includes('\\newcommand{\\adaindent}{\\hspace*{1.5em}}')&&tex.includes('\\adapar{0}{\\adaindent{}#1}'),'Missing LaTeX comment indent');
assert(proof.length===2&&!proof[0].includes('\\adaindent{}')&&proof[1].includes('\\adaindent{}'),'Wrong proof indents '+proof);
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
function printed(word){
 const hex=[...word].map(c=>c.charCodeAt(0).toString(16)).join('');
 const result=ops.match(new RegExp('([.0-9]+) [.0-9]+ T[dm] <'+hex+'> Tj','i'));
 assert(result,'Missing PDF word '+word);return Number(result[1])
}
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="8"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
function starts(prefix){
 const group=all('.nbPaper>svg>g').find(g=>g.textContent.startsWith(prefix)),lines=new Map();
 assert(group,'Missing notebook paragraph '+prefix);
 for(const t of group.querySelectorAll('text')){
   const y=Number(t.getAttribute('y'));
   if(!lines.has(y))lines.set(y,Number(t.getAttribute('x')))
 }
 return [...lines.values()]
}
const x=starts('Theorem')[0],lines=starts('Opening'),indent=x+16.5;
const same=(a,b)=>Math.abs(a-b)<.03;
assert(lines.length>2&&same(lines[0],indent)&&lines.slice(1).every(n=>same(n,x)),'Indented wraps '+lines);
assert(same(starts('Another')[0],indent)&&same(starts('Conclude')[0],starts('Proof.')[0]+16.5),'Wrong paragraph positions');
for(const word of ['Opening','Another','Conclude'])assert(same(printed(word),starts(word)[0]),'PDF and Notebook disagree for '+word);
assert(view.state.doc.toString()===raw,'Indent changed manuscript');
q('.nbHit[data-line="8"]').click();
await until(()=>q('.nbType')?.dataset.line==='8');
const field=q('.nbType'),end=new Range();
end.selectNodeContents(field);end.collapse(false);
getSelection().removeAllRanges();getSelection().addRange(end);
field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
await until(()=>q('.nbHit[data-line="9"]')&&q('.nbType')?.dataset.line==='9'&&q('.nbCaret'));
const mark=q('.nbCaret').getBoundingClientRect(),page=q('.nbCaret').closest('.nbPaper').getBoundingClientRect();
assert(Math.abs((mark.left-page.left)*595.28/page.width-indent)<1,'New paragraph caret not indented');
assert(document.execCommand('insertText',false,'New paragraph.'),'Could not type');
await until(()=>all('.nbPaper>svg>g').some(g=>g.textContent.startsWith('Newparagraph.')));
assert(same(starts('Newparagraph.')[0],indent),'Typing lost indent');
assert(!/^\s/.test(view.state.doc.line(9).text),'Indent leaked to source');
return {notebook:true,enter:true,wrap:true,latex:true,pdf:true}
