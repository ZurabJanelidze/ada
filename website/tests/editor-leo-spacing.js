const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const source=[
 'Theory 1 (Spacing).',
 '# The remainder of this sentence can be distributed evenly over nearly all of the available space.',
 '# We can apply the argument in the previous proof to the following short expression here: $P(a)$.',
 '# We can apply the argument in the previous proof to the following short expression here $P(a)$.',
 '# The argument applies: $P(a)$.',
 '# We can apply the argument in the previous proof to the following short expression here: $P(a) \\Leftrightarrow Q(a) \\land R(a) \\land P(a) \\land Q(a)$.',
 '# Tiny.',
 '# We can apply the argument in the previous proof to the following short expression. Hence if $p=q$, then $q=p$.'
].join('\n');
const raw=writer=>'// @displays v1 '+JSON.stringify({writer,enabled:true,entries:[]})+'\n'+source;
if(location.pathname.endsWith('/publication.html')){
 const model=await adaPublicationView(raw('leo'),[]);
 q('#content').innerHTML='<div class="wrap reading published-work"><div id="chapter-label"></div><div id="theory-contents"></div><div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
 showPublication({id:'test',raw:raw('anna')},await adaPublicationView(raw('anna'),[]));
 assert(!q('ada-leo-fit'),'Applied Leo spacing to another writer');
 showPublication({id:'test',raw:raw('leo')},model);
 const notes=all('.commentary p');
 await document.fonts.ready;
 const hold=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const report=()=>notes.map(n=>{
  const r=document.createRange();r.selectNodeContents(n);
  const box=n.getBoundingClientRect(),marks=[...r.getClientRects()].filter(t=>t.width>0&&t.height>0);
  const right=Math.max(...marks.map(m=>m.right));
  return [n.textContent.slice(0,21),n.clientWidth,n.style.textAlignLast,n.style.wordSpacing,n.querySelector('ada-colon')?.dataset.layout,box.height,right-box.left,box.right-right]
 });
 for(const n of notes)n.style.width='1150px';
 await hold();
 const original=report();
 for(const [i,n] of notes.entries())n.style.width=Math.round(original[i][6]+(i===0?9:-7))+'px';
 await hold();
 const adjusted=report();
 for(const n of notes)n.style.width='1150px';
 await hold();

 assert(adjusted[0][2]==='justify','Missing near-full last line');
 for(const i of [0,1,2]){
  const row=adjusted[i];
  assert(row[5]===original[i][5]&&Math.abs(row[7])<1,'Failed to fit wiki paragraph '+row);
  if(i)assert(parseFloat(row[3])<0&&parseFloat(row[3])>=-.9,'Excessive spacing change '+row)
 }
 assert(adjusted[1][4]==='inline'&&adjusted[4][4]==='display','Changed short or long colon behavior');
 assert(!adjusted[3][3]&&!adjusted[5][2],'Forced short text to fit');
 assert(report().every(row=>!row[2]&&!row[3]),'Stale wiki spacing after resize');
 return 'Leo wiki spacing and resizing'
}
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
async function loadWriter(writer){
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([raw(writer)],'Spacing-'+writer+'.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle)
}
async function download(format){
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
await loadWriter('anna');
const other=await (await download('tex')).text();
assert(!other.includes('\\ada@leotrue'),'Applied Leo spacing to another TeX writer');
await loadWriter('leo');
const tex=await (await download('tex')).text();
assert(tex.includes('\\ada@leotrue')&&tex.includes('plus .075em minus .05em')&&
  tex.includes('\\ada@lastline\\ada@scan')&&tex.includes('\\penalty300'),'Missing TeX spacing');
const pdf=await window.PDFLib.PDFDocument.load(await (await download('pdf')).arrayBuffer());
const printed=[];
for(const page of pdf.getPages()){
 const streams=page.node.Contents();
 for(const stream of streams?.asArray?.()||[streams]){
   const data=new Blob([pdf.context.lookup(stream).getContents()]);
   const ops=await new Response(data.stream().pipeThrough(new DecompressionStream('deflate'))).text();
   for(const m of ops.matchAll(/([.0-9]+) [.0-9]+ T[dm] <(?:73706163652e|2e)> Tj/ig))printed.push(Number(m[1]))
 }
}
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="8"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
const groups=all('.nbPaper>svg>g');
const lines=groups.slice(-7).map(g=>[...g.querySelectorAll('text')]);
const x=t=>+t.getAttribute('x'),y=t=>+t.getAttribute('y');
const gap=row=>x(row[1])-x(row[0])-row[0].getComputedTextLength();
const height=row=>new Set(row.map(y)).size;
for(const row of lines.slice(0,3)){
 const end=row.at(-1);
 assert(height(row)===1&&Math.abs(x(end)+end.getComputedTextLength()-524.28)<.06,'Notebook right margin');
 assert(printed.some(value=>Math.abs(value-x(end))<.06),'PDF right margin '+printed)
}
const normal=gap(lines[3]);
assert(gap(lines[0])>normal&&gap(lines[0])<normal+.83,'Incorrect stretch');
assert(lines.slice(1,3).every(line=>gap(line)<normal&&gap(line)>=normal-.56),'Incorrect compression');
assert(height(lines[4])===2,'Long equivalence left display');
assert(x(lines[5][0])<90,'Centered a short paragraph');
const last=lines[6],lead=last.find(t=>t.textContent==='Hence');
assert(height(last)===2&&y(lead)===y(last.at(-1))&&x(lead)===71,'Split lead from short formula');
return 'Leo notebook, PDF and TeX spacing'
