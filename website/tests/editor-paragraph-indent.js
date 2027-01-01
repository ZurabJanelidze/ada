// Run with tools/preview_test.py on the editor and on public/publication.html.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const lines=['Theory 1 (Paragraphs).',
 '# Opening sentence.',
 // Trigger the editor's single-paragraph update path in a longer document.
 ...Array(32).fill(''),
 '# Another paragraph. '+('A few more words make this paragraph wrap. '.repeat(6)).trim(),
 '# Section (Local laws):',
 '// This note is omitted from the printed manuscript.',
 '# Introductory words.',
 '# Details follow.',
 '## Subsection (Cases):',
 '# Example paragraph.',
 '# Further discussion.',
 'Formulators 1.1. P(), a.',
 'Theorem 1.2. If P(a) then P(a).',
 'Assume P(a).',
 'Conclude P(a). QED.',
 'Theorem 1.3. If P(a) then P(a).',
 '# Part: First direction',
 'Assume P(a).',
 '# Part: Second direction',
 'Conclude P(a).',
 '',
 'Conclude P(a). QED.',
 '# Closing paragraph.'];
const source=lines.join('\n'),last=lines.length;
const edition=writer=>'// @displays v1 '+JSON.stringify({writer,enabled:true,entries:[]})+'\n'+source;
const raw=edition('leo');
const flush=['Opening','Introductory','Example','Closing'],indented=['Another','Details','Further'];
if(location.pathname.endsWith('/publication.html')){
 for(const writer of ['anna','cole']){
   const {blocks}=await adaPublicationView(edition(writer),[]);
   const comments=blocks.filter(b=>b.kind==='comment');
   assert(comments.length===flush.length+indented.length&&comments.every(b=>b.firstIndent),
     'First-paragraph exception leaked to '+writer)
   assert(blocks.filter(b=>b.kind==='proof').map(b=>Number(!!b.firstIndent)).join()==='0,1,1,1,1',
     'Changed proof paragraphs for '+writer)
 }
 const model=await adaPublicationView(raw,[]);
 q('#content').innerHTML='<div class="wrap reading published-work"><div id="chapter-label"></div><div id="theory-contents"></div><div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
 showPublication({id:'test',raw},model);
 const inset=p=>parseFloat(getComputedStyle(p).textIndent)/parseFloat(getComputedStyle(p).fontSize);
 function checkProse(words){
   const prose=all('.commentary p');
   assert(prose.length===words.length,'Wrong wiki paragraphs '+prose.map(p=>p.textContent));
   for(const word of words){
     const p=prose.find(p=>p.textContent.trim().startsWith(word));
     assert(p&&inset(p)===(indented.includes(word)?1.5:0),'Wrong wiki indent for '+word)
   }
 }
 checkProse(['Opening','Another']);
 q('#theory-contents a[href="#s2"]').click();
 await until(()=>q('[data-tool="proof"]'));
 checkProse(['Introductory','Details','Example','Further','Closing']);
 q('[data-tool="proof"]').click();
 const proof=all('.drawer[data-kind="proof"] p');
 assert(proof.length===2&&proof.every(p=>!inset(p)),'Consecutive proof steps should share a margin');
 const pads=proof.map(p=>parseFloat(getComputedStyle(p).paddingLeft));
 assert(pads[0]>proof[0].querySelector('.leoProofStart').getBoundingClientRect().width&&pads[0]===pads[1],
   'Wiki proof text must start after the square on both lines '+pads);
 all('[data-tool="proof"]')[1].click();
 const parts=all('.drawer[data-kind="proof"]')[1].querySelectorAll('p');
 assert([...parts].map(inset).join()==='0,0,1.5','Only a blank separates proof paragraphs');
 return {wiki:true}
}
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
async function openWriter(writer){
 const upload=q('#upload'),dt=new DataTransfer();
 dt.items.add(new File([edition(writer)],'Indent-'+writer+'.ada',{type:'text/plain'}));
 upload.files=dt.files;await upload.onchange({target:upload});await until(idle)
}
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
await openWriter('anna');
const other=await (await download('#exportLatex')).text();
for(const word of flush)assert(other.includes('\\adacomment{\\adaindent{}'+word),'Anna lost the first indent for '+word);
await openWriter('leo');
const mode=q('#languageMode');
mode.value='source';mode.dispatchEvent(new Event('change'));
const proofStart=lines.indexOf('Assume P(a).')+1;
view.dispatch({selection:{anchor:view.state.doc.line(proofStart).from},scrollIntoView:true});
const sourceIndent=()=>all('#editor .cm-line').filter(n=>parseFloat(getComputedStyle(n).textIndent)>0)
  .map(n=>view.state.doc.lineAt(view.posAtDOM(n)).number);
await until(()=>sourceIndent().length===1);
assert(sourceIndent().join()===String(last-1),'Wrong Source proof indents '+sourceIndent());
const tex=await (await download('#exportLatex')).text();
const proof=tex.split('\n').filter(s=>s.startsWith('\\adaproofstep{'));
assert(tex.includes('\\newcommand{\\adaindent}{\\hspace*{1.5em}}')&&!tex.includes('\\adapar{0}{\\adaindent{}#1}'),'Unconditional LaTeX comment indent');
const comments=tex.split('\n').filter(s=>s.startsWith('\\adacomment{'));
for(const word of [...flush,...indented]){
 const line=comments.find(s=>s.includes(word));
 assert(line&&line.includes('\\adaindent{}')===indented.includes(word),'Wrong LaTeX indent for '+word+' '+line)
}
assert(proof.map(p=>Number(p.includes('\\adaindent{}'))).join()==='0,0,0,0,1','Wrong proof indents '+proof);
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
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const hit=n=>q('.nbHit[data-line="'+n+'"]');
await until(()=>hit(last)||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
function starts(prefix){
 const group=all('.nbPaper>svg>g').find(g=>g.textContent.replace(/^Proof\./,'').startsWith(prefix)),lines=new Map();
 assert(group,'Missing notebook paragraph '+prefix);
 for(const t of group.querySelectorAll('text:not(.nbProofLabel)')){
   const y=Number(t.getAttribute('y'));
   if(!lines.has(y))lines.set(y,Number(t.getAttribute('x')))
 }
 return [...lines.values()]
}
const x=starts('Theorem')[0],wrap=starts('Another'),indent=x+16.5;
const same=(a,b)=>Math.abs(a-b)<.03;
assert(wrap.length>2&&wrap.slice(1).every(n=>same(n,x)),'Indented wraps '+wrap);
const proofMargin=starts('Suppose')[0],square=q('.nbProofStart');
assert(proofMargin>square.x.baseVal.value+square.width.baseVal.value&&same(starts('Thus')[0],proofMargin),
  'Consecutive proof steps should align after the opening square');
const conclusions=all('.nbPaper>svg>g').filter(g=>g.textContent.startsWith('Thus'));
assert(same(Number(conclusions.at(-1).querySelector('text').getAttribute('x')),proofMargin+16.5),
  'A blank line must still start a new proof paragraph');
for(const word of [...flush,...indented])assert(same(starts(word)[0],indented.includes(word)?indent:x),'Wrong Notebook indent for '+word);
for(const word of [...flush,...indented,'Thus'])assert(same(printed(word),starts(word)[0]),'PDF and Notebook disagree for '+word);
assert(view.state.doc.toString()===source,'Indent changed manuscript');
async function editEnd(n){
 hit(n).click();
 await until(()=>q('.nbType')?.dataset.line===String(n));
 const field=q('.nbType'),end=new Range();
 end.selectNodeContents(field);end.collapse(false);
 getSelection().removeAllRanges();getSelection().addRange(end);
 return field
}
// Updating a single paragraph must preserve its previous sibling's context.
for(const word of ['Example','Further']){
 await editEnd(lines.findIndex(l=>l.startsWith('# '+word))+1);
 assert(document.execCommand('insertText',false,' Added.'),'Could not edit '+word);
 await until(()=>all('.nbPaper>svg>g').some(g=>g.textContent.startsWith(word)&&g.textContent.includes('Added.')));
 assert(same(starts(word)[0],indented.includes(word)?indent:x),'Editing changed indent for '+word)
}
const field=await editEnd(last);
field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
await until(()=>hit(last+1)&&q('.nbType')?.dataset.line===String(last+1)&&q('.nbCaret'));
const mark=q('.nbCaret').getBoundingClientRect(),page=q('.nbCaret').closest('.nbPaper').getBoundingClientRect();
assert(Math.abs((mark.left-page.left)*595.28/page.width-indent)<1,'New paragraph caret not indented');
assert(document.execCommand('insertText',false,'New paragraph.'),'Could not type');
await until(()=>all('.nbPaper>svg>g').some(g=>g.textContent.startsWith('Newparagraph.')));
assert(same(starts('Newparagraph.')[0],indent),'Typing lost indent');
assert(!/^\s/.test(view.state.doc.line(last+1).text),'Indent leaked to source');
const start=await editEnd(proofStart);
start.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
await until(()=>hit(proofStart+1)&&q('.nbType')?.dataset.line===String(proofStart+1)&&q('.nbCaret'));
const proofX=()=>{
 const marker=q('.nbCaret'),box=marker.closest('.nbPaper').getBoundingClientRect();
 return (marker.getBoundingClientRect().left-box.left)*595.28/box.width
};
await until(()=>Math.abs(proofX()-proofMargin)<1);
assert(document.execCommand('insertText',false,'Conclude P(a).'),'Could not type in a proof');
await until(()=>starts('Thus').length&&view.state.doc.line(proofStart+1).text==='Conclude P(a).');
assert(same(starts('Thus')[0],proofMargin),'Typing lost the proof margin');
return {notebook:true,headings:true,editing:true,enter:true,wrap:true,latex:true,pdf:true}
