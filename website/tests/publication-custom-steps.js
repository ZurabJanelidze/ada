// Run with tools/preview_test.py on public/publication.html.
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const raw=[
  'Theory 12 (Custom labels).',
  'Formulators 12.1. P(), a.',
  'Theorem 12.2. If P(a) then P(a).',
  'Step: (7). We prove Identity.',
  '# Part: Repetition',
  'Step: (8). Assume P(a). Step: (9). Conclude as in Step (8).',
  'Next, Step: (10). Conclude as in Step (7). Conclude as in Step (10). QED.',
  'Theorem 12.3. If P(a) then P(a).',
  'Step: (7). Assume P(a). Step: (8). Conclude as in Step (7). QED.',
  'Theorem 12.4. If P(a) then P(a).',
  'Assume P(a). Step: a custom name for the step. Conclude as in Theorem 12.2. Step: the first conclusion of this argument. Conclude by Step a custom name for the step: P(a).',
  'Conclude as in Step the first conclusion of this argument. QED.'
].join('\n');
const model=await adaPublicationView(raw,[]),snapshot=JSON.stringify(model);
const {verification:{lines,numbers}}=model;
const commands=new Map(numbers.map((n,i)=>[n,lines[i].trim()]));
for(const [from,to] of [['4.3','4.2'],['4.4','4.1'],['4.5','4.4'],['9.2','9.1'],['11.4','11.3']])
  assert(commands.get(from)?.toLowerCase()==='conclude as in @'+to,'Incorrect citation '+from+' '+commands.get(from));
assert(commands.get('11.3')?.toLowerCase()==='conclude by @11.2: p(a)','Named step lost its rule');
assert(!lines.some(s=>/Step\s*:?\s*\(\d+\)/i.test(s)),'Custom spelling leaked into verification');
document.getElementById('content').innerHTML='<div class="wrap reading published-work">'+
  '<div id="chapter-label"></div><div id="theory-contents"></div>'+
  '<div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
showPublication({id:'test',raw},model);
function open(n,tool){
  const e=document.getElementById('item-12.'+n);
  e.querySelector('[data-tool="'+tool+'"]').click();
  return e.querySelector('.drawer')
}
const text=e=>e?.textContent.trim().replace(/\s+/g,' ');
function checkLink(panel,id,caption){
  const link=panel.querySelector('a[href="#step-'+id+'"]');
  assert(text(link)===caption&&document.getElementById('step-'+id),'Missing '+caption+' targeting '+id);
  return link
}
for(const kind of ['proof','fitch']){
  const panel=open(2,kind);
  checkLink(panel,'4.1','Step (7)');
  checkLink(panel,'4.4','Step (10)');
  checkLink(panel,'4.2','Step (8)').click();
  const popup=document.getElementById('referencePreview');
  assert(text(popup?.querySelector('#referenceTitle'))==='Step (8)','Wrong custom preview title');
  const preview=popup.querySelector('.math');
  assert(text(preview).startsWith('Assume P(a)')&&preview.querySelectorAll('.formula').length===1,'Incorrect sentence in preview '+text(preview));
  popup.querySelector('button').click();
  if(kind==='proof'){
    for(const n of [7,8,9,10])assert(text(panel).includes('Step: ('+n+').'),'Missing marker '+n);
    assert(text(panel).includes('Next, Step: (10). Conclude as in Step (7).'),'Transition lost a custom marker')
  }else{
    const labels=[...panel.querySelectorAll('.fitchNumber')].map(text);
    assert(labels.slice(0,4).join()==='Step (7),Step (8),Step (9),Step (10)','Wrong margin labels '+labels);
    assert(![...panel.querySelectorAll('.fitchSentence')].some(e=>/Step\s*:/.test(text(e))),'Duplicate inline label');
    panel.querySelector('.fitchHead button').click();
    await until(()=>panel.querySelectorAll('.fitchSource pre').length>=5);
    const sources=[...panel.querySelectorAll('.fitchSource pre')].map(e=>e.textContent);
    assert(sources[1]==='Step: (8). Assume P(a).'&&sources[2]==='Step: (9). Conclude as in Step (8).'&&
      sources[3]==='Next, Step: (10). Conclude as in Step (7).','Fitch source mixed sentences '+sources)
  }
}
assert(text(open(2,'code')).includes('Next, Step: (10). Conclude as in Step (7).'),'Source changed');
checkLink(open(3,'proof'),'9.1','Step (7)');
for(const kind of ['proof','fitch']){
  const panel=open(4,kind);
  checkLink(panel,'11.2','Step a custom name for the step');
  const link=checkLink(panel,'11.3','Step the first conclusion of this argument');
  link.click();
  const popup=document.getElementById('referencePreview');
  assert(text(popup?.querySelector('#referenceTitle'))===text(link),'Wrong named step preview');
  popup.querySelector('button').click();
  if(kind==='proof'){
    assert(text(panel).includes('Step: a custom name for the step. Conclude as in Theorem 12.2'),'Missing name');
  }else{
    const named=[...panel.querySelectorAll('.fitchStep.titled')];
    assert(named.length===2,'A named step did not receive its own label');
    for(const box of named){
      const number=box.querySelector('.fitchNumber');
      assert(number.scrollWidth<=number.clientWidth+1&&!/Step:/.test(text(box.querySelector('.fitchSentence'))),'Overflow or duplicate label')
    }
    panel.querySelector('.fitchHead button').click();
    await until(()=>panel.querySelectorAll('.fitchSource pre').length>=3);
    assert(text(named[0].querySelector('.fitchSource pre'))==='Step: a custom name for the step. Conclude as in Theorem 12.2.','Named source mixed sentences')
  }
}
assert(JSON.stringify(model)===snapshot,'Reader modified verification data');
const script=document.createElement('script');script.src='assets/publication-export.js';document.head.append(script);
await until(()=>window.adaExportEdition);
const tex=await (await adaExportEdition(raw,'tex')).text();
assert(tex.includes('Step: (7).')&&tex.includes('\\adaref{4.2}{Step (8)}')&&tex.includes('\\adaref{9.1}{Step (7)}'),'LaTeX lost custom labels');
assert(tex.includes('\\adaref{11.2}{Step a custom name for the step}'),'LaTeX lost named step references');
const pdf=await adaExportEdition(raw,'pdf');
assert((await pdf.slice(0,5).text())==='%PDF-','PDF creation failed');
return {markers:true,flat:true,named:true,links:true,scoped:true,preview:true,source:true,latex:true,pdf:pdf.size};
