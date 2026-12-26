// Run with tools/preview_test.py against either interactive editor.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>q('#exportNativeTex')&&q('#stopCompute').disabled,45000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const marker=s=>'// @latex '+JSON.stringify(s);
function load(text){view.dispatch({changes:{from:0,to:view.state.doc.length,insert:text}})}
const xy='\\xymatrix@C=3em{A \\ar[r]^f \\ar[d]_g & B \\ar[d]^h \\\\ C \\ar[r]_k & D}';
const macro='% Notation\n\\newcommand{\\category}[1]{%\n  \\mathbf{#1}}\n\n% Operator\n\\DeclareMathOperator{\\adatrace}{Tr}';
const custom='\\begin{equation}\n\\category{C} = \\category{D}\n\\end{equation}';
const mixed=['Theory 1 (Arrows).','Formulators 1.1. a.',marker(macro),'\t\\usepackage{mathrsfs}',
 'Axiom 1.2. a.',marker(custom),'\t'+xy,'\t$\\category{E}$','\tA plain sentence with 50% & dollars.',
 'Theorem 1.3. a.','Conclude a. QED.'].join('\n');
const open=()=>{
 q('#exportNativeTex').click();
 const source=q('#nativeTexSource');
 assert(q('#dialog').open&&source&&!source.readOnly,'Missing editable preview');
 return source
};
let download;
const original=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){download=fetch(this.href).then(r=>r.text())};
try{
 load(mixed);
 const generated=open(),text=generated.value;
 assert(!download,'Automatic native download');
 const start=text.indexOf('\\begin{document}');
 assert(start>0&&text.includes('\\ADAmanuscript'),'Missing branded book');
 for(const p of [macro,'\\usepackage{mathrsfs}','\\usepackage[all,cmtip]{xy}'])
   assert(text.indexOf(p)>0&&text.indexOf(p)<start,'Missing preamble item '+p);
 assert(text.indexOf('Axiom 1.2.')>start&&text.indexOf(custom)>text.indexOf('Axiom 1.2.')&&
   text.indexOf(xy)>text.indexOf(custom)&&text.indexOf('Theorem 1.3.')>text.indexOf(xy),'TeX lost or out of order '+text.slice(-850));
 assert(text.includes('$\\category{E}$')&&text.includes('50\\% \\& dollars.'),'Native math or ordinary escaping failed');
 generated.value+='\n% Preview edit';
 q('#downloadNativeTex').click();assert((await download)===generated.value,'Download ignored preview edits');
 q('#close').click();
 assert(view.state.doc.toString()===mixed,'Export changed manuscript');
 download=null;q('#exportLatex').click();
 const ordinary=await download;
 assert(ordinary&&!ordinary.includes(macro)&&!ordinary.includes(custom)&&!ordinary.includes('$\\category{E}$'),'Native text leaked into safe LaTeX');
 const source='% Document\n\\documentclass{article}\n\\usepackage[all]{xy}\n\\begin{document}\n\\[\n'+xy+'\n\\]\n\\end{document}\n';
 load(marker(source));
 assert(open().value===source,'Standalone document did not round-trip');
 return {native:true,xy:true,editable:true,standalone:true,ordinary:true}
}finally{HTMLAnchorElement.prototype.click=original}
