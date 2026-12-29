"""Measure the operations in checked editor proofs, independently of search credits."""
from build_reader import once


RUNTIME = '''
def _recorded_proof_cost(argument, start, level):
    """Match ada_search.cost, including simultaneous handwritten deductions.

    A written application may retain premises, select outputs or refer to an
    embedded proof. Its kernel record is authoritative even if that operation
    cannot be encoded in an abbreviated search recipe.
    """
    def applies(call):
        return isinstance(call, ada._ApplicationNote) and not call.citation

    count = depth = 0
    todo = [(argument._display_notes, start, len(argument._steps), level)]
    while todo:
        notes, begin, end, level = todo.pop()
        for i in range(begin, end):
            call, child = notes.get(i, (None, None))
            if child:
                todo.append((child[0], 0, len(child[1]), level + 1))
            if isinstance(call, _REWRITE_NOTE):
                for part in call.parts:
                    if part.embedded:
                        nested, steps = part.embedded
                        todo.append((nested, 0, len(steps), level + 1))
                contributes = any(applies(part.call) for part in call.parts)
            else:
                contributes = applies(call)
            if contributes:
                count += 1
                depth += max(1, level)
    return [count, depth]


def _proof_units(expression):
    """Count integer hundredths using the selected kernel's expression tree.

    The published kernels predate ada.complexityUnits. As in that function,
    the root and empty slots count, and each pin contributes one unit per
    distinct bare formulator declared by its immediate children.
    """
    nodes = ada._expressionStructure(expression)
    if not nodes:
        return None
    units = len(nodes)
    for node in nodes:
        if len(node.children) > 1:
            names = {nodes[k].token for k in node.children
                     if nodes[k].bare and not ada._fixedSemanticToken(nodes[k].token)}
            if names:
                units += len(names) - 1
    return units


def _editor_proof_cost(row, rows, index, argument, start, ending, strict_rows, nested=False):
    kind = row['kind']
    if row['status'] != 'ok' or row.get('restored') or argument is None:
        return
    header = None
    if kind == 'qed':
        if not ending or not ending.parent or ending.parent.parent:
            return
        header = ending.header
    elif kind not in ('prove', 'compute', 'theorem', 'conclude', 'introduce'):
        return
    if strict_rows is not None:
        # A preview can record a placeholder instead of the checked steps.
        score = strict_rows[index].get('proofCost')
    elif header is not None:
        # The outer Proof ... QED delimiter is not a subproof. Include any
        # deductions made in the parent to match the claimed result at QED.
        parent = ending.parent.arg
        first = row.get('exchangeSteps', (len(parent._steps),))[0] - 1
        if index == header + 2 and rows[index-1]['kind'] == 'prove' and not row.get('exchangeSteps'):
            # A single compact Prove command itself opens a synthetic child.
            score = rows[index-1].get('proofCost')
        else:
            score = _recorded_proof_cost(parent, first, -1)
    elif kind != 'introduce':
        score = _recorded_proof_cost(argument, start, -1 if kind == 'prove' else 0)
    else:
        score = None
    if score is not None:
        row['proofCost'] = score
        if header is not None:
            rows[header]['proofCost'] = score

    # A closed outer argument includes its nested steps exactly once. Avoid
    # parsing every intermediate line or any provisional draft transcript.
    if nested:
        return
    if strict_rows is not None:
        units = strict_rows[index].get('proofUnits')
    elif header is not None:
        units = _proof_units(ending.arg._logical_stat if hasattr(ending.arg, '_comments') else ending.arg._stat)
    elif len(argument._steps) > start:
        # Inline proofs have no child frame. Use the same local expression
        # as the argument mapper, including any embedded proof operations.
        units = _proof_units('@[' + ''.join(argument._transcript_parts[3 * start:]) + ']')
    else:
        return
    if units is not None:
        row['proofUnits'] = units
        if header is not None:
            rows[header]['proofUnits'] = units


'''


def install(html):
    """Attach scores only to interactive editor rows, never to verification code."""
    if 'def _recorded_proof_cost(' in html:
        return html
    marker = '     if(valid&&header.polished)target.polished=header.polished;'
    html = once(html, marker, marker + '''
     if(valid&&header.proofCost)target.proofCost=header.proofCost;
     else delete target.proofCost;
     if(valid&&Number.isSafeInteger(header.proofUnits))target.proofUnits=header.proofUnits;
     else delete target.proofUnits;''')
    anchor = 'def _uniform_diagnostics(row, argument, start, fixed, body, ending, rows):'
    html = once(html, anchor, RUNTIME + anchor)
    marker = '                    _uniform_diagnostics(row, A, before, scopes.table[prior_slot], body, ending, rows)'
    return once(html, marker, marker + '''
                    try:
                        _editor_proof_cost(row, rows, index, A, before, ending, strictRows,
                                           frame is not None and frame.parent is not None)
                    except (AttributeError, TypeError, KeyError, IndexError, ValueError):
                        # Unavailable costs must never change the proof verdict.
                        pass''')
