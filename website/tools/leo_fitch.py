"""Use a single Fitch renderer for in-place and modal readings."""
from pathlib import Path


def install(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    root = Path(__file__)
    change('</head>', '<style>\n' + root.with_suffix('.css').read_text(encoding='utf-8') + '\n</style>\n</head>')
    # Preserve the precise lead consumed by Leo's input grammar. This
    # metadata is local to the editor and never changes a checker command.
    change(" const normal=(lead,tail)=>({role,phrase:lead+' '+tail});",
           """ const normal=(lead,tail)=>({role,phrase:lead+' '+tail,
   leoLead:text.endsWith(tail)?text.slice(0,text.length-tail.length).trimEnd():token});""")
    change("   step.argumentInput=true;", """   step.argumentInput=true;
   if(regulation?.leoLead)step.leoLead=regulation.leoLead;""")
    # Add ink in source coordinates. The existing projections must move
    # colour ranges together with labels, citations and component numbers.
    change('   node.append(displayWords(first+gap+last,kept,step.physical))',
           """   const words=displayWords(first+gap+last,kept,step.physical);
   outputWords.get(words).leoOffset=pos;
   node.append(words)""")
    change(' const {text,marks}=heading?source:nums.project(source.text,source.marks,parts,nums.rows[i]);',
           """ const ranges=source.ink?leoFitchMarks(source):source.marks;
 const {text,marks}=heading?source:nums.project(source.text,ranges,parts,nums.rows[i]);""")
    point = ' const spans=readerSpans(text,marks,env,marks.some(m=>/^kw\\s+notation/.test(m.cls)));'
    change(point, ' const spans=source.ink?leoFitchSpans(text,marks,env,source.ink.step):' + point.split('=', 1)[1])
    # Keep citations, labels and command boundaries identical in both views.
    change(""" sourceMarks(scope,step.index,(from,len,cls)=>{
   if(from>=0&&from+len<=raw.length)marks.push({from,to:from+len,cls})
 },raw);
 marks.push(...proofStepWords(scope,step));
 marks.push(...citationPartSites(scope,step.index));""", " leoProofSourceMarks(scope,step,marks);")
    start = 'function buildFitch(view,group,pos){'
    helpers = '\n'.join(root.with_name(name + '.js').read_text(encoding='utf-8') for name in
                        ['leo_fitch_languages', 'leo_fitch_search', 'leo_fitch_controls', 'leo_reading', 'leo_fitch_ink', 'leo_fitch', 'notebook_ink'])
    change(start, helpers + '\n' + start.replace('pos)', 'pos,range)'))
    change(' const meta=structure(view.state.doc).rows,scope=stepContext(meta,group);',
           ' const meta=structure(view.state.doc).rows,scope=group.numbered?meta:stepContext(meta,group);')
    change(" const title='Fitch proof'+(claim?", " const title=(range?.base?'Fitch subproof':'Fitch proof')+(claim?")
    change(" const proof=el('div','fitchProof'),entries=[];", """ if(leoArgumentInput())page.append(fitchLegend());
 const proof=el('div','fitchProof'),entries=[];""")
    change(" const list=group.steps,depthOf=t=>t.cmd==='qed'?0:t.visibleIn.length;",
           """ const list=group.steps,depthOf=t=>t.cmd==='qed'?0:Math.max(0,t.visibleIn.length-(range?.base||0));""")
    change('   if(omitted.has(step))continue;\n   const depth=depthOf(step);',
           """   if(range&&(at<range.from||at>=range.to)||omitted.has(step))continue;
   if(step.argumentMarker){
     if(step.argumentMarker==='close')scopes.length=Math.min(scopes.length,depthOf(step)+1);
     continue
   }
   const depth=depthOf(step);""")
    change('   entries.push({box,panel,step,at})',"""   const reading=group.numbered?{}:fitchReading(meta,scope,step);
   // A wrapped deduction keeps its own ink on each line, but one justification.
   const prior=entries.at(-1);
   const owner=step.argumentContinuation&&prior?.step.n===step.n?(prior.owner||prior):null;
   entries.push({box,panel,step,at,reading,owner})""")
    change("   const matches=lastResult?.meta[group.start]?.paragraph===group;",
           """   const matches=group.numbered?lastResult?.meta===meta:lastResult?.meta[group.start]?.paragraph===group;""")
    change("     for(const {step,result} of latest[j]?.steps||[])results.set(step.n,result)",
           """     if(group.numbered)results.set(meta[j].n,latest[j]);
     else for(const {step,result} of latest[j]?.steps||[]){
       // A continuation shares its first line's number. Its idle placeholder
       // must never replace the checker's result, including a failed check.
       if(!step.argumentContinuation&&step.argumentMarker!=='header')results.set(step.n,result)
     }""")
    change("   const verdict=latest?.[group.claim]?.verdict||editor.state.field(theoremBadges).verdicts[group.claim];",
           """   const verdict=group.argumentHead!=null?checkedArgument(group,badgeView(view.state.doc),meta):
     latest?.[group.claim]?.verdict||editor.state.field(theoremBadges).verdicts[group.claim];""")
    change("""   for(const {box,panel,step,at} of entries){
     const r=results.get(step.n);""","""   savedReading?.(results,verdict);
   for(const entry of entries){
     const {box,panel}=entry,{step,at}=entry.owner||entry;
     const r=results.get(step.n);
     fitchInterpretation(entry,r,verdict);""")
    change("     box.classList.toggle('invalid',!!r&&['miss','error'].includes(r.status)||step.cmd==='qed'&&verdict?.state==='invalid');", "")
    change("   if(!r&&verdict?.state==='confirmed')return 'Confirmed by the saved proof certificate.';",
           "   if(fitchSavedStep(step,r,verdict))return 'Confirmed by the saved proof certificate.';")
    change("       fitchReason(panel,group,scope,step,at,results,verdict)", """       if(fitchSavedStep(step,r,verdict))
         panel.append(el('strong','fitchRule','Confirmed by the saved proof certificate.'));
       else fitchReason(panel,group,scope,step,at,results,verdict)""")
    change("""   const entry=list[step.path.at(-1)-1],range=entry?num(entry)+(last&&last!==entry?' through '+num(last):''):'the preceding steps';
   explain('Subproof conclusion','Closes the subproof from '+range+' and discharges its local assumptions.')""",
           """   const start=step.path.at(-1)-1;
   const first=start>=0&&list.slice(start,at).find(s=>!s.comment&&s.stamp);
   const from=first&&num(first),to=last&&list.indexOf(last)>=start&&num(last);
   const range=from?' from '+from+(to&&to!==from?' through '+to:''):'';
   explain('Subproof conclusion','Closes the subproof'+range+' and discharges its local assumptions.')""")
    change('function fitchReason(panel,group,scope,step,at,results,verdict){',
           'function fitchReason(panel,group,scope,step,at,results,verdict,brief=false){')
    # Saved [ADA] readings carry the rule even when there is no printed trace.
    change(" }else if(r.directCitation||!trace.includes(", " }else if(r.citation||r.directCitation||!trace.includes(")
    point = " for(const k of ['uses','dependencies','proofNumbersByStep'])if(row[k])result[k]=row[k].map(ref);"
    change(point, point + "\n if(row.argumentClosure)result.argumentClosure=ref(row.argumentClosure);")
    change("status==='confirmed'?'The argument proves '+resultLabel(scope[group.claim])+'.':",
           """status==='confirmed'?
     (group.argumentHead!=null?'All deductions in this argument are confirmed.':'The argument proves '+resultLabel(scope[group.claim])+'.'):""")
    anchor = " }else if(step.cmd==='qed'){\n   const status=verdict?.state,invalid=status==='invalid';"
    change(anchor, """ }else if(r.argumentClosure){
   const source=fitchClosureSource(scope,r.argumentClosure);
   if(r.closureApplied)explain('Closure and application','Closure of '+source+' followed by application of the resulting inference.')
   else explain('Closure','Closure of '+source+'.')
 }else if(r.emptyAssumption){
   explain('Empty assumption block','Records ! without adding a premise or declaring a name. Closing the argument with a conclusion yields an inference.')
 }else if(r.emptyConclusion&&Number(kernelVersion)>=64){
   explain('Citation','Citation of the empty statement. This records a conclusion with zero components.')
 }else if(r.emptyConclusion){
   explain('Empty conclusion block','Records : without asserting any fact. When the argument discharges assumptions, its inference has no conclusions.')
 }else if(step.compound?.definition){
   explain('Local theorem-definition','Introduces a fresh formulator by a checked equality within this argument.')
 }else if(r.definitionUse){
   const {direction,formulator,source,result}=r.definitionUse;
   if(direction==='restate')explain('Citation','This statement is already established.')
   else explain((direction==='fold'?'Apply':'Expand')+' the definition of '+formulator,
     'From '+source+' we obtain '+result+'.')
 }else if(r.fromDischarge){
   explain('Subargument conclusion','Restates the result established by the preceding subargument.')
 }else if(r.reflexivity){
   explain('Reflexivity','Both sides of the equality are the same.')
 }else if(r.substitution){
   const {source,from,to,equality,reflexive,reverse,occurrence}=r.substitution;
   const ordinal=['','first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth'][occurrence];
   const which=ordinal?'the '+ordinal+' occurrence of ':occurrence?'occurrence '+occurrence+' of ':'';
   explain('Substitution', (reflexive?'By reflexivity, '+source+'. ':'')+
     'Use '+equality+(reverse?' in reverse':'')+' to substitute '+to+' for '+which+from+' in '+source+'.')
""" + anchor)
    change(" if(r.provisional)panel.append(el('div','fitchPending',",
           " if(brief)return refs.length>0;\n if(r.provisional)panel.append(el('div','fitchPending',")
    change("   if(transcript)panel.append(writtenProof(transcript,r,step.physical,step,true));",
           "   if(transcript&&!leoArgumentInput())panel.append(writtenProof(transcript,r,step.physical,step,true));")
    change(" function refresh(){\n   const current=lastResult?.rows[group.claim];",
           """ const controls=leoArgumentInput()?fitchControls(page,proof,view,group,scope,entries,range):null;
 const savedReading=controls&&fitchSavedReading(view,group,range,page,entries,refresh);
 function refresh(){""")
    change(" }\n page.refreshOrigin=()=>{", """   controls?.(results,verdict);
   if(range?.base){
     const lines=entries.map(e=>e.box.querySelector('.fitchLineStatus').dataset.state).filter(s=>s!=='note');
     const status=lines.includes('invalid')?'invalid':lines.length&&lines.every(x=>x==='confirmed')?'confirmed':'pending';
     state.textContent=status==='confirmed'?'Confirmed':status==='invalid'?'Error':'Unchecked';
     state.className='fitchStatus '+status
   }
 }
 page.refreshOrigin=()=>{""")
    change('   const badge=group.attached?proofCode(snapshot,source,index):',
           '   const badge=group.attached&&!range?.base?proofCode(snapshot,source,index):')
    change(' page.refresh=refresh;refresh();return wrapper',""" if(!entries.length||entries.every(e=>e.step.cmd==='qed'))
   proof.prepend(el('p','fitchTip','No proof steps yet.'));
 page.refresh=refresh;refresh();return wrapper""")
    change(" for(const page of editor.dom.querySelectorAll('.fitchPage'))page.refresh()",
           " for(const page of document.querySelectorAll('#editor .fitchPage, .leoFitchDialog .fitchPage'))page.refresh()")
    change('   if(update.docChanged||update.selectionSet)chosenProof=null;',
           """   if(update.docChanged)document.querySelector('.leoFitchDialog[open]')?.close();
   if(update.docChanged||update.selectionSet)chosenProof=null;""")
    return html
