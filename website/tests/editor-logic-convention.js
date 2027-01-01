// Run with tools/preview_test.py against public/editor/index.html.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const statement='Theorem 1.1. For any P(), x, if (for any y, P(y)) then P(x).';
const mixed='Theorem 1.2. For any x, P(), if (for any h, b, P(h) iff (for any R(,), if (for any i, j, R(i,j)) then R(h,b))) then P(x).';
const negative='Theorem 1.3. If (P(x) is false or Q(y) is false) then ((P(x) and Q(y)) is false).';
const scopes=[
  'Theorem 1.4. If (¬(Kate feeds Dan)) then (¬(Dan meows at Kate)).',
  'Theorem 1.5. If (¬(∀(x)(P(x) ∧ Q(x)))) then (¬(∀(x)(P(x) ∧ Q(x)) ∧ B)).',
  'Theorem 1.6. If (¬(¬(P(p)))) then (¬(¬(P(p)) ∧ B)).',
  'Theorem 1.7. If (¬(∃(x)(P(x) ∧ Q(x)))) then (¬(A ∧ B)).',
  'Theorem 1.8. If A then (¬(∃(x)(¬(R(x)))) ⇔ ∀(x)(R(x))).',
  'Theorem 1.9. If A then (¬(∃(x)(¬(R(x)))) ⇒ ∀(x)(R(x))).',
  'Theorem 1.10. If (∀(x)(∃(y)(P(x,y)))) then (∃(x)(R(x))).'
];
const original=['Theory 1 (Logic).',statement,mixed,negative,...scopes].join('\n');
const unchanged=(expected=original)=>assert(view.state.doc.toString()===expected,'Display changed the manuscript');
const compact=text=>text.replace(/[\s\u200b]/g,'');
const source=()=>compact(cm.textContent);
const paper=()=>compact(all('.nbPaper>svg').map(n=>n.textContent).join(''));
const nested=text=>text.includes('∀y')&&!text.includes('foranyy');
function checkNotation(text,n=2){
  assert(nested(text)&&text.includes('Forany')&&text.includes('if')&&text.includes('then'),
    'Expected words outside and symbols inside the inference. '+text);
  assert(!text.includes('(∀y')&&text.includes('∀y(P(y))then'),'Expected parentheses around the matrix only. '+text);
  assert(text.includes('¬P(x)∨¬Q(y)then¬(P(x)∧Q(y))'),'Incorrect grouping under negation. '+text);
  for(const scope of [
    '¬(KatefeedsDan)then¬(DanmeowsatKate)',
    '¬∀x(P(x)∧Q(x))then¬(∀x(P(x)∧Q(x))∧B)',
    '¬¬P(p)then¬(¬P(p)∧B)',
    '¬∃x(P(x)∧Q(x))then¬(A∧B)',
    'then(¬∃x¬R(x))⇔∀x(R(x))',
    'then(¬∃x¬R(x))⇒∀x(R(x))',
    '∀x∃y(P(x,y))then∃x(R(x))'
  ])assert(text.includes(scope),'Expected '+scope+' in '+text);
  if(n===1)assert(text.includes("∀R(,)")&&!text.includes("foranyR(,)"),"Incorrect Convention 1. "+text);
  else assert(/∀h,b.*foranyR\(,\),if∀i,j.*thenR\(h,b\)/.test(text),'Expected a textual inference between two symbolic ones. '+text);
  unchanged()
}
async function upload(raw,name,expected=original){
  const input=q('#upload'),dt=new DataTransfer();
  dt.items.add(new File([raw],name,{type:'text/plain'}));
  input.files=dt.files;await input.onchange({target:input});await until(idle);
  unchanged(expected)
}
async function download(){
  const click=HTMLAnchorElement.prototype.click;
  let pending;
  HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.ada'))pending=fetch(this.href).then(r=>r.text());
    else click.call(this)
  };
  try{
    q('#file').click();
    all('#pop button').find(b=>b.textContent.includes('Download source')).click();
    await until(()=>pending);
    const raw=await pending;
    assert(raw.endsWith(original),'Saved .ada body differs from the manuscript');
    const header=raw.match(/^\/\/ @displays v1 (.+)$/m);
    return {raw,displays:header?JSON.parse(header[1]):{}}
  }finally{HTMLAnchorElement.prototype.click=click}
}
function settings(expected){
  q('#displaySettings').click();
  const select=q('#dialog[open] #dsLogicConvention');
  assert(select?.value===expected,'Unexpected logic convention '+select?.value);
  return select
}
async function close(button){
  const dialog=q('#dialog');
  const closed=new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
  q(button).click();await closed;unchanged()
}
function chooseFirst(){
  const select=settings('');
  assert(!q('.dsExample').textContent.includes('∀'),'Preview enabled by default');
  select.value='1';select.dispatchEvent(new Event('change',{bubbles:true}));
  const preview=compact(q('.dsExample').textContent);
  assert(preview.includes('∀P()')&&!preview.includes('(∀y'),'Unexpected Convention 1 preview. '+preview)
}
function mode(value){
  const select=q('#languageMode');
  select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}))
}
await upload(original,'Original.ada');
// Source must be visible before the focus test. New documents open in Notebook.
mode('source');
await until(()=>source().includes('foranyy'));
chooseFirst();await close('#dsCancel');
assert(!source().includes('∀y'),'Cancel applied the convention');
chooseFirst();await close('#dsApply');
await until(()=>nested(source()));checkNotation(source(),1);
const first=await download();
assert(first.displays.logicConvention===1,'Missing Convention 1 in .ada file');
const select=settings('1');
select.value='2';select.dispatchEvent(new Event('change',{bubbles:true}));
const preview=compact(q('.dsExample').textContent);
assert(preview.includes('∀y')&&preview.includes('foranyP()')&&!preview.includes('∀P()'),'Incorrect Convention 2 preview. '+preview);
await close('#dsApply');
await until(()=>source().includes('foranyR(,)'));checkNotation(source());
// Editing a rendered line must still expose and address the original text.
view.focus();view.dispatch({selection:{anchor:original.indexOf('P(y)')}});
await until(()=>source().includes('foranyy'));
view.dispatch({selection:{anchor:0}});
await until(()=>nested(source()));checkNotation(source());
const saved=await download();
assert(saved.displays.logicConvention===2,'Missing convention in .ada file');
mode('notebook');
await until(()=>q('.nbHit[data-line="2"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.textContent);checkNotation(paper());
const third=settings('2');
third.value='3';third.dispatchEvent(new Event('change',{bubbles:true}));
assert(q('#dsLogicHelp').textContent.includes('colon'),'Missing colon layout guidance');
await close('#dsApply');
await until(()=>nested(paper()));checkNotation(paper(),3);
const savedThird=await download();
assert(savedThird.displays.logicConvention===3,'Missing Convention 3 in .ada file');
settings('3');q('#dsResetAll').click();
assert(q('#dsLogicConvention').value===''&&!q('.dsExample').textContent.includes('∀'),'Reset preview failed');
await close('#dsApply');
await until(()=>paper().includes('foranyy'));
assert(!paper().includes('∀y'),'Notebook retained the old setting');
mode('source');
await until(()=>source().includes('foranyy'));
assert((await download()).displays.logicConvention===undefined,'Reset retained the convention in .ada');
await upload(saved.raw,'Reopened.ada');
await until(()=>nested(source()));checkNotation(source());
settings('2');await close('#dsCancel');
await upload(savedThird.raw,'Third.ada');
await until(()=>nested(source()));checkNotation(source(),3);
settings('3');await close('#dsCancel');
await upload(first.raw,'First.ada');
await until(()=>source().includes('∀R(,)'));checkNotation(source(),1);
settings('1');await close('#dsCancel');
// The theorem and the explicit steps in a Leo proof use distinct rendering paths.
const iff='¬(∃(x)(¬(R(x)))) ⇔ ∀(x)(R(x))';
const written=['Theory 1 (Logic).',
  'Theorem 1.1. For any R(), if ('+iff+') then ('+iff+').',
  'Let R() be arbitrary. [1.1.2] Assume '+iff+'. \\+ Assume ¬(∃(x)(¬(R(x)))). '+
  'Conclude by the forward direction of [1.1.2]: ∀(x)(R(x)). '+
  '\\- [1.1.5] We have shown ¬(∃(x)(¬(R(x)))) ⇒ ∀(x)(R(x)). Conclude as in [1.1.2]: '+iff+'. QED.'
].join('\n');
await upload('// @displays v1 {"enabled":true,"entries":[],"writer":"leo"}\n'+written,'Leo.ada',written);
mode('notebook');
await until(()=>paper().includes('Wehaveshown')||q('.nbNotice'));
const text=paper(),equivalence='(¬∃x¬R(x))⇔∀x(R(x))';
assert(text.includes('If'+equivalence+',then'+equivalence+'.'),text);
assert(text.includes('Wehaveshown(¬∃x¬R(x))⇒∀x(R(x)).'),text);
assert(text.includes('ConcludeasinAssumption1:'+equivalence+'.'),text);
unchanged(written);
return {convention1:true,convention2:true,convention3:true,preview:true,cancel:true,source:true,notebook:true,reset:true,reopened:true,leoProof:true};
