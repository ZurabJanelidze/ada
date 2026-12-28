// Run with tools/preview_test.py. An error must name the offending part
// even when part numbers are hidden in the surrounding exposition.
const q=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const mode=q('#languageMode');
function language(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
const displays={enabled:true,templateSyntax:'latex',entries:[],showPartNumbers:false,
 implicitPremises:[{theory:'1',enabled:true}]};
async function check(name,statement,proof,requested,available){
 language('source');
 const text=['// @displays v1 '+JSON.stringify(displays),'Theory 1 (Parts).',...statement,proof].join('\n');
 const data=new DataTransfer(),upload=q('#upload');
 data.items.add(new File([text],name+'.ada',{type:'text/plain'}));
 upload.files=data.files;await upload.onchange({target:upload});await until(idle,30000);
 q('#run').click();await until(idle,30000);
 function expect(messages){
   if(!messages.some(s=>s.includes(requested)&&s.includes(available)&&s.includes('without a part number'))||
      messages.some(s=>s.includes('component positions')||/@\d+\.\d+/.test(s)))
     throw Error(name+' '+mode.value+' '+JSON.stringify(messages))
 }
 await until(()=>q('#steps .diagnostic'));
 expect(all('#steps .diagnostic').map(n=>n.textContent));
 language('notebook');await until(()=>q('.nbWarning'),20000);
 expect(all('.nbWarning').map(n=>n.title));
 language('ada');await until(()=>q('.explicitWarning'),30000);
 expect(all('.explicitWarning').map(n=>n.textContent))
}
await check('one',['Formulators 1.1. a, P().','Theorem 1.2. If P(a) then P(a).'],
 '[1.2.1] Assume P(a). Conclude as in [1.2.1]#2. QED.', 'Assumption 1#2','only one part');
// The kernel counts x and X() first, so the first displayed part is #3.
await check('hidden',['Theorem 1.1. For any x, X(), if X(x) then X(x).'],
 '[1.1.1] Let x, X() be such that X(x). Conclude as in [1.1.1]#4. QED.',
 'Assumption 1#2','Assumption 1#1');
return {source:true,notebook:true,ada:true,single:true,implicitInputs:true}
