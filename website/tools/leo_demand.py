"""Keep notebook presentation independent of the proof reader."""
from pathlib import Path
import json


def install(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    def read(name):
        return Path(__file__).with_name(name + '.js').read_text(encoding='utf-8')

    catalogue = read('manuscript_syntax') + '\n' + read('leo_catalogue') + '\n' + read('leo_compounds').split('function leoCompoundLabels(')[0]
    source = read('leo_demand') + '\n' + read('leo_requests').replace(
        '/* LEO_CLAUSE_LIBRARY */', json.dumps(catalogue, ensure_ascii=False))
    source += '\n' + read('leo_bridge') + '\n' + read('leo_argument_result')
    anchor = 'function paragraphAt(doc,start,claim,ops,leo=leoArgumentInput()){'
    # Keep the background reader out of the publication export sandbox.
    variable, source = source.split('function leoPaper(doc){', 1)
    change(anchor, variable + anchor)
    ui = 'function edited(update){'
    change(ui, 'function leoPaper(doc){' + source + '\n' + ui)
    change("   leoArgumentEntries(parts);\n   leoExpandCompounds(parts);",
           """   if(!leoPaperDocs.has(doc)){
     leoArgumentEntries(parts);
     leoExpandCompounds(parts)
   }""")
    change(' return {start,end,claim,closed,automatic,parts,ops,leo,manualDepth,',
           ''' const paper=leo&&leoPaperDocs.has(doc);
 return {paper,unread:paper,start,end,claim,closed,automatic,parts,ops,leo,manualDepth,''')
    change(' const regulation=group.leo&&leoArgumentPhrase(', ' const regulation=group.leo&&!group.unread&&leoArgumentPhrase(')
    change(" const prefix=step.mark?.role;", " const prefix=step.mark?.role;\n if(step.unread&&prefix&&prefix!=='Argument')return prefix;")
    change('const doc=numberHeadings(expandNamingProofs(rawDoc,active.displays,active));',
           '''const doc=leoPaper(numberHeadings(leoPaper(expandNamingProofs(leoPaper(rawDoc),active.displays,active)),active.displays));''')
    change(' const next=structure(tr.newDoc).rows;\n renumberReferences(tr,next,edits);',
           ''' if(leoPaperDocs.has(doc))leoPaperDocs.add(tr.newDoc);
 const next=structure(tr.newDoc).rows;
 renumberReferences(tr,next,edits);''')
    change('function changedStructure(tr){', '''function changedStructure(tr){
 leoPaperDocs.add(tr.newDoc);''')
    change(' const rows=start?base.rows.slice(0,start):[],prior=rows.at(-1)?.cursor;',
           ''' let firstArgument=base?.firstArgument<start?base.firstArgument:undefined;
 const rows=start?base.rows.slice(0,start):[],prior=rows.at(-1)?.cursor;''')
    change('       r.argumentBody=body;', '       r.argumentBody=body;firstArgument??=i;')
    change(' const res={rows,maxDigits,root,owner:stack.at(-1).i,initialOps};',
           ' const res={rows,maxDigits,root,owner:stack.at(-1).i,initialOps,firstArgument};')
    # Editing never initiates a reading. All requests cross this boundary.
    change(' trackRequests(update,after);',''' if(!leoArgumentInput()&&docMaps.get(update.startState.doc)?.firstArgument!==docMaps.get(update.state.doc)?.firstArgument)
   syncAutoRecheck();
 trackRequests(update,after);''')
    change(' completeConclusion(update,after);',' if(!argumentPaper(update.state.doc))completeConclusion(update,after);')
    # Argument confirmation reports the author's deductions. Explicit
    # State is the only request here that may write a result.
    change(' if(m.pendingProof&&!m.importError&&insertConditionalProof(',
           ' if(!done.argumentRequest&&m.pendingProof&&!m.importError&&insertConditionalProof(')
    change('   if(!done.compared&&!done.single&&!m.importError&&fillSubproofResults(',
           '   if(!done.argumentRequest&&!done.compared&&!done.single&&!m.importError&&fillSubproofResults(')
    change('   if(!m.importError&&startTheoremProof(done,m))return',
           '   if(!done.argumentRequest&&!m.importError&&startTheoremProof(done,m))return')
    change('   requestCheck(done.manual);return\n }\n if(!done.argumentRequest&&m.pendingProof',
           '   requestCheck(done.manual,done.argumentRequest);return\n }\n if(!done.argumentRequest&&m.pendingProof')
    change(' if(m.localLayout&&m.localRaw){\n   localSave(m);',
           ' rememberArgumentChecks(done,m.rows);\n if(m.localLayout&&m.localRaw){\n   localSave(m);')
    anchor = ' renderSourceProofs(m.rows);renderProof();\n if(done.single){'
    change(anchor, ''' renderSourceProofs(m.rows);renderProof();
 if(done.argumentRequest?.statement)writeArgumentResult(done.argumentRequest,m.rows);
 if(done.single){''')
    change('function dispatchCheck(){', '''function dispatchCheck(){
 if(prepareRequestedCheck())return;''')
    change("function stopCheck(msg='Check stopped. Your source is unchanged.',timedOut=null){",
           "function stopCheck(msg='Check stopped. Your source is unchanged.',timedOut=null){\n cancelRequestedReading();")
    change("   if(m.kind==='result')receiveTail(m);",
           "   if(discardDraftResult(m))return;\n   if(m.kind==='result')receiveTail(m);")
    change(' if(done.revision!==revision||done.importSet!==importSet)return;\n if(m.expired){',
           ' if(done.revision!==revision||done.importSet!==importSet){setVerification();return}\n if(m.expired){')
    # Only an attached paragraph has a local end line. Failed links
    # already have a proof and have no adjacent proof region to open.
    change('const through=r.verdict?line.end:', 'const through=r.verdict&&line.proofGroup?line.end:')
    change("const action=!line.proofGroup&&(r.status==='note'", "const action=!line.proofGroup&&!r.verdict&&(r.status==='note'")
    # A single argument may prove more than one statement. The step rows
    # still have one owner, but keep every resolved link on its claim.
    change('   p.target=claim;\n   if(proof&&', """   p.target=claim;
   if(proof&&meta[proof.claim].argumentBody)(claim.linkedArguments??=new Set()).add(proof.claim);
   if(proof&&""")
    change('   units.push(p.unit)', """   if(p.linkedArguments)p.unit.linkedArguments=p.linkedArguments;
   units.push(p.unit)""")
    change('states:layout.units.map(u=>proofState(layout.meta[u.claim]))',
           """states:layout.units.map(u=>{
     const state=proofState(layout.meta[u.claim]);
     return u.linkedArguments&&state==='missing'?'unchecked':state
   })""")
    change('const layout=meta=>localLayout(meta,checkingPlan({meta}));',
           'const layout=meta=>leoDisplayLayout(meta);')
    change('     const layout=localLayout(meta,checkingPlan({meta}));\n     const prior=proofRecord.view,view=projectProofView(prior,layout);',
           '''     const layout=leoDisplayLayout(meta);
     const prior=proofRecord.view,view=projectProofView(leoDisplayBase(prior,layout),layout);''')
    change('cached?.base===base&&cached.view.layout.meta===meta',
           'cached?.base===base&&cached.view.layout.meta===meta&&(!layout||cached.view.layout===layout)')
    change(' // Reopening a document restores verdicts without a live worker.',
           ''' // Local worker diffs require exact commands. For passive Leo edits
 // retain display verdicts and leave the last worker snapshot immutable.
 if(leoPaperDocs.has(doc)&&argumentPaper(doc))return false;
 // Reopening a document restores verdicts without a live worker.''')
    change('const view=projectProofView(base,layout||localLayout(meta,checkingPlan({meta})));',
           '''layout??=leoDisplayLayout(meta);
 const view=projectProofView(leoDisplayBase(base,layout),layout);''')
    change(' const meta=structure(editor.state.doc).rows,layout=localLayout(meta,checkingPlan({meta}));\n const view=readProofView(layout,active.proofs);',
           ''' const meta=structure(editor.state.doc).rows,layout=leoDisplayLayout(meta);
 const view=readProofView(layout,active.proofs);''')
    change(' const fresh=proofKeys(layout);\n restoreDisplayStatus(view,record,fresh);',
           ''' const sameKernel=record.checkContext===proofCheckContext(seal);
 const bound=leoSavedDisplay(layout,record)&&record.context===view.context&&keys.length===states.length;
 // Previewing a different kernel must not replace the author's saved
 // record with a set of review flags. Only a check or an edit replaces it.
 if(bound||!sameKernel)view.originalRecord=record;
 if(bound&&sameKernel){
   restoreArgumentMarks(layout,record);
   if(Array.isArray(record.paperReceipts))view.receiptKeys=record.paperReceipts;
   if(record.replayLines)view.replayLines=record.replayLines
 }
 const paper=!bound&&leoPaperComparison(layout,record);
 const fresh=bound?keys:proofKeys(layout);
 if(paper)for(const i of paper.same)fresh[i]=keys[i];
 restoreDisplayStatus(view,record,fresh,paper);''')
    change('   view.independent.clear();view.suspended?.clear();', '''   view.independent.clear();view.suspended?.clear();
   if(codes.includes('c'))view.savedKernel=kernelChoices.find(([key])=>proofCheckContext(seal,key)===record.checkContext)?.[0];''')
    change("   const message=state==='review'?", """   const message=state==='review'&&view.savedKernel?
     'Saved under ADA '+view.savedKernel+'. Switch back to that proof kernel or check under ADA '+kernelVersion+'.':
     state==='review'?""")
    change(" const msg=total?n+' of '+total+' confirmed · '", """ const msg=view.savedKernel?'Saved under ADA '+view.savedKernel+' · Using ADA '+kernelVersion:
   total?n+' of '+total+' confirmed · '""")
    # An argument-only manuscript has no theorem codes. Keep the same proof
    # record format and checks without including arguments in theorem totals.
    change('function packProofs(view,version=kernelVersion){',
           'function packProofs(view,version=kernelVersion,includeArguments=false){')
    change(' if(!states.some(Boolean))return null;',
           ' if(!states.some(Boolean)&&!includeArguments)return null;')
    change(' const data=packProofs(view);', ''' const entries=!view.originalRecord&&savedArgumentMarks(structure(doc).rows);
 const data=view.originalRecord||packProofs(view,kernelVersion,!!entries);
 if(view.originalRecord){
   delete view.originalRecord;
   if(view.savedKernel&&!data.paperSource&&leoSavedDisplay(view.layout,data))
     data.paperSource=proofFingerprint([data.seal,leoDisplaySource(view.layout)])
 }
 else if(data&&(leoArgumentInput()||entries)){
   data.paperSource=proofFingerprint([data.seal,leoDisplaySource(view.layout)]);
   leoReceiptKeys(view,data);
   leoIndexPaper(view,data)
 }''')
    change(' if(data)active.proofs=data;else delete active.proofs',
           ''' if(data&&entries)packArgumentMarks(data,entries);
 if(data)active.proofs=data;else delete active.proofs''')
    change(' if(data&&!view.replayLines&&active.proofs?.replayLines&&data.seal===active.proofs.seal&&',
           ' if(data&&data.checkContext===proofCheckContext(data.seal)&&!view.replayLines&&active.proofs?.replayLines&&data.seal===active.proofs.seal&&')
    # Never let a display-only plan escape into checking or publication.
    anchor = "function proofPlan(meta,editing=false,grouped=active.displays?.groupedConjunction===true){"
    change(anchor,anchor[:-2]+""",paper=false,focus=null){
 if(!paper)for(const row of meta){
   const g=row.paragraph;
   if(g?.unread&&(!focus||focus===g))leoPaperGroup(meta,g)
 }""")
    anchor = '   if(!g){\n     let command=leoSoftCommand(meta,i);'
    change('if(r.leoClaim)command=leoClaimCommand(command);',
           'if(!paper&&r.leoClaim)command=leoClaimCommand(command);')
    change(anchor, """   if(paper&&!g&&!r.argumentBody&&r.cmd!=='proof'&&r.cmd!=='prooflink'&&
       (r.depth||meta[r.root]?.cmd==='argument')){
     const raw=manuscriptCommandText(r.line.text.trim());
     map.push({at:put(!raw||isComment(raw)?'':'Manuscript '+raw,r.n)});
     continue
   }
""" + anchor)
    change('let command=leoSoftCommand(meta,i);', 'let command=paper?commandAt(meta,i):leoSoftCommand(meta,i);')
    anchor = '   if(i===g.start){\n     context=stepContext(meta,g);'
    change(anchor, '''   if(focus&&g!==focus){
     // A one-proof translation uses declarations in their original scope.
     // Omit all other bodies, including their hidden steps.
     map.push({at:put('',r.n)});
     continue
   }
   if(paper){
     if(i===g.start){
       block={g,begin:map[g.argumentHead]?.at??put('Proof',g.number),checks:[]};
       blocks.push(block)
     }
     const raw=manuscriptCommandText(r.line.text.trim());
     const at=put(!raw||isComment(raw)&&!reserveStart.test(raw)?'':'Manuscript '+raw,g.number+'.'+(i-g.start+1));
     block.checks.push(at);
     map.push({at,block,steps:[{at}]});
     continue
   }
''' + anchor)
    # Reuse the one-proof reader for an independent argument. Other
    # bodies have no bearing on its result.
    change(' const plan=checkingPlan(running),key=JSON.stringify(',
           ''' running.languageGroup=argumentReadingFocus(meta,forceRequest);
 const plan=checkingPlan(running),key=JSON.stringify(''')
    change(' const plan=proofPlan(task.meta,true);',
           ' const plan=proofPlan(task.meta,true,undefined,false,task.languageGroup);')
    change('if(proofBoundaryChanged(a,b))',
           'if(layout.paper?a?.closed!==b?.closed:proofBoundaryChanged(a,b))')
    change(' if(!step?.argumentInput||!step.raw)return marks;', ' if(!step?.argumentInput||!step.raw||step.unread)return marks;')
    change('   step.argumentInput=true;', '   step.argumentInput=true;\n   if(group.unread)step.unread=true;')
    # The explicit request adapter prepares the double-clicked proof.
    change('function buildFitch(view,group,pos,range){',
           'function buildFitch(view,group,pos,range){\n leoPaperGroup(structure(view.state.doc).rows,group);')
    change(' const inOrder=leoSourceSteps(row);\n let step=leoDetachedAt(row,at)',
           ' leoPaperGroup(rows,row.paragraph);\n const inOrder=leoSourceSteps(row);\n let step=leoDetachedAt(row,at)')
    change(' // Step offsets refer to the original text, before Let, labels and citations',
           ' leoPaperGroup(structure(state.doc).rows,row.paragraph);\n // Step offsets refer to the original text, before Let, labels and citations')
    # Defer presentation of a proof edit independently of automatic checking.
    marker = "const theoremBadges=StateField.define({"
    change(marker, read('proof_drafts') + '\n' + marker)
    change("   if(!tr.docChanged&&!checked&&folds===foldedRanges(tr.startState)",
           """   const pending=tr.effects.find(e=>e.is(draftUpdate));
   if(pending&&current.draft&&!checked&&!tr.docChanged){
     const rows=structure(tr.newDoc).rows;
     return {...theoremBadgeSet(rows,folds,pending.value,tr.newDoc),draft:{...current.draft,prior:null}}
   }
   if(!tr.docChanged&&!checked&&folds===foldedRanges(tr.startState)""")
    change("   let verdicts=checked?checked.value:current.verdicts;",
           """   if(tr.docChanged)preserveArgumentChecks(tr,rows);
   if(!checked&&tr.docChanged){
     const held=draftBadges(current,tr,rows,folds);
     if(held)return held
   }
   let verdicts=checked?checked.value:current.verdicts;""")
    change("   return theoremBadgeSet(rows,folds,verdicts,tr.newDoc)",
           """   const next=theoremBadgeSet(rows,folds,verdicts,tr.newDoc);
   if(current.draft&&!checked&&!tr.docChanged)next.draft=current.draft;
   return next""")
    change(" saveTimer=setTimeout(()=>save(),350)", " saveTimer=setTimeout(saveAfterTyping,350)")
    change("   if(update.selectionSet&&!update.docChanged&&running)cancelOtherAutoCheck(update.state);",
           """   if(update.selectionSet&&!update.docChanged&&running)cancelOtherAutoCheck(update.state);
   if(update.selectionSet||update.docChanged||update.focusChanged)scheduleProofExit();""")
    change(" if(!proofRecord)return;\n const owner=active,doc=editor.state.doc;",
           """ if(!proofRecord||editor.state.field(theoremBadges).draft)return;
 const owner=active,doc=editor.state.doc;""")
    change(" queueProofRefresh(update);", """ const holding=update.state.field(theoremBadges).draft;
 queueProofRefresh(update);""")
    change("&&!creation&&localEdit(update,after)", "&&!creation&&!holding&&localEdit(update,after)")
    change(" if(autoRecheckEnabled()&&!applying){\n   autoTimer=setTimeout(checkAfterEdit,notebookTyping(update)?540:180);",
           """ if(!holding&&autoRecheckEnabled()&&!applying){
   autoTimer=setTimeout(checkAfterEdit,notebookTyping(update)?540:180);""")
    change("if(b===action&&b.dataset.state!=='confirmed'){requestOneProof(i);return}",
           "if(b===action&&(b.dataset.state!=='confirmed'||draftNeedsCheck(i))){requestOneProof(i);return}")
    return html
