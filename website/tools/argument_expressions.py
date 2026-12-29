"""Read Leo's statement blocks in the editor, reader and publication checker."""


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


def goal_entries(code, once):
    """Record targets in their lexical argument, without supplying evidence.

    For older selections the interactive editor still uses top-level notes.
    Keep the strict workers of those releases byte-for-byte unchanged.
    """
    code = once(code, "kind in ('assume', 'conclude', 'compute', 'qed'))",
                "kind in ('assume', 'conclude', 'compute', 'qed', 'goal'))")
    code = once(code, """                    # Editor references use the visible (possibly dotted) source
                    # number, independent of ADA's notebook numbering. Notes
                    # never enter the argument, its vocabulary or its last step.""",
                """                    # Addresses refer to the manuscript. Only the statement
                    # belongs to the argument, with no declarations or evidence.""")
    code = once(code, "                    target = ada.note(statement, kind.capitalize() + ' @' + number)",
                """                    recorded = kind == 'goal' and hasattr(A, 'comment')
                    target = A.comment(statement) if recorded else ada.note(statement, kind.capitalize() + ' @' + number)""")
    code = once(code, """                    refs[number] = _Note(target)
                    row.update(status='note',""",
                """                    refs[number] = _Note(target)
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
    point = '            phrase = _argument_phrase(piece, refs, vocabulary, single=not commas)'
    return once(code, point, point + """
            if phrase != piece and refs.reading_row is not None:
                # Keep the full piece to disambiguate repeated occurrences.
                skipped = refs.reading_row.setdefault('ignoredProse', [])
                if not skipped or skipped[-1] != (piece, phrase):
                    skipped.append((piece, phrase))""")


def install(html, once, *, goals=True):
    tag = '<script id="language-source" type="text/plain">'
    before, tail = html.split(tag)
    code, after = tail.split('</script>', 1)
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
        code = goal_entries(code, once)
    if 'def _language_rows(' in code:
        code = reading_trace(code, once)
    compile(code, 'ada_editor_engine.py', 'exec')
    return before + tag + code + '</script>' + after
