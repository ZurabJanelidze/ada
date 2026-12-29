// Run with tools/preview_test.py. The margin marker and the paragraph
// boundary are two different deletion targets, including on touch keyboards.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const check=(ok,why)=>{if(!ok)throw Error(why)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const field=()=>q('.nbType'),focused=n=>+field()?.dataset.line===n&&field()===document.activeElement;
const hit=n=>q('.nbHit[data-line="'+n+'"]');
const mark=n=>q('.nbLeft[data-line="'+n+'"] .nbCommentMark');
const key=(key,options={})=>new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...options});
function send(event){
 field().dispatchEvent(event);
 check(event.defaultPrevented,'Unhandled '+(event.key||event.inputType))
}
function show(value){
 const mode=q('#languageMode');
 mode.value=value;mode.dispatchEvent(new Event('change'))
}
async function exercise(writer){
 // The first target follows a declaration. The second has a prose
 // neighbour so its automatic first-line indentation is also exercised.
 const lines=['Theory 1 (Margins).','Formulators 1.1. a.','# Section Relations','# Introduction.','# Another paragraph.','# Last.'];
 const upload=q('#upload'),files=new DataTransfer();
 const header='// @displays v1 '+JSON.stringify({writer,enabled:true,entries:[]})+'\n';
 files.items.add(new File([header+lines.join('\n')],'Margins'+writer+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 show('notebook');await until(()=>hit(6)&&mark(3)&&mark(5));
 function saved(stage){
   check(source()===lines.join('\n'),stage+' changed the manuscript to '+JSON.stringify(source()))
 }
 async function remove(n,event){
   hit(n).click();await until(()=>focused(n));
   const body=lines[n-1].slice(2);
   check(field().textContent===body,'Unexpected starting text');
   getSelection().collapse(field().firstChild,0);
   send(event);
   lines[n-1]=body;
   saved('First Backspace');
   await until(()=>!mark(n)&&hit(n));
   await wait(550);
   saved('After repaint');
   check(focused(n)&&field().textContent===body&&!mark(n),'Lost the paragraph after removing its marker');
   const selection=getSelection();
   check(selection.isCollapsed&&field().contains(selection.focusNode)&&selection.focusOffset===0,
     'Backspace moved the caret away from the paragraph start')
 }
 await remove(3,key('Backspace'));
 send(key('z',{ctrlKey:true}));
 lines[2]='# Section Relations';
 saved('Undo');await until(()=>mark(3)&&focused(3));
 send(key('z',{ctrlKey:true,shiftKey:true}));
 lines[2]='Section Relations';
 saved('Redo');await until(()=>!mark(3)&&focused(3));
 await remove(5,new InputEvent('beforeinput',{inputType:'deleteContentBackward',bubbles:true,cancelable:true}));
 send(key('Backspace'));
 lines.splice(3,2,lines[3]+lines[4]);
 saved('Second Backspace');
 check(focused(4)&&field().textContent==='Introduction.Another paragraph.','Join damaged the text');
 show('source')
}
await exercise('leo');
await exercise('');
return {keyboard:true,beforeinput:true,caret:true,history:true,join:true}
