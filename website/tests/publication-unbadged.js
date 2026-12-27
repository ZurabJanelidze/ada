// Run with tools/preview_test.py on public/publication.html, desktop or phone.
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const parent={title:'Parent',alias:'Parent',filename:'Parent.ada',publicationId:'parent',inherited:true,parents:[],
  source:'Theory 1 (Parent).\nFormulators 1.1. P(), a.\nAxiom 1.2. P(a).\nTheorem 1.3. P(a).\nConclude P(a). QED.'};
const raw=['// @imports '+JSON.stringify([parent]),'Theory 2 (Sets).',
  '# Section (First):','Theorem 2.1. P(a).','Conclude P(a). QED.',
  'Theorem 2.2. P(a).','Conclude P(a). QED.','Theorem 2.3. P(a).',
  '# Section (Second):','Conjecture 2.4. P(a).',
  'Theorem-Definition 2.5. Test(x) = P(x).','Introduce Test(x) = P(x). QED.',
  'Theorem 2.6. P(a).','Conclude P(a). QED.'].join('\n');
const model=await window.adaReadingModel(raw,['parent']);
const stamps=['2.1','2.2','2.5'];
// Synthetic grades distinguish the statement from its proof and give each
// criterion a different pair of confirmed local hits. 2.6 is unconfirmed.
const structureLines=model.rows.map(r=>{
  if(r.stamp==='2.2')return {value:'U'};
  if(!r.steps)return r.cmd?{value:'S'}:null;
  const value=({'4':'U','6':'S','11':'N','13':'N'})[r.num];
  return {value,steps:[value,r.num==='13'?'?':'S'],standard:r.num==='4'}
});
const item={id:'sets',raw,adaGenerated:false,adaProofs:['2.2'],structureLines,standard:false,
  proofStats:{...model.counts,confirmed:stamps.length,stamps,provenance:'publisher'}};
document.getElementById('content').innerHTML='<div class="wrap reading published-work">'+
  '<div id="chapter-label"></div><div id="theory-contents"></div>'+
  '<div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
const refresh=window.showPublication(item,model);
const button=document.getElementById('next-unbadged-proof');
const unsaturated=document.getElementById('next-unsaturated-proof');
const nonstandard=document.getElementById('next-nonstandard-proof');
const count=(control=button)=>control.querySelector('span').textContent;
const checkLayout=()=>assert(document.querySelector('#reading-tools').scrollWidth<=document.querySelector('#reading-tools').clientWidth+1,'Overflow in reader controls');
assert(!button.hidden&&count()==='2','Only confirmed local proofs count');
assert(!unsaturated.hidden&&count(unsaturated)==='2','Count U/N proofs, excluding statement-only U');
assert(!nonstandard.hidden&&count(nonstandard)==='2','Count non-standard proofs independently of ADA and saturation');
checkLayout();
function jump(stamp,control=button){
  control.click();
  const entry=document.getElementById('item-'+stamp);
  assert(entry?.matches('.selected')&&location.hash==='#item-'+stamp,'Wrong selection, expected '+stamp+' got '+location.hash);
  assert(entry.querySelector('[data-tool="proof"][aria-expanded="true"]')&&
    entry.querySelector('.drawer:not([hidden])'),'Expected open proof '+stamp);
  assert(!!entry.querySelector('.adaQedBadge')===item.adaProofs.includes(stamp),'Wrong proof provenance '+stamp)
}
jump('2.1');
const input=document.getElementById('inbook');
input.value='test';input.dispatchEvent(new Event('input'));
jump('2.5');
assert(!input.value&&document.querySelectorAll('.sideGroup')[1]?.classList.contains('active'),'Section did not change');
jump('2.1');
jump('2.5',unsaturated);
jump('2.1',unsaturated);
jump('2.2',nonstandard);
jump('2.5',nonstandard);
jump('2.2',nonstandard);
item.adaProofs=['2.1','2.2'];refresh();
assert(count()==='1','Stale total');
jump('2.5');
jump('2.5');
item.adaProofs=stamps;refresh();
assert(button.hidden&&button.getClientRects().length===0,'A complete edition still offers navigation');
assert(count(unsaturated)==='2'&&count(nonstandard)==='2','Generation credits changed structural counts');
jump('2.1',unsaturated);
jump('2.2',nonstandard);
item.adaProofs=[];refresh();
assert(!button.hidden&&count()==='3','Credit removal should restore navigation');
item.proofStats={...item.proofStats,confirmed:1,stamps:['2.1']};refresh();
assert(count(unsaturated)==='1'&&nonstandard.hidden,'Changed confirmations did not refresh both counts');
item.proofStats={...item.proofStats,confirmed:4,stamps:[...stamps,'2.6']};refresh();
assert(count()==='4'&&count(unsaturated)==='2'&&count(nonstandard)==='2','A proof with an unreadable step entered the structural counts');
item.proofStats={...item.proofStats,confirmed:stamps.length,stamps};refresh();
checkLayout();
await wait(80);
window.scrollTo({top:0,behavior:'instant'});
return {remaining:count(),wrap:true,sections:document.querySelectorAll('.sideGroup').length};
