"""Schematic v17 strategy examples.

Each example exercises the corresponding proposal method directly, then checks its
proof in both the anonymous and original contexts. A negative control removes a
premise or rule and expects the same bounded planner to leave the goal open.
"""
import importlib
from time import monotonic

from search_separation import ROOT, runtime

def equation(x, y):
    return f'[W[]][W[{x}]]:[W[{y}]]'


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


def example(number, method, expected, symbols, rules, target, missing, contributors=(), definition=None):
    print('Entry', number, end='  ')
    run(symbols, rules, target, method, expected, contributors, definition)
    if missing in rules:
        run(symbols, [r for r in rules if r != missing], target, method, None, definition=definition)
    else:
        assert missing in target
        run(symbols, rules, target.replace(missing, '', 1), method, None, definition=definition)


def examples():
    example(32, 'collect', 'Collecting definitions', 'P[] Q[] R[]', [],
            '[[a][P[a]][[Q[a]]:[R[a]]]:[D[a]]]', '[P[a]]',
            definition=('D[]', ('x',), ':[P[x]][[Q[x]]:[R[x]]]'))

    example(33, 'relay', 'Sequential discharge', 'H[] K[] F[] T[] b c',
            [f'[[x][H[x]]:[{equation("F[x]", "b")}]]',
             f'[[x][K[x]]:[{equation("x", "c")}]]'],
            f'[[a][H[a]][K[b]]:[{equation("F[a]", "b")}][{equation("b", "c")}]'
            f'[{equation("T[F[a]]", "T[c]")}]]', '[H[a]]')

    example(34, 'relay', 'Premise completion', 'P[] H[] G[] F[] R[][] b',
            ['[[x][P[x]][R[F[x]][b]]:[G[x]]]', '[[y][H[y]]:[R[y][b]]]'],
            '[[a][P[a]][H[F[a]]]:[G[a]]]', '[P[a]]')

    example(35, 'relay', 'Witness refinement', 'P[] T[] R[][]',
            ['[[x][y][R[x][y]]:[P[T[y]]]]'],
            '[[a][b][R[a][b]]:[u][R[a][u]][P[T[u]]]]', '[R[a][b]]')

    example(36, 'bridge', 'Bridging equations', 'H[] P[][] F[] Q[]',
            ['[[y][H[y]]:[u][P[u][y]]]', f'[[x][y][P[x][y]]:[{equation("F[x]", "y")}]]'],
            f'[[b][c][H[b]][{equation("b", "c")}][Q[c]]'
            f':[v][P[v][b]][{equation("F[v]", "c")}][Q[F[v]]]]', '[Q[c]]')

    example(37, 'middle', 'Guarded intermediate terms', 'R[][] S[][] F[][] J[][] K[]',
            [f'[[x][y][z][R[x][y]]:[{equation("F[x][z]","J[y][z]")}]]',
             f'[[y][z][S[y][z]]:[{equation("J[y][z]","K[z]")}]]'],
            f'[[a][b][d][R[a][b]][S[b][d]]:[{equation("F[a][d]","K[d]")}]]', '[R[a][b]]')

    example(38, 'thin', 'Premise specialisation', 'H[][] Q[] J[][] G[]',
            ['[[P[]][x][H[P[]][x]][J[P[]][x]]:[G[x]]]'],
            '[[a][b][H[Q[]][a]][J[Q[]][b]][J[Q[]][a]]:[G[a]]]', '[J[Q[]][a]]')

    example(39, 'support', 'Output specialisation', 'H[][] Q[] R[][]',
            ['[[P[]][x][H[P[]][x]][P[x]]:[u][R[x][u]][P[u]]]'],
            '[[a][H[Q[]][a]][Q[a]]:[w][R[a][w]][Q[w]]]', '[Q[a]]')

    example(40, 'support', 'Predicate synthesis', 'A[] T[] R[][]',
            ['[[P[]][y][[x][A[x]]:[P[T[x]]]][P[y]]:[u][R[y][u]]]'],
            f'[[a][b][A[a]][{equation("b", "T[a]")}]:[w][R[b][w]]]', '[A[a]]')

    example(41, 'obligation', 'Scoped rule obligations', 'H[] P[][] Q[][] R[] S[]',
            ['[[x][H[x]][[y][P[x][y]]:[Q[x][y]]]:[R[x]][S[x]]]',
             '[[x][y][H[x]][P[x][y]]:[Q[x][y]]]'],
            '[[a][H[a]]:[R[a]][S[a]]]', '[[x][y][H[x]][P[x][y]]:[Q[x][y]]]')

    example(42, 'dual', 'Definition matching in both directions', 'H[] K[] T[] P[] Q[] U[]',
            ['[[x][H[x]]:[P[T[U[x]]]]]', '[[x][K[x]]:[Q[D[x]]]]'],
            '[[a][H[a]][K[a]]:[P[D[a]]][Q[T[U[a]]]]]', '[K[a]]',
            definition=('D[]', ('x',), 'T[U[x]]'))

    example(43, 'staged', 'Nested rule discharge', 'H[] P[] Q[] R[] F[] K[] U[]',
            [f'[[x][H[x]][[P[x]]:[Q[x]]]:[{equation("F[x]", "K[x]")}]]',
             f'[[x][P[x]][[R[x]]:[{equation("F[x]", "U[x]")}]]:[Q[x]]]',
             f'[[x][H[x]][R[x]]:[{equation("F[x]", "U[x]")}]]'],
            f'[[a][H[a]]:[{equation("F[a]", "K[a]")}]]',
            f'[[x][H[x]][R[x]]:[{equation("F[x]", "U[x]")}]]')

    example(44, 'fork', 'Independent case splits', 'R[]', [],
            '[[a][b][[T[]][r][[R[a]]:[T[r]]][[R[b]]:[T[r]]]:[T[r]]]:[u][R[u]]]',
            '[[T[]][r][[R[a]]:[T[r]]][[R[b]]:[T[r]]]:[T[r]]]')


    example(45, 'abstract', 'Conclusion abstraction', 'H[] P[] Q[] T[][] R[][]',
            ['[[u][x][H[u]][P[x]]:[Q[T[x][u]]]]',
             '[[F[]][[x][P[x]]:[Q[F[x]]]]:[[x][P[x]]:[R[x][F[x]]]]]'],
            '[[a][H[a]]:[[z][P[z]]:[R[z][T[z][a]]]]]', '[H[a]]')

    example(46, 'abstract', 'Witness continuation', 'P[] H[] R[][] Q[]',
            ['[[x][P[x]]:[w][R[x][w]]]',
             '[[x][y][R[x][y]][H[x]]:[Q[y]]]'],
            '[[a][P[a]][H[a]]:[u][R[a][u]][Q[u]]]', '[H[a]]')

    example(47, 'span', 'Scoped term activation', 'H[] P[] F[] M[][] Q[] G[] K[]',
            ['[[x][H[x]][[y][P[F[y]]][M[x][y]]:[Q[y]]]:[G[x]]]',
             '[[z][P[F[z]]]:[K[z]]]', '[[u][v][M[u][v]][K[v]]:[Q[v]]]'],
            '[[a][H[a]]:[G[a]]]', '[[z][P[F[z]]]:[K[z]]]')


if __name__ == "__main__":
    html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
    with runtime(html) as engine:
        ada = engine.ada
        search = importlib.import_module("ada_search")
        examples()
    print("All sixteen examples and negative controls passed.")
