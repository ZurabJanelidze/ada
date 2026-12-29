"""Keep notebook presentation independent of the proof reader."""
from pathlib import Path
import json


def install(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    def read(name):
        return Path(__file__).with_name(name + '.js').read_text(encoding='utf-8')

    catalogue = read('leo_catalogue') + '\n' + read('leo_compounds').split('function leoCompoundLabels(')[0]
    source = read('leo_demand').replace('/* LEO_CLAUSE_LIBRARY */', json.dumps(catalogue, ensure_ascii=False))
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
           '''const doc=leoPaper(numberHeadings(leoPaper(expandNamingProofs(leoPaper(rawDoc),active.displays,active))));''')
    change(' const next=structure(tr.newDoc).rows;\n renumberReferences(tr,next,edits);',
           ''' if(leoPaperDocs.has(doc))leoPaperDocs.add(tr.newDoc);
 const next=structure(tr.newDoc).rows;
 renumberReferences(tr,next,edits);''')
    change('function changedStructure(tr){', '''function changedStructure(tr){
 if(leoArgumentInput())leoPaperDocs.add(tr.newDoc);''')
    change('function restoreProofs(){', '''function restoreProofs(){
 leoCancelReading();''')
    change(' trackRequests(update,after);', ' trackRequests(update,after);\n leoQueueReading(update,after);')
    change('busy=!!(this.workerReading||this.paperReading);','busy=!!(this.workerReading||this.paperReading||this.clauseReading);')
    change(" proofReadingWarning(row,i){\n   if(!leoArgumentInput())return '';",
           " proofReadingWarning(row,i){\n   if(!leoArgumentInput()||row.paragraph?.unread)return '';")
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
 if(!running&&!queued&&base&&leoPaperDocs.has(doc)&&leoArgumentInput())return false;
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
    change(' const data=packProofs(view);', ''' const data=view.originalRecord||packProofs(view);
 if(view.originalRecord){
   delete view.originalRecord;
   if(view.savedKernel&&!data.paperSource&&leoSavedDisplay(view.layout,data))
     data.paperSource=proofFingerprint([data.seal,leoDisplaySource(view.layout)])
 }
 else if(data&&leoArgumentInput()){
   data.paperSource=proofFingerprint([data.seal,leoDisplaySource(view.layout)]);
   leoReceiptKeys(view,data);
   leoIndexPaper(view,data)
 }''')
    change(' if(data&&!view.replayLines&&active.proofs?.replayLines&&data.seal===active.proofs.seal&&',
           ' if(data&&data.checkContext===proofCheckContext(data.seal)&&!view.replayLines&&active.proofs?.replayLines&&data.seal===active.proofs.seal&&')
    # Never let a display-only plan escape into checking or publication.
    anchor = "function proofPlan(meta,editing=false,grouped=active.displays?.groupedConjunction===true){"
    change(anchor,anchor[:-2]+""",paper=false,focus=null){
 if(!paper)for(const row of meta){
   const g=row.paragraph;
   if(g?.unread&&(!focus||focus===g))leoPaperGroup(meta,g)
 }""")
    anchor = '   if(i===g.start){\n     context=stepContext(meta,g);'
    change(anchor, '''   if(focus&&g!==focus){
     // A one-proof translation uses declarations in their original scope.
     // Omit all other bodies, including their hidden steps.
     map.push({at:put('',r.n)});
     continue
   }
   if(paper){
     if(i===g.start){
       block={g,begin:put('Proof',g.number),checks:[]};
       blocks.push(block)
     }
     const raw=manuscriptCommandText(r.line.text.trim());
     const at=put(!raw||isComment(raw)&&!reserveStart.test(raw)?'':'Manuscript '+raw,g.number+'.'+(i-g.start+1));
     block.checks.push(at);
     map.push({at,block,steps:[{at}]});
     continue
   }
''' + anchor)
    change(' const plan=proofPlan(task.meta,true);',
           ' const plan=proofPlan(task.meta,true,undefined,false,task.languageGroup);')
    change('if(proofBoundaryChanged(a,b))',
           'if(layout.paper?a?.closed!==b?.closed:proofBoundaryChanged(a,b))')
    change(" const title=book.workerReading?'Reading manuscript structure':",
           " const title=book.clauseReading?'Leo is reading this proof':book.workerReading?'Reading manuscript structure':")
    change(' queueTyping(edit,visible,pos){',' queueTyping(edit,visible,pos){\n   leoCancelReading();')
    change('return unit.step?leoSeparatedSpans(text,marks,env,leoLiteralSpans)',
           'return unit.step?leoSeparatedSpans(text,unit.step.unread?leoPaperMarks(text,marks,env):marks,env,leoLiteralSpans)')
    change(' if(!step?.argumentInput||!step.raw)return marks;', ' if(!step?.argumentInput||!step.raw||step.unread)return marks;')
    change('   step.argumentInput=true;', '   step.argumentInput=true;\n   if(group.unread)step.unread=true;')
    # Actions initiated by the author are exact even before a pending
    # background job has been posted. Only inspect the requested argument.
    change(' let group=row.paragraph||row.proofGroup;\n // Older numbered',
           ' let group=row.paragraph||row.proofGroup;\n leoPaperGroup(rows,group);\n // Older numbered')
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
           """   if(!checked&&tr.docChanged){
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
