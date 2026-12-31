// Exercise the display preference with the real v61 checker in a fresh profile.
const q=s=>document.querySelector(s);
const assert=(ok,reason)=>{if(!ok)throw Error(reason)};
const idle=()=>q('#stopCompute')?.disabled;
const mode=name=>{
 const picker=q('#languageMode');picker.value=name;picker.dispatchEvent(new Event('change'))
};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const source=[
 'Theory 1 (Warnings).',
 'Formulators 1.1. P(), M(,), a.',
 'Axiom 1.2. M(P(),P(a)).',
 'Theorem 1.3. [[[]]:[[]]].',
 'Proof. Assume [[]]. Conclude [[]]. QED.',
 'Argument 1.4 (Identity).',
 'Assume [[]]. Conclude [[]]. QED.'
].join('\n');
const file=new DataTransfer(),upload=q('#upload');
file.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+source],'Warnings.ada',{type:'text/plain'}));
upload.files=file.files;await upload.onchange({target:upload});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
await until(()=>view.state.doc.toString()===source);
mode('notebook');await until(()=>q('.nbHit[data-line="1"]'));
view.dispatch({selection:{anchor:0}});
q('#run').click();
const verdict=n=>q('.nbRight[data-line="'+n+'"] .nbVerdict')?.dataset.state;
const confirmed=()=>[4,6].every(n=>verdict(n)==='confirmed');
const warning=n=>q('.nbLeft[data-line="'+n+'"] .nbWarning')?.title||'';
const slotLines=[4,5,7];
const slots=/unsaturated/i, mixed=/non-uniform/i;
await until(()=>idle()&&confirmed()&&warning(3)&&warning(7),30000);
const toggle=q('#saturationWarnings'),checked=button=>button.getAttribute('aria-checked');
assert(toggle?.getAttribute('role')==='switch'&&checked(toggle)==='true','Expected warnings on by default');
const required=checked(q('#badgeSaturated')),key='ada-proof-editor-saturation-warnings';
function verify(show,notebook){
 assert(checked(toggle)===String(show),'Unexpected switch state');
 assert(checked(q('#badgeSaturated'))===required,'Changed required proof badge');
 assert(idle()&&view.state.doc.toString()===source,'Checking restarted or source changed');
 const text=q('#steps').textContent;
 assert(mixed.test(text)&&slots.test(text)===show,'Incorrect Proof output warnings');
 if(notebook){
   assert(confirmed(),'Lost theorem or argument confirmation');
   assert(mixed.test(warning(3))&&slots.test(warning(3))===show,'Incorrect mixed Notebook warning');
   for(const n of slotLines)
     assert(show?slots.test(warning(n)):!warning(n),'Incorrect Notebook warning on line '+n);
 }else{
   const title=q('#editor .uniformAlert')?.title;
   assert(mixed.test(title)&&slots.test(title)===show,'Incorrect mixed source warning');
   assert(!!q('#editor .saturationAlert')===show,'Incorrect source gutter markers');
 }
}
verify(true,true);
toggle.click();
await until(()=>!warning(7));
verify(false,true);
assert(localStorage.getItem(key)==='false','Warning preference was not saved');
mode('source');
await until(()=>q('#editor .uniformAlert'));
verify(false,false);
// Turning the alerts off leaves deliberate inspection available.
view.dispatch({selection:{anchor:view.state.doc.line(3).from}});
q('#nextUnsaturated').click();
assert(view.state.doc.lineAt(view.state.selection.main.head).number===4,'Lost explicit saturation navigation');
toggle.click();
await until(()=>q('#editor .saturationAlert'));
verify(true,false);
assert(localStorage.getItem(key)==='true','Warning preference was not restored');
mode('notebook');
await until(()=>warning(7));
verify(true,true);
return {notebook:true,source:true,output:true,mixed:true,confirmed:true,persistence:true,navigation:true};
