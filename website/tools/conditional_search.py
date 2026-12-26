# Embedded in the interactive editor only. Proof search has a wider scope
# than confirmation, but no additional inference rules.
def _prove_with_claims(frame, row, A, refs, B, history, number, body, prefix,
                       seconds, report, hints, similar, pattern, strict, nearby):
    def prove(result, arg, visible, log, budget):
        return _prove(result, arg, visible, B, log, number, body, prefix, budget,
                      report, hints, similar, pattern, strict, attached=frame.proving, nearby=nearby)

    cache = getattr(report, 'memory', None)
    parent = frame.parent
    if (not strict or prefix or hints or similar or pattern is not None or
            getattr(cache, 'conditional_line', None) != number or
            not parent or not parent.theory or not frame.proving or body != '@'+frame.proving):
        return prove(row, A, refs, history, seconds)

    # The real argument already contains all established results, including
    # restored proofs and imports. Only add earlier open theorem statements.
    # Notes, conjectures and declarations do not confer provisional evidence.
    probe = None
    unresolved = False

    # A pending definition has no fixed symbol yet. Borrowing a statement
    # that uses it could silently turn that symbol into a local parameter.
    def undeclared(claim):
        return unresolved and any(t not in A._fixed_tokens for t in _ambient_formulators(claim))

    for n in parent.refs:
        if n == frame.proving:
            break
        if n not in parent.pending or not isinstance(refs.get(n), _Note):
            continue
        claim, heading = parent.pending[n]
        if heading.get('namingClaim'):
            unresolved = True
            continue
        if (heading.get('kind') != 'theorem' or not heading.get('pending') or
                ada.contextTokens(claim) or undeclared(claim)):
            continue
        if probe is None:
            probe = A._branch()
            visible = _LineRefs(refs)
            visible.bind(refs.names)
            tracker = _Dependencies()
        pos = len(probe._steps)
        try:
            ada._check_inferences(claim, A._fixed_tokens)
            visible[n] = _draft_record(probe, claim, n)
        except ValueError:
            # A later declaration may have changed a previously free name.
            continue
        tracker.record(probe, pos, n, claim, borrowed=True)
    if unresolved and undeclared(_reference(frame.proving, None, refs)):
        raise ValueError('Prove the earlier Theorem-Definition before using its name.')
    if probe is None:
        return prove(row, A, refs, history, seconds)

    start = len(probe._steps)
    candidate = dict(row, _privateProposal=True)
    value = prove(candidate, probe, visible, history.copy(), seconds)
    recipe = candidate.get('checkedSteps')
    if not value or not recipe:
        return None

    # The private branch is never committed. Replay with no search budget
    # against the real argument. Even an implicit input must be justified.
    checked = dict(row, checkedSteps=recipe)
    try:
        verified = prove(checked, A, refs, history, 0)
    except _TimedOut:
        verified = None
    if verified:
        if 'economy' in candidate:
            checked['economy'] = candidate['economy']
        row.update(checked)
        return verified

    row.pop('checkedSteps', None)
    needs = tracker.record(probe, start, number, value)
    if needs:
        readings = {}
        steps = _source_steps(probe, start, visible, B, False, first=number,
                              target=body, prove=True, readings=readings)
        writing = dict(sourceSteps=steps, proofReadings=readings, proofMode='computed',
                       language=_result_words(value, visible), proofLines=candidate['proofLines'])
        cache.pending_proof = dict(line=number, recipe=recipe, writing=writing,
                                   economy=candidate.get('economy'), needs=needs)
    return None
