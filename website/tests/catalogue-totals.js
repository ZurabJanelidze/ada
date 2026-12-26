// Run via tools/preview_test.py on public/index.html. Supply a local catalogue
// in place of the network response, retaining production filtering and rendering.
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const book=(id,author,axioms,theorems,deductions,formulators,theoremFormulators)=>({
  id,title:id,author,version:'v1',deductions,
  proofStats:{formulators,theoremFormulators,axioms,theorems,confirmed:theorems,provenance:'library'}
});
const logic=book('Logic','alice',0,185,563,0,0);
const sets={...book('Sets','alice',6,167,1054,4,11),parents:['OldLogic']};
const ordinals={...book('Ordinals','bob',2,250,2037,2,16),parents:['Sets']};
const editions=[
  {...logic,version:'v2'}, {...logic,id:'OldLogic',latestId:'Logic',author:'old'},
  sets,ordinals,logic
];
let render;
window.liveCatalogue=show=>{render=rows=>show(catalogue(rows));render(editions)};
library();
const totals=document.querySelector('#catalogueTotals');
const values=()=>Array.from(totals.querySelectorAll('dd'),item=>item.textContent).join('|');
const expected='2|3|6+27|8|602|3,654';
const vocabulary=box=>box.querySelector('span[title*="formulators"]');
const counts=document.querySelector('[data-edition="Sets"]');
assert(vocabulary(counts)?.textContent==='4+11 formulators','No formulator count on the card');
assert(vocabulary(counts).title.includes('theorem-definitions'),'Missing split explanation');
const reader=document.createElement('div');
const local={...sets.proofStats,confirmed:1,stamps:['1.2']};
const {confirmed}=window.adaEditionStats.reader(reader,local);
assert(confirmed.has('1.2')&&vocabulary(reader)?.textContent==='4+11 formulators','Reader count or badge wrong');
const legacy={...local};delete legacy.theoremFormulators;
window.adaEditionStats.reader(reader,legacy,local);
assert(vocabulary(reader)?.textContent==='4+11 formulators','No local fallback on a legacy proof report');
assert(!totals.hidden&&values()===expected,'Current edition totals '+values());
assert(document.querySelector('.searchbox').nextElementSibling===totals,'Totals placement');
const search=document.querySelector('#query');
for(const query of ['Logic','no matches','']){
  search.value=query;
  search.dispatchEvent(new Event('input'));
  assert(values()===expected,'Search changed global totals');
}
render([]);
assert(values()==='0|0|0+0|0|0|0','Empty library');
render([logic,{...sets,deductions:null}]);
assert(values()==='1|2|4+11|6|352|—','Missing count looked like a complete total');
render([{...logic,proofStats:{...logic.proofStats,confirmed:180}}]);
assert(values()==='1|1|0+0|0|185 / 180|563','Partial proofs');
render([{...sets,proofStats:legacy}]);
assert(values()==='1|1|—|6|167 / 1|1,054','An incomplete split must not imply zero formulators');
render([...editions,book('New','ALICE',1,738,4851,1234,25)]);
assert(values()==='2|4|1,240+52|9|1,340|8,505','Refreshed totals '+values());
const {left,right}=document.querySelector('.searchbox').getBoundingClientRect();
for(const field of totals.querySelectorAll('dl div')){
  const box=field.getBoundingClientRect();
  assert(box.left>=left-1&&box.right<=right+1,'Overflow '+field.textContent);
}
return {width:innerWidth,totals:values()};
