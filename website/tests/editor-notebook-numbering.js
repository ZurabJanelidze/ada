// Use tools/preview_test.py with either editor. Cover the actual Notebook
// transaction filter, independent of when the paper is next typeset.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const header='Theory 1 (Local edits).\nFormulators 1.1. a, P().\n';
function proof(n,more=false){
 const number=more?8:7,stamp='[1.'+n+'.'+(more?4:3)+']';
 return ['Theorem 1.'+n+'. If P(a) then P(a).','[1.'+n+'.1] Assume P(a).',
   (more?'Conclude P(a). ':'')+'Step: ('+number+'). Conclude as in [1.'+n+'.1].',
   stamp+' Conclude as in Step ('+number+').',
   'Conclude as in '+stamp+'. QED.'].join('\n')
}
const prose='# An observation.\n',old=header+prose+proof(2)+'\n'+proof(3);
const input=q('#upload'),files=new DataTransfer();
files.items.add(new File([old],'Local.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
const raw=()=>view.state.doc.toString();
function check(expected){if(raw()!==expected)throw Error('Expected '+expected+'\nReceived '+raw())}
function write(from,to,insert){
 view.dispatch({changes:{from,to,insert},selection:{anchor:from+insert.length},userEvent:'input.notebook'})
}
check(old);
const note=raw().indexOf('observation');
write(note,note+'observation'.length,'identity');
check(old.replace('observation','identity'));
const start=raw().indexOf('Step:');
write(start,start,'Conclude P(a). ');
const shifted=header+'# An identity.\n'+proof(2,true)+'\n'+proof(3);
check(shifted);
q('#undo').click();check(old.replace('observation','identity'));
q('#redo').click();check(shifted);
// The same line is now a declaration. The numbering change must propagate
// through both proofs and their bracket references, including the far one.
write(header.length,raw().indexOf('\nTheorem'),'Axiom 1.2. P(a).');
const expanded=header+'Axiom 1.2. P(a).\n'+proof(3,true)+'\n'+proof(4);
check(expanded);
q('#undo').click();check(shifted);
return {comment:true,localSteps:true,otherProof:true,declaration:true,undo:true}
