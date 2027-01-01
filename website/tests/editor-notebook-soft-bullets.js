// Run with tools/preview_test.py on public/editor/index.html?new=1 and ADA_Local.html.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),60000);
for(const id of ['autoRecheck','insertSteps','nbSuggest'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),upload=q('#upload'),field=()=>q('.nbType'),hit=n=>q('.nbHit[data-line="'+n+'"]');
const settings='// @displays v1 {"writer":"leo","enabled":true,"entries":[],"renderAll":true}\n';
const lines=['Theory 1 (Soft bullets).','Formulators 1.1. P(,), Q(), R(), a, b.',
 'Theorem 1.2. If P(a,b) then P(a,b).','Axiom 1.3. If P(a,b) then P(a,b).','# Next.'];
const br='\u200a',tab='\u2003',source=n=>view.state.doc.line(n).text,text=()=>field()?.textContent;
async function open(raw,name){
 const files=new DataTransfer();
 files.items.add(new File([raw],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 mode.value='notebook';mode.dispatchEvent(new Event('change'));await until(()=>hit(5),30000)
}
async function focus(n){
 hit(n).click();
 await until(()=>field()?.dataset.line===String(n)&&document.activeElement===field());
 await wait(100)
}
const select=(at,end=at)=>getSelection().setBaseAndExtent(field().firstChild,at,field().firstChild,end);
const key=(key,shiftKey=false)=>assert(!field().dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true})),'Unhandled '+key);
const type=s=>{for(const c of s)assert(document.execCommand('insertText',false,c),'Lost focus at '+c)};
const soft=(content,level=0)=>{
 key('Enter',true);
 for(let i=0;i<level;i++)key('Tab');
 type(content)
};
const backspace=()=>{
 if(field().dispatchEvent(new KeyboardEvent('keydown',{key:'Backspace',bubbles:true,cancelable:true})))
   assert(document.execCommand('delete'),'Could not delete the bullet marker')
};
const nextBullet=(level=1)=>{
 const before=text(),at=getSelection().focusOffset,prefix=br+tab.repeat(level)+'- ';
 key('Enter',true);
 // A proof already has a separator just before its closing square.
 const after=before.slice(at).replace(/^ QED\.$/,'QED.');
 assert(text()===before.slice(0,at)+prefix+after,'Shift+Enter did not repeat the bullet at the caret '+text());
 assert(document.activeElement===field()&&getSelection().isCollapsed&&getSelection().focusOffset===at+prefix.length,
   'Caret did not land after the new bullet')
};
const leaveList=(content,level=1)=>{
 nextBullet(level);
 backspace();backspace();
 for(let i=0;i<level;i++)key('Tab',true);
 type(content)
};
const symbols=()=>all('.nbPaper>svg>g text').filter(t=>/[•∙]/.test(t.textContent))
 .map(t=>t.getBoundingClientRect());
const caret=()=>q('.nbCaret').getBoundingClientRect();
const number=()=>all('.nbLeft .nbNumber').map(n=>n.textContent).join();
const theorem=['Theorem 1.2. If',tab+'- P(a,b)',tab+'- Q(a)',tab+'- R(b)','then',tab+tab+'P(a,b).'].join(br);
const axiom=['Axiom 1.3. If','- P(a,b)','then','- P(a,b).'].join(br);
function checkLayout(){
 assert(source(3)===theorem&&source(4)===axiom,'Lost authored text or layout '+view.state.doc);
 assert(view.state.doc.lines===5&&number()==='1,2,3,4,5','Soft lines changed the numbering '+number());
 const dots=symbols();
 assert(dots.length===5,'Expected three premise bullets and a second bulleted inference');
 assert(dots.every((r,i)=>!i||r.top>dots[i-1].top+8),'Bullets share a baseline');
 assert(Math.abs(dots[0].left-dots[2].left)<2&&dots[0].left>dots[3].left+8,
   'Tab indentation was lost on a bulleted line');
 const center=caret();
 assert(center.left>dots[0].left+90&&center.top>dots[2].top&&center.top<dots[3].top,
   'The last formula did not stay centered after the final premise')
}
// Start with the last premise of an existing sentence. The displayed
// conjunction must never be copied to source when splitting at its space.
const old=lines.with(2,'Theorem 1.2. If P(a,b), Q(a), R(b), then P(a,b).');
await open(settings+old.join('\n'),'Convert a list');
await focus(3);
for(const part of ['R(b)','Q(a)','P(a,b)']){
 const at=text().indexOf(' '+part);
 assert(at>0,'Missing premise '+part);
 select(at,at+1);soft('- ',1)
}
await wait(520);
assert(source(3).replaceAll(br+tab+'- ',' ').replaceAll(',  ',', ')===old[2]&&symbols().length===3,
 'Converting an existing list changed its wording '+source(3));
// Even from an empty item, keep the next item and surrounding words intact.
select(text().indexOf('Q(a)'));
nextBullet();nextBullet();type('before ');
assert(text().includes('before Q(a)'),'Typing on a continued bullet lost the rest of the item');
await open(settings+lines.join('\n'),'Soft bullets');
await focus(3);
// Replace the body, retaining the heading and "If". Do not pause between
// a soft break, indentation, the two marker characters and the formula.
select(text().indexOf(' If')+3,text().length);
soft('- P(a,b)',1);
nextBullet();
await wait(520);
const empty=theorem.slice(0,theorem.indexOf('Q(a)')),dots=symbols(),point=caret();
assert(text()===empty&&source(3)===empty&&getSelection().focusOffset===empty.length,
 'The empty item or caret moved after layout '+source(3));
assert(dots.length===2&&dots[1].top>dots[0].top+8&&Math.abs(dots[0].left-dots[1].left)<2&&
 point.left>dots[1].left&&point.top<dots[1].bottom&&point.bottom>dots[1].top,
 'The empty bullet and its caret did not appear together on the next baseline');
type('Q(a)');nextBullet();type('R(b)');
leaveList('then');
soft('P(a,b).',2);
await wait(520);
assert(source(3)===theorem&&text()===theorem,'Typing changed the list '+source(3));
assert(symbols().length===3,'The theorem did not display three bullets while typing');
// The right edge of a printed bullet can map to either side of its
// separator. Backspace leaves the dash and a space restores the bullet.
for(const offset of [0,-1]){
 select(text().indexOf('Q(a)')+offset);
 backspace();
 await wait(420);
 assert(text()===theorem.replace('- Q(a)','-Q(a)')&&symbols().length===2,
   'Deleting the space changed the expression or left a bullet');
 type(' ');await wait(420);
 assert(text()===theorem&&symbols().length===3,'Reinserting the space did not restore the bullet')
}
await focus(4);
select(text().indexOf(' If')+3,text().length);
soft('- P(a,b)');leaveList('then',0);soft('- P(a,b).');
await wait(420);await focus(3);select(text().length);await wait(320);
checkLayout();
// Read the actual downloaded manuscript into a fresh notebook.
let saved;
const click=HTMLAnchorElement.prototype.click;
try{
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))saved=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
 await until(()=>saved)
}finally{HTMLAnchorElement.prototype.click=click}
await open(await saved,'Reopened bullets');
await focus(3);select(text().length);await wait(320);
checkLayout();
key('Enter');
await until(()=>view.state.doc.lines===6&&number()==='1,2,3,4,5,6');
assert(source(3)===theorem&&!source(4)&&source(5)===axiom,'Plain Enter did not create one new line');
// Use the new numbered line for a proof of the actual bulleted claim.
// The comma between a and b stays inside P, in the claim and its proof.
const verdict=()=>q('.nbRight[data-line="3"] .nbVerdict');
const post=Worker.prototype.postMessage,jobs=[],watched=new WeakSet();
let proof;
Worker.prototype.postMessage=function(packet,...rest){
 if(packet?.type==='leo-clauses'||packet?.id==='structure'||packet?.id==='languages'||
    typeof packet?.id==='number'&&Array.isArray(packet.lines))jobs.push(packet.type||packet.id);
 if(!watched.has(this)){
   watched.add(this);
   this.addEventListener('message',({data})=>{
     if(data.kind==='result'&&data.rows?.[3]?.value)proof=data.rows[3].value
   })
 }
 return post.call(this,packet,...rest)
};
try{
 type('Proof.');
 await until(()=>text()==='Proof. QED.');
 type('Assume');
 soft('- P(a,b)',1);
 nextBullet();
 await wait(520);
 const dot=symbols().at(-3),pos=caret();
 assert(symbols().length===7&&pos.left>dot.left&&pos.top<dot.bottom&&pos.bottom>dot.top,
   'A new proof item must show an empty bullet and the caret before the closing square');
 type('Q(a)');nextBullet();type('R(b).');
 leaveList('Conclude');soft('- P(a,b).',1);
 await wait(520);field().blur();
 await until(()=>idle()&&verdict()?.textContent==='Confirm');
 assert(!jobs.length,'Invoked Leo before Confirm '+jobs);
 assert(symbols().length===9&&number()==='1,2,3,4,5,6'&&q('.nbProofStart')&&q('.nbProofSquare'),
   'Soft lines changed proof marks, bullets or numbering');
 const written=view.state.doc.toString();
 verdict().click();
 await until(()=>idle()&&['invalid','confirmed'].includes(verdict()?.dataset.state),30000);
 assert(verdict().dataset.state==='confirmed',verdict().title);
 assert(proof==='[[P[a][b]][Q[a]][R[b]]:[P[a][b]]]','Incorrect proof reading '+proof);
 assert(view.state.doc.toString()===written,'Confirm changed the author’s soft lines')
}finally{Worker.prototype.postMessage=post}
return {softBreaks:true,continuedBullets:true,emptyCaret:true,indentedPremises:true,displayConclusion:true,bulletConclusion:true,
 backspace:true,oneNumber:true,reopened:true,plainEnter:true,confirmed:proof}
