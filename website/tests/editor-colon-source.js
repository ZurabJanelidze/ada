// Run tools/preview_test.py against the editor in Source view.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const text=['Theory 1 (Layout).',
  '# Note: $P(x)$, where x is fixed. Native: [P[x]]:[Q[x]], then text. Forced: {{` Z `}} here.',
  '# Before this long sentence comes to its end: words that should occupy a separate line.',
  '# Long: these words are much too long to fit the space and need to stay left aligned while wrapping over several lines.',
  '# Here (inside: parentheses) and $f: A$ are ignored. [P[x]]:[Q[x]]. Label: [1.2.1]. Name: [ADA].',
  'Theorem 1.1. If one then two: P(a) and Q(a).',
  'Conclude by Theorem 1.1: P(a) and Q(a). QED.',
  'Axiom 1.2. Short: f(x,y), where x is fixed.',
  'Axiom 1.3. Before this long sentence ends: f(x, y, z) = f(y, z, x) = f(z, x, y).',
  '// Slash: one two.', '\tTabbed: one two.',
  'Theorem 1.4. If one then one.', 'Assume one.', '# Explanation: within proof.', 'Conclude one. QED.',
  'Axiom 1.5. Long: '+('f(x, y, z) = '.repeat(11))+'x.', 'Axiom 1.6. Note: this is ordinary prose.'].join('\n');
const upload=q('#upload'),dt=new DataTransfer();
dt.items.add(new File(['// @displays v1 {"enabled":true,"entries":[],"logicConvention":3}\n'+text],'test.ada',{type:'text/plain'}));
upload.files=dt.files;await upload.onchange({target:upload});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const style=document.createElement('style');style.textContent='#editor .cm-line{width:530px!important;max-width:530px!important}';document.head.append(style);
const tails=()=>all('#editor .cm-line ada-colon');
await until(()=>tails().length>=8&&tails().every(t=>t.layout));
const comments=all('#editor .cm-line').filter(l=>/^(?:#|\/\/|\t)/.test(l.textContent));
assert(comments.length===7&&comments.slice(1).every(l=>!l.querySelector('ada-colon')),'Wrapped a comment in Source');
const [inNote,native,forced]=comments[0].querySelectorAll('ada-colon');
assert(tails().length===8&&inNote?.textContent.includes('P(x)')&&!inNote.textContent.includes('where'),
  'Comment formula crossed into prose');
const [short,medium,long]=tails().slice(-3);
assert(native.textContent==='[P[x]]:[Q[x]],'&&forced.textContent==='Z','Source lost a native expression boundary');
assert(short.textContent==='f(x,y),'&&tails()[3].textContent==='P(a)'&&tails()[4].textContent==='P(a)',
 'Fitting crossed a prose or expression boundary '+tails().map(t=>t.textContent));
assert([short,medium,long].map(n=>n.layout).join()==='inline,display,wrap','Incorrect colon layout '+tails().map(n=>n.layout));
assert(getComputedStyle(medium).display==='block'&&long.clientHeight>short.clientHeight*2,'Missing separate or wrapped line');
assert(!tails().some(t=>t.textContent.includes('parentheses')),'Promoted a nested colon');
style.textContent='#editor .cm-line{width:1200px!important;max-width:1200px!important}';
await until(()=>medium.layout==='inline');
view.focus();view.dispatch({selection:{anchor:text.lastIndexOf('Short')}});
await until(()=>!tails().some(t=>t.textContent==='f(x,y),'));
assert(cm.innerText.includes('Short: f(x,y), where x is fixed.')&&view.state.doc.toString()===text,'Editing lost the original text');
return {source:true,comments:true,resize:true,editing:true,proof:true,nested:true}
