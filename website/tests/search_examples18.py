"""Schematic v18 strategy examples.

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
    choices = propose(scope.trial, scope.request, monotonic() + 2)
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
    example(48, 'propagate', 'Local rule propagation', 'A[] B[] P[] R[][] G[][] H[]',
            ['[[x][A[x]]:[B[x]][[t][P[t]]:[R[x][t]]]]',
             '[[x][B[x]][[t][P[t]]:[G[x][t]]]:[H[x]]]',
             '[[x][t][B[x]][R[x][t]]:[G[x][t]]]'],
            '[[a][A[a]]:[H[a]]]', '[[x][t][B[x]][R[x][t]]:[G[x][t]]]')

    example(49, 'demand', 'Premise term discovery', 'H[] F[] L[] R[][] Q[][]',
            ['[[x][H[x]]:[L[F[x]]]]',
             '[[y][L[y]]:[:[z][R[y][z]]]]',
             '[[x][z][R[F[x]][z]]:[Q[x][z]]]'],
            '[[a][H[a]]:[:[u][Q[a][u]]]]', '[[y][L[y]]:[:[z][R[y][z]]]]',
            ('Witness selection',))

    example(50, 'sift', 'Scoped premise selection', 'P[] H[] A[][] B[][] C[][] D[][] G[]',
            ['[[x][P[x]]:[H[x]]]',
             '[[x][H[x]][[u][A[x][u]]:[B[x][u]]]:[G[x]]]',
             '[[x][u][H[x]][A[x][u]][[v][C[u][v]]:[D[x][v]]]:[B[x][u]]]',
             '[[x][u][v][P[x]][C[u][v]]:[D[x][v]]]'],
            '[[a][P[a]]:[G[a]]]', '[[x][u][v][P[x]][C[u][v]]:[D[x][v]]]')

    example(51, 'access', 'Matching with auxiliary terms', 'H[][] C[] D[] F[][] G[][]',
            ['[[x][y][H[x][y]]:[C[x]][D[F[x][y]]]]',
             '[[x][y][C[x]][D[F[x][y]]]:[G[x][y]]]'],
            '[[a][b][H[a][b]]:[G[a][b]]]', '[H[a][b]]')

    example(52, 'rebound', 'Witness extension by definition', 'H[] P[][] Q[] F[]',
            ['[[x][H[x]]:[u][P[x][u]]]', '[[x][u][P[x][u]]:[Q[F[u]]]]'],
            f'[[a][H[a]]:[u][v][P[a][u]][{equation("F[u]","v")}][Q[v]]]',
            '[[x][u][P[x][u]]:[Q[F[u]]]]')

    example(53, 'rebound', 'Equation-guided term discovery', 'H[] R[] F[] G[] K[] Q[]',
            ['[[x][H[x]]:[R[F[x]]]]', f'[[x][H[x]]:[{equation("G[F[x]]","K[x]")}]]',
             '[[y][R[y]]:[Q[G[y]]]]'],
            '[[a][H[a]]:[Q[K[a]]]]', '[[y][R[y]]:[Q[G[y]]]]')

    example(54, 'rebound', 'Witness elimination and reconstruction', 'H[] P[][] R[][] G[]',
            ['[[x][H[x]]:[u][P[x][u]]]', '[[x][u][P[x][u]]:[R[x][G[u]]]]'],
            '[[a][H[a]]:[v][R[a][v]]]', '[[x][u][P[x][u]]:[R[x][G[u]]]]')

    example(55, 'rebound', 'Casewise witness construction', 'H[] A[] P[] Q[] G[] R[][]',
            ['[[x][A[x]]:[[T[]][u][[P[x]]:[T[u]]][[Q[x]]:[T[u]]]:[T[u]]]]',
             '[[t][H[t]][[x][A[x]]:[u][R[x][u]]]:[G[t]]]'],
            '[[a][H[a]][[x][P[x]]:[u][R[x][u]]][[x][Q[x]]:[u][R[x][u]]]:[G[a]]]',
            '[[x][Q[x]]:[u][R[x][u]]]')

    example(56, 'uncurry', 'Parameter recovery through definitions', 'H[] P[][] F[][] Q[]',
            ['[[x][R[]][H[x]]:[Q[F[x][R[]]]][[z][R[z]]:[Q[z]]]]'],
            '[[a][H[a]]:[Q[J[a]]][[b][P[a][b]]:[Q[b]]]]',
            '[[x][R[]][H[x]]:[Q[F[x][R[]]]][[z][R[z]]:[Q[z]]]]',
            definition=('J[]', ('x',), 'F[x][P[x][]]'))

    example(57, 'spark', 'Conditional term propagation', 'H[] J[] R[] S[] F[][] U[] V[][]',
            ['[[a][H[a]]:[J[a]][[t][R[t]]:[S[F[a][t]]]]]',
             '[[y][U[y]]:[R[y]]]',
             '[[b][z][J[b]][S[z]]:[V[b][z]]]'],
            '[[a][H[a]]:[[x][U[x]]:[V[a][F[a][x]]]]]', '[[y][U[y]]:[R[y]]]')

    example(58, 'open_conclusion', 'Open conclusion activation', 'H[] G[][] K[][] T[] d',
            ['[[x]:[[K[x][d]]:[[P[]][z]:[P[z]]]]]',
             '[[x][H[x]]:[K[T[x]][d]]]'],
            '[[a][H[a]]:[G[a][d]]]', '[[x][H[x]]:[K[T[x]][d]]]',
            ('Constant Predicate Instantiation',))

    example(59, 'prompt', 'Witness sources', 'H[] K[] U[] P[][] Q[] S[]',
            ['[[x][H[x]]:[K[U[x]]]]',
             '[[y][K[y]]:[z][P[z][y]][Q[z]]]',
             '[[x][y][P[x][y]]:[S[x]]]'],
            '[[a][H[a]]:[w][Q[w]][S[w]]]', '[H[a]]')

    example(60, 'borrow', 'Tracing a witness through a rule', 'H[] P[] L[] R[][] Q[][]',
            ['[[x][H[x]]:[w][R[L[x]][w]]]',
             '[[x][u][R[L[x]][u]][P[x]]:[Q[x][u]]]'],
            '[[a][H[a]][P[a]]:[z][Q[a][z]]]', '[[x][H[x]]:[w][R[L[x]][w]]]')

    example(61, 'provider', 'Matching quantified outputs', 'H[] P[] R[][] U[] Q[][] S[][] G[][]',
            ['[[x][H[x]]:[Q[x][U[x]]][[z][R[z][U[x]]]:[S[x][z]]]]',
             '[[x][y][z][[t][R[t][y]]:[S[x][t]]][P[z]]:[G[x][z]]]'],
            '[[a][H[a]][:[b][P[b]]]:[v][G[a][v]]]', '[H[a]]')

    example(62, 'ladder', 'Auxiliary witnesses', 'H[] P[] Q[] K[][] B[][] G[][] R[][]',
            ['[[x][F[]][H[x]][[t][P[t]]:[Q[F[t]]]]:[y][K[y][x]][[t][P[t]]:[B[y][t]]]]',
             '[[y][x][K[y][x]][[t][P[t]]:[B[y][t]]]:[G[y][x]]]',
             '[[x][y][H[x]][G[y][x]]:[u][R[x][u]]]'],
            '[[a][L[]][H[a]][[t][P[t]]:[Q[L[t]]]]:[v][R[a][v]]]', '[[t][P[t]]:[Q[L[t]]]]')

    example(63, 'term', 'Witness discovery under assumptions', 'A[][] B[][] U[] D[][] V[][] R[][] W[]',
            ['[[x][a][A[x][a]]:[B[x][U[a]]]]',
             '[[y][F[]]:[[z][B[z][y]][F[z]]:[D[z][V[y][F[]]]]]]',
             '[[z][v][D[z][v]]:[R[z][W[v]]]]'],
            '[[a][L[]]:[w][[x][A[x][a]][L[x]]:[R[x][w]]]]', '[L[x]]')


if __name__ == "__main__":
    html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
    with runtime(html) as engine:
        ada = engine.ada
        search = importlib.import_module("ada_search")
        examples()
    print("All v18 examples and negative controls passed.")
