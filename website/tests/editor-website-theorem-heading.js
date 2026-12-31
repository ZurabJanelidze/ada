// Run with tools/preview_test.py against public/editor/index.html?new=1.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why+' in '+source())};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash')&&q('.nbHit[data-line="1"]'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const field=()=>q('.nbType'),source=()=>view.state.doc.toString();
const line=n=>view.state.doc.line(n).text;
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
const type=text=>{for(const c of text)assert(document.execCommand('insertText',false,c),'Lost input at '+c)};
const enter=()=>field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
const verdict=n=>q('.nbRight[data-line="'+n+'"] .nbVerdict');
const action=n=>verdict(n)?.textContent;
const intact=()=>action(2)==='Confirm'&&action(6)==='State'&&action(9)==='Confirm'&&action(12)==='State'&&
  all('.nbPaper .nbProofStart').length===2&&all('.nbPaper .nbProofSquare').length===2;
if(q('#localNew')){
 q('#localNew').click();
 await until(()=>idle()&&view.state.doc.lines===1&&q('.nbHit[data-line="1"]'))
 q('#nbWrite').click();await until(()=>focused(1));
 type('Theory (Heading tests).');enter()
}else q('#nbWrite').click();
await until(()=>focused(2));
type('Argument.');enter();await until(()=>focused(3));
type('Assume nothing.');enter();type('Conclude nothing.');enter();
assert(focused(5)&&/^\s*QED\.$/.test(field().textContent),'Expected the protected closing square');
type('Theorem.');enter();
await until(()=>action(6)==='State'&&action(2)==='Confirm');
assert(focused(7)&&line(4)==='Conclude nothing.'&&line(5)==='QED.'&&line(6)==='Theorem 1.2.',
       'An empty theorem must not consume QED');
type('Theorem (Second).');enter();
type('theorem.');enter();
await until(()=>action(7)==='State'&&action(8)==='State');
assert(line(7)==='Theorem (Second) 1.3.'&&line(8)==='theorem 1.4.','Missing theorem heading numbers');
type('Argument (Echo).');enter();await until(()=>focused(10));
type('\\+ Assume nothing. Conclude nothing. \\- Then [:].');
// Enter after the square is clamped to the protected boundary.
getSelection().collapse(field().firstChild,field().textContent.length);
enter();type('Theorem (Echo).');enter();
await until(intact);
assert(focused(13)&&line(11)==='QED.'&&line(12).includes('(Echo)'),
       'A labelled theorem must have its own State action after a nested argument');

const manuscript=source();
const chooser=q('#languageMode'),mode=m=>{chooser.value=m;chooser.dispatchEvent(new Event('change'))};
mode('source');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+manuscript],
                         'Headings.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
mode('notebook');await until(intact);
assert(source()===manuscript,'Reopening changed the proof boundaries');
// Only the user's explicit selection should ask Leo to state the theorem.
const options=()=>all('#pop:not([hidden]) button');
verdict(12).click();
options().find(b=>b.textContent.includes('(Echo)')).click();
options().find(b=>b.textContent.includes('Raw')).click();
await until(()=>idle()&&[9,12].every(n=>verdict(n)?.dataset.state==='confirmed'),30000);
assert(line(12)==='Theorem (Echo) 1.6. [:].'&&line(13)==='Proof of Theorem 1.6 by Argument 1.5.',
       'State lost the label or selected the wrong argument');

// A bracketed assertion remains raw ADA, even when begun on the square.
q('#nbWrite').click();await until(()=>field()&&document.activeElement===field());
const last=+field().dataset.line;
type('Argument.');enter();await until(()=>focused(last+1));
type('Assume [x]. Then [x].');enter();
const assertion='Theorem [[P[x]]:[P[x]]].';
type(assertion);enter();
await until(()=>action(last+3)==='Find proof');
assert(line(last+2)==='QED.'&&line(last+3)===assertion,'Square brackets must remain raw ADA');
return {plain:true,labelled:true,raw:true,reopened:true,linked:true}
