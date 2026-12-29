def _reuse_scoped_proof(A, request, recipe):
    try:
        if _reuse_proof(A, request, recipe):
            return True
    except ValueError:
        pass
    adjusted = _scoped_replay(A, request, recipe)
    return adjusted is not None and _reuse_proof(A, request, adjusted)


def _scoped_replay(A, request, recipe):
    """Propose a local spelling adjustment. Only the caller's strict replay can accept it."""
    if not _valid_saved_operations(recipe):
        return None

    # Restrict recovery to restatements and applications with no new
    # declarations, abstractions, output witnesses or nested proof scopes.
    expressions = {}
    for op in recipe:
        if op[0] == 'restate' and ada.isSta(op[1]):
            expressions[op[1]] = None
        elif (op[0] == 'apply' and ada.isInf(op[1]) and not op[3]
              and all(isinstance(v, str) for v in op[2])):
            expressions[op[1]] = None
            for value in op[2]:
                expressions[value] = None
        else:
            return None

    # A nested proof sees the parent as it was at entry. Only collect
    # proof-local declarations and facts, never the theory's vocabulary.
    local, facts = set(), set()
    frame, limit = A, len(A._steps)
    while frame._parent is not None and frame._theme != 'theory':
        for i in range(limit):
            kind, statement = frame._steps[i]
            if kind == 'assumption':
                local.update(ada.contextTokens(statement))
            facts.update(ada.components(statement))
        limit, frame = frame._context.limit, frame._parent
    if not local:
        return None

    # The kernel appends a positive numeric subscript before the first
    # slot. Keep the complete arity. A pair of possible locals is ambiguous.
    def spelling(token):
        return re.fullmatch(r'([^\[\]₀-₉]+)([₁-₉][₀-₉]*)?((?:\[\])*)', token)

    candidates = {}
    for token in local:
        match = spelling(token)
        if match and token in A._fixed_tokens and token not in frame._fixed_tokens:
            candidates.setdefault((match[1], match[3]), []).append(token)

    used, changes = set(), {}
    for text in expressions:
        nodes = expressions[text] = ada._expressionStructure(text)
        if not nodes:
            return None
        for node in nodes:
            token = node.token
            used.add(token)
            if token in A._fixed_tokens:
                continue
            match = spelling(token)
            if not match or not match[2]:
                continue
            options = candidates.get((match[1], match[3]))
            if not options:
                continue
            if len(options) != 1:
                return None
            # A declaration inside the stored formula owns its own spelling.
            if node.bare and node.parent is not None and ada._fixedSemanticToken(nodes[node.parent].token):
                return None
            changes[token] = options[0]
    targets = set(changes.values())
    if not changes or len(targets) != len(changes) or not targets.isdisjoint(used):
        return None

    def rename(text):
        nodes = expressions[text]
        replacements = {i: changes[n.token] for i, n in enumerate(nodes) if n.token in changes}
        return str(ada._renderExpressionTokens(nodes, replacements)) if replacements else text

    # Each adjusted name must occur in the exact requested expression or
    # in a matching visible proof rule. A suffix alone supplies no evidence.
    anchored = set(ada.reservedTokens(request))
    adjusted = []
    for op in recipe:
        value = rename(op[1])
        if op[0] == 'restate':
            adjusted.append(['restate', value])
        else:
            if value != op[1]:
                if value not in facts:
                    return None
                anchored.update(ada.reservedTokens(value))
            adjusted.append(['apply', value, list(map(rename, op[2])), [], *op[4:]])
    if not targets.issubset(anchored):
        return None
    if adjusted[-1][0] == 'restate' and adjusted[-1][1] != request:
        return None
    return adjusted
