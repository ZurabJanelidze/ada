"""Strict proof fragments shared between the hosted editor and its publication pass.

This module is embedded in ada_editor_engine. A receipt is local to the editor.
Neither the source parser nor the Python download reads receipts from a manuscript.
"""


def _confirmed_fragments(run, lines, numbers, audit, rows, options, groups, replay):
    """Save only completed top-level proofs with matching strict and visible rows."""
    def clean(r):
        return (not any(r.get(name) for name in ('pending', 'provisional', 'dependencies',
                    'borrowed', 'restored', 'staged', 'deferred', 'proofOpen', 'retryResult'))
                and (r['status'] == 'ok' or r['status'] == 'note' and r['kind'] in ('goal', 'conjecture')))

    selected = {}
    for at, complete in groups or ():
        if not complete or not at or max(at) >= len(rows):
            continue
        head = at[0]
        row = audit[head]
        if (row['kind'] not in ('theorem', 'introduce', 'conclude') or not row.get('value')
                or row.get('value') != rows[head].get('value')
                or not all(clean(audit[k]) and clean(rows[k]) for k in at)):
            continue
        event = getattr(run.log[head], 'event', None)
        if not event or not event[3] or event[3].parent:
            continue
        # A detached proof can cross another declaration or change the time
        # at which a fact becomes available. Leave these to the ordinary pass.
        if sorted(at) != at or any(_parse(lines[k])[0] not in ('blank','comment')
                                  for k in set(range(head, at[-1]+1)).difference(at)):
            continue
        if row.get('provedBy') and row['provedBy'][1:] not in {str(numbers[k]) for k in at[1:]}:
            continue
        # Discharge already checked the exact target, including alpha
        # conversion and permutations. Its binder spellings need not match
        # the private spellings of the closing argument.
        if row.get('provedBy') and not row.get('namingClaim') and ada.contextTokens(row['value']):
            continue
        # Isolated receipts contain statements and code for one claim. An
        # explicit closure needs the original checked argument object, so
        # keep that proof on the ordinary full-document verification path.
        if any(audit[k].get('argumentClosure') for k in at):
            continue
        selected[head] = at
    if not selected:
        return
    # Render through the ordinary Python serializer, omitting other proofs,
    # gaps and inherited modules. Never execute a rendering in this worker.
    fragments = {k: None for at in selected.values() for k in at}
    events = (getattr(step, 'event', None) for step in run.log)
    result = _python_theory(events, numbers, audit, rows, options, (), fragments=fragments)
    if 'pythonTheoryError' in result:
        return
    keep = ('kind', 'value', 'status', 'provedBy', 'proofOrigin', 'uses', 'provedDefinition',
            'namingClaim', 'targetValue', 'checkedSteps', 'publicationSteps', 'inheritedUses',
            'substitution', 'reflexivity', 'implicitConclusion', 'definitionUse')
    # The draft display can rename private binders or omit search steps.
    # Use the strict branch for both the Python and the observed derivation.
    # _public_support annotates the visible copy from the strict log.
    def checked(k):
        result = {key: audit[k][key] for key in keep if key in audit[k]}
        for key in ('uses', 'inheritedUses'):
            if key in rows[k]:
                result[key] = rows[k][key]
        if result['kind'] in ('prove', 'compute'):
            steps = result.get('publicationSteps') or result.get('checkedSteps') or replay.get(str(numbers[k]))
            if steps:
                result['publicationSteps'] = rows[k]['publicationSteps'] = steps
        return result

    for head, at in selected.items():
        if any(fragments[k] is None for k in at) or not any(fragments[k] for k in at):
            continue
        rows[head]['confirmedReplay'] = dict(
            commands=[[str(numbers[k]), lines[k]] for k in at],
            code=[fragments[k] for k in at],
            rows=[checked(k) for k in at])


def _resume_confirmations(lines, numbers, confirmations):
    """Collapse each exact checked block to its public conclusion, in place."""
    compact, restored, copies = lines[:], {}, {}
    # A completed theorem proof can itself be selected by a later closure.
    # Its receipt contains only the exported value. Recheck the source when
    # a command needs the argument, including a choice among matching proofs.
    last_closure, referenced = -1, set()
    if _EARLIER_CLOSURE:
        for i, command in enumerate(lines):
            if '!closure' not in command and '@' not in command:
                continue
            kind, body = _parse(command)
            if kind not in ('conclude', 'theorem'):
                continue
            if body.startswith('!closure '):
                last_closure = i
            referenced.update(re.findall(r'\b(?:by|as\s+in)\s+@(\d+(?:\.\d+)*)', body, re.I))
    for positions, receipt in confirmations:
        head = positions[0]
        def same(line, command):
            # The optional retry marker leaves a formerly valid proof intact.
            return line == command or (_LEO_CHECKING.fullmatch(line) and line[:-1] == command)
        if (len(receipt['commands']) != len(positions) or positions != sorted(set(positions))
                or any(not same(lines[k], command) or str(numbers[k]) != n or k in copies
                       for k, (n, command) in zip(positions, receipt['commands']))):
            raise ValueError('The checked manuscript changed.')
        claim = receipt['rows'][0]
        if any(row['kind'] == 'proof' and (k < last_closure or str(numbers[k]) in referenced)
               for k, row in zip(positions, receipt['rows'])):
            continue
        if claim['kind'] == 'introduce':
            # Reconstruct the public definition, including its learned rules
            # and pinned name, using the kernel's direct introduction.
            compact[head] = re.sub(r'^Introduce !claim ', 'Introduce ', lines[head])
        else:
            restored[head] = (claim['value'], claim.get('provedBy', '')[1:])
        for k, row, code in zip(positions, receipt['rows'], receipt['code']):
            if _EARLIER_CLOSURE and row['kind'] == 'conclude':
                # Reconstruct display flags only from the matched commands.
                _, body = _parse(lines[k].removesuffix('\ufe01'))
                if body.lower() in ('nothing', '!citation nothing'):
                    row = dict(row, emptyConclusion=True)
                elif body.startswith('!citation '):
                    row = dict(row, directCitation=True)
            if k != head:
                compact[k] = ''
            copies[k] = (head, row, code)
    return compact, restored, copies


def _resume_rows(rows, copies):
    # A changed binding or new name must never turn a failed restore into
    # a confirmation. Fall back to the independent checker in that case.
    for k, (head, saved, _) in copies.items():
        if k == head:
            r = rows[k]
            if (r.get('status') != 'ok' or r.get('value') != saved['value']
                    or not (r.get('restored') or saved['kind'] == 'introduce')):
                raise ValueError('The checked conclusion is no longer available.')
        rows[k] = dict(saved, scope=rows[k]['scope'], resumed=True)
