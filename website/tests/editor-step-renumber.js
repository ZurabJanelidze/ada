// Run with tools/preview_test.py. Exercise the underlying CodeMirror
// transactions shared by the Source view and Notebook's paragraph writer.
const q=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&q('#stopCompute')?.disabled&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const node=q('.cm-content'),view=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
q('#languageMode').value='source';q('#languageMode').dispatchEvent(new Event('change'));
const head='Theory 1 (Local steps).\nTheorem 1.1. For any a, if a then a.\n';
const first='[1.1.1] Assume a. ';
const rest=n=>'[1.1.'+n+'] Then a. Conclude as in [1.1.'+n+']. Conclude as in [1.1.1]#1. QED.';
const tail='\n# Literal [1.1.2].\nTheorem 1.2. For any a, if a then a.\n'+(first+rest(2)).replaceAll('[1.1.','[1.2.');
const initial=head+first+rest(2)+tail;
const input=q('#upload'),files=new DataTransfer();
files.items.add(new File([initial],'Local steps.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(()=>q('#stopCompute').disabled);
function check(expected){
 assert(source()===expected,'Expected '+expected+' but found '+source())
}
function checkVisible(number){
 const text=node.innerText.replace(/\s+/g,'');
 assert(text.includes('(Conclusion'+number+')Thena.ConcludeasinConclusion'+number+'.'),
   'The visible target and reference must both be Conclusion '+number+' in '+text)
}
check(initial);
checkVisible('1');
const start=head.length+first.length;
function replace(from,to,insert,userEvent){
 view.dispatch({changes:{from,to,insert},selection:{anchor:from+insert.length},userEvent})
}
function write(value,at=start){
 view.dispatch({selection:{anchor:at}});
 for(const c of value){
   const p=view.state.selection.main.head;
   replace(p,p,c,'input.type');
   assert(!source().includes('[?'),'A surviving target was lost during typing '+source())
 }
}
function removeInserted(n){
 replace(start,source().indexOf(rest(n),start),'','delete.forward');
 check(initial)
}
write('Then a. ');
check(head+first+'Then a. '+rest(3)+tail);
checkVisible('1');
removeInserted(3);
write('Step 1.1. Assume a. Then a. We have shown that if a then a. ');
check(head+first+'[1.1.2] Assume a. Then a. We have shown that if a then a. '+rest(5)+tail);
checkVisible('1');
removeInserted(5);
// The unmarked assumption has private address 2. Typing Assumption 2
// must pick address 3. Neither unmarked closing line advances Conclusion.
const closes='We have shown that if a then a. We have shown that if a then (if a then a). ';
const nested='Assume a. [1.1.3] Assume a. [1.1.4] Then a. ';
replace(start,start,nested+closes,'input.paste');
check(head+first+nested+closes+rest(7)+tail);
write('Conclude as in Assumption 2. ',start+nested.length);
check(head+first+nested+'Conclude as in [1.1.3]. '+closes+rest(8)+tail);
const visible=node.innerText.replace(/\s+/g,'');
assert(visible.includes('Assumea.(Assumption2)Assumea.(Conclusion1)Thena.ConcludeasinAssumption2.'),
 'The inserted unmarked assumption changed the visible reference '+visible);
checkVisible('2');
removeInserted(8);
checkVisible('1');
const qed=source().indexOf('QED.');
write('Conclude as in Conclusion 1. ',qed);
check(initial.slice(0,qed)+'Conclude as in [1.1.2]. '+initial.slice(qed));
replace(qed,source().indexOf('QED.'),'','delete.forward');
check(initial);
const copied='[1.2.2] Then a. Conclude as in [1.2.2].\n';
const after=head+first+copied.replaceAll('[1.2.2]','[1.1.2]')+rest(4)+tail;
replace(start,start,copied,'input.paste');
check(after);checkVisible('2');
q('#undo').click();check(initial);checkVisible('1');
q('#redo').click();check(after);checkVisible('2');
q('#undo').click();check(initial);
replace(start,start+'[1.1.2] Then a. '.length,'','delete.forward');
assert(source().includes('Conclude as in [?1.1.2].')&&source().endsWith(tail),
 'A deleted target was silently reassigned '+source());
q('#undo').click();check(initial);
const shared='[1.1.2] Then a.\n[1.1.3] Then b.\nConclude as in [1.1.2]. Conclude as in [1.1.3]. QED.';
replace(start,source().indexOf(tail),'\n'+shared,'input.paste');
replace(start+1,start+1,'# ','input.type');
assert(source().includes('Conclude as in [?1.1.2]. Conclude as in [1.1.2].'),
 'Commenting out a target reassigned its citation to the next step '+source());
return {typed:true,subproof:true,mixedRoles:true,copied:true,undo:true,deleted:true,commented:true,secondProof:true};
