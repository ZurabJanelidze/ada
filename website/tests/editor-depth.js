// Open a pin chain in the real editor. The sibling must never enter the
// measurement worker, and changing the draft must retain inherited costs.
const id=name=>document.getElementById(name),q=selector=>document.querySelector(selector);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>id('stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const imported=(alias,parents,...lines)=>({alias,parents,inherited:true,title:alias,filename:alias+'.ada',source:lines.join('\n')});
const books=[
  imported('Base',[],'Theory 1 (Base).','Formulators 1.1. P(), Q(), a.',
    'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
    'Theorem 1.4. Q(a).','Conclude by Axiom 1.3 with a: Q(a). QED.'),
  imported('Middle',['Base'],'Theory 2 (Middle).','Theorem 2.1. Q(a).',
    'Conclude as in Theorem 1.4. Conclude as in Theorem 1.4. QED.'),
  imported('Other',[],'Theory 3 (Other).','Formulators 3.1. Z().')
];
const doc=['// @imports '+JSON.stringify(books),'Theory 4 (Draft).','Theorem 4.1. Q(a).','Conclude as in Theorem 2.1. QED.'].join('\n');
const transfer=new DataTransfer(),input=id('upload');
transfer.items.add(new File([doc],'Depth.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const seen=[],post=Worker.prototype.postMessage;
let measuringProduct=false;
Worker.prototype.postMessage=function(message,...rest){
  if(message.plan?.lines)seen.push(message.plan.id);
  if(message.plan?.id==='Middle')measuringProduct=q('#am-chart .ac-bar').title.includes('Measuring');
  return post.call(this,message,...rest)
};
async function rank(){
  const before=view.state.doc;
  id('theoryMenu').click();id('theoryComplexity').click();
  q('[data-metric=substantialityUnits]').click();
  id('am-chart-fit').click();
  await until(()=>!id('am-chart-total').textContent.includes('Measuring')&&!q('#am-chart .ac-bar').title.includes('Measuring'),45000);
  const rows=[...q('#am-chart tbody').rows].map(r=>[...r.cells].slice(2,5).map(c=>c.title||c.textContent).join('/'));
  assert(q('#am-chart .ac-bar').title.includes('Substantiality '+rows[0].split('/')[2]),'Bar updated after inherited measurement');
  assert(view.state.doc===before,'Measuring edited the draft');
  assert(id('am-chart-fit').getAttribute('aria-pressed')==='true','Lost zoom while measuring parents');
  return rows.join(',');
}
const first=await rank();
assert(measuringProduct&&first==='0.04/0.18/0.0072','Inherited proof twice via Middle, then once via Draft. Got '+first);
assert(seen.join()==='editor:draft,Middle,Base','Unrelated inherited proofs '+seen.join());
id('am-chart-close').click();
assert(await rank()===first&&seen.length===3,'Chart cache');
id('am-chart-close').click();
view.dispatch({changes:{from:view.state.doc.length,insert:'\nTheorem 4.2. Q(a).\nConclude as in Theorem 4.1. QED.'}});
const after=await rank();
assert(after==='0.04/0.22/0.0088,0.04/0.18/0.0072'&&seen.length===4,'Edited draft '+after+' '+seen.join());
return {first,after,seen};
