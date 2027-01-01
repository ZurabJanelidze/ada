"""Add the editable page view to the interactive editors, after PDF styling."""
from pathlib import Path
from notebook_mapping import mapping_patch
from notebook_paper import paper_patch
from notebook_native import native_patch
from editor_xy import apply_xy
from editor_infer_with import infer_with


def proof_margin_icons(html, once):
    # The "missing" verdict alone includes malformed statements. A parsed
    # target survives even if the supplied proof failed, and it remains a
    # question about the proof. Share that distinction across both margins.
    anchor = "function sourceStatus(row,i,meta){\n const status="
    html = once(html, anchor, anchor.replace('const status=', 'let status='))
    anchor = " const uniformity=uniformLine(row,i,meta);"
    html = once(html, anchor, """ if(proofClaim(meta[i])&&/^(?:error|miss|open|preview|dependent)/.test(status)){
   const parsed=!row.assertionError&&(row.targetValue||row.value||row.pending||row.provisional);
   status+=parsed?' proofPending':' statementProblem'
 }
""" + anchor)
    anchor = "class LineNo extends GutterMarker{"
    html = once(html, anchor, """function sourceProofIcon(marker,box){
 const pending=marker.status.includes('proofPending')&&!marker.warning&&marker.uniformity?.index!==marker.index-1;
 const b=button('',pending?'circle-help':'triangle-alert',e=>{
   e.preventDefault();e.stopPropagation();inspectCheck(marker.index)
 },'proofWarning claimIcon'+(pending?' pending':'')+(marker.fold?' besideFold':''));
 b.title=(pending?'Awaiting proof confirmation':'Check this statement')+' · Show line '+marker.n+' in proof output';
 b.setAttribute('aria-label',b.title);
 b.onmousedown=e=>{e.preventDefault();e.stopPropagation()};
 box.append(b)
}
""" + anchor)
    anchor = "  }else if(this.status.includes('unproved')||this.status.includes('invalidClaim')||this.status.includes('dependent')){"
    html = once(html, anchor, """    if(!this.phase&&!this.fitch&&/proofPending|statementProblem/.test(this.status))sourceProofIcon(this,box)
  }else if(/proofPending|statementProblem/.test(this.status)){
    sourceProofIcon(this,box)
""" + anchor)
    # The detailed transcript ends at the first edited line. Losing its
    # tail does not tell us whether the proof itself changed. Keep a link
    # with no known end until the next transcript replaces the projection.
    anchor = """   if(!tr.docChanged||!current.length)return current;
   const cut=transactionCut(tr);
   if(cut>=current.length)return current;
   const kept=current.slice(0,cut);
   for(const [i,through] of outputView.links)if(i<cut&&through>=cut)
     kept[i]=outputView.steps[i].data.kind==='proof'?'open':'error unproved';
   return kept"""
    html = once(html, anchor, """   if(!current.length||!tr.docChanged&&!tr.effects.some(e=>e.is(proofVerdicts)||e.is(draftUpdate)))return current;
   const cut=tr.docChanged?transactionCut(tr):Infinity;
   let kept=cut<current.length?current.slice(0,cut):current;
   for(const [i,through] of outputView.links)if(i<kept.length&&through>=cut){
     const old=current[i],proof=outputView.steps[i].data.kind==='proof';
     const status=proof?'open':tr.state.field(theoremBadges).verdicts[i]?.state==='confirmed'?
       'ok':'error unproved proofPending';
     if((old?.status||old)===status)continue;
     if(kept===current)kept=current.slice();
     kept[i]=old?.uniformity||old?.warning?{...old,status}:status
   }
   return kept""")
    anchor = "     const interim=r.kind==='proof'"
    html = once(html, anchor, """     if(proofClaim(after?.[i])){
       view.links.set(i,Infinity);
       projectClaimOutput(i,after[i]);
       continue
     }
""" + anchor)
    anchor = "function clearProof(reason,cut=Infinity,after=null){"
    html = once(html, anchor, """// Show only the retained statement and its current display verdict.
// The discarded proof steps cannot be copied, exported or used as evidence.
function projectClaimOutput(i,line){
 const slot=outputView.steps[i],r=slot.data;
 const confirmed=editor.state.field(theoremBadges).verdicts[i]?.state==='confirmed';
 if(slot.projected===confirmed)return;
 const targetValue=r.targetValue||r.value;
 const data={kind:r.kind,status:'partial',targetValue,iff:r.iff,trace:'',
   formulatorClashes:r.formulatorClashes,uniformity:r.uniformity,saturation:r.saturation};
 const display=confirmed?{...data,status:'ok',value:targetValue}:
   {...data,status:'error',pending:true,message:'The supporting proof has changed.'};
 const el=proofStep(i,display,line,null);
 slot.el.replaceWith(el);
 outputView.steps[i]={data,el,projected:confirmed}
}
""" + anchor)
    anchor = "   if(update.docChanged) {\n    edited(update)"
    html = once(html, anchor, """   if(!update.docChanged&&update.transactions.some(t=>t.effects.some(e=>e.is(proofVerdicts)||e.is(draftUpdate)))){
     for(const [i,through] of outputView.links)if(through===Infinity)
       projectClaimOutput(i,structure(update.state.doc).rows[i])
   }
""" + anchor)
    # A proof can be restored without running a checker. Keep the prefix
    # visible but let the summary follow the verdicts on leaving the draft.
    anchor = " if(!loading&&!old&&outputView.steps.length)return;"
    html = once(html, anchor, """ const partial=!loading&&!old&&outputView.steps.length;
 if(partial&&![...outputView.links.values()].includes(Infinity))return;""")
    anchor = " if(!running&&!queued)summary(n===total&&total?'good':'dirty',msg);"
    html = once(html, anchor, anchor + "\n if(partial)return;")
    anchor = " if(reason==='Edited')summary('dirty',"
    html = once(html, anchor, """ if(reason==='Edited'&&editor.state.field(theoremBadges).draft)
   summary('dirty','Editing proof · Showing previous results');
 else""" + anchor)
    return html


def notebook_editor(html, once, online=False):
    html = proof_margin_icons(html, once)
    for anchor in ('function commitInput(){', 'function save(select=false,removed=null){'):
        html = once(html, anchor, anchor + '\n notebook?.flushTyping();')
    html = paper_patch(mapping_patch(html, once), once)
    html = native_patch(html, once)
    # Use the source inspector's scoped translation and copy controls. The
    # Notebook owns its caret and focus, even while a preview is running.
    html = once(html, """function showExpression(){
 const state=editor.state,pos=state.selection.main.head;""", """function showExpression(position,reading){
 const state=editor.state,pos=Number.isInteger(position)?position:state.selection.main.head;""")
    anchor = "dialog.addEventListener('close',()=>{if(!dialog.open)editor.focus()},{once:true});"
    html = once(html, anchor, "if(!reading)" + anchor)
    # Show the same labels and part numbers the author was editing above
    # the translated expression. The preview itself still uses the manuscript.
    html = once(html, "const source=heading||step?.raw||line.text.trim();",
                """let source=heading||step?.raw||line.text.trim();
 if(reading&&!heading){
   const start=step?step.from-line.from:0;
   source=step?reading.text.slice(reading.offset(start),reading.offset(start+step.raw.length)):reading.text.trim()
 }""")
    html = once(html, "const checked=lastResult?.rows[i]||outputView.steps[i]?.data;",
                """const checked=reading?
   (lastResult?.meta&&sameCheck(lastResult.meta,structure(state.doc).rows)?lastResult.rows[i]:null):
   lastResult?.rows[i]||outputView.steps[i]?.data;""")
    html = once(html, "r?.message||'Finish the expression to see its translation.'",
                "proofStepMessage(structure(state.doc).rows,r?.message)||'Finish the expression to see its translation.'")
    # The first double quote in a comment should open immediately, even
    # when what comes next is punctuation or the rest of a pasted ellipsis.
    html = once(html, 'if(!after&&!before)continue;', """if(!after&&!before&&hit[0]!=='"')continue;""")
    path = Path(__file__)
    anchor = 'const exportMathCommands=new Set(['
    html = once(html, anchor, path.with_name('notebook_tex.js').read_text(encoding='utf-8') + '\n' + anchor)
    html = once(html, 'return docMaps.get(tr.newDoc)||structure(tr.newDoc,false,',
                'return docMaps.get(tr.newDoc)||nbLocalStructure(tr)||structure(tr.newDoc,false,')
    html = once(html, "history(),extractedStatement",
                "history({joinToEvent:joinManuscriptHistory}),extractedStatement")
    html = once(html, "tr.isUserEvent('input.notebook')&&!tr.isUserEvent('input.notebook.paste')",
                "nbInput(tr)&&!tr.isUserEvent('input.notebook.paste')")
    html = once(html, "$('#undo').onclick=()=>{undo(editor);editor.focus()};$('#redo').onclick=()=>{redo(editor);editor.focus()};",
                "$('#undo').onclick=()=>nbHistoryControl(false);$('#redo').onclick=()=>nbHistoryControl(true);")
    html = once(html, '       verdicts=savedVerdicts(editProofView(tr.newDoc,rows))',
                """       if(nbHistoryStates.has(tr))
         return {verdicts,decorations:current.decorations.map(tr.changes)};
       verdicts=savedVerdicts(editProofView(tr.newDoc,rows))""")
    html = once(html, """function transactionCut(tr){
 if(metadataOnly(tr))return Infinity;
 return firstChange(structure(tr.startState.doc).rows,changedStructure(tr).rows)
}""", """const transactionCuts=new WeakMap();
function transactionCut(tr){
 if(!transactionCuts.has(tr))transactionCuts.set(tr,metadataOnly(tr)?Infinity:
   firstChange(structure(tr.startState.doc).rows,changedStructure(tr).rows));
 return transactionCuts.get(tr)
}""")
    # Keep interactive typing off the synchronous proof-planning path,
    # including small notebooks. Explicit checks and pastes stay immediate.
    html = once(html, "return update?.state.doc.lines>=120&&update.transactions.some(tr=>",
                "return update&&(update.state.doc.lines>=120||leoArgumentInput())&&update.transactions.some(tr=>")
    html = once(html, "base&&!running&&!queued&&after.length>=120&&(onPaper||",
                "base&&!running&&!queued&&(onPaper||after.length>=120&&")
    html = once(html, "},onPaper?240:100);", "},onPaper?460:100);")
    html = once(html, "},notebookTyping(update)?300:110)", "},notebookTyping(update)?520:110)")
    html = once(html, "autoTimer=setTimeout(checkAfterEdit,180);",
                "autoTimer=setTimeout(checkAfterEdit,notebookTyping(update)?540:180);")
    css = path.with_suffix('.css').read_text(encoding='utf-8')
    js = '\n'.join(p.read_text(encoding='utf-8') for p in
                   (path.with_name('notebook_input.js'), path.with_name('notebook_structure.js'), path.with_name('notebook_raw.js'),
                    path.with_name('notebook_text.js'), path.with_name('notebook_typing.js'),
                    path.with_name('notebook_modes.js'), path.with_name('notebook_latex.js'),
                    path.with_name('notebook_caret.js'), path.with_name('notebook_selection.js'),
                    path.with_name('notebook_completions.js'),
                    path.with_name('notebook_suggestions.js'), path.with_name('notebook_draft.js'), path.with_suffix('.js')))
    anchor = " const node=el('span','fitchSentence'),raw=step.raw,marks=[];"
    html = once(html, anchor, anchor + '\n node.onclick=e=>fitchReference(e,node,scope,step);')
    # Use the same proof-local destinations on paper and while typing.
    anchor = 'const hit=marked.find(e=>e.stamp===tag.num);'
    html = once(html, anchor, 'const hit=marked.find(e=>e.stamp===tag.num)||(notebook&&localStepEntry(scope,k,tag.num));')
    anchor = '     if(r.mark?.num&&r.stamp&&'
    html = once(html, anchor, """     if(notebook)for(const site of visibleStepSites(scope,k,raw))
       if(!out.some(p=>p.from<site.to&&site.from<p.to))add(site.from,site.to,targetOf(scope,site.target));
""" + anchor)
    # An excerpt uses the same equation expansion and paragraph renderer as
    # the printed book, but can draw from the rows of an imported theory.
    anchor = 'const displays=latexDisplays(pdfEquations),rows='
    html = once(html, anchor, anchor + 'notebook?.previewRows??')
    anchor = "function statement(row,i,text,stop='.'){\n   const env=visualEnv(i);"
    html = once(html, anchor, anchor.replace('visualEnv(i)', "visualEnv(i,notebook?.prefix||'')"))
    # Compose only the visible sentences. Keep the original rows intact for
    # resolving references, scope, numbering and the proof checker.
    # Print always uses the abridged view, even during a temporary reveal
    # or an active edit in Notebook. A reference preview supplies its own rows.
    anchor = 'const displays=latexDisplays(pdfEquations),rows=notebook?.previewRows??displays.index?.rows??structure(editor.state.doc).rows;'
    html = once(html, anchor, anchor + """
 const omissions=notebook?notebook.omissions:observationOmissions(rows,false);""")
    # Reuse the exporter's cover escaping, math and paragraph handling on
    # every keystroke without walking the manuscript or building its index.
    html = once(html, 'function latexDisplays(pdfEquations=null){',
                'function latexDisplays(pdfEquations=null,coverOnly=false){')
    html = once(html, 'const index=hasVisuals()?visualCatalogue():null;',
                'const index=!coverOnly&&hasVisuals()?visualCatalogue():null;')
    html = once(html, anchor, anchor.replace('latexDisplays(pdfEquations),rows=',
                'latexDisplays(pdfEquations,notebook?.coverOnly),rows=notebook?.coverOnly?[]:'))
    start = html.index(' // The title follows project renames.')
    end = html.index(r" lines.push('\\mainmatter');", start)
    front = html[start:end]
    verified = ' const verified=lastResult&&sameCheck(lastResult.meta,rows)?lastResult.rows:null;'
    front_body = once(front, verified + '\n', '')
    front_body = once(front_body, 'const imports=importList()', 'const imports=notebook?.coverOnly?[]:importList()')
    html = once(html, front, """ function writeCover(lines){
""" + front_body + """   return {cover,title,metadata}
 }
 const {cover,title,metadata}=writeCover(lines);
""" + verified + '\n')
    anchor = ' // Leave ordinary words in text mode, with math runs'
    html = once(html, anchor, """ if(notebook?.coverOnly){
   const lines=[''];
   return {...writeCover(lines),lines,pdfEquations,needed:new Set(),generated,plates:[]}
 }
""" + anchor)
    # Native Full LaTeX and Live PDF substitute TeX in emitRow before
    # writeManuscriptRow runs. Skip a hidden proof before either renderer.
    anchor = ' function emitRow(row,i){'
    html = once(html, anchor, anchor + '\n   if(omitted(row,i))return;')
    # Keep citations legible without making links to missing destinations.
    anchor = " function link(r,text,part=''){"
    html = once(html, anchor, anchor + '\n   if(!notebook&&omissions.hidden.has(r))return text;')
    html = once(html, 'const forms=latexFormulators(rows,displays);',
                'const forms=latexFormulators(rows,displays,omissions?.hidden);')
    html = once(html, 'function latexFormulators(rows,displays){',
                'function latexFormulators(rows,displays,hidden){')
    html = once(html, 'if(d.group===g)add(g,d,d.i,rows[d.i].stamp);',
                'if(d.group===g&&!hidden?.has(rows[d.i]))add(g,d,d.i,rows[d.i].stamp);')
    html = once(html, '   if(!external.size)break;\n   const g=catalogue.at(i),scope=external.get(g);',
                '   if(!external.size)break;\n   if(hidden?.has(row))continue;\n   const g=catalogue.at(i),scope=external.get(g);')
    html = once(html, '     const text=renameUnit(rows,i,step,ctx)?.text;',
                '     if(hidden?.has(step))continue;\n     const text=renameUnit(rows,i,step,ctx)?.text;')
    html = once(html, '   if(!target||target.n==null)return null;',
                '   if(!target||target.n==null||omissions?.hidden.has(target))return null;')
    anchor = ' function paragraph(row,i){'
    html = once(html, anchor, ''' function omitted(row,i){
   return omissions?.hidden.has(row)&&notebook?.editing!==i
 }
''' + anchor)
    html = once(html, """       const source=importedSource.get(e.prefix)?.[e.index];
       const description=source?citationBody(source).s:'';""",
                "       const description=importedStatement(importedSource.get(e.prefix),e.index);")
    # Inline proofs share a physical line with their statement. The ranges
    # refer to saved text, before expanding names and margin addresses.
    html = once(html, '   const source=readableProofStep(rows,i);', '''
   const hideProof=omissions?.proofs.has(i)&&notebook?.editing!==i;
   const spans=hideProof&&omissions.get(i);
   const source=spans?observationStatementText(row.line.text,spans):readableProofStep(rows,i);''')
    # Keep an inferred statement while suppressing its generated reason.
    html = once(html, "if(body&&!body.includes('[')){", "if(!hideProof&&body&&!body.includes('[')){")
    anchor = '     const offset=step.from-row.line.from;'
    html = once(html, anchor, anchor + '''
     if(omitted(step,i)){at=offset+step.raw.length;continue}''')
    # If a proof starts on an omitted line, move the italic "Proof." to
    # its first remaining sentence, including a closing QED on its own.
    html = once(html, 'const first=row.proofGroup.steps.find(s=>s.announcement||!s.comment||rows[s.physical].cluster);',
                '''const first=row.proofGroup.steps.find(s=>!omitted(s,s.physical)&&
       (s.announcement||!s.comment||rows[s.physical].cluster));''')
    anchor = 'function writeManuscriptRow(row,i){'
    html = once(html, anchor, anchor + r"""
   if(notebook?.previewRows){
     const step=notebook.previewStep;
     let text;
     if(step){
       const ctx=stepContext(rows,row.paragraph),unit=readerUnit(rows,i,step,ctx);
       const refs=links(ctx,step.index,step.raw);
       const from=step.mark&&!step.raw.slice(0,step.mark.from).trim()?step.mark.to:0;
       text=unit?visible(unit,visualEnv(i,notebook.prefix),false,from,refs):plainLinked(step.raw,refs)
     }else{
       const body=citationBody(row).s;
       text=statement(row,i,body||row.line.text,body&&!row.waiting?'.':'')
     }
     lines.push('\\adastep{0}{'+text.trim()+'}');
     return
   }
   if(notebook&&nbProofDraft(row.line.text)){
     const text=row.line.text.trim(),opener=text.match(nbOpener)[0];
     const label=usesSquares(row)?proofOpening(row):'\\textit{'+plain(opener.trim())+'} ';
     lines.push('\\adaproofstep{1.5}{'+label+commentText(text.slice(opener.length),i)+'}');
     return
   }
   // A comment between a heading and its first step is still prose.
   if(notebook&&/^ *#/.test(row.line.text)&&!row.cluster&&row.paragraph&&
      nbBodyField(rows[row.paragraph.start-1])&&i<nbFirstProofRow(row.paragraph)){
     commentLine(nbCommentBody(row.line.text),i);
     return
   }""")
    # Bracketed declarations expose the same formulator patterns in the
    # visual catalogue before checking as they do after checking.
    anchor = "     if(r.cmd==='notation'&&u?.text.trim())for(const d of renameNotation(u.text))add(d.token);"
    html = once(html, anchor, r'''     if(r.cmd==='notation'&&u?.text.trim()){
       const declarations=renameNotation(u.text);
       for(const d of declarations)add(d.token);
       if(!declarations.length&&/^\s*(?:\[(?:[^\[\]]|\[\])+\]\s*)+$/.test(u.text)){
         for(const m of u.text.matchAll(/\[((?:[^\[\]]|\[\])+)\]/g))add(renameToken(m[1]))
       }
     }''')
    for module in ('expression_model', 'expression_target', 'expression_graph', 'expression_tree'):
        js += '\n' + path.with_name(module + '.js').read_text(encoding='utf-8')
    css += '\n' + path.with_name('expression_tree.css').read_text(encoding='utf-8')
    js += '\n' + path.with_name('reference_preview.js').read_text(encoding='utf-8')
    css += '\n' + path.with_name('reference_preview.css').read_text(encoding='utf-8')
    if online:
        js += '\n' + path.with_name('notebook_online.js').read_text(encoding='utf-8')
        css += '\n' + path.with_name('notebook_online.css').read_text(encoding='utf-8')
    html = once(html, '</head>', '<style data-editor-only>\n' + css + '</style>\n</head>')
    html = once(html, 'const languageChoices=[', js + '\nconst languageChoices=[')
    html = once(html, "function setTitle(title){", """function setTitle(title){
 if(notebook&&!notebook.writing)notebook.refresh(300);""")
    html = once(html, " updateProofNavigation(view);", """ updateProofNavigation(view);
 if(languageMode==='notebook')notebook?.updateMargins(baseline);""")
    html = once(html, "$('#closeOutput').onclick=()=>chooseView('source');",
                "$('#closeOutput').onclick=()=>languageMode==='notebook'?output.close():chooseView('source');")
    return infer_with(apply_xy(html, once), once)
