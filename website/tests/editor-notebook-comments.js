// Run with tools/preview_test.py against the hosted and standalone editors.
const q=s=>document.querySelector(s),id=n=>document.getElementById(n);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>id('languageMode')&&id('stopCompute').disabled,30000);
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const node=q('.cm-content'),view=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const read=n=>view.state.doc.line(n).text;
const change=lang=>{id('languageMode').value=lang;id('languageMode').dispatchEvent(new Event('change'))};
const open=async text=>{
 const input=id('upload'),dt=new DataTransfer();
 dt.items.add(new File([text],'Arrows.ada',{type:'text/plain'}));
 input.files=dt.files;await input.onchange({target:input});await until(()=>id('stopCompute').disabled);
 change('notebook');
 await until(()=>q('.nbHit[data-line="5"]')||q('.nbNotice'),30000);
 assert(!q('.nbNotice'),'Notebook layout error '+q('.nbNotice')?.innerText)
};
const type=()=>q('.nbType');
const key=key=>type().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const write=text=>assert(document.execCommand('insertText',false,text),'No text focus');
const ink=()=>Array.from(document.querySelectorAll('.nbPaper>svg'),n=>n.textContent).join('').replace(/\s/g,'');
const checkPaper=async()=>{
 await until(()=>q('.nbHit[data-line="10"]')&&ink().includes('Earlierremark.')&&ink().includes('Wewrite'));
 assert(ink().includes('Domains')&&ink().includes('Wewrite“....”.')&&!ink().includes('#'),'Unexpected printed prose '+ink());
 for(let i=1;i<=10;i++){
   const left=q('.nbLeft[data-line="'+i+'"]');
   assert(left,'Missing left margin on line '+i);
   const mark=left.querySelector('.nbCommentMark');
   if([2,3,6,7].includes(i))assert(mark?.textContent.trim()==='#'&&mark.getClientRects().length,'Missing # on line '+i);
   else assert(!mark,'Unexpected comment mark on line '+i+' '+read(i))
 }
 assert(!q('.nbCommentMark:not(.nbLeft .nbCommentMark)'),'Comment mark outside left margin')
};
await open(['Theory 1 (Arrows).','# Section (Arrows):','## Subsection (Domains):','Formulators 1.1. a, b, R(,).','Axiom 1.2. R(a,b).','\tEarlier remark.'].join('\n'));
id('nbWrite').click();
for(const c of 'We write "....".')write(c);
assert(type().textContent==='We write “....”.','Quotes or visible comment prefix while typing '+type().textContent);
assert(read(7)==='# We write “....”.','Missing automatic comment prefix '+read(7));
key('Enter');write('Theorem 1.3. R(a,b).');
key('Enter');write('Proof. Conclude R(a,b). QED.');
key('Enter');write('R(a,b).');key('Escape');
await checkPaper();
assert(read(10).includes('{{R(a,b)}}'),'Expected a standalone expression '+read(10));
const saved=source();
change('source');await open(saved);await checkPaper();
q('.nbHit[data-line="7"]').click();
assert(type().textContent==='We write “....”.','Reopened prose exposed source '+type().textContent);
key('Escape');
assert(source()===saved,'Reopening changed the source '+source());
const confirm=q('.nbVerdict');
assert(confirm?.innerText==='Confirm','Proof next to comment was not recognised '+source());
confirm.click();await until(()=>q('.nbVerdict[data-state="confirmed"]'),35000);
change('ada');
await until(()=>q('.explicitRow .explicitExpression'),45000);
const explicit=n=>q('.explicitRow[data-source-line="'+n+'"] .explicitBody')?.textContent.trim();
assert(explicit(6)==='# Earlier remark.','Missing legacy comment prefix in [ADA] '+explicit(6));
assert(explicit(7)==='# We write “....”.','Wrong comment prefix in [ADA] '+explicit(7));
const result={section:true,subsection:true,prose:read(7),legacy:explicit(6),comment:explicit(7)};

// Check both full pagination and the single-paragraph update used in long proofs.
const hit=n=>q('.nbHit[data-line="'+n+'"]');
const marks=n=>document.querySelectorAll('.nbLeft[data-line="'+n+'"] .nbCommentMark');
const box=n=>n.getBoundingClientRect();
async function checkHashes(after){
 const line=after+1;
 q('.nbLeft[data-line="'+after+'"] .nbInsert').click();
 await until(()=>hit(line)?.isConnected&&q('.nbLeft[data-line="'+line+'"][data-current]')&&
   !marks(line).length&&hit(view.state.doc.lines));
 const start=box(q('.nbCaret')),below=box(hit(line+1));
 write('#');
 await until(()=>marks(line).length===1&&hit(line));
 // Wait through the delayed whole-book pass. The former bug dropped the
 // editable region here, even when the margin briefly looked correct.
 await wait(650);
 assert(hit(line)&&marks(line).length===1&&marks(line)[0].textContent==='#','Lost the comment row');
 assert(type().textContent===''&&read(line)==='#'&&!ink().includes('#'),'Marker entered the body');
 assert(Math.abs(box(hit(line+1)).top-below.top)<1,'Next paragraph moved up');
 const caret=box(q('.nbCaret'));
 assert(Math.abs(caret.top-start.top)<1&&Math.abs(caret.left-box(hit(line)).left)<1,'Misplaced caret');
 write('#');
 await until(()=>ink().includes('#'));
 assert(type().textContent==='#'&&marks(line).length===1&&ink().split('#').length===2,'Expected one literal #');
 assert(box(q('.nbCaret')).left>caret.left&&getSelection().focusOffset===1,'Caret did not follow literal #');
 write('1 is a label.');
 key('Enter');
 assert(read(line)==='# #1 is a label.'&&type().textContent==='','Lost literal # on Enter');
 return line
}
change('source');await open(saved);
const line=await checkHashes(6);
write('#');key('Backspace');
assert(read(line+1)===''&&read(line+2)===result.prose,'Backspace joined neighbouring lines');
write('#');write(' ');write('Theorem is a word.');
assert(type().textContent==='Theorem is a word.','Hidden separator in the editable text');
key('Enter');
assert(read(line+1)==='# Theorem is a word.','Quoted command became a theorem');
const edited=source();
change('source');await open(edited);
await until(()=>ink().includes('#1isalabel.'));
hit(line).click();
assert(type().textContent==='#1 is a label.','Lost # on reopening');
key('Home');write('#');
await until(()=>ink().includes('##1isalabel.'));
assert(marks(line).length===1&&read(line)==='# ##1 is a label.','Duplicate margin marker');
change('source');
await open(['Theory 1 (Arrows).','Formulators 1.1. a.','Theorem 1.2. a.','Assume a.','Conclude a. QED.',
 ...Array(40).fill('# Another line.')].join('\n'));
await checkHashes(4);
return {...result,typedMarker:true,literalHash:true,proofComment:true}
