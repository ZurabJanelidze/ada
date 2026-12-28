// Run with tools/preview_test.py against the interactive editor.
const q=s=>document.querySelector(s);
const assert=(condition,message)=>{if(!condition)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#chooseWriter')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const original=[
  'Theory 1 (A star chart).',
  '# A remark about stars.',
  'Formulators 1.1. Bright(), Near(), Listed().',
  'Axiom 1.2. For any x, if Bright(x), Near(x) then Listed(x).',
  'Theorem 1.3. For any x, if Bright(x) then (Near(x) implies Listed(x)).',
  'Let x be such that Bright(x). Assume Near(x). Conclude by Axiom 1.2 with x: Listed(x). We have shown that if Near(x) then Listed(x). We have shown that for any x, if Bright(x) then (Near(x) implies Listed(x)). QED.'
].join('\n');
const input=q('#upload'),dt=new DataTransfer();
dt.items.add(new File([original],'Sky.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);
const engine=q('#searchEngine').value,doc=view.state.doc;
function open(){
  q('#viewMenu').click();
  assert(q('#viewMenuPanel #chooseWriter')?.offsetWidth,'Missing View → Writer');
  q('#chooseWriter').click();
  const select=q('#dialog[open] #dsLogicConvention');
  assert(select&&document.activeElement===select,'Writer was not focused');
  return select
}
function select(value){
  const input=q('#dsLogicConvention');
  input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));
  assert(input.value===value,'Missing writer '+value)
}
async function close(apply){
  const done=new Promise(resolve=>q('#dialog').addEventListener('close',resolve,{once:true}));
  q(apply?'#dsApply':'#dsCancel').click();await done;
  assert(view.state.doc===doc&&q('#searchEngine').value===engine,'Writer changed manuscript or proof engine')
}
async function download(source=original){
  const click=HTMLAnchorElement.prototype.click;
  let pending;
  HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.ada'))pending=fetch(this.href).then(r=>r.text());
    else click.call(this)
  };
  try{
    q('#file').click();
    [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
    await until(()=>pending,30000);
    const raw=await pending;
    assert(raw.endsWith(source),'The .ada file lost its editable spelling');
    return JSON.parse(raw.match(/^\/\/ @displays v1 (.+)$/m)?.[1]||'{}')
  }finally{HTMLAnchorElement.prototype.click=click}
}
const names=new Set([...open().options].map(option=>option.textContent));
for(const name of ['As written','Leo','[ADA]','Anna','Cole','Lisa','Jake','Iris','Tess'])
  assert(names.has(name),'Missing '+name);
assert(!/Convention [1-3]/.test(q('#dialog').textContent),'Numbered convention in selector');
select('tess');
assert(q('.dsExample [lang="fr"]'),'Missing French preview');
select('leo');assert(!q('#dsUniqueExistence').parentElement.hidden,'Missing Leo option');
q('#dsUniqueExistence').click();
await close(false);
assert(open().value==='','Cancel changed the writer');
select('leo');q('#dsUniqueExistence').click();
await close(true);
const leo=await download();
assert(leo.writer==='leo'&&leo.uniqueExistence===true,'Leo settings were lost');
assert(open().value==='leo'&&q('#dsUniqueExistence').checked,'Leo setting did not reopen');
select('ada');
assert(q('#dsUniqueExistence').parentElement.hidden&&q('.dsExample').textContent.includes('[['),'Incorrect [ADA] preview');
await close(true);
// Download at once to exercise the first (asynchronous) translation.
const ada=await download(),values=ada.nativeTranscript?.values;
assert(ada.writer==='ada'&&!ada.uniqueExistence&&values,'[ADA] transcript missing from .ada');
assert(!values[2]&&values[3]==='[Bright[]][Near[]][Listed[]]','Comment or declarations mistranslated');
assert(values[4]==='[[x][Bright[x]][Near[x]]:[Listed[x]]]','Wrong axiom reading');
assert(/^\[Listed\[.+\]\]$/.test(values['6.3']),'Missing translated proof step');
assert(open().value==='ada','Writer did not persist');
await close(true);
assert((await download()).nativeTranscript.source===ada.nativeTranscript.source,'Reapplying lost the reading');
const i=original.indexOf('Bright(x)');
view.dispatch({changes:{from:i,to:i+6,insert:'Near'}});
const changed=await download(view.state.doc.toString());
assert(changed.nativeTranscript.source!==ada.nativeTranscript.source&&
  changed.nativeTranscript.values[4]==='[[x][Near[x]][Near[x]]:[Listed[x]]]','Stale expression survived editing');
return {writers:[...names],kernel:ada.nativeTranscript.kernel,expressions:Object.keys(values).length}
