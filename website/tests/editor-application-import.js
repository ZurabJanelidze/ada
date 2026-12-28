// Local Step numbers can be literal text in a third-party manuscript.
// Keep the original target when inserting before the step or changing a title.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString();
const assert=(ok,message)=>{if(!ok)throw Error(message+'\n'+raw())};
function example(n,separator,local){
 return ['Theory 1 (Applications).','Formulators 1.1. a, P(), Q().','Axiom 1.2. P(a).',
   'Axiom 1.3 (First and second). For any x, if P(x) then Q(x).','Theorem 1.4. Q(a).',
   (n===2?'Conclude P(a). ':'')+'[1.4.'+n+'] Conclude as in First and second.'+separator+'Then Q(a) by application of Step '+n+'.',
   'We prove '+local+'. Let x be such that P(x). Then Q(x) by application of the First and second.',
   'Next, Then Q(a) by application of '+local+'. QED.'].join('\n')
}
for(const separator of [' ','\n']){
 const input=q('#upload'),data=new DataTransfer(),original=example(1,separator,'Local result');
 data.items.add(new File([original],'Raw.ada',{type:'text/plain'}));
 input.files=data.files;await input.onchange({target:input});await until(idle);
 assert(original===raw(),'Changed imported wording');
 view.focus();
 view.dispatch({changes:{from:raw().indexOf('[1.4.1]'),insert:'Conclude P(a). '},userEvent:'input.paste'});
 assert(raw()===example(2,separator,'Local result'),'Did not keep the target');
 const from=raw().indexOf('Local result');
 view.dispatch({changes:{from,to:from+'Local result'.length,insert:'Local inference'},userEvent:'input.type'});
 assert(raw()===example(2,separator,'Local inference'),'Did not rename the target');
 q('#run').click();await until(idle,30000);
 await until(()=>q('#editor .proofBadge[data-state="confirmed"]')||q('#editor .proofBadge[data-state="invalid"]'),10000);
 const hints=all('.proofHints').map(n=>n.textContent).join(' ');
 assert(q('#editor .proofBadge[data-state="confirmed"]')&&['Conclusion 2','Axiom 1.3','Local inference'].every(s=>hints.includes(s)),'Invalid hints '+hints);
}
return {literalNumbers:true,renamed:true,compoundTitle:true,confirmed:true};
