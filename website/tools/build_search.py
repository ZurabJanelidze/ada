"""Attach the search engines to the interactive editor only."""
from hashlib import sha256
from pathlib import Path

from build_reader import once

SEARCH = Path(__file__).resolve().parents[1] / 'src/search/ada_search.py'
ANNA = SEARCH.with_name('ada_anna.py')
MODULES = (('search-source', SEARCH), ('anna-source', ANNA),
           ('cole-source', SEARCH.with_name('ada_cole.py')),
           ('lisa-source', SEARCH.with_name('ada_lisa.py')),
           ('jake-source', SEARCH.with_name('ada_jake.py')),
           ('iris-source', SEARCH.with_name('ada_iris.py')),
           ('tess-source', SEARCH.with_name('ada_tess.py')),
           ('saturation-source', SEARCH.with_name('ada_saturation.py')),
           ('milo-source', SEARCH.with_name('ada_milo.py')),
           ('milo-catalogue', SEARCH.with_name('ada_milo_catalogue.py')),
           ('identities-source', SEARCH.with_name('ada_identities.py')),
           ('discovery-source', SEARCH.with_name('ada_discovery.py')),
           ('cooperate-source', SEARCH.with_name('ada_cooperate.py')))

# The standalone release is the shared, stable reference for proof checking.
# Add this call *inside* _search_clock, after citations, replay and direct
# existential applications. A zero budget cannot even import the new solver.
ORIGINAL = '''            value = _guided_compute(A, request, hints, row, budget, similar=similar, pattern=pattern,
                                    max_depth=32, max_attempts=max(4096, int(seconds * 1000000)))'''
INTERACTIVE = '''            # Measure the successful search separately from manuscript replay.
            search_started = monotonic()
            suggestions = []
            # This setting is local to a request. Explicit instructions keep
            # their existing semantics independent of the automatic engine.
            memory = getattr(report, 'memory', None)
            engine = getattr(memory, 'search_engine', 'leo')
            # Jake and Iris apply the saturation check to guided searches too.
            if engine not in ('jake', 'iris') and (hints or engine not in ('anna', 'cole', 'lisa', 'tess')):
                engine = 'leo'
            # Try the analogy in isolation. Iris works only with compressed
            # expressions and uses the pattern to rank its own evidence.
            if similar and engine != 'iris':
                trial = A._branch()
                if _repeat_pattern(trial, request, pattern, row, budget, 32, 4096):
                    try:
                        if _replay_proposal(A, request, _proof_recipe(trial, 0), row):
                            value = request
                    except (ValueError, TypeError, KeyError, IndexError, RecursionError, ada._SearchLimit):
                        pass
                    if not value:
                        row['similarMode'] = 'wider'
                budget -= monotonic() - search_started
                if not value and budget <= 0:
                    raise _TimedOut(f"Time limit reached ({seconds:g} s). No step was added.")
        if not value:
            if similar:
                row['similarEngine'] = engine
                if engine != 'iris':
                    # Send the same problem as Then. Passing the old pattern
                    # again would send the engine back to guided search.
                    similar, pattern = False, None
            if engine == 'tess':
                if getattr(ada, '__version__', None) not in ('60', '61', '62', '63', '64', '65'):
                    raise _TimedOut('Tess requires kernel v60 or later. Choose a compatible kernel in Proof or select another engine.')
                from ada_tess import propose
            elif engine == 'iris':
                from ada_iris import propose
            elif engine == 'jake':
                from ada_jake import propose
            elif engine == 'lisa':
                from ada_lisa import propose
            elif engine == 'cole':
                from ada_cole import propose
            elif engine == 'anna':
                from ada_anna import propose
            else:
                from ada_search import propose
            priority = ()
            if nearby and not (hints or similar or pattern is not None):
                if strict and engine != 'tess' and getattr(memory, 'milo_theorems', None):
                    priority = nearby(memory)
                else:
                    priority = nearby()
            advice = None
            if (strict and engine != 'tess' and getattr(memory, 'milo_advice', None) and not hints
                    and not similar and pattern is None and seconds > 0):
                from ada_milo import advice_for
                advice = advice_for(memory, number, row, suggestions=suggestions)
            observe = getattr(memory, 'search_sample', None)
            if observe is not None:
                from ada_search import set_search_observer
                set_search_observer(observe)
            try:
                # Automatic searches may explore the kernel's entire depth
                # range. Keep explicit directions on their original path.
                depth = 32 if hints or similar or pattern is not None else 64
                budget = search_deadline - monotonic()
                if budget <= 0:
                    raise _TimedOut(f"Time limit reached ({seconds:g} s). No step was added.")
                attempts = max(4096, int(budget * 1000000))
                team = getattr(memory, 'cooperate', None)
                automatic = (engine == 'leo' and strict and not hints and not rules
                             and not similar and pattern is None and not row.get('similarEngine'))
                alternatives = []
                observation_sources = {}
                recipe = None
                if automatic and not team:
                    recipe = _leo_observation_step(A, request, nearby, memory, observation_sources,
                                                   monotonic()+min(.06, budget*.12))
                if recipe:
                    from ada_search import _record
                    _record(row, None, recipe)
                elif team and strict and not hints and not similar and pattern is None:
                    from ada_cooperate import advise
                    recipe, memory.contribution = advise(
                        A._branch(), request, propose, budget, team, row, max_depth=depth,
                        max_attempts=attempts, advice=advice, nearby=priority)
                else:
                    budget = search_deadline - monotonic()
                    if budget <= 0:
                        raise _TimedOut(f"Time limit reached ({seconds:g} s). No step was added.")
                    recipe = propose(A._branch(), request, hints, row, budget, similar=similar, pattern=pattern,
                                     max_depth=depth, max_attempts=attempts,
                                     **({'compare': alternatives} if automatic else {}),
                                     **({'advice': advice} if advice else {}),
                                     **({'nearby': priority} if priority else {}))
                if recipe and automatic and not team:
                    now = monotonic()
                    # Leave time for final replay and verification even on short searches.
                    until = min(now+.065, now+(search_deadline-now)*.5, search_deadline-.004)
                    recipe = _leo_minimise(A, request, recipe, row, alternatives, until)
                    if observation_sources and recipe[0][0] == 'apply':
                        address = observation_sources.get(recipe[0][1])
                        if address:
                            row['economy']['observationNumber'] = address
            finally:
                if observe is not None:
                    set_search_observer(None)
            search_millis = round((monotonic() - search_started) * 1000, 3)
            if recipe and _replay_proposal(A, request, recipe, row):
                if 'economy' in row and not hints and (not similar or engine == 'iris'):
                    row['economy']['engine'] = engine
                    row['economy']['searchMillis'] = search_millis
                    if suggestions:
                        row['economy']['milo'] = suggestions
                value = request
            elif monotonic() >= search_deadline:
                raise _TimedOut(f"Time limit reached ({seconds:g} s). No step was added.")'''


def search_tag(path, tag='search-source'):
    code = path.read_text(encoding='utf-8')
    compile(code, path.name, 'exec')
    if '</script' in code.lower() or '<script' in code.lower():
        raise ValueError('The search module must be safe to embed as HTML text.')
    revision = sha256(code.encode('utf-8')).hexdigest()
    return f'<script id="{tag}" type="text/plain" data-version="{revision}">{code}</script>'


def _conditional_steps(html):
    """Keep a checked partial application distinct from a full rule application.

    The interactive recipe can replay the same conditional the editor already
    accepts for 'Conclude by ... with ...'. The publication runtime is unchanged.
    """
    old = """            else:
                raise ValueError('No reusable operation.')"""
    new = """                if call.derived:
                    op.append('conditional')
            else:
                raise ValueError('No reusable operation.')"""
    # A proved theorem can be stored with fresh binder names. The literal
    # "apply [...]" syntax requires a full application, so keep a public
    # reference for an application which still has a conditional result.
    label = '                label = local.get(call.rule)'
    previous = label + """
                if not label and call.derived:
                    key = ada._proof_signature(call.source, call.fixed)
                    label = next((ref for law, ref in local.items()
                                  if ada._proof_signature(law, call.fixed) == key), None)"""
    # Search also freshens the bound names of complete applications. Retain
    # their checked source citation, including in nested case arguments.
    citation = previous.replace('if not label and call.derived:', '''if not label:
                    label = local.get(call.source)
                if not label:''')
    if citation not in html:
        html = once(html, previous if previous in html else label, citation)
    if new in html:
        return html
    html = once(html, old, new)
    return once(html, 'full_only=True, outputs=tuple(map(ada.exp, op[3])))',
                "full_only=op[4:] != ['conditional'], outputs=tuple(map(ada.exp, op[3])))")


def _show_economy(html):
    """Show both costs on newly computed proofs in the interactive editor."""
    marker = "  if(r.kind==='compute'&&!issue){"
    panel = """  if(r.kind==='prove'&&!issue&&!r.provisional&&r.economy){
    const score=r.economy;
    const describe=(n,d)=>n+(n===1?' deduction':' deductions')+' · depth sum '+d;
    const badge=el('span','proofOrigin',describe(score.selected_count,score.selected_depth));
    const tips=['Each rule application counts once. Fitch depth starts at 1.'];
    if(score.direct_count!=null)tips.push('Direct proof · '+describe(score.direct_count,score.direct_depth));
    if(score.reuse_count!=null)tips.push('Using earlier results · '+describe(score.reuse_count,score.reuse_depth));
    badge.title=tips.join('\\n');
    bar.append(badge);
  }
"""
    # Older interactive builds already have the basic score badge.
    # Add the strategy and the alternative before replacing the whole panel.
    details = """    if(score.strategy)tips.push('Selected strategy · '+score.strategy);
    if(score.observationNumber)tips.push('Applied an earlier observation.');
    if(score.selected_units<score.initial_units)tips.push('Proof fragment complexity · '+
      (score.initial_units/100).toFixed(2)+' → '+(score.selected_units/100).toFixed(2));
    if(score.shallow_depth<score.selected_depth)tips.push('Lowest depth sum · '+describe(score.shallow_count,score.shallow_depth));
"""
    anchor = "    badge.title=tips.join("
    if panel in html:
        html = once(html, panel, panel.replace(anchor, details + anchor))
    panel = panel.replace(anchor, details + anchor)
    if panel in html:
        return html
    html = once(html, marker, panel + marker)
    same = " if(!stepFields.every(k=>prev[k]===r[k]))return false;"
    return once(html, same, same + "\n if(JSON.stringify(prev.economy)!==JSON.stringify(r.economy))return false;")


def _proposal_checks(html):
    """Keep automatic proof search and its written verification bounded."""
    guard = "function acceptProposal(done,m,allowExpansion=true){"
    if guard in html:
        return html
    html = once(html, "function acceptProposal(done,m){", guard)
    html = once(html, "return acceptProposal(compact.done,compact.m);",
                "return acceptProposal(compact.done,compact.m,false);")
    html = once(html, "if(!compact&&store.insertSteps&&first){",
                "if(allowExpansion&&!compact&&store.insertSteps&&first){")
    # Each proposal follows a completed check which hasn't yet been committed
    # to the editor. Use that worker's snapshot for this comparison only.
    html = once(html, "const plan=checkingPlan(task),base=currentBase();", """const plan=checkingPlan(task);
 const prior=task.proposal?.compact||task.proposal?.original;
 const result=prior?.m;
 const base=prior&&prior.done.id===sent?.id&&result.localRaw&&result.localLayout
   ? {worker,layout:result.localLayout,raw:result.localRaw,display:result.rows,blocked:result.blocked}
   : currentBase();""")
    return once(html, "const prefix=inherited?'Inherited · ':'';", """const prefix=inherited?'Inherited · ':
     directDefinition(running)?'Definition · ':
     running?.proposal?.compact||running?.plan?'Written proof · ':
     running?.proposal?'Proof search · ':'';""")


def _written_witnesses(html):
    """Keep generated witnesses and closing selections replayable in prose."""
    # The prose reader restores witnesses occurring in the selected facts.
    # A selection such as "w₁ and w₂ and P(w₁,w₂)" must state only the facts.
    # Keep this upgrade available when refreshing a previously built editor.
    prior = r"const facts=selected.replace(/^w[₀-₉]+(?:\([^)]*\))? and /,'');"
    current = r"const facts=selected.replace(/^(?:w[₀-₉]+(?:\([^)]*\))? and )+/,'');"
    marker = '    generated_witnesses = set()'
    if marker in html:
        return once(html, prior, current) if prior in html else html
    emit = '    def emit(steps, notes, visible, base, names, offset=0, root=False):'
    html = once(html, emit, marker + '\n' + emit)
    extend = "            _extend_names(names, outputs, preserve=root, witness=A if kind!='assumption' else None)"
    html = once(html, extend, """            if prove and outputs and not root and kind != 'assumption':
                # Even a binder in an earlier sentence can reserve a name.
                # Use one sequence across the entire written argument.
                for token in map(str, outputs):
                    if token in names:
                        continue
                    serial = len(generated_witnesses)
                    # Replaying a restored input w or wₙ can reserve the
                    # first free w-index as its internal spelling in v55.
                    aliases = sum(1 for t in names.values() if t not in generated_witnesses
                                  and re.fullmatch(r'w[₀-₉]*(?:\\[\\])*', t)) if _SHORT_KERNEL else 0
                    while True:
                        serial += 1
                        stem = 'w' + str(serial).translate(str.maketrans('0123456789','₀₁₂₃₄₅₆₇₈₉'))
                        name = stem + '[]' * token.count('[]')
                        if (name not in generated_witnesses and name not in names.values()
                                and name not in A._reserved_tokens and name not in A._private_tokens):
                            if aliases:
                                aliases -= 1
                                continue
                            break
                    generated_witnesses.add(name)
                    names[token] = name
            else:
    """ + extend)
    # The prose closing sentence exports the last deduction. If QED selects
    # several facts, put them together before closing the nested argument.
    close = """     if(open.opens){
       depth--;"""
    html = once(html, close, r"""     if(open.opens){
       const selected=s.slice(3).trim().replace(/\.$/,'');
       if(line.easy&&selected&&r.proofReadings?.[k]){
         const facts=selected.replace(/^(?:w[₀-₉]+(?:\([^)]*\))? and )+/,'');
         if(facts&&parts.at(-1)?.reading!==facts)add(k,'Conclude '+facts+'.','conclude',numbers[open.k]+'.select')
       }
       depth--;""")
    call = r"const call=p.text.match(/^(?:Conclude|Theorem)\s+(@\d+(?:\.\d+)*)(#\d+)?(?:\((.*)\))?\.$/i);"
    html = once(html, call, call.replace(r'\((.*)\)', r'\((.*)\)(?: as (.+))?'))
    label = "+(call[2]||'')+(call[3]?' with '+call[3]:'')+'.'"
    return once(html, label, label[:-4] + "+(call[4]?', calling the witness '+call[4]:'')+'.'")


def _written_directions(html):
    """Keep component numbers for nested equivalences in generated prose."""
    if 'function outerEquivalence(' in html:
        return html
    anchor = "function readableProofStep(rows,i){"
    helper = r"""// Match the reader's top-level iff test. An iff inside a grouped
// conjunct does not make the whole statement a pair of implications.
function outerEquivalence(text){
 let depth=0;
 for(const [token] of text.matchAll(/[\[\]()]|(?<![^\s)\]])iff(?![^\s(\[])/gi)){
   if(token==='['||token==='(')depth++;
   else if(token===']'||token===')')depth--;
   else if(!depth)return true
 }
 return false
}
"""
    html = once(html, anchor, helper + anchor)
    return once(html, r'/\biff\b/i.test(o.text)', 'outerEquivalence(o.text)')


def _batch_status(html):
    """Report progress across targets, not the worker's individual passes."""
    if "const batch=!inherited&&running?.batch;" in html:
        return html
    html = once(html, "function activity(index,phase='checking'){", """function directDefinition(task){
 const b=task?.batch;
 return !!(b?b.targets[b.index]?.naming:task?.single?.naming)
}
function findingProof(task){
 const b=task?.batch;
 return b?!!b.targets[b.index]&&(!b.writing||directDefinition(task)):
   !!task?.single?.find&&!task.proposal?.compact
}
function activity(index,phase=findingProof(running)?'searching':'checking'){""")
    html = once(html, """    const checking=this.phase==='checking';
    const mark=el('span','lineVerification '+this.phase,checking?'?':'✓');
    mark.title=(checking?'Checking line ':'Verified line ')+this.n;""",
                """    const pending=this.phase!=='confirmed';
    const mark=el('span','lineVerification '+(pending?'checking':'confirmed'),pending?'?':'✓');
    mark.title=(this.phase==='searching'?'Searching for a proof at line ':pending?'Checking line ':'Verified line ')+this.n;""")
    html = once(html, "flag?'Checking…':(ready?", "flag?(directDefinition(running||forceRequest)?'Preparing definition…':findingProof(running||forceRequest)?'Preparing search…':'Checking…'):(ready?")
    html = once(html, "   node.hidden=!total;", """   const batch=!inherited&&running?.batch;
   if(batch){total=batch.targets.length;checked=batch.index}
   node.hidden=!total;""")
    html = once(html, "   const tally=prefix+proofTally(confirmed,total);", """   const tally=!batch?prefix+proofTally(confirmed,total):
     (checked===total?'Finishing':(directDefinition(running)?'Defining ':batch.writing?'Checking ':'Searching ')+batch.label)+' · '+checked+' of '+total;""")
    html = once(html, "   if(checked!==confirmed)label.append(el('small','',' · '+checked+' checked'));",
                """   if(batch)label.append(el('small','',' · '+batch.inserted+' inserted'));
   else if(checked!==confirmed)label.append(el('small','',' · '+checked+' checked'));""")
    html = once(html, "   bar.setAttribute('aria-valuetext',checked+' checked, '+tally)",
                "   bar.setAttribute('aria-valuetext',batch?label.textContent:checked+' checked, '+tally)")
    html = once(html, "   if(total&&counts.checked===total){",
                """   if(task.batch?.preparing)batchImportProgress(task,counts.inherited);
   if(findingProof(task)){
     task.preparingImports=!!counts.inherited;
     if(counts.inherited){
       let offset=counts.checked;
       for(let k=counts.reusedImports||0;k<importProofs.length;k++){
         const size=importProofs[k].length;
         if(!size)continue;
         if(offset<=size){
           const name=importPayload[k].title;
           if(task.importIndex!==k){
             task.importIndex=k;
             summary('waiting','Preparing proof · verifying '+name+'…');
             $('#engine').textContent='Verifying '+name+'…'
           }
           proofLens.preparing(name,offset,size);
           break
         }
         offset-=size
       }
       return
     }
     proofLens.preparing();
     if(directDefinition(task)){
       const status=counts.checked?'Finishing definition…':'Proving definition…';
       summary('waiting',status);$('#engine').textContent=status;
       return
     }
   }
   if(!task.batch&&findingProof(task)){
     const status=counts.checked?'Finishing search…':searching?.id===task.id?'Searching…':'Preparing search…';
     summary('waiting',status);$('#engine').textContent=status;
     return
   }
   if(task.batch&&!counts.inherited){
     if(counts.checked===0&&task.inheritedTotal){
       summary('waiting',task.batch.message);
       $('#engine').textContent=task.batch.targets[task.batch.index]&&!task.batch.writing?'Searching…':'Checking…'
     }
     return
   }
   if(total&&counts.checked===total){""")
    return once(html, "#output>.proofProgress{flex:none;", """#output:has(>.proofProgress:not([hidden])) #steps>.savedProofs{display:none}
#output>.proofProgress{flex:none;""")


def _paragraph_formulators(html):
    """Preserve the arity of witnesses when printing references and local names."""
    # The last parentheses may belong to the output w₁(,), not the inputs.
    # A positional list of fresh outputs needs the explicit application syntax.
    local = r"(?:\((.*?)\)(?: as (.+))?)?\.$/i);"
    if local in html:
        return html
    html = once(html, r"(?:\((.*)\)(?: as (.+))?)?\.$/i);", local)
    html = once(html, r"(?:\((.*)\)(?:\s+as\s+([^,]+))?)?$/);",
                r"(?:\((.*?)\)(?:\s+as\s+(.+))?)?$/);")
    html = once(html, " if(call&&(r.cmd==='conclude'||resultForms.has(r.cmd))){",
                " if(call&&!call[4]?.includes(', ')&&(r.cmd==='conclude'||resultForms.has(r.cmd))){")
    # A component number disambiguates a citation immediately after Conclude
    # from the displayed number of the current deduction.
    html = once(html, "     text='Conclude '+(call[3]===undefined?'as in ':'by ')",
                """     if(call[4]?.includes(', ')){
       text='Conclude ['+local.stamp+']'+(call[2]||'#1')+'('+call[3]+') as '+call[4]+'.'
     }else text='Conclude '+(call[3]===undefined?'as in ':'by ')""")
    # Strip declarations such as w₁(,), keeping the first assertion even if
    # it starts with an application of that same witness, such as w₁(Zero,x).
    html = once(html, r"const facts=selected.replace(/^(?:w[₀-₉]+(?:\([^)]*\))? and )+/,'');",
                r"const facts=selected.replace(/^(?:w[₀-₉]+(?:\(,*\))? and )+/,'');")
    # A definition inside a proof is one introduction, never a new theorem.
    return once(html, "   let text=resolved(s,k);",
                r"   let text=resolved(s,k).replace(/^Theorem-Definition\s+/i,'Introduce ');")


def _fresh_search(html):
    def update(source, old, new):
        if source.count(new) == 1:
            return source
        if source.count(old) != 1:
            raise ValueError('Expected one occurrence of ' + repr(old))
        return source.replace(old, new)

    html = update(html,
        "        saved = cache.recipes.get(key)",
        """        # Only the zero-budget expression viewer may inspect earlier work.
        # Even a matching statement in a later proof requires a fresh search.
        inspect_only = seconds == 0 and getattr(cache, 'inspect_expression', False)
        saved = cache.recipes.get(key) if inspect_only else None""")
    # The automatic paragraph "The proof is easy." is encoded by the
    # editor as Prove @claim inside Proof !checking @claim. Do not expand
    # the history of a matching theorem in the generated proof.
    html = update(html,
        "def _prove(row, A, refs, B, history, number, body, prefix, seconds, report, hints, similar, pattern, strict):",
        "def _prove(row, A, refs, B, history, number, body, prefix, seconds, report, hints, similar, pattern, strict, *, attached=None, nearby=None):")
    html = update(html,
        "value = _prove(row, A, refs, B, history, number, body, prefix, seconds, report, hints, similar, pattern, draft is None)",
        "value = _prove(row, A, refs, B, history, number, body, prefix, seconds, report, hints, similar, pattern, draft is None, attached=frame.proving, nearby=nearby)")
    html = update(html,
        """    if not ada.contextTokens(request) and not ada._missing_components(
            ada.components(request), (), A._fixed_tokens, known=A._evidence()):""",
        """    if key != attached and not ada.contextTokens(request) and not ada._missing_components(
            ada.components(request), (), A._fixed_tokens, known=A._evidence()):""")
    if '<script id="language-source"' in html:
        html = update(html,
            "   message.remembered=Array.from(proofMemory().recipes,([key,item])=>[key,item.value])",
            "   // Checked recipes are sent only to the isolated expression viewer.")
        html = update(html,
            "If earlier assumptions change, ADA checks that a remembered derivation still works before using it.",
            "The expression viewer may inspect these steps. A new proof search always starts from the visible assumptions, definitions and results.")
    return html


def _preserve_selections(html):
    """Print explicit local QEDs for witnesses absent from the facts."""
    if 'A prose close only infers witnesses' in html:
        return html
    edits=[
        (" const numbers=r.proofNumbersByStep||proofNumbers(line.n,steps),stack=[],parts=[],labels=new Map();",r"""
 // A prose close only infers witnesses used by the selected facts.
 // Keep the original selection for any other outputs, and give each
 // containing subargument its own Proof, so QED: closes just that one.
 const direct=new Set(),path=[];
 // With no accompanying fact, the declaration itself is the selected
 // output. A bare “Conclude w” would try to assert the witness as a fact.
 // Raw ADA writes the same selection as [w₁] or [w₁][w₂].
 const onlyWitnesses=/^(?:w[₀-₉]+(?:\(,*\))?(?: and w[₀-₉]+(?:\(,*\))?)*|(?:\[w[₀-₉]+(?:\[\])*\])+)$/;
 if(line.easy&&g?.automatic)for(const [k,s] of steps.entries()){
   if(opensArgument(s))path.push(k);
   else if(/^QED\b/i.test(s)){
     const selected=s.slice(3).trim().replace(/\.$/,'');
     const facts=selected.replace(/^(?:w[₀-₉]+(?:\(,*\))? and )+/,'');
     if(onlyWitnesses.test(selected))path.forEach(i=>direct.add(i));
     else if(facts!==selected){
       const used=new Set(facts.match(/w[₀-₉]+/g));
       if(selected.slice(0,selected.length-facts.length).match(/w[₀-₉]+/g).some(w=>!used.has(w)))
         path.forEach(i=>direct.add(i))
     }
     path.pop()
   }
 }"""),
        ("     stack.push({k,opens});",r"""     const outer=opens&&direct.has(k)&&!parts.length;
     if(opens&&direct.has(k)&&!outer)add(k,'Proof.','proof');
     stack.push({k,opens,outer});"""),
        ("       if(line.easy&&selected&&r.proofReadings?.[k]){",r"""       if(open.outer){
         if(onlyWitnesses.test(selected)){
           add(k,'QED '+selected+'.','qed',numbers[open.k]);
           parts.at(-1).reading=undefined
         }
         break
       }
       if(direct.has(open.k)){
         depth--;
         const prior=parts.at(-1);
         const local=selected||prior?.reading||prior?.text.match(/^Conclude (.+)\.$/i)?.[1]||'';
         add(k,'QED: '+local+'.','qed',numbers[open.k]);
         parts.at(-1).reading=undefined;
         continue
       }
       if(line.easy&&selected&&r.proofReadings?.[k]){"""),
        ("   if(assume&&stack.at(-1)?.k!==k-1){","   if(assume&&(stack.at(-1)?.k!==k-1||direct.has(k-1))){"),
        (" if(parts[i].explicit&&opensArgument(parts[i].text))return '\\n';"," if(/^QED:/.test(parts[i-1].text))return '\\n';\n if(parts[i].explicit&&opensArgument(parts[i].text))return '\\n';"),
    ]
    for i, (old, new) in enumerate(edits):
        html = once(html, old, (old if i == 0 else '') + new)
    return html


def _literal_inputs(html):
    """Keep literal witness arguments readable inside generated prose.

    A nullary witness can occur inside an ordinary application. In a
    paragraph a colon after a comma opens a group, so use a second
    argument group in that position. The printed command must still
    pass the existing read-back and independent replay checks.
    """
    if 'def printed_input(' in html:
        return html
    old = "        values = [render(ada._state(x),env) if x else '' for x in args]"
    html = once(html, old, """        def printed_input(x):
            if ada.isInf(x):
                before, after = ada._inference_parts(x)
                pins = ada.components(after)
                if (not before and len(pins) == 1 and ada.isVar(pins[0])
                        and (not shortcuts or pins[0] in env.names or not _is_truth('Truth', env))):
                    return str(x)
            return render(ada._state(x),env) if x else ''
        values = [printed_input(x) for x in args]""")
    html = once(html, "            return parts[0]+'('+', '.join(values)+')'",
                "            return parts[0]+'('+', '.join(values).replace(', :[',')(:[')+')'")
    return once(html, "            if not text or '[' in text or ']' in text or '@' in text:",
                r"""            clean = re.sub(r':\[[^\[\]:\s]+\]', '', text or '')
            if not text or '[' in clean or ']' in clean or '@' in text:""")


def _readable_map_inputs(html):
    """A substitution binds its parameters separately from surrounding arguments."""
    if 'Check the exact substitution in its own scope' in html:
        return html
    marker = "        candidate = prefix + text + ')'"
    return once(html, marker, """        # Check the exact substitution in its own scope before using
        # literal bracket notation for a nested inference. An equivalent
        # formula with different bound names is insufficient here.
        if ada.isInf(value.body) and '[' in text:
            inner = _binding_scope(_template_scope(refs), value.parameters)
            for shortcuts, infix in ((True, True), (False, True), (False, False)):
                try:
                    words = _word_parts(ada._state(value.body), inner, embedded=True,
                                        argument=True, shortcuts=shortcuts, infix=infix)
                    candidate = prefix + words + ')'
                    if _read_map(candidate, refs) == value:
                        return candidate
                except (ValueError, TypeError, KeyError, IndexError, RecursionError):
                    pass
        candidate = prefix + text + ')'""")


def _proof_variable_names(html):
    """Shorten search labels only when assigning spellings to local binders."""
    if 'def _proof_letter(' in html:
        return html
    # Keep the solver's exact names and the independent checker untouched.
    # These are single-letter locals with a scope, slot or freshening suffix.
    # Match the entire formulator so ordinary notation is never truncated.
    marker = 'def _short_stem(token):'
    html = once(html, marker, r'''def _proof_letter(text):
    simple = _LETTER_NAME.fullmatch(text)
    if simple:
        return simple
    return re.fullmatch(
        r"([^\W\d_])(?:ᵐ[0-9]+(?:ᵛ[0-9]+)?|(?<=b)[0-9]+v[0-9]+|(?<=v)ᵇ[0-9]+ᵢ[0-9]+|(?<=p)ᵢ[0-9]+)"
        r"['′’₀-₉0-9]*(\[\](?:\[\])*)?", text)


''' + marker)
    html = once(html, '    text = str(token)\n    simple = _LETTER_NAME.fullmatch(text)',
                '    text = str(token)\n    simple = _proof_letter(text)')
    # Substitution parameters are local to the map. Reserve free names in
    # its body and assign each parameter before rendering its occurrences.
    html = once(html, '            names[parameter] = _available_spelling(parameter, reserved)',
                '''            stem = _short_stem(parameter) if simplify else parameter
            names[parameter] = _available_spelling(stem, reserved)''')
    # Ordinary terms can bind variables too. Keep the check local to the
    # printer so proof search, evidence and the publication checker stay intact.
    marker = '    changes, groups, reserved = {}, {}, set()'
    html = once(html, marker, marker + '\n    term_groups = {}')
    marker = '            groups.setdefault((pin,token), []).append(i)'
    html = once(html, marker, marker + '''
        elif (simplify and pin is not None and not node.children and
              not ada._fixedSemanticToken(nodes[pin].token)):
            term_groups.setdefault((pin, token), []).append(i)''')
    marker = '    free.update(reserved)'
    return once(html, marker, '''    # As in _ambient_formulators, a term binder has one bare argument
    # and at least one use inside another argument of the same term.
    # Reserve all other arguments before choosing any local spellings.
    for (pin, token), indices in term_groups.items():
        if len(indices) > 1 and sum(nodes[j].parent == pin for j in indices) == 1:
            groups[pin, token] = indices
        else:
            reserved.add(token.replace('[]', ''))
''' + marker)


def _inference_names(html):
    """Keep the correspondence with the requested inference in the two proof views."""
    if 'class _ProofNames(dict):' in html:
        return html
    helper = Path(__file__).with_name('proof_names.py').read_text(encoding='utf-8')
    marker = 'def _extend_names(names, tokens, preserve=False, witness=None):'
    html = once(html, marker, helper + '\n\n' + marker)
    marker = '    fresh = [str(t) for t in tokens if t not in names]'
    html = once(html, marker, '''    # Reserve the author's complete tokens before allocating auxiliary
    # letters. The author may have deliberately used both P() and P(,).
    if isinstance(names, _ProofNames) and names.inputs and witness is None:
        for token in tokens:
            wanted = names.inputs.get(token)
            if wanted and token not in names and wanted not in names.values():
                names[token] = wanted
''' + marker)
    marker = '    source = ada._expressionStructure(hint) if hint else ()'
    html = once(html, marker, '''    target = None
    if simplify and isinstance(visible, _ProofNames) and ':' in statement and ada.isSta(statement):
        target = visible.hint(statement)
        if target:
            hint = target
''' + marker)
    html = once(html, '        chosen = _available_spelling(name,taken[pin])',
                '        chosen = wanted if target else _available_spelling(name,taken[pin])')
    # A printed proof has already had its local names chosen. A second
    # shortening pass here would strip genuine subscripts from the goal.
    marker = '    scope.logical = {role:names.get(token) for role,token in logical.items()}'
    html = once(html, marker, '    scope.proof_names = isinstance(names, _ProofNames)\n' + marker)
    marker = '        if variants[0]!=value:\n            variants.append(value)'
    html = once(html, marker, marker + '''
            if getattr(refs, 'proof_names', False):
                variants.reverse()''')

    # Parenthesise a newly declared infix application if the incoming
    # scope would parse it as one bare name in the same Let command.
    marker = '            before = len(names)\n            # Do not move declarations past facts.'
    html = once(html, marker, '            incoming = scope\n' + marker)
    html = once(html, 'opening = _result_words(_display_form(statement,names), scope,',
                'opening = _result_words(_display_form(statement,names), incoming,')
    # The parent receives a fresh copy of each closed inference. Remember
    # the actual declarations and their manuscript aliases before export.
    # history is rolled back together with the checked steps during edits.
    marker = '                    value = A.end(*selected)'
    html = once(html, marker, marker + '''
                    if ending.proving and not prefix:
                        history['proof-inputs', id(A._steps)] = ('', '', _written_inputs(A, ending.refs))''')
    marker = 'def _source_steps(A, start, refs, B, theory, stop=None, *, first=None, target=None, prove=False, readings=None):'
    html = once(html, marker, marker.replace('readings=None', 'readings=None, written=None, remember=None'))
    marker = 'script = _source_steps(frame.arg, first, prior, B, False, first=loc,'
    html = once(html, marker, marker + ' written=history,')
    # A computed step can contain several checked arguments. The paragraph
    # printer later sees them inside a handwritten wrapper, possibly with
    # other goals. Save only the local preferences from the step's own goal.
    # Replaying a recipe follows this same path without changing its tokens.
    marker = "prove=kind=='prove', readings=readings)"
    html = once(html, marker, marker[:-1] + ', remember=history if frame.proving and not prefix else None)')
    marker = "row['sourceSteps'] = _source_steps(A, before, refs, B, frame.theory)"
    html = once(html, marker, marker[:-1] + ', remember=history if frame.proving and not prefix else None)')
    marker = "        local = visible.copy()\n        prefix, dot, digit = (base or '1').rpartition('.')"
    html = once(html, marker, '''        if written is None and root and offset < len(steps) and ':' in steps[-1][1]:
            names = _ProofNames(names, _display_form(steps[-1][1], names, simplify=False))
''' + marker)
    html = once(html, '''                child_names = names.copy()
                lines.append('Proof')
                emit(child_steps, child_notes, local, here + '.1', child_names)
                arg = selections.get(id(child_steps))''', '''                arg = selections.get(id(child_steps))
                inputs = written.get(('proof-inputs', id(child_steps))) if written is not None else None
                if inputs is not None:
                    child_names = _ProofNames(names, *inputs)
                else:
                    child_names = names.child(arg) if isinstance(names, _ProofNames) else names.copy()
                if remember is not None and isinstance(child_names, _ProofNames):
                    remember['proof-inputs', id(child_steps)] = (
                        child_names.result, child_names.premise, child_names.inputs)
                lines.append('Proof')
                emit(child_steps, child_notes, local, here + '.1', child_names)''')
    html = once(html, '''                local = names.copy()
                walk(child_steps,child_notes,0,local)
                arg = children.get(id(child_steps))''', '''                arg = children.get(id(child_steps))
                local = names.child(arg) if isinstance(names, _ProofNames) else names.copy()
                walk(child_steps,child_notes,0,local)''')
    return once(html, '        walk(A._steps,A._display_notes,before,visible.copy(),True)', '''        names = visible.copy()
        if row['kind'] in ('compute', 'prove') and ':' in row['value']:
            names = _ProofNames(names, _display_form(row['value'], names, simplify=False))
        walk(A._steps,A._display_notes,before,names,True)''')


def _result_kinds(html):
    """Keep mathematical roles alongside the canonical verification command."""
    helper = Path(__file__).with_name('result_context.py').read_text(encoding='utf-8')
    helper += '\n\n' + Path(__file__).with_name('leo_economy.py').read_text(encoding='utf-8')
    slot = 'def _search_goal(A, request, hints, row, seconds, number, report, similar, pattern, strict,'
    marker = '# BEGIN RESULT PRIORITIES\n'
    if marker in html:
        start = html.index(marker)
        return html[:start] + marker + helper + '\n\n' + html[html.index(slot, start):]
    html = once(html, slot, marker + helper + '\n\n' + slot)
    html = once(html, "message='This '+('theorem' if kind=='theorem' else 'conclusion')+",
                "message='This '+row.get('resultKind', 'theorem' if kind=='theorem' else 'conclusion')+")
    tip = 'Theorem, Lemma, Proposition and Corollary can have an attached paragraph proof.'
    html = once(html, tip, tip + ' Nearby lemmas can help the search. A corollary can use the '
                'preceding theorem or proposition. Every result requires a checked proof.')
    html = once(html, '                 choice_refs=None):', '                 choice_refs=None, *, nearby=None):')
    slot = "                if frame and frame.theory:\n                    kind = row['kind'] = {'assume': 'axiom', 'conclude': 'theorem'}.get(kind, kind)"
    html = once(html, slot, slot + """
                if (not frame or frame.parent is None) and kind in ('theorem', 'conclude'):
                    heading = _COMMAND.fullmatch(source.strip())
                    if heading and heading[1].lower() in ('lemma', 'theorem', 'proposition', 'corollary'):
                        row['resultKind'] = heading[1].lower()""")
    slot = '                hints = _hint_facts(row, hint_text, body, refs, A)'
    html = once(html, slot, slot + """
                nearby = None
                if kind in ('compute','prove') and seconds > 0 and draft is None and not prefix:
                    # Resolve on demand, inside the active search clock.
                    def nearby(milo=None):
                        local = _nearby_results(frame, rows, numbers, index, body)
                        if milo is None or hint_text or similar:
                            return local
                        from ada_milo import theorem_advice
                        ref = re.fullmatch(_REF, body)
                        ranked = theorem_advice(milo, search_number, frame, rows, numbers, index,
                                                ref[1] if ref else None)
                        return tuple(dict.fromkeys(ranked + local)) if ranked else local
                    nearby.observations = lambda chosen, sources: _observation_results(frame, rows, numbers, index, chosen, sources)""")
    html = once(html, 'result = _search_goal(child, goal, hints, row, seconds, prefix+number, report, similar, pattern, strict)',
                'result = _search_goal(child, goal, hints, row, seconds, prefix+number, report, similar, pattern, strict, nearby=nearby)')
    return once(html, 'pattern, draft is None, refs if choice is not None else None)',
                'pattern, draft is None, refs if choice is not None else None, nearby=nearby)')


def _interactive_editor(html):
    html = _proof_variable_names(html)
    html = _literal_inputs(html)
    html = _readable_map_inputs(html)
    html = _fresh_search(html)
    html = _result_kinds(html)
    html = _batch_status(html)
    html = _written_directions(html)
    html = _proposal_checks(_show_economy(_written_witnesses(_conditional_steps(html))))
    html = _inference_names(html)
    return _preserve_selections(_paragraph_formulators(html))


def attach_search(html, path=SEARCH):
    """Make a self-contained editor. No search files are served to the reader."""
    extra = '\n'.join(search_tag(path if item == SEARCH else item, tag) for tag, item in MODULES)
    tag = '<script id="language-source" type="text/plain">'
    html = once(html, tag, extra + '\n' + tag)
    # An engine can exhaust all its strategies before the wall deadline.
    # Keep that outcome distinct from a search that actually ran out of time.
    marker = '    with _search_clock(seconds, number, report) as budget:'
    html = once(html, marker, marker + '\n        search_deadline = monotonic() + budget')
    html = once(html, ORIGINAL, INTERACTIVE)
    # Conditional searches run on private copies of their result row. The
    # document clock is shared, so it also covers those discarded attempts.
    marker = 'class _DocumentBudget:'
    html = once(html, marker, '''def _search_miss(report, number, seconds, row):
    elapsed = getattr(report, 'spent', {}).get(number)
    if elapsed is None or seconds <= 0:
        return 'No proof was found. No step was added.'
    if elapsed >= seconds:
        return f'Time limit reached ({seconds:g} s). No step was added.'
    # A declaration may be a legitimate fresh output. Explain its role
    # only after search has actually failed, without changing the target.
    request = row.get('requestedExpression')
    if request == '[]':
        return ('An empty slot supplies no evidence. To assert [] itself, '
                'write “Assume [[]]. Then [[]].”')
    if request == '[[]:[]]':
        return ('No proof found. The two [] in [[]:[]] are separate open slots. '
                'For the identity inference on the expression [], write [[[]]:[[]]].')
    if request and ada.isSta(request):
        parts = ada.components(request)
        if len(parts) == 1 and ada._isDeclarationToken(parts[0]):
            return (f'No proof found. {request} declares a formulator. '
                    f'To assert the statement {request} itself, use [{request}] '
                    'in both the assumption and the conclusion.')
    duration = f'{elapsed:.2f} s' if elapsed >= .01 else f'{elapsed*1000:.1f} ms'
    return (f'Search ended before the time limit ({duration} used of {seconds:g} s). '
            'The engine found no proof with the current settings. No step was added.')


''' + marker)
    for quote in ("'", '"'):
        html = once(html, quote + 'No proof found within ADA’s search limits. No step was added.' + quote,
                    '_search_miss(report, prefix+number, seconds, row)')
    # An uncommitted proof has no entries in the notebook registry. Record
    # its own child arguments so explicit witness selections survive replay.
    marker = "nested, local = child\n                if children is None:\n                    "
    html = once(html, marker + 'children = {id(a._steps): a for a in ada._Exp.values()',
                marker + """blocks = ada._Exp.values() if A._pending is None else (item[2] for item in A._pending)
                    children = {id(a._steps): a for a in blocks""")
    slot = "'ada_editor_engine.py':$('#language-source').textContent"
    html = once(html, slot, slot + ''.join(f",'{item.name}':$('#{tag}').textContent" for tag, item in MODULES))
    return _interactive_editor(html)


def refresh_search():
    """Rebuild only the editor's embedded module after editing the solver."""
    from section_dependencies import search_dispatch

    target = SEARCH.parents[2] / "public/editor/index.html"
    html = target.read_text(encoding="utf-8")
    # The full editor adds section search after attach_search. Require the
    # entire final dispatch, including both budget and comparison hooks.
    expected = search_dispatch(INTERACTIVE, once) if 'def _section_search(' in html else INTERACTIVE
    if html.count(expected) != 1:
        raise ValueError("Rebuild the editor first with python3 -B tools/build_editor.py.")
    updated = html
    for tag, path in MODULES:
        prefix = f'<script id="{tag}" type="text/plain" data-version="'
        if updated.count(prefix) != 1:
            raise ValueError("Rebuild the editor first with python3 -B tools/build_editor.py.")
        start = updated.index(prefix)
        end = updated.index("</script>", start) + len("</script>")
        updated = updated[:start] + search_tag(path, tag) + updated[end:]
    # The hosted editor already wraps _prove in _prove_with_claims after
    # the interactive transforms. Reapplying them would replace its call site.
    if 'value = _prove_with_claims(' not in updated:
        updated = _interactive_editor(updated)
    from editor_search_rewrite import install as install_search_rewrites
    updated = install_search_rewrites(updated)
    if updated != html:
        target.write_text(updated, encoding="utf-8")
    print("Interactive search ready. Verification files unchanged.")


if __name__ == "__main__":
    refresh_search()
