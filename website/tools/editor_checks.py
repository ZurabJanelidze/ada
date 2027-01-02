"""Live proof checks for the hosted editor. Keep publication checking separate."""
from pathlib import Path

from build_reader import once


def proof_navigation(html):
    """Add navigation only to the two interactive editors."""
    path = Path(__file__).with_name('editor_navigation')
    def bundle(*names):
        return '\n'.join(path.with_name(name).read_text(encoding='utf-8') for name in names)
    style = bundle('editor_navigation.css', 'editor_toolbar.css', 'editor_languages.css', 'editor_reference.css', 'performance_monitor.css',
                   'latex_highlight.css', 'latex_view.css')
    code = bundle('editor_navigation.js', 'editor_axioms.js', 'editor_languages.js',
                  'commands_manuscript.js', 'commands_proof.js', 'commands_math.js', 'commands_legacy.js',
                  'editor_reference.js', 'performance_monitor.js', 'editor_toolbar.js',
                  'latex_highlight.js', 'latex_preview.js', 'latex_view.js')
    # Count only this tab's activity, including the initial workspace load.
    meters = bundle('performance_history.js', 'performance_work.js', 'performance_traffic.js')
    html = once(html, '</head>', '<script data-editor-only>\n' + meters + '\n</script>\n</head>')
    html = once(html, 'return {symbols, expand};', 'return {symbols, expand, styles, accents};')
    html = once(html, 'function chooseView(mode){', "function chooseView(mode){\n if(mode==='source'&&languageMode!=='source')setLanguage('source');")
    # Use the catalogue's exact pin filter in the reference and Notebook.
    # Until its theorem-definition is confirmed, a reservation stays unpinned.
    start = html.index('   pinned=new Map(g.all);', html.index('function openCatalogue('))
    stop = html.index('   // Reserve the future declaration', start)
    unpinned = '   unpinned=new Map(index.unpinned(g));\n'
    check = once(html[start:stop], unpinned, '')
    html = once(html, html[start:stop], '   pinned=referencePins(index,g);\n' + unpinned)
    code += '\nfunction referencePins(index,g=index.list[0]){\n   let pinned;\n' + check + '   return pinned\n}\n'
    html = once(html, ' if(visualCatalogueUpdate)visualCatalogueUpdate()',
                ' commandReference?.changed();\n if(visualCatalogueUpdate)visualCatalogueUpdate()')
    html = once(html, '   if(update.docChanged||update.selectionSet)chosenProof=null;', '''   commandReference?.changed(update);
   if(update.docChanged){
     languageCache=null;
     if(languageMode!=='source'&&languageMode!=='notebook')queueMicrotask(()=>setLanguage('source'))
   }
   if(languageMode==='notebook')notebookUpdate(update);
   if(update.selectionSet&&!update.docChanged&&running)cancelOtherAutoCheck(update.state);
   if(update.docChanged||update.selectionSet)chosenProof=null;''')
    html = once(html, 'fitchPanels,clusterPreviews,', 'fitchPanels,clusterPreviews,axiomPreviews,')
    html = once(html, '</head>', '<style data-editor-only>\n' + style + '</style>\n</head>')
    marker = '      </button>\n      <div class="grow"></div>\n      <button id="exportPDF"'
    html = once(html, marker, '''      </button>
      <div id="proofNavigation" role="group" aria-label="Proof navigation">
        <button type="button" disabled id="prevUnproved" data-icon="chevron-down" title="Previous unchecked or unproved result"></button>
        <button type="button" disabled id="nextUnproved" data-icon="chevron-down" title="Next unchecked or unproved result"></button>
      </div>
      <div class="grow"></div>
      <button id="exportPDF"''')
    marker = 'function setProofView(view,baseline=true){'
    html = once(html, "icon(flag?'square':'play')", "icon(flag?'square':'list-checks')")
    return once(html, marker, code + '\n' + marker + '\n updateProofNavigation(view);')


def single_proof(html):
    path = Path(__file__).with_name('editor_single')
    style = path.with_suffix('.css').read_text(encoding='utf-8')
    html = once(html, '</head>', '<style data-editor-only>\n' + style + '</style>\n</head>')
    marker = '  <button id="autoRecheck"'
    html = once(html, marker, '''  <button id="checkAfterSearch" role="switch" aria-checked="true" aria-label="Check after search"
    title="Check generated proof text after search. Turn off to insert unchecked text and use Confirm later.">
    <span class="switch"></span><span>Check <span>after </span>search</span></button>
''' + marker)
    html = once(html, "function busy(flag){", "function busy(flag){\n $('#checkAfterSearch').disabled=flag;")
    marker = "const limit=$('#limit'),insertToggle=$('#insertSteps');"
    html = once(html, marker, marker + """
const afterSearchToggle=$('#checkAfterSearch');
store.checkAfterSearch=store.checkAfterSearch!==false;
function showCheckChoice(){
 afterSearchToggle.setAttribute('aria-checked',String(store.checkAfterSearch))
}
showCheckChoice();
afterSearchToggle.onclick=()=>{
 if(afterSearchToggle.disabled)return;
 store.checkAfterSearch=!store.checkAfterSearch;
 showCheckChoice();save();
 blink(store.checkAfterSearch?'Generated proof text will be checked automatically.':
   'Generated proof text will stay unchecked until you use Confirm or recheck it.')
};""")
    # The compact derivation and its written version must each succeed on
    # strict evidence. A provisional draft pass cannot help with insertion.
    marker = "        cache.batch_partial=data.get('batchPartial',False)"
    html = once(html, marker, marker + "\n        cache.strict_insertion=data.get('strictInsertion',False)")
    marker = "            budget.strict_only=getattr(self,'batch_partial',False)"
    html = once(html, marker, marker + " or getattr(self,'strict_insertion',False)")
    marker = "   task.proofTotal=message.proofGroups.length;"
    html = once(html, marker, """   if(!task.discovery&&(task.proposal?.compact||task.plan||
       task.batch?.writing&&!task.batch.targets[task.batch.index]?.naming))startWrittenClock(task);
""" + marker)
    html = once(html, 'Start the proof on the next line or click <b>Proof Missing</b>.',
                'Choose <b>Find proof</b> to search with the selected engine, or use <b>+</b> to write your own proof. '
                'Choose <b>Confirm</b> to check a written proof. The arrow beside it opens or folds the proof.')
    html = once(html, 'The badge reads Proof Missing, Proof Invalid or Confirmed.',
                'Choose Confirm to check the written proof. A valid proof is labelled Confirmed.')
    html = once(html, 'The badge shows Proof Missing, Proof Invalid or Confirmed. Click to fold or expand the proof.',
                'Use «Find proof» for a missing proof or «Confirm» to check a written one. '
                'Select the arrow or the «Confirmed» badge to fold or expand the proof.')
    start = html.index('class TheoremBadge extends WidgetType{')
    end = html.index('function theoremBadgeSet(', start)
    html = html[:start] + path.with_suffix('.js').read_text(encoding='utf-8') + html[end:]
    html = once(html, ' const items=[];\n for(let i=0;i<rows.length;i++){\n   const r=rows[i];\n   if(!r.proofBadge)continue;',
                ''' const attached=new Map();
 for(const u of view?.layout.units||[])if(u.body.length)attached.set(u.claim,u);
 const items=[];
 for(let i=0;i<rows.length;i++){
   const r=rows[i];
   if(!r.proofBadge&&!(attached.has(i)&&proofClaim(r)))continue;
   const written=attached.has(i)?!wholeRequest(view.layout,attached.get(i)):
     !!r.proofGroup||inlineProofStart(rows,i)>=0;''')
    html = once(html, 'state,verdict?.message||\'\',body,collapsed);',
                '''state,verdict?.message||'',body,collapsed,written,r.cmd==='introduce');''')
    marker = 'EditorState.transactionFilter.of(formatHeadings),'
    html = once(html, marker, marker+'EditorState.transactionFilter.of(completeEasyCommand),')
    html = once(html, ' queueProofRefresh(update);\n trackRequests(update,after);',
                ''' if(theoremPunctuation(update,after))return;
 queueProofRefresh(update);
 trackRequests(update,after);''')
    # Detaching an existing paragraph would otherwise renumber all later
    # statements and references before the edit handler sees the keystroke.
    html = once(html, ' tr=finishExtractedStatement(tr);', """ if(removedTheoremStop(tr.startState.doc,tr.newDoc,tr.changes)!=null||
    periodDraft?.draft===tr.startState.doc&&periodDraft.original.eq(tr.newDoc))return tr;
 tr=finishExtractedStatement(tr);""")
    html = once(html, 'function restoreProofs(){', 'function restoreProofs(){\n periodDraft=null;')
    html = once(html, 'function dispatchCheck(){', '''function dispatchCheck(){
 if(forceRequest?.single){
   const {single}=forceRequest;forceRequest=false;queued=false;
   runOneProof(single);return
 }''')
    html = once(html, 'function proposedPayload(task){', '''function proposedPayload(task){
 if(task.single)return oneProofPayload(task);''')
    html = once(html, "compact?'Checking the written proof…':'Looking for a proof of '+",
                "compact?'Checking the written proof…':(running.single?.naming?'Proving ':'Looking for a proof of ')+")
    # Import failure clears the worker cache. A retry needs a new context
    # lookup and the complete progress metadata, even for identical source.
    html = once(html, ' if(!m.rows){received=null;return}', ''' if(!m.rows){
   if(m.importError&&sent?.id===m.id)sent=null;
   received=null;return
 }''')
    # Adjusting a single search must not turn it into a manuscript check.
    marker = ' if(running?.batch||forceRequest?.batch)return;'
    html = once(html, marker, marker + """
 const single=running?.single||forceRequest?.single;
 if(single){
   const seconds=oneProofSeconds(single.automatic);
   if(!seconds||single.naming||running?.proposal?.compact||single.seconds===seconds)return;
   single.seconds=seconds;single.priorMillis=0;
   if(running){
     forceRequest={single};queued=true;
     boot();busy(true);
     summary('waiting','Preparing proof search…');
     proofLens.tick('Preparing search','')
   }
   return
 }""")
    # A computed argument often ends with QED itself, so no restatement
    # needs to be removed before converting it into a written paragraph.
    html = once(html, r""" if(!/^(?:Theorem|Conclude)\s/i.test(steps.at(-1)))return null;
 const commands=steps.slice(0,-1);""",
                r""" const argument=attach&&opensArgument(steps[0])&&/^QED\b/i.test(steps.at(-1));
 if(!argument&&!/^(?:Theorem|Conclude)\s/i.test(steps.at(-1)))return null;
 const commands=argument?steps:steps.slice(0,-1);""")
    html = once(html, ' return checkPayload(task,false,plan)\n}\n// Keep actual edit positions',
                ' return checkPayload(task,false,transcriptionPlan(task,plan))\n}\n// Keep actual edit positions')
    html = once(html, '   task.proofTotal=message.proofGroups.length;',
                '''   if(task.single)scopeOneProof(task,message);
   // A partial check may recheck waiting descendants. Other unchecked
   // proofs in the prefix still need their own confirmation.
   if(task.prefixEdits&&(task.single?.pending||task.prefixEdits.size>1)){
     const last=task.layout.units[Math.max(...task.prefixEdits)].claim;
     message.deferProofLines=searchScope(task.layout,last,currentProofView(),task.prefixEdits).deferProofLines
   }
   scopeFocusedCheck(task,message,plan);
   task.proofTotal=message.proofGroups.length;''')
    html = once(html, ' const valid=store.auto&&store.seconds&&m.rows?.[i]?.verdict?.state',
                ''' const enabled=store.auto||done.single&&!done.single.automatic;
 const manual=done.single?.find&&!done.single.automatic&&!done.single.naming;
 const expand=manual||store.insertSteps;
 const valid=enabled&&(store.seconds||done.single?.naming)&&m.rows?.[i]?.verdict?.state''')
    html = once(html, ''' if(!valid||compact&&!store.insertSteps){
   if(compact&&store.auto&&store.seconds)return acceptProposal(compact.done,compact.m,false);''',
                ''' if(!valid||compact&&!expand){
   if(compact&&manual){
     if(!compact.exact&&!m.importError&&writeFoundProof(compact.done,compact.m,true))return;
     return failedTranscription()
   }
   if(compact&&enabled&&store.seconds)return acceptProposal(compact.done,compact.m,false);
   if(done.single)return failedOneProof(m.importError||(done.teamTimedOut?
      'Time limit reached ('+limitText(done.single.seconds)+'). No step was added.':m.rows?.[i]?.verdict?.message));''')
    marker = ' running={...done,id:++seq,manual:false,plan,original:m,prior:done.meta,meta:plan.meta,explicit};'
    html = once(html, marker, ''' if(!store.checkAfterSearch&&!done.fullCheck&&deferExpansion(done,m,plan,explicit))return true;
''' + marker)
    html = once(html, '   finishResult(original.done,original.m);return',
                '''   if(done.single)return failedOneProof('The manuscript changed during proof search.');
   finishResult(original.done,original.m);return''')
    html = once(html, '   sent=null;received=null;\n   if(done.proposal)',
                '''   sent=null;received=null;
   if(done.single){
     if(done.single.restarted)return failedOneProof('The verification context expired. Please check this proof again.');
     runOneProof({...done.single,restarted:true});return
   }
   if(done.proposal)''')
    # Filling an ellipsis edits the draft before finishResult reaches
    # localSave. Keep the just-checked base so only the changed conclusions
    # and their dependents need checking again.
    fill_edit = " editor.dispatch({changes:edits,userEvent:'input.subproof',annotations:Transaction.time.of(0)});"
    html = once(html, fill_edit, """ if(m.localRaw){
   m.localLayout??=localLayout(done.meta,checkingPlan({meta:done.meta}));
   localSave(m)
 }
""" + fill_edit)
    html = once(html, '   if(!m.importError&&fillSubproofResults(done,m))return;',
                '   if(!done.single&&!m.importError&&fillSubproofResults(done,m))return;')
    html = once(html, ' }else if(!m.importError){\n   const batch=done.fullCheck',
                ' }else if(!done.single&&!m.importError){\n   const batch=done.fullCheck')
    html = once(html, ' if(done.pythonReplay&&!m.partial&&!m.reusedImports)exportPython()',
                ''' if(done.single){
   const i=done.single.i,r=m.rows[i];
   blink(proofState(done.meta[i],r)==='confirmed'?
     (done.single.find?'Proof found and confirmed.':'Proof confirmed.'):
     r?.verdict?.message||r?.message||'Proof not confirmed. See Proof output.')
 }
 if(done.pythonReplay&&!m.partial&&!m.reusedImports)exportPython()''')
    return written_search(html)


def written_search(html):
    """Verify an editable transcription before accepting a manual Find proof."""
    helper = Path(__file__).with_name('editor_found_proof.js').read_text(encoding='utf-8')
    html = once(html, 'function proposedProof(i,text){', helper + '\nfunction proposedProof(i,text){')
    html = once(html, r""" const changes={from:line.to,insert:'\n'+text};
 const spec={changes,userEvent:'input.autoproof',annotations:Transaction.time.of(0)};""",
                r""" const request=existingProofRequest(structure(editor.state.doc).rows,i);
 const changes=request?{from:request.from,to:request.to,insert:text}:{from:line.to,insert:'\n'+text};
 const spec={changes,userEvent:'input.autoproof',annotations:Transaction.time.of(0)};""")
    html = once(html, ' if(cursor.empty&&cursor.head===line.to)spec.selection={anchor:line.to+changes.insert.length};',
                ' if(!request&&cursor.empty&&cursor.head===line.to)spec.selection={anchor:line.to+changes.insert.length};')
    # Explicit Prove commands also pass through paragraph expansion.
    html = once(html, ' return {header,parts}', ' return {header,parts,stamp}')
    html = once(html, '     output.push(paragraphText(paragraph.parts));',
                """     const words=leoArgumentInput()&&searchParagraph(paragraph.parts,{leo:true,automatic:true,stamp:paragraph.stamp});
     output.push(words||paragraphText(paragraph.parts));""")
    html = once(html, '   const allowed=done.explicit||store.insertSteps;',
                '   const allowed=done.explicit||store.insertSteps||done.single?.find&&!done.single.automatic;')
    a = html.index(' const first=m.rows[i+1]?.steps?.[0];', html.index('function acceptProposal('))
    b = html.index(' // Rebuild in the current editor state', a)
    html = once(html, html[a:b], ''' const at=compact?.done.meta[i]?.proofGroup?.steps.find(s=>s.easy)?.physical??i+1;
 const first=m.rows[i+1]?.steps?.[0];
 if(allowExpansion&&!compact&&expand&&!done.single?.naming){
   if(writeFoundProof(done,m))return;
   if(manual){
     if(writeFoundProof(done,m,true))return;
     return failedTranscription()
   }
 }
''')
    html = once(html, ' if(done.proposal){acceptProposal(done,m);return}', ''' if(done.proposal){acceptProposal(done,m);return}
 if(done.single?.find&&!done.single.automatic&&!done.single.insert&&!m.importError){
   const i=done.single.i,step=existingProofRequest(done.meta,i);
   if(step){
     const proposal={original:{done},i,text:step.raw,doc:done.single.doc};
     acceptProposal({...done,proposal},m);return
   }
 }''')
    html = once(html, 'const code=compact.m.rows[i+1]?.steps?.[0]?.result?.pythonProof;',
                'const code=compact.m.rows[at]?.steps?.[0]?.result?.pythonProof;')
    return html


def live_checks(html):
    html = once(html, "r.pending?'Needs proof':'Invalid conclusion'",
                "r.pending?'Needs proof':r.assertionError?'Invalid statement':'Invalid conclusion'")
    html = once(html, "blink(label==='Copy statement'?", "blink(label==='Copy example'?'Example copied':label==='Copy statement'?")
    # Keep the full message for tooltips and plain-text output, but separate
    # the suggested statement from the explanation for reading and copying.
    html = once(html, """  }else if(issue){
    if(r.pending&&r.targetValue)showFormula(r.targetValue);""",
                """  }else if(issue&&r.assertionError?.example){
    const {reason,example}=r.assertionError;
    const sample=el('div','languageLine assertionExample');
    sample.append(el('strong','','Example'),el('span','readingText',example),
      proofCopy('Copy example',example,'copyReading'));
    desc.append(el('p','diagnostic',reason),sample)
  }else if(issue){
    if(r.pending&&r.targetValue)showFormula(r.targetValue);""")
    # Only the interactive check plan may contain a draft boundary. Imports and
    # publication still require closed proofs. Never manufacture a successful QED.
    html = once(html, 'function proofPlan(meta){', 'function proofPlan(meta,editing=false){')
    html = once(html, ' const plan=proofPlan(task.meta);', ' const plan=proofPlan(task.meta,true);')
    html = once(html, "begin:put(g.interrupted?'':'Proof',", "begin:put(g.interrupted&&!editing?'':'Proof',")
    html = once(html, "     if(g.interrupted)text='';", "     if(g.interrupted&&!editing)text='';")
    marker = '   if(i===g.end&&g.automatic)'
    html = once(html, marker, """   if(editing&&i===g.end&&g.interrupted)
     block.checks.push(put('!end-draft',g.number+'.0'));
""" + marker)
    marker = '   const cut=transactionCut(tr),rows=changedStructure(tr).rows;'
    html = once(html, marker, marker + """
   if(cut!==Infinity&&commentMove(tr))return movedVerification(previous,tr);""")
    html = once(html, "   if(store.auto&&text&&!rows[cut]?.paragraph?.interrupted)", """   // A deletion can also move an unrelated statement into the cut.
   // Wait for the dependency plan before highlighting an unchanged line.
   const priorLine=text&&tr.startState.doc.lineAt(tr.changes.invertedDesc.mapPos(rows[cut].line.from,1));
   if(store.auto&&text&&priorLine.text!==rows[cut].line.text)""")
    # A restored prefix supplies context for a selective check. Only
    # selected units belong to that check's progress and last-checked tick.
    marker = ' const add=(at,index,sentence)=>{'
    html = once(html, marker, marker + """
   if(task.prefixEdits&&!task.prefixEdits.has(task.layout.owner[at]))return;""")
    html = once(html, ' if(!ready||outputView.doc!==active||outputView.imports!==importSet){',
                ' if((force||!proofRecord)&&(!ready||outputView.doc!==active||outputView.imports!==importSet)){')
    html = once(html, ' if(store.auto)requestCheck(false);',
                ' if(store.auto){if(!confirmedManuscript())requestCheck(false)}')
    marker = '     running.rebase=layout;'
    html = once(html, marker, """     // Progress packets still refer to the worker's original plan.
     for(const item of running.verification?.entries||[]){
       const line=update.startState.doc.line(item.source+1);
       item.source=doc.lineAt(update.changes.mapPos(line.from,1)).number-1
     }
""" + marker)
    html = once(html, ' }else localSave(m)\n}', """ }else{
   localSave(m);
   if(!running&&!queued&&editor.state.field(verification)?.phase==='checking')setVerification()
 }
}""")
    html = once(html, "     group.interrupted?'Finish the paragraph proof with QED before the next declaration.':\n", "")
    marker = "        if kind in ('blank', 'comment'):\n            continue\n        # Keep fast batches"
    html = once(html, marker, """        if source == '!end-draft' and number.endswith('.0') and not prefix:
            # Abandon the implicit child and all its still-open descendants.
            # Do not conclude, discharge, or copy any of their local evidence.
            draft_frame = frame
            while draft_frame and draft_frame.parent:
                if str(numbers[draft_frame.header]) == number[:-2]:
                    frame = draft_frame.parent
                    break
                draft_frame = draft_frame.parent
            row.update(kind='blank', scope=scopes.after(frame))
            continue
""" + marker)

    # A cold worker, a lost handle or a changed declaration can require reading
    # a larger context. This never grants permission to search that context.
    code = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    marker = 'function checkPayload(task,expand=false,plan=checkingPlan(task),key=null){'
    html = once(html, marker, code + marker)
    # Project the last checked graph before CodeMirror draws the edit. Losing
    # the suffix here briefly offers Confirm on every later theorem.
    marker = '     }else{\n       const old=structure(tr.startState.doc).rows;\n       let first=changedFrom(tr);'
    html = once(html, marker, '''     }else if(proofRecord?.owner===active&&proofRecord.importSet===importSet&&
              verdicts.some(v=>v?.state==='confirmed'||v?.state==='dependent')){
       verdicts=savedVerdicts(editProofView(tr.newDoc,rows))
''' + marker)
    html = once(html, '   }else setProofView(projectProofView(proofRecord.base,layout),false)',
                '   }else setProofView(editProofView(doc,meta,layout),false)')
    # Avoid rebuilding a full plan while retrieving a projection already
    # calculated by the transaction, including autosave and idle checking.
    html = once(html, 'const meta=structure(doc).rows,layout=localLayout(meta,checkingPlan({meta}));\n   if(proofRecord.importSet!==importSet){',
                '''const meta=structure(doc).rows;
   if(proofRecord.importSet!==importSet){
     const layout=localLayout(meta,checkingPlan({meta}));''')
    html = once(html, '}else setProofView(editProofView(doc,meta,layout),false)',
                '}else setProofView(editProofView(doc,meta),false)')
    html = once(html, '     const layout=localLayout(after,checkingPlan({meta:after}));\n     const job=localChanges(base,layout);',
                '''     const cached=editViews.get(doc);
     const layout=cached?.view.layout.meta===after?cached.view.layout:localLayout(after,checkingPlan({meta:after}));
     const job=localChanges(base,layout);''')
    html = once(html, ' trackProofEdits(update,after,cut);', ' trackRequests(update,after);\n trackProofEdits(update,after,cut);')
    html = once(html, 'function restoreProofs(){', 'function restoreProofs(){\n editedRequests.clear();')
    html = once(html, 'function recordCheckedProofs(base){', 'function recordCheckedProofs(base){\n editedRequests.clear();')
    html = once(html, "   const again=base.display.some(", "   running.retryCurrent=true;\n     const again=base.display.some(")
    html = once(html, ' busy(true);worker.postMessage(checkPayload(running,false,plan,key))',
                """ const prefix=openingPrefix(running,plan);
 busy(true);worker.postMessage(checkPayload(running,false,prefix,prefix===plan?key:null))""")
    html = once(html, 'message.proofGroups=proofGroups(task.layout,task.local?.indices,task.local?.dirty);',
                'message.proofGroups=proofGroups(task.layout,task.local?.indices,task.local?.dirty||task.prefixEdits);')
    marker = ' if(task?.local)Object.assign(m,localRebuild(task.local,received));'
    html = once(html, marker, ''' if(task?.local){
   Object.assign(m,localRebuild(task.local,received));
   rememberArgumentRuns(task.layout,m.localRaw.rows)
 }''')
    html = once(html, '   m.rows=rows.slice();projectResult(m,sent?.plan)',
                '''   if(task?.layout)rememberArgumentRuns(task.layout,rows);
   if(task?.prefixEdits)extendPrefix(task,m,received);
   else{m.rows=rows.slice();projectResult(m,sent?.plan)}''')
    # A theorem that repeats a fact may have been accepted by implicit
    # citation before the checker also verified its own independent proof.
    # Use the latter's actual inputs for the editing graph. The original
    # strict rows and confirmation receipts remain unchanged.
    marker = '     if(valid&&header.polished)target.polished=header.polished;'
    html = once(html, marker, r'''     if(valid&&target.kind==='theorem'&&!target.provedBy&&!target.directCitation&&
        !target.proofOrigin&&/\bCitation\.$/.test(target.trace||'')&&Array.isArray(header.uses))
       target.uses=header.uses;
''' + marker)
    html = once(html, '   for(const n of [...(r.uses||[]),...(r.dependencies||[])])edge(',
                '''   const uses=k===u.head?display[u.claim]?.uses??r.uses:r.uses;
   for(const n of [...(uses||[]),...(r.dependencies||[])])edge(''')
    html = once(html, '   const target=g.attached?projected[g.claim]:null;',
                '''   if(header.deferred)continue;
   const target=g.attached?projected[g.claim]:null;''')
    marker = "     if(!verifiedResult(base.display[prev.claim])||base.display[prev.claim].verdict&&base.display[prev.claim].verdict.state!=='confirmed')continue;"
    html = once(html, marker, """     if(r.deferred)return null;
     const result=base.display[prev.claim];
     if(layout.meta[u.claim].argumentBody&&result.argumentVerdict?.state!=='confirmed')return null;
     if(!verifiedResult(result)||result.verdict&&result.verdict.state!=='confirmed'){
       if(job.includeOpen)return null;
       continue
     }""")
    html = once(html, '   const job=localChanges(base,task.layout);\n   if(!job.global&&job.dirty.size){',
                '''   const job=localChanges(base,task.layout);
   job.includeOpen=!!task.proposal&&!task.proposal.compact;
   if(!job.global&&job.dirty.size){''')
    html = once(html, ' if(done.proposal){acceptProposal(done,m);return}', ''' if(m.pendingProof&&!m.importError&&insertConditionalProof(done,m.pendingProof))return;
 if(done.proposal){acceptProposal(done,m);return}''')
    html = once(html, ' view.children=localGraph(base).children;', ''' view.children=localGraph(base).children;
 keepDeferredStatuses(base,view);''')
    html = once(html, """proofVerdicts.of(rows.map((r,i)=>r.verdict||
   (meta[i]?.proofBadge?{state:proofState(meta[i],r),message:r.message}:undefined)))""",
                "proofVerdicts.of(displayVerdicts(rows,meta))")
    html = once(html, ' const states=meta.map((r,i)=>proofState(r,rows[i])).filter(Boolean);',
                ''' const verdicts=displayVerdicts(rows,meta);
 const states=meta.map((r,i)=>rows[i]?.deferred?verdicts[i]?.state:proofState(r,rows[i])).filter(Boolean);''')
    html = once(html, ' task.local=null;task.rebase=null;task.layout=localLayout(task.meta,plan);',
                ''' task.checkBase=base;task.fullCheck=false;task.prefixEdits=null;task.retryCurrent=false;
 task.local=null;task.rebase=null;task.layout=localLayout(task.meta,plan);''')
    html = once(html, '   message.proofGroups=proofGroups(task.layout,',
                '   scopeEdit(task,message,plan);\n   message.proofGroups=proofGroups(task.layout,')
    html = once(html, '   const last=entries?.at(-1);', '   const last=running.editedEntry||entries?.at(-1);')
    html = once(html, ' running.pythonReplay=force?.pythonReplay===editor.state.doc;',
                ''' running.pythonReplay=force?.pythonReplay===editor.state.doc;
 running.fullCheck=!!force&&running.manual&&!running.pythonReplay;
 if(dispatchFocusedCheck(running,force))return;''')
    marker = ' task.local=null;task.rebase=null;task.layout=localLayout(task.meta,plan);'
    html = once(html, marker, marker + '''
 if(task.focusClaim!=null){
   const claim=task.plan?.results?.[task.focusClaim]??task.focusClaim;
   const unit=task.layout.units.find(u=>u.claim===claim);
   if(unit){task.focusClaim=claim;return checkPayload(task,false,focusedPrefix(task,unit))}
 }''')
    # A formula preview computes only the selected sentence's prefix.
    marker = ' const prefix={lines:plan.lines.slice(0,at+1),numbers:plan.numbers.slice(0,at+1),blocks:[]};'
    html = once(html, marker, marker + '''
 if(group||meta[i].depth){
   const layout=localLayout(meta,plan),unit=layout.units[layout.owner[at]];
   if(unit){
     prefix.deferProofLines=otherProofLines(layout,unit,at+1);
     includeArgumentContext(layout,unit.claim,prefix)
   }
 }''')
    marker = ' if(same)message.previous=sent.id;'
    html = once(html, marker, ''' if(plan.deferProofLines)message.deferProofLines=plan.deferProofLines;
 if(plan.replayLines)message.replayLines=plan.replayLines;
''' + marker)
    html = once(html, '   requestCheck(done.manual,true);return',
                '   requestCheck(done.manual);return')
    # Unconfirmed results elsewhere are not a dependency. Retain actual
    # links (including provisional cites) when an edited proof is repaired.
    start = html.index('   // A repaired proof can also unlock proofs')
    end = html.index('\n }\n return {base,layout,diff', start)
    html = once(html, html[start:end], """   if(proofs.size)selectPendingProofs(layout,dirty);
   for(const prior of reach(graph.children,editedProofs)){
     if(!next.has(prior))continue;
     // Later proofs outside the checked prefix have no worker result to
     // repair. Their badges are invalidated through the dependency graph.
     const unit=base.layout.units[prior];
     if(base.raw.rows[unit.head].deferred)continue;
     const r=base.display[unit.claim];
     if(!verifiedResult(r)||r.verdict&&r.verdict.state!=='confirmed')dirty.add(next.get(prior))
   }""")
    # Reserve all-manuscript automatic insertion for an explicit Recheck all.
    html = once(html, 'const batch=done.manual&&!done.local,selected=batch?null:done.local&&done.manual?',
                'const batch=done.fullCheck,selected=batch?null:done.local&&done.manual?')

    html = once(html, "        cache.batch_partial=data.get('batchPartial',False)", """        cache.search_lines=set(data['searchLines']) if 'searchLines' in data else None
        if cache.search_lines and data.get('seconds', 0) > 0:
            cache.search_lines.update(data.get('argumentSearchLines', ()))
        cache.replay_lines=data.get('replayLines', {})
        cache.batch_partial=data.get('batchPartial',False)""")
    html = once(html, "data=_prepare_document(boolean,imports,seconds,import_search if capture else report,",
                """data=_prepare_document(boolean,imports,0 if getattr(self,'search_lines',None) is not None else seconds,
                                       import_search if capture else report,""")
    # A closed argument may rename its bound variables. Use the same
    # comparison as the ordinary proof link to associate a conditional
    # conclusion with its statement, without changing the evidence.
    marker = "            rows[ending.header]['dependencies'] = row['dependencies'] = dependencies"
    html = once(html, marker, marker + """
            expected = frame.borrowed.get(ending.proving)
            if (dependencies and expected and ending.proving not in dependencies and
                    all(n in frame.borrowed for n in dependencies) and
                    _same_goal(expected, value, frame.refs.names)):
                rows[ending.header]['conditionalTarget'] = str(expected)""")
    html = once(html, "unresolved.get((block,row['value']), ())",
                "unresolved.get((block,row.get('conditionalTarget',row['value'])), ())")
    # The synthetic proof link quite correctly rejects conditional support.
    # Show a complete conditional argument separately from a broken one.
    html = once(html, '     target.verdict={state:valid?', """     const deferred=checks.some(i=>raw[i].searchDeferred);
     // A proof cannot be matched against a statement that failed to parse.
     // Keep the formulation error on the theorem and proof errors on their steps.
     if(target.assertionError){
       target.verdict={state:'invalid',message:target.message};
       continue
     }
     const conditional=g.closed&&!unfinished&&!detail&&target.provisional&&header.provisional&&
       target.value===(header.conditionalTarget??header.value)&&header.dependencies?.length;
     if(conditional){
       const message='Pending until the prerequisites are confirmed. Click to check again.';
       target.verdict={state:'dependent',message};
       target.message=message;
       continue
     }
     target.verdict={state:deferred?'unchecked':valid?""")
    html = once(html, "state==='unchecked'?'No check is recorded.':",
                """state==='dependent'?(view.suspended?.has(i)?
       'Already checked. Confirmation returns when the earlier proofs are confirmed.':
       'Waiting for verification. Click to check this proof.'):
     state==='unchecked'?'No check is recorded.':""")
    html = once(html, "if(view.states[i]&&view.states[i]!=='unchecked')view.states[i]='review'",
                """if(view.states[i]==='dependent'&&!changed.has(i)&&!view.suspended?.has(i))continue;
   view.suspended?.delete(i);
   if(view.states[i]&&view.states[i]!=='unchecked')view.states[i]='review'""")
    # Preserve the exact steps for each successful command separately from
    # the expression viewer. A new search never consults a previous solution.
    marker = "                hints = _hint_facts(row, hint_text, body, refs, A)"
    html = once(html, marker, marker + """
                if not prefix and kind in ('compute','prove') and draft is None:
                    replay = getattr(getattr(report, 'memory', None), 'replay_lines', {}).get(number)
                    if replay:
                        row['checkedSteps'] = replay""")
    marker = "    cache = getattr(report, 'memory', None) if strict and not similar else None"
    html = once(html, marker, """    if strict and row.get('checkedSteps'):
        try:
            if _reuse_proof(A, request, row['checkedSteps']):
                return request
        except (ValueError, TypeError, KeyError, IndexError, RecursionError, ada._SearchLimit):
            pass
        del row['checkedSteps']
    allowed = getattr(getattr(report, 'memory', None), 'search_lines', None)
    if allowed is not None and number not in allowed and seconds > 0:
        row['searchDeferred'] = True
        raise _TimedOut('Search pending. Edit this request or choose Recheck all to run it.')
""" + marker)
    html = once(html, "    if cache is not None and value and value == request and len(A._steps) > start:",
                """    if strict and getattr(report, 'memory', None) is not None and value and value == request and len(A._steps) > start:""")
    html = once(html, "            cache.remember(key, [_proof_recipe(A, start), row.get('hintMode')])",
                """            row['checkedSteps'] = _proof_recipe(A, start)
            if cache is not None:
                cache.remember(key, [row['checkedSteps'], row.get('hintMode')])""")
    return proof_navigation(single_proof(html))
