// Run with tools/preview_test.py against the hosted and standalone editors.
const q=s=>document.querySelector(s),id=n=>document.getElementById(n);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>id('languageMode')&&id('stopCompute').disabled,30000);
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const node=q('.cm-content'),view=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const upload=async text=>{
 const input=id('upload'),dt=new DataTransfer();
 dt.items.add(new File([text],'Reversing arrows.ada',{type:'text/plain'}));
 input.files=dt.files;await input.onchange({target:input});await until(()=>id('stopCompute').disabled)
};
const cover={title:'Reversing arrows',author:'A. Example',address:'Mathematics Division',abstract:'A short introduction to binary relations and their symmetries.',msc:'03B10',acknowledgements:'We thank the seminar participants.'};
const body=['Theory 1 (Arrows).','# Section (Reversal):','\tWhat happens if we turn every arrow around?', 'Formulators 1.1. a, b, R(,).','Axiom 1.2 (reverse). For any x, y, if R(x,y) then R(y,x).','Axiom 1.3. R(a,b).','Theorem 1.4. R(b,a).','Conclude by reverse with a, b: R(b,a). QED.'].join('\n');
const change=lang=>{id('languageMode').value=lang;id('languageMode').dispatchEvent(new Event('change'))};
await upload('// @cover v1 '+JSON.stringify(cover)+'\n'+body);
change('notebook');
await until(()=>q('.nbPaper')||q('.nbNotice'),30000);
assert(q('.nbPaper'),q('.nbNotice')?.innerText);
await wait(420);
const all=s=>[...document.querySelectorAll(s)];
const type=()=>q('.nbType');
const hit=n=>q('.nbHit[data-line="'+n+'"]');
const key=(key,options={})=>type().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...options}));
const write=s=>assert(document.execCommand('insertText',false,s),'No text focus');
const ink=()=>all('.nbPaper>svg').map(n=>n.textContent).join(' ');
const read=n=>view.state.doc.line(n).text;
const ready=async n=>until(()=>type()?.dataset.line===String(n)&&hit(n)&&q('.nbCaret')&&document.activeElement===type());
const mode=name=>{
 id('nbMode').value=name;id('nbMode').dispatchEvent(new Event('change'))
};
const clickGlyph=(n,text,offset,after=false)=>{
 const target=hit(n);
 target.scrollIntoView({block:'center'});
 const r=target.getBoundingClientRect();
 const t=all('.nbPaper>svg text').find(t=>{
   const rect=t.getBoundingClientRect();
   return t.textContent===text&&rect.top<r.bottom&&rect.bottom>r.top&&rect.left>=r.left-2
 });
 assert(t,'Missing printed word '+text+' on '+n);
 const p=after?t.getEndPositionOfChar(offset):t.getStartPositionOfChar(offset);
 const xy=p.matrixTransform(t.getScreenCTM());
 const x=xy.x,y=r.top+r.height/2;
 target.dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:y,button:0,bubbles:true,cancelable:true,pointerType:'mouse'}));
 document.dispatchEvent(new PointerEvent('pointerup',{clientX:x,clientY:y,bubbles:true,pointerType:'mouse'}));
 const c=q('.nbCaret')?.getBoundingClientRect();
 assert(c&&Math.abs(c.left-x)<4&&c.top<y&&c.bottom>y,'Caret on '+text+' expected '+[x,y]+' got '+JSON.stringify(c));
 assert(t.isConnected&&getComputedStyle(t).visibility==='visible','Printed matter disappeared while editing');
};
const first=ink();
clickGlyph(2,'Reversal',3);
assert(ink()===first&&source()===body,'Click changed page or source');
write('X');await until(()=>ink().includes('RevXersal'));
assert(read(2)==='# Section (RevXersal):','Heading corrupt '+read(2));
clickGlyph(3,'every',0);write('almost ');
await until(()=>ink().includes('almostevery'));
assert(read(3).includes('turn almost every'),'Prose corrupt '+read(3));
clickGlyph(7,'b',0);write('c');
await until(()=>read(7).includes('R(cb,a)')&&ink().includes('R(cb,a)'));
assert(read(7)==='Theorem 1.4. R(cb,a).','Formula corrupt '+read(7));
key('Escape');id('nbWrite').click();write('Compare $\\frac{1}{2}$ and $\\sqrt{3}$ and $\\alpha \\in X$.');
await ready(9);await wait(300);
const phrase=()=>[...hit(9).closest('.nbPaper').querySelectorAll('g')].find(g=>g.textContent.includes('Compare'));
const glyph=t=>[...phrase().querySelectorAll('text')].find(n=>n.textContent===t);
const point=(s,after)=>{
 const n=glyph(s);
 assert(n,'No glyph '+s);
 const p=n.getBoundingClientRect(),x=after?p.right:p.left,y=(p.top+p.bottom)/2;
 hit(9).dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:y,button:0,bubbles:true,cancelable:true,pointerType:'mouse'}));
 document.dispatchEvent(new PointerEvent('pointerup',{clientX:x,clientY:y,bubbles:true,pointerType:'mouse'}));
 const t=q('.nbCaret').getBoundingClientRect();
 assert(Math.abs(t.x-x)<3&&t.top<y&&y<t.bottom,'Wrong math coordinate')
};
assert(!ink().includes('frac')&&!ink().includes('sqrt')&&read(9).startsWith('# Compare $'),'Unrendered TeX '+read(9));
point('1',true);write('7');await wait(270);
assert(read(9).includes('\\frac{17}{2}'),read(9));
point('2',false);write('9');await wait(270);
assert(read(9).includes('\\frac{17}{92}'),read(9));
point('α',true);key('Backspace');await wait(270);
assert(read(9).includes('$ \\in X$'),read(9));
key('Escape');hit(9).click();
key('Enter');write('R(a,b).');await ready(10);
assert(read(10)==='\t{{R(a,b)}}.'&&type().dataset.category==='expressions','Missed formulator '+read(10));
mode('sections');assert(read(10)==='# R(a,b).','Section override '+read(10));
mode('expressions');assert(read(10)==='\t{{R(a,b)}}.','Expression override '+read(10));
mode('auto');key('Enter');write('Theorem 1.5. For any \\alpha');
key('Tab');write(', \\alpha = \\alpha.');await ready(11);
assert(read(11)==='Theorem 1.5. For any α, α = α.','Symbol completion '+read(11));
key('Enter');write('Proof.');key('Enter');mode('deductions');write('Let \\alpha be arbitrary. Conclude \\alpha = \\alpha. QED.');
await ready(12);
assert(read(12)==='Let α be arbitrary. Conclude α = α. QED.','Wrong proof '+read(12));
assert(!q('.nbNotice')&&q('.nbVerdict'),'Diagnostics missing');
id('showCommands').click();await until(()=>!id('commandReference').hidden);
assert(id('commandCategory').value==='Arguments','Wrong reference filter');
mode('expressions');assert(id('commandCategory').value==='Expressions','Reference failed to follow override');
mode('sections');assert(id('commandCategory').value==='Sections','Sections filter');
mode('auto');assert(id('commandCategory').value==='','Auto filter');
id('showCommands').click();hit(11).click();await ready(11);
return {heading:read(2),formula:read(7),fraction:read(9),theorem:read(11),proof:read(12)}
