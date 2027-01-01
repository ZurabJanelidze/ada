// Run with tools/preview_test.py. Exercise the visible editor, the shared
// manuscript, and a change of writer without a document change.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
q('#languageMode').value='source';q('#languageMode').dispatchEvent(new Event('change'));
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=[
 'Theory 1 (Argument controls).',
 'Formulators 1.1. a, P(), Q().',
 '# Literal \\+ and \\- in a comment.',
 'Theorem 1.2. If P(a) then P(a).',
 'Proof. Assume P(a). \\+ Suppose Q(a). Then Q(a). \\- Then P(a).',
 'Suppose that',
 '- P(a),',
 '-- Q(a).',
 'Conclude P(a). QED.',
 '# Outside the proof.'
];
const settings={enabled:true,writer:'leo',templateSyntax:'latex',entries:[]};
const files=new DataTransfer(),upload=q('#upload');
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+lines.join('\n')],'Controls.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const change=(selector,value)=>{
 const node=q(selector);node.value=value;node.dispatchEvent(new Event('change',{bubbles:true}))
};
const key=(node,key)=>node.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const glyphs=()=>all('.cm-content .argumentShift').map(n=>n.textContent).join('');
const bullets=()=>all('.cm-content .argumentBullet');
const stored=n=>view.state.doc.line(n).text;
function checkMargin(selector){
 const depths=n=>all(selector.replace('$',n)+' .argumentDepth').map(node=>node.textContent).join(',');
 for(const n of [1,2,3,4,10])assert(!depths(n),'Unexpected depth on line '+n);
 assert(depths(5)==='1,2,1','Depth sequence on line 5, got '+depths(5));
 assert(depths(7)==='1'&&depths(8)==='1','List indentation changed proof depth')
}
await until(()=>glyphs()==='▪▫'&&bullets().length===2);
checkMargin('.argumentGutter [data-line="$"]');
const shifts=all('.cm-content .argumentShift');
assert(shifts.every(n=>getComputedStyle(n).verticalAlign==='middle'),'Depth marks are not centred');
assert(shifts.every(n=>n.getBoundingClientRect().height>2&&n.getBoundingClientRect().height<parseFloat(getComputedStyle(n).fontSize)),
  'Depth markers should be small');
assert(q('.leoSourceStart')?.parentElement.textContent==='Proof. ■'&&cm.textContent.match(/Proof\./g)?.length===1,'Missing or duplicated Source proof header');
assert(bullets()[1].getBoundingClientRect().left>bullets()[0].getBoundingClientRect().left,'Missing sublist indent');
async function writer(name){
 q('#displaySettings').click();change('#dsLogicConvention',name);q('#dsApply').click();
 await until(()=>!q('#dialog').open);
 assert(view.state.doc.toString()===lines.join('\n'),'Writer change edited manuscript')
}
q('#showCommands').click();
change('#commandCategory','Arguments');
const topics=()=>all('#commandTopic option').map(n=>n.value);
assert(topics().includes('Argument regulations'),'Missing Leo reference');
for(const [title,example] of [['Clause forms','By or from'],['Combination templates','Substitution → Conclusion']]){
 assert(topics().includes(title),'Missing '+title);
 change('#commandTopic',title);
 const entry=all('.crEntry').find(n=>!n.hidden&&n.querySelector('summary').textContent.includes(example));
 assert(entry,'Missing '+example);entry.open=true;await until(()=>entry.querySelector('.crExample code'));
 const sample=entry.querySelector('.crExample code').textContent;
 assert(title==='Clause forms'?sample==='By Theorem 1.1':sample.includes('second y in y=y to obtain y=x'),sample)
}
q('#closeReference').click();
await writer('');
assert(q('#rewriteWithLeo').hidden,'Rewrite command visible outside Leo');
await until(()=>!glyphs()&&!bullets().length&&!q('.argumentGutter .argumentDepth'));
q('#showCommands').click();
assert(!topics().includes('Argument regulations')&&!topics().includes('Clause forms')&&!topics().includes('Combination templates'),'Leo reference shown for another writer');
q('#closeReference').click();
await writer('leo');await until(()=>glyphs()==='▪▫'&&bullets().length===2);

const from=view.state.doc.line(8).from;
view.focus();view.dispatch({selection:{anchor:from+3}});
key(cm,'Backspace');
assert(stored(8)==='--Q(a).'&&bullets().length===1,'Source Backspace lost raw sublist '+stored(8));
key(cm,'Backspace');assert(stored(8)==='-Q(a).','Raw hyphen is not editable');
view.dispatch({changes:{from:from+1,insert:'- '},selection:{anchor:from+3},userEvent:'input.type'});
assert(stored(8)===lines[7]&&bullets().length===2,'Space did not restore bullet');

change('#languageMode','notebook');
const box=()=>q('.nbType'),paper=()=>all('.nbPaper>svg').map(n=>n.textContent).join('');
await until(()=>q('.nbHit[data-line="8"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
// A proof draft owns the live text until the typing queue commits it.
// Check the keystroke immediately, then compare the shared manuscript.
async function checkDraft(n,expected,message){
 const node=box();
 assert(node?.dataset.line===String(n)&&node.textContent===expected,message+' (draft '+node?.textContent+')');
 await until(()=>stored(n)===expected);
 assert(box()===node&&node.textContent===expected&&document.activeElement===node,
   'Committing line '+n+' disturbed the active draft')
}
function checkNotebookMargin(){
 assert(q('.nbPaper .nbRight')&&!q('.nbRight .argumentDepths,.nbRight .argumentDepth'),
   'Proof depth numbers appeared in the Notebook margin')
}
checkNotebookMargin();
assert(q('.nbPaper .nbProofStart')&&q('.nbPaper .nbDepthOpen')&&q('.nbPaper .nbDepthClose')&&paper().split(/[•∙]/).length===3,'Missing notebook glyphs '+paper());
q('.nbHit[data-line="5"]').click();
await until(()=>box()?.dataset.line==='5');
assert(box().textContent.startsWith('Proof. ')&&!box().textContent.includes('Proof. Proof.'),'Duplicated proof heading');
getSelection().collapse(box().firstChild,box().textContent.length);
document.execCommand('insertText',false,' ');
await checkDraft(5,lines[4]+' ','Editing a proof changed its explicit opener');
key(box(),'Escape');
q('.nbHit[data-line="8"]').click();
await until(()=>box()?.dataset.line==='8');
assert(box().textContent===lines[7],'Uneditable marker '+box().textContent);
getSelection().collapse(box().firstChild,3);
function erase(){if(key(box(),'Backspace'))document.execCommand('delete')}
erase();assert(stored(8)==='--Q(a).','Notebook did not reveal hyphens '+stored(8));
erase();assert(stored(8)==='-Q(a).','Notebook did not delete raw hyphen');
document.execCommand('insertText',false,'- ');
await checkDraft(8,lines[7],'Cannot restore notebook bullet');
getSelection().collapse(box().firstChild,box().textContent.length);
key(box(),'Enter');
await until(()=>box()?.dataset.line==='9');
function type(text){for(const s of text)document.execCommand('insertText',false,s)}
type('- ');
await until(()=>paper().split(/[•∙]/).length===4);
type('P(a).');
await checkDraft(9,'- P(a).','New list item became prose or a display');
await until(()=>paper().split(/[•∙]/).length===4);
getSelection().collapse(box().firstChild,2);
erase();assert(stored(9)==='-P(a).','New bullet is not reversible');
erase();assert(stored(9)==='P(a).','Failed to leave list mode '+stored(9)+' box '+box().textContent);
getSelection().collapse(box().firstChild,box().textContent.length);
key(box(),'Enter');await until(()=>box()?.dataset.line==='10');
type('\\+ Notice P(a). \\- Then Q(a).');
await checkDraft(10,'\\+ Notice P(a). \\- Then Q(a).','Depth markers lost on input');
await until(()=>all('.nbPaper .nbDepthOpen').length===2&&all('.nbPaper .nbDepthClose').length===2);
checkNotebookMargin();
getSelection().collapse(box().firstChild,box().textContent.length);
key(box(),'Enter');await until(()=>box()?.dataset.line==='11');
type('Consider P(a).');
assert(box().dataset.kind==='proof','New starter became prose');
await checkDraft(11,'Consider P(a).','New starter changed the sentence');
const original=view.state.doc.toString();
change('#languageMode','source');
await until(()=>glyphs()==='▪▫▪▫'&&bullets().length===2);
change('#languageMode','notebook');
await until(()=>paper().split(/[•∙]/).length===3&&all('.nbPaper .nbDepthOpen').length===2&&all('.nbPaper .nbDepthClose').length===2);
checkNotebookMargin();
assert(view.state.doc.toString()===original,'View change modified proof source');
return {depths:true,source:true,notebook:true,writerSwitch:true,bulletEditing:true,commandHelp:true}
