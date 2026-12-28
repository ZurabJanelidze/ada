// Use tools/preview_test.py on the hosted editor. Only a confirmed preview
// may update the manuscript. Tests use exact scores, including a four-way tie.
const id=k=>document.getElementById(k),q=s=>document.querySelector(s);
const all=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>id('stopCompute').disabled;
const original=['Theory 1 (Example).','Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).','Conclude by Axiom 1.3 with a: Q(a). QED.',
  ...[5,6,7].flatMap(i=>['Theorem 1.'+i+'. Q(a).','Conclude as in Theorem 1.'+(i-1)+'. QED.'])
].join('\n');
const file='// @displays v1 {"enabled":false,"entries":[]}\n'+original;
async function load(raw,name){
  const input=id('upload'),transfer=new DataTransfer();
  transfer.items.add(new File([raw],name+'.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});
  await until(idle);
}
async function download(){
  let raw;
  const click=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.ada'))raw=fetch(this.href).then(r=>r.text());
    else click.call(this)
  };
  try{
    id('file').click();
    all('#pop button').find(b=>b.textContent.includes('Download source')).click();
    await until(()=>raw);
    return await raw
  }finally{HTMLAnchorElement.prototype.click=click}
}
const classes=raw=>JSON.parse(raw.match(/^\/\/ @displays v1 (.+)$/m)[1]).depthClasses;
async function open(){
  id('theoryMenu').click();id('theoryComplexity').click();
  await until(()=>id('am-chart')?.open&&id('am-class-confirm')&&!id('am-chart-total').textContent.includes('Measuring'),45000);
  assert(all('#am-chart input[id^=am-class-slider]').length===4,'Missing class sliders');
  const chart=id('am-chart');
  assert(chart.scrollWidth<=chart.clientWidth,'Sliders overflow chart');
  await until(()=>q('.ac-bar[data-band]'));
}
function set(key,value){
 const field=id('am-class-'+key);field.value=value;
 for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}))
}
const preview=()=>all('#am-chart .ac-bar[data-band]').map(b=>b.dataset.band).filter(Boolean).sort().join();
const cutoffs=()=>[0,1,2].map(i=>id('am-class-cut-'+i).value).join();
const counts=()=>all('#am-chart .depthSummary strong').map(b=>b.textContent).join();
const expected='Lemma,Observation,Proposition,Theorem';
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
await load(file,'Chart');
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const doc=view.state.doc;
await open();
set('metric','proofUnits');
assert(counts().split(',').filter(n=>+n).length===1,'Split a tie');
set('slider-3','1');
assert(counts()==='0,0,0,4','Theorem slider should move the entire tie, got '+counts());
q('#am-chart [data-metric=depthUnits]').click();
assert(id('am-class-metric').value==='depthUnits'&&preview()===expected,'Ranking did not update preview');
set('metric','substantialityUnits');
assert(cutoffs()==='0.0032,0.0048,0.0064','Expected exact cutoffs, got '+cutoffs());
set('cut-2','0.00001');
assert(id('am-class-confirm').disabled,'Invalid threshold accepted');
set('cut-2','0.0063');
assert(preview()===expected,'Wrong substantiality preview');
if(location.search.includes('preview'))return {counts:counts(),preview:preview()};
id('am-chart-close').click();
assert(!classes(await download())&&cm.textContent.includes('Conclude as in Theorem 1.4.'),'Closing applied a preview');
await open();
set('metric','substantialityUnits');set('cut-2','0.0063');
id('am-class-confirm').click();
await until(()=>!id('am-chart')?.open&&cm.textContent.includes('Observation 1.4.'));
assert(view.state.doc===doc&&!cm.textContent.includes('Conclude as in Observation 1.4.'),'Source changed or still displays omitted step');
const saved=await download(),data=classes(saved);
assert(saved.endsWith(original)&&data.metric==='substantialityUnits'&&data.classes==='0123'&&
  data.limits.join()==='32,48,63'&&data.stamps.join()==='1.4,1.5,1.6,1.7','Incorrect saved file '+JSON.stringify(data));
// Score updates run asynchronously. Earlier printed names still resolve
// during ordinary typing before the new draft can be remeasured.
const append=insert=>view.dispatch({changes:{from:view.state.doc.length,insert},
  selection:{anchor:view.state.doc.length+insert.length},userEvent:'input.type'});
append('\nTheorem 1.8. Q(a).\nConclude as in ');
for(const character of 'Observation 1.4. QED.')append(character);
assert(view.state.doc.toString().endsWith('Conclude as in Theorem 1.4. QED.'),'Lost local printed citation during typing');
await load(saved,'Reopened');
await open();
assert(id('am-class-metric').value===data.metric&&cutoffs()==='0.0032,0.0048,0.0063'&&preview()===expected,'Lost criterion or precision');
set('metric','proofUnits');set('slider-3','1');
id('am-class-confirm').click();
await until(()=>!id('am-chart')?.open);
const equal=classes(await download());
assert(equal.classes==='3333'&&equal.metric==='proofUnits','Proof complexity did not override saved ranks');
await open();
id('am-class-clear').click();await until(()=>!id('am-chart')?.open);
assert(!classes(await download())&&cm.textContent.includes('Conclude as in Theorem 1.4.'),'Could not restore full proof');
// Two identical deductions can rely on different premises. Only the
// application using the earlier observation should disappear.
const lines=['Theory 1 (Premises).','Formulators 1.1. P(), Q(), R(), a.','Axiom 1.2. P(a).',
'Axiom 1.3. For any x, if P(x) then Q(x).','Axiom 1.4. For any x, if Q(x) then R(x).',
'Theorem 1.5. Q(a).','Conclude by Axiom 1.3 with a: Q(a). QED.',
'Theorem 1.6. R(a).','Conclude by Axiom 1.4 with a: R(a). QED.',
'Theorem 1.7. If Q(a) then R(a).','Assume Q(a). Conclude by Axiom 1.4 with a: R(a). We have shown that if Q(a) then R(a). QED.'];
await load(lines.join('\n'),'Premises');
await open();
set('metric','depthUnits');
for(const [i,n] of ['0.08','0.12','0.16'].entries())set('cut-'+i,n);
id('am-class-confirm').click();
await until(()=>cm.textContent.includes('Observation 1.5.'));
const savedUses=JSON.parse((await download()).match(/^\/\/ @displays v1 (.+)$/m)[1]).observationUses;
assert(savedUses?.steps.some(([step,stamp])=>step==='9.1'&&stamp==='1.5')&&
  !savedUses.steps.some(([step])=>step.startsWith('11.')),'Wrong saved premises '+JSON.stringify(savedUses));
const uses=()=>cm.textContent.split('Conclude by Axiom 1.4').length-1;
assert(uses()===1&&cm.textContent.includes('Assume Q(a). Conclude by Axiom 1.4'),'Implicit premise or local scope resolved incorrectly');
const from=view.state.doc.line(9).from,to=from+'Conclude by Axiom 1.4 with a: R(a). '.length;
view.dispatch({selection:{anchor:to}});
view.dispatch({changes:{from,to,insert:''},userEvent:'delete.backward'});
assert(view.state.doc.toString()===lines.join('\n'),'Backspace deleted an invisible step');
const panel=()=>q('.fitchPage');
const fitch=n=>q('.fitchButton[data-proof="'+view.state.doc.line(n).from+'"]');
assert(!fitch(6)&&!cm.textContent.includes('Conclude by Axiom 1.3'),'Observation proof still visible');
assert(!fitch(8)&&!cm.textContent.slice(0,cm.textContent.indexOf('1.7.')).includes('QED'),
  'An entirely omitted proof still has a Fitch button or QED');
id('showObservationSteps').click();
await until(()=>fitch(8));
fitch(8).click();
await until(()=>panel()?.textContent.includes('Axiom 1.4'));
assert(uses()>=2,'Revealing the full proof failed');
return {roundTrip:data,proofClasses:equal.classes,cleared:true,implicit:true,protected:true};
