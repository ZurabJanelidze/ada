"""Install Leo's argument controls in the interactive source editor."""
from pathlib import Path
import re


def install(html, once):
    path = Path(__file__)
    js = path.with_suffix('.js').read_text(encoding='utf-8')
    css = path.with_suffix('.css').read_text(encoding='utf-8')
    anchor = ' let result=math.expand(raw);if(result===raw)return false;'
    html = once(html, anchor, r''' if(!expr&&leoArgumentInput()){
   if(raw==='\\proof'||raw==='\\qed')return leoSourceProofMacro(view,raw);
   if(leoDepthCommand.test(raw)&&structure(state.doc).rows[line.number-1]?.paragraph)return false
 }
''' + anchor)
    # Cursors and text ranges follow the physical clauses. Look up checked
    # results and reference scope with the matching logical step index.
    html = once(html, "const index=g.steps.findIndex(s=>s.from>=pos);",
                "const index=g.steps.indexOf(leoSourceSteps(g).find(s=>s.from>=pos));")
    html = once(html, " return row.steps?.find(t=>pos>=t.from&&(pos<=t.to||t===row.steps.at(-1)&&!t.raw.endsWith('.')))",
                """ const steps=row.steps&&leoSourceSteps(row);
 return leoDetachedAt(row,pos)??steps?.find(t=>pos>=t.from&&(pos<=t.to||t===steps.at(-1)&&!t.raw.endsWith('.')))""")
    html = once(html, "pos<row.steps.at(-1)?.to", "pos<leoSourceSteps(row).at(-1)?.to")
    html = once(html, "row.steps?.findLastIndex(s=>s.from<pos)??-1", "leoStepIndexAt(row,pos,true)")
    html = once(html, "Math.max(0,row.steps.findLastIndex(s=>s.from<=pos))",
                "leoStepIndexAt(row,pos,false,true)")
    anchor = 'class LineNo extends GutterMarker{'
    html = once(html, anchor, js + '\n' + anchor)
    html = once(html, '</head>', '<style>\n' + css + '</style>\n</head>')
    html = once(html, 'numbering,structureState,', 'numbering,argumentControls,leoWordHistory,structureState,')
    html = once(html, 'function syncTextStyles(){', 'function syncTextStyles(){\n syncLeoRewrite();')
    # A change of reader can change sentence boundaries without changing a
    # single character in the document. Rebuild structure before redisplay.
    html = once(html, ' active.displays=next;\n if(next.writer',
                """ const changeReader=(active.displays?.writer==='leo')!==(next.writer==='leo');
 active.displays=next;
 if(changeReader){
   docMaps=new WeakMap();
   languageCache=null;
   vocabulary=null
 }
 if(next.writer""")
    # Source decorations are computed before update listeners. Mark the
    # committed author's text before painting either editing surface.
    anchor = "new EditorView({state,parent:$('#editor')})"
    html = once(html, anchor, """new EditorView({state,parent:$('#editor'),dispatchTransactions(transactions,view){
     for(const tr of transactions)if(tr.docChanged)rememberManuscriptEdit(tr);
     view.update(transactions)
   }})""")
    anchor = 'function edited(update){'
    for module in ('manuscript_authorship.js', 'leo_rewrite.js'):
        html = once(html, anchor, path.with_name(module).read_text(encoding='utf-8') + '\n' + anchor)
    # Goal requests are inner sentences, whereas the ordinary Prove
    # expansion owns a whole source line. Reuse its replay and undo path.
    anchor = 'function startInsertion(done,m,selected,explicit=false,prose=true){'
    html = once(html, anchor, path.with_name('leo_goal_insert.js').read_text(encoding='utf-8') + '\n' + anchor)
    html = once(html, ' const plan=expansion(done.meta,m.rows,selected,prose);',
                ''' const plan=expansion(done.meta,m.rows,selected,prose)||
   prose&&leoGoalExpansion(done.meta,m.rows,selected);''')
    html = once(html, 'if(!store.checkAfterSearch&&!done.fullCheck&&deferExpansion(',
                'if(!plan.goals&&!store.checkAfterSearch&&!done.fullCheck&&deferExpansion(')
    # Reuse the worker's just-completed proof handles during transcription.
    # Rechecking unrelated requests with search disabled loses their verdicts.
    html = once(html, ' const result=prior?.m;\n const base=prior&&prior.done.id===sent?.id&&result.localRaw',
                ''' const result=prior?.m||(task.plan?.goals&&task.original);
 const base=result&&(prior?.done.id??result.id)===sent?.id&&result.localRaw''')
    html = once(html, ' if(!after||after.length!==plan.meta.length)return false;',
                ''' if(!after||after.length!==plan.meta.length)return false;
 if(plan.goals&&!leoGoalResults(before,after,plan))return false;''')
    html = once(html, "else if(done.manualInsertion)chooseView('source');",
                "else if(done.manualInsertion&&!done.plan.goals)chooseView('source');")
    html = once(html, "     if(row.waiting||!['compute','prove'].includes(row.cmd))continue;",
                """     if(row.paragraph?.leo&&row.steps.some(s=>s.cmd==='prove'&&!s.waiting&&from<s.to&&s.to<=to))
       completed.add(i);
     if(row.waiting||!['compute','prove'].includes(row.cmd))continue;""")
    html = once(html, " }else if(!done.single&&!m.importError){\n   const batch=done.fullCheck,selected=",
                """ }else if(done.single&&!done.single.automatic&&!m.importError){
   const group=done.meta[done.single.i]?.proofGroup;
   if(!group&&done.single.find){
     const unit=done.layout?.units.find(u=>u.claim===done.single.i);
     if(unit&&wholeRequest(done.layout,unit)&&startInsertion(done,m,new Set(unit.rows)))return
   }
   if(store.insertSteps&&group?.leo&&group.steps.some(s=>s.cmd==='prove')&&
      startInsertion(done,m,new Set(group.steps.map(s=>s.physical))))return
 }else if(!done.single&&!done.argumentRequest&&!m.importError){
   const batch=done.fullCheck,selected=""")
    from leo_fitch import install as fitch
    from leo_demand import install as on_demand
    return on_demand(manual_leo_checks(fitch(html, once), once), once)


def manual_leo_checks(html, once):
    """Apply the selected writer's policy to the editor's auto-check preference."""
    # Keep both writes to the persistent preference intact. Gate all reads,
    # including retry timers, status text and the two copies of the Proof menu.
    html = re.sub(r'\bstore\.auto\b(?!\s*(?:\?\?=|=(?!=)))', 'autoRecheckEnabled()', html)
    # The verification field is computed before editor.state is advanced.
    # Use the same document as the eventual check when marking work pending.
    html = once(html, 'if(autoRecheckEnabled()&&text&&priorLine.text!==rows[cut].line.text)',
                'if(autoRecheckEnabled(tr.newDoc)&&text&&priorLine.text!==rows[cut].line.text)')
    html = once(html, 'function syncAutoRecheck(){', """function autoRecheckEnabled(doc=editor?.state.doc){
 return store.auto&&!argumentPaper(doc)
}
function syncAutoRecheck(){
 const toggle=$('#autoRecheck');
 toggle.disabled=argumentPaper(editor?.state.doc);
 toggle.title=toggle.disabled?'Leo checks proofs on request. Choose Confirm or Check edit.':
   'Automatically recheck edits and affected proofs';""")
    html = once(html, 'function setAutoRecheck(enabled){', """function setAutoRecheck(enabled){
 if(argumentPaper(editor?.state.doc))return;""")
    html = once(html, 'function autoRecheckItem(){', """function autoRecheckItem(){
 if(argumentPaper(editor?.state.doc))return ['Auto recheck off for Leo','circle-check',()=>{},'',true];""")
    html = once(html, 'function syncTextStyles(){', 'function syncTextStyles(){\n syncAutoRecheck();')
    # Skip stale automatic work even if it was queued before switching to
    # Leo. Explicit checks, search requests and Python replay also use the
    # same worker, so track the origin at the automatic entry points.
    html = once(html, 'function checkAfterEdit(){if(autoRecheckEnabled())requestCheck()}',
                'function checkAfterEdit(){if(autoRecheckEnabled())requestCheck(false,false,false,false,true)}')
    for call in ('if(autoRecheckEnabled()){if(!confirmedManuscript())requestCheck(false)}',
                 ('if(autoRecheckEnabled()&&!publicationKernel)requestCheck();'
                  if 'if(autoRecheckEnabled()&&!publicationKernel)requestCheck();' in html
                  else 'if(autoRecheckEnabled())requestCheck();'),
                 "s.result.status==='miss')))requestCheck()"):
        html = once(html, call, re.sub(r'requestCheck\((?:false)?\)', 'checkAfterEdit()', call))
    html = once(html, 'function requestCheck(manual=false,force=false,pythonReplay=false,uniformOnly=false){',
                '''let autoEditRequest=false;
function requestCheck(manual=false,force=false,pythonReplay=false,uniformOnly=false,autoEdit=false){
 autoEditRequest=autoEdit;''')
    html = once(html, ' forceRequest=force?{uniformOnly,pythonReplay:',
                ' forceRequest=force?.argumentHead!=null?force:force?{uniformOnly,pythonReplay:')
    html = once(html, ' running.fullCheck=!!force&&running.manual&&!running.pythonReplay;',
                ''' running.fullCheck=!!force&&force.argumentHead==null&&running.manual&&!running.pythonReplay;
 if(force?.argumentHead!=null){running.argumentRequest=force;running.seconds=0}''')
    html = once(html, 'importSet,manual:manualRequest,seconds:manualRequest?',
                'importSet,manual:manualRequest,autoEdit:autoEditRequest,seconds:manualRequest?')
    html = once(html, ' if(changeReader){\n   docMaps=new WeakMap();', """ if(changeReader){
   typedTheorem=null;
   if(next.writer==='leo'){
     const automatic=queued&&(forceRequest?.single?.automatic||!forceRequest&&autoEditRequest);
     if(automatic){queued=false;forceRequest=false}
     if((running?.autoEdit||running?.single?.automatic)&&!queued){
       boot();busy(false);setVerification()
     }else if(automatic&&!running){busy(false);setVerification()}
   }
   docMaps=new WeakMap();""")
    from manual_lines import install as manual_lines
    return manual_lines(html, once)
