await until(()=>document.querySelector('.entry'));
let total=0,fail=0,proved=0,errors=[],diagrams=0;
for(let i=0;i<sec.length;i++){
 renderSection(i);
 for(const el of $$('.entry')){
  total++;
  if(el.querySelector('[data-tool=proof]')){drawer(el,'proof');proved++}
  for(const x of el.querySelectorAll('.unrendered')) {fail++;if(errors.length<3)errors.push(x.innerText.slice(0,55))}
  diagrams+=el.querySelectorAll('.adaDiagram').length;
 }
 await wait(10)
}
return {total,proved,fail,diagrams,errors}
