// Run tools/preview_test.py on either editor or public/publication.html.
// Check actual line positions, including after a reader column resize.
// A comment must wrap naturally while a formal expression can center.
const native='[P[x]][Q[x]][R[x]]:[S[x]]';
const source=['Theory 1 (Lines).',
 '# Inline: red orange yellow.',
 '# This explanatory sentence is long enough to leave very little room for what follows: red orange yellow green blue.',
 '# Overflow: '+('red orange yellow green blue '.repeat(6)).trim()+'.',
 '# A parenthetical phrase (like this: yellow) by itself.',
 '# Inline: {{1}}. Next: {{2}}. Note: $P(x)$, where x is fixed.',
 'Formulators 1.1. P(), a.',
 'Theorem 1.2. If P(a) then P(a).',
 '[1.2.1] Assume P(a). Conclude by [1.2.1]: P(a). QED.',
 'Theorem 1.3. For any x, F(), F(x) iff F(x).',
 'Axiom 1.4. For any x, F(), F(x) iff F(x).',
 'Axiom 1.5. Short: P(a).',
 'Axiom 1.6. This explanatory sentence is long enough to leave very little room for what follows: P(red orange yellow green blue).',
 'Axiom 1.7. Overflow: P('+('red orange yellow green blue '.repeat(6)).trim()+').',
 'Axiom 1.8. Here (inside: parentheses) and no more.',
 '// Slash: this is a comment.', '\tTabbed: this is a note.',
 'Theorem 1.9. If P(a) then P(a).','Assume P(a).','# Explanation: within proof.','Conclude P(a). QED.',
 '# Native notation leaves very little space at the end of this explanatory sentence: '+native+', where x is fixed.',
 '# Forced: {{` Z`}} in the text.',
 '# Ordinary: [ADA] and a label: [1.2.1]. Internal [P[x]]:[Q[x]]. Unfinished: [P[x].'].join('\n');
const manuscript=n=>'// @displays v1 '+JSON.stringify({enabled:true,entries:[],logicConvention:n,renderAll:false,implicitPremises:[{theory:'1',enabled:true}]})+'\n'+source;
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
 for(const index of [1,2,3,4]){
   assert(JSON.stringify(model.blocks[index].runs)===JSON.stringify(old.blocks[index].runs),
     'Convention 3 changed a wiki comment '+index);
 }
 const inline=model.blocks[5].runs.filter(r=>r.colon).map(r=>r.tex||r.text).join('');
 assert(inline.includes('P(x)')&&!inline.includes('where')&&inline.includes('1')&&inline.includes('2'),
   'Incorrect inline comment fit '+inline);
 assert(tails.length===11,'Incorrect outer colons '+tails.map(t=>t.textContent));
 for(const t of tails)t.parentElement.style.width='380px';
 assert(q('#item-1\\.3 .readingText').textContent.includes('We always have: ')&&
   q('#item-1\\.4 .readingText').textContent.includes('We define: '),'Lost generated colon');
 const [short,mid,wide,brackets,forced]=tails.slice(-5);
 assert(brackets.textContent===native+','&&forced.textContent==='Z','Lost native expression boundary');
 await document.fonts.ready;
 await until(()=>short.dataset.layout==='inline'&&mid.dataset.layout==='display'&&wide.dataset.layout==='wrap');
 const box=mid.getBoundingClientRect(),parent=mid.parentElement.getBoundingClientRect();
 assert(Math.abs(box.left+box.right-parent.left-parent.right)<2,'Display not centered');
 assert(wide.clientHeight>short.clientHeight*2,'Long sentence was forced onto one line');
 mid.parentElement.style.width='1450px';
 await until(()=>mid.dataset.layout==='inline');
 assert(q('a[href="#step-9.1"]')?.textContent==='Assumption 1','Lost the proof reference');
 return {wiki:true,comments:true,resize:true,nested:true,convention2:true}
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
const comments=tex.split('\n').filter(line=>line.startsWith('\\adacomment{'));
const fitted=comments.filter(line=>line.includes('\\adacolon{'));
assert(comments.length>=6&&fitted.length===3&&fitted[0].includes('Note: \\adacolon{')&&
  fitted[0].includes('} where x is fixed.')&&fitted[0].split('\\adacolon{').length===4,
  'TeX did not isolate inline comment expressions '+fitted);
assert(fitted[1].includes(': \\adacolon{'+native+',} where x is fixed.')&&
  fitted[2].includes('Forced: \\adacolon{Z} in the text.'),'TeX lost native expression boundaries '+fitted);
assert(tex.includes('Explanation: within proof.')&&tex.includes('Tabbed: this is a note.'),'Changed proof or tab comments');
assert(/Short: \\adacolon\{[^\n]+P\(a\)/.test(tex)&&/what follows: \\adacolon\{[^\n]+red orange yellow green blue/.test(tex),'Missing TeX groups');
assert(!tex.includes('this: \\adacolon')&&tex.includes('\\adaref{9.1}{Assumption 1}: \\adacolon{'),'Nested colon or link changed');
assert(tex.includes('We always have: \\adacolon{')&&tex.includes('We define: \\adacolon{'),'Lost generated colon');
assert(tex.includes('{~QED}}'),'QED detached from colon group');
const pdf=await window.PDFLib.PDFDocument.load(await (await download('#exportPDF')).arrayBuffer());
const hex=text=>[...text].map(c=>c.charCodeAt(0).toString(16)).join('');
const positions=text=>new RegExp('([.0-9]+) [.0-9]+ T[dm] <'+hex(text)+'> Tj','ig');
const printed=[],printedNative=[];
for(const page of pdf.getPages()){
 const streams=page.node.Contents();
 if(!streams)continue;
 for(const stream of streams.asArray?.()||[streams]){
   const data=new Blob([pdf.context.lookup(stream).getContents()]);
   const ops=await new Response(data.stream().pipeThrough(new DecompressionStream('deflate'))).text();
   for(const m of ops.matchAll(positions('(red orange yellow green blue).')))printed.push(Number(m[1]));
   for(const m of ops.matchAll(positions(native+',')))printedNative.push(Number(m[1]))
 }
}

const centered=printed.filter(x=>x>215&&x<240);
assert(centered.length===1,'Only the formal PDF tail should be centered '+printed);
assert(printedNative.length===1&&Math.abs(printedNative[0]-243.37)<1,'Native PDF expression did not center '+printedNative);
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
const comment=lines('Thisexplanatory');
assert(comment.length===2&&Math.abs(comment[0]-comment[1]-16.5)<.03,'Changed the first-line indent of the Notebook comment '+comment);
assert(lines('Axiom1.5.').length===1,'Short tail wrapped');
const display=lines('Axiom1.6.'),flow=lines('Axiom1.7.');
const operand=all('.nbPaper>svg>g text').find(t=>t.textContent==='(red orange yellow green blue).');
const rawOperand=all('.nbPaper>svg>g text').find(t=>t.textContent===native);
assert(rawOperand&&/Courier|monospace/.test(getComputedStyle(rawOperand).fontFamily),'Lost native typeface');
const left=parseFloat(rawOperand.getAttribute('x')),width=rawOperand.getComputedTextLength();
assert(Math.abs(left+width/2-297.64)<2,'Native expression did not center '+[left,width]);
assert(display.length===2&&Math.abs(parseFloat(operand?.getAttribute('x'))-centered[0])<.03,'Notebook and PDF line positions disagree '+display);
assert(flow.length>=3&&flow.every(x=>Math.abs(x-flow[0])<.03),'Oversized tail did not wrap normally '+flow);
return {comments:true,inline:true,display:true,wrap:true,tex:true,pdf:true,notebook:true}
