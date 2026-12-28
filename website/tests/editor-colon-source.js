// Run tools/preview_test.py against the editor in Source view.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const text=['Theory 1 (Layout).',
  '# Short: one two.',
  '# Before this long sentence comes to its end: words that should occupy a separate line.',
  '# Long: these words are much too long to fit the space and need to stay left aligned while wrapping over several lines.',
  '# Here (inside: parentheses) and $f: A$ are ignored.',
  'Theorem 1.1. If one then two: one and two and three.',
  'Conclude by Theorem 1.1: one and two. QED.'].join('\n');
const upload=q('#upload'),dt=new DataTransfer();
dt.items.add(new File(['// @displays v1 {"enabled":true,"entries":[],"logicConvention":3}\n'+text],'test.ada',{type:'text/plain'}));
upload.files=dt.files;await upload.onchange({target:upload});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const style=document.createElement('style');style.textContent='#editor .cm-line{width:530px!important;max-width:530px!important}';document.head.append(style);
const tails=()=>all('#editor .cm-line ada-colon');
await until(()=>tails().length===5&&tails().every(t=>t.layout));
const [short,medium,long]=tails();
assert([short,medium,long].map(n=>n.layout).join()==='inline,display,wrap','Incorrect colon layout '+tails().map(n=>n.layout));
assert(getComputedStyle(medium).display==='block'&&long.clientHeight>short.clientHeight*2,'Missing separate or wrapped line');
assert(!tails().some(t=>t.textContent.includes('parentheses')),'Promoted a nested colon');
style.textContent='#editor .cm-line{width:1200px!important;max-width:1200px!important}';
await until(()=>medium.layout==='inline');
view.focus();view.dispatch({selection:{anchor:text.indexOf('Short')}});
await until(()=>!tails().some(t=>t.textContent==='one two.'));
assert(cm.innerText.includes('Short: one two.')&&view.state.doc.toString()===text,'Editing lost the original text');
return {source:true,resize:true,editing:true,proof:true,nested:true}
