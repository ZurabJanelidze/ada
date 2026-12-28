// Exercise the real editing surface and both versions of the mode switch.
// In a mixed paragraph a new writing choice must leave its neighbours intact.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const manuscript=['Theory 1 (Modes).','Formulators 1.1. a, b, R(,).','Axiom 1.2. R(a,b).',
  '# Compare {{R(a,b)}} with $x^2$ and {{[R[a][b]]}} here.',
  '# Before  after.','Theorem 1.3. R(a,b).','Conclude R(a,b). QED.'].join('\n');
const dt=new DataTransfer(),upload=q('#upload');
dt.items.add(new File([manuscript],'Modes.ada',{type:'text/plain'}));upload.files=dt.files;
await upload.onchange({target:upload});await until(idle);
function choose(id,value){
 const node=q('#'+id);if(id==='nbMode')node.focus();node.value=value;node.dispatchEvent(new Event('change',{bubbles:true}))
}
choose('languageMode','notebook');
const box=()=>q('.nbType'),text=()=>box().textContent,raw=i=>view.state.doc.line(i).text;
const select=(a,b=a)=>getSelection().setBaseAndExtent(box().firstChild,a,box().firstChild,b);
const write=s=>assert(document.execCommand('insertText',false,s),'lost text focus');
const mode=m=>q('#nbMode').getClientRects().length?choose('nbMode',m):q('#nbModes [data-mode="'+m+'"]').click();
const key=k=>box().dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
async function open(i){
 const sel='.nbHit[data-line="'+i+'"]';
 await until(()=>q(sel),20000);q(sel).click();await until(()=>box()?.dataset.line===String(i))
}
async function at(s,m){
 const pos=text().indexOf(s);assert(pos>=0,'Missing '+s+' in '+text());
 select(pos+1);await wait(100);
 assert(q('#nbModes').dataset.detected===m&&box().dataset.atCaret===m,
   'Mode at '+s+' should be '+m+' but was '+q('#nbModes').dataset.detected);
 assert(q('#nbMode').value==='auto','Manual choice leaked to '+s)
}
await open(4);
await at('Compare','comment');await at('R(a','expressions');await at('x^','latex');
await at('R[a','raw');await at('here','comment');
assert(view.state.doc.toString()===manuscript,'Moving the caret rewrote the manuscript');
// A single letter has no brackets to tell Auto it was deliberately typed
// as raw ADA. Check the rendered glyph as well as the active mode.
const rawLetter=()=>[...document.querySelectorAll('.nbPaper > svg > g text')]
 .some(n=>n.textContent==='z'&&/Courier|monospace/.test(getComputedStyle(n).fontFamily));
select(text().lastIndexOf('.'));write(' ');mode('raw');write('z');
assert(box().dataset.atCaret==='raw','A single letter left raw mode during input');
await until(rawLetter);
mode('auto');write(' now');
const saved=raw(4);
assert(saved.startsWith('# Compare ')&&saved.endsWith(' now.'),'A raw letter changed the surrounding comment '+saved);
key('Escape');await until(()=>!box()&&[...document.querySelectorAll('.nbPaper > svg')].some(svg=>svg.textContent.includes('now')));
assert(rawLetter(),'Committing the comment typeset the raw letter as an expression');
await open(4);await at('z','raw');await at('now','comment');
assert(rawLetter()&&raw(4)===saved,'Reopening the comment changed the raw letter');
// Switch a rendered expression without changing its neighbours.
let letter=text().indexOf('z');
select(letter,letter+1);mode('expressions');
assert(raw(4)===saved.replace('{{`z`}}','{{z}}')&&raw(4).includes('{{z}}'),'Could not switch a raw glyph to math '+raw(4));
letter=text().indexOf('z');
select(letter,letter+1);mode('raw');
assert(raw(4)===saved,'Changing the existing formula lost its raw setting '+raw(4));
await until(rawLetter);
await open(5);select(7);mode('expressions');
assert(raw(5)==='# Before  after.','Choosing an insertion mode changed existing prose');
for(const c of 'R(a,b)')write(c);
assert(raw(5)==='# Before {{R(a,b)}} after.',raw(5));
mode('auto');write(' and ');
choose('nbMode','latex');for(const c of '\\frac{1}{2}')write(c);
assert(raw(5)==='# Before {{R(a,b)}} and \\(\\frac{1}{2}\\) after.',raw(5));
mode('auto');write(' and ');mode('raw');for(const c of '[R[a][b]]')write(c);
const result='# Before {{R(a,b)}} and \\(\\frac{1}{2}\\) and {{[R[a][b]]}} after.';
assert(raw(5)===result,'Raw insertion changed the rest of the line '+raw(5));
await at('Before','comment');await at('frac','latex');await at('R[a','raw');
await at('after','comment');mode('deductions');
assert(raw(5)===result,'Deductions reclassified prose');
await at('Before','comment');
key('Escape');await open(5);
await at('R(a','expressions');await at('frac','latex');await at('R[a','raw');
select(0,6);mode('expressions');
assert(raw(5)===result.replace('Before','{{Before}}'),'Selection was not isolated. '+raw(5));
await open(6);await at('Theorem','sections');await at('R(a','expressions');
await open(7);await at('Conclude','deductions');await at('R(a','expressions');await at('QED','sections');
const s=text().indexOf('Conclude');select(s);mode('deductions');
write('Conclude R(a,b). ');
assert(raw(7)==='Conclude R(a,b). Conclude R(a,b). QED.',raw(7));
await at('QED','sections');
const f=text().lastIndexOf('R(a,b)');select(f,f+6);mode('raw');write('[R[a][b]]');
assert(raw(7)==='Conclude R(a,b). Conclude [R[a][b]]. QED.',raw(7));
await at('Conclude','deductions');await at('R[a','raw');
key('Escape');q('#run').click();await until(idle,30000);
await until(()=>q('.nbVerdict[data-state="confirmed"]'),20000);
// Choosing a local mode directly after a new “Proof.” also accepts bare steps.
q('#nbWrite').click();write('Theorem 1.4. R(a,b).');key('Enter');
write('Proof. ');choose('nbMode','raw');write('[R[a][b]].');mode('auto');write(' QED.');
assert(raw(9)==='[R[a][b]]. QED.','Lost the first raw step '+raw(9));
key('Escape');q('#run').click();await until(idle,30000);
await until(()=>document.querySelectorAll('.nbVerdict[data-state="confirmed"]').length===2,20000);
// Replacing all of the text in a saved comment must keep its hidden marker,
// including when a new sentence starts with a command.
await open(5);select(0,text().length);
assert(document.execCommand('delete'),'Could not clear the comment');
assert(raw(5)==='#','Deleting the text also deleted the margin marker');
write('Theorem is a word.');
assert(raw(5)==='# Theorem is a word.','Quoted theorem became a claim '+raw(5));
key('Escape');await open(5);select(0,text().length);write('Proof. Conclude R(a,b). QED.');
assert(raw(5)==='# Proof. Conclude R(a,b). QED.','Quoted proof became a deduction '+raw(5));
await wait(650);
assert(document.querySelectorAll('.nbVerdict[data-state="confirmed"]').length===2,
 'Editing an existing comment removed a confirmation');
select(0,text().length);write('Section Examples');
assert(raw(5)==='# Section Examples','Converted prose to a heading in Auto');
select(0,text().length);mode('sections');
assert(raw(5)==='# Section (Examples):','Explicit Sections choice did not convert prose '+raw(5));
// Round-trip a forced single-letter line, including a literal with an
// existing display template. Its editable body should be just the letter.
key('Escape');q('#nbWrite').click();mode('raw');write('z');
const singleLine=Number(box().dataset.line),lineText=raw(singleLine);
assert(box().dataset.atCaret==='raw'&&text()==='z'&&lineText.includes('z'),'Raw line changed to an expression '+lineText);
await until(rawLetter);
key('Escape');await until(()=>!box());await open(singleLine);
assert(box().dataset.atCaret==='raw'&&text()==='z'&&raw(singleLine)===lineText,'Lost standalone raw mode on reopen '+text()+' '+raw(singleLine));
select(0,1);mode('expressions');
assert(raw(singleLine)==='\t{{z}}','Cannot change a standalone literal to math '+raw(singleLine));
select(0,1);mode('raw');
assert(raw(singleLine)===lineText,'Cannot restore the standalone literal '+raw(singleLine));
return {standalone:true,caret:true,selection:true,inline:true,raw:true,rawLetter:true,latex:true,deductions:true,reopen:true,prose:true,confirmed:2};
