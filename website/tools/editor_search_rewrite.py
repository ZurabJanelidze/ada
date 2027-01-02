"""Replay and print simultaneous search steps in the interactive editor only."""

# A batch is a list of full rule applications or citations, followed by the
# one-based output order. An empty list of positions means all. Search does
# not batch fresh outputs, conditional applications or implicit subproofs.
RECIPES = '''
def _valid_search_rewrite(op):
    def positions(values):
        return isinstance(values, list) and all(type(n) is int and n > 0 for n in values)

    if not (_REWRITE_NOTE and len(op) == 3 and isinstance(op[1], list)
            and op[1] and positions(op[2])):
        return False
    for part in op[1]:
        if not isinstance(part, list) or not part:
            return False
        if part[0] == 'restate':
            if not (len(part) == 2 and isinstance(part[1], str) and ada.isSta(part[1])
                    and part[1] and ada.N not in ada.components(part[1])
                    and not ada.contextTokens(part[1])):
                return False
        elif part[0] == 'apply':
            if not (len(part) == 5 and part[3] == [] and positions(part[4])
                    and _valid_saved_operations([part[:4]]) and ada.isInf(part[1])):
                return False
            outputs = ada._inference_parts(part[1])[1]
            if not outputs or ada.N in ada.components(outputs) or ada.contextTokens(outputs):
                return False
        else:
            return False
    return True


def _search_rewrite_operation(note, encode):
    parts = []
    for item, checked in zip(note.selections, note.parts):
        if not isinstance(item.source, str) or item.rename or item.keep or item.outputs:
            raise ValueError('This rewrite requires its original references.')
        if item.kind == 'cite':
            parts.append(['restate', str(item.source)])
        elif item.kind == 'use' and not (checked.call.derived or checked.call.citation):
            if not all(isinstance(v, (str, ada.Abstraction)) for v in item.inputs):
                raise ValueError('Unsupported search substitution.')
            parts.append(['apply', str(checked.call.rule), list(map(encode, item.inputs)),
                          [], list(item.take or ())])
        else:
            raise ValueError('Expected an independent citation or full application.')
    op = ['rewrite', parts, list(note.order or ())]
    if not _valid_search_rewrite(op):
        raise ValueError('Unsupported simultaneous search step.')
    return op


def _has_search_rewrite(steps):
    return any(op[0] == 'rewrite' or (op[0] == 'argument' and _has_search_rewrite(op[1]))
               for op in steps)


'''
RECORD = '''            elif isinstance(call, _REWRITE_NOTE):
                op = _search_rewrite_operation(call, encode)
                if publication:
                    # The immutable v60 checker understands explicit rewrites
                    # in source. Its abbreviated-step format predates them.
                    # Recheck each full rule and cite the exact joint output.
                    actions.extend(part[:4] for part in op[1] if part[0] == 'apply')
                    op = ['restate', str(value)]
'''
REPLAY = '''            elif op[0] == 'rewrite':
                if not _valid_search_rewrite(op):
                    raise ValueError('Invalid simultaneous search step.')
                parts = [ada.cite(ada.exp(part[1])) if part[0] == 'restate' else
                         ada.use(ada.exp(part[1]), *map(decode, part[2]),
                                 full_only=True, take=tuple(part[4]) or None)
                         for part in op[1]]
                block.rewrite(*parts, order=tuple(op[2]) or None)
'''
SOURCE = '''
def _generated_rewrite_source(note, local, names, scope):
    """Reference only earlier lines, including assertions in local assumptions."""
    def label(term, fixed):
        if term in local:
            return local[term]
        signature = ada._proof_signature(term, fixed)
        for fact, ref in local.items():
            if ada._proof_signature(fact, fixed) == signature:
                return ref
        raise ValueError('No visible reference for a simultaneous selection.')

    def positions(values):
        return ', '.join(map(str, values))

    clauses = []
    for item, checked in zip(note.selections, note.parts):
        if item.kind == 'cite':
            # A normal assertion follows “by” in the v60 reader. “as in”
            # preserves an inference intact, even one without premises.
            clauses.extend(('as in ' if ada.isInf(fact) else 'by ') + label(fact, names)
                           for fact in ada.components(item.source))
            continue
        call = checked.call
        clause = 'by ' + (local.get(call.rule) or label(call.source, call.fixed))
        args = _call_words(call, names, scope)
        if args:
            clause += ' with ' + args
        if item.take:
            clause += ' taking ' + positions(item.take)
        clauses.append(clause)
    source = ' and '.join(clauses)
    if note.order:
        source += ' in order ' + positions(note.order)
    return source


'''


# The implicit paragraph elides one or more Proof/QED wrappers, so a local
# assumption's raw address is no longer its label in the editable text.
PARAGRAPH = r"""
// Translate each separate selection. Keep the numbered public address,
// since a title can contain clause words such as “taking” or “in order”.
function writtenRewrite(rows,i,labels,used){
 const text=rows[i].line.text;
 if(!['60','61','62','63','64','65'].includes(kernelVersion)||!/^(?:Conclude|Theorem) (?:by|as in) @/.test(text)||
    !/ (?:and (?:by|as in) @|taking \d|in order \d)/.test(text))return;
 const visible=new Map(citationOptions(rows,i).map(o=>[o.ref,o.qualified]));
 return text.replace(/((?:^Conclude |^Theorem | and )(?:by|as in) )(@(?:[A-Za-z_]\w*\.)?\d+(?:\.\d+)*)/g,
   (_,prefix,ref)=>{
     const local=labels.get(ref);
     if(!local)return prefix+(visible.get(ref)||ref);
     used.add(local);
     return prefix+'['+local.stamp+']'
   })
}
"""


def install(html):
    """Run after the ordinary simultaneous parser and saved-step verifier."""
    from build_reader import once
    tag = '<script id="language-source" type="text/plain">'
    before, tail = html.split(tag)
    code, after = tail.split('</script>', 1)
    if 'def _valid_search_rewrite(' in code:
        return html
    code = once(code, 'def _proof_recipe(A, start):',
                RECIPES + 'def _proof_recipe(A, start, *, publication=False):')
    marker = "            elif call is ada._restatement or (call and call.citation):\n                op = ['restate', str(value)]"
    code = once(code, marker, RECORD + marker)
    marker = "        elif op[0] == 'apply':\n            valid = (len(op)"
    code = once(code, marker, "        elif op[0] == 'rewrite':\n            valid = _valid_search_rewrite(op)\n" + marker)
    marker = "            elif op[0] == 'apply':\n                block._apply"
    code = once(code, marker, REPLAY + marker)
    marker = "            row['checkedSteps'] = _proof_recipe(A, start)\n        return result"
    code = once(code, marker, """            row['checkedSteps'] = _proof_recipe(A, start)
        if result and _has_search_rewrite(row.get('checkedSteps') or ()):
            row['publicationSteps'] = _proof_recipe(A, start, publication=True)
        return result""")
    marker = 'def _source_steps(A, start, refs, B, theory,'
    code = once(code, marker, SOURCE + marker)
    # Empty assumptions are structural. Replaying a generated proof must
    # keep them, including inside raw ADA subproofs.
    code = once(code, """    # Without a premise the kernel closes a proof as an assertion list.
    # An unused parameter keeps the inference wrapper and drops out of
    # the ordinary evidence signature.
    if not left:
        left = ada._state(next(ada._local_names(stage, 'unused')))""",
                """    # Only kernels through v61 need a dummy input for the inference
    # wrapper. v62 supplies it implicitly and v63+ record an empty block.
    if not left and not _EXPLICIT_EMPTY and getattr(ada, '__version__', None) != '62':
        left = ada._state(next(ada._local_names(stage, 'unused')))""")
    code = once(code, '    if not child._auto_declare and child._steps[0][1] != left:',
                '    if left and not child._auto_declare and child._steps[0][1] != left:')
    code = once(code, '        given = ada.components(child._steps[0][1])',
                '        given = ada.components(child._steps[0][1] if left else ada.N)')
    code = once(code, "                opening = ''\n                if let_count and not raw:",
                "                opening = 'Assume nothing' if not statement else ''\n                if let_count and not raw:")
    marker = '                lines.append(command + (final or phrase(statement, names, scope, raw=raw)))'
    code = once(code, marker, """                if not statement and call is ada._restatement:
                    lines.append('Conclude nothing')
                else:
    """ + marker)
    # An empty output has no English clause after "then". Record the
    # checked raw assertion so the paragraph can close this exact block.
    code = once(code, "                    words = _result_words(_display_form(statement,names,hint,child_names),scope)",
                """                    shown = _display_form(statement, names, hint, child_names)
                    words = _result_words(shown, scope)
                    if not words and _EXPLICIT_EMPTY and ':]' in shown:
                        words = str(shown)""")
    # In a paragraph, a leading colon opens a list. Keep it inside the
    # defining expression when the proof introduces a closed witness.
    code = once(code, "                lines.append('Theorem-Definition '+_source_expression(lhs)+' = '+_source_expression(rhs))",
                """                definition = _source_expression(rhs)
                if definition.startswith(':['):
                    definition = '(' + definition + ')'
                lines.append('Theorem-Definition '+_source_expression(lhs)+' = '+definition)""")
    code = once(code, '        for n, x in facts:\n            if ada.isInf(x):',
                '        for n, x in facts:\n            if _REWRITE_NOTE or ada.isInf(x):')
    code = once(code, "                    if ada.isInf(term):\n                        local.setdefault(term,",
                "                    if (_REWRITE_NOTE and term not in outputs) or ada.isInf(term):\n                        local.setdefault(term,")
    code = once(code, "                    raise ValueError('This rewrite needs its original references.')",
                """                    source = _generated_rewrite_source(call, local, names, scope)
                    if any(item.kind == 'use' for item in call.selections):
                        source += ': ' + phrase(statement, names, scope)""")
    code = once(code, '(isinstance(call, ada._Introduction) or not call.citation))',
                '(isinstance(call, (_REWRITE_NOTE, ada._Introduction)) or not call.citation))')
    code = once(code, '_source_steps(child, 0, refs, B, False)',
                "_source_steps(child, 0, refs, B, False, first=number+'.1' if _REWRITE_NOTE else None)")
    code = once(code, '_source_steps(trial, 0, refs, B, False) if outputs',
                '_source_steps(trial, 0, refs, B, False, first=number if _REWRITE_NOTE else None) if outputs')
    code = once(code, '_source_steps(A, start, prior, B, False, stop)',
                "_source_steps(A, start, prior, B, False, stop, first=key+'.1' if _REWRITE_NOTE else None)")
    compile(code, 'ada_editor_engine.py', 'exec')
    html = before + tag + code + '</script>' + after
    html = html.replace('Each rule application counts once. Fitch depth starts at 1.',
                        'A simultaneous rewrite counts as one deduction. Fitch depth starts at 1.')
    marker = 'function writtenProofRows(steps,r,i,line,meta=structure(editor.state.doc).rows){'
    html = once(html, marker, PARAGRAPH + marker + '''
 // A checked paragraph exports its header's result under a private line
 // number. Cite the corresponding public statement in a generated proof.
 // Leave selections, imported references and nested proof steps intact.
 if(r.proofMode==='computed'&&steps.some(s=>s.includes('@'))){
   const headers=new Map();
   for(let j=0;j<i;j++){
     const group=meta[j]?.paragraph;
     if(group?.attached&&group.closed&&group.start===j&&group.end<i)
       headers.set(String(group.number),'@'+group.targetNumber)
   }
   if(headers.size)steps=steps.map(s=>/^(?:Conclude|Theorem) /.test(s)?
     mapFormalAddresses(s,(token,alias,n)=>!alias&&headers.get(n)||token):s)
 }''')
    html = once(html, '   let text=readableProofStep(rows,p.at);',
                '   let text=writtenRewrite(rows,p.at,labels,used)||readableProofStep(rows,p.at);')
    return html
