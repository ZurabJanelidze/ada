// Run with tools/preview_test.py against 'public/publication.html?id=sets'.
// Load the real wiki a second time with local responses and no account.
const find=s=>document.querySelector(s),assert=(ok,message)=>{if(!ok)throw Error(message)};
const raw=['Theory 2 (Sets).','Formulators 2.1. P(), a.','Axiom 2.2. P(a).',
  'Theorem 2.3. P(a).','Conclude P(a). QED.','Theorem 2.4. P(a).','Conclude P(a). QED.'].join('\n');
const stamps=['2.3','2.4'];
const historical='a'.repeat(64),updated='b'.repeat(64);
window.adaCheckerVersions={'53':'c'.repeat(64),'55':'d'.repeat(64),'57':'e'.repeat(64)};
let current={id:'sets',title:'Sets',author:'author',version:'v7',raw,cover:{title:'Sets'},parents:[],ancestors:[],
  proofStats:{axioms:1,theorems:2,confirmed:2,stamps,version:historical,provenance:'publisher'},
  editions:[{id:'sets',title:'Sets',version:'v7',publishedAt:'2026-12-21'},
    {id:'early',title:'Sets',version:'v6',structure:'U',standard:true,publishedAt:'2026-12-20'}],
  structure:'S',adaGenerated:false,adaProofs:['2.3']};
let requests=0,hold,delay;
window.ADACloud={api:async path=>{
  if(path==='session')return {user:{username:'author'}};
  if(path==='publications?history=1')return {publications:[current]};
  assert(path==='publications/sets','Requested another edition');
  requests++;
  const snapshot=structuredClone(current);
  if(delay){delay=false;await new Promise(resolve=>hold=resolve)}
  return {publication:snapshot}
}};
const channel=new BroadcastChannel('ada-library-publications');
const notify=()=>channel.postMessage('published');
const edition=()=>find('.articleHeader .overline .adaProofBadge');
const historyBadge=()=>find('.edition-history [aria-current="page"] + .adaProofBadge');
const entry=stamp=>document.getElementById('item-'+stamp);
const boot=document.createElement('script');
boot.src='assets/workspace.js';
document.head.append(boot);
await until(()=>find('#edit-cover')&&entry('2.4'));
const article=find('#article');
entry('2.3').querySelector('[data-tool=proof]').click();
entry('2.4').querySelector('[data-tool=fitch]').click();
const first=entry('2.3').querySelector('.adaQedBadge');
entry('2.4').querySelector('.fitchStep').open=true;
const kernel=()=>find('#reading-status .edition-kernel');
assert(kernel()?.textContent==='ada.py v53'&&kernel().title.includes(historical),
  'Legacy verification was replaced by the current checker');
assert(first&&!edition()&&!historyBadge(),'Initial mixed edition');
assert(find('.articleHeader .overline [data-structure="S"]')&&find('.edition-history [aria-current] ~ [data-structure="S"]')&&
       find('.edition-history a[href$="id=early"] ~ [data-structure="U"]'),'Missing edition-specific badges');
const std=()=>find('.articleHeader .overline .standardBadge');
const historyStd=()=>find('.edition-history [aria-current] ~ .standardBadge');
assert(!std()&&!historyStd()&&find('.edition-history a[href$="id=early"] ~ .standardBadge'),
  'Specialisation badge leaked across editions');
current={...current,standard:true,freeSlots:true};
notify();
await until(std);
assert(find('.articleHeader .freeSlotsBadge')&&find('.edition-history [aria-current] ~ .freeSlotsBadge')&&
       document.querySelectorAll('.proofControl .freeSlotsBadge').length===2,'FS badges did not update in place');
assert(historyStd()&&std().hash==='#standard-specialisation'&&!find('.entry .standardBadge'),
  'Missing or misplaced standard badge');
const before=requests;
find('#edit-cover').click();
const title=find('#publication-cover [name=title]');
title.value='Do not discard this';
current={...current,structure:'U',adaGenerated:true,adaProofs:stamps};
notify();
await wait(120);
assert(requests===before&&title.isConnected&&title.value==='Do not discard this','Cover edit interrupted');
title.value='Sets';
find('#cancel-cover').click();
await until(edition);
assert(find('.articleHeader .overline [data-structure="U"]')&&find('.edition-history [aria-current] ~ [data-structure="U"]'),
  'Structure badge was not refreshed');
assert(historyBadge()&&article===find('#article')&&first.isConnected,'Changed unrelated content');
assert(entry('2.4').querySelector('.fitchStep').open&&entry('2.4').querySelector('.adaQedBadge'),'Lost expanded Fitch step');
const saved=requests;
find('#edition-downloads button').disabled=true;
current={...current,structure:'N',adaGenerated:false,adaProofs:['2.4']};
notify();
await wait(120);
assert(saved===requests&&edition(),'Export interrupted');
find('#edition-downloads button').disabled=false;
window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
await until(()=>!edition());
assert(!find('.articleHeader .overline .structureBadge')&&!find('.edition-history [aria-current] ~ .structureBadge'),
  'Stale positive badge for a mixed edition');
assert(std()&&historyStd(),'Specialisation depends on saturation or proof credits');
current={...current,standard:false,freeSlots:false};
notify();
await until(()=>!std());
assert(!find('.freeSlotsBadge'),'Stale FS badges after summary update');
assert(!historyStd()&&find('.edition-history a[href$="id=early"] ~ .standardBadge'),'Stale specialisation badge');
assert(!historyBadge()&&!first.isConnected&&entry('2.3').querySelector('.drawer').hidden===false,
  'Stale badge after removal');
delay=true;
notify();
await until(()=>hold);
current={...current,raw:'// @proofs v1 {}\n'+raw,adaGenerated:true,adaProofs:stamps};
notify();
await wait(60);
hold();
await until(edition);
const latest=await (await fetch(find('#download-source').href)).text();
assert(latest===current.raw&&article.isConnected&&document.querySelectorAll('.adaQedBadge').length===2,
  'A stale response, header-only update or unrelated tab broke the reader');
const proof=entry('2.3').querySelector('[data-tool="proof"]');
entry('2.3').querySelector('.adaQedBadge').click();
assert(find('.adaCertificateCheck strong').title.includes(historical),'Legacy certificate provenance lost');
current={...current,kernel:'55',proofStats:{...current.proofStats,kernel:'55',version:updated}};
notify();
await until(()=>kernel()?.textContent==='ada.py v55');
assert(!find('#adaProofDetails')&&proof.title.includes(updated)&&
       entry('2.4').querySelector('.fitchHead span').title.includes(updated)&&
       entry('2.4').querySelector('.fitchStep').open,'Stale certificate or lost Fitch expansion');
entry('2.3').querySelector('.adaQedBadge').click();
assert(find('.adaCertificateClaim').textContent.includes('ada.py v55')&&
       find('.adaCertificateCheck strong').title.includes(updated),'New certificate uses the wrong kernel');
current={...current,kernel:'54'};
notify();
await until(()=>!kernel());
assert(!proof.classList.contains('checked')&&!find('.fitchHead span')&&!find('#adaProofDetails'),
  'A mismatched report supplied a proof verdict');
current={...current,kernel:'55'};
notify();
await until(()=>proof.classList.contains('checked'));
assert(entry('2.4').querySelector('.fitchStep').open,'Fitch expansion lost after certificate refresh');
current={...current,kernel:'57',proofStats:{...current.proofStats,kernel:'57',version:window.adaCheckerVersions['57']}};
notify();
await until(()=>kernel()?.textContent==='ada.py v57');
assert(proof.title.includes(window.adaCheckerVersions['57'])&&entry('2.4').querySelector('.fitchStep').open,
  'New kernel refresh lost the checker identity or Fitch expansion');
channel.close();
return {edition:!!edition(),history:!!historyBadge(),proofs:2,requests};
