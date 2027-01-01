# Editor-only inspection and search preferences. Neither changes the rules
# for checking a manuscript, a published result or a Python export.
from functools import lru_cache as _uniform_cache

_ORDER_ZERO = getattr(ada, '__version__', None) in ('60', '61', '62', '63', '64', '65')


@_uniform_cache(maxsize=4096)
def _slot_patterns(text):
    """Make both tests from one scope-independent walk of the parsed tree.

    A slot is empty exactly when its child node has zero width. For each
    ordinary token retain two readings. An ambient binding connects all its
    occurrences, even bare repetitions. Otherwise compare actual local pins
    and omit only the declarations reserved by the selected kernel.
    Unpinned occurrences are independent. Structural slots must be filled,
    but are never ordinary formulator uses.
    """
    nodes = ada._expressionStructure(text)
    if not nodes:
        raise ValueError('Expected an ADA expression.')
    pins = ada._pinBindings(text)
    statement = ada.isSta(text)
    if _ORDER_ZERO:
        # Match order exactly, even for a local pin inside an ordinary formula.
        # Keep the ambient reading as well, since a fixed name cannot be
        # declared again by an occurrence inside this expression.
        first = {nodes[j].parent for j, name in ada._slot_origins(text) if name is not None}
    groups, open_places, declarations = {}, {}, {}
    for i, node in enumerate(nodes):
        if not node.children:
            continue
        mask = ''.join('0' if nodes[j].start == nodes[j].end else '1' for j in node.children)
        empty = tuple(k for k, bit in enumerate(mask, 1) if bit == '0') if '0' in mask else ()
        token = node.token
        if ada._fixedSemanticToken(token):
            if empty:
                open_places.setdefault(token, set()).update(empty)
            continue
        ambient, local = groups.setdefault(token, (set(), {}))
        ambient.add(mask)
        owner = pins[i]
        if _ORDER_ZERO:
            declares = i in first
        else:
            declares = (owner is not None and node.parent == owner and node.bare and
                        (owner == 0 and statement or ada._premise_count(nodes[owner].token) is not None))
        if declares:
            declarations[token] = empty
            continue
        if empty:
            open_places.setdefault(token, set()).update(empty)
        if owner is not None:
            local.setdefault(owner, set()).add(mask)
    mixed = tuple((token, tuple(sorted(ambient)),
                   tuple(tuple(sorted(g)) for g in local.values() if len(g) > 1))
                  for token, (ambient, local) in groups.items() if len(ambient) > 1)
    return (mixed, tuple((t, tuple(sorted(p))) for t, p in open_places.items()),
            tuple(declarations.items()))


def _uniform_issues(value, fixed=()):
    if not value or '[]' not in value:
        return ()
    issues = []
    for token, ambient, groups in _slot_patterns(str(value))[0]:
        if token in fixed:
            issues.append((token, ambient))
        else:
            issues.extend((token, local) for local in groups)
    return issues


def _saturation_issues(value, fixed=()):
    if not value or '[]' not in value:
        return ()
    _, opened, declarations = _slot_patterns(str(value))
    if not declarations:
        return opened
    # A repeated declaration is an actual use if the token was already fixed.
    out = dict(opened)
    for token, places in declarations:
        if token in fixed:
            out[token] = places
    return tuple(out.items())


def _uniform_expression(expr, fixed=(), *, template=False):
    if template:
        expr = ada._input_body(expr)
    return not _uniform_issues(expr, fixed)


def _saturated_expression(expr, fixed=()):
    """Fast predicate for already parsed expressions in the interactive engine."""
    if '[]' not in expr:
        return True
    if _ORDER_ZERO:
        return not ada._free_slot_indices(expr, fixed)
    _, opened, declarations = _slot_patterns(str(expr))
    return not opened and not any(token in fixed for token, _ in declarations)


def _expression_structure(expr, fixed=()):
    """Classify one expression in the vocabulary immediately before its use."""
    if not ada.isExp(expr):
        raise ValueError('Expected an ADA expression.')
    return dict(saturated=_saturated_expression(expr, fixed), uniform=_uniform_expression(expr, fixed))


def _slot_name(token):
    return re.sub(r'(?:\[\])+$', lambda m: '(' + ',' * (len(m[0]) // 2 - 1) + ')', str(token))


def _slot_label(places):
    return ('Place ' if len(places) == 1 else 'Places ') + ', '.join(map(str, places))


def _uniform_message(where, issue):
    token, masks = issue
    places = [k + 1 for k, values in enumerate(zip(*masks)) if len(set(values)) > 1]
    verb = 'appears' if len(places) == 1 else 'appear'
    return f'Non-uniform {where}. {_slot_label(places)} of {_slot_name(token)} {verb} both empty and filled.'


def _saturation_message(where, issue):
    token, places = issue
    if ada._fixedSemanticToken(token):
        name = 'the inference' if ada._premise_count(token) is not None else 'the expression'
    else:
        name = _slot_name(token)
    verb = 'is' if len(places) == 1 else 'are'
    return f'Unsaturated {where}. {_slot_label(places)} of {name} {verb} empty.'


def _standard_steps(steps, notes, begin, end):
    """Read the kernel's checked inputs, including embedded proof branches."""
    if not 0 <= begin <= end <= len(steps):
        raise ValueError('Incomplete deduction range.')
    for i in range(begin, end):
        note, child = notes.get(i, (None, None))
        if isinstance(note, getattr(ada, '_RewriteNote', ())):
            for part in note.parts:
                if not _standard_steps((('conclusion', part.statement),),
                                       {0:(part.call, part.embedded)}, 0, 1):
                    return False
        if child and not _standard_steps(child[1], child[0], 0, len(child[1])):
            return False
        if not isinstance(note, ada._ApplicationNote) or note.citation or not note.values:
            continue
        if len(note.values) > len(note.positions):
            raise ValueError('Missing input positions.')
        nodes = ada._expressionStructure(note.rule)
        for (index, _), value in zip(note.positions, note.values):
            # N between arguments leaves that parameter unspecialised.
            if isinstance(value, str) and not value:
                continue
            if ada.specialisationKind(nodes[index].token, value, note.fixed) != 'standard':
                return False
    return True


def _legacy_replacement_grade(steps, notes, begin, end):
    """Read the checked replacement maps recorded by v53–59."""
    if not 0 <= begin <= end <= len(steps):
        raise ValueError('Incomplete deduction range.')
    pending = [notes[i] for i in range(begin, end) if i in notes]
    n = restriction = 0
    while pending:
        note, child = pending.pop()
        if child:
            pending.extend(child[0].values())
        # A conditional justified by citation can still carry explicit inputs.
        if not isinstance(note, ada._ApplicationNote) or not note.values:
            continue
        if len(note.values) > len(note.positions):
            raise ValueError('Missing input positions.')
        nodes = ada._expressionStructure(note.rule)
        for (index, _), value in zip(note.positions, note.values):
            if isinstance(value, str) and not value:
                continue  # N skips a declaration without supplying a map.
            token = nodes[index].token
            arity = len(nodes[index].children)
            if hasattr(ada, 'specialisationPositions'):
                positions = ada.specialisationPositions(token, value, note.fixed)
            elif isinstance(value, ada.Abstraction):
                names = {name: i for i, name in enumerate(value.parameters, 1)}
                positions = tuple(names[node.token] for node in ada._expressionStructure(value.body)
                                  if node.token in names)
            elif isinstance(value, str) and ada.order(value) == arity:
                # v53–55 accept only the full identity for a positional input.
                positions = range(1, arity + 1)
            else:
                raise ValueError('Unavailable replacement map.')
            n = max(n, len(positions))
            if len(set(positions)) < len(positions):
                restriction = 3
            elif any(a > b for a, b in zip(positions, positions[1:])):
                restriction = max(restriction, 2)
            elif positions and len(positions) < arity:
                restriction = max(restriction, 1)
    return n, restriction


def _standard_diagnostics(row, argument, start, ending):
    # A pending claim receives its final status only after its proof. The
    # manuscript projection requires both the claim and that proof to pass.
    # The original v53 module has no __version__ attribute.
    version = getattr(ada, '__version__', '53')
    if (version not in ('53', '54', '55', '57', '58', '59', '60', '61', '62', '63', '64', '65') or row.get('restored') or
            row.get('status') not in ('ok', 'note') and not row.get('pending')):
        return
    try:
        if argument is None:
            if row.get('kind') in ('theory', 'argument', 'inherit'):
                row['replacementGrade'] = (0, 0)
                if version in ('57', '58', '59', '60', '61', '62', '63', '64', '65'):
                    row['standard'] = True
                if version in ('58', '59', '60', '61', '62', '63', '64', '65'):
                    row['freeSlots'] = True
            return
        end = len(argument._steps)
        if row.get('kind') in ('compute', 'prove') and end == start:
            return
        measure = ada._replacement_grade if version in ('60', '61', '62', '63', '64', '65') else _legacy_replacement_grade
        grade = measure(argument._steps, argument._display_notes, start, end)
        if row.get('exchangeSteps'):
            parent = ending.parent.arg
            extra = measure(parent._steps, parent._display_notes, *row['exchangeSteps'])
            grade = tuple(map(max, grade, extra))
        row['replacementGrade'] = grade
        if version not in ('57', '58', '59', '60', '61', '62', '63', '64', '65'):
            return
        def inspect(test):
            if not test(argument._steps, argument._display_notes, start, end):
                return False
            if row.get('exchangeSteps'):
                # Closing a proof can establish a reordered goal in its parent.
                parent = ending.parent.arg
                return test(parent._steps, parent._display_notes, *row['exchangeSteps'])
            return True
        if version in ('58', '59', '60', '61', '62', '63', '64', '65'):
            row['freeSlots'] = inspect(ada._free_slot_steps)
        # Preserve the raw diagnostics used by search tools. Only the
        # replacement grade is shown in the editor and shared as a badge.
        row['standard'] = grade[1] <= 1 if version in ('60', '61', '62', '63', '64', '65') else inspect(_standard_steps)
    except (ValueError, KeyError, TypeError, AttributeError, IndexError, RecursionError):
        # A missing verdict is unknown. It must not affect saturation or checking.
        return


def _uniform_diagnostics(row, argument, start, fixed, body, ending, rows):
    """Inspect only recorded deductions, using each step's incoming scope."""
    kind = row.get('kind')
    if kind in ('proof', 'prooflink', 'blank', 'comment'):
        return
    # A draft replay copies the strictly checked row, then records just its
    # result. That stand-in has no application notes and cannot be graded.
    if kind in ('compute', 'prove') and row.get('staged'):
        return
    _standard_diagnostics(row, argument, start, ending)
    if kind == 'goal' and row.get('status') == 'note' and hasattr(ada.argument, 'comment'):
        # A v61 target is not a proof statement. Keep its neutral grade for
        # the row layout. Only an actual derivation is subject to inspection.
        return
    seen = {'saturation': set(), 'uniformity': set()}

    def report(key, issue, where, message):
        if issue in seen[key]:
            return
        token, detail = issue
        if where == 'specialisation' and (_short_stem(token), detail) in seen[key]:
            return
        seen[key].add(issue)
        messages = row.setdefault(key, [])
        if message not in messages:
            messages.append(message)

    def check(value, names, where, positional=False):
        if not value or '[]' not in value:
            return
        for issue in _uniform_issues(value, names):
            report('uniformity', issue, where, _uniform_message(where, issue))
            if positional:
                # A validated template supplies one formal per hole. Only a
                # consistently formal position is exempt in the written form.
                token, masks = issue
                places = tuple(k for k, col in enumerate(zip(*masks), 1) if len(set(col)) > 1)
                report('saturation', (token, places), where,
                       f'Unsaturated template. {_slot_label(places)} of {_slot_name(token)} '
                       'cannot be treated as consistently formal. Use explicit parameters.')
        if not positional:
            for issue in _saturation_issues(value, names):
                report('saturation', issue, where, _saturation_message(where, issue))

    def inspect_v60(proof, begin, end, incoming):
        # A step records its embedded proof, a marker and its statement.
        # Check the actual text in its incoming vocabulary. A declaration on
        # this line becomes a fixed reference for each later line. Inspect
        # replacements independently, including those lost from the result.
        names = set(incoming)
        for i in range(begin, end):
            statement = proof._steps[i][1]
            nested = proof._transcript_parts[3*i]
            if nested:
                check(nested, names, 'subargument')
            check(statement, names, 'statement')
            note, child = proof._display_notes.get(i, (None, None))
            for value, scope in ada._recorded_replacements(note, child):
                check(value, scope, 'replacement')
            if i + 1 < end:
                names.update(ada.contextTokens(statement))

    def inspect(steps, notes, begin, incoming):
        names = set(incoming)
        for i in range(begin, len(steps)):
            statement = steps[i][1]
            note, child = notes.get(i, (None, None))
            if child:
                inspect(child[1], child[0], 0, names)
            if isinstance(note, getattr(ada, '_RewriteNote', ())):
                for part in note.parts:
                    inspect((('conclusion', part.statement),),
                            {0:(part.call, part.embedded)}, 0, names)
            if isinstance(note, ada._ApplicationNote) and not note.citation:
                scope = set(note.fixed)
                rule = ada.exp(note.rule)
                # Preserve a v57 positional map for instance replay. Its body
                # is the ordinary template inspected for empty positions.
                inputs = tuple(_recorded_input(v) if isinstance(v, str) else v for v in note.values)
                for value in inputs:
                    if isinstance(value, ada.Abstraction):
                        check(value.body, scope.union(value.parameters), 'named template')
                    elif (getattr(ada, '__version__', None) in ('58', '59', '60', '61', '62', '63', '64', '65') and
                          isinstance(value, str) and '[]' in value):
                        # Inspect the template with the actual free leaves filled.
                        # Literal [] inside a local declaration stays untouched.
                        slots = ada._free_slot_indices(value, scope)
                        preview, _, pins = ada._slot_preview(value, scope, slots)
                        check(preview, pins, 'template')
                    else:
                        check(ada._input_body(value), scope, 'template', positional=True)
                check(rule, scope, 'cited rule')
                if inputs and ('[]' in rule or any('[]' in ada._input_body(v) for v in inputs)):
                    # Reconstitute the full instance before discharging any
                    # premises. Checking just the recorded output can miss a use.
                    try:
                        if hasattr(ada, '_RewriteNote'):
                            instance, scope = _inspected_instance(note, inputs, _normal_instance)
                        else:
                            instance = _normal_instance(rule, inputs, scope, set(scope))
                        check(instance, scope, 'specialisation')
                    except (ValueError, TypeError, KeyError, IndexError, RecursionError):
                        row['structureIncomplete'] = True
            check(statement, names, 'statement')
            if i + 1 < len(steps):
                names.update(ada.contextTokens(statement))

    try:
        if row.get('restored'):
            row['structureIncomplete'] = True
        if argument is not None and row.get('status') == 'ok' and start < len(argument._steps):
            if _ORDER_ZERO:
                inspect_v60(argument, start, len(argument._steps), fixed)
            else:
                inspect(argument._steps, argument._display_notes, start, fixed)
        if kind == 'qed':
            if not ending or row.get('status') != 'ok':
                return
            # Closed parameters cease to be ambient. Use the vocabulary
            # inherited by this block, before its result enters its parent.
            fixed = {t for t in ada.reservedTokens(row['value']) if ending.arg._fixed_tokens.inherited(t)}
            if _ORDER_ZERO and ending.parent is not None:
                # The child's lines and their replacements already have
                # their own diagnostics. Attribute only new text to QED.
                check(ending.arg._closing_selection, ending.arg._fixed_tokens, 'closing selection')
                parent = ending.parent.arg
                begin, stop = row.get('exchangeSteps', (len(parent._steps),) * 2)
                result = parent._steps[begin-1][1]
                scope = {t for t in ada.reservedTokens(result) if ending.arg._fixed_tokens.inherited(t)}
                check(result, scope, 'statement')
                if begin < stop:
                    # Reordering a result can add further deductions.
                    scope.update(ada.contextTokens(result))
                    scope.update(t for t in ada.reservedTokens(''.join(parent._transcript_parts[3*begin:]))
                                 if ending.arg._fixed_tokens.inherited(t))
                    inspect_v60(parent, begin, stop, scope)
        displayed = None
        for key in ('value', 'targetValue', 'preview', 'requestedExpression'):
            expr = row.get(key)
            if not isinstance(expr, str) or not expr or expr == displayed:
                continue
            if displayed is None:
                displayed = expr
                row['expressionStructure'] = _expression_structure(expr, fixed)
                if kind == 'qed' and ending.header is not None:
                    header = rows[ending.header]
                    if header.get('value') == expr:
                        header['expressionStructure'] = row['expressionStructure']
            if (kind == 'qed' and not body and ending.parent and ending.proving != ending.parent.proving):
                # An implicit close repeating a named target already inspected.
                continue
            # The transfer to the parent can freshen a local spelling.
            # The original closing statement gives the author's names.
            value = ending.arg._conclusion if kind == 'qed' and key == 'value' else expr
            check(value, fixed, 'statement')
    except (ValueError, KeyError, TypeError, AttributeError, IndexError, RecursionError):
        # Incomplete inspection must never certify a clean document or
        # interfere with the ordinary proof checker.
        row['structureIncomplete'] = True


class _NonUniform(ValueError):
    """A declined search branch, not an invalid written proof."""


def _require_uniform(expr, fixed, where):
    issues = _uniform_issues(expr, fixed)
    if issues:
        raise _NonUniform(_uniform_message(where, issues[0]))


def _search_policy(memory):
    engine = getattr(memory, 'search_engine', None)
    if engine in ('jake', 'iris'):
        mode = engine
    elif getattr(memory, 'saturated_search', False):
        mode = 'saturated'
    else:
        mode = getattr(memory, 'uniform_search', True)
    # This value also identifies the policy in the editor's proof cache.
    standard = (getattr(memory, 'standard_search', False) and
                getattr(ada, '__version__', None) in ('57', '58', '59', '60', '61', '62', '63', '64', '65'))
    bound = getattr(memory, 'badge_bound', None)
    injection = getattr(memory, 'badge_injection', None)
    if bound is not None or injection is not None:
        return (mode, standard, bound, injection)
    if standard:
        return (mode, True)
    return mode


@contextmanager
def _proposal_scope(policy):
    mode, standard, *limits = policy if isinstance(policy, tuple) else (policy, False)
    if mode in ('jake', 'iris', 'saturated'):
        from ada_saturation import scope
        gate = scope()
    else:
        gate = _uniform_scope(mode)
    with gate:
        previous = ada._instantiate_inference, ada.argument._record, ada.search_badge
        try:
            if standard:
                ada._instantiate_inference = _standard_instance
            if limits:
                ada.search_badge = tuple(limits)
                if not _uniform_active():
                    ada.argument._record = _badge_record
            yield
        finally:
            ada._instantiate_inference, ada.argument._record, ada.search_badge = previous


def _uniform_target(goal, fixed, row, report=None):
    policy = _search_policy(getattr(report, 'memory', None))
    mode = policy[0] if isinstance(policy, tuple) else policy
    if not mode:
        # Standard specialisation constrains applications, never the goal.
        return
    if mode in ('jake', 'iris', 'saturated'):
        from ada_saturation import saturated
        if not saturated(goal, fixed):
            # A parallel recipe has not been replayed yet. A rejected goal
            # must not return that proposal as a sequence of checked steps.
            row.pop('checkedSteps', None)
            if mode == 'saturated':
                raise _TimedOut('This search requires a saturated goal. Fill the empty arguments outside '
                                'declarations, or turn off S under Proof → Required badge.')
            raise _TimedOut(f'{mode.title()} requires a saturated goal. Fill every place outside declarations '
                            'or choose another engine.')
        return
    issues = _uniform_issues(goal, fixed)
    if issues:
        row.pop('checkedSteps', None)
        message = _uniform_message('goal', issues[0])
        row['uniformity'] = [message]
        raise _TimedOut(message + ' Revise the goal.')


def _uniform_enabled(report, seconds, row):
    memory = getattr(report, 'memory', None)
    return (_search_policy(memory) and
            (seconds > 0 or row.get('checkedSteps')) and not getattr(memory, 'inspect_expression', False))


def _uniform_active():
    return ada.argument._record is _uniform_record


# A search runs synchronously inside its own editor worker. Install the
# additional gates only for its duration, including candidate replays.
# The kernel in exports, publication verification and normal checks is unchanged.
def _standard_instance(rule, inputs, fixed, occupied, **kwargs):
    # From v58 a plain unary template with two free slots is diagonal.
    # A single slot or no slots still selects a prefix.
    def needs_check(v):
        return (not isinstance(v, str) or
                getattr(ada, '__version__', None) in ('58', '59', '60', '61', '62', '63', '64', '65') and v.count('[]') >= 2)
    if any(needs_check(v) for v in inputs):
        parameter = kwargs.get('parameter')
        tokens = [parameter] if parameter is not None else ada._inference_parameters(rule, fixed)
        for token, value in zip(tokens, inputs):
            if not needs_check(value):
                continue
            scope = fixed & set(ada.reservedTokens(ada._input_body(value)))
            if ada.specialisationKind(token, value, scope) != 'standard':
                raise _NonUniform('Standard specialisation requires inputs in increasing order without repetition.')
    instance = _uniform_instance if _uniform_active() else _normal_instance
    return instance(rule, inputs, fixed, occupied, **kwargs)


def _uniform_instance(rule, inputs, fixed, occupied, **kwargs):
    if ada.saturated_arguments_only:
        return _normal_instance(rule, inputs, fixed, occupied, **kwargs)
    _require_uniform(rule, fixed, 'cited rule')
    result = _normal_instance(rule, inputs, fixed, occupied, **kwargs)
    _require_uniform(result, fixed, 'specialisation')
    return result


def _uniform_input(token, supplied, fixed):
    value = _normal_input(token, supplied, fixed)
    if (getattr(ada, '__version__', None) in ('58', '59', '60', '61', '62', '63', '64', '65') and isinstance(supplied, str)
            and '[]' in supplied):
        text = ada._input_body(value)
        slots = ada._free_slot_indices(text, fixed)
        preview, _, pins = ada._slot_preview(text, fixed, slots)
        _require_uniform(preview, pins, 'template')
        return value
    if _uniform_issues(ada._input_body(value), fixed):
        from ada_search import uniform_input
        revised = uniform_input(value, fixed)
        if revised is not value:
            value = _normal_input(token, revised, fixed)
        _require_uniform(ada._input_body(value), fixed, 'template')
    return value


def _badge_record(self, kind, statement, name="", proof="", *, call=None, embedded=None):
    # Check the same data used by the published badge before changing even a
    # trial branch. A cited result can still have unused inputs. A rewrite or
    # an embedded proof can supply several independent replacement maps.
    if call or embedded:
        bound, injection = ada.search_badge
        measure = ada._replacement_grade if _ORDER_ZERO else _legacy_replacement_grade
        try:
            size, rank = measure(((kind, statement),), {0: (call, embedded)}, 0, 1)
        except (ValueError, KeyError, TypeError, AttributeError, IndexError, RecursionError) as exc:
            raise _NonUniform('Cannot determine the replacement maps of this proposal.') from exc
        if bound is not None and size > bound:
            raise _NonUniform(f'A replacement passes more than {bound} arguments.')
        if injection is not None and rank > injection:
            raise _NonUniform(f'A replacement does not satisfy I{injection}.')
    return _normal_record(self, kind, statement, name, proof, call=call, embedded=embedded)


def _uniform_record(self, kind, statement, name="", proof="", *, call=None, embedded=None):
    _require_uniform(statement, self._fixed_tokens, 'proof step')
    if ada.saturated_arguments_only:
        if proof:
            _require_uniform(proof, self._fixed_tokens, 'subargument')
        for value, scope in ada._recorded_replacements(call, embedded):
            _require_uniform(value, scope, 'replacement')
    record = _badge_record if ada.search_badge else _normal_record
    return record(self, kind, statement, name, proof, call=call, embedded=embedded)


_normal_instance = ada._instantiate_inference
_normal_input = ada._prepare_specialisation
_normal_record = ada.argument._record
ada.expression_structure = _expression_structure
ada.saturated_expression = _saturated_expression
ada.uniform_expression = _uniform_expression
ada.uniform_search_active = _uniform_active
ada.saturated_arguments_only = False
ada.search_badge = None
DocumentCache.badge_bound = DocumentCache.badge_injection = None


@contextmanager
def _uniform_scope(enabled):
    if not enabled or _uniform_active():
        yield
        return
    previous = ada._instantiate_inference, ada._prepare_specialisation, ada.argument._record
    try:
        # A nested Jake/Iris or cooperation scope can strengthen the
        # expression policy without weakening a standard-only request.
        if ada._instantiate_inference is not _standard_instance:
            ada._instantiate_inference = _uniform_instance
        ada._prepare_specialisation = _uniform_input
        ada.argument._record = _uniform_record
        yield
    finally:
        ada._instantiate_inference, ada._prepare_specialisation, ada.argument._record = previous


def _search_goal(A, request, hints, row, seconds, number, report, similar, pattern, strict,
                 choice_refs=None, *, nearby=None):
    enabled = _uniform_enabled(report, seconds, row)
    if enabled:
        _uniform_target(request, A._fixed_tokens, row, report)
    start = len(A._steps)
    with _proposal_scope(enabled and _search_policy(getattr(report, 'memory', None))):
        try:
            result = _search_goal_body(A, request, hints, row, seconds, number, report,
                                       similar, pattern, strict, choice_refs, nearby=nearby)
        except _NonUniform as exc:
            raise _TimedOut(str(exc) + ' Search skipped this proposal.') from exc
        if enabled and result and row.get('checkedSteps'):
            # A replay may have converted positional inputs to named ones.
            row['checkedSteps'] = _proof_recipe(A, start)
        return result
