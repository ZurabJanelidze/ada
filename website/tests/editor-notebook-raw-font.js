// Run with tools/preview_test.py. Check actual printed glyph positions,
// including a formula beside prose, a proof, and a partial expression.
const q=s=>document.querySelector(s),id=name=>document.getElementById(name);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>id('languageMode')&&id('stopCompute').disabled,30000);
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw='[R[a][b]]:[R[b][a]]',label='[1.4.1]';
const manuscript=[
 'Theory 1 (Arrows).',
 'Formulators 1.1. a, b, R(,).',
 '# I write {{'+raw+'}} here. I also write {{X[][]}} and {{X[a]}}.',
 '# In [ADA] use [1.4.1]#1, and $[0,1]$ or \\(Y[a]\\).',
 '\t{{'+raw+'}}.',
 'Axiom 1.2. '+raw+'.',
 'Theorem 1.3. '+raw+'.',
 raw+'. QED.',
 'Theorem 1.4. For any x, if R(a,x) then R(a,x).',
 label+' Let x be such that R(a,x). Conclude as in '+label+'#2. QED.',
 '# Incomplete {{[R[a]}}.'
].join('\n');
const u=id('upload'),dt=new DataTransfer(),displays={enabled:true,entries:[],renderAll:true,showPartNumbers:true,templateSyntax:'latex'};
dt.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+manuscript],'Raw.ada',{type:'text/plain'}));
u.files=dt.files;await u.onchange({target:u});await until(()=>id('stopCompute').disabled);
id('languageMode').value='notebook';id('languageMode').dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="5"]')||q('.nbNotice'),20000);
assert(!q('.nbNotice'),'Notebook layout error '+q('.nbNotice')?.innerText);
const glyphs=()=>Array.from(document.querySelectorAll('.nbPaper > svg > g text'));
const code=()=>glyphs().filter(n=>/Courier|monospace/.test(getComputedStyle(n).fontFamily));
const expected=[raw,'X[][]','X[a]',raw,raw,raw,raw,'[R[a]'];
const actual=code().map(n=>n.textContent);
assert(JSON.stringify(actual)===JSON.stringify(expected),'Unexpected literal runs '+JSON.stringify(actual));
const printed=glyphs().map(n=>n.textContent).join('').replace(/\s+/g,'');
assert(printed.split(label).length===2&&printed.includes(label+'#1'),'Literal prose label was altered');
assert(printed.includes('(Assumption1)Let')&&printed.includes('ConcludeasinAssumption1#2.'),'Missing local proof labels '+printed);
assert(glyphs().some(n=>n.textContent==='[0,1]'&&n.getAttribute('font-family')==='KaTeX_Main'),'TeX brackets were restyled');
for(const node of code()){
 const size=Number(node.getAttribute('font-size'));
 for(let i=1;i<node.getNumberOfChars();i++){
   const advance=node.getStartPositionOfChar(i).x-node.getStartPositionOfChar(i-1).x;
   assert(Math.abs(advance-size*.6)<.04,'Uneven spacing in '+node.textContent+' at '+i)
 }
}
assert(view.state.doc.toString()===manuscript,'The display altered the manuscript');
q('.nbHit[data-line="3"]').click();
await until(()=>q('.nbType'));
const box=q('.nbType');
assert(box.textContent.includes('{{'+raw+'}}'),'Editing lost the original bracket spelling');
const start=box.textContent.indexOf(raw);
getSelection().setBaseAndExtent(box.firstChild,start,box.firstChild,start+raw.length);
assert(document.execCommand('insertText',false,'[Wi[i]]:[W[i]]'),'Could not replace a marked expression');
await until(()=>code().some(n=>n.textContent==='[Wi[i]]:[W[i]]'));
assert(view.state.doc.toString()===manuscript.replace(raw,'[Wi[i]]:[W[i]]'),'The edit changed neighbouring prose');
return {rawRuns:actual.length,monospaced:true,proofLabels:true,tex:true,editing:true}
