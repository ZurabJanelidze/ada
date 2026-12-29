// Run with tools/preview_test.py against the editor. Leo shows each
// observation's own proof and retains its uses in later arguments.
const id=name=>document.getElementById(name),q=s=>document.querySelector(s);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>id('stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const key of ['autoRecheck','insertSteps'])if(id(key).getAttribute('aria-checked')==='true')id(key).click();

const base=[
  'Theory 1 (Base).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.5. Q(a).',
  'Conclude as in Theorem 1.4. QED.'
].join('\n');
const child=[
  'Theory 2 (Child).',
  'Theorem 2.1. Q(a).',
  'Step: Private. Conclude by Base.Axiom 1.3 with a: Q(a). QED.',
  'Theorem 2.2. Q(a).',
  'Step: Standalone. Conclude as in Theorem 2.1.',
  'Step: Inherited. Conclude as in Base.Theorem 1.4. Step: Ordinary. Conclude as in Base.Theorem 1.5. QED.',
  'Theorem 2.3. Q(a).',
  'Step: Only. Conclude as in Theorem 2.1. QED.',
  'Theorem 2.4. If Q(a) then Q(a).',
  'Assume Q(a). Step: Early. Conclude as in Theorem 2.1. Step: Inner. Conclude as in Base.Theorem 1.4.',
  'We have shown that if Q(a) then Q(a). QED.',
  'Theorem 2.5. Q(a).',
  'Step: Measured. Conclude Q(a). QED.'
].join('\n');
function displays(text,stamps){
  let sum=5381;
  for(const c of text+'\n')sum=Math.imul(sum,33)^c.charCodeAt(0);
  const source=text.split('\n').length.toString(36)+'.'+(sum>>>0).toString(36);
  return {enabled:true,renderAll:true,entries:[],depthClasses:{metric:'depthUnits',
    limits:['8','90','120'],classes:'0'+'1'.repeat(stamps.length-1),source,stamps}}
}
const imports=[{alias:'Base',parents:[],inherited:true,title:'Base',filename:'Base.ada',
  source:base,displays:displays(base,['1.4','1.5'])}];
const options={...displays(child,['2.1','2.2','2.3','2.4','2.5']),writer:'leo'};
// A recorded use need not have a written citation.
options.observationUses={source:options.depthClasses.source,steps:[['13.1','2.1']]};
const raw=['// @imports '+JSON.stringify(imports),'// @displays v1 '+JSON.stringify(options),child].join('\n');
const input=id('upload'),transfer=new DataTransfer();
transfer.items.add(new File([raw],'Child.ada',{type:'text/plain'}));
input.files=transfer.files;await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const doc=view.state.doc;
function mode(value){
  id('languageMode').value=value;
  id('languageMode').dispatchEvent(new Event('change',{bubbles:true}))
}
function check(text,label){
  const value=text.replace(/\s/g,'');
  const count=word=>value.split(word).length-1;
  for(const step of ['Standalone','Inherited','Ordinary','Only','Early','Inner','Measured'])
    assert(count('Step:'+step)===1,label+' lost or repeated '+step+' in '+value);
  assert(count('Step:Private')===1,label+' mishandled the observation proof '+value);
  assert(count('Base.Observation')===2&&count('Base.Lemma')===1,label+' changed inherited citations '+value);
  assert(count('Observation')===6,label+' changed local observation labels or citations '+value)
}
mode('source');
await until(()=>cm.textContent.includes('Base.Lemma'));
assert(!id('showObservationSteps')||id('showObservationSteps').hidden,
  'Leo offered to reveal already visible observation proofs');
check(cm.textContent,'Source');
mode('notebook');
const paper=()=>[...document.querySelectorAll('.nbPaper>svg>g')].map(n=>n.textContent).join('');
await until(()=>q('.nbHit[data-line="13"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.textContent);
check(paper(),'Notebook');
for(const i of [3,5,6,8,10,13])assert(q('.nbHit[data-line="'+i+'"]'),'Uneditable Notebook deduction on line '+i);
// The very first square belongs to the observation, so Fitch must
// inspect its argument and not that of the following lemma.
const mark=q('.nbProofStart');
assert(mark,'Missing opening square');
mark.scrollIntoView({block:'center'});await wait(80);
const rect=mark.getBoundingClientRect(),clientX=rect.left+rect.width/2,clientY=rect.top+rect.height/2;
document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
  {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
const dialog='.leoFitchDialog[open]';
await until(()=>q(dialog+' .fitchSentence'));
assert(q(dialog+' .fitchSentence').textContent.includes('Axiom'),
  'Fitch did not open the observation proof '+q(dialog).textContent);
q(dialog+' .leoFitchClose').click();await until(()=>!q(dialog));
mode('source');
const click=HTMLAnchorElement.prototype.click;
let file;
try{
  HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.tex'))file=fetch(this.href).then(r=>r.text());
    else click.call(this)
  };
  id('exportMenu').click();id('exportLatex').click();await until(()=>file,30000)
}finally{HTMLAnchorElement.prototype.click=click}
const body=tex=>tex.split('\\mainmatter').at(-1).split('\\backmatter')[0];
const tex=body(await file);
check(tex,'LaTeX');
assert((tex.match(/\\adastartproof\{\}/g)||[]).length===5&&
  (tex.match(/\\adaendproof\{\}/g)||[]).length===5,'Incorrect number of complete proofs '+tex);
id('exportMenu').click();id('exportNativeTex').click();
assert(body(id('nativeTexSource').value)===tex,'Full LaTeX differed from the export');
assert(view.state.doc===doc&&doc.toString()===child,'Formatting altered the proof manuscript');
return {leo:true,source:true,notebook:true,fitch:true,latex:true,fullLatex:true,local:true,inherited:true,measured:true}
