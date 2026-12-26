"""Schematic v16 strategy examples.

Each example exercises the corresponding proposal method directly, then checks its
proof in both the anonymous and original contexts. A negative control removes a
premise or rule and expects the same bounded planner to leave the goal open.
"""
import importlib
from string import ascii_letters
from time import monotonic

from search_separation import ROOT, runtime

def equation(x, y):
    return f'[W[]][W[{x}]]:[W[{y}]]'


def some(q, f):
    return f':[u][{q}[u]][{equation("x", f+"[u]")}]'


def alternatives(*choices):
    return '[T[]][r]' + ''.join(f'[[{c}]:[T[r]]]' for c in choices) + ':[T[r]]'


def run(symbols, rules, target, method, expected, contributors=(), definition=None):
    ada.notebook(printing=False, mode='console')
    theory = ada.argument(name='Example', theme='theory', dialect='original', auto_declare=True)
    for symbol in symbols.split():
        theory.assume(symbol)
    if definition:
        theory.introduce(*definition)
    for law in rules:
        theory.assume(ada.exp(law))
    trial = ada.argument(theory, theme='fitch', dialect='original')
    goal = ada.exp(target)
    scope = search._AnonymousScope(trial, goal)
    propose = getattr(search, '_' + method + '_proposals')
    choices = propose(scope.trial, scope.request, monotonic() + 1)
    if not expected:
        assert not choices, (method, 'Expected no proposal for the negative control')
        return
    assert choices, (method, 'No proposal')
    label, plan = choices[0]
    assert engine._reuse_proof(scope.trial._branch(), scope.request, plan)
    checked = scope.translate(plan)
    assert engine._reuse_proof(trial._branch(), goal, checked)
    primary, tree = search._proposal_trace(
        label, plan, scope.trial._fixed_tokens, expanded_terms=method == 'expanded'
    )
    assert primary == expected, (method, expected, primary)
    children = [item['strategy'] for item in tree[0]['children']]
    assert set(contributors) <= set(children), (primary, contributors, children)
    print(primary, ' | ', ', '.join(children) or 'no secondary label')


def automatic(symbols, rules, target):
    """Repeat each positive example through the ordinary unguided route."""
    outcomes = []
    for shift in [0, 7]:
        tr = str.maketrans(ascii_letters, ascii_letters[shift:] + ascii_letters[:shift])
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(theme="theory", dialect="original", auto_declare=True)
        for symbol in symbols.split():
            theory.assume(symbol.translate(tr))
        for law in rules:
            theory.assume(ada.exp(law.translate(tr)))
        child = ada.argument(theory, theme="fitch", dialect="original")
        goal = ada.exp(target.translate(tr))
        row = {}
        answer = engine._search_goal(child, goal, (), row, 5, "", None, False, None, True)
        assert answer == goal
        result = row["economy"]
        outcomes.append((result["strategy"], result["selected_count"]))
    assert outcomes[0] == outcomes[1], outcomes


def example(number, method, expected, symbols, rules, target, missing, contributors=()):
    print('Entry', number, end='  ')
    run(symbols, rules, target, method, expected, contributors)
    automatic(symbols, rules, target)
    if missing in rules:
        run(symbols, [r for r in rules if r != missing], target, method, None)
    else:
        assert missing in target
        run(symbols, rules, target.replace(missing, '', 1), method, None)


def examples():
    example(26, 'path', 'Equational paths', 'T[][]', [],
            f'[[a][b][c][d][e][{equation("c", "b")}][{equation("a", "b")}]'
            f'[{equation("d", "e")}]:[{equation("T[c][d]", "T[a][e]")}]]',
            f'[{equation("d", "e")}]', ('Equality substitution',))

    example(27, 'bundle', 'Joint witness matching', 'P[] Q[] R[][]', [],
            '[[a][b][c][d][P[a]][R[c][d]][R[a][b]][Q[b]][Q[d]]:[u][v][P[u]][R[u][v]][Q[v]]]',
            '[P[a]]', ('Witness selection',))

    example(28, 'linked', 'Linked witness search', 'H[] P[][] Q[][] G[]',
            ['[[x][H[x]]:[u][P[x][u]]]',
             '[[x][u][P[x][u]]:[v][Q[u][v]]]',
             '[[x][u][v][P[x][u]][Q[u][v]]:[G[x]]]'],
            '[[a][H[a]]:[G[a]]]', '[[x][u][P[x][u]]:[v][Q[u][v]]]',
            ('Witness selection',))

    example(29, 'case', 'Branch-local terms and equality', 'H[] K[] P[] Q[] f[] g[]',
            [f'[[x][H[x]]:[{alternatives(some("P", "f"), some("Q", "g"))}]]',
             f'[[x][y][{equation("x","y")}]:[{equation("y","x")}]]',
             '[[u][P[u]]:[K[f[u]]]]', '[[v][Q[v]]:[K[g[v]]]]'],
            '[[x][H[x]]:[K[x]]]', '[[v][Q[v]]:[K[g[v]]]]',
            ('Witness selection', 'Equality substitution', 'Constant Predicate Instantiation'))

    example(30, 'through', 'Matching through equations', 'H[] L[][] R[] T[] G[]',
            [f'[[F[]][x][H[x]][{equation("L[F[]][x]", "R[x]")}]:[G[F[]]]]'],
            f'[[a][H[a]][{equation("L[T[]][a]", "R[a]")}]:[G[T[]]]]', '[H[a]]')

    example(31, 'aligned', 'Aligned facts', 'H[][] R[][] S[][] G[]',
            ['[[x][y][H[x][y]]:[w][R[x][w]][S[w][y]]]',
             '[[x][z][R[x][z]][S[z][x]]:[G[x]]]'],
            f'[[a][b][c][H[a][b]][{equation("b","c")}][{equation("c","a")}]:[G[a]]]',
            f'[{equation("c","a")}]', ('Witness selection', 'Equality substitution'))


if __name__ == "__main__":
    html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
    with runtime(html) as engine:
        ada = engine.ada
        search = importlib.import_module("ada_search")
        examples()
    print("All six examples and negative controls passed.")
