"""Build the current core-only runtime from the archived standalone release."""
import re
from pathlib import Path
from build_reader import import_references, once
from editor_infer_with import checked_inputs


def core_runtime(html):
    """Use the same core for the editor, publication checker and Python export."""
    def replace_block(left, right, new=''):
        nonlocal html
        if html.count(left) != 1:
            raise ValueError('Unexpected core integration point ' + left)
        start = html.index(left)
        html = html[:start] + new + html[html.index(right, start + len(left)):]

    # A strictly discharged definition is never borrowed as a provisional
    # theorem. Do not replay an entire successful import in draft mode just
    # because its definition headings recorded the expected equality.
    html = once(html, """    if any(r.get('targetValue') for r in rows):
        expected, _ = _Draft(src, numbers, rows, dict(options, history=history)).evaluate()""",
                """    def needs_draft(row):
        return row.get('targetValue') and not (
            row.get('namingClaim') and row.get('provedBy') and row['status']=='ok'
            and not row.get('pending') and row.get('value')==row['targetValue'])
    if any(map(needs_draft, rows)):
        expected, _ = _Draft(src, numbers, rows, dict(options, history=history)).evaluate()""")
    # A failed QED flags the opening before the actual erroneous sentence.
    # Prefer the first concrete failure inside that argument on either pass.
    marker = 'def _verify_import(src, item, base, B, refs, named, origins, seconds, report, history, progress=None):'
    html = once(html, marker, """def _import_failure(item, rows, index):
    numbers = item['numbers']
    number = str(numbers[index])
    message = rows[index].get('message')
    if message == 'This argument did not close successfully.':
        root = number.removesuffix('.0.0')
        for k in range(index+1, len(rows)):
            n, row = str(numbers[k]), rows[k]
            if root != number and not n.startswith(root+'.'):
                break
            if row['status'] in ('error','miss','open') and row.get('message') and row['message'] != message:
                number, message = n, row['message']
                break
    return 'Line '+number+'. '+(message or 'Resolve the outstanding proofs before importing.')


""" + marker)
    html = once(html, "        for n, r in zip(numbers, expected):",
                "        for idx, (n, r) in enumerate(zip(numbers, expected)):")
    html = once(html, "raise ValueError('Line '+n+'. '+(r.get('message') or 'Resolve the outstanding proofs before importing.'))",
                "raise ValueError(_import_failure(item, expected, idx))")
    html = once(html, "raise ValueError('Line ' + item['numbers'][error] + '. ' + rows[error]['message'])",
                "raise ValueError(_import_failure(item, rows, error))")
    replace_block('<script id="boolean-source"', '<script id="extract-source"')
    html = html.replace('includes ada.py version 53 and ADA_Boolean.', 'includes ada.py version 53.')
    html = once(html, 'import ada, ADA_Boolean', 'import ada')
    html = once(html, '_booleans = None\n_boolean_number = 0\n', '')
    html = once(html, 'global _booleans, _boolean_number, _session', 'global _session')
    replace_block('    if data["boolean"] and _booleans is None:', '    try:\n        cache=', '''    if data.get("boolean"):
        raise ValueError("This file requires a retired add-on.")
''')
    html = once(html, '_booleans if data["boolean"] else False', 'False')
    html = once(html, 'name in ("ada", "ADA_Boolean")', 'name == "ada"')
    html = once(html, 'A declared infix (including the one in ADA_Boolean)', 'A declared infix')
    # The normal proof deadline covers ADA operations without importing an
    # optional logic package. Retain the timeout for direct and guided search.
    html = once(html, '    import ADA_Boolean as logic\n', '')
    html = once(html, ", (logic, '_parts'), (logic, '_apply')", '')
    replace_block('def _boolean_proof(', 'def _template_scope(')
    replace_block('def _boolean_target(', 'def _draft_search(')
    replace_block("    for name, value in getattr(B, 'rules', {}).items():", '    # A subargument can end')
    replace_block("        B = options['B']\n        if B:", "        code.append('ada.notebook(")
    html = once(html, 'while base is not None and (not B or base is not B.theory):', 'while base is not None:')
    replace_block("    if source.startswith('$') and B is not None", '    parts = ada.components(rule)',
                  '    rule = _word_citation(source, refs)\n')
    replace_block("    if text.startswith('$'):\n        if B is None:", '    apply = _APPLY.fullmatch(text)',
                  """    if text.startswith('$'):
        raise ValueError("Choose a named rule from an imported theory.")
""")
    html = once(html, 'the existing expression and Boolean searches', 'ordinary expression search')
    replace_block("    if re.match(r'Boolean", '    if not text:')
    html = once(html, "{'ADA_Boolean': 'ADA_Boolean'} if B else {}", '{}')
    # Retain the context schema for ordinary editions. Its root is always
    # the first real import. There is no package scope to save or restore.
    replace_block("    B, arg = options['B'], options['base']", '        scopes.append(_dump_import_scope(arg))',
                  """    arg = options['base']
    scopes = []
    while arg is not None:
""")
    html = once(html, 'boolean=bool(B), bindings=', 'boolean=False, bindings=')
    html = once(html, "snapshot['boolean'] != bool(B)", "snapshot['boolean']")
    html = once(html, '    base = B.theory if B else None\n    for scope in snapshot',
                '    base = None\n    for scope in snapshot')
    html = once(html, '        self.outer=None\n', '')
    replace_block('        base=boolean.theory if boolean', '        ada._Exp,ada._notebook=self.registry,self.notebook')
    replace_block('            if base is not None:\n                self.outer=', '            ada._Exp,ada._notebook,ada._expNo=saved')

    replace_block('    if boolean:\n        import ADA_Boolean', '    imported_names = dict(origins)', '''    if boolean:
        raise ValueError("This file requires a retired add-on.")
    base, origins = None, {}
''')
    html = re.sub(r'(?m)^( +)if not \(B and name in B.rules\):\n    ( +named\[name\] = )', r'\2', html)
    html = html.replace(r" and not re.match(r'Boolean(?:\s|$)', body, re.I)", '')
    replace_block('    if kind == \'compute\' and re.match(r"Boolean',
                  '    if request is None:\n        request = _statement(body, refs, cite=True)')
    replace_block("                if kind == 'compute' and row.get('iff') and re.match", "                if kind == 'definition':")
    start = html.index('                            goal = request if request is not None else _statement(')
    end = html.index('                    except _TimedOut as exc:', start)
    ordinary = ''.join(line[4:] for line in html[start:end].splitlines(keepends=True))
    replace_block('                        if re.match(r"Boolean', '                    except _TimedOut as exc:', ordinary)
    replace_block('                        if B is not None and re.match(r"Boolean', "                        row.update(status='miss'")
    html = once(html, '                            # Boolean search has its own, different syntax.\n', '')
    html = checked_inputs(html, once)
    code = html.split('<script id="language-source" type="text/plain">', 1)[1].split('</script>', 1)[0]
    compile(code, 'ada_editor_engine.py', 'exec')
    if 'ADA_Boolean' in code or '_boolean_' in code:
        raise ValueError('Unexpected add-on dependency in the proof engine.')
    return html


def adapt_closure(html, once):
    """Use the same checked v62 application in the editor and the public checker."""
    # A theorem can state either the closed inference or its consequence.
    # Only at the proof attached to that theorem may the checker request
    # the latter. A nested proof inherits .proving but has its own result.
    marker = 'def _same_naming_goal(expected, value, fixed):'
    html = once(html, marker, r'''_APPLY_CHILD = getattr(ada, '_apply_child', None)


def _linked_conclusion(frame, ending, lines, numbers, at, scope):
    """Read the claim of an attached proof in an unmarked manuscript plan."""
    if frame.parent is not None or ending.header is None or lines[ending.header] != 'Proof':
        return
    ref = str(numbers[ending.header])
    if ref.endswith('.0.0') and at+2 < len(lines):
        # Imported paragraph proofs precede their theorem. Read its target
        # without making it available as evidence anywhere in the proof.
        if lines[at+2] != 'Proof of @'+str(numbers[at+1])+' by @'+ref:
            return
        source = lines[at+1].removesuffix('\ufe01')
        kind, body = _parse(source.replace('∧\ufe00', '∧'))
        if kind == 'theorem':
            refs = _LineRefs(frame.refs)
            refs.grouped_conjunction = '∧\ufe00' in source
            refs.argument_input = False
            refs.logical = _logical_roles(frame.arg)
            refs.bind(scope)
            return _statement(body, refs, cite=True)
    elif ending.header and _parse(lines[ending.header-1])[0] == 'theorem':
        # Earlier saved plans place a plain Proof immediately after the
        # claim, sometimes without a separate Proof-of command.
        return frame.refs.get(str(numbers[ending.header-1]))


def _proof_application(frame, ending, value, expected, naming, lines, numbers, at, scope):
    if _APPLY_CHILD is None or not value.startswith('[:'):
        return False
    if not ending.proving:
        expected = _linked_conclusion(frame, ending, lines, numbers, at, scope)
    elif ending.proving == frame.proving:
        return False
    elif expected is None:
        expected = frame.refs.get(ending.proving)
    if isinstance(expected, _Note):
        expected = expected.statement
    if not expected:
        return False
    output = ada._inference_parts(ada.components(value)[0])[1]
    if naming:
        return _same_naming_goal(expected, output, frame.arg._fixed_tokens)
    return not _same_goal(expected, value, scope) and _same_goal(expected, output, scope)


''' + marker)
    html = once(html, """                        naming = heading.get('namingClaim')
                        if naming:""", """                        naming = heading.get('namingClaim')
                        apply_child = _proof_application(frame, ending, value, expected, naming,
                                                         lines, numbers, index, scopes.table[rows[ending.header]['scope']])
                        if apply_child:
                            value = ada._inference_parts(ada.components(value)[0])[1]
                        if naming:""")
    html = once(html, '                        value = frame.arg.conclude(A)',
                '''                        if apply_child:
                            value = frame.arg.conclude(A, apply=True)
                            row['appliedClosure'] = True
                        else:
                            value = frame.arg.conclude(A)''')
    # The one-line Theorem-Definition has a checked, assumption-free
    # introduction as its proof. Learn the equality, not its wrapper.
    html = once(html, '        value = A.conclude(proof)',
                '        value = A.conclude(proof, apply=True) if _APPLY_CHILD is not None else A.conclude(proof)')
    # Prove @n runs inside a temporary child. Its last step has already
    # established the requested goal. Apply exactly that outermost closure.
    html = once(html, '\n    value = trial.conclude(child)',
                '\n    value = trial.conclude(child, apply=True) if _APPLY_CHILD is not None else trial.conclude(child)')
    html = once(html, "                    finish = owner+'.conclude('+name+')'",
                """                    option = ', apply=True' if row.get('appliedClosure') else ''
                    finish = owner+'.conclude('+name+option+')'""")
    html = once(html, "                line = parent + '.conclude(' + name + ')'",
                """                option = ', apply=True' if _APPLY_CHILD is not None and call is _APPLY_CHILD else ''
                line = parent + '.conclude(' + name + option + ')'""")
    return html


def core_editor(html, *, standalone=False):
    from empty_assumption import install as empty_assumption
    html = adapt_closure(import_references(core_runtime(html)), once)
    html = empty_assumption(html, once)
    # Give the author examples in the manuscript's vocabulary. Keep editor
    # feedback separate from the versioned publication checker.
    diagnostics = Path(__file__).with_name('assertion_diagnostics.py').read_text(encoding='utf-8')
    marker = 'def _english(text, refs):'
    html = once(html, marker, diagnostics + '\n\n' + marker)
    html = once(html, """                role = 'for any' if word == 'if' else witness
                raise ValueError('A bare formulator such as '+v+' belongs after “'+role+'”. Give an assertion here, such as P(x) or ⊢(p).')""",
                """                raise _BareAssertion(v, word, text, refs)""")
    html = once(html, """                row.update(status='error', message=str(exc))
                if kind == 'introduce':
                    row['verdict'] = {'state':'invalid', 'message':str(exc)}""",
                """                message = str(exc)
                if isinstance(exc, _BareAssertion):
                    reason, example = exc.explain(body)
                    row['assertionError'] = dict(reason=reason, example=example)
                    if example:
                        message = f'{reason} Try “{example}”.'
                row.update(status='error', message=message)
                if kind == 'introduce':
                    row['verdict'] = {'state':'invalid', 'message':message}""")
    # Keep the explicit legacy declaration readable in earlier editions. New
    # manuscripts use arbitrary predicates and need no fixed vocabulary.
    html = once(html, "raise ValueError('Give a filled assertion such as R(x). For a propositional letter p, declare Atom() and use Atom(p).')",
                "raise _BareAssertion(v, 'operand', '', refs)")
    html = once(html,
                'To assert a propositional letter, declare <code>Atom()</code> and write <code>Atom(p)</code>. Within a symbolic formula <code>p ⇒ q</code> then abbreviates <code>Atom(p) ⇒ Atom(q)</code>.',
                'For a general propositional law, use arbitrary predicates and arguments. For example, <code>For any p, q, P(), Q(), we have (P(p) ∧ (P(p) ⇒ Q(q))) ⇒ Q(q).</code> No formulator declaration is needed.')
    html = once(html, "'ADA_Boolean.py':$('#boolean-source').textContent,", '')
    html, count = re.subn(r',ADA_Boolean:"[a-zA-Z0-9+/=]+"', '', html)
    if count != 1:
        raise ValueError('Unexpected Python export payload')
    html = once(html, "for(const name of active.boolean?['ada','ADA_Boolean']:['ada'])", "for(const name of ['ada'])")
    # Keep the header reader for historical files. Never silently switch the
    # assumptions, restore their badges, or overwrite the original on save.
    html = once(html, 'function load(data,existing=false){', """const retiredNotice='This document uses the retired Boolean add-on. Its source is unchanged.';
const needsRetiredAddon=data=>data.boolean||data.imports?.some(item=>item.useBoolean);
function load(data,existing=false){
 if(needsRetiredAddon(data)){
   if(!existing)throw Error(retiredNotice);
   blink(retiredNotice);
   if(editor)return;
   data={};existing=false
 }""")
    # Reject unsupported imports before touching the cache or closing the
    # dialog. The shared reader can still decode a historical file for display.
    html = once(html, 'pack=await decodeSource(raw);source=pack.source;', '''pack=await decodeSource(raw);
       if(needsRetiredAddon(pack))throw Error(retiredNotice);
       source=pack.source;''')
    if not standalone:
        html = once(html, '     const items=inheritedEdition(entry,pack,reload,existing);', '''     if(needsRetiredAddon(pack))throw Error(retiredNotice);
     const items=inheritedEdition(entry,pack,reload,existing);''')
    html = once(html, 'function changeImports(items,enable=false){', 'function changeImports(items){')
    html = once(html, '     let enable=false;\n', '')
    html = once(html, '       enable=enable||f.pack.boolean;\n', '')
    html = once(html, 'changeImports(list,enable)', 'changeImports(list)')
    if not standalone:
        html = once(html, 'changeImports(items,pack.boolean)', 'changeImports(items)')
        html = once(html, ' if(pack.boolean)item.useBoolean=true;\n', '')
    return html
