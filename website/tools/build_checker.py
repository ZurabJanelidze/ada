#!/usr/bin/env python3
"""Bundle the standalone editor's offline checker for the public reader."""
import json
from pathlib import Path
from check_editions import KERNELS, kernel_guard
from core_runtime import core_runtime


SITE = Path(__file__).resolve().parents[1]
EDITOR = SITE / "src" / "editor" / "ADA_Editor_v133.html"
ASSET = SITE / "public" / "assets" / "publication-checker.js"


# The worker accepts only the reader's verification plan. Its two engine
# requests are constructed here so manuscript data cannot supply runtime
# files, Python extensions, search caches or editor session handles. From v57
# the kernel also rechecks recorded operations supplied as data.
VERIFY = r"""
self.onmessage=async ({data})=>{
  self.onmessage=null;
  try{
    const {plan,contexts,produceContext}=data;
    const {lines,numbers,boolean,imports=[],claims,unfinished,units=[],exportItem}=plan;
    if(!Array.isArray(claims)||!Array.isArray(imports)||
       !Array.isArray(lines)||!Array.isArray(numbers)||lines.length!==numbers.length)
      throw Error('Invalid publication plan.');
    if(boolean||imports.some(item=>item.useBoolean))throw Error('This edition requires a retired add-on.');
    if(imports.some(item=>item.python))
      throw Error('Python extensions cannot be checked in the public reader.');
    const owners=new Map(),groups=new Map();
    for(const group of units)if(group.stamp){
      groups.set(group.stamp,group);
      for(const k of group.at)owners.set(String(numbers[k]),group.stamp);
    }
    const proofGroups=claims.map(({stamp,at,paragraph:p})=>
      [groups.get(stamp)?.at||[at],!p||p.closed&&!p.unfinished]);
    const publicInput=({alias,title,lines,numbers,names,labels,branch})=>({alias,title,lines,numbers,names,labels,branch});
    const request={id:'publication',lines,numbers,boolean:!!boolean,seconds:0,expand:false,proofGroups,contexts,
      importProofs:imports.map(item=>item.proofs||[]),
      imports:imports.map(publicInput)};
    let response;
    const check=createADAEngine(message=>{
      if(message.kind==='proof-progress'||message.kind==='context-progress')self.postMessage(message);
      else response=message;
    });
    await check(/* ADA_RUNTIME */);
    if(response?.kind!=='ready')throw Error('The ADA proof checker could not start.');
    self.postMessage({kind:'checker-ready'});
    await check(request);
    const raw=response?.rows;
    if(response?.importError)throw Error('An inherited theory could not be verified.');
    if(response?.kind!=='result'||!Array.isArray(raw)||raw.length!==lines.length)
      throw Error('The publication could not be checked.');
    // Match projectResult's proof boundaries, including generated subproofs
    // and the final link between each paragraph and the theorem it proves.
    const stamps=[],verdicts={},prerequisites={};
    // Include direct citations and premises used by the strict checker,
    // even when a proof did not explicitly cite those premises.
    for(const [stamp,group] of groups){
      const parents=new Set();
      function add(n){
        const input=owners.get(String(n));
        if(input&&input!==stamp)parents.add(input);
      }
      group.refs.forEach(add);
      for(const k of group.at){
        const row=raw[k];
        row.uses?.forEach(add);
        row.dependencies?.forEach(add);
        if(row.proofOrigin)add(row.proofOrigin.slice(1));
        if(row.provedBy)add(row.provedBy.slice(1));
      }
      prerequisites[stamp]=[...parents];
    }
    function accepted(r){
      if(verifiedResult(r))return true;
      if(!r||r.pending||r.provisional||r.dependencies?.length)return false;
      return r.status==='idle'&&(r.kind==='blank'||r.kind==='comment')||
             r.status==='note'&&(r.kind==='conjecture'||r.kind==='goal');
    }
    for(const {stamp,at,paragraph:p} of claims){
      const parts=(groups.get(stamp)?.at||[at]).map(k=>raw[k]);
      const established=verifiedResult(raw[at])&&parts.every(accepted)&&(!p||
        (p.closed&&!p.unfinished&&verifiedResult(raw[p.begin])&&verifiedResult(raw[p.link])&&
         p.checks.every(i=>raw[i]?.status==='note'||verifiedResult(raw[i]))));
      if(established){
        stamps.push(stamp);
        verdicts[stamp]='confirmed';
      }else{
        // An unproved step inside this very proof makes it invalid. Only a
        // dependency on another claim warrants the editor's waiting badge.
        const dependent=parts.some(r=>r.dependencies?.some(n=>
          owners.has(String(n))&&owners.get(String(n))!==stamp));
        const missing=p&&!p.closed||p?.unfinished||parts.some(r=>r.status==='open'||r.status==='miss')||
          (!p&&raw[at]?.pending&&parts.length===1);
        verdicts[stamp]=missing?'missing':dependent?'dependent':'invalid';
      }
    }
    // A partial historical check still supplies individual results. For a
    // new publication also require all other commands to have succeeded.
    const complete=unfinished===false&&stamps.length===claims.length&&
      raw.some(r=>r.kind==='theory')&&raw.every(accepted);
    const reusedImports=response.reusedImports||0;
    const report={confirmed:stamps.length,stamps,complete,verdicts,prerequisites,reusedImports};
"""

WORKER = VERIFY + r"""    let context=null;
    if(complete&&produceContext&&exportItem&&!exportItem.python&&!imports.some(i=>i.branch)){
      self.postMessage({kind:'preparing-context',report});
      await check({imports:request.imports,boolean:!!boolean,
        exportItem:{...publicInput(exportItem),proofs:exportItem.proofs||[]}});
      if(response?.kind==='context')context=response.context;
    }
    self.postMessage({...report,context});
  }catch(error){
    self.postMessage({error:error.message||'The publication could not be checked.'});
  }
};
"""

WRAPPER = r"""// Generated by tools/build_checker.py from the standalone ADA editor.
(() => {
  'use strict';
  const script=new Blob([/* ADA_WORKER */],{type:'text/javascript'});
  window.adaCheckEdition=(plan,{signal,onProgress,onPrepare,produceContext=false,deferContext=false,contexts=[]}={})=>new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(script);
    let worker,finishContext;
    // Only guard runtime startup. A single synchronous kernel operation,
    // Python replay or import snapshot can run for minutes between messages.
    const startup=setTimeout(()=>done(null,'The ADA proof checker could not start.'),180000);
    const cancel=()=>done(null,'Publication check cancelled.');
    function done(result,error){
      signal?.removeEventListener('abort',cancel);
      clearTimeout(startup);
      worker?.terminate();
      URL.revokeObjectURL(url);
      if(finishContext)finishContext(result?.context||null);
      else if(error)reject(new Error(error));
      else resolve(result);
    }
    try{
      if(signal?.aborted)return cancel();
      signal?.addEventListener('abort',cancel,{once:true});
      worker=new Worker(url);
      worker.onmessage=({data})=>{
        if(data.kind==='checker-ready'){clearTimeout(startup);return}
        if(data.kind==='preparing-context'){
          onPrepare?.();
          // Publication needs only the final strict verdict. Make the
          // reusable import representation in this isolated worker while
          // the browser saves that verdict. Offline certification waits
          // for both before writing anything to the shared Lab database.
          if(deferContext){
            signal?.removeEventListener('abort',cancel);
            const contextReady=new Promise(finish=>{finishContext=finish});
            resolve({...data.report,contextReady});
          }
          return;
        }
        if(data.kind==='context-progress')return;
        if(data.kind==='proof-progress'){
          if(signal?.aborted)return;
          onProgress?.(data);
          return;
        }
        done(data,data.error);
      };
      worker.onmessageerror=()=>done(null,'Could not read the proof check result.');
      worker.onerror=event=>{
        event.preventDefault();
        done(null,'The browser could not run the ADA proof checker.');
      };
      worker.postMessage({plan,contexts,produceContext});
    }catch(error){done(null,error.message||'The proof checker is unavailable.')}
  });
})();
"""


def verification_worker(kernel):
    """Keep older workers byte-identical. Recorded proof operations are available from v57."""
    if kernel not in ('57', '58', '59', '60', '61', '62', '63', '64', '65'):
        return WORKER
    from build_reader import once
    fields = 'alias,title,lines,numbers,names,labels,branch'
    worker = once(WORKER, '({'+fields+'})=>({'+fields+'})',
                  '({'+fields+',replayLines})=>({'+fields+',replayLines})')
    return once(worker, 'expand:false,proofGroups,contexts,',
                'expand:false,proofGroups,contexts,replayLines:plan.replayLines,')


_SAVED_OPERATIONS = r'''
def _valid_saved_operations(actions, nested=False):
    """Only the data emitted by _proof_recipe, never executable source or a verdict."""
    def strings(values):
        return isinstance(values, list) and all(isinstance(v, str) for v in values)

    def substitution(v):
        return isinstance(v, str) or (isinstance(v, dict) and set(v) == {'parameters', 'body'}
            and strings(v['parameters']) and isinstance(v['body'], str))

    if not isinstance(actions, list) or not actions:
        return False
    for op in actions:
        if not isinstance(op, list) or not op:
            return False
        if op[0] == 'argument':
            valid = (len(op) == 3 and (op[2] is None or isinstance(op[2], str))
                     and _valid_saved_operations(op[1], True))
        elif op[0] == 'restate' or (nested and op[0] == 'assume'):
            valid = len(op) == 2 and isinstance(op[1], str)
        elif op[0] == 'introduce':
            valid = (len(op) == 4 and isinstance(op[1], str)
                     and strings(op[2]) and isinstance(op[3], str))
        elif op[0] == 'apply':
            valid = (len(op) in (4, 5) and op[4:] in ([], ['conditional'])
                     and isinstance(op[1], str) and isinstance(op[2], list)
                     and all(map(substitution, op[2])) and strings(op[3]))
        else:
            return False
        if not valid:
            return False
    return True


def _saved_derivation(A, request, recipe, choice_refs):
    # _reuse_proof stages every operation on a private branch. Only a
    # checked derivation of this exact target can extend the argument.
    if recipe == [['choice']]:
        # A known existential can freshen inner binders when choosing its
        # witness. The kernel checks the rule, output pins and condition.
        if choice_refs is not None:
            value = _direct_choice(A, request, choice_refs)
            if value:
                return value
        raise ValueError('The recorded witness does not follow from a known existential here.')
    try:
        if _valid_saved_operations(recipe) and _reuse_proof(A, request, recipe):
            return request
    except (ValueError, TypeError, KeyError, IndexError, RecursionError, ada._SearchLimit):
        pass
    raise ValueError('The recorded steps do not prove this goal here. Check this step again.')


'''


def install_leo_boundaries(html):
    """Use identical strict scope recovery in the editor and public checker."""
    from build_reader import once
    code = (Path(__file__).with_name('leo_boundaries.py')).read_text(encoding='utf-8')
    marker = 'def run_document(lines, numbers, boolean=False,'
    html = once(html, marker, code + '\n\n' + marker)
    # In an attached Leo proof, an unhinted conclusion may be a
    # restatement of a fact or of a discharged inference. All spelling
    # variants must keep the same command identity. Use ordinary kernel
    # evidence at the current depth, never the closed child's local facts.
    point = 'if rest and not ada.contextTokens(goal) and not ada._missing_components('
    indent = html[html.rfind('\n', 0, html.index(point))+1:html.index(point)]
    condition = [
        "leo_repeat = None",
        "if (not rest and not hint_text and not similar and choice is None",
        "        and '_saved_operations' not in row and not row.get('checkedSteps')):",
        "    leo_repeat = _leo_restatement(frame, lines, rows, index, goal)",
        "if leo_repeat or rest and not ada.contextTokens(goal) and not ada._missing_components(",
    ]
    if 'def _leo_local_definition(' in html:
        # An unhinted statement can follow directly by the definition
        # introduced within this proof. Otherwise keep the normal search.
        condition.insert(0, 'converted = None')
        condition[-1:] = [
            "    if not leo_repeat and _leo_attached(frame, lines) and _leo_has_local_definition(frame):",
            "        converted = _leo_local_definition(frame, goal, refs, row)",
            "if converted is not None:",
            # A converted equality may bind fresh names. End the saved
            # derivation at exactly the requested spelling for strict replay.
            "    value = converted if converted == goal else A.restate(goal)",
            "    row['checkedSteps'] = _proof_recipe(A, start)",
            condition[-1].replace('if ', 'elif ', 1),
        ]
    html = once(html, point, ('\n'+indent).join(condition))
    point = "row['alreadyKnown'] = True"
    steps = [
        point,
        "if leo_repeat:",
        "    row.update(directCitation=leo_repeat != 'earlier', fromDischarge=leo_repeat == 'discharge',",
        "               checkedSteps=[['restate', str(goal)]])",
    ]
    html = once(html, point, ('\n'+indent+'    ').join(steps))
    marker = 'def _parse(source):'
    html = once(html, marker, marker + r"""
    if source.endswith('\ufe02') and _LEO_CHECKING.fullmatch(source):
        source = source[:-1]""")
    marker = '    if cache is not None:\n        return cache.check(lines,numbers,boolean,imports,seconds,report,expand,retry)'
    html = once(html, marker, r"""    if cache is not None:
        cache.leo_index = None
    if any(line.endswith('\ufe02') and _LEO_CHECKING.fullmatch(line) for line in lines):
        return _leo_document(cache, lines, numbers, boolean, imports, seconds, report, expand, retry)
""" + marker)
    html = once(html, '    rows, _, frame = _run_lines(src, numbers, history=trial, proof_progress=progress,',
                '    rows, _, frame, leo_plan = _leo_import(src, numbers, history=trial, proof_progress=progress,')
    # Strict and draft replay must compare the very same scope tree.
    marker = '    def needs_draft(row):'
    html = once(html, marker, """    if leo_plan:
        src, numbers = leo_plan.lines, leo_plan.numbers
        item = dict(item, numbers=numbers)
""" + marker)
    projection = """    if leo_plan:
        rows = leo_plan.project(rows)
"""
    if 'def _language_view(' in html:
        projection += """        if language_imports is not None and language_imports[-1]:
            view = language_imports[-1]
            view['lines'], view['numbers'] = leo_plan.original
            view['rows'] = leo_plan.project(view['rows'])
"""
    html = once(html, '    history.update(trial)\n    return rows, frame',
                projection + '    history.update(trial)\n    return rows, frame')
    html = once(html, '                strict=cache.run.rows[i]',
                '                k=cache.leo_index[i] if cache.leo_index else i\n                strict=cache.run.rows[k]')
    return once(html, 'event=getattr(cache.run.log[i]', 'event=getattr(cache.run.log[k]')


def install_verified_replays(html, *, publication=False, kernel=KERNELS[-1]):
    """Validate stored deductions for imports, publication and read-only structure scans."""
    from build_reader import once
    if 'def _valid_saved_operations(' in html:
        return html
    html = install_leo_boundaries(html)
    # A cached import must describe the same derivation as well as the
    # same manuscript. Leave plans without recorded operations unchanged.
    marker = 'item.branch||null,!!item.python'
    html = once(html, marker, marker + ',...(item.replayLines?[item.replayLines]:[])')
    marker = 'def _reuse_proof(A, request, recipe):'
    html = once(html, marker, _SAVED_OPERATIONS + marker)
    if not publication:
        # A focused check can omit proofs that consumed fresh variable
        # names. Only retry an unambiguous proposal on a new kernel branch.
        helper = Path(__file__).with_name('scoped_replay.py').read_text(encoding='utf-8')
        html = once(html, marker, helper + '\n\n' + marker)
        expression = '_valid_saved_operations(recipe) and _reuse_proof(A, request, recipe)'
        html = once(html, expression, expression.replace('_reuse_proof', '_reuse_scoped_proof'))
    replay_guard = kernel_guard('57', kernel)
    marker = "                   prefix=item['alias']+'.', exact=item.get('python', False))"
    html = once(html, marker, marker + """
    if getattr(ada, '__version__', None) """ + replay_guard + """ and item.get('replayLines'):
        options['seconds'] = 0
        options['report'].replay_lines = item['replayLines']""")
    # A draft may temporarily borrow an unproved claim or stage a search
    # result. It is never evidence for a recorded derivation. Keep the
    # strict rows and their actual kernel trace for these checks.
    html = once(html, '    if any(map(needs_draft, rows)):',
                "    if not getattr(options['report'], 'replay_lines', None) and any(map(needs_draft, rows)):")
    if publication:
        marker = "        cache.inspect_expression=data['id']=='expression'"
        html = once(html, marker, marker + "\n        cache.replay_lines=data.get('replayLines')")
        marker = "            fork=next((i for i,r in enumerate(audit) if r.get('targetValue')),None)"
        html = once(html, marker, marker.replace('fork=next', "fork=None if getattr(self, 'replay_lines', None) else next"))
        # Interactive recipes distinguish a checked conditional application
        # from a full application. Both use the same kernel _apply method.
        html = once(html, 'full_only=True, outputs=tuple(map(ada.exp, op[3])))',
                    "full_only=op[4:] != ['conditional'], outputs=tuple(map(ada.exp, op[3])))")
    else:
        # A saved file is untrusted. Keep these operations separate from
        # interactive search proposals, including when the worker is reused.
        marker = "        cache.replay_lines=data.get('replayLines', {})"
        html = once(html, marker, marker + """
        stored = data.get('structureReplay') if getattr(ada, '__version__', None) in ('57', '58', '59', '60', '61', '62', '63', '64', '65') else None
        cache.structure_replay = stored if isinstance(stored, dict) else {}""")
        # A background scan can resume an unchanged prefix. The same words
        # with different (or missing) deductions require a new inspection.
        marker = '            keys=[(n,line,restored.get(i)) for i,(n,line) in enumerate(zip(numbers,lines))]'
        html = once(html, marker, """            recorded = getattr(self, 'structure_replay', {})
            keys=[(n,line,restored.get(i),recorded.get(str(n))) for i,(n,line) in enumerate(zip(numbers,lines))]""")
    # Use the original command number, including any generated rest stages,
    # before _search_goal receives a potentially shared search-budget key.
    marker = "                hints = _hint_facts(row, hint_text, body, refs, A)"
    field = "'replay_lines'" if publication else "'replay_lines' if prefix else 'structure_replay'"
    html = once(html, marker, marker + """
                if draft is None and kind in ('compute', 'prove'):
                    holder = report if prefix else getattr(report, 'memory', None)
                    records_by_line = getattr(holder, """ + field + """, None)
                    if isinstance(records_by_line, dict) and number in records_by_line:
                        row['_saved_operations'] = records_by_line[number]""")
    marker = "    rules = tuple(h for h in row.get('hintRefs', ()) if h in _RULE_HINTS)"
    return once(html, marker, """    if strict and '_saved_operations' in row:
        return _saved_derivation(A, request, row.pop('_saved_operations'), choice_refs)
""" + marker)


def engine_parts(editor_path, kernel="53"):
    html = Path(editor_path).read_text(encoding="utf-8")
    if '<script id="search-source"' in html or 'from ada_search import' in html:
        raise ValueError("Build verification from the standalone source, never the interactive search bundle.")

    html = core_runtime(html)
    if kernel not in KERNELS:
        raise ValueError("Unsupported publication kernel")
    if kernel in ('55', '57', '58', '59', '60', '61', '62', '63', '64', '65'):
        # Share only parsing and binding support with the interactive editor.
        # Never import its search module, caches, or draft verdicts.
        from editor_fresh_names import apply
        from editor_kernels import index_history
        html = index_history(apply(html, kernel=kernel))
    from grouped_conjunction import apply as grouped_parser
    html = grouped_parser(html)
    from build_reader import once
    from argument_expressions import install as argument_expressions
    html = argument_expressions(html, once, goals=int(kernel) >= 61, kernel=kernel)
    if kernel in ('57', '58', '59', '60', '61', '62', '63', '64', '65'):
        html = install_verified_replays(html, publication=True, kernel=kernel)
    if int(kernel) >= 62:
        from core_runtime import adapt_closure
        html = adapt_closure(html, once)
    if int(kernel) >= 63:
        from empty_assumption import install as install_empty_assumption
        html = install_empty_assumption(html, once)

    if int(kernel) >= 65:
        html = once(html, "    if frame.parent is not None or ending.header is None or lines[ending.header] != 'Proof':",
                    "    if (frame.parent is not None and not frame.theory) or ending.header is None or lines[ending.header] != 'Proof':")

    def script(name):
        marker = f'<script id="{name}"'
        if html.count(marker) != 1:
            raise ValueError(f"Expected one {name!r} script in the standalone editor")
        start = html.index(">", html.index(marker)) + 1
        return html[start:html.index("</script>", start)]

    engine = script("worker")
    if "function createADAEngine(emit)" not in engine:
        raise ValueError("Check the editor's worker entry point")
    start = html.index("function verifiedResult(r){")
    verified = html[start:html.index("\n}", start) + 2]
    runtime = {"packed": script("packed"), "sources": {
        "ada.py": script("ada-source"),
        "ada_editor_engine.py": script("language-source"),
    }}
    if kernel != '53':
        path = SITE / 'src/editor' / f'ada_v{kernel}.py'
        source = path.read_text(encoding='utf-8')
        if f'__version__ = "{kernel}"' not in source.splitlines():
            raise ValueError(f'Unexpected kernel in {path.name}')
        compile(source, path.name, 'exec')
        runtime['sources']['ada.py'] = source
    return engine + "\n" + verified, runtime, script("licenses")


def write_asset(output_path, asset, licenses):
    asset += "\n/*\n" + licenses.replace("*/", "* /") + "\n*/\n"
    if len(asset.encode("utf-8")) > 25_000_000:
        raise ValueError("The public proof checker exceeds the single-asset size limit")
    Path(output_path).write_text(asset, encoding="utf-8")


def build(editor_path, output_path):
    engine, runtime, licenses = engine_parts(editor_path)
    worker = engine + WORKER.replace("/* ADA_RUNTIME */", json.dumps(runtime))
    asset = WRAPPER.replace("/* ADA_WORKER */", json.dumps(worker))
    write_asset(output_path, asset, licenses)


if __name__ == "__main__":
    build(EDITOR, ASSET)
