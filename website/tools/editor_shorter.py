"""Add proof comparison to both interactive editors only."""
from pathlib import Path
from build_reader import once
from editor_proof_cost import install as measure


def install(html):
    html = measure(html)
    js = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    js += '\n' + Path(__file__).with_name('editor_revision.js').read_text(encoding='utf-8')
    html = once(html, 'function batchAvailable(){', js + '\nfunction batchAvailable(){')
    def after(marker, body):
        nonlocal html
        html = once(html, marker, marker + '\n ' + body)
    # Use exactly the same treatment of comments and paragraph breaks as Polish.
    first = html.index(' // Keep blank rows, headings and paragraph starts between deductions.')
    end = html.index(' const from=meta[g.start].line.from,to=meta[g.end].line.to;', first)
    notes = html[first:end]
    html = once(html, notes, ' retainProofNotes(parts,meta,g);\n')
    marker = 'function polishedParagraph(doc,meta,g){'
    html = once(html, marker, 'function retainProofNotes(parts,meta,g){\n' + notes + '}\n' + marker)
    after('function busy(flag){', """if($('#shorterProof'))$('#shorterProof').disabled=$('#shorterAll').disabled=flag;
 if($('#improveProof'))$('#improveProof').disabled=flag;
 if($('#reviseAllProofs'))$('#reviseAllProofs').disabled=flag;""")
    after('function dispatchCheck(){', '''if(forceRequest?.shorter){
   const {shorter}=forceRequest;forceRequest=false;queued=false;
   applyShorter(shorter);return
 }''')
    after('function finishResult(done,m){', 'if(done.shorter){finishShorter(done,m);return}')
    after('   recordCheckedProofs(localBase,done.searchOutcomes)', '  selectedSearchTotals(done,m);')
    after(' const at=task?sent.plan.numbers.indexOf(m.line):-1;',
          'if(task&&!task.batch)(task.searchNumbers??=new Set()).add(String(m.line));')
    # Applying a reviewed edit must not also fill unrelated subproofs.
    html = once(html, 'if(!done.single&&!m.importError&&fillSubproofResults(done,m))',
                'if(!done.compared&&!done.single&&!m.importError&&fillSubproofResults(done,m))')
    for marker in ('function boot(){', 'function restoreProofs(){', 'function broken(msg){'):
        after(marker, 'closeComparison(running);')
    after("function stopCheck(msg='Check stopped. Your source is unchanged.',timedOut=null){",
          "if(running?.comparison){closeComparison(running);running=null}")
    after('function edited(update){', '''if(running?.comparison&&!applying){
   const current=running;
   queueMicrotask(()=>{if(running===current)stopCheck('Proof comparison stopped because the manuscript changed.')})
 }''')
    after('limit.onchange=()=>{\n save();', 'if(running?.comparison||running?.shorter)return;')
    return html
