// Async body for tools/preview_test.py. Run on each Lab page at desktop and phone widths.
const page=document.body.dataset.page;
const nav=document.querySelector('#nav'), toggle=document.querySelector('.mobMenu');
const assert=(ok,why)=>{if(!ok)throw Error(page+' at '+innerWidth+'px — '+why)};
const visible=el=>!!el?.getClientRects().length;
const mobile=visible(toggle);
const label=el=>el.textContent.trim();
function fits(el){
  const r=el.getBoundingClientRect();
  assert(r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth,label(el)+' must fit');
}
function dropdown(name){
  const button=[...nav.querySelectorAll('button')].find(b=>label(b)===name);
  assert(button,'Missing '+name+' button');
  const panel=document.getElementById(button.getAttribute('aria-controls'));
  assert(panel && nav.contains(panel),name+' panel reference');
  fits(button);
  return {button,panel};
}
function state({button,panel},open){
  assert(button.getAttribute('aria-expanded')===String(open)&&visible(panel)===open,
    label(button)+' should be '+(open?'open':'closed'));
}
function links({panel},expected){
  const items=[...panel.querySelectorAll('a')];
  assert(items.length===expected.length,'Unexpected number of links');
  items.forEach((a,i)=>{
    const [name,path]=expected[i];
    assert(label(a)===name&&a.getAttribute('href')===path,name+' destination or order');
    assert((a.getAttribute('aria-current')==='page')===(path===page+'.html'),name+' current page');
    if(name==='Create')assert(a.target==='_blank','Create opens a separate editor');
    fits(a);
  });
}
function escape(){
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
}
if(mobile){
  assert(!visible(nav),'Mobile navigation initially closed');
  toggle.click();
  assert(visible(nav)&&toggle.getAttribute('aria-expanded')==='true','Mobile navigation opens');
}
const lab=dropdown('The Lab'),learn=dropdown('Learn');
assert(lab.panel.id==='navLab','The Lab keeps its existing panel ID');
state(lab,false);state(learn,false);
const why=nav.querySelector('a[href="why.html"]');
assert(visible(why)&&label(why)==='Why [ADA]?','Separate Why [ADA]? link');
fits(why);
assert((why.getAttribute('aria-current')==='page')===(page==='why'),'Why current page');
if(page==='workspace')assert([...document.querySelectorAll('#header a[href="workspace.html"][aria-current="page"]')].some(visible),'Workspace current page');
lab.button.click();state(lab,true);
links(lab,[['Browse','index.html'],['Libraries','libraries.html'],['Create','editor/index.html'],['Theory map','map.html'],['Argument mapper','arguments.html'],['Meet the team','team.html'],['Train Milo','milo.html'],['About','about.html']]);
learn.button.click();state(lab,false);state(learn,true);
links(learn,[['Documentation','manual.html'],['The [ADA] kernel','kernel.html'],['Deduction rules','deduction.html'],['Tutorial','tutorial.html'],['Masterclass','masterclass.html'],['Proof strategies','strategies/index.html'],['Saturation and uniformity','structure.html']]);
learn.panel.querySelector('a').focus();
escape();state(learn,false);
assert(document.activeElement===learn.button,'Escape returns focus to Learn');
function arrow(key,labelText){
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  state(learn,true);
  assert(label(document.activeElement)===labelText,'Keyboard focus on '+labelText);
}
arrow('ArrowDown','Documentation');
arrow('ArrowUp','Saturation and uniformity');
arrow('ArrowDown','Documentation');
arrow('ArrowDown','The [ADA] kernel');
arrow('ArrowDown','Deduction rules');
escape();state(learn,false);
lab.button.click();state(lab,true);
lab.button.click();state(lab,false);
if(mobile){
  escape();
  assert(!visible(nav)&&document.activeElement===toggle,'Escape returns focus to mobile toggle');
  toggle.click();
}
learn.button.click();state(learn,true);
document.body.click();state(learn,false);
if(mobile)assert(!visible(nav)&&toggle.getAttribute('aria-expanded')==='false','Outside click closes mobile navigation');
return {page,width:innerWidth,mobile};
