// Run with tests/online_notebook_preview.py against the built editor.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode');
function show(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
async function confirm(name,lines,count){
  show('source');
  const raw=lines.join('\n'),input=q('#upload'),files=new DataTransfer();
  files.items.add(new File([raw],name+'.ada',{type:'text/plain'}));
  input.files=files.files;await input.onchange({target:input});await until(idle);
  show('notebook');
  await until(()=>q('.nbHit[data-line="4"]'),30000);
  q('#run').click();await until(idle,30000);
  await until(()=>all('.nbVerdict[data-state="confirmed"],.nbVerdict[data-state="invalid"]').length===count,20000);
  const states=all('.nbVerdict').map(n=>n.dataset.state);
  check(states.every(s=>s==='confirmed'),name+' '+states+' '+all('.nbWarning').map(n=>n.title));
  check(view.state.doc.toString()===raw,'Checking rewrote '+name);
  const printed=all('.nbPaper>svg').map(n=>n.textContent).join('').replace(/\s/g,'');
  show('ada');
  await until(()=>q('.explicitRow .explicitExpression'),30000);
  const explicit=all('.explicitRow .explicitExpression').map(n=>n.textContent);
  check(view.state.doc.toString()===raw,'Changing views rewrote '+name);
  return {printed,explicit}
}

// Mix both spellings in a single proof so a new predicate cannot pass as a synonym.
const assertions=await confirm('Assertions',[
  'Theory 1 (Assertions).',
  'Formulators 1.1. a, P(), Q().',
  'Theorem 1.2. If P(a) holds then P(a).',
  'Assume P(a). Conclude P(a) holds. QED.',
  'Theorem 1.3. If P(a), Q(a) then Q(a).',
  'Assume P(a) holds. Suppose that Q(a) holds. Conclude Q(a). QED.',
  'Theorem 1.4. If (if P(a) holds then Q(a)) then (if P(a) then Q(a)).',
  '[1.4.1] Assume (if P(a) then Q(a)). Conclude as in [1.4.1]. QED.',
  'Theorem 1.5. If a = a holds then a = a.',
  'Assume (a = a) holds. Conclude a = a. QED.',
  'Axiom 1.6. For any x, if P(x) holds then Q(x).',
  'Theorem 1.7. If P(a) holds then Q(a) holds.',
  'Assume P(a). This yields Q(a) holds by Axiom 1.6. QED.'
],5);
for(const words of ['IfP(a)holdsthenP(a)','AssumeP(a)holds','SupposethatQ(a)holds','ConcludeP(a)holds'])
  check(assertions.printed.includes(words),'Lost '+words+' in Notebook: '+assertions.printed);
check(assertions.explicit.some(s=>s.includes('[P[a]]:[P[a]]'))&&!assertions.explicit.some(s=>/holds/i.test(s)),
  'Optional prose changed the explicit expression: '+assertions.explicit);

// An explicitly declared postfix formulator and a named predicate remain distinct.
const literal=await confirm('Literal',[
  'Theory 1 (Literal).',
  'Formulators 1.1. a, Holds(), () holds.',
  'Theorem 1.2. If a holds then a holds.',
  'Assume a holds. Conclude a holds. QED.',
  'Theorem 1.3. If Holds(a) then Holds(a).',
  'Assume Holds(a). Conclude Holds(a). QED.'
],2);
for(const form of ['[[a] holds]','[Holds[a]]'])
  check(literal.explicit.some(s=>s.includes(form)),'Lost declared '+form+' in '+literal.explicit);
return {confirmed:7,notebook:true,explicit:true,sourcePreserved:true};
