// Run with tools/preview_test.py against either interactive editor.
const get=s=>document.querySelector(s), idle=()=>get('#stopCompute').disabled;
const assert=(v,msg)=>{if(!v)throw Error(msg+' · '+get('#banner').innerText+' · '+get('#toast').innerText)};
await until(()=>get('.cm-content')&&idle());
if(get('#autoRecheck').getAttribute('aria-checked')==='true')get('#autoRecheck').click();
const action='Create a theorem.',limit=get('#limit');
const change=(field,value)=>{
  field.value=value;
  for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}))
};
change(limit,6);
const chain=['Theory 1 (Chain).','Formulators 1.1. P(), Q(), R(), S().',
 'Axiom 1.2. For any x, if P(x) then Q(x).','Axiom 1.3. For any x, if Q(x) then R(x).',
 'Axiom 1.4. For any x, if R(x) then S(x).'];
const post=Worker.prototype.postMessage,packets=[];
let reject=false,failed=0;
Worker.prototype.postMessage=function(p,...rest){
  if(p.lines&&typeof p.id==='number'){
    packets.push(p);
    if(reject&&!p.batchPartial){
      // Simulate a bad transcription only on the final search-free pass.
      const i=p.lines.findIndex(s=>/^conclude by /i.test(s));
      if(i>=0){
        failed++;p={...p,lines:p.lines.slice()};p.lines[i]='Conclude by @9000: P(x)'
      }
    }
  }
  return post.call(this,p,...rest)
};
let v;
const raw=()=>v.state.doc.toString();
async function open(lines){
  const files=new DataTransfer(),input=get('#upload');
  files.items.add(new File([lines.join('\n')],'Discovery.ada',{type:'text/plain'}));
  input.files=files.files;
  await input.onchange({target:input});get('#dialog[open] .openShorterFile')?.click();await until(idle);
  const node=get('.cm-content');
  v=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
  packets.length=0
}
function type(insert,from=v.state.doc.length){
  v.dispatch({changes:{from,insert},selection:{anchor:from+insert.length},userEvent:'input.type'})
}
const proposed=()=>get('#dialog').open&&get('#insertCreatedTheorem');
const claim=()=>get('.proposalClaim').textContent;
async function settle(){
  await wait(70);await until(idle,45000);await wait(120)
}
try{
  await open([...chain,'']);
  const original=raw();
  type('Create a theorem');await wait(220);
  assert(!packets.length,'Started before the full stop');
  type('.');await settle();
  assert(proposed()&&raw()===original,'Preview altered the source');
  assert(packets[0].createTheorem===6&&packets.every(p=>!p.seconds&&!p.searchLines.length),'Unrequested searches');
  assert(packets.length===3&&!packets[2].lines.some(s=>/^Prove /.test(s)),'No independent written replay');
  assert(get('.proposalScore').textContent.includes('3 deductions')&&claim().includes('P(x) then S(x)'),'Ranking');
  const first=claim();
  get('#anotherTheorem').click();await settle();
  assert(proposed()&&claim()!==first&&raw()===original,'Second proposal');
  get('#close').click();await wait(100);
  assert(!proposed()&&raw()===original,'Cancel');
  change(get('#searchEngine'),'anna');
  get('#adaChatToggle').click();await wait(200);
  const input=get('#adaChat .adaCompose textarea');
  input.value=action;input.dispatchEvent(new Event('input'));
  get('#adaChat form').requestSubmit();await settle();
  assert(proposed()&&get('.proposalScore').textContent.includes('Anna'),'Chat ignored command or engine');
  get('#insertCreatedTheorem').click();await wait(180);
  const added=raw();
  assert(added.startsWith(original+'Theorem 1.5. ')&&added.endsWith('QED.')&&!added.includes(action),'Bad insertion');
  assert(get('.proofBadge[data-line="6"]')?.dataset.state==='confirmed','Missing confirmation');
  get('#undo').click();await wait(130);assert(raw()===original&&!proposed(),'Undo was not atomic');
  get('#redo').click();await wait(130);assert(raw()===added&&!proposed(),'Redo reran search');
  change(limit,0);
  get('#run').click();await settle();
  assert(get('.proofBadge[data-line="6"]')?.dataset.state==='confirmed','Search-free verification');
  await open([...chain,'']);
  type(action);await settle();assert(!packets.length&&!proposed()&&raw()===original,'Zero time');
  change(limit,6);
  await open([...chain.slice(0,3),'Conjecture 1.3. For any x, if Q(x) then R(x).',chain[4],'']);
  const gap=raw();
  type(action);await settle();assert(!proposed()&&packets.length===1&&raw()===gap,'Conjecture as evidence');
  await open([...chain,'Theorem 1.5. For any k, if S(k) then P(k).','']);
  type(action);await settle();
  assert(proposed()&&!raw().includes(action),'Lost command after an unproved theorem');
  get('#close').click();await wait(100);
  await open([...chain,'','Theorem 1.5. For any t, if P(t) then S(t).']);
  type(action,v.state.doc.line(6).from);await settle();
  assert(proposed()&&!claim().includes('P(x) then S(x)'),'Duplicate of later result');
  assert(!packets[0].lines.some(s=>s.includes('P(t)')),'Later result leaked into prefix');
  get('#close').click();await wait(100);
  await open([...chain,'']);reject=true;
  type(action);await settle();reject=false;
  assert(failed>0&&!proposed()&&raw()===original,'Accepted a failed written replay');
  await open([...chain,'']);
  type(action);await Promise.resolve();
  assert(!idle(),'No opportunity to stop');
  get('#stopCompute').click();await wait(600);
  assert(!proposed()&&raw()===original,'Stop inserted a result');
  return {first,added,rejectedTranscriptions:failed}
}finally{Worker.prototype.postMessage=post}
