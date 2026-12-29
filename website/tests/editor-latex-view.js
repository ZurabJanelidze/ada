// Run against the web build and the standalone app with tools/preview_test.py.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg+' / '+(q('#latexMessage')?.textContent||''))};
const view=s=>{const node=q(s+' .cm-content');return node?.cmView?.view||node?.cmView?.rootView?.view||node?.cmTile?.root?.view};
const switchTo=value=>{q('#languageMode').value=value;q('#languageMode').dispatchEvent(new Event('change'))};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>idle()&&q('#languageMode')&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
async function open(text){
 const data=new DataTransfer(),input=q('#upload');
 data.items.add(new File([text],'Reflections.ada',{type:'text/plain'}));
 input.files=data.files;await input.onchange({target:input});await until(idle);
}
const source=['// @displays v1 {"enabled":true,"writer":"leo","entries":[]}',
 'Theory 1 (Reflections).','# Section (Identities):',
 'Theorem 1.1. For any x, we have x=x.',
 'Proof. Let x be arbitrary. Suppose F(x). Conclude F(x). Thus x=x. QED.'].join('\n');
await open(source);
const original=view('#editor').state.doc.toString();
q('#viewMenu').click();q('.languageOption[data-language=latex]').click();
const code=()=>view('#latexCode'),text=()=>code().state.doc.toString();
const state=()=>q('#latexStatus')?.dataset.state;
const ready=async()=>{await until(()=>['error','ready'].includes(state()));assert(state()==='ready','Refresh failed')};
await ready();
const seed=text();
assert(seed.includes('\\documentclass')&&seed.includes('Reflections')&&seed.includes('Theorem')&&seed.includes('\\begin{proof}')&&seed.includes('\\end{proof}'),'Bad seed '+seed);
assert(q('#latexCode .latex-command')&&q('#latexCode .cm-latexNumbers')&&q('#latexPreview .nbPaper svg'),'Source or notebook missing');
assert(q('#latexPreview .nbProofStart')&&q('#latexPreview .nbProofSquare'),'Proof delimiters missing');
assert(getComputedStyle(q('#latexCode')).backgroundColor==='rgb(0, 0, 0)','Black editor not found');
const edited=String.raw`\documentclass[11pt]{article}
\usepackage{amsmath,amssymb,amsthm}
% This comment belongs only to the source
\newcommand{\N}{\mathbb{N}}
\newtheorem{lemma}{Lemma}
\begin{document}
\section{Reflexivity}
Take an arbitrary $x \in \N$.

\begin{lemma}[Identity]
Every number is equal to itself.
\end{lemma}

\begin{proof}
For any predicate $P$, assume $P(x)$.
Then $P(x)$, so
\[
  x=x.
\]
\end{proof}
\end{document}`;
function replace(value){code().dispatch({changes:{from:0,to:code().state.doc.length,insert:value}})}
const page=q('#latexPreview .nbPaper');
replace(edited);
await wait(750);
assert(page===q('#latexPreview .nbPaper')&&state()==='dirty','Typing refreshed the preview');
assert(q('#latexCode .latex-comment')&&q('#latexCode .latex-math')&&q('#latexCode .latex-environment'),'Missing syntax colors');
q('#latexRefresh').click();await ready();
assert(q('#latexPreview').textContent.includes('Reflexivity')&&!q('#latexPreview').textContent.includes('belongs')&&!q('#latexMessage').textContent,'Typeset text is wrong');
const last=q('#latexPreview .nbPaper');
replace(edited.replace('x=x.','x={x.'));
q('#latexRefresh').click();await until(()=>state()==='error');
assert(q('#latexMessage button')&&last===q('#latexPreview .nbPaper'),'Malformed input displaced the previous page');
q('#latexMessage button').click();
q('#undo').click();assert(text()===edited,'Undo did not restore the last LaTeX edit');
code().contentDOM.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',ctrlKey:!/Mac/.test(navigator.platform),metaKey:/Mac/.test(navigator.platform),bubbles:true,cancelable:true}));
await ready();
assert(text()===edited&&q('#latexMessage').hidden,'Shortcut changed the draft');
const originalClick=HTMLAnchorElement.prototype.click;
let file;
try{
 HTMLAnchorElement.prototype.click=function(){file=fetch(this.href).then(r=>r.text())};
 q('#latexDownload').click();assert((await file)===edited,'TeX export differs from input');
 file=null;q('#exportLatex').click();assert((await file)===edited,'Menu exported something else');
 q('#exportNativeTex').click();await until(()=>q('#nativeTexSource'));
 assert(q('#nativeTexSource').value===edited,'Full LaTeX did not receive the draft');
 q('#close').click();
 switchTo('notebook');await until(()=>q('.nbHit'));
 assert(!code()&&view('#editor').state.doc.toString()===original,'Switching changed formal source');
 switchTo('latex');await ready();
 assert(text()===edited,'TeX edit did not survive a view change');
 file=null;q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
 await until(()=>file);
 const saved=await file;
 assert(saved.includes('latexDraft')&&saved.includes('Suppose F(x).'),'Incomplete .ada file');
 await open(saved);switchTo('latex');await ready();
 assert(text()===edited&&view('#editor').state.doc.toString()===original,'Reopening the file changed its contents');
}finally{HTMLAnchorElement.prototype.click=originalClick}
const divider=q('.texDivider');
divider.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
assert(divider.getAttribute('aria-valuenow')==='55','Keyboard resize failed');
divider.ondblclick();
return {manual:true,syntax:true,paper:true,roundTrip:true,isolated:true};
