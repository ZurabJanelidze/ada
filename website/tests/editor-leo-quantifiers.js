// Run with tools/preview_test.py against the editor or public/publication.html.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const cases=[
 ['∀(x)(∃(y)(∀(z)(∃(t)(P(x,y) ⇒ Q(z,t)))))',
  'For every x, there exists y such that for every z, there exists t such that if P(x,y), then Q(z,t).'],
 ['∀(x)(¬(∃(y)(R(x,y) ⇒ S(y))))','For every x, there does not exist y such that if R(x,y), then S(y).'],
 ['¬(∀(x)(∃(y)(P(x) ∨ Q(y))))','It is false that for every x, there exists y such that P(x) or Q(y).']
];
const source=['Theory 1 (Quantifiers).',...cases.map(([body],i)=>'Theorem 1.'+(i+1)+'. '+body+'.')].join('\n');
const raw='// @displays v1 '+JSON.stringify({enabled:true,entries:[],writer:'leo',renderAll:true})+'\n'+source;
const compact=text=>text.replace(/[\s\u200b]/g,'');
function check(text,where){
 for(const [,phrase] of cases)assert(compact(text).includes(compact(phrase)),where+' lost '+phrase+' in '+text)
}
if(location.pathname.endsWith('/publication.html')){
 const book=await adaPublicationView(raw,[]);
 check(book.blocks.filter(b=>b.kind==='paragraph').map(b=>b.runs.map(r=>r.tex??r.text??'').join('')).join('\n'),'Wiki');
 return 'Leo opening quantifiers in the wiki'
}
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const input=q('#upload'),files=new DataTransfer();
files.items.add(new File([raw],'Quantifiers.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const unchanged=()=>assert(view.state.doc.toString()===source,'Changed the underlying quantifiers');
const mode=q('#languageMode');
mode.value='source';mode.dispatchEvent(new Event('change',{bubbles:true}));
await until(()=>compact(cm.innerText).includes('Forevery'));
// Read each KaTeX expression once, without its duplicate MathML annotation.
const displayed=cm.cloneNode(true);
for(const math of displayed.querySelectorAll('.katex-mathml'))math.remove();
check(displayed.textContent,'Source');unchanged();
mode.value='notebook';mode.dispatchEvent(new Event('change',{bubbles:true}));
await until(()=>q('.nbHit[data-line="4"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
const paper=()=>[...document.querySelectorAll('.nbPaper>svg>g')].map(n=>n.textContent).join('');
check(paper(),'Notebook');unchanged();
const click=HTMLAnchorElement.prototype.click;
let file;
try{
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.tex'))file=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 q('#exportLatex').click();await until(()=>file,30000)
}finally{HTMLAnchorElement.prototype.click=click}
const tex=(await file).split('\n').filter(s=>s.startsWith('\\adastep{')).join('\n');
check(tex.replace(/\\ada(?:expr|list)\b|[{}]/g,''),'LaTeX');unchanged();
// Hit the first z on the printed page. It binds the third variable.
const glyph=[...document.querySelectorAll('.nbPaper>svg>g text')].find(n=>n.textContent==='z');
assert(glyph,'Missing the third bound variable');
glyph.scrollIntoView({block:'center'});await wait(40);
const point=glyph.getStartPositionOfChar(0).matrixTransform(glyph.getScreenCTM());
const clientX=point.x+.65,clientY=point.y-5,target=document.elementFromPoint(clientX,clientY);
for(const type of ['pointerdown','pointerup','click'])target.dispatchEvent(new PointerEvent(type,{
  clientX,clientY,button:0,buttons:type==='pointerdown'?1:0,pointerType:'mouse',
  isPrimary:true,detail:1,bubbles:true,cancelable:true
}));
await until(()=>q('.nbType')?.dataset.line==='2'&&document.activeElement===q('.nbType'));
assert(document.execCommand('insertText',false,'a'),'Cannot type into the third binder');
await until(()=>compact(paper()).includes('foreveryaz,thereexistst'));
assert(view.state.doc.toString()===source.replace('∀(z)','∀(az)'),'Edited the wrong source range');
assert(document.execCommand('delete',false),'Cannot erase the inserted letter');
await until(()=>compact(paper()).includes('foreveryz,thereexistst'));
check(paper(),'Notebook after editing');unchanged();
return {source:true,notebook:true,latex:true,editing:true}
