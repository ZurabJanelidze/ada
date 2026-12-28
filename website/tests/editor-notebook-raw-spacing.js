// Run with tools/preview_test.py. Measure the gap between actual SVG glyphs
// before and after literal ADA, independent of the font used for either word.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const manuscript=[
 'Theory 1 (Spacing).',
 '# Plain words here.',
 '# Write{{` a `}}here.',
 '# Write {{` b`}} here.',
 '# Write{{`   [R[x]]`}} here.',
 '# Write {{[Q[x]]}} here.',
 '# Write{{`c`}}here.',
 '# Write [S[x]] here.'
].join('\n');
const input=q('#upload'),dt=new DataTransfer();
dt.items.add(new File([manuscript],'Spacing.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);
q('#languageMode').value='notebook';q('#languageMode').dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="8"]')||q('.nbNotice'),20000);
assert(!q('.nbNotice'),q('.nbNotice')?.textContent);
const glyphs=Array.from(document.querySelectorAll('.nbPaper > svg > g > text'));
const gap=(a,b)=>b.getStartPositionOfChar(0).x-a.getEndPositionOfChar(a.getNumberOfChars()-1).x;
const start=glyphs.findIndex(n=>n.textContent==='Plain');
assert(start>0,'Missing control sentence');
const ordinary=gap(glyphs[start],glyphs[start+1]);
assert(ordinary>1,'Invalid control gap');
const code=glyphs.filter(n=>/Courier|monospace/.test(getComputedStyle(n).fontFamily));
assert(code.map(n=>n.textContent).join('|')==='a|b|[R[x]]|[Q[x]]|c|[S[x]]','Literal glyphs changed');
for(const n of code){
 const i=glyphs.indexOf(n),expected=n.textContent==='c'?0:ordinary;
 for(const actual of [gap(glyphs[i-1],n),gap(n,glyphs[i+1])])
   assert(Math.abs(actual-expected)<.05,'Wrong space alongside '+n.textContent+' '+actual+' vs '+expected)
}
assert(view.state.doc.toString()===manuscript,'Printing changed source spacing or delimiters');
return {runs:code.length,ordinary}
