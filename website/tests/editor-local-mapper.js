// Run with tools/preview_test.py against ADA Local, with the network blocked.
const q=selector=>document.querySelector(selector);
const idle=()=>q('.cm-content')&&q('#stopCompute')?.disabled&&!q('#editorSplash');
const assert=(ok,why)=>{if(!ok)throw Error(why)};
await until(idle,30000);
const parent={title:'Base',filename:'Base.ada',alias:'Base',inherited:true,parents:[],
  source:'Theory 1 (Base).\nFormulators 1.1. P(), a.\nAxiom 1.2. P(a).'};
const source='Theory 2 (Child).\nTheorem 2.1. P(a).\nConclude P(a). QED.';
const title='Child </script><i id=notMarkup>α</i>';
const raw='// @imports '+JSON.stringify([parent])+'\n// @cover v1 '+JSON.stringify({title})+'\n'+source;
const dt=new DataTransfer(),input=q('#upload');
dt.items.add(new File([raw],'Child.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const before=view.state.doc.toString();
q('#theoryMenu').click();q('#argumentMapper').click();
const frame=q('#localMapper iframe');
const el=id=>frame.contentDocument.getElementById('am-'+id);
await until(()=>el('stats')?.textContent);
const draft=el('book').value;
const option=()=>el('book').selectedOptions[0].textContent;
assert(option()===title+' · Editor'&&!frame.contentDocument.querySelector('#notMarkup'),'Title must remain plain text');
assert(el('detail').textContent.includes('Base')&&el('notice').hidden,'Expected an embedded prerequisite');
await until(()=>el('detail').textContent.includes('Complexity0.09'),30000);
el('complexity').click();
assert(el('chart').open&&el('chart-book').options.length===2,'Rank the child and its prerequisite');
el('chart').close();
function choose(value){
  el('book').value=value;
  el('book').dispatchEvent(new frame.contentWindow.Event('change'))
}
choose('');
await until(()=>el('detail').textContent.includes('Paths')&&el('loading').hidden);
choose(draft);
await until(()=>el('detail').textContent.includes(title)&&el('loading').hidden);
assert(option()===title+' · Editor','Draft vanished after opening the example');
el('full').click();
await until(()=>!q('#localMapper'));
assert(before===source&&view.state.doc.toString()===before,'Mapping changed the source');
return {local:true,inheritance:true,complexity:0.09,restored:true};
