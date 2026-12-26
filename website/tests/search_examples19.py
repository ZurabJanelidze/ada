"""Schematic v19 strategy examples.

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
    example(64, 'lifted', 'Guarded predicate abstraction', 'T[] R[] Q[][] F[] d',
            ['[[a][P[]][T[a]][P[d]][[x][R[x]][P[x]]:[P[F[x]]]]:[P[a]]]'],
            '[[m][T[m]][Q[d][d]][[z][R[z]][Q[z][z]]:[Q[F[z]][F[z]]]]:[Q[m][m]]]',
            '[[a][P[]][T[a]][P[d]][[x][R[x]][P[x]]:[P[F[x]]]]:[P[a]]]')

    example(65, 'continuation', 'Specializing conditional rules', 'A[] B[] C[] D[] F[][]',
            ['[[x][A[x]]:[[P[][]][u][v][[[B[x]]:[D[x]]]:[P[u][v]]][[C[x]]:[P[u][v]]]:[P[u][v]]]]',
             '[[x][[B[x]]:[D[x]]]:[F[x][x]]]', '[[x][C[x]]:[F[x][x]]]'],
            '[[s][A[s]]:[F[s][s]]]', '[[x][C[x]]:[F[x][x]]]')

    example(66, 'intermediate', 'Constructing witnesses from predicate arguments', 'H[] K[] L[][] F[][] U[] G[]',
            ['[[a][P[]][H[a]]:[K[F[a][P[]]]][[x][L[x][F[a][P[]]]]:[P[x]]]]',
             '[[s][K[s]][[x][L[x][s]]:[G[x]]]:[G[U[s]]]]'],
            '[[a][H[a]]:[:[b][G[b]]]]', '[[s][K[s]][[x][L[x][s]]:[G[x]]]:[G[U[s]]]]')

    example(67, 'intermediate', 'Specializing hypotheses with fresh witnesses', 'd H[] Q[][] K[] G[]',
            ['[H[d]]', '[[x][s][Q[x][s]]:[K[s]]]',
             '[[s][K[s]]:[:[v][H[v]][[Q[v][s]]:[G[s]]]]]'],
            '[[a]:[[[x]:[[H[x]]:[Q[x][a]]]]:[G[a]]]]',
            '[[s][K[s]]:[:[v][H[v]][[Q[v][s]]:[G[s]]]]]')

    example(68, 'compound', 'Conditional predicate abstraction', 'T[] R[] U[] F[] d',
            ['[[a][P[]][T[a]][P[d]][[x][T[x]][P[x]]:[P[F[x]]]]:[P[a]]]',
             '[U[d]]',
             '[[y][T[y]][U[y]]:[[P[]][u][[R[y]]:[P[u]]][[U[F[y]]]:[P[u]]]:[P[u]]]]',
             '[[y][R[y]]:[U[F[y]]]]'],
            '[[a][T[a]]:[U[a]]]', '[[y][R[y]]:[U[F[y]]]]')

    example(69, 'splitguard', 'Splitting on missing conditions', 'T[] A[] B[] C[] F[] G[]',
            ['[[x][T[x]][[A[x]]:[B[x]]]:[[H[]][H[F[x]]]:[H[G[x]]]]]',
             '[[x][T[x]][C[x]]:[[H[]][H[F[x]]]:[H[G[x]]]]]',
             '[[x][P[]][T[x]]:[[Z[]][u][[[P[x]]:[B[x]]]:[Z[u]]][[C[x]]:[Z[u]]]:[Z[u]]]]'],
            '[[a][T[a]]:[[H[]][H[F[a]]]:[H[G[a]]]]]',
            '[[x][P[]][T[x]]:[[Z[]][u][[[P[x]]:[B[x]]]:[Z[u]]][[C[x]]:[Z[u]]]:[Z[u]]]]')

    example(70, 'reactive', 'Local implication activation', 'C H[] A[][] G[] P[] B[]',
            ['[:[H[C]]]',
             '[[x][H[x]]:[[y][P[y]]:[A[x][y]]]]',
             '[[x][y]:[[A[x][y]]:[[B[y]]:[G[x]]]]]'],
            '[[a][P[a]][B[a]]:[G[C]]]', '[:[H[C]]]')

    example(71, 'lift_goal', 'Abstraction along a premise', 'H[] F[] Q[][]',
            ['[[x][L[]][H[x]][L[F[x]]]:[L[x]]]',
             '[[x][y][H[x]]:[Q[F[x]][y]]]'],
            '[[a][b][H[a]]:[Q[a][b]]]', '[[x][y][H[x]]:[Q[F[x]][y]]]')

    example(72, 'branch_guard', 'Activation in local cases', 'H[] P[] Q[] F[]',
            ['[[x][H[x]]:[[L[]][b][[P[x]]:[L[b]]][[Q[x]]:[L[b]]]:[L[b]]]]',
             '[[x][P[x]]:[F[x]]]', '[[x][Q[x]]:[F[x]]]'],
            '[[a][H[a]]:[F[a]]]', '[[x][P[x]]:[F[x]]]')

    example(73, 'projection', 'Applying a definition as a rule', 'P[] Q[][]', [],
            '[[a][b][H[a]][P[b]]:[Q[a][b]]]', '[P[b]]',
            definition=('H[]', ('x',), '[v][P[v]]:[Q[x][v]]'))

    example(74, 'repackage', 'Repackaging local witnesses', 'H[] A[][]', [],
            '[[a][H[a]][[x][H[x]]:[y][A[x][y]]]:[b][A[a][b]]]', '[H[a]]')

    example(75, 'mapped', 'Matching under renamed binders', 'H[] P[] Q[] T[][] A[][]',
            ['[[z][L[]][H[z]]:[w][T[z][w]][[x][L[x]]:[A[w][x]]]]'],
            '[[u][H[u]]:[b][T[u][b]][[x][[P[x]]:[Q[x]]]:[A[b][x]]]]',
            '[[z][L[]][H[z]]:[w][T[z][w]][[x][L[x]]:[A[w][x]]]]')

    example(76, 'auxiliary', 'Auxiliary term specialization', 'F[][] G[] H[] A[][]',
            ['[[x][R[]]:[H[F[x][R[]]]][[z][A[z][F[x][R[]]]]:[R[z]]]]',
             '[[w][u][G[u]][H[w]]:[A[u][w]]]'],
            '[[L[]][b][G[b]]:[L[b]]]', '[[w][u][G[u]][H[w]]:[A[u][w]]]')

    example(77, 'bridge_witness', 'Witness-bearing implications', 'H[] A[] B[] T[]',
            ['[[x][H[x]]:[B[x]]]'],
            '[[a][H[a]][A[a]][[:[u][A[u]][B[u]]]:[T[a]]]:[T[a]]]',
            '[[x][H[x]]:[B[x]]]')

    example(78, 'obstruction', 'Answering a challenge by an implication', 'P[] Q[] T[]',
            ['[[x][P[x]]:[Q[x]]]'],
            '[[[R[]][u][[[R[u]]:[T[u]]]:[T[u]]]:[R[u]]][:[a][P[a]]]:[:[b][P[b]][Q[b]]]]',
            '[[x][P[x]]:[Q[x]]]')

    example(79, 'identify', 'Identifying a provisional witness', 'A[][] F[] H[] T[]',
            ['[[P[]][:[u][H[u]]]:[:[w][P[w]][T[w]]]]',
             '[[w][a][T[w]][A[w][a]]:[[R[]][R[F[a]]]:[R[w]]]]'],
            '[[a][:[u][H[u]]]:[A[F[a]][a]]]',
            '[[w][a][T[w]][A[w][a]]:[[R[]][R[F[a]]]:[R[w]]]]')

    example(80, 'lift', 'Matching operators in premises', 'A[] B[] M[][] S[]',
            ['[[x][F[]][A[x]][[y][B[y]]:[M[F[y]][x]]]:[S[x]]]'],
            '[[a][Q[]][A[a]][[t][B[t]]:[M[Q[t]][a]]]:[S[a]]]', '[A[a]]')

    example(81, 'nested_supply', 'Nested witness propagation', 'A[] B[][] C[][] D[]',
            ['[[x][y][B[x][y]]:[C[x][y]]]', '[[x][y][C[x][y]]:[D[y]]]'],
            '[[a][b][A[a]][D[b]][[t][A[t]]:[v][B[t][v]]]:[z][C[a][z]][D[z]]]',
            '[[x][y][C[x][y]]:[D[y]]]', ('Witness selection',))

    example(82, 'facteq', 'Equality of complete statements', 'R[] S[]', [],
            '[[L[]][[x]:[[H[]][H[L[x]]]:[H[[t][R[t]]:[S[x]]]]]]'
            ':[[x][L[x]]:[[t][R[t]]:[S[x]]]][[x][[t][R[t]]:[S[x]]]:[L[x]]]]',
            '[[x]:[[H[]][H[L[x]]]:[H[[t][R[t]]:[S[x]]]]]]')

    example(83, 'supplied', 'Nested witness sources', 'A[] B[][] C[] D[] P[]',
            ['[[a][F[]][A[a]][[x][P[x]]:[y][B[x][y]]]:[z][C[z]][[u][P[u]]:[F[z]]]]',
             '[[v][C[v]]:[D[v]]]'],
            '[[a][L[]][A[a]][[x][P[x]]:[B[x][x]]]:[q][D[q]][[u][P[u]]:[L[q]]]]',
            '[A[a]]')

    example(84, 'retained', 'Strengthening by retained hypotheses', 'A[] R[] B[][]',
            ['[[x][A[x]]:[B[x][x]]]'],
            '[[[x][A[x]]:[R[x]]][[P[]][[t][A[t]]:[P[t]]]:[[u][R[u]]:[P[u]]]]'
            ':[[x][R[x]]:[w][B[x][w]]]]', '[[x][A[x]]:[B[x][x]]]')

    example(85, 'residual', 'Partial specialization of rules', 'A[] B[] D[]',
            ['[[F[]][x][[t][A[t]]:[B[F[t]]]][A[x]]:[D[F[x]]]]'],
            '[[L[]][[t][A[t]]:[B[L[t]]]]:[[x][A[x]]:[D[L[x]]]]]',
            '[[t][A[t]]:[B[L[t]]]]')

    example(86, 'circulate', 'Specialization after witness elimination', 'A[] B[][] C[][][] D[]',
            ['[[F[]][w][a][B[w][a]][[u][F[u]]:[C[w][a][u]]]:[D[a]]]'],
            '[[L[]][a][A[a]][[x][A[x]]:[w][B[w][x]][[u][L[u]]:[C[w][x][u]]]]:[D[a]]]',
            '[A[a]]')

    example(87, 'backfill', 'Binding through intermediate equations', 'A[] B[] C[] T[]',
            ['[[x][A[x]]:[B[T[x]]]]'],
            '[[X[]][Y[]][H[]][a][A[a]][C[a]]'
            '[[u][v][A[u]][B[v]]:[[P[]][P[X[u]]]:[P[H[v]]]]]'
            '[[u][C[u]]:[[P[]][P[H[T[u]]]]:[P[Y[u]]]]]:[[P[]][P[X[a]]]:[P[Y[a]]]]]',
            '[C[a]]')

    example(88, 'quant_source', 'Predicate abstraction for witness construction', 'A[] H[] X[][] Y[][] Q[][]',
            ['[[a][P[]][A[a]][[t][H[t]]:[P[t]]]:[P[a]]]',
             '[[t][H[t]]:[v][[u][X[u][t]]:[Y[u][v]]]]'],
            '[[a][G[][]][A[a]][[t][v][H[t]][[u][X[u][t]]:[Y[u][v]]]:[Q[t][G[t][v]]]]:[w][Q[a][w]]]',
            '[A[a]]')

    example(89, 'guarded_predicate', 'Predicate specialization under a guard', 'A[] B[][] K[] U[] T[] R[][] Q[]',
            ['[[a][A[a]]:[K[U[a]]][B[a][U[a]]]]',
             '[[x][k][R[x][k]]:[Q[x]]]',
             '[[k][P[]][K[k]][[x][R[x][k]]:[P[T[x]]]]:[[z][B[z][k]]:[P[z]]]]'],
            '[[a][A[a]]:[:[q][Q[q]][[F[]][F[a]]:[F[T[q]]]]]]', '[A[a]]')

    example(90, 'exposed', 'Local propagation after abstraction', 'A[] B[] D[] U[] R[][]',
            ['[[x][P[]][A[x]][[y][B[y]]:[P[y]]]:[P[x]]]',
             '[[x][y][B[x]][D[y]]:[R[x][U[y]]]]'],
            '[[a][L[]][A[a]][[t][B[t]]:[D[L[t]]]]:[R[a][U[L[a]]]]]', '[A[a]]')

    example(91, 'inputs', 'Schematic input recovery', 'A[] B[] K[] L[] P[][]',
            [f'[[F[]][G[]][a][A[a]][[x]:[{equation("F[x]","K[G[x]]")}]]'
             '[[y][A[y]]:[B[G[y]]]]:[[t]:[P[a][F[t]]]]]'],
            '[[u][A[u]][[z][A[z]]:[B[L[z]]]]:[[v]:[P[u][V[v]]]]]',
            '[[z][A[z]]:[B[L[z]]]]', definition=('V[]', ('x',), 'K[L[x]]'))

    example(92, 'premises', 'Propagation through dependent premises', 'R[][] S[][] T[] U[]', [],
            '[[a][R[a][a]][[x][R[x][a]]:[:[y][S[x][y]][T[y]]]]'
            '[[x][y][S[x][y]][T[y]]:[U[x]]]:[U[a]]]',
            '[[x][y][S[x][y]][T[y]]:[U[x]]]')

    example(93, 'premises', 'Local names for compound inputs', 'A[] B[] K[]',
            ['[[x][A[x]]:[B[x]]]'], '[[E[][]][A[K[E[][]]]]:[B[K[E[][]]]]]',
            '[[x][A[x]]:[B[x]]]')

    example(94, 'bound', 'Guarded operator specialization', 'R[] A[][] B[] Q[]',
            ['[[a][F[]][R[a]][[y][R[y]]:[B[F[y]]]]:[Q[F[a]]]]'],
            '[[u][k][R[u]][[y][R[y]]:[B[A[k][y]]]]:[Q[A[k][u]]]]',
            '[[y][R[y]]:[B[A[k][y]]]]')

    example(95, 'alternatives', 'Casewise conditional rewriting', 'H[] C[] F[] A[] J[] L',
            [f'[[x][H[x]]:[[Z[]][w][[:[u][C[u]][{equation("x", "F[u]")}]]:[Z[w]]]'
             '[[A[x]]:[Z[w]]]:[Z[w]]]]',
             f'[[u][C[u]]:[{equation("J[F[u]]", "L")}]]',
             f'[[x][A[x]]:[{equation("J[x]", "L")}]]'],
            f'[[v][H[v]]:[{equation("J[v]", "L")}]]',
            f'[[u][C[u]]:[{equation("J[F[u]]", "L")}]]')

    example(96, 'vacuous', 'Vacuous premise specialization', 'A[] P[] Z[] B[] R[]',
            ['[[F[]][x][A[x]][[y][P[y]]:[F[y]]][[y][Z[y]]:[B[y]]]:[R[F[x]]]]',
             '[[z]:[[Z[z]]:[[D[]][w]:[D[w]]]]]'],
            '[[H[]][a][A[a]][[v][P[v]]:[H[v]]]:[R[H[a]]]]',
            '[[z]:[[Z[z]]:[[D[]][w]:[D[w]]]]]')

    example(97, 'evolve', 'Chaining after predicate abstraction', 'B[] D[] A[] P[] F[] z',
            ['[[H[]][u][B[u]][H[z]][[v][A[v]][H[v]]:[H[F[v]]]]:[H[u]]]',
             '[[D[z]]:[P[z]]]', '[[v][D[F[v]]]:[D[v]]]',
             '[[v][A[v]][P[v]]:[P[F[v]]]]'],
            '[[x][B[x]][D[x]]:[P[x]]]', '[[v][D[F[v]]]:[D[v]]]')

    example(98, 'scab', 'Nested predicate decomposition', 'A[] T[] V[] B[] H[][] R[] K[][] D[]',
            ['[[x][A[x]]:[B[T[x]]]]',
             '[[t][x][K[t][x]]:[R[V[t]]]]',
             '[[P[]][x][A[x]][[t][K[t][x]]:[P[V[t]]]]:[[u][H[u][T[x]]]:[P[u]]]]',
             '[[z][B[z]][[u][H[u][z]]:[R[u]]]:[D[z]]]'],
            '[[x][A[x]]:[D[T[x]]]]', '[[t][x][K[t][x]]:[R[V[t]]]]')

    example(99, 'scab', 'Abstraction through intermediate rules', 'A[] R[][] B[] F[] G[]',
            ['[[P[]][x][A[x]][[u][A[u]][[v][R[v][u]]:[P[v]]]:[P[u]]]:[P[x]]]',
             f'[[u][A[u]][[v][R[v][u]]:[{equation("F[v]", "G[v]")}]]:[B[u]]]',
             f'[[u][B[u]]:[{equation("F[u]", "G[u]")}]]'],
            f'[[x][A[x]]:[{equation("F[x]", "G[x]")}]]',
            f'[[u][A[u]][[v][R[v][u]]:[{equation("F[v]", "G[v]")}]]:[B[u]]]')

    example(100, 'contextual', 'Operation inference from premises', 'L[] U[] G[][] H[] F[][]',
            ['[[a][x][H[a]][L[x]]:[L[F[a][x]]]]',
             '[[T[]][x][L[x]][[z][L[z]]:[L[T[z]]]][G[T[x]][x]]:[U[x]]]'],
            '[[a][x][H[a]][L[x]][G[F[a][x]][x]]:[U[x]]]', '[H[a]]')

    example(101, 'project', 'Demand-guided saturation', 'P[] U[] W[] R[][]',
            ['[[x][P[x]]:[R[U[x]][W[U[x]]]]]',
             '[[x][P[x]]:[R[W[U[x]]][W[x]]]]',
             '[[x][y][z][R[x][y]][R[y][z]]:[R[x][z]]]'],
            '[[t][P[t]]:[R[U[t]][W[t]]]]', '[P[t]]')

    example(102, 'parallel', 'Simultaneous operation inference', 'P[] U[] B[][] C[][] R[][] T[][]',
            ['[[x][y][U[x]][P[y]]:[R[B[y][x]][C[x][y]]]]',
             '[[F[]][G[]][x][P[x]][[u][U[u]]:[R[F[u]][G[u]]]]:[T[F[x]][G[x]]]]'],
            '[[x][y][P[x]][P[y]]:[T[B[y][x]][C[x][y]]]]', '[P[y]]')

    example(103, 'bounded', 'Equality-guarded decomposition', 'U[] R[][] A[] B[] K[]',
            ['[[P[]][a][U[a]][[u][B[u]]:[P[K[u]]]]:[[z][R[z][A[a]]]:[P[z]]]]'],
            f'[[a][x][U[a]][R[x][A[a]]]:[:[v][B[v]][{equation("K[v]", "x")}]]]', '[U[a]]')

    example(104, 'wflow', 'Chaining scoped witnesses', 'A[] F[] R[][] S[][] T[][]',
            ['[[x][A[x]]:[[y][R[y][F[x]]]:[:[z][S[z][y]]]]]',
             '[[p][q][S[p][q]]:[T[q][p]]]'],
            '[[x][y][A[x]][R[y][F[x]]]:[:[v][S[v][y]][T[y][v]]]]', '[A[x]]')

    example(105, 'layer', 'Scoped hypothesis transport', 'A[] F[] K[][] J[][] b',
            ['[[P[]][x][A[x]][P[b]][[u][A[u]][P[u]]:[P[F[u]]]]:[P[x]]]',
             '[[t][x][K[t][x]]:[K[t][F[x]]]]', '[[t][x][J[t][F[x]]]:[J[t][x]]]'],
            '[[x][Q[]][A[x]][[v][J[v][b]]:[K[v][b]]][[v][K[v][x]]:[Q[v]]]:[[u][J[u][x]]:[Q[u]]]]',
            '[[t][x][K[t][x]]:[K[t][F[x]]]]')

    example(106, 'rewrite', 'Conditional rewriting modulo equality', 'A[] B[] R[] D[] H[]',
            ['[[z][A[z]]:[B[z]]]',
             '[[z][B[z]]:[[W[]][W[R[D[z]]]]:[W[H[z]]]]]'],
            '[[x][y][A[x]][[V[]][V[y]]:[V[D[x]]]]:[[L[]][L[R[y]]]:[L[H[x]]]]]',
            '[[z][A[z]]:[B[z]]]')

    example(107, 'active', 'Matching equivalent arguments', 'U[] V[] C[]',
            ['[[t][U[t]][V[t]]:[C[t]]]'],
            '[[a][b][U[a]][V[b]][[P[]][P[a]]:[P[b]]]:[C[a]]]',
            '[[t][U[t]][V[t]]:[C[t]]]')

    example(108, 'uniform', 'Rewriting after abstraction', 'T[] R[] H[] D[] q',
            ['[[P[]][y][T[y]][P[q]][[x][T[x]][P[x]]:[P[D[x]]]]:[P[y]]]',
             '[[x][T[x]]:[[Z[]][Z[H[D[x]]]]:[Z[D[H[x]]]]]]',
             '[[x][R[x]]:[R[D[x]]]]', '[R[H[q]]]'],
            '[[a][T[a]]:[R[H[a]]]]', '[[x][R[x]]:[R[D[x]]]]')

    example(109, 'extract', 'Witnesses from equivalent terms', 'B[] H[] A[] V[] s c',
            ['[[P[]][x][A[x]][P[s]][[t][A[t]][P[t]]:[P[V[t]]]]:[P[x]]]',
             '[[L[]][L[H[s]]]:[L[B[c]]]]',
             '[[t][A[t]][:[u][[L[]][L[H[t]]]:[L[B[u]]]]]:[[L[]][L[H[V[t]]]]:[L[B[t]]]]]'],
            '[[x][A[x]]:[:[z][[L[]][L[H[x]]]:[L[B[z]]]]]]',
            '[[L[]][L[H[s]]]:[L[B[c]]]]')

    example(110, 'open_source', 'Opening relevant witness conclusions', 'A[] B[] D[] G[] K[][]',
            ['[[P[]][x][A[x]][[z][A[z]]:[P[z]]]:[P[x]]]',
             '[[t][A[t]]:[:[u][K[G[t]][u]]]]',
             '[[u][v][K[u][v]]:[D[u]]]'],
            '[[x][A[x]]:[D[G[x]]]]', '[[u][v][K[u][v]]:[D[u]]]')

    example(111, 'refine', 'Refining a conditional proof', 'B[] D[] A[] P[] F[] R[] Q[][] z',
            ['[[H[]][u][B[u]][H[z]][[v][A[v]][H[v]]:[H[F[v]]]]:[H[u]]]',
             '[[D[z]]:[P[z]]]',
             '[[v][A[v]][[t][R[t]]:[Q[t][F[v]]]]:[P[F[v]]]]',
             '[[v][t][A[v]][D[F[v]]][R[t]]:[Q[t][F[v]]]]'],
            '[[x][B[x]][D[x]]:[P[x]]]', '[[v][t][A[v]][D[F[v]]][R[t]]:[Q[t][F[v]]]]')


if __name__ == "__main__":
    html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
    with runtime(html) as engine:
        ada = engine.ada
        search = importlib.import_module("ada_search")
        examples()
    print("All v19 examples and negative controls passed.")
