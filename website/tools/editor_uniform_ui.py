"""Integrate the editor's advisory structure report and search restriction."""
from pathlib import Path

from build_reader import once


def uniform_ui(html):
    tools = Path(__file__).resolve().parent
    js = '\n'.join((tools / name).read_text(encoding='utf-8')
                   for name in ('structure-lines.js', 'editor_structure.js', 'editor_uniform_ui.js'))
    css = (tools / 'editor_uniform_ui.css').read_text(encoding='utf-8')

    def insert(marker, before='', after=''):
        nonlocal html
        html = once(html, marker, before + marker + after)

    insert('</head>', before='<style data-editor-only>\n' + css + '\n</style>\n')
    insert('  <button id="checkAfterSearch" role="switch"', before="""  <div id="badgeSearchControl">
    <label for="badgeSearch">Required badge</label>
    <select id="badgeSearch" autocomplete="off" aria-describedby="badgeSearchHelp">
      <option value="">Any</option>
      <option value="S">S</option>
      <option value="SI0">S with I0</option>
      <option value="SI1">S with I1</option>
      <option value="SI2">S with I2</option>
      <option value="I0">I0</option>
      <option value="I1">I1</option>
      <option value="I2">I2</option>
    </select>
    <label for="badgeBound" hidden>Maximum per replacement</label>
    <input id="badgeBound" hidden type="number" min="0" step="1" inputmode="numeric" placeholder="Any"
      title="Maximum number of argument occurrences passed on by each replacement. Leave blank for no limit.">
    <div id="badgeSearchHelp"></div>
  </div>
  <button id="uniformSearch" role="switch" aria-checked="true" aria-label="Uniform search"
    title="Require uniform steps and specialisation templates. Jake and Iris always require saturated proofs.">
    <span class="switch"></span><span>Uniform search</span></button>
  <button id="saturatedSearch" role="switch" aria-checked="false" aria-label="Saturated proofs only"
    title="Require saturation throughout new proofs, including specialisation templates. Jake and Iris always require saturation.">
    <span class="switch"></span><span>Saturated proofs only</span></button>
  <button id="standardSearch" role="switch" aria-checked="false" aria-label="Standard proofs only">
    <span class="switch"></span><span>Standard proofs only</span></button>
  <button id="checkUniformity" title="Check saturation, uniformity and replacement mappings without changing proof verdicts."><i data-i="list-checks"></i><span>Check saturation &amp; uniformity</span></button>
""")
    insert("'proofOptions','Proof',[", after="'badgeSearchControl','uniformSearch','saturatedSearch','standardSearch','checkUniformity',")
    insert('        <button type="button" disabled id="nextUnbadged"', before="""        <button type="button" hidden id="nextUnsaturated" aria-label="Next unsaturated line"><i data-i="circle-dashed"></i><span class="uniformLabel">Unsaturated</span><span class="uniformCount"></span></button>
        <button type="button" hidden id="nextNonuniform" aria-label="Next non-uniform line"><i data-i="triangle-alert"></i><span class="uniformLabel">Non-uniform</span><span class="uniformCount"></span></button>
""")
    insert("const afterSearchToggle=$('#checkAfterSearch');", before=js + '\n')
    insert('<span class="linecount"></span>', before='<span id="manuscriptStructure"></span>')
    insert('sourceProofState,statuses,verification,numbering,', after='structureState,')
    insert('function localSave(m){', after='\n captureStructure(m);')
    insert(' importSet++;vocabulary=null;libraryEntries=[];libraryOrigins={};', after="""
 stopStructureWorker();
 queueMicrotask(()=>{
   if(!editor||liveStructure())return;
   editor.dispatch({effects:structureEffect.of(null)});
   refreshStructureMarks(editor.state);
   scheduleStructure(350)
 });""")
    # Do not serialise proof transcripts, import entries and displays in
    # response to the isolated read-only worker's background request.
    insert("        prev=_session['result']", before="""        if data['id']=='structure' and 'rows' in output:
            fields=('kind','status','expressionStructure','uniformity','saturation',
                    'structureIncomplete','deferred','restored','searchDeferred','standard','freeSlots',
                    'pending','provisional','dependencies','proofOpen','replacementGrade')
            return json.dumps(dict(rows=[{k:r[k] for k in fields if k in r}
                                         for r in output['rows']]), ensure_ascii=True)
""")
    insert(' lineMarkerChange:u=>u.docChanged||',
           after='u.startState.field(structureState)!==u.state.field(structureState)||')
    insert("  const box=el('div','gutterbox '+this.status);", after="""
  const seal=editorStructureBadge(this.structural,'Line');
  if(seal)box.append(seal);""")
    insert('     if(busy.has(n)||(!active.displays.renderAll&&row.cmd===\'notation\')||row.waiting&&!row.cluster)continue;',
           before='     manuscriptStructureMarks(view.state,row,i,visible,ranges);\n')
    insert(' page.refresh=refresh;refresh();return wrapper', before=""" page.refreshStructure=()=>{
   const lines=liveStructure(view.state)?.report.structureLines;
   const values=[];
   for(const {step,box} of entries){
     const line=lines?.[step.physical],row=meta[step.physical];
     const value=lineCode(line,row.steps.indexOf(step));
     if(line?.steps?.[row.steps.indexOf(step)]!=null)values.push(value);
     setStructureBadge(box.querySelector('summary'),value,'Step')
   }
   if(!group.closed)values.push('?');
   const snapshot=liveStructure(view.state),source=badgeView(view.state.doc);
   const index=snapshot?.proofs.claims.get(group.claim);
   const badge=group.attached?proofCode(snapshot,source,index):
     group.closed?window.ADAStructure.combineBadges(values):null;
   setStructureBadge(headline,badge,'Proof')
 };
 page.refreshStructure();
""")
    insert("  const docRows=structure(editor.state.doc).rows;\n  let heading=names[r.kind];", after="""
  bar.dataset.structureLine=i;
  const structural=liveStructure()?.report.structureLines[i];
  if(docRows[i]?.steps){
    const k=docRows[i].steps.findIndex(s=>s.n===line.n);
    bar.dataset.structureStep=k;
    setStructureBadge(bar,lineCode(structural,k),'Step')
  }else setStructureBadge(bar,lineCode(structural),'Line');""")
    insert(" $('#checkAfterSearch').disabled=flag;", after="""
 refreshSearchFilters(flag);$('#checkUniformity').disabled=flag;""")
    insert(' <h3>Formulator clashes</h3>', before=""" <h3>Saturation and uniformity</h3>
 <p>Use <b>Show [ADA] expression</b> to inspect the current expression. In v60, disregard the empty brackets of one declaration of each local formulator in its scope, wherever that declaration occurs. The number of remaining empty bracket pairs is the <b>order</b>. An expression is <b>saturated</b> exactly when this number is zero. With earlier kernels the declaration must be directly on a statement line or directly among the premises or conclusions of an inference.</p>
 <p>A <b>uniform</b> expression fills the same places at every use of each formulator in its scope. For example, if <code>P()</code> is already declared, <code>M(P(),P())</code> is uniform but unsaturated. In <code>M(P(),P(a))</code> the two uses disagree, so the expression is neither. From v58 onward, the checker treats free slots in a plain template as filled by the supplied arguments. In v57, a positional template must reserve the same places consistently to be uniform.</p>
 <p>Use <b>Proof → Check saturation &amp; uniformity</b> to scan the current manuscript and its proofs, including folded proofs. In v60 an argument is saturated exactly when its complete expression and every replacement supplied in its deductions are saturated. This includes all subarguments. Proof verdicts stay unchanged. Click a marked line number for details, or use the <b>Unsaturated</b> and <b>Non-uniform</b> counts to move between lines. One line can appear in both counts.</p>
 <p>The badge combines three independent facts. <b>S</b> means saturated. Its number is the greatest number of argument occurrences passed on by one replacement, counting repetition. The number is zero when there are none. Read each replacement from left to right and list the original positions of the arguments it uses. <b>I0</b> means every list is empty or contains all argument positions once in their original order. Otherwise, <b>I1</b> means every list is strictly increasing. If that fails, <b>I2</b> means no list repeats a position. A repeated position removes the I qualifier. <b>A</b> means Ada generated every proof in question. Both the I qualifier and A can appear without S.</p>
 <p>Use <b>Proof → Required badge</b> to set a requirement for new proofs. For <b>S2I1A</b>, select <b>S with I1</b> and enter <b>2</b> as the maximum. More restrictive proofs also qualify. Leave the maximum blank for no numerical limit. The displayed badge reports the proof that Ada actually generated. Choose <b>Any</b> to remove this requirement. The other search settings still apply.</p>
 <p>In <b>Proof</b>, turn on <b>Standard proofs only</b> to restrict new searches to standard specialisations under v57 or later. Turn on <b>Saturated proofs only</b> to require every step and specialisation template to be saturated. You can combine the two settings. They apply to all search streams and leave existing proofs and their checks unchanged.</p>
 <p><b>Uniform search</b> is on by default. All engines and parallel streams require uniform steps when finding new proofs. Saturation implies uniformity, so this setting stays on while <b>Saturated proofs only</b> is active. Otherwise, turn it off to allow non-uniform steps with Leo, Anna, Cole, Lisa or Tess. Jake and Iris always require saturation, even when the switch is off. Warnings remain visible in both modes. Your choice is saved in this browser.</p>
""")

    # All main-worker jobs go through checkPayload. A batch owns the mode
    # throughout its lifetime, including look-ahead and same-proof workers.
    insert(" message.searchEngine=task.batch?.searchEngine??selectedSearchEngine();",
           after="\n Object.assign(message,searchFilters(task.batch??task.single));")
    insert('   pending:view.states[unit.index]===\'dependent\',',
           before='   ...searchFilters(),\n')
    insert('   searchEngine:selectedSearchEngine(),targets,index:0,inserted:0};',
           before='   ...searchFilters(),\n')
    insert('       boolean:b.boolean,searchEngine:job.engine,seconds,watchSearch:true,batchPartial:true,',
           after='\n       ...searchFilters(b),')
    insert('     boolean:packet.boolean,searchEngine:slot.engine,',
           before='     ...searchFilters(packet),\n')
    insert("        cache.search_lines=set(data['searchLines']) if 'searchLines' in data else None",
           after="""
        cache.uniform_search=data.get('uniformSearch',True) is not False
        cache.saturated_search=data.get('saturatedSearch') is True
        cache.badge_bound=data.get('badgeBound')
        cache.badge_injection=data.get('badgeInjection')
        cache.standard_search=data.get('standardSearch') is True and getattr(ada,'__version__',None) in ('57','58','59','60')""")
    # Invalidate a previous *successful* search as well as a miss. Remember
    # each prefix row's mode, since selective checks can retain a mixed prefix.
    insert('            for old,new,row in zip(self.rows_key,keys,run.rows):',
           before="""            mode=_search_policy(self)
            modes=getattr(self,'_uniform_modes',())
            requested=getattr(self,'search_lines',None)
""", after="""
                if (row['kind'] in ('prove','compute') and
                        ((seconds>0 and (requested is None or str(new[0]) in requested)) or
                         str(new[0]) in (getattr(self,'replay_lines',None) or {})) and
                        (start>=len(modes) or modes[start]!=mode)):
                    break""")
    insert('            self.rows_key=keys', before="""            self._uniform_modes=modes[:start]+(mode,)*(len(keys)-start)
""")
    html = once(html, 'key=JSON.stringify([plan.numbers,plan.lines]);',
                "key=JSON.stringify([selectedSearchEngine(),searchFilters(),plan.numbers,plan.lines]);")

    # One visible step may expand into multiple raw lines, including
    # implicit subproof discharges and the automatic final QED. Retain
    # the visible expression's verdict while checking every operation.
    insert('     let text=paragraphCommand(commandAt(context,k)),previous;',
           before="     const structureStart=k===0?block.begin:lines.length;\n")
    insert('cell.steps.push({step,at:finish[0],finish', after=',structureStart')
    insert('cell.steps.push({step,at,previous', after=',structureStart')
    insert("   if(i===g.end&&g.automatic)block.checks.push(put('QED',g.number+'.'+(g.steps.length+1)));",
           after="\n   if(i===g.end&&g.automatic)cell.implicitClose=lines.length-1;")
    insert("   const used=results.filter(x=>x.result.status!=='idle');",
           before="   structureDiagnostics(cell,raw,results);\n")
    html = once(html, ' if(!row.formulatorClashes&&!row.steps)return status;', """ const uniformity=uniformLine(row,i,meta);
 if(!uniformity&&!row.formulatorClashes&&!row.steps)return status;""")
    html = once(html, r"return messages.length?{status,warning:messages.join('\n')}:status",
                r"return messages.length||uniformity?{status,warning:messages.join('\n'),uniformity}:status")
    insert("  if(notice)desc.append(notice);", after="""
  if(r.uniformity?.length||r.saturation?.length)desc.append(uniformNotice(r));""")
    insert("'commands','unboundEquality','hintRefs'", after=",'uniformity','saturation'")

    insert(" if(!stepFields.every(k=>prev[k]===r[k]))return false;", after="""
 if(prev.standard!==r.standard||prev.freeSlots!==r.freeSlots||prev.structureIncomplete!==r.structureIncomplete||
    prev.replacementGrade?.[0]!==r.replacementGrade?.[0]||prev.replacementGrade?.[1]!==r.replacementGrade?.[1]||
    prev.expressionStructure?.saturated!==r.expressionStructure?.saturated||
    prev.expressionStructure?.uniform!==r.expressionStructure?.uniform)return false;""")

    # The viewer describes this expression independently of any issues
    # in an inference or its specialisation on the same line.
    insert("   panel.replaceChildren(expressionSample(title,value,true,live,'Copy [ADA] expression'))",
           after=";\n   if(r.expressionStructure)panel.append(expressionVerdict(r.expressionStructure))")

    # CodeMirror stores warnings separately from verdicts, and folds never
    # hide an unresolved diagnostic from the line-number gutter.
    insert('warning:state.warning,cluster', after=',uniformity:state.uniformity,structural')
    insert('this.warning===x.warning', after='&&this.uniformity===x.uniformity&&this.structural===x.structural')
    insert('constructor(n,index,fold,state,cluster,phase,fitch', after=',structural')
    insert('state.field(fitchPanels).buttons.get(idx)', after=',gutterCode(liveStructure(state)?.report.structureLines[idx])')
    html = once(html, '  if(this.warning)box.append(warningNumber', """  if(this.uniformity)box.append(uniformNumber(this.n,this.uniformity,this.warning,compact));
  else if(this.warning)box.append(warningNumber""")
    html = once(html, "state.field(statuses)[idx]||''", "uniformGutter(state,r,idx)")
    insert(' EditorView.updateListener.of(update=>{', after="""
   if(update.startState.field(structureState)!==update.state.field(structureState)||
      update.transactions.some(t=>t.effects.some(e=>e.is(proofVerdicts)||e.is(originRedraw))))
     refreshStructureMarks(update.state);
   if(update.docChanged)scheduleStructure();
   if(update.startState.field(statuses)!==update.state.field(statuses))refreshUniformity(update.state);""")
    insert("   else editor=new EditorView({state,parent:$('#editor')});",
           after='\n   refreshUniformity(state);')

    # A scan is a read-only replay. Bypass the automatic find/insert and
    # confirmation paths, even with 10-hour proof search enabled.
    html = once(html, 'function requestCheck(manual=false,force=false,pythonReplay=false){',
                'function requestCheck(manual=false,force=false,pythonReplay=false,uniformOnly=false){')
    html = once(html, 'forceRequest=force?{pythonReplay:pythonReplay?',
                'forceRequest=force?{uniformOnly,pythonReplay:pythonReplay?')
    html = once(html, ' if(force||!currentBase())clearProof();', """ if(uniformOnly)summary('waiting','Checking saturation and uniformity…');
 else if(force||!currentBase())clearProof();""")
    insert(' running.fullCheck=!!force&&running.manual&&!running.pythonReplay;', after="""
 if(force?.uniformOnly){
   running.uniformOnly=true;running.seconds=0;
   busy(true);
   const packet=checkPayload(running,false,plan);
   packet.searchLines=[];packet.retry=false;
   Object.assign(packet,structureScanOptions(plan));
   // Replay every line, even folded or previously confirmed proofs. Keep
   // existing handles available for subsequent incremental proof checks.
   packet.local={first:0,restore:[],retain:base?.raw.rows.map(r=>r.checkedFact).filter(Boolean)||[]};
   worker.postMessage(packet);return
 }""")
    insert(' if(done.discovery){finishDiscovery(done,m);return}',
           before=' if(done.uniformOnly){finishUniformity(done,m);return}\n')
    return html
