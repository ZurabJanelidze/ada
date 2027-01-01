// Run with tools/preview_test.py against the editor. Add ?wikiExport=1 to
// exercise the wiki download sandbox with the same manuscript.
const find=s=>document.querySelector(s),click=id=>find('#'+id).click();
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>find('#stopCompute').disabled;
const publication=new URLSearchParams(location.search).has('wikiExport');
await until(()=>find('.cm-content')&&idle());
if(publication){
  const script=document.createElement('script');
  script.src='../assets/publication-export.js';
  document.head.append(script);
  await until(()=>window.adaExportEdition)
}else if(find('#autoRecheck').getAttribute('aria-checked')==='true')click('autoRecheck');
const settings={enabled:true,entries:[],numberSections:publication,numberSubsections:publication,
  nestItemNumbers:publication,showTheoryNumbers:!publication};
const text=[
  'Theory 12 (Sample).','# Section (Basic laws):','## Subsection (Equality):',
  'Formulators 12.1. P(), a.','Axiom 12.2. P(a).','Theorem 12.3. P(a).',
  'Proof 12.4.','## Subsection (Inside proof):','Conclude 12.4.1. P(a).','QED.',
  '## Subsection ((One {{P(a)}}!)):','Theorem-Definition 12.5. Test(x) = P(x).','Introduce Test(x) = P(x). QED.',
  '## End Subsection.','Axiom 12.6. P(a).','## Subsection (Notes):','# Only comments.',
  '# Section (More laws):','## Subsection (When is a set empty?):',
  'Axiom-Definition 12.7. Test2(x) = P(x).','Conjecture 12.8. Test2(a).'
].join('\n');
const raw='// @displays v1 '+JSON.stringify(settings)+'\n'+text;
const expected=publication?['1.1 Equality','1.2 (One P(a)!)','1.3 Notes','2.1 When is a set empty?']:
  ['Equality','(One P(a)!)','Notes','When is a set empty?'];
async function download(format){
  if(publication)return window.adaExportEdition(raw,format);
  let file;
  const original=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){file=fetch(this.href).then(r=>r.blob())};
  try{
    click(format==='tex'?'exportLatex':'exportPDF');
    await until(()=>file||find('.importError'),60000);
    assert(file,find('.importError')?.textContent||'Missing '+format);
    return await file
  }finally{HTMLAnchorElement.prototype.click=original}
}
if(!publication){
  const input=find('#upload'),transfer=new DataTransfer();
  transfer.items.add(new File([raw],'Sample.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});await until(idle)
}
const tex=await (await download('tex')).text();
const headings=tex.split('\n').filter(s=>s.startsWith('\\subsection'));
assert(headings.length===4,'Unexpected TeX subsections '+headings);
for(const index of [0,2,3])assert(headings[index]==='\\subsection{'+expected[index]+'}',headings[index]);
// Both TeX titles keep the author's parentheses, expression and punctuation.
assert(headings[1].split('\\adaexpr{P(a)}').length===3&&headings[1].split('{(One P(a)!)}').length===3,
  'Print and PDF titles '+headings[1]);
const items=publication?['Formulators 1.1.1.','Theorem 1.1.3.','Definition 1.2.1.','Conjecture 2.1.2.']:
  ['Formulators 12.1.','Theorem 12.3.','Definition 12.5.','Conjecture 12.8.'];
for(const item of items)assert(tex.includes('\\adaheading{'+item+'}'),'Missing item '+item);
assert(tex.includes('\\textit{Inside proof.}'),'Changed proof heading');
const {PDFDocument,PDFName}=window.PDFLib;
const pdf=await PDFDocument.load(await (await download('pdf')).arrayBuffer());
const entry=(node,key)=>node.lookup(PDFName.of(key));
const bookmarks=[],subsectionTargets=[];
function walk(root){
  for(let node=entry(root,'First');node;node=entry(node,'Next')){
    const title=entry(node,'Title').decodeText();
    bookmarks.push(title);
    if(expected.includes(title))subsectionTargets.push(String(entry(node,'Dest')));
    walk(node)
  }
}
walk(entry(pdf.catalog,'Outlines'));
const actual=bookmarks.filter(s=>/Equality|One |Notes|Inside proof|When is/.test(s));
assert(JSON.stringify(actual)===JSON.stringify(expected),'PDF bookmarks '+JSON.stringify(bookmarks));
// Each generated link should land on the exact heading, including when
// several subsections share a page or a title contains a formula.
const destinations=pdf.getPages().flatMap(page=>
  (page.node.Annots()?.asArray()||[]).map(ref=>String(entry(pdf.context.lookup(ref),'Dest'))));
for(const [i,target] of subsectionTargets.entries())
  assert(destinations.filter(d=>d===target).length===1,'Missing or repeated contents link '+expected[i]);
if(!publication){
  const node=find('.cm-content'),editor=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
  assert(editor.state.doc.toString()===text,'Export edited the manuscript')
}
return {publication,actual}
