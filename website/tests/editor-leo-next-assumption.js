// Run with tools/preview_test.py in the editor. Read the manuscript as
// imported, without a search or a stored verdict for any of these proofs.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const key of ['autoRecheck','insertSteps']){
 const button=q('#'+key);
 if(button.getAttribute('aria-checked')==='true')button.click()
}
const source=[
 'Theory 1 (Inputs).',
 'Theorem 1.1. For any x, P(), if H(a) then (P(x) implies H(a)).',
 '[1.1.1] Let x, P() be such that H(a). [1.1.2] Assume P(x). Conclude by [1.1.1]#3: H(a). QED.',
 'Theorem 1.2. ∀(x)(X(x) ⇒ X(x)).',
 'Let x be arbitrary.',
 'Assume X(x). Conclude X(x). QED.',
 'Theorem 1.3. If K(a) then (for any y, Y(), we have (Y(y) implies Y(y))).',
 'Assume K(a). Let y, Y() be arbitrary. Assume Y(y). Conclude Y(y). QED.',
 'Theorem 1.4. ∀(j)(F(a) ⇒ F(a)).',
 'Let j be arbitrary. Assume F(a). Conclude F(a). QED.'
].join('\n');
const settings={enabled:true,writer:'leo',templateSyntax:'latex',entries:[]};
const input=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+source],'Inputs.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const unchanged=()=>assert(view.state.doc.toString()===source,'The original proof text changed');
const compact=s=>s.replace(/[\s\u200b]/g,'');
function check(text,where){
 const ink=compact(text);
 assert(ink.includes('(Assumption1)SupposethatH(a).(Assumption2)SupposethatP(x).'),
   where+' lost a numbered assumption or kept its redundant inputs '+ink);
 // Only the print compositor may shorten the linked step's label.
 const citation=where==='Notebook'?/By(?:Assumption|Assump\.|A\.)1,weobtainH\(a\)\./:/ByAssumption1,weobtainH\(a\)\./;
 assert(citation.test(ink),where+' lost the citation '+ink);
 assert(!ink.includes('Letxbearbitrary')&&ink.includes('SupposethatX(x).'),
   where+' failed to elide a standalone declaration '+ink);
 assert(ink.includes('SupposethatK(a).SupposethatY(y).'),
   where+' failed to elide a nested declaration '+ink);
 assert(ink.includes('Letjbearbitrary.SupposethatF(a).'),
   where+' lost an input absent from the next assumption '+ink);
 unchanged()
}
function mode(value){
 const menu=q('#languageMode');
 menu.value=value;menu.dispatchEvent(new Event('change',{bubbles:true}))
}
await until(()=>compact(cm.innerText).includes('SupposethatF(a).'));
check(cm.innerText,'Source');
mode('notebook');
await until(()=>q('.nbHit[data-line="10"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
const paper=[...document.querySelectorAll('.nbPaper>svg>g')].map(n=>n.textContent).join('');
check(paper,'Notebook');
assert(q('.nbProofStart')&&compact(paper).includes('SupposethatX(x).'),'Notebook lost the proof heading '+paper);
mode('source');
const click=HTMLAnchorElement.prototype.click;
let file;
try{
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.tex'))file=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 q('#exportMenu').click();q('#exportLatex').click();await until(()=>file,30000)
}finally{HTMLAnchorElement.prototype.click=click}
const tex=(await file).split('\\mainmatter').at(-1).split('\\backmatter')[0];
assert(!tex.includes('be such that')&&(tex.match(/be arbitrary/g)||[]).length===1,
 'LaTeX mishandled the declarations '+tex);
assert(tex.includes('Assumption 2')&&/\\adaref\{[\d.]+\}\{Assumption 1\}/.test(tex),
 'LaTeX lost a label or citation '+tex);
assert((tex.match(/\\adastartproof\{\}/g)||[]).length===4&&
 (tex.match(/\\adaendproof\{\}/g)||[]).length===4,'LaTeX lost a proof heading or ending '+tex);
unchanged();
return {source:true,notebook:true,latex:true,numbered:true,nested:true,unrecoverable:true}
