// Run with tools/preview_test.py against a hosted or standalone editor build.
const q=s=>document.querySelector(s),id=n=>document.getElementById(n),idle=()=>id('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>id('languageMode')&&idle(),45000);
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const samples=[
 '\\xymatrix@C=3em@R=2em{A \\ar[r]^{f} \\ar[d]_{u} & B \\ar[d]^v \\\\ C \\ar[r]_g & D}',
 '\\xymatrix{A \\ar@<.5ex>[r]^{f} \\ar@<-.5ex>[r]_{g}& B \\ar@{->>}[r]^p & C \\ar@{^(->}[r]^i & D \\ar@{-->}[r]^j & E}',
 '\\xymatrix{X\\ar@/^/[r]^f & Y\\ar@/^/[l]^g}',
 '\\xymatrix@dr{T \\ar[r]^f \\ar[d]_g & U \\ar[d]^{h} \\\\ V \\ar[r]_{i}& W}',
 '\\xymatrix{A \\ar[1,1]^j \\ar"1,2"^k & B \\\\ C & D}',
 '\\xymatrix@L=0pt@W=2em@H=2em{A \\ar[r]^f & B}',
 '\\xymatrix{*+[F]{A} \\ar[r]^f & *++[o][F-]{B}}',
 '\\xymatrix{A \\ar[r]^f \\ar[d]_g \\ar@{}[dr]|{\\circlearrowright} & B\\ar[d]^i \\\\ C \\ar[r]_j & D}',
 '\\xymatrix{A \\ar[r]^{\\varphi_{x}} \\ar[d]_{\\pi_1} & B \\ar[d]^p \\\\ C \\ar[r]_q & D}',
 '\\xymatrix{*+\\txt{first\\\\line}\\ar[r]^{\\txt{top\\\\bottom}}& *+[F=]\\txt{last}}',
 '\\xymatrix{A \\ar[r]^f="a" & B \\ar[r]^g="b" & C \\ar@/^/ "a";"b"}',
 '\\xymatrix@!0@=4em{A \\ar[r] & B \\ar[d] \\\\ C \\ar[u] & D \\ar[l]}',
 '\\xymatrix@C=3em{A \\ar[r]^*+[F.]{f} & B \\ar@{=>}[r] & C \\ar@(ul,ur)[]^g}'
];
const raw=['Theory 1 (Arrows).',...samples.map(s=>'\t$$'+s+'$$')].join('\n');
const input=id('upload'),transfer=new DataTransfer();
transfer.items.add(new File([raw],'Problem.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});await until(idle);
const lang=id('languageMode');
lang.value='notebook';lang.dispatchEvent(new Event('change'));
await until(()=>q('.nbPaper')||q('.nbNotice'),50000);
assert(!q('.nbNotice'),q('.nbNotice')?.textContent);
// Notebook uses PDF positions and selectable glyphs over an image of the
// arrow paths. A malformed display would instead become a plain text line.
const groups=[...document.querySelectorAll('.nbPaper svg>g')].filter(g=>g.querySelector('image'));
assert(groups.length===samples.length,'Expected '+samples.length+' diagrams, found '+groups.length);
assert(groups[0].textContent==='ABCDfuvg','Missing square labels');
assert(groups[6].textContent==='ABf','Frame syntax leaked into the output');
assert(groups[9].textContent==='firstlinelasttopbottom','Multiline Xy text broke row parsing');
function coords(index){
  const xy={};
  for(const text of groups[index].querySelectorAll('text')){
    const xs=text.getAttribute('x').trim().split(/\s+/).map(Number);
    [...text.textContent].forEach((c,i)=>xy[c]={x:xs[i],y:Number(text.getAttribute('y'))})
  }
  return xy
}
const {T,U,V,W}=coords(3),{A,B,C}=coords(11);
assert(T.y<U.y&&T.y<V.y&&V.x<T.x&&T.x<U.x&&W.y>U.y,'Expected a rotated grid with upright labels');
assert(Math.abs(B.x-A.x-(C.y-A.y))<1,'Expected equal row and column spacing');

lang.value='source';lang.dispatchEvent(new Event('change'));
async function download(format){
  let file;
  const original=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){file=fetch(this.href).then(r=>r.blob())};
  try{
    id(format==='tex'?'exportLatex':'exportPDF').click();
    await until(()=>file||q('.importError'),60000);
    assert(file,q('.importError')?.textContent||'Missing '+format);
    return await file
  }finally{HTMLAnchorElement.prototype.click=original}
}
const tex=await (await download('tex')).text();
assert(tex.includes('\\usepackage[all,cmtip]{xy}'),'Missing native Xy-pic package');
for(const sample of samples)assert(tex.includes(sample),'Changed Xy-pic source '+sample);
const pdf=await window.PDFLib.PDFDocument.load(await(await download('pdf')).arrayBuffer());
assert(pdf.getPageCount()>=2,'Expected a cover and manuscript pages');
const editor=q('.cm-content'),view=editor.cmView?.view||editor.cmView?.rootView?.view||editor.cmTile?.root?.view;
assert(view.state.doc.toString()===raw,'Rendering or exporting changed the saved text');
return {diagrams:groups.length,pages:pdf.getPageCount()}
