// Run with tools/preview_test.py. Deleting a comment before an observation
// moves a complete command into the changed line, without checking a proof.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')!=='true')q('#autoRecheck').click();
await until(idle,30000);
if(q('#insertSteps').getAttribute('aria-checked')==='true')q('#insertSteps').click();
const lines=[
  'Theory 1 (Activity).',
  'Formulators 1.1. P(), a.',
  'Axiom 1.2. P(a).',
  '# First note.',
  'Theorem 1.3. P(a).',
  'Conclude as in Axiom 1.2. QED.',
  'Theorem 1.4. P(a).',
  'Conclude as in Theorem 1.3. QED.',
  'Theorem 1.5. P(a).',
  'Conclude as in Theorem 1.4. QED.'
];
const displays={enabled:false,entries:[],definitionParagraphs:true,
  depthClasses:{metric:'depthUnits',limits:['8','12','16'],classes:'012',source:'a.1bwnads',stamps:['1.3','1.4','1.5']}};
async function load(raw,name){
  const input=q('#upload'),transfer=new DataTransfer();
  transfer.items.add(new File([raw],name+'.ada',{type:'text/plain'}));
  input.files=transfer.files;await input.onchange({target:input});await until(idle)
}
async function download(){
  const click=HTMLAnchorElement.prototype.click;
  let file;
  HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
    else click.call(this)
  };
  try{
    q('#file').click();
    all('#pop button').find(b=>b.textContent.includes('Download source')).click();
    await until(()=>file);return await file
  }finally{HTMLAnchorElement.prototype.click=click}
}
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const confirmed=()=>all('#editor .proofBadge[data-state=confirmed]').length===3;
const packets=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(data,...args){
  // Structure and complexity readers have separate jobs and no proof verdicts.
  if(typeof data.id==='number'&&data.lines)packets.push(data.id);
  return post.call(this,data,...args)
};
function quiet(stage){
  const mark=q('.lineVerification.checking,.nbPhase');
  assert(!mark,stage+' displayed '+(mark?.title||mark?.textContent));
  assert(!packets.length&&idle(),stage+' started a proof check '+packets);
  assert(confirmed(),stage+' lost a confirmation')
}
async function move(stage,remove,insert){
  const doc=view.state.doc,from=doc.line(4).from;
  view.dispatch({changes:{from,to:remove?doc.line(5).from:from,insert},selection:{anchor:from},
    userEvent:remove?'delete.backward':'input.type'});
  quiet(stage);
  await wait(700);
  quiet(stage);
  const line=insert?5:4;
  assert(view.state.doc.line(line).text===lines[4]&&q('#editor .proofBadge[data-line="'+line+'"][data-state=confirmed]'),
    stage+' moved the status to the wrong line')
}
async function exercise(stage){
  q('#autoRecheck').click();
  q('#autoRecheck').click();
  await wait(350);
  quiet(stage+' enabling automatic checks');
  await move(stage+' deleting comment',true,'');
  await move(stage+' inserting blank',false,'\n');
  await move(stage+' deleting blank',true,'');
  const mode=q('#languageMode');
  mode.value='notebook';mode.dispatchEvent(new Event('change'));
  await until(()=>q('.nbHit[data-line="4"]')&&q('.nbRight[data-line="4"]'),30000);
  quiet(stage+' in Notebook');
  assert(q('.nbRight[data-line="4"] .nbVerdict[data-state=confirmed]')&&all('.nbVerdict[data-state=confirmed]').length===3,
    stage+' replaced a Notebook confirmation');
  assert(all('.nbPaper>svg').some(svg=>svg.textContent.replace(/\s/g,'').includes('Observation1.3.'))&&
    !q('.nbHit[data-line="5"]'),stage+' lost the observation or exposed its proof');
  const at=view.state.doc.line(4).from;
  view.dispatch({changes:{from:at,insert:'# Note above the observation.\n'},userEvent:'input.type'});
  const trash=()=>q('.nbLeft[data-line="4"] .nbDelete');
  await until(()=>q('.nbLeft[data-line="4"] .nbCommentMark')&&trash());
  trash().click();
  await until(()=>q('.nbRight[data-line="4"] .nbVerdict[data-state=confirmed]'));
  await wait(700);
  quiet(stage+' deleting with the margin control');
  q('#undo').click();
  await until(()=>q('.nbRight[data-line="5"] .nbVerdict[data-state=confirmed]'));
  quiet(stage+' undoing the deletion');
  q('#redo').click();
  await until(()=>q('.nbRight[data-line="4"] .nbVerdict[data-state=confirmed]'));
  await wait(700);
  quiet(stage+' redoing the deletion');
  mode.value='source';mode.dispatchEvent(new Event('change'));await until(confirmed)
}
try{
  await load('// @displays v1 '+JSON.stringify(displays)+'\n'+lines.join('\n'),'Activity');
  q('#run').click();
  await until(()=>packets.length&&idle()&&confirmed(),30000);
  const saved=await download();
  packets.length=0;
  await exercise('Warm');
  await load(saved,'Reopened');
  await until(confirmed);
  await exercise('Reopened');
  // A real proof change must still trigger automatic verification.
  const last=view.state.doc.line(9);
  view.dispatch({changes:{from:last.from,to:last.to,insert:'Conclude as in Axiom 1.2. QED.'},userEvent:'input.type'});
  await until(()=>packets.length&&idle()&&confirmed(),30000);
  assert(!q('.lineVerification.checking'),'A completed proof check left a spinner');
  return {warm:true,reopened:true,notebook:true,automaticChecks:packets.length}
}finally{Worker.prototype.postMessage=post}
