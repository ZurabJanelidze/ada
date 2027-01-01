"""Bind character profiles to the display reader after layout installation."""
from pathlib import Path


def install(html, once, *, editor=False):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    def source(name):
        return Path(__file__).with_name(name + '.js').read_text(encoding='utf-8') + '\n'

    anchor = 'function displayData(data){'
    # The instruction and article are prose between the input list and
    # the premise, even with automatic formula rendering enabled.
    change(r'const bridge=/^\s+(and\s+assume)(?=\s+we\s+are\s+given\b)/i',
           r'const bridge=/^\s+(and\s+assume(?:\s+the(?=\s+Law of Excluded Middle\b))?)\b/i')
    depth = source('depth_display')
    fingerprint = '' if editor or 'function depthDisplaySource(' in html else depth[depth.index('function depthDisplaySource('):depth.index('const depthDisplayCache')]
    change(anchor, fingerprint + source('writer_profiles') + anchor)
    change(' if([1,2,3].includes(data.logicConvention))result.logicConvention=data.logicConvention;',
           ' readWriterSettings(result,data);')
    change(" return result\n}\nfunction copyDisplays(data){",
           " return applyWriterReading(result,data)\n}\nfunction copyDisplays(data){")
    change("   g.implicit=active.displays.implicitPremises?.find(r=>r.theory===g.id);",
           "   g.implicit=writerInputs(g.id);")
    html = html.replace('active.displays.implicitPremises?.length','usesInputRules()')
    change('const all=!!active.displays.renderAll,convention=active.displays.logicConvention;',
           'const all=!!active.displays.renderAll,{logicConvention:convention,writer,uniqueExistence}=active.displays;')
    change(' const all=!!active.displays.renderAll,{logicConvention:convention,writer,uniqueExistence}=active.displays;',
           ''' const all=!!active.displays.renderAll,{logicConvention:convention,writer,uniqueExistence}=active.displays;
 const groupedConjunction=(prefix?importList().find(t=>t.alias+'.'===prefix)?.displays:active.displays)?.groupedConjunction===true;''')
    for start in ['if(!g)return all||convention?{convention,tokens:',
                  'g.env.set(key,all||chosen.size||g.implicit||convention?{convention,tokens,']:
        change(start, start.replace('{convention,', '{convention,writer,uniqueExistence,groupedConjunction,'))
    change('return {raw,marks,base:step?.from??row.line.from}',
           'return {raw,marks,base:step?.from??row.line.from,rows,i,step,ctx}')
    change('const defining=/^(?:definition|axiom|assume|assumption|suppose)$/.test(role);',
           """if(/^(?:assume|assumption|suppose)$/.test(role))return;
       const defining=/^(?:definition|introduce)$/.test(role)||role==='axiom'&&env.writer!=='leo';""")
    change("if(bare){\n         if(bare[3])", """if(bare){
         if(/^(?:Assume|Suppose)/i.test(bare[2]))return;
         if(bare[3])""")
    change("/^(?:Assume|Suppose)/i.test(bare[2])?'We define: ':'We always have: '", "'We always have: '")
    # Reading the assumption and mapping its component numbers must
    # agree about declarations that the next hypothesis makes implicit.
    change("function premiseEdits(text,marks,env,onAssumption){",
           "function premiseEdits(text,marks,env,onAssumption,step,group){")
    anchor = '   const used=occurrences(facts);'
    change(anchor, anchor + """
   if(proof&&used.size<declared.size&&names.length===declared.size&&candidates.size===declared.size&&
      (!bare||facts.some(([a,b])=>!renameHead(renameToken(clean.slice(a,b).trim()))))&&
      writerRecoverable(step,group,declared,used,env))for(const t of declared)used.add(t);""")
    anchor = 'premiseEdits(raw,marks,env,(total,kept)=>{inputs=total;hidden=total-kept})'
    change(anchor,anchor[:-1]+',target,(prefix?importedSource.get(prefix):index.rows)?.[i]?.paragraph)')
    if editor:
        change("premiseEdits(step.raw,marks,visualEnv(i,'',doc))",
               "premiseEdits(step.raw,marks,visualEnv(i,'',doc),null,step,row.paragraph)")
    # A universally quantified result can have no explicit hypothesis.
    # Reuse the premise parser's name, scope and free-occurrence analysis.
    anchor = '   function equivalence(body){'
    change(anchor,r"""   function universal(body,role){
     if(lead===env.universalFrom&&names.length===declared.size&&candidates.size===declared.size){
       const start=body+text.slice(body).match(/^\s*/)[0].length;
       const formula=clean.slice(start).trim(),seen=conclusionUses(start);
       if(text.trimEnd().endsWith('.')&&names.every(n=>seen.has(n.token))&&
          writerUniversalFormula(formula,declared)){
         add(lead,start,manuscriptWriters[env.writer].phrases[role]);
         edits.at(-1).assertionEnd=text.trimEnd().length;
         return true
       }
     }
   }
""" + anchor + """
     if(universal(body,'universal'))return;""")
    anchor = '   if(!proof&&!then){equivalence(after);return}'
    change(anchor, anchor + """
   if(!proof&&then&&env.writer==='leo'&&clean.slice(after,end).trim()==='Law of Excluded Middle'&&
      universal(claim,'lawUniversal'))return;""")
    # The premise parser has already recognised both sides. Tell the
    # colon fitter where this equivalence ends, before prose formatting.
    change("     // A pair surrounding the whole equivalence preserves shared inputs.",
           """     const assertionEnd=stop+(text[stop]==='.'?1:0);
     // A pair surrounding the whole equivalence preserves shared inputs.""")
    for intro in ("add(lead,body,standalone?intro:'')", "add(bare[3]?lead:bare[1].length,body,'We always have: ')"):
        change(intro, intro + """;
         if(edits.at(-1).words)edits.at(-1).assertionEnd=assertionEnd""")
    change('   for(const [at,to] of separators){', "   if(env.writer!=='leo')for(const [at,to] of separators){")
    # Standalone and inline {{expressions}} bypass readerSpans. The same
    # handwritten grouping rule applies to them, including inside headings.
    change('headingExpression(ada,env)', 'headingExpression(ada,literalNotation(env))')
    change('const bounds=builtIn(root)?formulaRange(',
           'const bounds=!env.preserveGrouping&&builtIn(root)?formulaRange(')
    change('if(builtIn(m)){\n       // The outer argument delimiter',
           'if(!env.preserveGrouping&&builtIn(m)){\n       // The outer argument delimiter')
    anchor = 'function readerSpans(text,marks,env,declaration=false){'
    # Install one complete reader, shared by the editor, PDF and Library.
    # Keep policy and ordering in JavaScript instead of patching its branches.
    start = html.index(anchor)
    end = html.index('function displayStop(', start)
    change(html[start:end], source('writer_implications') + source('writer_sentences') +
           source('manuscript_reading'))
    change('if(declaration&&env?.templates?.size){',"if(declaration&&env?.templates?.size&&env.writer!=='ada'){")
    change('spans=readerSpans(raw,marks,env,!!declaration);',
           '''spans=readerSpans(raw,marks,env,!!declaration,unit);
     if(parts.length)parts=parts.filter(p=>!spans.some(s=>s.writer&&s.from<=p.from&&s.to>=p.to));''')
    anchor = '     const unit=readerUnit(rows,i,step,ctx,text);'
    change(anchor, anchor + '\n     const beforeStep=value.length;')
    # Omit the separator belonging to an elided closing sentence, while
    # retaining its destination and the following sentence's own separator.
    anchor = '     // Render the legacy spelling after resolving references at their source offsets.'
    change(anchor, """     if(!rendered&&step.cmd==='assume'&&env?.writer==='leo')value=value.slice(0,beforeStep);
     if(!rendered&&step.close&&env?.writer==='leo')
       value=value.slice(0,beforeStep)+value.slice(beforeStep).trimStart();
""" + anchor)
    if editor:
        change("readerSpans(u.raw,u.marks,env,row.cmd==='notation')",
               "readerSpans(u.raw,u.marks,env,row.cmd==='notation',u)")
        change("(!active.displays.renderAll&&row.cmd==='notation')","(!active.displays.renderAll&&active.displays.writer!=='ada'&&row.cmd==='notation')")
        change(" const currentRule=()=>active.displays.implicitPremises?.find(r=>r.theory===g.id);",
               """ const inputPreset=manuscriptWriters[active.displays.writer]?.implicit;
 const currentRule=()=>writerInputs(g.id);""")
        change("box.id='fcOmitInput';box.checked=", "box.id='fcOmitInput';box.disabled=!!inputPreset;box.checked=")
        change("   omit.title='Set this for all unpinned formulators in '",
               """   omit.disabled=!!inputPreset;
   omit.title=inputPreset?'Leo omits repeated inputs in his own writing. Your input lists stay visible.':'Set this for all unpinned formulators in '""")
        change("In the <b>Formulator catalogue</b>, select a theory and switch on <b>Omit repeated inputs</b>.",
               "Leo omits repeated inputs when he writes. Your input lists stay visible. For other writers, select a theory in the <b>Formulator catalogue</b> and switch on <b>Omit repeated inputs</b>.")
        anchor = 'function languageControls(toolbar){'
        change(anchor, """function writerLiveVerdicts(rows){
 if(!editor?.state||structure(editor.state.doc).rows!==rows)return null;
 const badges=editor.state.field(theoremBadges,false);
 if(badges?.draft)return proofRecord?.doc===editor.state.doc?savedVerdicts(proofRecord.view):[];
 return badges?.verdicts||null
}
""" + anchor)
        anchor = ' const displays=copyDisplays(d.displays),cover=copyCover(d.cover);'
        change(anchor, anchor + """
 if(displays.writer==='leo'&&editor?.state&&editor.state.doc.toString()===d.source&&d.id===active.id&&active.displays.writer==='leo'){
   const rows=structure(editor.state.doc).rows;
   displays.writerProofs={source:depthDisplaySource(rows),confirmed:[...writerConfirmations(rows)]}
 }""")
    # A declaration alone on a physical line must not receive its own
    # empty Proof paragraph. Put the heading on the next visible step.
    if not editor:
        change('find(s=>s.announcement||!s.comment||rows[s.physical].cluster);',
               'find(s=>(s.announcement||!s.comment||rows[s.physical].cluster));')
    anchor = 'const first=row.proofGroup.steps.find(s=>'
    change(anchor, anchor + '''!(s.cmd==='assume'&&active.displays.writer==='leo'&&
       writerOmitDeclaration(rows,s,visualEnv(s.physical)))&&''')
    anchor = '   const first=proofRanges.has(i),row=rows[i];'
    change(anchor, anchor + '''
   if(!words.trim()&&row.steps?.length&&row.steps.every(t=>t.cmd==='assume')&&active.displays.writer==='leo')return;''')
    from writer_square import install as square
    html = square(html, once, editor=editor)
    if editor:
        from notebook_sentence import install as notebook_sentence
        html = notebook_sentence(html, once)
    from native_writer import install as native_writer
    return native_writer(html, once, editor=editor)
