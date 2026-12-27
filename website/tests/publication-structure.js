// Run on 'public/publication.html?id=structure'. The built-in reader and
// real layout parser use a local fixture, with no access to the live Lab.
const check=(value,msg)=>{if(!value)throw Error(msg)};
const raw=[
  'Theory 1 (Structure).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Theorem 1.3 (Reflexivity). P(a) implies P(a).',
  'Assume P(a). Conclude P(a). We have shown P(a) implies P(a). QED.',
  'Theorem 1.4. P(a).',
  'Conclude by Axiom 1.2: P(a).',
  'QED.',
  'Theorem 1.5. P(a).',
  'Proof 1.6.',
  'Proof 1.6.1.',
  'Conclude 1.6.1.1. P(a).',
  'QED.',
  'Conclude 1.6.2. P(a).',
  'QED.',
  'Proof of Theorem 1.5 by Argument 1.6.',
  'Theorem 1.7. Q(a).',
  'Conclude Q(a). QED.'
].join('\n');
// Use synthetic diagnostic values so the test can identify every sentence,
// including the final QED with no separate typesetting destination.
const uniform=new URLSearchParams(location.search).has('uniform');
const expected=text=>uniform?text.replace(/[N?]/g,'U'):text;
const structureLines=['S','S','U','S','SUSS','U','S','S','S','S','S','N','U','S','S','U','S','S?'].map((value,i)=>{
  value=expected(value);
  if([4,6,7,17].includes(i))return {value:ADAStructure.combine(value),steps:[...value]};
  return {value}
});
const stamps=['1.3','1.4','1.5','1.7'];
// A legacy edition can have an overall negative verdict without a local
// reading. Only the second fixture identifies a particular nested step.
if(uniform){
  structureLines[4].freeSlots=true;
  structureLines[6].freeSlots=true;
  structureLines[7].freeSlots=true;
  structureLines[11].freeSlots=false;
  structureLines[5].standard=false;
  structureLines[11].standard=false
}
const item={id:'structure',title:'Structure',author:'author',version:'v7',raw,cover:{title:'Structure'},parents:[],ancestors:[],
  proofStats:{axioms:1,theorems:4,confirmed:4,stamps,provenance:'publisher'},
  editions:[{id:'structure',title:'Structure',version:'v7',publishedAt:'2026-12-21'},
    {id:'previous',title:'Structure',version:'v6',publishedAt:'2026-12-20',structure:'S'}],
  structure:expected('N'),structureLines,standard:false,adaGenerated:false,adaProofs:['1.3','1.4','1.5']};
const graded=new URLSearchParams(location.search).has('graded');
if(graded){
  item.saturationVersion=60;
  item.saturationBadge=null;
  const codes=['S0I0','S0I0','I0','S0I0','I1','I0','S3I1','S2I2','S0I0','S0I0','S0I0','','I2','S1I0','S0I0','I0','S0I0',null];
  structureLines.forEach((line,i)=>line.saturationBadge=codes[i])
}
const snapshot=JSON.stringify(item);
window.ADACloud={api:async path=>{
  if(path==='session')return {user:null};
  if(path==='publications?history=1')return {publications:[item]};
  check(path==='publications/structure','Requested an unexpected resource '+path);
  return {publication:item}
}};
const boot=document.createElement('script');
boot.src='assets/workspace.js';
document.head.append(boot);
const entry=n=>document.getElementById('item-1.'+n);
await until(()=>entry(7));
const badges=(element,selector='')=>Array.from(element.querySelectorAll(selector+' a.structureBadge'),b=>{
  check(b.title&&b.title===b.getAttribute('aria-label')&&b.href.endsWith('/structure.html#saturation-badges')&&b.target==='_blank','Missing tooltip or information link');
  check(!b.parentElement.closest('a,button'),'Badge nested in another link or button');
  check(b.getBoundingClientRect().width>11&&getComputedStyle(b,'::before').content!=='none','Invisible badge');
  return b.dataset.saturationBadge;
}).join('');
check(!document.querySelector('.freeSlotsBadge,.standardBadge,.adaProofBadge,.adaBadgePortrait,[data-structure="U"],[data-structure="N"]'),'Retired badges appeared');
check(!document.querySelector('#next-no-fs-proof,#next-nonstandard-proof'),'Retired badge filters appeared');
check(!badges(document,'.articleHeader'),'Wrong theory badge');
check(document.querySelector('.edition-history li:last-child [data-structure=S]'),'Missing previous edition badge');
check(badges(document,'.entryHeader')===(graded?'S0I0I0I1AI2AA':'SAAA'),'Wrong theorem or declaration summaries '+badges(document,'.entryHeader'));
check(badges(entry(3),'.readingText')===(graded?'S0I0':'S'),'Lost the statement status');
check(badges(document,'.proofControl')===(graded?'I1AS3I2AA':'ASAA'),'Wrong proof summaries '+badges(document,'.proofControl'));
const unsaturated=document.getElementById('next-unsaturated-proof');
check(unsaturated.querySelector('span').textContent===(uniform?'3':'2'),'Count U and N proofs without including unknowns or statement-only issues');
const open=(n,kind)=>{
  entry(n).querySelector('[data-tool="'+kind+'"]').click();
  const panel=entry(n).querySelector('.drawer');
  check(!panel.hidden&&panel.dataset.kind===kind,'Did not open '+kind);
  return panel
};
for(const [n,want] of [[3,'SUSS'],[4,'SS'],[5,'SSNUSS'],[7,'S?']]){
  for(const kind of ['proof','fitch']){
    const panel=open(n,kind),actual=badges(panel);
    const expectedMarks=graded&&n===5?'S0I0S0I0I2S1I0S0I0':want.replace(/[^S]/g,'');
    check(actual===expectedMarks,kind+' '+n+' expected '+expectedMarks+' but saw '+actual);
    check(panel.querySelectorAll('.adaQedBadge').length===Number(n!==7),'Lost or duplicated proof provenance');
    if(n!==7)check(panel.querySelector('.adaQedBadge')?.dataset.saturationBadge===(graded?{3:'I1A',4:'S3I2A',5:'A'}:{3:'A',4:'SA',5:'A'})[n],'Wrong proof certificate grade');
    if(n===4)check(panel.querySelector('a.localref[href="#item-1.2"]'),'Lost citation address');
  }
}
check(badges(document,'.commentary')===(graded?'I0':''),'Lost the explicit proof link');
const code=open(3,'code');
check(badges(code)===(graded?'S0I0I1':'S'),'Wrong aggregate for a single source line');
check(code.textContent===raw.split('\n').slice(3,5).join('\n'),'Changed source text');
const original=document.getElementById('original-file');
original.open=true;
await until(()=>original.querySelector('.sourceRow'));
check(badges(original)===structureLines.map(line=>graded?line.saturationBadge:line.value==='S'?'S':'').join(''),'Missing source badges '+badges(original));
check(original.querySelector('.pub-source').textContent===raw,'Changed full source');
original.open=false;
check(JSON.stringify(item)===snapshot,'Modified publication or version');
open(3,'proof');open(4,'proof');open(5,'code');
check(document.documentElement.scrollWidth<=innerWidth+1,'Page overflow');
entry(3).scrollIntoView({behavior:'instant'});
await wait(80);
return {version:item.version,entries:6,steps:14};
