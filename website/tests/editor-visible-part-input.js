// Run with tools/preview_test.py against a clean editor profile.
// Check the visible citation during typing, its saved number, and a real proof.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&idle(),30000);
for(const key of ['autoRecheck','insertSteps']){
  if(q('#'+key).getAttribute('aria-checked')==='true')q('#'+key).click()
}
const view=()=>{
  const node=q('.cm-content');
  return node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view
};
const source=()=>view().state.doc.toString();
const visible=()=>q('.cm-content').innerText.replace(/\s+/g,'');
async function open(raw,title){
  const input=q('#upload'),dt=new DataTransfer();
  dt.items.add(new File([raw],title+'.ada',{type:'text/plain'}));
  input.files=dt.files;
  await input.onchange({target:input});await until(idle);
  assert(raw.endsWith(source()),'Opening the file changed its source. '+source())
}
function focus(pos){
  view().focus();
  view().dispatch({selection:{anchor:pos},scrollIntoView:true})
}
function type(insert){
  const from=view().state.selection.main.head;
  view().dispatch({changes:{from,insert},selection:{anchor:from+insert.length},userEvent:'input.type'})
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
    [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
    await until(()=>pending);
    return await pending
  }finally{HTMLAnchorElement.prototype.click=click}
}
const premise='[1.4.1] Let x, y, F() be such that x = y, F(x).';
const header=[
  'Theory 1 (Substitution).','Formulators 1.1. a.','Formulators 1.2. b.','Formulators 1.3. c.',
  'Theorem 1.4. For any x, y, F() if x = y, F(x) then F(y).'
].join('\n')+'\n';
const finish=' with F(): F(y). QED.';
async function checkProof(expected){
  assert(source()===expected,'End of sentence rewrote a reference. '+source());
  q('#run').click();
  await until(idle,30000);
  await until(()=>q('#editor .proofBadge')?.dataset.state==='confirmed',15000);
  assert(source()===expected,'Checking changed the source')
}
function clickDigit(number,from,width){
  const digit=[...document.querySelectorAll('.cm-line .manuscriptNumber')].find(n=>n.textContent===String(number));
  assert(digit,'Missing selector digit '+number);
  digit.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true,cancelable:true}));
  const range=view().state.selection.main;
  assert(view().hasFocus&&range.from===from&&range.to===from+width,
    'Clicking '+number+' selected '+range.from+' to '+range.to+', expected '+from+' to '+(from+width))
}
async function exercise(name,number,implicitPremises,assumption=premise){
  const settings={enabled:true,entries:[],templateSyntax:'latex',showPartNumbers:true,implicitPremises};
  const start=header+assumption+' Conclude by [1.4.1]';
  await open('// @displays v1 '+JSON.stringify(settings)+'\n'+start,name);
  focus(start.length);
  type('#');type(String(number));
  const shown='ConcludebyStep1#'+number;
  const expectVisible=stage=>assert(visible().includes(shown)&&!visible().includes('[1.4.1]')&&
    (number===4||!visible().includes('ConcludebyStep1#4')),name+' '+stage+' displayed '+visible());
  expectVisible('while typing');
  if(name==='Abbreviated'){
    const abbreviated='Step1.Assumewearegivenx=y,F(x).';
    assert(visible().includes(abbreviated),'The premise expanded during typing. '+visible());
    focus(header.length+assumption.indexOf('Let')+1);
    assert(visible().includes('Letx,y,F()besuchthat'),'Cannot edit the full assumption');
    focus(source().length);
    assert(visible().includes(abbreviated),'The premise did not abbreviate again');
    expectVisible('after going back to the citation')
  }
  assert(source()===start+'#4',name+' should store #4 while typing #'+number+'. Got '+source().split('\n').at(-1));
  assert(view().hasFocus&&view().state.selection.main.head===source().length,'Caret left the citation');
  type(finish);
  const expected=start+'#4'+finish;
  expectVisible('after finishing');
  await checkProof(expected);
  focus(0);expectVisible('outside the proof');
  const at=start.length+1;
  if(number!==4){
    clickDigit(number,at,1);
    expectVisible('clicking the reference')
  }else focus(at);
  expectVisible('editing the same number');
  if(name!=='Abbreviated')return;
  // A real edit followed by undo/redo must restore the same proof components.
  view().dispatch({...view().state.replaceSelection('2'),userEvent:'input.type'});
  assert(source()===start+'#5'+finish&&visible().includes('ConcludebyStep1#2'),'Editing the second assertion failed');
  q('#undo').click();
  assert(source()===expected,'Undo did not restore exactly #4');
  expectVisible('after undo');
  q('#redo').click();
  assert(source()===start+'#5'+finish&&visible().includes('ConcludebyStep1#2'),'Redo converted a stored selector twice');
  q('#undo').click();
  const saved=await download();
  assert(saved.endsWith(expected),'Download lost the canonical selector');
  await open('Theory 1 (Other).','Other');
  await open(saved,'Reopened');
  focus(at);expectVisible('after reopening');
  await checkProof(expected)
}
await exercise('Expanded',4,[]);
await exercise('Abbreviated',1,[{theory:'1',enabled:true}]);
await exercise('Partial',2,[{theory:'1',enabled:true,exceptTokens:['y']}]);
await exercise('Written',1,[],'[1.4.1] Assume we are given x = y, F(x).');

// One printed digit can occupy two stored positions. Exercise the live
// cursor after each edit so subsequent input uses the editor's own mapping.
const settings={enabled:true,entries:[],showPartNumbers:true,implicitPremises:[{theory:'1',enabled:true}]};
const list=Array(9).fill('F(x)').concat('x = y').join(', ');
const start=header+'[1.4.1] Let x, y, F() be such that '+list+'. Conclude by [1.4.1]';
await open('// @displays v1 '+JSON.stringify(settings)+'\n'+start,'Many parts');
focus(start.length);
function expectPart(shown,stored){
  assert(source()===start+'#'+stored&&visible().endsWith('ConcludebyStep1#'+shown),
    'Expected #'+shown+' in the editor, #'+stored+' in the source. Got '+visible().slice(-26)+' and '+source().slice(-26));
  assert(view().state.selection.main.head===source().length,'Caret left #'+shown)
}
function backspace(){
  const end=view().state.selection.main.head;
  view().dispatch({changes:{from:end-1,to:end},selection:{anchor:end-1},userEvent:'delete.backward'})
}
type('#');type('1');expectPart('1','4');
type('0');expectPart('10','13');
backspace();expectPart('1','4');
backspace();expectPart('','');
type('7');expectPart('7','10');
clickDigit(7,start.length+1,2);
focus(source().length);
backspace();expectPart('','');
backspace();
assert(source()===start,'Backspacing the hash removed the label');
// Exercise actual browser insertions on either side of a projected digit,
// including replacement of a selected widget and the editor's Backspace key.
async function native(insert,shown,stored){
  if(insert)assert(document.execCommand('insertText',false,insert),'Native insertion failed');
  else view().contentDOM.dispatchEvent(new KeyboardEvent('keydown',{
    key:'Backspace',code:'Backspace',keyCode:8,bubbles:true,cancelable:true
  }));
  await until(()=>source()===start+'#'+stored,2500);
  expectPart(shown,stored)
}
await native('#1','1','4');
await native('0','10','13');
await native(null,'1','4');
clickDigit(1,start.length+1,1);
await native('7','7','10');
await native(null,'','');
return {confirmed:5,expanded:true,abbreviated:true,partial:true,written:true,undo:true,redo:true,reopened:true,click:true,multipleDigits:true,native:true}
