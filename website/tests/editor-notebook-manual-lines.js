// Run with tools/preview_test.py. One source paragraph, several baselines.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=['Theory 1 (Lines).','# Alpha beta.','# Next paragraph.',
 'Theorem 1.1. If P(x) then P(x).','Proof. Assume P(x). Conclude P(x). QED.','# Last.'];
const settings={writer:'leo',enabled:true,entries:[],renderAll:true};
const upload=q('#upload'),transfer=new DataTransfer();
transfer.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+lines.join('\n')],'Lines.ada',{type:'text/plain'}));
upload.files=transfer.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode'),hit=n=>q('.nbHit[data-line="'+n+'"]'),field=()=>q('.nbType');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>hit(6),30000);
const text=()=>field().textContent,source=n=>view.state.doc.line(n).text;
const br='\u200a',tab='\u2003';
const select=(a,b=a)=>getSelection().setBaseAndExtent(field().firstChild,a,field().firstChild,b);
const press=(key,shiftKey=false)=>assert(!field().dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true})),'Unhandled '+key);
const clipboard=(type,clipboardData=new DataTransfer())=>{
 assert(!field().dispatchEvent(new ClipboardEvent(type,{clipboardData,cancelable:true,bubbles:true})),'Unhandled '+type);
 return clipboardData
};
async function focus(n){
 hit(n).click();
 await until(()=>field()?.dataset.line===String(n)&&document.activeElement===field());
 await wait(100)
}
const caret=()=>q('.nbCaret').getBoundingClientRect();
const shape=()=>[caret().x,caret().y,hit(2).getBoundingClientRect().height];
const positions=[];
await focus(2);select(6);await wait(50);
positions.push(shape());
press('Enter',true);
const separate='Alpha '+br+'beta.';
assert(text()===separate&&source(2)==='# '+separate&&view.state.doc.lines===lines.length,'Split paragraph on Shift+Enter '+source(2));
await wait(460);positions.push(shape());
press('Tab');await wait(460);positions.push(shape());
assert(text()==='Alpha '+br+tab+'beta.'&&getSelection().focusOffset===8,'Indent or caret changed '+text());
press('Tab');await wait(460);positions.push(shape());
assert(text()==='Alpha '+br+tab+tab+'beta.'&&getSelection().focusOffset===9,'Display or caret changed '+text());
const shown=text();
select(0,shown.length);
const data=clipboard('copy');
assert(data.getData('text/plain')==='Alpha \nbeta.','Layout markers escaped to plain clipboard');
const rich=document.createElement('div');
rich.innerHTML=data.getData('text/html');
assert(rich.children.length===2&&rich.lastElementChild.style.textAlign==='center'&&
 rich.lastElementChild.textContent==='beta.','Missing centered display on formatted clipboard');
clipboard('paste',data);
assert(text()===shown&&view.state.doc.lines===lines.length,'Paste changed a soft break '+text());
select(9);press('Tab');assert(text()===separate,'Third Tab did not reset the line');
press('Tab');press('Tab');press('Tab',true);
assert(text()==='Alpha '+br+tab+'beta.','Shift+Tab did not remove a level');
press('Backspace');press('Backspace');
assert(text()==='Alpha beta.','Backspace left hidden marks '+text());
select(text().length);
field().dispatchEvent(new InputEvent('beforeinput',{inputType:'insertLineBreak',cancelable:true,bubbles:true}));
press('Enter',true);
assert(text()==='Alpha beta.'+br+br,'Empty continuations disappeared');
await wait(460);positions.push(shape());
const [first,soft,indent,display,blank]=positions;
assert(soft[1]>first[1]+10&&soft[2]>first[2]*1.7,'Shift+Enter did not move the caret to a new baseline');
assert(indent[0]>soft[0]+10&&display[0]>indent[0]+80,'Tab did not indent and center the continuation');
assert(blank[1]>soft[1]+10&&blank[2]>soft[2]*1.3,'Adjacent empty baselines collapsed');
press('ArrowUp');assert(getSelection().focusOffset==='Alpha beta.'.length+1,'Up skipped an empty line');
press('ArrowDown');assert(getSelection().focusOffset===text().length,'Down skipped an empty line');
await focus(5);
select(text().indexOf('QED.'));
press('Enter',true);press('Tab');
assert(text().endsWith(br+tab+'QED.')&&source(5).endsWith(br+tab+'QED.'),'Lost the blank proof continuation '+text());
await wait(460);
assert(q('.nbProofSquare')&&q('.nbProofStart'),'Lost the proof blocks');
press('Backspace');press('Backspace');
assert(text()===lines[4],'Closing square changed proof '+text());
select(7);press('Tab');
assert(text().startsWith('Proof. '+tab+'Assume'),'Indented outside the opening square '+text());
press('Tab',true);
await focus(2);
assert(text()==='Alpha beta.'+br+br,'Reopening lost the line breaks');
select(text().length);press('Enter');
assert(view.state.doc.lines===lines.length+1,'Plain Enter did not create a new source line');
await wait(120);
press('Tab');press('Tab');await wait(450);
assert(text()===tab+tab&&source(3)===text(),'A fresh line lost its alignment '+JSON.stringify(source(3)));
const centered=caret().x;
assert(centered>indent[0]+80,'Center of blank line not reachable');
press('Backspace');await wait(370);
assert(text()===tab&&caret().x<centered-80,'Could not reduce a blank line to one indent');
press('Backspace');
assert(text()===''&&!source(3),'Could not erase the indent');
await focus(4);
select(3);press('Tab');
assert(source(4)==='# '+tab+'Next paragraph.'&&getSelection().focusOffset===4,'Lost the position inside the line');
field().dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));
await wait(460);
assert(source(4)==='# Next paragraph.','Undo did not remove the indent '+source(4));
// The input can get ahead of the compositor when typing immediately
// after the break and both Tabs. Preserve the text on either side.
await focus(4);select(5);press('Enter',true);press('Tab');press('Tab');
for(const c of 'Sample ')assert(document.execCommand('insertText',false,c),'Lost focus while typing '+c);
await wait(500);
assert(source(4)==='# Next '+br+tab+tab+'Sample paragraph.','Lost the alignment while typing '+source(4));
assert(caret().x>indent[0]+80,'Typing moved the display back to the margin');
assert(document.querySelectorAll('.nbLeft[data-line="4"] .nbNumber').length===1,'A soft break changed the margin number');
// Alignment must survive an actual .ada round trip, including empty lines.
const click=HTMLAnchorElement.prototype.click;
let file;
try{
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 q('#file').click();[...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
 await until(()=>file);
 const saved=await file,dt=new DataTransfer();
 dt.items.add(new File([saved],'LinesCopy.ada',{type:'text/plain'}));
 upload.files=dt.files;await upload.onchange({target:upload});await until(idle);
 await until(()=>hit(4));await focus(4);
 assert(source(2)==='# Alpha beta.'+br+br,'Blank continuations changed during save');
 assert(source(4)==='# Next '+br+tab+tab+'Sample paragraph.','Line layout changed on disk');
 select(text().indexOf('Sample'));await wait(280);
 assert(caret().x>indent[0]+80,'Display alignment was lost on reopening');
}finally{HTMLAnchorElement.prototype.click=click}
return {reopen:true,continuation:true,align:true,empty:true,proof:true,clipboard:true,keyboard:true,undo:true,typing:true}
