// /opt/anaconda3/bin/python -B tests/online_notebook_preview.py tests/editor-online-export.js /tmp/online-export.png
const q=s=>document.querySelector(s);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>q('#exportNativeTex')&&q('#stopCompute').disabled,45000);
assert(!q('meta[name="ada-local-tex"]'),'This test requires a static site without a local TeX service');
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const tex=[
  '\\documentclass[11pt]{article}',
  '\\usepackage[all,cmtip]{xy}',
  '\\usepackage{adanotebooktest}',
  '\\begin{document}',
  '\\[\\xymatrix{A \\ar[r]^{\\nbTestLabel} \\ar[d]_g & B \\ar[d]^h \\\\ C \\ar[r]_k & D}\\]',
  '\\end{document}'
].join('\n');
const manuscript='// @latex '+JSON.stringify(tex);
view.dispatch({changes:{from:0,to:view.state.doc.length,insert:manuscript}});
q('#exportMenu').click();
assert(!q('#exportMenuPanel').hidden,'Missing Export menu');
q('#exportNativeTex').click();
const source=q('#nativeTexSource'),compile=q('#compileNativeTex'),status=q('#nativeTexStatus');
assert(q('#dialog').open&&source?.value===tex&&compile&&status,'Missing Full LaTeX compilation controls');
const files=q('#dialog .nbAttachments input[type=file]');
const choose=q('#dialog .nbAttachments button:first-child');
const clear=q('#dialog .nbAttachments button:nth-child(2)');
assert(files?.multiple&&clear.hidden&&choose,'Missing file picker');
const edit=value=>{
  source.value=value;source.dispatchEvent(new Event('input',{bubbles:true}));
  assert(!q('#nativeTexView')&&!q('#nativeTexFile'),'An old PDF survived a source change')
};
async function run(){
  compile.click();
  await until(()=>compile.textContent.trim()==='Compile PDF',90000);
  return status.textContent
}
async function pdfPages(){
  const log=await run();
  const preview=q('#nativeTexView'),save=q('#nativeTexFile');
  assert(preview&&preview.href===save?.href&&preview.href.startsWith('blob:')&&
    save.download.endsWith('.pdf'),'Missing browser-generated PDF. '+log);
  const blob=await(await fetch(save.href)).blob();
  assert(blob.type==='application/pdf'&&await blob.slice(0,5).text()==='%PDF-','Invalid PDF download');
  const pdf=await window.PDFLib.PDFDocument.load(await blob.arrayBuffer());
  return pdf.getPageCount()
}
const upload=new DataTransfer();
const sty='\\ProvidesPackage{adanotebooktest}\n\\newcommand{\\nbTestLabel}{f}\n\\endinput\n';
upload.items.add(new File([sty],'adanotebooktest.sty',{type:'text/plain'}));
files.files=upload.files;
files.dispatchEvent(new Event('change',{bubbles:true}));
assert(!clear.hidden&&choose.title.includes('adanotebooktest.sty'),'Package was not attached');
// The reviewed source contains a second page, while the manuscript does not.
edit(tex.replace('\\end{document}','\\newpage Reviewed copy.\n\\end{document}'));
const pages=await pdfPages();
assert(pages===2,'Expected two pages from the reviewed source, received '+pages);
clear.click();
assert(clear.hidden&&!q('#nativeTexFile')&&!q('#nativeTexView'),'Clear did not invalidate the compiled PDF');
const missing=await run();
assert(!q('#nativeTexFile')&&/adanotebooktest/i.test(missing),'A removed style was retained or unreported. '+missing);
edit(tex.replace('\\usepackage{adanotebooktest}','\\newcommand{\\nbTestLabel}{f}'));
const recovered=await pdfPages();
assert(recovered===1,'Correcting the missing package did not recover the one-page PDF');
assert(view.state.doc.toString()===manuscript,'Export edited the original manuscript');
return {xy:true,attached:'adanotebooktest.sty',pages,clear:true,recovered};
