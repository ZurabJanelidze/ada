"""Schematic v21 strategy examples.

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
    example(165, 'scoped_equation', 'Rewriting within a predicate abstraction',
            'r S[] L[] R[] A[] B[]',
            ['[[P[]][P[r]][[x][S[x]][P[x]]:[P[A[x]]]]:[[y][S[y]]:[P[y]]]]',
             '[[W[]][W[L[r]]]:[W[R[r]]]]',
             '[[x][S[x]]:[[W[]][W[L[A[x]]]]:[W[B[L[x]]]]]]',
             '[[x][S[x]]:[[W[]][W[R[A[x]]]]:[W[B[R[x]]]]]]'],
            '[[x][S[x]]:[[W[]][W[L[x]]]:[W[R[x]]]]]',
            '[[x][S[x]]:[[W[]][W[R[A[x]]]]:[W[B[R[x]]]]]]')

    example(166, 'scoped_response', 'Local responses under predicate abstraction',
            'U[] C[] B[]',
            ['[[P[]][[u][U[u]]:[P[u]]]:[[x][C[x]]:[P[x]]]]'],
            '[[a][C[a]][[:[w][U[w]][[W[]][W[w]]:[W[a]]]]:[B[a]]]:[B[a]]]',
            '[[P[]][[u][U[u]]:[P[u]]]:[[x][C[x]]:[P[x]]]]')

    example(167, 'shared_response', 'A common conclusion across branches',
            'C[] U[] V[] D[][] u v',
            ['[[x][C[x]]:[[R[]][t][[U[x]]:[R[t]]][[V[x]]:[R[t]]]:[R[t]]]]'],
            '[[z][C[z]][[U[z]]:[D[z][u]]][[V[z]]:[D[z][v]]]:[w][D[z][w]]]',
            '[[V[z]]:[D[z][v]]]')

    example(168, 'equation_conflict', 'Closing a scope by incompatible equations',
            'r S[] A[] U[] V[]',
            ['[[P[]][P[r]][[x][S[x]][P[x]]:[P[A[x]]]]:[[y][S[y]]:[P[y]]]]',
             '[[W[]][W[V[r]]]:[W[r]]]',
             '[[x][S[x]]:[[[W[]][W[U[A[x]]]]:[W[r]]]:[[T[]][z]:[T[z]]]]]'],
            '[[x][S[x]][[W[]][W[U[x]]]:[W[r]]]:[[W[]][W[V[x]]]:[W[r]]]]',
            '[[x][S[x]]:[[[W[]][W[U[A[x]]]]:[W[r]]]:[[T[]][z]:[T[z]]]]]')

    example(169, 'narrow_input', 'Recovering inputs by conditional rewriting',
            'R[][] U[] F[][] H[][]',
            ['[[a][b][R[a][b]]:[x][U[x]][[W[]][W[F[a][x]]]:[W[b]]]]',
             '[[a][b][x][U[x]][[W[]][W[F[a][x]]]:[W[b]]]:[R[a][b]]]',
             '[[x][y][U[x]][U[y]]:[U[H[x][y]]]]',
             '[[a][x][y][U[x]][U[y]]:[[W[]][W[F[F[a][x]][y]]]:[W[F[a][H[x][y]]]]]]'],
            '[[a][b][c][R[a][b]][R[b][c]]:[R[a][c]]]',
            '[[a][x][y][U[x]][U[y]]:[[W[]][W[F[F[a][x]][y]]]:[W[F[a][H[x][y]]]]]]')

    example(170, 'witness_transfer', 'Transporting conditions on shared witnesses',
            'P[] V[] F[] G[]',
            ['[[a][P[a]]:[w][V[w]][[T[]][T[a]]:[T[F[w]]]]]',
             '[[x][V[x]]:[[T[]][T[G[x]]]:[T[F[x]]]]]'],
            '[[a][P[a]]:[w][V[w]][[T[]][T[a]]:[T[G[w]]]]]',
            '[[x][V[x]]:[[T[]][T[G[x]]]:[T[F[x]]]]]')

    example(171, 'scope_completion', 'Completing a scope by operator matching',
            '', [],
            '[[A[]][B[]][u][[k]:[[A[k]]:[B[k]]]][A[u]]:[B[u]]]',
            '[A[u]]')

    example(172, 'schema_completion', 'Retaining constraints in a predicate argument',
            'c D[] f[]',
            ['[[P[]][P[c]][[j][D[j]][P[j]]:[P[f[j]]]]:[[x][D[x]]:[P[x]]]]'],
            '[[A[]][B[]][k][D[k]][A[k]][A[c]][B[c]][[t][D[t]][A[t]]:[A[f[t]]]][[t][D[t]][A[t]][B[t]]:[B[f[t]]]]:[B[k]]]',
            '[B[c]]')

    example(173, 'context_pair', 'Pairing rewrites across shared contexts',
            'Q[][] R[][] U[] F[][] T[]',
            ['[[a][b][Q[a][b]]:[x][U[x]][[W[]][W[F[a][x]]]:[W[b]]]]',
             '[[a][b][x][U[x]][[W[]][W[F[a][x]]]:[W[b]]]:[R[a][b]]]',
             '[[a][x][U[x]]:[[W[]][W[F[T[a]][x]]]:[W[T[F[a][x]]]]]]'],
            '[[a][b][Q[a][b]]:[R[T[a]][T[b]]]]',
            '[[a][x][U[x]]:[[W[]][W[F[T[a]][x]]]:[W[T[F[a][x]]]]]]')

    example(174, 'meeting_reductions', 'Meeting by reductions on both sides',
            'D[] L[] R[] H[] K[]',
            ['[[x][D[x]]:[[W[]][W[L[x]]]:[W[K[x]]]]]',
             '[[x][D[x]]:[[W[]][W[R[x]]]:[W[K[x]]]]]'],
            '[[x][D[x]]:[[W[]][W[H[L[x]]]]:[W[H[R[x]]]]]]',
            '[[x][D[x]]:[[W[]][W[R[x]]]:[W[K[x]]]]]')

    example(175, 'inverse_input', 'Backward matching through an intermediate equality',
            'Q[][] R[][] U[] F[][] T[][]',
            ['[[a][b][Q[a][b]]:[x][U[x]][[W[]][W[F[a][x]]]:[W[b]]]]',
             '[[a][b][x][U[x]][[W[]][W[F[a][x]]]:[W[b]]]:[R[a][b]]]',
             '[[a][c][x][U[x]]:[[W[]][W[F[T[a][c]][x]]]:[W[T[F[a][x]][c]]]]]',
             '[[a][b][c][[W[]][W[T[a][c]]]:[W[T[b][c]]]]:[[W[]][W[a]]:[W[b]]]]'],
            '[[a][b][c][Q[T[a][c]][T[b][c]]]:[R[a][b]]]',
            '[[a][b][c][[W[]][W[T[a][c]]]:[W[T[b][c]]]]:[[W[]][W[a]]:[W[b]]]]')

    example(176, 'finite_responses', 'Nested alternatives under a shared conclusion',
            'A[] B[] C[] D[] E[] T[]',
            ['[[x][A[x]]:[[R[]][u][[B[x]]:[R[u]]][[C[x]]:[R[u]]]:[R[u]]]]',
             '[[x][B[x]]:[[R[]][u][[D[x]]:[R[u]]][[E[x]]:[R[u]]]:[R[u]]]]',
             '[[x][D[x]]:[T[x]]]', '[[x][E[x]]:[T[x]]]', '[[x][C[x]]:[T[x]]]'],
            '[[x][A[x]]:[T[x]]]',
            '[[x][E[x]]:[T[x]]]')

    example(177, 'operator_source', 'Sharing an operator across local obligations',
            'D[][] V[] W[]',
            ['[[a]:[R[]][D[a][R[]]]]',
             '[[a][R[]][D[a][R[]]][[x]:[V[x]]]:[R[a]]]',
             '[[a][R[]][D[a][R[]]][[x]:[V[x]]]:[W[a]]]'],
            '[[a][[x]:[V[x]]]:[R[]][R[a]][W[a]]]',
            '[[a]:[R[]][D[a][R[]]]]')

    example(178, 'universal_expansion', 'Activating a universally supplied definition',
            'A[] B[]', [],
            '[[t][A[t]][[x]:[D[x]]]:[B[t]]]',
            '[A[t]]', definition=('D[]', ('u',), '[A[u]]:[B[u]]'))

    example(179, 'scope_link', 'Matching rules through an intermediate scope',
            'Q[][] U[] R[]',
            ['[[a]:[[t][U[t]]:[Q[a][t]]]]',
             '[[P[][]][u][[x][U[x]]:[P[u][x]]]:[R[u]]]'],
            '[[v]:[R[v]]]',
            '[[P[][]][u][[x][U[x]]:[P[u][x]]]:[R[u]]]')

    example(180, 'nested_conversion', 'Conversion under successive binders',
            'K[][]', [],
            '[[a]:[[b][D[a][b]]:[K[a][b]]]]',
            '[D[a][b]]', definition=('D[][]', ('s','t'), 'K[s][t]'))

    example(181, 'join_equivalence', 'Joining arguments modulo proved equations',
            'P[][] Q[][] R[][] F[][]',
            ['[[a][b][c][d][P[a][b]][P[c][d]]:[Q[F[a][c]][F[b][d]]]]',
             '[[a][b][k][Q[F[a][k]][F[b][k]]]:[R[a][b]]]',
             '[[x][y]:[[W[]][W[F[x][y]]]:[W[F[y][x]]]]]'],
            '[[a][b][c][P[a][b]][P[b][c]]:[R[a][c]]]',
            '[[x][y]:[[W[]][W[F[x][y]]]:[W[F[y][x]]]]]')

    example(182, 'split_witness', 'Case analysis on a fresh witness',
            'U[] S[] A[] b c',
            ['[[x][U[x]]:[w][S[w]][[W[]][W[A[w]]]:[W[x]]]]',
             '[[w][S[w]]:[[R[]][u][[[W[]][W[w]]:[W[b]]]:[R[u]]][[[W[]][W[w]]:[W[c]]]:[R[u]]]:[R[u]]]]'],
            '[[x][U[x]]:[[R[]][u][[[W[]][W[x]]:[W[A[b]]]]:[R[u]]][[[W[]][W[x]]:[W[A[c]]]]:[R[u]]]:[R[u]]]]',
            '[[w][S[w]]:[[R[]][u][[[W[]][W[w]]:[W[b]]]:[R[u]]][[[W[]][W[w]]:[W[c]]]:[R[u]]]:[R[u]]]]')

    example(183, 'prerequisite_lift', 'Strengthening by a quantified prerequisite',
            'r D[] A[] B[][]',
            ['[[P[]][P[r]][[s][D[s]][P[s]]:[P[A[s]]]]:[[t][D[t]]:[P[t]]]]',
             '[[u][D[u]][B[u][r]]:[[W[]][W[u]]:[W[r]]]]',
             '[[v][D[v]]:[B[v][v]]]',
             '[[x][y][D[x]][D[y]][B[y][A[x]]]:[[R[]][z][[B[y][x]]:[R[z]]][[[W[]][W[y]]:[W[A[x]]]]:[R[z]]]:[R[z]]]]'],
            '[[F[]][F[r]][[x][D[x]][[y][D[y]][B[y][x]]:[F[y]]]:[F[A[x]]]]:[[u][D[u]]:[F[u]]]]',
            '[[x][y][D[x]][D[y]][B[y][A[x]]]:[[R[]][z][[B[y][x]]:[R[z]]][[[W[]][W[y]]:[W[A[x]]]]:[R[z]]]:[R[z]]]]')

    example(184, 'equation_feedback', 'Feeding derived equations into conditional rules',
            'R[] G[] K[]',
            ['[[a][R[a]]:[y][[W[]][W[G[y]]]:[W[a]]]]',
             '[[x][b][[W[]][W[G[x]]]:[W[b]]]:[[W[]][W[K[b]]]:[W[x]]]]'],
            '[[a][R[a]]:[[W[]][W[G[K[a]]]]:[W[a]]]]',
            '[[x][b][[W[]][W[G[x]]]:[W[b]]]:[[W[]][W[K[b]]]:[W[x]]]]')

    example(185, 'defined_application', 'Applying a rule through a definition',
            'V[][] O[]',
            ['[[P[]][w][P[w]][[u][P[u]]:[[W[]][W[u]]:[W[w]]]]:[[W[]][W[O[P[]]]]:[W[w]]]]',
             '[[x][a][b][V[x][a]][V[x][b]]:[[W[]][W[a]]:[W[b]]]]'],
            '[[x][y][V[x][y]]:[[W[]][W[J[x]]]:[W[y]]]]',
            '[[P[]][w][P[w]][[u][P[u]]:[[W[]][W[u]]:[W[w]]]]:[[W[]][W[O[P[]]]]:[W[w]]]]', definition=('J[]', ('x',), 'O[V[x][]]'))

    example(186, 'identified_output', 'Identifying witnesses by equality',
            'U[] R[][] F[]',
            ['[[a][U[a]]:[w][R[a][w]]]',
             '[[a][w][R[a][w]]:[[W[]][W[F[a]]]:[W[w]]]]'],
            '[[a][U[a]]:[R[a][F[a]]]]',
            '[[a][w][R[a][w]]:[[W[]][W[F[a]]]:[W[w]]]]')

    example(187, 'conditional_inputs', 'Discharging conditions of a matched rule',
            'O[][] U[] V[] P[] Q[] W[][]',
            ['[[x][y][[U[x]]:[V[y]]][[P[y]]:[Q[x]]]:[O[x][y]]]',
             '[[x][y][W[x][y]][U[x]]:[V[y]]]',
             '[[x][y][W[x][y]][P[y]]:[Q[x]]]'],
            '[[a][b][W[a][b]]:[O[a][b]]]',
            '[[x][y][W[x][y]][P[y]]:[Q[x]]]')


if __name__ == "__main__":
    html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
    with runtime(html) as engine:
        ada = engine.ada
        search = importlib.import_module("ada_search")
        examples()
    print("All v21 examples and negative controls passed.")
