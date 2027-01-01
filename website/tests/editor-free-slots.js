// Check a complete proof across kernels with and without free slots.
// The first result is the rule used by both the explicit and implicit steps.
const get=id=>document.getElementById(id),find=s=>document.querySelector(s);
const idle=()=>get('stopCompute').disabled;
await until(()=>get('proofKernel')&&find('.cm-content')&&idle());
const picker=get('proofKernel');
if(picker.value!=='65')throw Error('Wrong default '+picker.value);
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const sample=['Theory 1 (Specialisation).',
'Theorem 1.1 (disjunction elimination). If we are given (X(x) or Y(y) implies Z(z)) then (X(x) implies Z(z)), (Y(y) implies Z(z)).',
'Assume we are given ((X(x) or Y(y)) implies Z(z)). Assume X(x). Assume we are given (X(x) implies R(u)), (Y(y) implies R(u)). Then R(u). We have shown X(x) or Y(y). Then Z(z). We have shown that X(x) implies Z(z). Similarly, Y(y) implies Z(z). Conclude (X(x) implies Z(z)) and (Y(y) implies Z(z)). QED.',
'Theorem 1.2 (de Morgan 2). If we are given (X(x) or Y(y)) is false then X(x) is false and Y(y) is false.',
'Assume we are given (X(x) or Y(y)) is false. Conclude by Theorem 1.1 with false for Z(): X(x) is false and Y(y) is false. QED.',
'Theorem 1.3 (inferred). If we are given (X(x) or Y(y)) is false then X(x) is false and Y(y) is false.',
'Assume we are given (X(x) or Y(y)) is false. Conclude by Theorem 1.1: X(x) is false and Y(y) is false. QED.'].join('\n');
const input=get('upload'),files=new DataTransfer();
files.items.add(new File([sample],'Specialisation.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});
await until(()=>idle()&&find('.proofBadge'));
const result=[];
for(const v of ['65','64','63','62','61','60','59','58','57','55','65']){
 if(picker.value!==v){picker.value=v;picker.dispatchEvent(new Event('change',{bubbles:true}))}
 if(picker.value!==v||!get('about').textContent.includes('ADA '+v))throw Error('Wrong version');
 get('run').click();await until(idle,60000);
 const states=[...document.querySelectorAll('#editor .proofBadge')].map(x=>x.dataset.state);
 const expected=v!=='55'?'confirmed,confirmed,confirmed':'confirmed,invalid,invalid';
 if(states.join()!==expected)throw Error('Wrong result in v'+v+' '+states.join());
 result.push([v,...states])
}
// Principles 1.12 uses a rule where z comes before the three predicates.
// Recheck both proofs in Notebook with that declaration order.
const ordered=sample.replace('If we are given','For any x, y, z, X(), Y(), Z(), if')
 .replace('Assume we are given','Let x, y, z, X(), Y(), Z() be such that');
const cm=find('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
view.dispatch({changes:{from:0,to:view.state.doc.length,insert:ordered}});
const mode=get('languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>idle()&&find('.nbVerdict'),20000);
get('run').click();await until(idle,60000);
await until(()=>document.querySelectorAll('.nbVerdict[data-state="confirmed"],.nbVerdict[data-state="invalid"]').length===3,20000);
const states=[...document.querySelectorAll('.nbVerdict')].map(b=>b.dataset.state);
const warnings=[...document.querySelectorAll('.nbWarning')].map(n=>n.title);
if(states.join()!=='confirmed,confirmed,confirmed'||warnings.length)
 throw Error('Interior z in v65 (rule, named, inferred) '+states.join()+' '+warnings.join(' '));
if(view.state.doc.toString()!==ordered)throw Error('Checking changed the written proofs');
result.push(['65-interior',...states]);
get('proofOptions').click();
return result
