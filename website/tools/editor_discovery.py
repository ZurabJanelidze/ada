"""Wire theorem creation into the interactive editors, outside the publication checker."""
from pathlib import Path

from build_reader import once


def theorem_creation(html):
    path = Path(__file__)
    style = path.with_suffix('.css').read_text(encoding='utf-8')
    script = path.with_suffix('.js').read_text(encoding='utf-8')
    html = once(html, '</head>', '<style data-editor-only>\n' + style + '</style>\n</head>')
    # Only the strict prefix can supply laws. The worker returns recipes, never
    # proof handles for proposed results. Replay uses the regular editor path.
    marker = "        delta['reusedImports']=cache.reused_imports"
    html = once(html, marker, marker + """
        if data.get('createTheorem') and cache.batch_partial:
            from ada_discovery import discover
            delta['discoveries']=discover(cache, data['createTheorem'],
                                          exclude=data.get('exclude', ()), report=_search_event)
        if data.get('checkNovelty'):
            from ada_discovery import repeated_later
            delta['duplicate']=repeated_later(cache, **data['checkNovelty'])""")
    marker = 'function edited(update){'
    html = once(html, marker, script + '\n' + marker + """
 const creation=running?.discovery||forceRequest?.discovery;
 if(creation&&!applying)queueMicrotask(()=>{
   if(running?.discovery===creation||forceRequest?.discovery===creation){
     stopCheck('Theorem search stopped because the manuscript changed.');
     if(store.auto&&active===creation.owner)autoTimer=setTimeout(checkAfterEdit,180)
   }
 });""")
    marker = 'EditorState.transactionFilter.of(completeEasyCommand),'
    html = once(html, marker, marker + 'EditorState.transactionFilter.of(createTheoremCommand),')
    marker = '   if(update.docChanged||update.selectionSet)chosenProof=null;'
    html = once(html, marker, marker + '\n   listenForTheorem(update);')
    marker = 'function dispatchCheck(){'
    html = once(html, marker, marker + """
 if(forceRequest?.discovery){
   const {discovery}=forceRequest;forceRequest=false;queued=false;
   runDiscovery(discovery);return
 }""")
    marker = ' if(running?.batch||forceRequest?.batch)return;'
    html = once(html, marker, marker + """
 const discovery=running?.discovery||forceRequest?.discovery;
 if(discovery){
   if(running?.edit||!store.proofSeconds||discovery.seconds===store.proofSeconds)return;
   discovery.seconds=store.proofSeconds;
   if(running?.discovery){
     forceRequest={discovery};queued=true;
     boot();busy(true)
   }
   return
 }""")
    marker = 'function finishResult(done,m){'
    html = once(html, marker, marker + '\n if(done.discovery){finishDiscovery(done,m);return}')
    # A new edit invalidates a proposal, including any temporary proof links.
    html = once(html, '!running?.batch&&!forceRequest?.batch&&localEdit(update,after)',
                '!running?.batch&&!forceRequest?.batch&&!creation&&localEdit(update,after)')
    marker = ' <h3>Proof search</h3>'
    return once(html, marker, marker + """
 <p>Type <b>Create a theorem.</b> on its own line in a theory. Ada looks for a short consequence of the preceding axioms, definitions and proved results, including inherited results. In the editor chat the same command uses the end of the manuscript. The selected engine and <b>Proof search time</b> apply. Ada excludes direct applications and favours proofs with more deductions. This estimates difficulty within this theory. Review the checked proof, ask for another proposal or insert the theorem and proof together. Undo removes the insertion.</p>""")
