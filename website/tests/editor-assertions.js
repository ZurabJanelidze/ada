// Run against public/editor/index.html using tools/preview_test.py.
const get=id=>document.getElementById(id), idle=()=>get('stopCompute').disabled;
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
if(get('insertSteps').getAttribute('aria-checked')==='true')get('insertSteps').click();
const lines=[
  'Theory 1.',
  'Theorem 1.1. For any x, y if (x implies y), (y implies z) then (x implies z).'
];
async function check(items,name){
 const transfer=new DataTransfer(),input=get('upload');
 transfer.items.add(new File([items.join('\n')],name+'.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>idle()&&document.querySelector('.cm-content').textContent.includes('implies z'));
 get('run').click();await until(idle,30000);await wait(200);
 get('openOutput').click();await wait(200);
 const diag=[...document.querySelectorAll('#proof .diagnostic')];
 const focus=diag.find(e=>e.textContent.includes('x implies y'));
 if(focus)focus.scrollIntoView({block:'center'});
 await wait(250);
 const step=focus?.closest('.step');
 if(!step?.innerText.includes('Invalid statement')||!focus.innerText.includes('include “z”'))
   throw Error(get('proof').innerText);
 const example=step.querySelector('.assertionExample');
 const button=example?.querySelector('button[aria-label="Copy example"]');
 if(!button||!example.innerText.includes('X(x) implies Z(z)'))throw Error('Missing example');
 let copied='';
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{copied=text}}});
 button.click();
 await until(()=>copied);
 if(copied!==example.querySelector('.readingText').textContent)throw Error('Incorrect example copied');
 if(!document.querySelector('.cm-content').innerText.includes('x implies y'))throw Error('Source changed');
 return copied;
}
const attached=await check([...lines,'Conclude true. QED.'],'Attached');
get('closeOutput').click();
const simple=await check(lines,'Simple');
if(attached!==simple)throw Error('The proof hid the statement error');
return {copy:true,attached:true,example:simple};
