"""Select checked, visible results for the interactive engines' first attempt.

Embedded in the editor language adapter only. All candidate statements come
from the current argument. The caller never passes a title, reference, proof
history, or an unproved claim to the engines.
"""


def _nearby_results(frame, rows, numbers, index, body):
    ref = re.fullmatch(_REF, body)
    key = frame.proving or (ref[1] if ref else None)
    root = frame
    while root.parent:
        root = root.parent
    start = root.header + 1 if root.header is not None else 0
    target = 'theorem'
    if key:
        for i in range(index - 1, start - 1, -1):
            if str(numbers[i]) == key:
                target = rows[i].get('resultKind')
                index = i
                break
        else:
            return ()
        if not target:
            return ()

    # Walk past proofs and comments, stopping at a new declaration block.
    # A run of corollaries shares the theorem or proposition it follows.
    # Two successive theorems may use the same preceding group of lemmas.
    selected = []
    prior_theorem = False
    for i in range(index - 1, start - 1, -1):
        row = rows[i]
        kind = row.get('resultKind')
        if not kind:
            if row['kind'] in ('theory', 'argument', 'axiom', 'definition', 'notation', 'conjecture'):
                break
            continue
        if kind == 'theorem' and target != 'corollary':
            if selected or prior_theorem or target != 'theorem':
                break
            prior_theorem = True
            continue
        if prior_theorem and kind != 'lemma':
            break
        label = str(numbers[i])
        if (row.get('status') == 'ok' and not row.get('pending') and not row.get('borrowed')
                and not row.get('provisional') and not row.get('dependencies')
                and label in frame.refs and not isinstance(frame.refs[label], _Note)):
            # Discharged claims can have fresh binder spellings. Resolve
            # them against exactly the evidence visible at this boundary.
            arg = frame.arg
            evidence = arg._evidence()
            for part in ada.components(frame.refs[label]):
                signature = ada._proof_signature(part, arg._fixed_tokens)
                if signature in evidence:
                    selected.append(ada.exp(evidence.source(signature, part)))
        if kind == 'theorem' or (kind == 'proposition' and target == 'corollary'):
            break
        if len(selected) >= 16:
            break
    return tuple(dict.fromkeys(selected))
