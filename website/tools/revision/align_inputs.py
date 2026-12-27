"""Reconcile names in older, generated proof paragraphs with the stated theorem.

Run only on the offline revision's checked input. The transfer of proof
credit separately requires the established origin and an exact command match.
"""
import re

# Recognise one explicit argument and its final, independent restatement.
# Leave mixed, handwritten and unfamiliar forms alone.
_NAMES = r'[a-zA-Z](?:\(\))?(?:, [a-zA-Z](?:\(\))?)*'
_HEAD = re.compile(rf'(?:Theorem|Proposition|Lemma|Corollary) .*?\d+\.\d+\. For any ({_NAMES}), (?:if |we have )')
_OPEN = re.compile(rf'\bLet ({_NAMES}) (?:be arbitrary|be such that)')
_TOKEN = re.compile(
    r'\b(?:Conclude |and )by .*?(?= with |: |, calling )|'
    r'\bis a set\b|(?<![\w\u2080-\u2089])([a-zA-Z])(?![\w\u2080-\u2089])'
)


def _permutation(source, target):
    """Complete the injective change of letters to disjoint cycles.

    A previous auxiliary using a desired spelling moves to the vacated name.
    This also handles overlapping declarations such as x,y,z going to A,B,x.
    """
    left, right = source.split(', '), target.split(', ')
    if len(left) != len(right) or any(a[1:] != b[1:] for a,b in zip(left,right)):
        return {}
    letters = {a[0]:b[0] for a,b in zip(left,right)}
    if len(letters) != len(left) or len(set(letters.values())) != len(right):
        return {}
    for first in set(letters).difference(letters.values()):
        last = first
        while last in letters:
            last = letters[last]
        letters[last] = first
    return letters


def align_proof(claim, paragraph):
    heading = _HEAD.match(claim)
    if not heading or '\n' in paragraph or not paragraph.endswith('. QED.'):
        return paragraph
    body, marker, final = paragraph.rpartition('. Conclude for any ')
    opening = _OPEN.search(body)
    if not opening or not final.startswith(heading[1]+', ') or opening[1] == heading[1]:
        return paragraph
    if not body.rsplit('. ',1)[-1].startswith('We have shown that for any '+opening[1]+', '):
        return paragraph
    change = _permutation(opening[1], heading[1])
    if not change:
        return paragraph
    # No name is changed in a citation, a declaration of the theorem itself,
    # a preceding deduction, or the final restatement in the parent scope.
    prefix, argument = body[:opening.start()], body[opening.start():]
    def replace(part, names):
        return _TOKEN.sub(lambda m: names.get(m[1], m[0]), part)
    revised = replace(argument, change)
    if replace(revised, {v:k for k,v in change.items()}) != argument:
        raise ValueError('Irreversible change to input names in '+claim)
    return prefix + revised + marker + final


def align_body(body):
    lines = body.split('\n')
    for i in range(1,len(lines)):
        lines[i] = align_proof(lines[i-1],lines[i])
    return '\n'.join(lines)
