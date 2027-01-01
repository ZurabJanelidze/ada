// Run with tools/preview_test.py against the editor. The actual highlight,
// clipboard, and replacement must agree in both directions across paragraphs.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=['Theory 1 (Reading).','# Alpha beta.','# Gamma delta.','# First last.','# Final sentence.'];
const raw=lines.join('\n'),source=()=>view.state.doc.toString();
const displays={writer:'leo',enabled:true,entries:[],renderAll:true};
const upload=q('#upload'),transfer=new DataTransfer();
transfer.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+raw],'Selections.ada',{type:'text/plain'}));
upload.files=transfer.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const input=()=>q('.nbType'),hit=i=>q('.nbHit[data-line="'+i+'"]');
await until(()=>hit(5)||q('.nbNotice'),30000);
assert(hit(5),q('.nbNotice')?.textContent);
hit(2).scrollIntoView({block:'center'});await wait(60);
function pos(word,index=0){
 const node=all('.nbPaper>svg>g text').find(n=>n.textContent===word);
 assert(node,'Missing word '+word);
 const point=node.getStartPositionOfChar(index).matrixTransform(node.getScreenCTM());
 return {clientX:point.x+.5,clientY:point.y-5}
}
function pointer(name,where,shiftKey=false){
 const target=document.elementFromPoint(where.clientX,where.clientY);
 target.dispatchEvent(new PointerEvent(name,{...where,shiftKey,button:0,buttons:name==='pointerup'?0:1,
   pointerType:'mouse',isPrimary:true,bubbles:true,cancelable:true}))
 return target
}
function drag(a,b){
 let target=pointer('pointerdown',a);
 pointer('pointermove',b);
 const last=pointer('pointerup',b);
 // Native release sends a click to the nearest common ancestor. Synthetic
 // PointerEvents alone omit it when the drag spans separate paragraphs.
 while(!target.contains(last))target=target.parentElement;
 target.dispatchEvent(new PointerEvent('click',{...b,detail:1,button:0,buttons:0,
   pointerType:'mouse',isPrimary:true,bubbles:true,cancelable:true}))
}
function key(key,shiftKey=false){
 input().dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey,cancelable:true,bubbles:true}))
}
function copy(type='copy'){
 const clipboardData=new DataTransfer();
 const handled=!input().dispatchEvent(new ClipboardEvent(type,{clipboardData,cancelable:true,bubbles:true}));
 assert(handled,'Missing handler for '+type);
 return clipboardData.getData('text/plain')
}
for(const forward of [true,false]){
 const a=pos('beta.'),b=pos('last.',2);
 drag(forward?a:b,forward?b:a);
 await wait(60);
 assert(all('.nbSelection').length===3,'Incomplete highlight '+all('.nbSelection').length);
 assert(copy()==='beta.\nGamma delta.\nFirst la','Incorrect drag selection '+JSON.stringify(copy()));
 assert(source()===raw,'Selection changed the manuscript')
}
key('ArrowLeft');
assert(input().textContent==='Alpha beta.'&&getSelection().focusOffset===6,'Wrong collapsed position');
key('ArrowDown',true);
assert(copy().startsWith('beta.\n'),'Shift+Down did not cross the line');
key('End',true);
assert(copy()==='beta.\nGamma delta.','Wrong keyboard range '+JSON.stringify(copy()));
key('ArrowRight',true);key('ArrowRight',true);
assert(copy()==='beta.\nGamma delta.\nF','Wrong extension '+JSON.stringify(copy()));
key('ArrowLeft',true);key('ArrowLeft',true);
assert(copy()==='beta.\nGamma delta.','Wrong contraction '+JSON.stringify(copy()));
assert(document.execCommand('insertText',false,'replaced.'),'Could not type over range');
const replaced=[lines[0],'# Alpha replaced.',lines[3],lines[4]].join('\n');
assert(source()===replaced,'Replacement affected unrelated text '+source());
await until(()=>!hit(5)&&all('.nbPaper>svg>g').some(g=>g.textContent.startsWith('Alphareplaced.')));
const a=pos('last.'),b=pos('sentence.');
drag(a,b);
assert(copy('cut')==='last.\nFinal ','Cut copied the wrong text');
assert(source()===[lines[0],'# Alpha replaced.','# First sentence.'].join('\n'),'Incorrect cut '+source());
return {drag:true,reverse:true,shift:true,copy:true,typing:true,cut:true}

