// Run with tools/preview_test.py. Use CodeMirror's normal transaction
// annotations for typing and its actual key bindings for completion.
const q=s=>document.querySelector(s);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const set=(s,v)=>{const n=q(s);n.value=v;n.dispatchEvent(new Event('change',{bubbles:true}))};
set('#languageMode','source');
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const header='Theory 1 (Source).\nFormulators 1.1. P(), a.\nTheorem 1.2. If P(a) then P(a).\n';
const settings={enabled:true,writer:'leo',templateSyntax:'latex',entries:[]};
const files=new DataTransfer(),upload=q('#upload');
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+header+'Proof.'],'Source.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
function check(expected){
 const {doc,selection}=view.state;
 const text=doc.toString(),at=selection.main.head;
 const marked=text.slice(0,at)+'|'+text.slice(at);
 assert(marked===header+expected,'Expected '+expected+', got '+marked.slice(header.length))
}
assert(view.state.doc.toString()===header+'Proof.','Loading existing text added a closer');
function reset(marked){
 const anchor=header.length+marked.indexOf('|'),insert=header+marked.replace('|','');
 view.dispatch({changes:{from:0,to:view.state.doc.length,insert},selection:{anchor:anchor},userEvent:'input.paste'});
 view.focus();check(marked)
}
function type(s){
 for(const c of s){
   const from=view.state.selection.main.head;
   view.dispatch({changes:{from,insert:c},selection:{anchor:from+1},userEvent:'input.type'})
 }
}
function finish(key=' '){
 const e=new KeyboardEvent('keydown',{key,code:key===' '?'Space':key,keyCode:key===' '?32:13,bubbles:true,cancelable:true});
 if(cm.dispatchEvent(e)&&key===' ')type(' ')
}
for(const alias of [true,false]){
 reset('|');
 type(alias?'\\proof':'Proof.');if(alias)finish();
 check('Proof. |QED.');
 type('Assume P(a).');
 check('Proof. Assume P(a).| QED.');
 type(alias?' \\qed':' QED.');if(alias)finish();
 check('Proof. Assume P(a). QED.\n|');
 type('Afterwards.');
 check('Proof. Assume P(a). QED.\nAfterwards.|');
 reset('Proof. Assume P(a). |Next paragraph. QED.');
 type(alias?'\\qed':'QED.');if(alias)finish('Enter');
 check('Proof. Assume P(a). QED.\n|Next paragraph.');
 reset('Proof. Assume P(a).\n| More text.\nThen P(a). QED.\n# Kept.');
 type(alias?'\\qed':'QED.');if(alias)finish();
 check('Proof. Assume P(a).\nQED.\n|More text.\nThen P(a).\n# Kept.');
 reset('Proof. \\subproof Assume P(a).\n| QED.');
 type(alias?'\\qed':'QED.');if(alias)finish();
 check('Proof. \\subproof Assume P(a).\n\\qed'+(alias?' ':'')+'| QED.')
}
reset('|');type('\\proof');finish('Enter');check('Proof. |QED.');
reset('|Assume P(a).');type('Proof.');check('Proof. |Assume P(a). QED.');
reset('Proof. \\+ Assume P(a). | QED.');type('QED.');check('Proof. \\+ Assume P(a). \\qed| QED.');
reset('Proof. Assume P(a). |\nQED.\n# Next.');type('QED.');check('Proof. Assume P(a). QED.\n|\n# Next.');
reset('Proof. Assume P(a). |Notes QED.');type('QED.');check('Proof. Assume P(a). QED.\n|Notes');
reset('# |');type('Proof.');check('# Proof.|');
reset('Proof. Assume (|). QED.');type('QED.');check('Proof. Assume (QED.|). QED.');
reset('Proof. Assume $P(a) |$. QED.');type('\\qed');finish();check('Proof. Assume $P(a) \\qed |$. QED.');
reset('Proof. Assume P(a).\n|');type('Proof.');check('Proof. Assume P(a).\nProof.|');
reset('|');
q('#displaySettings').click();set('#dsLogicConvention','');q('#dsApply').click();await until(()=>!q('#dialog').open);
view.focus();type('Proof.');
assert(!view.state.doc.toString().includes('QED.'),'Another writer received Leo’s paired commands');
return {commands:true,literals:true,carryTail:true,protected:true,nested:true,leoOnly:true}
