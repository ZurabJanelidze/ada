// Proof widths cover all three spellings and an unavoidable line break.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cases=[
 ['Assume',1,'(Assumption 1)'],['Assume',41,'(Assump. 1)'],['Assume',47,'(A. 1)'],
 ['Assume',61,'(Assumption 1)',2],['Conclude',1,'(Conclusion 1)'],
 ['Conclude',51,'(Conc 1)'],['Conclude',53,'(C. 1)'],['Conclude',61,'(Conclusion 1)',2],
 ['By',13,'ByAssump. 1,'],['By',18,'ByA. 1,']
];
const list=['Theory 1 (Proof labels).','# Assumption 1 and Conclusion 1 are words in a comment.'];
for(const [k,[cmd,n]] of cases.entries()){
 const goal='P('+'x'.repeat(n)+')',tag='[1.'+(k+1)+'.1]';
 list.push('Theorem 1.'+(k+1)+'. '+goal+'.',
   tag+' '+(cmd==='By'?'Assume F(x). Conclude by '+tag+':':cmd)+' '+goal+'. QED.')
}
const source=list.join('\n');
const input=q('#upload'),files=new DataTransfer();
const raw=writer=>'// @displays v1 '+JSON.stringify({writer,enabled:true,renderAll:true,entries:[]})+'\n'+source;
files.items.add(new File([raw('leo')],'Labels.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const unchanged=()=>assert(view.state.doc.toString()===source,'A layout choice changed the source');
async function download(format){
 let file;
 const click=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){file=fetch(this.href).then(r=>r.blob())};
 try{
   q(format==='tex'?'#exportLatex':'#exportPDF').click();
   await until(()=>file||q('.importError'),60000);
   assert(file,q('.importError')?.textContent||'Missing '+format);
   return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
const tex=await (await download('tex')).text();
const body=tex.split('\\mainmatter').at(-1);
for(const forms of ['{(Assumption 1)}{(Assump. 1)}{(A. 1)}','{(Conclusion 1)}{(Conc 1)}{(C. 1)}'])
 assert(body.includes('\\adaproofterm'+forms),'Missing TeX label variants '+forms);
assert(/\\adaproofterm\{\\adaref\{([\d.]+)\}\{Assumption 1\}\}\{\\adaref\{\1\}\{Assump\. 1\}\}\{\\adaref\{\1\}\{A\. 1\}\}/.test(body),'TeX reference lost its destination');
const pdf=await window.PDFLib.PDFDocument.load(await (await download('pdf')).arrayBuffer());
let ink='';
for(const page of pdf.getPages()){
 const streams=page.node.Contents();
 for(const stream of streams?.asArray?.()||[streams]){
   const data=new Blob([pdf.context.lookup(stream).getContents()]);
   const ops=await new Response(data.stream().pipeThrough(new DecompressionStream('deflate'))).text();
   for(const m of ops.matchAll(/<([a-f\d]+)> Tj/ig))ink+=m[1].replace(/../g,h=>String.fromCharCode(parseInt(h,16)))
 }
}
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="'+list.length+'"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
const groups=all('.nbPaper>svg>g'),proofs=groups.filter(g=>g.textContent.startsWith('Proof.'));
assert(proofs.length===cases.length,'Missing proofs');
assert(groups.some(g=>g.textContent.includes('Assumption1andConclusion1')),'Comment changed');
for(const [i,[,,label,lines=1]] of cases.entries()){
 const g=proofs[i],plain=[...g.querySelectorAll('text')].filter(el=>!el.closest('g svg'));
 assert(g.textContent.includes(label),'Notebook label '+i+' '+g.textContent);
 assert(new Set(plain.map(n=>n.getAttribute('y'))).size===lines,'Wrong line count '+i);
 assert(ink.includes(label),'PDF missing '+label+' '+ink.slice(-300))
}
assert(all('.nbLink[data-reference]').length>=2,'Missing citation links');
unchanged();
return 'Leo proof label fitting in the Notebook, PDF and LaTeX'
