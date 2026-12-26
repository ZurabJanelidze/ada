"""Feedback for a bare formulator in an assertion slot of the interactive editor."""


class _BareAssertion(ValueError):
    def __init__(self, value, word, text, refs):
        self.pair = None
        role = {'if': 'premise', 'operand': 'logical argument',
                'such that': 'condition'}.get(word, 'conclusion')
        if '[]' in value:
            name = _source_expression(value)
            super().__init__(f'The {role} needs an assertion. “{name}” has unfilled arguments. '
                             'Fill each position, as in P(x) or R(x,y).')
            return

        # Parenthesised implications reach the reader as "If ... then ...",
        # often before the outer inputs have been read. Do not report the
        # offending name as undeclared on the basis of that partial scope.
        pair = re.search(r'(?:^|,\s*)if\s+(\w+)\s+then\s+(\w+)$', text, re.I)
        if (pair and value in pair.groups() and _uses_implication_word(refs)
                and not any(s.lower() in _CONSTANTS for s in pair.groups())):
            a, b = self.pair = pair.groups()
            self.known = getattr(refs, 'names', ())
            super().__init__(f'“{a} implies {b}” needs an assertion on each side. '
                             f'“For any {a}” declares a parameter without asserting anything about {a}. '
                             f'In the conclusion, “{b}” alone would introduce a fresh name.')
            return

        if role == 'conclusion':
            reason = f'“{value}” alone would introduce a fresh name.'
        elif word == 'such that':
            reason = f'Give a property of “{value}” after “such that”.'
        else:
            reason = f'“For any {value}” declares a parameter without asserting anything about {value}.'
        super().__init__(f'The {role} needs an assertion. {reason} '
                         f'For example, use P({value}) with a unary formulator P().')

    def explain(self, source):
        if not self.pair:
            return str(self), ''
        # Offer a complete example for chains of simple propositional letters.
        # Leave mixed expressions, explicit ADA and nested scopes untouched.
        example = 'For any x, y, X(), Y(), X(x) implies Y(y)'
        if len(source) > 160:
            return str(self), example
        header = re.fullmatch(r'(?i:for\s+(?:any|all))\s+([a-z](?:\s*,\s*[a-z])*)\s*,?\s+'
                              r'((?!(?i:implies)\b).+)', source)
        body = header[2] if header else source
        pair = re.compile(r'\b([a-z])\s+(?i:implies)\s+([a-z])\b')
        pairs = pair.findall(body)
        note = ''
        if (self.pair in pairs
                and re.fullmatch(r'(?i:if|then|and|[\s,()])*', pair.sub('', body))):
            letters = list(dict.fromkeys(s for p in pairs for s in p))
            if header:
                inputs = [s.strip() for s in header[1].split(',')]
                missing = [s for s in letters if s not in inputs and s not in self.known]
                if missing:
                    note = ' Also include “' + ', '.join(missing) + '” among the inputs.'
            names = letters + [s.upper()+'()' for s in letters]
            filled = pair.sub(lambda m: f'{m[1].upper()}({m[1]}) implies {m[2].upper()}({m[2]})', body)
            example = 'For any ' + ', '.join(names) + ', ' + filled
        return str(self) + note, example
