// tools/preview_test.py on public/manual.html and the self-contained copy.
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const boxes=[...document.querySelectorAll('.practiceBox')];
assert(boxes.length>=26 && document.querySelector('.manualIntro').textContent.includes(boxes.length+' editable examples'),'Practice manuscripts missing');
const query=document.getElementById('manualQuery');
query.value='certificate';
query.dispatchEvent(new Event('input'));
assert(document.querySelector('#manualMatches a[href="#hiding-badges"]'),'Certificate control not indexed');
query.value='';
query.dispatchEvent(new Event('input'));
const check=async box=>{
  const run=box.querySelector('.runPractice'),status=box.querySelector('output');
  run.click();
  await until(()=>run.textContent==='Check',40000);
  return status
};
const first=boxes[0],area=first.querySelector('textarea'),original=area.value;
area.value=original.replace('Axiom 1.3. R(a,b).','');
area.dispatchEvent(new Event('input'));
assert((await check(first)).dataset.state==='error','Missing premise accepted');
first.querySelector('.runPractice + button').click();
assert(area.value===original,'Reset failed');
const branch=document.querySelector('#v60 .practiceBox'),example=branch.querySelector('textarea');
example.value=example.value.split('Conclude by')[0]+document.querySelector('#v60 details pre').textContent;
example.dispatchEvent(new Event('input'));
assert((await check(branch)).dataset.state==='error','Allowed a result to feed another selection within the same rewrite');
branch.querySelector('.runPractice + button').click();
let confirmed=0;
for(const [i,box] of boxes.entries()){
  const status=await check(box);
  assert(status.dataset.state==='ok' && status.textContent.endsWith('with v60'),'Example '+(i+1)+': '+status.textContent);
  confirmed+=parseInt(status.textContent,10)
}
assert(document.documentElement.scrollWidth<=innerWidth+1,'Page overflow');
return {examples:boxes.length,confirmed}
