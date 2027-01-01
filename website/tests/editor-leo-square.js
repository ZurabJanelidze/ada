// Run with tools/preview_test.py on the editor. Compare the ink bounds of
// each square with the final text baseline, including a wrapped proof.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const name of ['autoRecheck','insertSteps'])if(q('#'+name).getAttribute('aria-checked')==='true')q('#'+name).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=[
 'Theory 1 (A reading).',
 'Formulators 1.1. P(), a.',
 'Axiom 1.2. P(a).',
 'Theorem 1.3. P(a).',
 'Conclude as in Axiom 1.2. '.repeat(6)+'QED.',
 'Theorem 1.4. P(a).',
 'Conclude as in Axiom 1.2.',
 'QED.',
 '// The next argument is explicit.',
 'Proof 1.5.',
 'Conclude 1.5.1. P(a).',
 'QED.',
 'Theorem 1.6. Truth.',
 'Suppose u. Introduce w₁ = u. QED w₁.',
 'Theorem 1.7. P(a).',
 'The proof is easy.',
 'Theorem 1.8. P(a).',
 'Conclude as in Axiom 1.2.'
].join('\n');
const input=q('#upload'),files=new DataTransfer();
const displays={writer:'leo',enabled:true,templateSyntax:'latex',entries:[]};
files.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+source],'Square.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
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
const tex=await (await download('tex')).text();
const pdf=await window.PDFLib.PDFDocument.load(await (await download('pdf')).arrayBuffer());
const body=tex.split('\\mainmatter').at(-1).split('\\backmatter')[0];
const markers=body.match(/\\adaendproof\{\}|\\tag\*\{\\adaproofsquare\}/g)||[];
assert(markers.length===5&&!body.includes('QED'),'LaTeX endings differ from Leo’s reading. '+body);
assert(tex.includes('\\makebox[3em][l]{\\textit{Proof.}}\\rule{.65em}{.65em}')&&
  body.match(/\\adaproofstep\{4\.5\}\{\\adastartproof\{\}/g)?.length===6,
  'LaTeX needs a single heading before each opening square');
assert(tex.includes('\\hskip .5em plus 1fill\\adaproofsquare')&&tex.includes('\\adaoutline{.54}{.055}'),'LaTeX needs a flush-right hollow square');
function check(format,stroke,x,y,w,h,baseline){
 assert(stroke>0&&w>stroke&&Math.abs(w-h)<.02,'Invalid '+format+' square');
 assert(Math.abs(x+w+stroke/2-524.28)<.025,'Incorrect '+format+' right edge '+(x+w+stroke/2));
 const bottom=format==='PDF'?y-stroke/2:y+h+stroke/2;
 assert(Math.abs(bottom-baseline)<.025,format+' square at '+bottom+' instead of baseline '+baseline)
}
const pdfBaselines=[];
for(const page of pdf.getPages()){
 const streams=page.node.Contents();
 if(!streams)continue;
 for(const stream of streams.asArray?.()||[streams]){
   const data=new Blob([pdf.context.lookup(stream).getContents()]);
   const ops=await new Response(data.stream().pipeThrough(new DecompressionStream('deflate'))).text();
   assert(!/<[a-f0-9]*514544[a-f0-9]*> Tj/i.test(ops),'PDF still contains QED');
   for(const match of ops.matchAll(/q 0 G ([.\d]+) w ([.\d]+) ([.\d]+) ([.\d]+) ([.\d]+) re S Q/g)){
     // The compositor draws the mark just before the text on this row.
     const first=ops.slice(match.index+match[0].length).match(/([.\d]+) T[dm] <[a-f\d]+> Tj/i);
     check('PDF',...match.slice(1).map(Number),Number(first?.[1]));
     pdfBaselines.push(page.getHeight()-Number(first[1]))
   }
 }
}
assert(pdfBaselines.length===5,'Found '+pdfBaselines.length+' PDF proof squares');
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="18"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
const groups=all('.nbPaper>svg>g');
const proofs=groups.filter(g=>g.querySelector('.nbProofStart')&&!g.textContent.startsWith('Proof.Argument')||g.textContent.startsWith('(Conclusion'));
const squares=all('.nbPaper rect.nbProofSquare'),openers=all('.nbPaper rect.nbProofStart');
assert(openers.length===6&&all('.nbPaper .nbProofLabel').length===6&&openers.every(mark=>{
 const label=mark.previousElementSibling;
 if(!label?.matches('.nbProofLabel')||label.textContent!=='Proof.')return false;
 const box=label.getBBox();
 return +label.getAttribute('x')===71&&box.x+box.width<+mark.getAttribute('x')&&
  Math.abs(+label.getAttribute('y')-mark.y.baseVal.value-mark.height.baseVal.value)<.01&&
  Math.abs(+mark.getAttribute('width')-7.15)<.01&&mark.getAttribute('fill')==='black'
}),'Wrong proof openings');
assert(squares.length===5&&proofs.length===6,'Wrong notebook endings '+groups.map(g=>g.textContent));
assert(!groups.some(g=>g.textContent.includes('QED')),'Printed a QED in the notebook');
const starts=new Map();
for(const glyph of proofs[0].querySelectorAll('text:not(.nbProofLabel)')){
 const y=glyph.getAttribute('y');
 if(glyph.textContent.trim()&&!starts.has(y))starts.set(y,glyph.getStartPositionOfChar(0).x)
}
assert(starts.size>1,'The first proof did not wrap');
const [left,...wraps]=starts.values();
assert(left>openers[0].x.baseVal.value+openers[0].width.baseVal.value&&wraps.every(x=>Math.abs(x-left)<.05),
 'Wrapped proof must align with the first word after the filled square '+[left,...wraps]);
squares.forEach((node,i)=>{
 const attr=name=>Number(node.getAttribute(name));
 assert(getComputedStyle(node).fill==='none','Proof square has a fill');
 const last=[...proofs[i].querySelectorAll('text')].at(-1);
 const baseline=Number(last.getAttribute('y'));
 check('Notebook',attr('stroke-width'),attr('x'),attr('y'),attr('width'),attr('height'),baseline);
 assert(Math.abs(pdfBaselines[i]-baseline)<.025,'PDF proof '+i+' ended at '+pdfBaselines[i]+' instead of '+baseline)
});
// A standalone QED borrows the preceding line's baseline. Clicking it
// opens the writing position before that command in both proof syntaxes.
for(const [index,line] of [[1,8],[2,12]]){
 const square=all('.nbPaper rect.nbProofSquare')[index];
 square.scrollIntoView({block:'center'});await wait(40);
 const box=square.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
 const target=document.elementFromPoint(x,y);
 assert(target?.matches('.nbHit[data-line="'+line+'"]'),'Square points to the wrong line '+target?.dataset.line);
 const init={clientX:x,clientY:y,button:0,pointerType:'mouse',isPrimary:true,detail:1,bubbles:true,cancelable:true};
 target.dispatchEvent(new PointerEvent('pointerdown',{...init,buttons:1}));
 target.dispatchEvent(new PointerEvent('pointerup',init));
 target.dispatchEvent(new PointerEvent('click',init));
 await until(()=>q('.nbType[data-line="'+line+'"]')===document.activeElement&&q('.nbCaret'));
 const caret=q('.nbCaret').getBoundingClientRect();
 assert(document.activeElement.textContent==='QED.'&&getSelection().focusOffset===0&&caret.x<x-box.width,
   'The standalone square became editable on line '+line);
 const prevent=new KeyboardEvent('keydown',{key:'Delete',cancelable:true,bubbles:true});
 document.activeElement.dispatchEvent(prevent);
 assert(prevent.defaultPrevented,'Delete could reach the closing square on line '+line)
}
assert(view.state.doc.toString()===source,'The writer changed the manuscript');
return {notebook:squares.length,pdf:pdfBaselines.length,latex:markers.length};
