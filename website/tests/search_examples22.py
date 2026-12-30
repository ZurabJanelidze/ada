"""Schematic v22 strategy examples.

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
    example(188, 'projected_rules', 'Joining evidence from projected rules',
            'D[] H[] T[][] R[][]',
            ['[[x][D[x]]:[H[x]][[y][H[y]]:[T[y][x]]]]',
             '[[x][y][T[x][y]][T[y][x]]:[R[x][y]]]'],
            '[[a][b][D[a]][D[b]]:[R[a][b]]]',
            '[[x][y][T[x][y]][T[y][x]]:[R[x][y]]]')

    example(189, 'completed_witness', 'Completing a witness with local conditions',
            'K[] M[][] S[][] C[][]',
            ['[[a][K[a]]:[b][M[a][b]]]',
             '[[u][v][w][M[u][v]][S[u][w]]:[C[v][w]]]'],
            '[[x][K[x]]:[y][M[x][y]][[z][S[x][z]]:[C[y][z]]]]',
            '[[u][v][w][M[u][v]][S[u][w]]:[C[v][w]]]')

    example(190, 'witness_branches', 'Filling witness conditions by cases',
            'A[] B[]',
            ['[[x][A[x]]:[[R[]][z][[B[x]]:[R[z]]][[:[y][A[y]][B[y]]]:[R[z]]]:[R[z]]]]'],
            '[[:[u][A[u]]]:[:[v][A[v]][B[v]]]]',
            '[[x][A[x]]:[[R[]][z][[B[x]]:[R[z]]][[:[y][A[y]][B[y]]]:[R[z]]]:[R[z]]]]')

    example(191, 'scoped_instances', 'Instantiating local rules under an abstraction',
            'U[] V[] R[][][] c f[]',
            ['[[Q[][]][x][y][U[x]][V[y]][[a][U[a]]:[Q[a][c]]][[a][b][U[a]][V[b]][Q[a][b]]:[Q[a][f[b]]]]:[Q[x][y]]]',
             '[[a][U[a]]:[R[a][c][a]]]',
             '[[a][b][w][U[a]][V[b]][R[a][b][w]]:[R[a][f[b]][w]]]'],
            '[[u][v][U[u]][V[v]]:[z][R[u][v][z]]]',
            '[[a][b][w][U[a]][V[b]][R[a][b][w]]:[R[a][f[b]][w]]]')

    example(192, 'scoped_split', 'Splitting a guard in an abstract premise',
            'A[] B[] C[] E[][] Z[][]',
            ['[[P[]][y][A[y]][[x][A[x]][[t][A[t]][E[t][x]]:[P[t]]]:[P[x]]]:[P[y]]]',
             '[[x][A[x]]:[[R[]][u][[B[x]]:[R[u]]][[C[x]]:[R[u]]]:[R[u]]]]',
             '[[x][B[x]]:[:[z][Z[x][z]]]]',
             '[[x][C[x]]:[t][A[t]][E[t][x]]]',
             '[[x][t][E[t][x]][:[z][Z[t][z]]]:[:[w][Z[x][w]]]]'],
            '[[a][A[a]]:[b][Z[a][b]]]',
            '[[x][C[x]]:[t][A[t]][E[t][x]]]')

    example(193, 'alternative_expansion', 'Alternatives under a definition',
            'A[] B[] F[]',
            ['[[u][A[u]]:[B[F[u]]]]', '[[v][B[v]]:[A[F[v]]]]'],
            '[[x][D[x]]:[D[F[x]]]]',
            '[[v][B[v]]:[A[F[v]]]]',
            definition=('D[]', ('t',), '[R[]][z][[A[t]]:[R[z]]][[B[t]]:[R[z]]]:[R[z]]'))

    example(194, 'mixed_arguments', 'Interchanging arguments to supply a shared input',
            'U[][] R[][] S[][] T[][] F[][] G[][]',
            ['[[x][y][z][R[x][y]][S[y][z]]:[T[x][z]]]',
             '[[x][y][z][U[x][y]]:[R[F[x][z]][F[y][z]]]]',
             '[[x][y][z][U[x][y]]:[S[G[x][z]][G[y][z]]]]',
             '[[x][y]:[[W[]][W[F[x][y]]]:[W[G[y][x]]]]]'],
            '[[a][b][c][d][U[a][b]][U[c][d]]:[T[F[a][c]][F[b][d]]]]',
            '[[x][y]:[[W[]][W[F[x][y]]]:[W[G[y][x]]]]]')

    example(195, 'linked_witnesses', 'Linking fresh witnesses through a guarded rule',
            'U[] T[][] H[][] V[]',
            ['[[a][b][x][U[x]][[W[]][W[T[a][x]]]:[W[b]]]:[D[a][b]]]',
             '[[a][x][z][U[x]]:[[W[]][W[T[H[a][z]][x]]]:[W[H[T[a][x]][z]]]]]',
             '[[x][y][z][V[z]][[W[]][W[H[x][z]]]:[W[H[y][z]]]]:[[W[]][W[x]]:[W[y]]]]'],
            '[[a][b][z][V[z]][D[H[a][z]][H[b][z]]]:[D[a][b]]]',
            '[V[z]]',
            definition=('D[][]', ('s','t'), ':[w][U[w]][[W[]][W[T[s][w]]]:[W[t]]]'))

    example(196, 'cross_terms', 'Composing contexts on a shared argument',
            'A[][] B[][] C[][] F[][] U[] T[]',
            ['[[x][y][A[x][y]]:[B[U[x]][y]]]',
             '[[x][y][z][B[x][y]][T[z]]:[C[F[x][z]][F[y][z]]]]',
             '[[x][y][z][C[F[U[x]][z]][F[y][z]]]:[A[F[x][z]][F[y][z]]]]'],
            '[[a][b][c][A[a][b]][T[c]]:[A[F[a][c]][F[b][c]]]]',
            '[[x][y][A[x][y]]:[B[U[x]][y]]]')

    example(197,'separating_cases','Closing alternatives by incompatibility',
            'A[] B[] C[] D[] W[]',
            ['[[x][A[x]]:[[R[]][u][[B[x]]:[R[u]]][[C[x]]:[R[u]]]:[R[u]]]]',
             '[[x][C[x]]:[D[x]]]',
             '[[x][W[x]][D[x]]:[[R[]][u]:[R[u]]]]'],
            '[[a][A[a]][W[a]]:[B[a]]]',
            '[[x][C[x]]:[D[x]]]')

    example(198,'witness_context','Reusing contexts of fresh witnesses',
            'A[][] B[][] C[] F[][] T[] z',
            ['[[x][y][A[x][y]]:[u][C[u]][[P[]][P[F[u][x]]]:[P[y]]]]',
             '[[x][y][C[x]][T[z]]:[B[F[z][y]][F[x][y]]]]',
             '[[x][y][B[F[z][x]][y]]:[B[x][y]]]'],
            '[[a][b][A[a][b]][T[z]]:[B[a][b]]]',
            '[[x][y][B[F[z][x]][y]]:[B[x][y]]]')

    example(199, 'pending_guard', 'Case analysis on an unmet premise',
            'R[][] S[][] P[] Q[] T[] W[][]',
            ['[[x][y][R[x][y]][S[x][y]][P[x]]:[W[x][y]]]',
             '[[x][T[x]]:[[Z[]][u][[P[x]]:[Z[u]]][[Q[x]]:[Z[u]]]:[Z[u]]]]',
             '[[x][y][Q[x]][R[x][y]][S[x][y]]:[W[x][y]]]'],
            '[[a][b][R[a][b]][T[a]][S[a][b]]:[W[a][b]]]',
            '[T[a]]')

    example(200,'staged_consequences','Reusing intermediate conclusions across conjuncts',
            'A[][] B[][] C[][] D[] E[] T[]',
            ['[[x][y][A[x][y]]:[B[x][y]]]',
             '[[x][y][B[x][y]][T[x]]:[C[x][y]]]',
             '[[x][y][B[x][y]][D[y]]:[E[x]]]'],
            '[[a][b][A[a][b]]:[B[a][b]][[T[a]]:[C[a][b]]][[D[b]]:[E[a]]]]',
            '[[x][y][B[x][y]][T[x]]:[C[x][y]]]')

    example(201,'contour_applications','Redistributing arguments across a relation',
            'A[][] B[][] C[][] D[][] P[]',
            ['[[x][y][z][A[x][B[y][z]]]:[A[C[x][y]][z]]]',
             '[[x][y][P[x]][P[y]]:[A[x][B[y][D[x][y]]]]]',
             '[[x][y][A[C[x][y]][D[x][y]]]:[[F[]][F[C[x][y]]]:[F[D[x][y]]]]]'],
            '[[a][b][P[a]][P[b]]:[[F[]][F[C[a][b]]]:[F[D[a][b]]]]]',
            '[[x][y][z][A[x][B[y][z]]]:[A[C[x][y]][z]]]')

    example(202, 'parallel_rewriting', 'Parallel rewriting in a predicate instance',
            'A[] B[] H[][] J[] c S[] T[][]',
            ['[[P[]][P[c]][[i][A[i]][P[i]]:[P[S[i]]]]:[[i][A[i]]:[P[i]]]]',
             '[[x][B[x]]:[[F[]][F[H[x][c]]]:[F[x]]]]',
             '[[x][i][B[x]][A[i]]:[[F[]][F[H[x][S[i]]]]:[F[J[H[x][i]]]]]]',
             '[[x][y][T[x][y]]:[T[J[x]][J[y]]]]'],
            '[[a][b][n][B[a]][B[b]][A[n]][T[a][b]]:[T[H[a][n]][H[b][n]]]]',
            '[[x][y][T[x][y]]:[T[J[x]][J[y]]]]')

    example(203, 'equation_relay', 'Recovering rule inputs from local equations',
            'K[] P[] F[][] B[] T[]',
            ['[[u][x][K[x]][P[F[x][u]]]:[T[u]]]'],
            '[[a][b][D[a][b]][P[B[b]]]:[T[a]]]',
            '[P[B[b]]]',
            definition=('D[][]', ('s','t'), ':[w][K[w]][[W[]][W[F[w][s]]]:[W[B[t]]]]'))

    example(204, 'witness_images', 'Inferring witness images from conclusions',
            'U[] V[][] O[]',
            ['[[x][U[x]]:[y][V[x][y]]]',
             '[[P[]][w][P[w]][[u][P[u]]:[[W[]][W[u]]:[W[w]]]]:[[W[]][W[O[P[]]]]:[W[w]]]]',
             '[[x][a][b][V[x][a]][V[x][b]]:[[W[]][W[a]]:[W[b]]]]'],
            '[[x][U[x]]:[V[x][J[x]]]]',
            '[[x][a][b][V[x][a]][V[x][b]]:[[W[]][W[a]]:[W[b]]]]', definition=('J[]', ('x',), 'O[V[x][]]'))

    example(205, 'representation_inputs', 'Supplying inputs from a second presentation',
            'U[] V[] F[] G[] R[][]',
            ['[[x][U[x]]:[V[G[x]]][[W[]][W[x]]:[W[F[G[x]]]]]]',
             '[[u][V[u]]:[R[F[u]][u]]]'],
            '[[t][U[t]]:[R[t][G[t]]]]',
            '[[u][V[u]]:[R[F[u]][u]]]')

    example(206, 'witness_fragment', 'Obtaining a witness for part of an expansion',
            'F[] E[] D[] U[] G[] J[][] R[][]',
            ['[[s]:[[W[]][W[F[s]]]:[W[J[E[s]][s]]]]]',
             '[[d][D[d]]:[w][U[w]][[W[]][W[G[w]]]:[W[d]]]]',
             '[[a][b][x][U[x]][[W[]][W[J[G[x]][b]]]:[W[a]]]:[R[a][b]]]'],
            '[[t][D[E[t]]]:[R[F[t]][t]]]',
            '[D[E[t]]]')

    example(207,'refuted_instances','Refuting a ground instance by substitution',
            'a b c P[][] Q[] F[]',
            ['[[Y[]][Y[b]]:[Y[F[c]]]]','[Q[c]]',
             '[[x][Q[x]]:[[P[a][F[x]]]:[[H[]][y]:[H[y]]]]]'],
            '[[P[a][b]]:[[H[]][y]:[H[y]]]]',
            '[Q[c]]')

    example(208, 'test_predicate', 'Conditional tests as predicate arguments',
            'D[] T[] W[][] c d',
            ['[D[c]]', '[D[d]]',
             '[[T[d]]:[[R[]][u]:[R[u]]]]',
             '[[x][D[x]]:[[R[]][u][[T[x]]:[R[u]]][[[T[x]]:[[Y[]][v]:[Y[v]]]]:[R[u]]]:[R[u]]]]',
             '[[t][W[t][c]]:[T[t]]]'],
            '[[A[]][a][[P[]][:[y][D[y]][P[y]]]:[x][D[x]][P[x]][[b][D[b]][P[b]]:[W[x][b]]]][[[A[a]]:[[R[]][u]:[R[u]]]]:[[R[]][u]:[R[u]]]]:[A[a]]]',
            '[[t][W[t][c]]:[T[t]]]')

    example(209, 'contextual_outputs', 'Joining witnesses to local implications',
            'A[] B[][] E[][] f[] c',
            ['[[P[]][x][A[x]][P[c]][[t][A[t]][P[t]]:[P[f[t]]]]:[P[x]]]',
             '[B[c][c]]','[E[c][c]]',
             '[[x][A[x]]:[z][B[x][z]]]',
             '[[x][a][b][B[x][a]][B[x][b]]:[[F[]][F[a]]:[F[b]]]]',
             '[[x][z][B[x][z]]:[B[f[x]][z]]]',
             '[[x][z][E[x][z]]:[E[f[x]][z]]]'],
            '[[u][z][A[u]][B[u][z]]:[E[u][z]]]',
            '[[x][z][E[x][z]]:[E[f[x]][z]]]')

    example(210, 'consequent_cases', 'Resolving alternatives through local implications',
            'A[] P[] Q[] T[] W[]',
            ['[[x][A[x]]:[[Z[]][u][[P[x]]:[Z[u]]][[Q[x]]:[Z[u]]]:[Z[u]]]]',
             '[[x][P[x]]:[[T[x]]:[W[x]]]]',
             '[[x][Q[x]]:[[T[x]]:[W[x]]]]'],
            '[[a][A[a]]:[[T[a]]:[W[a]]]]',
            '[[x][Q[x]]:[[T[x]]:[W[x]]]]')

    example(211, 'source_alternatives', 'Deciding a condition on a fresh output',
            'A[] P[] Q[] D[] R[][] U[] V[]',
            ['[[x][A[x]]:[y][R[x][y]][D[y]]]',
             '[[y][D[y]]:[[Z[]][u][[P[y]]:[Z[u]]][[Q[y]]:[Z[u]]]:[Z[u]]]]',
             '[[x][y][R[x][y]][P[y]]:[U[x]]]',
             '[[x][y][R[x][y]][Q[y]]:[V[x]]]'],
            '[[a][A[a]]:[[Z[]][u][[U[a]]:[Z[u]]][[V[a]]:[Z[u]]]:[Z[u]]]]',
            '[[x][y][R[x][y]][Q[y]]:[V[x]]]')

    example(212,'recast_context','Recasting a predicate on equivalent arguments',
            'K[] P[] F[] G[]',
            ['[[x][K[x]]:[[H[]][H[F[x]]]:[H[G[x]]]]]',
             '[[x][K[x]][P[x]]:[P[G[x]]]]'],
            '[[a][K[a]]:[[D[a]]:[D[F[a]]]]]',
            '[[x][K[x]][P[x]]:[P[G[x]]]]',
            definition=('D[]', ('x',), 'P[x]'))

    example(213,'conditional_projection','Joining inputs across a conditional conclusion',
            'A[] B[] D[] U[][] V[][] O[]',
            ['[[x][A[x]]:[U[x][x]][[w][V[x][w]]:[D[w]]]]',
             '[[x][w][B[x]]:[[U[x][w]]:[V[x][w]]]]',
             '[[x][V[x][x]][[w][U[x][w]]:[D[w]]]:[O[x]]]'],
            '[[a][A[a]][B[a]]:[O[a]]]',
            '[[x][w][B[x]]:[[U[x][w]]:[V[x][w]]]]')

    example(214,'support_slots','Varying contexts along shared arguments',
            'A[][] B[][] C[][] D[] F[][]',
            ['[[x][y][z][A[x][y]][D[F[x][z]]]:[D[F[y][z]]]]',
             '[[x][y][z][A[x][y]][B[x][z]][D[F[y][z]]]:[C[y][z]]]'],
            '[[a][b][c][A[a][b]][B[a][c]][D[F[a][c]]]:[C[b][c]]]',
            '[[x][y][z][A[x][y]][D[F[x][z]]]:[D[F[y][z]]]]')

    example(215, 'context_correspondence', 'Joining facts across images of a local equality',
            'A[] B[] F[] P[] Q[]',
            ['[[x][A[x]]:[[W[]][W[F[P[x]]]]:[W[F[x]]]]]',
             '[[x][B[x]]:[[W[]][W[F[Q[x]]]]:[W[F[x]]]]]'],
            '[[a][b][A[a]][B[b]][[W[]][W[P[a]]]:[W[Q[b]]]]:[[W[]][W[F[a]]]:[W[F[b]]]]]',
            '[A[a]]')

    example(216, 'image_alternatives', 'Choosing alternatives by rewriting an image',
            'A[] F[] G[] H[] R[][] u v',
            ['[[x][A[x]]:[R[F[x]][G[H[x]]]]]',
             '[[x][A[x]]:[[P[]][t][[[W[]][W[H[x]]]:[W[u]]]:[P[t]]][[[W[]][W[H[x]]]:[W[v]]]:[P[t]]]:[P[t]]]]'],
            '[[a][A[a]]:[[P[]][t][[R[F[a]][G[u]]]:[P[t]]][[R[F[a]][G[v]]]:[P[t]]]:[P[t]]]]',
            '[[x][A[x]]:[R[F[x]][G[H[x]]]]]')

    example(217,'witness_repair','Comparing certificates using fresh witnesses',
            'A[][] J[] H[] K[] C[][][] T[][]',
            ['[[y][J[y]]:[[R[]][w][[H[y]]:[R[w]]][[K[y]]:[R[w]]]:[R[w]]]]',
             '[[y][z][A[y][z]]:[u][[F[]][F[T[u][y]]]:[F[z]]]]',
             '[[x][y][z][H[y]][[F[]][F[T[x][y]]]:[F[z]]]:[C[x][y][z]]]',
             '[[x][y][z][K[y]][C[x][y][z]]:[[F[]][F[T[x][y]]]:[F[z]]]]',
             '[[x][u][y][z][C[x][y][z]][C[u][y][z]]:[[F[]][F[x]]:[F[u]]]]'],
            '[[a][b][c][J[b]][A[b][c]][C[a][b][c]]:[[F[]][F[T[a][b]]]:[F[c]]]]',
            '[[y][z][A[y][z]]:[u][[F[]][F[T[u][y]]]:[F[z]]]]')

    example(218,'conditional_witness','Choosing witnesses under an intermediate condition',
            'A[] R[][] S[][] U[] V[] P[][]',
            ['[[x][A[x]]:[t][R[x][t]]]',
             '[[x][t][R[x][t]]:[[C[]][u][[U[t]]:[C[u]]][[V[t]]:[C[u]]]:[C[u]]]]',
             '[[x][t][R[x][t]]:[w][S[t][w]]]',
             '[[x][t][w][R[x][t]][U[t]][S[t][w]]:[P[x][w]]]',
             '[[x][t][R[x][t]][V[t]]:[P[x][x]]]'],
            '[[a][A[a]]:[b][P[a][b]]]',
            '[[x][t][R[x][t]]:[w][S[t][w]]]')

    example(219, 'successive_witnesses', 'Opening successive witnesses after substitution',
            'M[] S[][] F[][] H[][] U[][]',
            ['[[x][y][S[x][y]]:[z][M[z]][[P[]][P[F[x][z]]]:[P[y]]]]',
             '[[x][y][z][U[x][y]][S[x][F[y][z]]]:[S[x][z]]]',
             '[[x][y][z]:[[P[]][P[F[H[x][y]][z]]]:[P[F[y][F[x][z]]]]]]',
             '[[x][y][z][M[z]][[P[]][P[F[x][z]]]:[P[y]]]:[S[x][y]]]'],
            '[[a][b][n][U[a][b]][S[b][n]][S[a][n]]:[S[H[a][b]][n]]]',
            '[[x][y][z][U[x][y]][S[x][F[y][z]]]:[S[x][z]]]')

    example(220, 'input_expansion', 'Expanding an input before matching a conclusion',
            'Q[][] M[][] P[] V[] F[]',
            ['[[u][P[u]]:[[H[]][H[F[u]]]:[H[u]]]]',
             '[[x][y][z][M[x][y]][V[y]][P[z]]:[Q[x][F[z]]]]'],
            '[[a][b][c][M[a][b]][P[c]][V[b]]:[Q[a][c]]]',
            '[[u][P[u]]:[[H[]][H[F[u]]]:[H[u]]]]')

    example(221, 'subterm_closure', 'Closing relations over active subterms',
            'D[] F[] A[][] O[][]',
            ['[[x][D[x]]:[D[F[x]]][A[F[x]][x]]]',
             '[[x][y][z][A[x][y]][A[y][z]]:[A[x][z]]]',
             '[[x][y][A[x][y]]:[O[y][x]]]'],
            '[[x][D[x]]:[O[x][F[F[x]]]]]',
            '[[x][y][z][A[x][y]][A[y][z]]:[A[x][z]]]')

    example(222, 'reverse_reduction', 'Reversing a supported equation before reduction',
            'U[] V[] F[] G[] E[]',
            ['[[x][U[x]]:[[Q[]][Q[F[G[x]]]]:[Q[E[x]]]]]',
             '[[x][V[x]]:[[Q[]][Q[F[x]]]:[Q[x]]]]',
             '[[x][V[x]]:[V[G[x]]]]'],
            '[[a][U[a]][V[a]]:[[Q[]][Q[G[a]]]:[Q[E[a]]]]]',
            '[[x][U[x]]:[[Q[]][Q[F[G[x]]]]:[Q[E[x]]]]]')


if __name__ == "__main__":
    html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
    with runtime(html) as engine:
        ada = engine.ada
        search = importlib.import_module("ada_search")
        examples()
    print("All v22 examples and negative controls passed.")
