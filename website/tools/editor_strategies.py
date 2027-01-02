"""Record successful automatic searches in the editor's optional display data."""
from pathlib import Path
import json

from build_reader import once


def strategy_records(html, *, standalone=False):
    tools = Path(__file__).parent
    guide = 'ADA_Proof_Strategies_v22.html' if standalone else '../strategies/'
    # Keep the same interactive portrait in hosted and self-contained editors.
    code = (tools.parent / 'public/assets/proof-badge.js').read_text(encoding='utf-8')
    code += '\n' + (tools / 'editor_strategies.js').read_text(encoding='utf-8')
    code += '\n' + (tools / 'proof_identity.js').read_text(encoding='utf-8')
    code += '\n' + (tools / 'editor_origins.js').read_text(encoding='utf-8')
    if standalone:
        # Use the same portrait as the interactive guide, even when offline.
        badge = (tools.parent / 'public/assets/proof-badge.css').read_text(encoding='utf-8')
        badge = badge.replace('url("ada-logo.png")', 'var(--ada-qed-portrait)')
        html = once(html, '</head>', '<style data-editor-only>\n' + badge + '\n</style>\n</head>')
        code += """\ndocument.documentElement.style.setProperty('--ada-qed-portrait',
 'url("'+document.getElementById('library-portrait').textContent.trim()+'")');\n"""
    else:
        html = html.replace('href="../assets/proof-badge.css"', 'href="../assets/proof-badge.css?v=5"')
    style = (tools / 'editor_strategies.css').read_text(encoding='utf-8')
    code = once(code, '__STRATEGY_STYLE__', json.dumps(style))
    marker = 'let proofRecord=null,proofRefreshTimer;'
    html = once(html, marker, code.replace('__STRATEGY_GUIDE__', guide) + marker)
    marker = " ['Dependence graph…','dependence',openDependence],"
    html = once(html, marker, " ['Proof strategies…','history',openProofStrategies],\n" + marker)
    html = once(html, "if(!states.some(x=>x&&x!=='unchecked'))return null;",
                "if(!states.some(Boolean))return null;")
    html = once(html, ' return {context,keys,codes,edges,seal}',
                ' return packStrategies(view,packOrigins(view,{context,keys,codes,edges,seal}))')
    marker = ' invalidateProofs(view,changed);\n return view\n}'
    if html.count(marker) != 2:
        raise ValueError('Check proof invalidation boundaries')
    for hook in ('readOrigins(view,record,fresh);readStrategies(view,record)',
                 'projectOrigins(base,view,diff);projectStrategies(base,view,matches)'):
        html = html.replace(marker, f' invalidateProofs(view,changed);\n {hook};\n return view\n}}', 1)
    if 'function libraryProofView(stats)' in html:
        marker = 'if(!stats.prerequisites)for(let i=1;i<layout.units.length;i++)view.children[i-1].add(i);'
        html = once(html, marker, marker + '\n retainStrategies(view);retainOrigins(view);')

    # An expanded proof has a separate check result from the search. Pass
    # only its observed strategy across that boundary, after both succeed.
    html = once(html, ' finishResult(checked,m);', ''' checked.searchOutcomes=new Map([[i,compactStrategy((compact?.m||m).rows[at])]]);
 finishResult(checked,m);''')
    marker = '     active.insertedPython=inserted;'
    html = once(html, marker, marker + '''
     done.searchOutcomes=new Map();
     for(const {index,result,paragraph} of blocks)if(paragraph)
       done.searchOutcomes.set(result,selectedStrategy(done.original.rows[index]));''')
    html = once(html, 'function recordCheckedProofs(base){', 'function recordCheckedProofs(base,accepted){')
    html = once(html, '   recordCheckedProofs(localBase)', '   recordCheckedProofs(localBase,done.searchOutcomes)')
    marker = ' setProofView(view);\n save()\n}\nfunction restoreProofs(){'
    html = once(html, marker, ''' const generated=checkedStrategies(view,base.display,accepted);
 setProofView(view);
 save();
 if(generated)onGeneratedProof?.()
}
function restoreProofs(){''')
    if 'function insertBatchProof(done,m)' in html:
        # Deleting the paragraphs clears all verdicts. Keep only their
        # fingerprints so Undo can restore the corresponding badges.
        marker = 'const bare=newProofView(next.layout);'
        html = once(html, marker, marker + '\n         retainOrigins(bare);')
        # Streaming editor. Commit each checked item immediately, even on Stop.
        html = once(html, 'runProofBatch(b,{change,value:header.value});',
                    'runProofBatch(b,{change,value:header.value,outcome:compactStrategy(m.rows[g.start])});')
        html = once(html, 'proposalValue:proposal?.value};',
                    'proposalValue:proposal?.value,outcome:proposal?.outcome};')
        marker = '   setProofView(view);\n   editor.dispatch({effects:proofVerdicts.of(savedVerdicts(view))})'
        html = once(html, marker, '''   const generatedUnit=byClaim.get(b.targets[b.index].claim);
   markGenerated(view,generatedUnit);
   putStrategy(view,generatedUnit,done.outcome);
''' + marker)
    else:
        # Older standalone editor. All accepted targets commit together.
        html = once(html, 'accepted.push({claim,change,value:header.value})',
                    'accepted.push({claim,change,value:header.value,outcome:naming?null:compactStrategy(m.rows[g.start])})')
        marker = ' finishResult({...done,batch:null,prior:null,revision,manual:false,meta:structure(editor.state.doc).rows},m);'
        html = once(html, marker, ''' done.searchOutcomes=new Map(accepted.map(t=>[b.mapLine(t.claim),t.outcome]));
''' + marker)
    # Let the user see the origin on the rendered QED, never in raw text.
    marker = 'function visualDecorations(view){\n const {doc,selection}=view.state,ranges=[];'
    html = once(html, marker, marker + """
 const qeds=(active.displays.renderAll||active.displays.enabled)&&generatedEndings(doc);""")
    marker = "     if(busy.has(n)||(!active.displays.renderAll&&row.cmd==='notation')||row.waiting&&!row.cluster)continue;"
    html = once(html, marker, marker + """
     const end=qeds&&qeds.get(i);
     if(end&&end.to>=visible.from&&end.to<=visible.to)
       ranges.push(Decoration.widget({widget:new GeneratedProofMark(end.index,view.state),side:1}).range(end.to));""")
    marker = ' page.refresh=refresh;refresh();return wrapper'
    html = once(html, marker, """ page.refreshOrigin=()=>{
   const positions=generatedEndings(view.state.doc);
   for(const {step,box} of entries)if(step.cmd==='qed'){
     const node=box.querySelector('.fitchSentence'),badge=node.querySelector('.adaQedBadge');
     const end=positions?.get(step.physical);
     // The Fitch heading carries the grade. QED opens a generated proof's certificate.
     const code=end?.to===step.to?proofCode(liveStructure(view.state),badgeView(view.state.doc),end.index):'';
     if(!code.endsWith('A'))badge?.remove();
     else if(!badge||badge.dataset.saturationBadge!==code||badge.dataset.proofUnit!==String(end.index)){
       badge?.remove();node.append(proofUnitBadge(end.index,code))
     }
   }
 };
 page.refreshOrigin();
""" + marker)
    marker = '   if(update.docChanged||update.selectionSet)chosenProof=null;'
    html = once(html, marker, marker + """
   if(update.transactions.some(t=>t.effects.some(e=>e.is(proofVerdicts))))
     for(const page of update.view.dom.querySelectorAll('.fitchPage'))page.refreshOrigin?.();""")
    for call, box, row in [('appendWrittenSteps(box,parts,fitch,i);','box','i'),
                           ('appendWrittenSteps(view,parts,false,g.start);','view','g.start')]:
        html = once(html, call, call + f'\n generatedPreview({box},{row});')
    # The status button continues to explain the saved attribution.
    html = once(html, 'function theoremBadgeSet(rows,folds,verdicts){',
                """function theoremBadgeSet(rows,folds,verdicts,doc){
 const view=doc&&proofRecord?.doc===doc?proofRecord.view:null;
 const generated=new Set();
 for(const index of view?.generated||[])generated.add(view.layout.units[index].claim);""")
    html = once(html, 'return theoremBadgeSet(rows,folds,verdicts)',
                'return theoremBadgeSet(rows,folds,verdicts,tr.newDoc)')
    html = once(html, "state,verdict?.message||'',body,collapsed,",
                r"""state,[verdict?.message,
     generated.has(i)?'Proof generated by [ADA].':view&&state==='confirmed'?'No [ADA] generation recorded.':''
   ].filter(Boolean).join('\n'),body,collapsed,""")
    # A definition is complete when its equation is complete. The pinned
    # verifier and Python export still require the ordinary introduction
    # command. Supply it on opening an editable file, including modern files
    # with a mixture of explicit and implicit introductions. Imports keep
    # their original command positions and proof identities.
    html = once(html, 'if(settings?.definitionParagraphs||!hasNamingHeaders(doc.toString()))return doc;',
                'if((!foldOwner&&settings?.definitionParagraphs)||!hasNamingHeaders(doc.toString()))return doc;')
    marker = 'const rows=changedStructure(tr).rows,edits=headingChanges(rows,tr);'
    html = once(html, marker, marker + '\n const names=[];')
    start = html.index(" if(tr.isUserEvent('input.type')", html.index('function formatHeadings(tr)'))
    end = html.index(' renumberReferences(tr,rows,edits);', start)
    html = html[:start] + """ if(tr.isUserEvent('input')||tr.isUserEvent('delete')||nbContinuation(tr)){
   const previous=structure(tr.startState.doc).rows,seen=new Set();
   tr.changes.iterChangedRanges((a,b,c,d)=>{
     for(let j=tr.newDoc.lineAt(c).number-1;j<tr.newDoc.lineAt(d).number;j++){
       const row=rows[j];
       if(seen.has(j)||row?.cmd!=='introduce'||row.depth||!row.proofBadge||row.waiting)continue;
       seen.add(j);
       const edit=namingInsertion(row);
       if(!edit)continue;
       if(row.proofGroup){
         // Update only a verbatim one-step introduction of the previous
         // equation. An authored proof or a simultaneous proof edit stays
         // intact and must independently establish the revised equation.
         const at=tr.changes.invertedDesc.mapPos(row.line.from,-1);
         const prior=previous[tr.startState.doc.lineAt(at).number-1],g=row.proofGroup;
         if(prior?.cmd!=='introduce'||!prior.proofGroup?.naming||!g.naming||
            g.start!==j+1||g.end!==g.start||!g.closed)continue;
         const old=namingInsertion(prior)?.insert,line=rows[g.start].line;
         if(!old||old===edit.insert||old.slice(1)!==line.text||tr.changes.touchesRange(
            previous[prior.proofGroup.start].line.from,previous[prior.proofGroup.end].line.to))continue;
         edits.push({from:line.from,to:line.to,insert:edit.insert.slice(1)})
       }else{
         if(d===c||tr.isUserEvent('input.notebook.delete'))continue;
         edits.push(edit)
       }
       names.push(j)
     }
   })
 }
""" + html[end:]
    marker = ' // One undo restores both the text and the previous sequence.'
    html = once(html, marker, ''' if(names.length){
   const changes=EditorState.create({doc:tr.newDoc}).changes(edits),doc=changes.apply(tr.newDoc);
   const claims=names.map(j=>doc.lineAt(changes.mapPos(tr.newDoc.line(j+1).from)).number-1);
   return [tr,{changes,sequential:true,effects:namingClaims.of(claims)}]
 }
''' + marker)
    marker = ' checkpoint(update.state.doc);'
    html = once(html, marker, ''' for(const tr of update.transactions)for(const e of tr.effects)
   if(e.is(namingClaims)){
     recordNamingClaims(e.value);
     // Wait until CodeMirror has committed this edit. Restoring naming
     // proofs from a file has its own path and must not trigger uploads.
     const owner=active;
     queueMicrotask(()=>{if(active===owner)onGeneratedProof?.()})
   }
''' + marker)
    marker = ' const next=structure(tr.newDoc).rows;\n renumberReferences(tr,next,edits);'
    html = once(html, marker, ''' if(foldOwner)loadedNames.set(foldOwner,changes.map(edit=>
   tr.newDoc.lineAt(tr.changes.mapPos(edit.from,-1)).number-1));
''' + marker)
    marker = ' setProofView(view);showProofView(view,true)\n}'
    html = once(html, marker, ''' setProofView(view);recordNamingClaims(loadedNames.get(active));loadedNames.delete(active);
 showProofView(view,true)
}''')
    # Compare any pending local edits against the old imports first. Once
    # the resolver changes, only the written proof identifies its author.
    marker = ' active.imports=items;cacheImports(items);'
    html = once(html, marker, ' currentProofView();\n' + marker)
    marker = "     view.states=view.states.map(s=>s?'review':'');setProofView(view)"
    html = once(html, marker, """     view.states=view.states.map(s=>s?'review':'');
     if(proofRecord.doc===doc)inheritOrigins(proofRecord.view,view);
     setProofView(view)""")
    marker = "   view.states=states.map(s=>s?'review':'');return view"
    html = once(html, marker, """   view.states=states.map(s=>s?'review':'');
   readOrigins(view,record,proofKeys(layout));
   if(record.keys.length===view.states.length)readStrategies(view,record);
   return view""")
    return html
