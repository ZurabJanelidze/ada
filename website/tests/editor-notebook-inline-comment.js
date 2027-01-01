// Render the Learning [ADA] comment in Notebook and compare actual baselines.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const upload=q('#upload'),dt=new DataTransfer();
const first='Giving the variable a fresh name and changing the occurrences bound by this quantifier accordingly leaves the inference unchanged. In particular, ';
const lead='This is a short example. The next few words leave very little room here for the ';
const lines=['Theory 1 (Lines).',
 '# '+first+'{{∀(t)(Kate feeds t)}} and {{∀(x)(Kate feeds x)}} express the same statement.',
 '# '+first+'{{∀(t)(Kate feeds t)}} and {{(t) ↦ (Kate feeds t)}} end.',
 '# '+first+'{{∀(t)(Kate feeds t)}} and {{(t) ↦ (Kate & feeds t)}} end.',
 '# '+lead+'$f(x)+g(x)+h(x)+i(x)+j(x)$ in this line.',
 '# The expression {{'+('Kate feeds t '.repeat(13)).trim()+'}} ends here.',
 '# Before {{Kate feeds\u200at}}.\u200a\u2003\u2003{{Kate feeds t}}',
 '# This is an explicit display. $$f(x)+g(x)$$ Next.',
 '## Subsection (Pointwise Implication and Equivalence):',
 '# In Theorem 1.23 we already left the cat arbitrary. Let us now leave the three properties arbitrary as well. We write {{X(t)}}, {{Y(t)}} and {{Z(t)}} in place of “{{t}} is a cat”, “{{t}} meows at Kate” and “Kate feeds {{t}}”, respectively.',
 '# Compare {{¬(Kate feeds Dan)}}, {{¬(P(x))}}, {{¬(∃(x)(¬(R(x))))}} and {{∀(x)(R(x))}}.',
 'Formulators 1.1. P(), Q(), a.',
 'Theorem 1.2. For any x, P(x) ⇒ (Q(x) ⇒ (P(x) ⇒ (Q(x) ⇒ (P(x) ⇒ (Q(x) ⇒ (P(x) ⇒ Q(x))))))).'];
const settings={writer:'leo',enabled:true,entries:[],renderAll:true,logicConvention:3};
dt.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+lines.join('\n')],'Wrap.ada',{type:'text/plain'}));
upload.files=dt.files;await upload.onchange({target:upload});await until(idle);
q('#languageMode').value='notebook';q('#languageMode').dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="13"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.textContent);
const paragraphs=[...document.querySelectorAll('.nbPaper > svg > g')];
const byLine=p=>{
 const rows=new Map();
 for(const t of p.querySelectorAll('text')){
   const y=t.getAttribute('y');
   rows.set(y,(rows.get(y)||'')+t.textContent.replace(/\s/g,''))
 }
 return [...rows.values()]
};
const comments=paragraphs.filter(p=>p.textContent.startsWith('Giving')).map(byLine);
assert(comments.length===3,'Incomplete set of rendered comments');
for(const [i,expr] of ['∀x(Katefeedsx)','(t)↦(Katefeedst)','(t)↦(Kate&feedst)'].entries()){
 const rows=comments[i];
 assert(rows.some(r=>r.includes('∀t(Katefeedst)'))&&rows.some(r=>r.includes(expr)),
   'Split inline expression '+rows.join(' / '))
}
const rowsFor=prefix=>byLine(paragraphs.find(p=>p.textContent.startsWith(prefix)));
const notation=rowsFor('Compare').join('');
assert(notation==='Compare¬(KatefeedsDan),¬P(x),¬∃x¬R(x)and∀x(R(x)).','Inconsistent comment scopes '+notation);
const inline=rowsFor('Thisisashort');
assert(inline.some(row=>row.includes('j(x)inthisline.')),'Centered inline math '+inline);
const wide=rowsFor('Theexpression');
assert(wide.length>1&&wide.join('').includes('Katefeedst'.repeat(13)),'Lost long formula '+wide);
const soft=rowsFor('Before');
assert(soft.join('/')==='BeforeKatefeeds/t./Katefeedst','Changed manual breaks '+soft);
const explicit=rowsFor('Thisisanexplicit');
assert(explicit.join('/')==='Thisisanexplicitdisplay./f(x)+g(x)/Next.','Lost explicit display '+explicit);
const quoted=paragraphs.find(p=>p.textContent.startsWith('InTheorem'));
const last=byLine(quoted);
assert(last.some(r=>r.includes('“Katefeedst”,respectively.')),'Orphaned variable '+last);
const variable=[...quoted.querySelectorAll('text')].findLast(n=>n.textContent==='t');
assert(variable.getAttribute('font-style')==='italic'&&!variable.previousElementSibling.hasAttribute('font-style'),
 'Changed the prose or variable font');
const theorem=rowsFor('Theorem');
assert(theorem.length===2&&theorem[0].endsWith('holds:')&&theorem[1].startsWith('ifP(x)'),
 'Lost Leo’s display '+theorem);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
assert(view.state.doc.toString()===lines.join('\n'),'Layout changed manuscript');
return {short:comments.length,long:wide.length,inline:true,soft:true,display:true,leo:true}
