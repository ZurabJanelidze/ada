// Run tools/preview_test.py on 'public/publication.html?id=observations'.
// Append &writer=leo to check observation proofs in Proof and Fitch.
// Supply one offline edition, then use the wiki's actual Download buttons.
const assert=(ok,message)=>{if(!ok)throw Error(message)};
function displays(source,classes,stamps){
  let sum=5381;
  for(const c of source+'\n')sum=Math.imul(sum,33)^c.charCodeAt(0);
  const signature=source.split('\n').length.toString(36)+'.'+(sum>>>0).toString(36);
  return {enabled:false,entries:[],definitionParagraphs:true,
    depthClasses:{metric:'depthUnits',limits:['8','12','16'],classes,stamps,source:signature}}
}
const older=['Theory 1 (Earlier).','Formulators 1.1. P(), a.','Axiom 1.2. P(a).',
  'Theorem 1.3. P(a).','Conclude by Axiom 1.2: P(a). QED.',
  'Theorem 1.4. P(a).','Conclude as in Theorem 1.3. QED.'].join('\n');
const parent={title:'Parent',alias:'Parent',filename:'Parent.ada',publicationId:'parent',
  inherited:true,parents:[],source:older,displays:displays(older,'01',['1.3','1.4'])};
const source=['Theory 2 (Next).',
  'Theorem 2.1 (Small). P(a).',
  '# Part: Privateheading',
  'Step: Privateproof. Conclude as in Parent.Theorem 1.4. QED.',
  'Theorem 2.2. P(a).',
  'Step: Privatelocal. Conclude as in Theorem 2.1. Step: Visibleparent. Conclude as in Parent.Theorem 1.4. Step: Privateparent. Conclude as in Parent.Theorem 1.3. Step: Privatemeasured. Conclude P(a). QED.',
  'Theorem 2.3. P(a).',
  'Step: Visiblelocal. Conclude as in Theorem 2.2. QED.',
  'Theorem 2.4 (Compact). P(a) by Parent.Theorem 1.4.',
  // The lemma stays visible even though its entire proof is omitted.
  'Theorem 2.5 (Immediate). P(a).',
  '# Part: Omittedheading',
  'Step: Firstomitted. Conclude as in Theorem 2.1.',
  'Step: Lastomitted. Conclude as in Parent.Theorem 1.3.',
  'QED.'].join('\n');
const options=displays(source,'02301',['2.1','2.2','2.3','2.4','2.5']);
const leo=new URLSearchParams(location.search).get('writer')==='leo';
if(leo)options.writer='leo';
options.observationUses={source:options.depthClasses.source,steps:[['6.4','2.1']]};
const snapshots=new Blob([JSON.stringify([parent])]).stream().pipeThrough(new CompressionStream('gzip'));
const gzip=btoa(String.fromCharCode(...new Uint8Array(await new Response(snapshots).arrayBuffer())));
const raw='// @imports '+JSON.stringify({gzip})+'\n// @displays v1 '+JSON.stringify(options)+'\n'+source;
const item={id:'observations',title:'Ranked',author:'author',version:'v1',raw,
  cover:{title:'Ranked'},ancestors:['parent'],parents:[],publishedAt:'2026-12-21'};
window.ADACloud={api:async path=>{
  if(path==='session')return {user:null};
  if(path==='publications?history=1')return {publications:[item]};
  assert(path==='publications/observations','Unexpected request '+path);
  return {publication:item}
}};
const boot=document.createElement('script');
boot.src='assets/workspace.js';document.head.append(boot);
await until(()=>document.querySelector('#edition-downloads'));
const q=s=>document.querySelector(s);
// Suppress the native save dialog while retaining the generated links.
const click=HTMLAnchorElement.prototype.click;
const files={};
try{
  HTMLAnchorElement.prototype.click=function(){if(!this.download)click.call(this)};
  for(const format of ['tex','pdf']){
    q('#edition-downloads').open=true;
    const button=q('#edition-downloads [data-format="'+format+'"]');
    button.click();
    await until(()=>!button.disabled,30000);
    const link=q('#export-status a[download="Ranked_v1.'+format+'"]');
    assert(link,q('#export-status').textContent);
    files[format]=await (await fetch(link.href)).blob()
  }
}finally{HTMLAnchorElement.prototype.click=click}
assert(await (await fetch(q('#download-source').href)).text()===raw,'Export changed the original .ada file');

// The hosted PDF writer emits WinAnsi words as hex strings in compressed
// content streams. Read the actual printed labels and steps, skipping math glyphs.
let opened=0,closed=0;
async function pdfWords(file){
  const buf=await file.arrayBuffer(),pdf=new TextDecoder('windows-1252').decode(buf);
  assert(pdf.startsWith('%PDF-'),'Missing PDF');
  const words=[];
  for(const m of pdf.matchAll(/\/Filter \/FlateDecode\s+\/Length (\d+)\s*>>\s*stream\n/g)){
    const start=m.index+m[0].length;
    const data=new Blob([buf.slice(start,start+Number(m[1]))]);
    const ops=await new Response(data.stream().pipeThrough(new DecompressionStream('deflate'))).text();
    // The 3em proof label precedes the solid square at the 71pt margin.
    opened+=(ops.match(/q 0 g 104 [\d.]+ 7\.15 7\.15 re f Q/g)||[]).length;
    closed+=(ops.match(/q 0 G [.\d]+ w [.\d]+ [.\d]+ [.\d]+ [.\d]+ re S Q/g)||[]).length;
    for(const [,hex] of ops.matchAll(/ Td <([0-9a-f]+)> Tj ET/gi))
      words.push(String.fromCharCode(...hex.match(/../g).map(s=>parseInt(s,16))))
  }
  return words.join(' ')
}
const tex=await files.tex.text(),pdf=await pdfWords(files.pdf);
const failures=[];
if(leo){
  const entry=n=>document.getElementById('item-2.'+n);
  const retained=['Privatelocal','Privateparent','Privatemeasured','Visibleparent'];
  const allUses=['Firstomitted','Lastomitted'];
  // A compact proof stays inline. A separate argument has both drawers.
  const compact=entry(4).querySelector('.readingText').textContent;
  assert(/Parent\.Lemma\s*4/.test(compact),'Wiki dropped inline observation citation '+compact);
  for(const [n,expected] of [[1,['Privateproof']],[2,retained],[5,allUses]])for(const mode of ['proof','fitch']){
    const control=entry(n).querySelector('[data-tool="'+mode+'"]');
    assert(control,'Missing '+mode+' for item '+n);
    control.click();
    const panel=entry(n).querySelector('.drawer');
    for(const phrase of expected)assert(panel.textContent.includes(phrase),mode+' dropped '+phrase+' '+panel.textContent);
    assert(panel.querySelector('.leoSquare'),mode+' lost the end of the proof')
  }
  for(const text of [tex.slice(tex.indexOf('\\mainmatter'),tex.indexOf('\\backmatter')),pdf]){
    for(const label of ['Observation 1 (Small)','Observation 4 (Compact)','Parent.Observation 3',...retained,...allUses])
      assert(text.includes(label),'Export dropped '+label);
    assert(text.includes('Privateheading')&&text.includes('Privateproof'),'Export dropped observation proof '+text);
    assert((text.match(/Parent\.Lemma 4/g)||[]).length===3,'Export dropped a regular or inline observation citation '+text);
  }
  const main=tex.slice(tex.indexOf('\\mainmatter'),tex.indexOf('\\backmatter'));
  assert((main.match(/\\adastartproof\{\}/g)||[]).length===4&&
    (main.match(/\\adaendproof\{\}/g)||[]).length===4,'Expected four separate proofs and one inline proof in LaTeX');
  assert(opened===4&&closed===4,'Expected four PDF proof pairs, found '+opened+' and '+closed);
  return {pdf:true,latex:true,proof:true,fitch:true,writer:'leo'}
}
for(const [format,text] of [['LaTeX',tex.slice(tex.indexOf('\\mainmatter'),tex.indexOf('\\backmatter'))],['PDF',pdf]]){
  for(const expected of ['Observation 2.1 (Small)','Proposition 2.2','Visibleparent','Theorem 2.3','Visiblelocal','Observation 2.4 (Compact)','Lemma 2.5 (Immediate)'])
    if(!text.includes(expected))failures.push(format+' lost '+expected);
  for(const hidden of ['Privateheading','Privateproof','Privatelocal','Privateparent','Privatemeasured','Parent.Observation 1.3',
    'Omittedheading','Firstomitted','Lastomitted'])
    if(text.includes(hidden))failures.push(format+' included '+hidden);
  if((text.match(/Parent\.Lemma 1\.4/g)||[]).length!==1)failures.push(format+' should retain only the visible lemma citation');
  if((text.match(/Conclude as in/g)||[]).length!==2)failures.push(format+' has an incorrect number of visible deductions');
  if((text.match(/\bProof\./g)||[]).length!==2)failures.push(format+' should open only the two surviving proofs');
  if((text.match(/\bQED\b/g)||[]).length!==2)failures.push(format+' should close both surviving proofs')
}
assert(!failures.length,failures.join(', '));
return {pdf:files.pdf.size,tex:files.tex.size,local:true,inherited:true,implicit:true,inline:true,fullyOmitted:true,sourceIntact:true};
