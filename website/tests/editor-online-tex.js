// Run with tests/online_notebook_preview.py. All requests outside the test origin are blocked.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>q('#exportNativeTex')&&q('#stopCompute').disabled,45000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const marker=s=>'// @latex '+JSON.stringify(s);
const square='\\xymatrix@C=3em@R=2em{ A \\ar[r]^f \\ar[d]_g & B \\ar[d]^h \\\\ C \\ar[r]_k & D }';
const parallel='\\xymatrix{X \\ar@<.6ex>[r]^f \\ar@<-.6ex>[r]_g & Y}';
const initial=['// @cover v1 '+JSON.stringify({title:'Arrows and reversals',author:'[ADA] Notebook'}),
 'Theory 1 (Arrows).','# Section (Reading a square):',
 '# Trace the two paths from A to D. The square commutes if the two composites agree.',
 marker(square),'# Now separate two parallel arrows.',marker(parallel),
 'Formulators 1.1. a.','Axiom 1.2. a.','Theorem 1.3. a.','Conclude a. QED.'].join('\n');
const upload=q('#upload'),data=new DataTransfer();
data.items.add(new File([initial],'Arrows.ada',{type:'text/plain'}));
upload.files=data.files;await upload.onchange({target:upload});await until(()=>q('#stopCompute').disabled);
const unchanged=view.state.doc.toString();
const mode=m=>{q('#languageMode').value=m;q('#languageMode').dispatchEvent(new Event('change'))};
mode('notebook');
await until(()=>q('.nbPaper')&&q('#nbLivePdf'),30000);
q('#nbTools button:nth-child(2)').click();await wait(180);
const state=()=>q('#nbWebPreview')?.dataset.state;
const canvas=()=>q('.nbPdfCanvas canvas');
const report=()=>[state(),q('.nbPdfStatus')?.textContent,q('.nbPdfStatus')?.title,q('.nbCompileMessage')?.textContent].join(' / ');
async function ready(old){
 try{await until(()=>state()==='error'||(state()==='ready'&&canvas()&&canvas()!==old),55000)}
 catch(e){throw Error('Waiting for canvas '+report())}
 assert(state()==='ready',report());
 const c=canvas();
 const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
 assert(pixels.some((val,i)=>i%4===0&&val<100),'Empty PDF canvas');
 const blob=await (await fetch(q('#nbPdfSave').href)).blob();
 assert(await blob.slice(0,5).text()==='%PDF-'&&blob.size>10000,'Invalid PDF');
 return c
}
q('#nbLivePdf').click();
const first=await ready();
const count=q('.nbPdfPage').textContent;
assert(count.startsWith('2 / '),'Expected the manuscript after its cover, got '+count);
assert(view.state.doc.toString()===unchanged,'Showing the PDF changed the manuscript');
const control=t=>q('#nbWebPreview [title="'+t+'"]').click();
control('Previous PDF page');await until(()=>canvas()!==first);
const cover=canvas();control('Zoom PDF in');await until(()=>canvas()!==cover);
assert(canvas().width>cover.width,'PDF zoom did not increase the size');
control('Fit PDF to width');control('Next PDF page');
await until(()=>canvas()?.getAttribute('aria-label').endsWith('2'));
const edit=async text=>{
 q('.nbEditTex').click();await until(()=>q('#nativeTexBlock'));
 q('#nativeTexBlock').value=text;
 q('#applyTexBlock').click();await wait(100)
};
await wait(250);
const last=canvas();
await edit('\\ThisIsDeliberatelyUndefined');
await until(()=>state()==='error',25000);
assert(q('.nbCompileMessage').textContent.length&&!q('#nbPdfSave').hasAttribute('href')&&canvas()===last,'Error state '+report()+' with href='+q('#nbPdfSave').hasAttribute('href')+' previous canvas='+(canvas()===last));
const message=report();
await edit(square.replace('^f','^{p}'));
await until(()=>state()!=='error',6000);
await ready(last);
assert(view.state.doc.toString().includes('^{p}'),'Typesetting lost the edit');
q('#nbPdfClose').click();
assert(!q('#nbWebPreview')&&q('#nbLivePdf').getAttribute('aria-pressed')==='false','Preview did not close');
q('#nbLivePdf').click();
await ready();
q('#nbTools button:nth-child(2)').click();
await wait(400);
return {count,ink:true,zoom:true,recovered:true,error:message.slice(0,200),width:q('#nbWebPreview').clientWidth}
