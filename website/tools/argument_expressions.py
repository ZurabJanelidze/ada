"""Read Leo's statement blocks in the editor, reader and publication checker."""

from pathlib import Path
from check_editions import KERNELS, kernel_guard


RUNTIME = r'''
# A list has an outer statement and one component per item. Parentheses
# containing a top-level semicolon denote a nested list. A trailing
# semicolon in such a pair distinguishes a one-item list from grouping.
_ARGUMENT_DELIMITERS = re.compile(r'[(){}\[\]⟨⟩;]')
_ARGUMENT_OPEN = {'(': ')', '[': ']', '{': '}', '⟨': '⟩'}


def _argument_list(source):
    stack, cuts, inner = [], [], False
    group = source.startswith('(') and source.endswith(')')
    for mark in _ARGUMENT_DELIMITERS.finditer(source):
        char = mark[0]
        if char == ';':
            if not stack:
                cuts.append(mark.start())
            elif len(stack) == 1 and group:
                inner = True
        elif char in _ARGUMENT_OPEN:
            stack.append(_ARGUMENT_OPEN[char])
        elif not stack or stack.pop() != char:
            raise ValueError(f'Unexpected {char} at position {mark.end()} in this proof step.')
        elif not stack and mark.end() < len(source):
            group = inner = False
    if stack:
        raise ValueError('Close the group with “' + stack[-1] + '” before continuing this proof step.')
    if inner:
        source = source[1:-1].strip().removesuffix(';').rstrip()
    elif cuts:
        cuts.append(len(source))
    parts = [source] if not cuts else [source[a+1:b].strip() for a,b in zip([-1]+cuts, cuts)]
    if not all(parts):
        raise ValueError('Give an expression in each list item and on each side of a semicolon.')
    return inner, parts


# Do not strip any part of an expression, declared word pattern, citation
# or binder. In particular, “not” cannot silently turn a negative assertion
# into a positive one. An explicit ADA expression is always opaque here.
_ARGUMENT_NEGATIVE = re.compile(r'\b(?:not|no|never|nor|neither|unless|without|cannot|fails?)\b', re.I)
_ARGUMENT_WORD = re.compile(r'[^\W\d_]{2,}\Z')
_ARGUMENT_LEAD = re.compile(r'(?:' + _START + r'|for\s+all|there\s+(?:exists|does\s+not\s+exist))\b', re.I)
_ARGUMENT_MARK = re.compile(
    r'\b(?:and|or|if|then|iff|implies|true|false|truth|contradiction|is\s+false|always\s+holds|'
    r'law\s+of\s+excluded\s+middle|it\s+is\s+(?:false|not\s+true)\s+that|we\s+are\s+given|'
    + _ARGUMENT_LEAD.pattern + r')\b', re.I)
_ARGUMENT_ALWAYS = re.compile(
    r'(?:(assuming\s+(?:the\s+)?law\s+of\s+excluded\s+middle)\s*,\s*)?'
    r'the\s+following\s+always\s+holds\b\s*:?\s*', re.I)
_ARGUMENT_SUFFIX = re.compile(r'\s+always\s+holds\b', re.I)
_ARGUMENT_ALIAS = re.compile(
    r'[\[\]]|(?<![^\s,(])(?:for\s+every|there\s+(?:do\s+not\s+)?exist)(?=[\s,)]|$)', re.I)
_ARGUMENT_SPELLINGS = {'for every': 'for any', 'there exist': 'there is some',
                       'there do not exist': 'there does not exist'}


def _argument_universal(matrix, refs, law=False):
    """Reconstruct omitted inputs of 'the following always holds'."""
    if not matrix or ada.contextTokens(matrix):
        raise ValueError('Give an assertion after “the following always holds”, for example P(x) ⇒ P(x).')
    # Preserve first use within each arity. In particular P(p), Q(q)
    # recovers the usual “For any p, q, P(), Q(), we have …” order.
    names = _given_inputs(ada.components(matrix), refs)
    premise = ada._state(sorted(names, key=lambda name: name.count('[]')))
    if law:
        premise += _read_statement(_LAW, refs)
    rule = ada.exp(premise + ':' + matrix)
    if not ada.isInf(rule):
        raise ValueError('Check the inputs of the universal statement.')
    return ada._state(rule)


def _argument_inputs(statement, refs):
    """Act as if the author had listed each free input once before the facts."""
    terms = ada.components(statement)
    names = _given_inputs(terms, refs, ada.contextTokens(statement))
    if not names:
        return statement
    # Preserve all explicit declaration positions. Local binders, imported
    # names and previously declared formulators were excluded by _given_inputs.
    first = next((i for i,t in enumerate(terms) if not ada._isDeclarationToken(t)), len(terms))
    return ada._state([*terms[:first], *names, *terms[first:]])


def _argument_phrase(text, refs, vocabulary, *, single):
    """Discard prose at the edges only. Never splice two formula fragments."""
    if (not text or text.startswith('[') and text.endswith(']') or _ARGUMENT_LEAD.match(text)
            or _FALSE_PREFIX.match(text) or _ALIAS.match(text)):
        return text
    words = list(re.finditer(r'\S+', text))
    if len(words) == 1 and (single or not _ARGUMENT_WORD.fullmatch(text)):
        return text
    if not (_ARGUMENT_WORD.fullmatch(words[0][0]) or _ARGUMENT_WORD.fullmatch(words[-1][0])):
        return text
    # Protect a whole phrase such as “is a group”, not every occurrence
    # of “is” or “a” in the prose preceding it. The existing reader still
    # determines whether an application matches and how its slots bind.
    if not vocabulary:
        for name in refs.names:
            parts = name.split('[]')
            for i, part in enumerate(parts):
                if part.strip():
                    vocabulary.add((part.strip(), i > 0, i < len(parts)-1))
    protected = set()
    for phrase, before, after in vocabulary:
        if phrase not in text:
            continue
        if (before and text.startswith(phrase + ' ')) or (after and text.endswith(' ' + phrase)):
            continue
        protected.update(phrase.split())
        if before or after:
            for i, word in enumerate(words):
                if (before and i and text.startswith(phrase, word.start())
                        and _boundary(text, word.start(), phrase)):
                    protected.add(words[i-1][0])
                if (after and i+1 < len(words) and text.endswith(phrase, 0, word.end())
                        and _boundary(text, word.end()-len(phrase), phrase)):
                    protected.add(words[i+1][0])
    for match in _ARGUMENT_MARK.finditer(text):
        protected.update(match[0].split())
    anchors = [i for i, word in enumerate(words)
               if word[0] in protected or not _ARGUMENT_WORD.fullmatch(word[0])
               and not (word[0] == 'a' and 0 < i < len(words)-1 and _ARGUMENT_WORD.fullmatch(words[i+1][0]))]
    if not anchors:
        if _ARGUMENT_NEGATIVE.search(text):
            raise ValueError('Give the negative assertion explicitly, for example “P(x) is false”.')
        # A lone declaration can be an arbitrary name. Keep explicit
        # declarations and initial capitals even in an input list.
        if len(words) == 1 and (refs.argument_input == 'let' or text[0].isupper()):
            return text
        return ''
    left, right = anchors[0], anchors[-1]+1
    if left == 0 and right == len(words):
        return text
    body = text[words[left].start():words[right-1].end()]
    # Do not detach the operands of a relation or a declared operator.
    if (left and not re.match(r'[\w(\[{⟨@¬∀∃]', body) or
            right < len(words) and not re.search(r"[\w)\]}⟩′']$", body)):
        return text
    if _ARGUMENT_NEGATIVE.search(text) and not _FALSE_PREFIX.match(body) and not _ALIAS.match(body):
        raise ValueError('Write the negation as “P(x) is false” or “¬P(x)”.')
    return body


def _argument_sentence(source, refs, cite, introducing):
    """Read a statement after the ordinary deduction and hint grammar."""
    def read(text):
        value = _read_statement(text, refs, cite=cite, introducing=introducing)
        # Without a declared pattern, joining two complete expressions
        # with prose can invent a new formulator such as “P[] because Q[]”.
        # Ask for a separator instead of silently changing the assertion.
        if (introducing and ' ' in text and '[' not in text and refs.argument_input != 'let'
                and not _ARGUMENT_LEAD.match(text)):
            for item in ada.components(value):
                token = item.rootToken()
                if (token not in refs.names and token.count('[]') > 1
                        and re.search(r'\]\s+[^\W\d_]{2,}\s+', token)):
                    raise ValueError('Separate the assertions with a comma or a semicolon, '
                                     'or declare the formulator first.')
        return value

    def block(text):
        if 'always' in text.lower():
            lead = _ARGUMENT_ALWAYS.match(text)
            if lead:
                if not text[lead.end():]:
                    raise ValueError('Give an assertion after “the following always holds”.')
                return _argument_universal(block(text[lead.end():]), refs, bool(lead[1]))
        if ';' in text:
            nested, pieces = _argument_list(text)
            if nested:
                return '[' + block(pieces[0]) + ']'
            if len(pieces) > 1:
                return ''.join(block(piece) for piece in pieces)
        # Commas inside an argument or literal ADA token are never item
        # boundaries. A leading inference owns its input and output lists.
        if not re.search(r'\s|,', text):
            return read(text)
        commas = [i for word, i, _ in _clause_words(text) if word == ',']
        parts, start = [], 0
        for end in [*commas, len(text)]:
            piece = text[start:end].strip()
            if not piece:
                raise ValueError('Give a statement on each side of the comma.')
            phrase = _argument_phrase(piece, refs, vocabulary, single=not commas)
            if _ARGUMENT_LEAD.match(phrase):
                clause = phrase + text[end:]
                return (read(', '.join(parts)) if parts else '') + read(clause)
            if phrase:
                parts.append(phrase)
            start = end + 1
        if not parts:
            raise ValueError('Give a mathematical expression in this proof step, for example P(x).')
        return read(', '.join(parts))

    vocabulary = set()
    if re.search(r'\b(?:for|there)\b', source, re.I):
        source = _spellings(source, _ARGUMENT_ALIAS, _ARGUMENT_SPELLINGS)
    value = ada.exp(block(source.strip()))
    if refs.argument_input == 'assume' and not cite and '[' not in source:
        return _argument_inputs(value, refs)
    return value


def _statement(source, refs, notation=False, cite=False, *, introducing=False):
    if not notation and getattr(refs, 'argument_input', False):
        return _argument_sentence(source, refs, cite, introducing)
    return _read_statement(source, refs, notation, cite, introducing=introducing)


'''


# The older standalone publication workers retain their exact source. A
# shared interactive worker also supports older, explicitly chosen kernels.
READING_V61 = r'''
_ARGUMENT_SPLIT = getattr(ada, '__version__', None) == '61'
_ARGUMENT_CONNECTOR = re.compile(r'and|or|if|then|iff|implies|[⇒⇔∧∨=≠∈∉⊂⊆⊃⊇≤≥<>+×⋅÷]\ufe00?', re.I)
_ARGUMENT_LANGUAGE = re.compile(_ARGUMENT_MARK.pattern + r'|\b(?:holds|is\s+true)\b', re.I)
_ARGUMENT_TRUE = re.compile(r'(?<=\s)is\s+true\Z', re.I)


_GIVEN_LEAD = re.compile(r'\s*given\s+', re.I)
_GIVEN_RESULT = re.compile(r'\s*we\s+can\s+conclude(?:\s+that)?(?=\s|$)\s*', re.I)


def _given_conditional(source):
    """Read a complete conditional before commas split a list of assertions."""
    lead = _GIVEN_LEAD.match(source)
    if not lead:
        return source
    for word, start, end in _clause_words(source):
        if word != ',':
            continue
        result = _GIVEN_RESULT.match(source, end)
        if result:
            premise = source[lead.end():start].strip()
            conclusion = source[result.end():].strip()
            if not premise or not conclusion:
                raise ValueError('Give a premise after “Given” and a result after “we can conclude”.')
            return 'If we are given ' + premise + ' then ' + conclusion
    return source


def _argument_word_ranges(text):
    """Split on top-level spaces only. Never read inside a literal or an input."""
    start = 0
    stack = []
    for mark in re.finditer(r'[(){}\[\]⟨⟩$]|\s+', text):
        c = mark[0]
        if stack and c == stack[-1]:
            stack.pop()
        elif stack and stack[-1] == '$':
            continue
        elif c == '$':
            stack.append('$')
        elif c in _ARGUMENT_OPEN:
            stack.append(_ARGUMENT_OPEN[c])
        elif not stack and c.isspace():
            yield start, mark.start()
            start = mark.end()
    yield start, len(text)


def _argument_patterns(words, refs, vocabulary):
    # A fixed phrase belongs only to the occurrence that matches. A declaration
    # of “() is red” does not protect the first “is” in “x is blue and y is red”
    # or the prefix of “x is redder”. Allow the reader's optional articles.
    if not vocabulary:
        for name in refs.names:
            parts = name.split('[]')
            for i, part in enumerate(parts):
                literal = _ARTICLE.sub('', part.strip()).split() if '[]' in name else part.split()
                if literal:
                    vocabulary.setdefault(literal[0], []).append((literal, i > 0, i < len(parts)-1))
    for i, word in enumerate(words):
        for literal, before, after in vocabulary.get(word, ()):
            if before and i == 0:
                continue
            end = i + 1
            for w in literal[1:]:
                if ((before or after) and end < len(words) and words[end] != w
                        and words[end].lower() in ('a', 'an', 'the')):
                    end += 1
                if end >= len(words) or words[end] != w:
                    break
                end += 1
            else:
                if not after or end < len(words):
                    yield from range(i-before, end+after)


def _argument_parts(text, refs, vocabulary, *, single):
    """Return the checking phrase and its disjoint literal spans, if needed."""
    # Quantified declarations need the binder reader's lexical scope.
    # A complete conditional with no binder can use the ordinary blocks.
    plain_if = (single and re.match(r'if\s', text, re.I) and re.search(r'\bthen\s', text, re.I)
                and not re.search(r'\b(?:for|there|given)\b', text, re.I))
    if (not text or _ARGUMENT_LEAD.match(text) and not plain_if or _FALSE_PREFIX.match(text) or _ALIAS.match(text)):
        return text, None
    spans = list(_argument_word_ranges(text))
    words = [text[a:b] for a,b in spans]
    if len(words) == 1 and (single or not _ARGUMENT_WORD.fullmatch(text)):
        return text, None
    protected = set(_argument_patterns(words, refs, vocabulary))
    starts = {a:i for i,(a,b) in enumerate(spans)}
    ends = {b:i for i,(a,b) in enumerate(spans)}
    for match in _ARGUMENT_LANGUAGE.finditer(text):
        if match.start() in starts and match.end() in ends:
            protected.update(range(starts[match.start()], ends[match.end()] + 1))
    keep = [i in protected or not _ARGUMENT_WORD.fullmatch(word)
            and not (word == 'a' and i and words[i-1].lower() in ('is', 'as', 'not')
                     and i+1 < len(words) and _ARGUMENT_WORD.fullmatch(words[i+1]))
            for i, word in enumerate(words)]
    if all(keep):
        return text, None
    if not any(keep):
        if _ARGUMENT_NEGATIVE.search(text):
            raise ValueError('Give the negative assertion explicitly, for example “P(x) is false”.')
        if len(words) == 1 and (refs.argument_input == 'let' or text[0].isupper()):
            return text, None
        return '', None
    # Preserve each expression intact. Unknown prose in the middle delimits
    # two statement blocks, unless a logical connective already joins them.
    runs, parts = [], []
    for i, used in enumerate(keep):
        if not used:
            if _ARGUMENT_NEGATIVE.fullmatch(words[i]):
                raise ValueError('Write the negation as “P(x) is false” or “¬P(x)”.')
            continue
        if not i or not keep[i-1]:
            start = spans[i][0]
            if runs:
                if re.search(r'\bbecause\b', text[runs[-1][1]:start], re.I):
                    raise ValueError('Separate the assertions with a comma or a semicolon, '
                                     'or declare the formulator first.')
                join = (_ARGUMENT_CONNECTOR.fullmatch(words[i]) or _ARGUMENT_CONNECTOR.fullmatch(last)
                        or words[i].lower() in ('is', 'holds'))
                parts.append(' ' if join else ', ')
        if i+1 == len(words) or not keep[i+1]:
            end = spans[i][1]
            last = words[i]
            runs.append((start, end))
            parts.append(text[start:end])
    # Do not detach the operands of a relation or a declared operator.
    if (runs[0][0] and not re.match(r'[\w(\[{⟨@¬∀∃]', parts[0]) or
            runs[-1][1] < len(text) and not re.search(r"[\w)\]}⟩′']$", parts[-1])):
        return text, None
    result = ''.join(parts)
    return result, runs if len(runs) > 1 or text.find(result) != runs[0][0] else None


'''


def expression_boundaries(code, once):
    anchor = 'def _argument_sentence(source, refs, cite, introducing):'
    code = once(code, anchor, READING_V61 + anchor)
    # The editor and publication reader share the same inference grammar.
    # Preserve raw ADA, formulator declarations and the older readers.
    anchor = "    if not notation and getattr(refs, 'argument_input', False):"
    code = once(code, anchor, """    if _ARGUMENT_SPLIT and not notation:
        source = _given_conditional(source)
""" + anchor)
    # Read each side in its own lexical scope. Before this point a name
    # may still be a binder, and a comma may be inside a formulator.
    point = '            body = _packed(body, refs)'
    code = once(code, point, """            if _ARGUMENT_SPLIT and getattr(refs, 'argument_input', False) and ' ' in body:
                vocabulary = {}
                body = ', '.join(_argument_parts(part, refs, vocabulary, single=True)[0]
                                 for part in _parts(body))
""" + point)
    # Resolve "is true" at the same precedence as "holds", after grouping.
    # Both suffixes yield to literal formulator names and declared patterns.
    code = once(code, '    suffix = _HOLDS.search(item)', '''    suffix = _HOLDS.search(item)
    if not suffix and _ARGUMENT_SPLIT and getattr(refs, 'argument_input', False):
        suffix = _ARGUMENT_TRUE.search(item)''')
    code = once(code, '    vocabulary = set()', '    vocabulary = {} if _ARGUMENT_SPLIT else set()')
    old = '            phrase = _argument_phrase(piece, refs, vocabulary, single=not commas)'
    return once(code, old, '''            if _ARGUMENT_SPLIT:
                phrase, runs = _argument_parts(piece, refs, vocabulary, single=not commas)
            else:
                runs = None
                phrase = _argument_phrase(piece, refs, vocabulary, single=not commas)''')


def goal_entries(code, once):
    """Record targets in their lexical argument, without supplying evidence.

    For older selections the interactive editor still uses top-level notes.
    Keep the strict workers of those releases byte-for-byte unchanged.
    """
    code = once(code, "kind in ('assume', 'conclude', 'compute', 'qed'))",
                "(kind in ('assume', 'conclude', 'compute', 'qed', 'goal')"
                " or _ARGUMENT_SPLIT and kind == 'theorem'))")
    code = once(code, """                    # Editor references use the visible (possibly dotted) source
                    # number, independent of ADA's notebook numbering. Notes
                    # never enter the argument, its vocabulary or its last step.""",
                """                    # Addresses refer to the manuscript. Only the statement
                    # belongs to the argument, with no declarations or evidence.""")
    code = once(code, "                    target = ada.note(statement, kind.capitalize() + ' @' + number)",
                """                    recorded = kind == 'goal' and hasattr(A, 'comment')
                    target = A.comment(statement) if recorded else ada.note(statement, kind.capitalize() + ' @' + number)""")
    code = once(code, """                    refs[number] = _Note(target, body)
                    row.update(status='note',""",
                """                    refs[number] = _Note(target, body)
                    if recorded:
                        refs[number].goal = True
                    row.update(status='note',""")
    # Prove @n opens a child for a recorded goal even if a single citation
    # suffices. The child, never the goal itself, establishes the result.
    code = once(code, """            ada.components(request), (), A._fixed_tokens, known=A._evidence()):
        value = A.restate(request)
        origin, source = _existing_proof""",
                """            ada.components(request), (), A._fixed_tokens, known=A._evidence()) and not getattr(refs[key], 'goal', False):
        value = A.restate(request)
        origin, source = _existing_proof""")
    code = once(code, """            elif kind in ('goal','conjecture'):
                code.append('ada.note('""",
                """            elif kind == 'goal' and hasattr(A, 'comment'):
                code.append(labels[A] + '.comment(' + repr(str(row['value'])) + ')')
            elif kind in ('goal','conjecture'):
                code.append('ada.note('""")
    # On an incremental edit rewind comments as well as ordinary steps.
    grow = '        self.grow(a._steps,a._lines,a._transcript_parts,a._witness_tokens,a._display_notes)'
    return once(code, grow, grow + """
        if hasattr(a, '_comments'):
            self.grow(a._comments, a._commented_children)""")


def reading_trace(code, once):
    """Annotate just the prose omitted by the interactive Leo reader."""
    code = once(code, "    argument_input = False", "    argument_input = False\n    reading_row = None")
    code = once(code, "            self.argument_input = parent.argument_input",
                """            self.argument_input = parent.argument_input
            self.reading_row = parent.reading_row""")
    code = once(code, '                if refs.argument_input and kind == "assume":',
                """                refs.reading_row = row if refs.argument_input else None
                if refs.argument_input and kind == "assume":""")
    code = once(code, '                        frame.refs.argument_input = refs.argument_input',
                """                        frame.refs.argument_input = refs.argument_input
                        frame.refs.reading_row = refs.reading_row""")
    point = '                phrase = _argument_phrase(piece, refs, vocabulary, single=not commas)'
    return once(code, point, point + """
            if phrase != piece and refs.reading_row is not None:
                # Keep the full piece to disambiguate repeated occurrences.
                skipped = refs.reading_row.setdefault('ignoredProse', [])
                entry = (piece, phrase)
                if runs:
                    # Browser offsets count UTF-16 code units. Carry positions
                    # through repetitions and mathematical alphabet characters.
                    units = 0
                    offsets = [0]
                    for char in piece:
                        units += 1 + (ord(char) > 0xffff)
                        offsets.append(units)
                    entry += ([(offsets[a], offsets[b]) for a, b in runs],)
                if not skipped or skipped[-1] != entry or source.count(piece) > 1:
                    skipped.append(entry)""")


def install_reason_only(code, once):
    # The result of a standalone instruction is read off the checked
    # deduction. Do not silently select one of several matching inputs
    # or fall back to a partially applied rule in place of a missing fact.
    signature = 'def _word_match(A, rule, provided, target=None, premises=None, outputs=(), *, accept=None):'
    code = once(code, signature, signature.replace('accept=None', 'accept=None, unique=False'))
    code = once(code, '            if _FIRST_VALID:\n                if accept is None or accept(values):',
                '            if _FIRST_VALID and not unique:\n                if accept is None or accept(values):')
    marker = """    parts = ada.components(rule)
    if len(parts) != 1 or not ada.isInf(parts[0]):
        if len(parts) > 1:"""
    code = once(code, marker, """    parts = ada.components(rule)
    implicit = refs.argument_input and target is None and annotation is None and suggest is None
    if len(parts) != 1 or not ada.isInf(parts[0]):
        # "By Axiom 1.2." can refer to a fact rather than an inference.
        if implicit and len(parts) == 1 and not specialise and evidence is None and len(clauses) == 1:
            return A.restate(rule)
        if len(parts) > 1:""")
    marker = '        required = target is not None or evidence is not None or None in values or bool(outputs)'
    code = once(code, marker, marker.replace('required = ', 'required = implicit or '))
    marker = 'values = _word_match(A, rule, values, wanted, evidence, outputs)'
    return once(code, marker, marker[:-1] + ', unique=implicit)')


def install_equality(code, once):
    code = once(code, '(by|from|with|calling|for)', '(by|from|with|calling|for|using)')
    runtime = Path(__file__).with_name('equality_substitution.py').read_text(encoding='utf-8')
    marker = 'def _word_conclude('
    code = once(code, marker, runtime + '\n\n' + marker)
    marker = """                elif kind in ('conclude', 'theorem'):
                    try:
                        if deduce:"""
    code = once(code, marker, marker.replace('if deduce:', """if (kind == 'conclude' and not deduce and body[:5].lower() in ('that ', 'from ')
                                and _EQUALITY_REASON.search(body)):
                            value = _checked_equality(frame, body, refs, row)
                        elif deduce:"""))
    if 'def _language_rows(' in code:
        # A reason alone uses the ordinary verified command with no target.
        # Its reading is display metadata, never a new premise or proof step.
        marker = '                            value = _checked_conclusion(A, body, refs, B, named, annotation, report=input_report)'
        code = once(code, marker, marker + '''
                            if (kind == 'conclude' and refs.argument_input and not annotation
                                    and body.lower().startswith(('by ', 'from '))):
                                row['implicitConclusion'] = _result_words(value, refs) or str(value)''')
        code = once(code, "'message', 'ignoredProse')",
                    "'message', 'ignoredProse', 'substitution', 'reflexivity', 'implicitConclusion')")
    return code


def install(html, once, *, goals=True, kernel=KERNELS[-1]):
    tag = '<script id="language-source" type="text/plain">'
    before, tail = html.split(tag)
    code, after = tail.split('</script>', 1)
    # A separate premise can accompany arbitrary inputs without inferring
    # any more inputs. The parser keeps this as one numbered assumption.
    code = once(code, r'arbitrary\s+and\s+assume(?=\s+we\s+are\s+given\b)',
                r'arbitrary\s+and\s+assume(?:\s+the(?=\s+Law of Excluded Middle\b))?')
    marker = "            return subject + ' be such that ' + ', '.join(out[let_count:])"
    code = once(code, marker, """            facts = ada._state(pieces[let_count:])
            if set(pieces[:let_count]).isdisjoint(_ambient_formulators(facts)):
                article = 'the ' if out[let_count] == _LAW else ''
                return subject + ' be arbitrary and assume ' + article + ', '.join(out[let_count:])
""" + marker)
    signature = 'def _statement(source, refs, notation=False, cite=False, *, introducing=False):'
    code = once(code, signature, RUNTIME + signature.replace('_statement(', '_read_statement('))
    code = once(code, '    grouped_conjunction = False', '''    grouped_conjunction = False
    argument_input = False''')
    code = once(code, '            self.grouped_conjunction = parent.grouped_conjunction',
                '''            self.grouped_conjunction = parent.grouped_conjunction
            self.argument_input = parent.argument_input''')
    # Reuse the parser's square-bracket-aware spelling pass. Only Leo's
    # proof input accepts the singular and plural forms used by his writer.
    code = once(code, 'def _spellings(source):',
                'def _spellings(source, pattern=_ALIAS, replacements=_SPELLINGS):')
    code = once(code, "return _SPELLINGS[' '.join(m[0].lower().split())]",
                "return replacements[' '.join(m[0].lower().split())]")
    code = once(code, 'return _ALIAS.sub(expand, source)', 'return pattern.sub(expand, source)')

    # At a closing parenthesis _translate has the lexical scope of that
    # exact group. Recover just P() in “For any p, q, if (P(p) iff P(q))
    # always holds then …”, without binding the enclosing p and q again.
    code = once(code, "    for i, ch in enumerate(text, 1):\n        if ch in '([':",
                """    suffixes = (logical and getattr(refs, 'argument_input', False) and 'always' in text.lower()
                and '[] always holds' not in refs.names)
    characters = enumerate(text, 1)
    for i, ch in characters:
        if ch in '([':""")
    code = once(code, '                if symbolic is not None:', """                if (suffixes and (start == 1 or text[start-2].isspace() or text[start-2] in '(,=')
                        and (suffix := _ARGUMENT_SUFFIX.match(text, i))
                        and not any(frame[0] == '[' for frame in stack)):
                    outer.append(_argument_universal(_read_statement(grouped, refs, cite=True), refs))
                    for _ in suffix[0]:
                        next(characters)
                elif symbolic is not None:""")
    # U+FE01 is confined to compiled commands. A new command resets the
    # switch even across imported proofs and incremental checker resumes.
    code = once(code, '        source=lines[index]', r'''        source=lines[index]
        argument_input = not exact and source.endswith('\ufe01')
        if argument_input:
            source = source[:-1]''')
    code = once(code, '                refs.grouped_conjunction = grouped_conjunction',
                '''                refs.grouped_conjunction = grouped_conjunction
                refs.argument_input = (argument_input and
                                       kind in ('assume', 'conclude', 'compute', 'qed'))
                if refs.argument_input and kind == "assume":
                    refs.argument_input = "let" if arbitrary else "assume"''')
    code = once(code, '                        frame.refs.grouped_conjunction = grouped_conjunction',
                '''                        frame.refs.grouped_conjunction = grouped_conjunction
                        frame.refs.argument_input = refs.argument_input''')
    # A deduction's result annotation is checked in a fresh scope, both
    # during explicit checking and while matching an omitted input list.
    for indent, parent in [('    ', 'refs'), ('        ', 'local')]:
        marker = '\n' + indent + 'stated = _statement(annotation, scope, cite=True)'
        code = once(code, marker, '\n' + indent + 'scope.argument_input = ' + parent + '.argument_input' + marker)
    code = once(code, r"s.replace('∧\ufe00', '∧') for s in lines[start:stop]",
                r"s.removesuffix('\ufe01').replace('∧\ufe00', '∧') for s in lines[start:stop]")
    code = once(code, r"text=src[i].strip().replace('∧\ufe00', '∧')",
                r"text=src[i].strip().removesuffix('\ufe01').replace('∧\ufe00', '∧')")
    if goals:
        code = expression_boundaries(code, once)
        if int(kernel) >= 62:
            code = once(code, "_ARGUMENT_SPLIT = getattr(ada, '__version__', None) == '61'",
                        "_ARGUMENT_SPLIT = getattr(ada, '__version__', None) " + kernel_guard('61', kernel))
        code = goal_entries(code, once)
        code = install_reason_only(code, once)
        code = install_equality(code, once)
        from leo_local_definitions import install as local_definitions
        code = local_definitions(code, once)
    # Root arguments have no parent frame to supply a natural-language
    # reading at QED. Require a literal round trip in the outer scope.
    if goals and int(kernel) >= 62 and 'def _present_step(' in code:
        # Leo's explicit wording must keep the slot in [[]]. A bare ()
        # reads as an empty list in an if-clause. The existing round-trip
        # check verifies the extra parentheses before Leo writes anything.
        marker = "        if not formula:\n            return '()' if argument else ''"
        code = once(code, marker, """        if explicit and formula == '[]':
            return '(())'
""" + marker)
    if goals and 'def _present_step(' in code:
        point = "    if row.get('language') and display != value:"
        code = once(code, point, """    if ending is not None and ending.parent is None and not ending.theory:
        scope = _LineRefs()
        scope.bind(tuple(visible.values()))
        words = _result_words(display,scope,literal=True)
        if words:
            row['displayLanguage'] = words
""" + point)
    if goals and 'def _language_rows(' in code:
        code = reading_trace(code, once)
    if int(kernel) >= 64:
        from earlier_closure import install as earlier_closure
        code = earlier_closure(code, once)
    if int(kernel) >= 65:
        from section_scopes import install as install_sections
        code = install_sections(code, once)
        from section_dependencies import install as section_dependencies
        code = section_dependencies(code, once)
    compile(code, 'ada_editor_engine.py', 'exec')
    return before + tag + code + '</script>' + after
