// Run with tools/preview_test.py against the editor. The child cites its
// own observation on one line and an inherited one beside a visible step.
const id=name=>document.getElementById(name),q=s=>document.querySelector(s);
const all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>id('stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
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
  'Conclude by Base.Axiom 1.3 with a: Q(a). QED.',
  'Theorem 2.2. Q(a).',
  'Conclude as in Theorem 2.1.',
  'Conclude as in Base.Theorem 1.4. Conclude as in Base.Theorem 1.5. QED.'
].join('\n');
const displays=(source,stamps)=>({enabled:false,entries:[],definitionParagraphs:true,
  depthClasses:{metric:'depthUnits',limits:['8','90','120'],classes:'01',source,stamps}});
const imports=[{alias:'Base',parents:[],inherited:true,title:'Base',filename:'Base.ada',
  source:base,displays:displays('8.t5pf6u',['1.4','1.5'])}];
const raw=['// @imports '+JSON.stringify(imports),
  '// @displays v1 '+JSON.stringify(displays('6.6oi2j3',['2.1','2.2'])),child].join('\n');
const input=id('upload'),transfer=new DataTransfer();
transfer.items.add(new File([raw],'Child.ada',{type:'text/plain'}));
input.files=transfer.files;await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const doc=view.state.doc;
async function latex(){
  const click=HTMLAnchorElement.prototype.click;
  let file;
  HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.tex'))file=fetch(this.href).then(r=>r.text());
    else click.call(this)
  };
  try{
    id('exportMenu').click();
    id('exportLatex').click();
    await until(()=>file);
    return await file
  }finally{HTMLAnchorElement.prototype.click=click}
}
await until(()=>cm.textContent.includes('Base.Lemma 1.5.'));
assert(!cm.textContent.includes('Base.Axiom 1.3'),'Observation proof already visible');
const tex=await latex();
id('viewMenu').click();
id('showObservationSteps').click();
if(!id('viewMenuPanel').hidden)id('viewMenu').click();
await until(()=>cm.textContent.includes('Base.Axiom 1.3')&&cm.textContent.includes('Base.Observation 1.4'));
assert(await latex()===tex,'Revealing omitted steps changed the LaTeX download');
id('languageMode').value='ada';
id('languageMode').dispatchEvent(new Event('change',{bubbles:true}));
await until(()=>q('.explicitLocal .explicitExpression'),45000);
const steps=all('.explicitLocal [data-kind="conclude"]').map(row=>row.dataset.sourceLine);
assert(steps.join()==='3,5,6,6','Export changed the full [ADA] proof steps '+steps);
assert(view.state.doc===doc&&doc.toString()===child,'Export changed the manuscript');
const body=tex.split('\\mainmatter').at(-1).split('\\backmatter')[0];
const statements=body.split('\n').filter(line=>line.startsWith('\\adastep{'));
for(const [i,heading] of ['Observation 2.1.','Lemma 2.2.'].entries()){
  assert(statements[i]?.includes('\\adaheading{'+heading+'}')&&statements[i].includes('\\adaexpr{Q(a)}{.}'),
    'Missing statement '+heading+' '+body)
}
assert(!body.includes('Base.Axiom 1.3')&&!body.includes('Base.Observation 1.4')&&
  body.split('Observation 2.1').length===2,'LaTeX leaked a proof or citation '+body);
assert(!tex.includes('Base.Axiom 1.3')&&!tex.includes('Base.Observation 1.4'),'Hidden citations leaked into the bibliography');
const proof=body.split('\n').filter(line=>line.startsWith('\\adaproofstep{'));
assert(proof.length===1&&body.indexOf(proof[0])>body.indexOf(statements[1])&&
  proof[0].includes('\\textit{Proof.} Conclude as in')&&proof[0].includes('Base.Lemma 1.5')&&
  proof[0].includes('QED'),'Expected one complete proof with the surviving sentence '+body);
id('exportMenu').click();
id('exportNativeTex').click();
const native=id('nativeTexSource').value;
assert(native.includes('Base.Lemma 1.5')&&!native.includes('Base.Axiom 1.3')&&!native.includes('Base.Observation 1.4')&&
  native.split('\\mainmatter').at(-1).split('\\backmatter')[0]===body,'Full LaTeX did not apply the same omissions');
return {latex:true,native:true,statements:statements.length,proofs:proof.length,adaSteps:steps.length};
