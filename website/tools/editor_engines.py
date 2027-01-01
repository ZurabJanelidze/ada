"""Add the editor's local proof-search preference to both interactive builds."""
from pathlib import Path

from build_reader import once


def proof_timer(html):
    """Show elapsed time in the slider label's space at every toolbar width."""
    html = once(html, '  <span id="timing"></span>\n', '')
    html = once(html, '<label for="limit">Proof search time</label>', '''<span id="proofTime">
    <label for="limit">Proof search time</label>
    <span id="timing" role="timer"></span>
    <span id="proofTimes" role="timer" hidden>
      <span>Find <span id="findTime"></span></span>
      <span>Check <span id="checkTime"></span></span>
    </span>
  </span>''')
    marker = '<h1 id="showProof" data-icon="list-checks">Proof output</h1>'
    html = once(html, marker, marker + '\n      <span id="outputTime" role="timer"></span>'
                '\n      <span id="timeLeft"></span>')
    # Keep the line countdown in Proof output, outside the flexible slider row.
    html = html.replace("$('#timing').textContent=", "$('#timeLeft').textContent=")
    timer = Path(__file__).with_name('editor_timer.js').read_text(encoding='utf-8')
    html = once(html, 'function clearClock(){', timer + '\nfunction clearClock(){\n finishProofPhase(running);\n showElapsed();')
    html = once(html, ' clearClock();if(!m.seconds)return;', ''' if(!m.seconds&&running?.id===m.id)finishProofPhase(running,m.findMillis);
 clearClock();
 if(!m.seconds){
   if(running?.id===m.id){
     startCheckClock();
     if(!running.team)proofLens.search(running,m)
   }
   return
 }''')
    marker = ' searching={started,id:m.id,line:m.line};'
    html = once(html, marker, marker + "\n if(task)startFindClock(task,started);\n if(task?.batch)return startBatchClock(task.batch,'Searching');")
    marker = '   const left=Math.max(0,seconds-(performance.now()-started)/1000);'
    html = once(html, marker, "   showElapsed('Searching',started);\n" + marker)
    html = once(html, "Math.ceil(left)+' s left'", "timeRemaining(left)+' left'")
    html = once(html, "reached the '+seconds+' s limit.", "reached the '+limitText(seconds)+' limit.")
    marker = ' sent={id:task.id,plan,key,importSet:task.importSet,boolean:task.boolean};'
    return once(html, marker, " if(typeof task.id==='number')startCheckClock();\n" + marker)


def checked_expressions(html):
    """Sample accepted ADA values on the strict pass, including fresh imports."""
    # Local requests use the document cache. Imports have a separate budget
    # with no cache, so forward only the request's display callback to them.
    marker = "                data=_prepare_document(boolean,imports,0 if getattr(self,'search_lines',None) is not None else seconds,"
    html = once(html, marker, """                import_search.check_sample=getattr(self,'check_sample',None)
""" + marker)
    html = once(html, "import_search if capture else report,",
                "import_search if capture or import_search.check_sample is not None else report,")
    marker = "    next_progress=0"
    html = once(html, marker, marker + """
    observer=getattr(report,'report' if prefix else 'memory',None)
    check_sample=getattr(observer,'check_sample',None) if draft is None else None
    # Seed more than one depth even for a brief proof, then pace the feed.
    initial_samples=6
    next_sample=0""")
    marker = "                    _present_step(row,scopes,prior_slot,A,before,ending,rows,body)"
    # Use the exact expression already prepared for the editor's popup.
    # Throttle before crossing into JS and keep the full spelling.
    return once(html, marker, marker + """
                    if (check_sample is not None and row['status']=='ok' and not row.get('restored')
                            and kind in ('assume','axiom','definition','introduce','theorem','conclude','compute','prove','qed')
                            and monotonic() >= next_sample):
                        expression=row.get('displayValue') or row.get('value')
                        if isinstance(expression,str) and '[' in expression:
                            if initial_samples:
                                initial_samples-=1
                            else:
                                next_sample=monotonic()+.25
                            try:
                                check_sample(expression)
                            except Exception:
                                check_sample=None""")


def search_display(html):
    """Only interactive editor workers report samples. No manuscript or checker data is changed."""
    html = checked_expressions(html)
    # Search and verification share the interactive worker. An exception
    # can unwind the search timer before the worker receives the traceback.
    marker = "   }catch(err){emit({kind:'failed',id:m.id,message:stage+' failed. '+String(err).slice(-1000)})}"
    html = once(html, marker, r"""   }catch(err){
     const trace=String(err);
     const search=/File "(?:[^"\n]*\/)?ada_(?:search|anna|cole|lisa|jake|iris|tess|saturation|cooperate|milo)\.py"/.test(trace);
     const activity=search?'Proof search':stage;
     emit({kind:'failed',id:m.id,message:activity+' failed. '+trace.slice(-1000)})
   }""")
    assets = Path(__file__).parent
    marker = '<div id="toast" hidden role="status"></div>'
    html = once(html, marker, marker + '\n' + (assets.parent/'src/editor/proof_lens.html').read_text(encoding='utf-8'))
    style = (assets/'editor_lens.css').read_text(encoding='utf-8')
    script = (assets/'editor_lens.js').read_text(encoding='utf-8')
    html = once(html, '</head>', '<style data-editor-only>\n' + style + '</style>\n</head>')
    marker = "     py.globals.set('_search_event',(line,seconds)=>emit({kind:'search',id:m.id,line,seconds}));"
    html = once(html, marker, """     let sampleLine=null,findStart=null;
     py.globals.set('_search_event',(line,seconds)=>{
       const now=performance.now();
       const findMillis=!seconds&&findStart!==null?now-findStart:undefined;
       findStart=seconds?now:null;
       sampleLine=seconds?line:null;
       emit({kind:'search',id:m.id,line,seconds,findMillis})
     });
     py.globals.set('_search_sample',expression=>{
       if(sampleLine!==null)emit({kind:'search-sample',id:m.id,line:sampleLine,expression})
     });
     py.globals.set('_check_sample',expression=>{
       if(sampleLine===null&&m.watchCheck&&typeof m.id==='number')emit({kind:'check-sample',id:m.id,expression})
     });""")
    marker = "        cache.batch_partial=data.get('batchPartial',False)"
    html = once(html, marker, marker + """
        cache.search_sample=_search_sample if data.get('watchSearch') else None
        cache.check_sample=_check_sample if data.get('watchCheck') and isinstance(data['id'],int) else None""")
    marker = " message.searchEngine=task.batch?.searchEngine??selectedSearchEngine();"
    html = once(html, marker, marker + """
 if(typeof task.id==='number'&&!inPage){
   message.watchCheck=true;
   if(task.seconds>0)message.watchSearch=true
 }""")
    marker = "   if(m.kind==='search'){searchEvent(m);return}"
    html = once(html, marker, marker + """
   if(m.kind==='search-sample'){
     if(running?.id===m.id&&searching?.id===m.id&&searching.line===m.line&&
        running.revision===revision&&running.importSet===importSet)proofLens.sample(m.expression);
     return
   }
   if(m.kind==='check-sample'){
     if(running?.id===m.id&&!searching&&running.revision===revision&&running.importSet===importSet)
       proofLens.checked(m.expression);
     return
   }""")
    marker = "function clearClock(){"
    html = once(html, marker, script + '\n' + marker + '\n proofLens.settle();')
    marker = " searching={started,id:m.id,line:m.line};"
    html = once(html, marker, marker + """
 if(task){
   proofLens.begin(task,index,label,started);
   if(!task.team)proofLens.search(task,m)
 }""")
    return html


def engine_picker(html):
    # Keep the chosen engine for every step within this batch.
    marker = " if(same)message.previous=sent.id;"
    html = once(html, marker, """ message.searchEngine=task.batch?.searchEngine??selectedSearchEngine();
 if(task.seconds>0)message.leoObservations=searchObservationNumbers(
   task.batch?.meta??(task.single?.doc?structure(task.single.doc).rows:task.meta));
""" + marker)
    # A look-ahead worker sees the original batch snapshot. Cooperative
    # lanes on the same proof use exactly the lead worker's addresses.
    marker = '       boolean:b.boolean,searchEngine:job.engine,seconds,watchSearch:true,batchPartial:true,'
    html = once(html, marker, marker + '\n       leoObservations:searchObservationNumbers(b.snapshot.meta),')
    marker = '     boolean:packet.boolean,searchEngine:slot.engine,'
    html = once(html, marker, '     leoObservations:packet.leoObservations,\n' + marker)
    marker = "        cache.batch_partial=data.get('batchPartial',False)"
    html = once(html, marker, marker + """
        cache.leo_observations=tuple(data.get('leoObservations') or ())
        cache.search_engine=data.get('searchEngine') if data.get('searchEngine') in ('anna','cole','lisa','jake','iris','tess') else 'leo'""")
    # Keep already verified deductions. A cached miss must not prevent an
    # explicit retry with a different engine at the same time limit.
    marker = "                if seconds!=self.seconds and row['status']=='miss':"
    # A changing batch budget cannot retry an excluded line. Keep its
    # prefix, including any strict derivations that follow that miss.
    html = once(html, marker, """                if row['status']=='miss' and (not getattr(self,'batch_partial',False) or
                        getattr(self,'search_lines',None) is None or str(new[0]) in self.search_lines) and (seconds!=self.seconds or
                        getattr(self,'search_engine','leo')!=getattr(self,'previous_engine','leo')):""")
    marker = "            self.seconds=seconds"
    html = once(html, marker, marker + "\n            self.previous_engine=getattr(self,'search_engine','leo')")
    style = Path(__file__).with_suffix('.css').read_text(encoding='utf-8')
    html = once(html, '</head>', '<style data-editor-only>\n' + style + '</style>\n</head>')
    # Keep the frozen editor template unchanged. Both interactive builds
    # use the same label in the toolbar, the manual and command hints.
    html = once(html, 'Time limit per proof search, in seconds', 'Proof search time')
    html = once(html, 'Allow up to 10 minutes per step or whole proof. Slide to zero to stop.',
                'Manual searches can use up to 10 hours. Automatic searches can use up to 10 minutes. Slide to zero to stop.')
    html = once(html, '''// One budget per proof search. Runtime start-up, imports and ordinary proof
// checks do not use the user's search time.''',
                '''// Individual searches have their own budgets. Compute all proofs uses a shared deadline.''')
    html = once(html, '<b>Proof limit</b>', '<b>Proof search time</b>')
    html = once(html, '«Proof limit»', '«Proof search time»')
    html = once(html, 'a positive proof limit', '<b>Proof search time</b> above zero')
    marker = '  <label for="limit">Proof<span> limit</span></label>'
    html = once(html, marker, '''  <label for="searchEngine">Engine</label>
  <select id="searchEngine" aria-label="Proof search engine" aria-describedby="searchEngineHelp" autocomplete="off">
    <option value="leo">Leo v22</option>
    <option value="anna">Anna v4</option>
    <option value="cole">Cole v1</option>
    <option value="lisa">Lisa v1</option>
    <option value="jake">Jake v1</option>
    <option value="iris">Iris v2</option>
    <option value="tess">Tess v1</option>
  </select>
  <span hidden id="searchEngineHelp">Leo tries available observations first and checks for a proof with lower complexity within the search time. Anna ranks rules by relevance, combines local deductions and can strengthen an induction hypothesis. Cole tries easy proofs first. Lisa follows Anna’s approach and tries scoped rule chaining earlier. Jake indexes fully applied terms. Iris uses compressed expressions throughout automatic search, including compact forms of equality and disjunction. Jake and Iris always require saturated proofs. Tess uses v60 or later to rewrite independent selections in one deduction, including premises needed for a single conclusion. All engines use the same proof checker. In the Proof menu you can assign a different engine to each parallel stream.</span>
  <label for="limit">Proof search time</label>''')
    html = search_display(proof_timer(html))
    marker = 'function busy(flag){'
    html = once(html, marker, marker + "\n $('#searchEngine').disabled=flag;refreshMiloPicker();refreshStreamEngines();")
    marker = "const limit=$('#limit'),insertToggle=$('#insertSteps');"
    return once(html, marker, marker + """
// Keep the choice with editor preferences, outside manuscripts and proof data.
const enginePicker=$('#searchEngine');
function selectedSearchEngine(){
 return Array.from(enginePicker.options).some(o=>o.value===store.searchEngine&&!o.disabled)?store.searchEngine:'leo'
}
// Only a retrieval preference. Keep thresholds and classifications out of
// the verification plan. Older standalone builds have no display ranks.
function searchObservationNumbers(rows){
 if(!rows||typeof observedAddresses!=='function')return;
 const nums=displayNumbering(rows);
 if(nums.hasObservations)return [...observedAddresses(rows,nums.depthLabels).keys()]
}
// Preserve the default and all stream assignments across kernel switches.
// A disabled Tess lane follows the displayed default until a compatible kernel is active.
function fitEngineToKernel(picker,preferred,fallback){
 const tess=picker.querySelector('option[value=tess]');
 tess.disabled=!['60','61','62','63','64','65'].includes(kernelVersion);
 tess.title=tess.disabled?'Select v60 or later in Proof to use Tess.':'Simultaneous rewriting';
 picker.value=preferred;
 if(picker.selectedIndex<0||picker.selectedOptions[0].disabled)picker.value=fallback
}
function refreshKernelEngines(){
 fitEngineToKernel(enginePicker,store.searchEngine,'leo');
 for(const picker of document.querySelectorAll('#streamEngines select'))
   fitEngineToKernel(picker,picker.dataset.preference,'');
 refreshMiloPicker();
 refreshStreamEngines()
}
enginePicker.title=$('#searchEngineHelp').textContent;
if(!Array.from(enginePicker.options).some(o=>o.value===store.searchEngine))store.searchEngine='leo';
fitEngineToKernel(enginePicker,store.searchEngine,'leo');
enginePicker.onchange=()=>{
 if(!enginePicker.disabled&&!enginePicker.selectedOptions[0]?.disabled&&enginePicker.value!==store.searchEngine){
   store.searchEngine=enginePicker.value||'leo';
   save()
 }
 enginePicker.value=selectedSearchEngine();
 refreshMiloPicker();refreshStreamEngines()
};""")
