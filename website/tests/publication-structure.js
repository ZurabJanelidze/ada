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
const badges=(element,selector='')=>Array.from(element.querySelectorAll(selector+' .structureBadge'),b=>{
  check(b.title&&b.title===b.getAttribute('aria-label')&&b.href.endsWith('/structure.html')&&b.target==='_blank','Missing tooltip or information link');
  check(!b.parentElement.closest('a,button'),'Badge nested in another link or button');
  check(b.getBoundingClientRect().width>11&&getComputedStyle(b,'::before').content!=='none','Invisible badge');
  return b.dataset.structure;
}).join('');
check(document.querySelectorAll('.proofControl .freeSlotsBadge').length===(uniform?2:0),'Wrong proof-specific FS badges');
check(!entry(5).querySelector('.freeSlotsBadge')&&!entry(7).querySelector('.freeSlotsBadge'),'A nested counterexample or unknown proof received FS');
check(document.querySelector('#next-no-fs-proof').hidden!==uniform,'Incorrect non-FS proof filter');
check(badges(document,'.articleHeader')===(uniform?'U':''),'Wrong theory badge');
check(document.querySelector('.edition-history li:last-child [data-structure=S]'),'Missing previous edition badge');
check(badges(document,'.entryHeader')===expected('SUUUN?'),'Wrong theorem or declaration summaries');
check(badges(entry(3),'.readingText')==='S','Lost the statement status');
check(badges(document,'.proofControl')===expected('USN?'),'Wrong proof summaries');
const unsaturated=document.getElementById('next-unsaturated-proof');
const nonstandard=document.getElementById('next-nonstandard-proof');
check(unsaturated.querySelector('span').textContent===(uniform?'3':'2'),'Count U and N proofs without including unknowns or statement-only issues');
check(nonstandard.hidden===!uniform,'An overall verdict alone cannot identify a proof');
if(uniform)check(nonstandard.querySelector('span').textContent==='1','Only the nested step in the proof body counts');
const open=(n,kind)=>{
  entry(n).querySelector('[data-tool="'+kind+'"]').click();
  const panel=entry(n).querySelector('.drawer');
  check(!panel.hidden&&panel.dataset.kind===kind,'Did not open '+kind);
  return panel
};
for(const [n,want] of [[3,'SUSS'],[4,'SS'],[5,'SSNUSS'],[7,'S?']]){
  for(const kind of ['proof','fitch']){
    const panel=open(n,kind),actual=badges(panel);
    check(actual===expected(want),kind+' '+n+' expected '+want+' but saw '+actual);
    check(panel.querySelectorAll('.adaQedBadge').length===Number(n!==7),'Lost or duplicated proof provenance');
    if(n===3&&kind==='fitch')check(panel.querySelector('.fitchScope .structureBadge[data-structure=U]'),'Missing nested step');
    if(n===4)check(panel.querySelector('a.localref[href="#item-1.2"]'),'Lost citation address');
  }
}
check(badges(document,'.commentary')==='U','Lost the explicit proof link');
const code=open(3,'code');
check(badges(code)==='SU','Wrong aggregate for a single source line');
check(code.textContent===raw.split('\n').slice(3,5).join('\n'),'Changed source text');
const original=document.getElementById('original-file');
original.open=true;
await until(()=>original.querySelector('.sourceRow'));
check(badges(original)===expected('SSUSUUSSSSSNUSSUS?'),'Missing source badges '+badges(original));
check(original.querySelector('.pub-source').textContent===raw,'Changed full source');
original.open=false;
check(JSON.stringify(item)===snapshot,'Modified publication or version');
open(3,'proof');open(4,'proof');open(5,'code');
check(document.documentElement.scrollWidth<=innerWidth+1,'Page overflow');
if(uniform){
  nonstandard.click();
  check(entry(5).matches('.selected')&&entry(5).querySelector('.drawer[data-kind=proof]:not([hidden])'),'Missed explicit argument with a nested non-standard step')
}
entry(3).scrollIntoView({behavior:'instant'});
await wait(80);
return {version:item.version,entries:6,steps:14};
