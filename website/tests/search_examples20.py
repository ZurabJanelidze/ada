"""Schematic v20 strategy examples.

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
    example(112, 'slot_join','Witness joins with open inputs','Q[][] R[][][] T[][] S[][][] H[][]',[
        '[[a][b][Q[a][b]]:[:[u][R[a][u][b]]]]',
        '[[a][b][u][v][c][R[a][u][b]][R[b][v][c]]:[S[c][H[v][u]][a]]]',
        '[[a][b][u][S[b][u][a]]:[T[a][b]]]'],
        '[[a][b][c][Q[a][b]][Q[b][c]]:[T[a][c]]]',
        '[[a][b][u][v][c][R[a][u][b]][R[b][v][c]]:[S[c][H[v][u]][a]]]')

    example(113, 'scoped_join','Scope matching with shared witnesses','Q[] R[][] C[][] U[][] V[][] W[]',[
        '[[a][F[]][Q[a]][[x][R[x][a]]:[R[F[x]][a]]]:[u][C[u][a]][[x][R[x][a]]:[U[u][x]]]]',
        '[[u][x][U[u][x]]:[V[u][x]]]',
        '[[u][a][C[u][a]][[x][R[x][a]]:[V[u][x]]]:[W[a]]]'],
        '[[a][G[]][Q[a]][[x][R[x][a]]:[R[G[x]][a]]]:[W[a]]]',
        '[[u][x][U[u][x]]:[V[u][x]]]')

    example(114, 'synthesized_input','Operator synthesis from shared outputs','S[] R[][] K[] V[][]',[
        '[[P[]][v][S[v]][P[v]]:[S[K[P[]]]][P[K[P[]]]]]',
        '[[a][H[][]][F[]][S[a]][[x][R[x][a]]:[S[F[x]]][H[x][F[x]]]]:[V[a][H[][]]]]'],
        '[[a][P[][]][S[a]][[x][R[x][a]]:[v][S[v]][P[x][v]]]:[V[a][P[][]]]]',
        '[[P[]][v][S[v]][P[v]]:[S[K[P[]]]][P[K[P[]]]]]')

    example(115, 'concordance','Alignment through an intermediate equality','a b c F[] U[]',[
        '[[P[]][P[a]]:[P[F[b]]]]',
        '[U[b]]',
        '[[x][U[x]]:[[P[]][P[F[x]]]:[P[c]]]]'],
        '[[P[]][P[a]]:[P[c]]]',
        '[[x][U[x]]:[[P[]][P[F[x]]]:[P[c]]]]')

    example(116, 'output_strengthening','Strengthening existential outputs','Q[] T[] R[][] U[] V[]',[
        '[[a][Q[a]]:[:[x][T[x]][R[a][x]]]]',
        '[[P[]][:[x][T[x]][P[x]]]:[:[x][T[x]][P[x]][U[x]]]]',
        '[[x][a][R[a][x]][U[x]]:[V[a]]]'],
        '[[a][Q[a]]:[V[a]]]',
        '[[P[]][:[x][T[x]][P[x]]]:[:[x][T[x]][P[x]][U[x]]]]')

    example(117, 'scope_consequence','Nested scopes with local consequences','S[] R[][] Q[] V[] W[]',[
        '[[x][Q[x]]:[V[x]]]',
        '[[a][S[a]][[x][R[x][a]]:[V[x]]]:[W[a]]]'],
        '[[a][S[a]][[x][R[x][a]]:[Q[x]]]:[W[a]]]',
        '[[x][Q[x]]:[V[x]]]')

    example(118, 'coordinated_rows','Coordinating hidden inputs','R[][] K[][] T[][]',[
        '[[a][b][x][y][R[a][x]][R[b][y]]:[R[K[a][b]][T[x][y]]]]',
        '[[a][b][R[a][b]]:[R[b][a]]]',
        '[[a][b][c][R[a][b]][R[b][c]]:[R[a][c]]]'],
        '[[a][b][c][d][x][y][R[a][x]][R[b][y]][R[c][x]][R[d][y]]:[R[K[a][b]][K[c][d]]]]',
        '[[a][b][x][y][R[a][x]][R[b][y]]:[R[K[a][b]][T[x][y]]]]')

    example(119, 'diagonal_transfer','Transport from a repeated argument','S[] R[][] D[][]',[
        '[[a][S[a]]:[R[a][a]]]',
        '[[a][b][D[a][b]]:[[P[]][P[a]]:[P[b]]]]'],
        '[[a][b][D[a][b]][S[b]]:[R[a][b]]]',
        '[[a][b][D[a][b]]:[[P[]][P[a]]:[P[b]]]]')

    example(120, 'inferred_middle','Constructing a shared middle term','Q[] P[] R[][] F[] G[] T[]',[
        '[[a][Q[a]]:[R[F[a]][T[a]]]]',
        '[[a][P[a]]:[R[T[a]][G[a]]]]',
        '[[a][b][c][R[a][b]][R[b][c]]:[R[a][c]]]'],
        '[[x][Q[x]][P[x]]:[R[F[x]][G[x]]]]',
        '[[a][b][c][R[a][b]][R[b][c]]:[R[a][c]]]')

    example(121, 'guard_abstraction','Abstracting a nested condition','Q[] R[][] S[] T[][]',[
        '[[a][P[]][Q[a]]:[w][[z][R[z][w]]:[P[z]]]]',
        '[[w][x][[R[x][w]]:[S[x]]]:[T[w][x]]]'],
        '[[a][Q[a]]:[w][[x][R[x][a]]:[T[w][x]]]]',
        '[[w][x][[R[x][w]]:[S[x]]]:[T[w][x]]]')

    example(122, 'context_chain','Intermediate expressions from context','R[][] F[] G[] H[] Q[][] S[]',[
        '[[a][S[a]]:[Q[G[a]][H[F[a]]]]]',
        '[[x][y][R[x][y]]:[Q[H[x]][H[y]]]]',
        '[[x][y][z][Q[x][y]][Q[y][z]]:[Q[x][z]]]'],
        '[[a][b][S[a]][R[F[a]][b]]:[Q[G[a]][H[b]]]]',
        '[[a][S[a]]:[Q[G[a]][H[F[a]]]]]')

    example(123, 'projected_condition','Projecting a condition into successive rules','S[] V[][] H[][] C[][][]',[
        '[[a][y][S[a]][H[y][a]]:[x][V[x][a]][C[y][a][x]]]',
        '[[x][a][y][C[y][a][x]]:[H[y][a]]]',
        '[[a][P[]][S[a]]:[w][S[w]][[x][V[x][w]]:[P[x]]][[x][V[x][a]][P[x]]:[V[x][w]]]]',
        '[[a][P[][]][S[a]][[x][V[x][a]]:[y][P[x][y]]]:[b][S[b]][[y][V[y][b]]:[:[x][V[x][a]][P[x][y]]]][[y][:[x][V[x][a]][P[x][y]]]:[V[y][b]]]]'],
        '[[a][S[a]]:[b][S[b]][[y][V[y][b]]:[H[y][a]]][[y][H[y][a]]:[V[y][b]]]]',
        '[[x][a][y][C[y][a][x]]:[H[y][a]]]')

    example(124, 'evidence_join', 'Joining evidence through fresh witnesses', 'T[][] P[][][] Q[][] R[]',
            ['[[x][y][T[x][y]]:[:[z][P[z][x][y]]]]',
             '[[x][y][z][P[z][x][y]][R[y]]:[Q[y][x]]]'],
            f'[[a][b][c][T[a][b]][R[c]][{equation("b", "c")}]:[Q[c][a]]]',
            '[[x][y][z][P[z][x][y]][R[y]]:[Q[y][x]]]')

    example(125, 'pattern_abstraction','Abstraction over a structured argument','T[] P[] V[] Q[] B[]',
            ['[[u][T[u]]:[[F[]][F[V[P[u]]]]:[F[u]]]]',
             '[[a][H[]][[x][T[x]]:[[G[]][G[H[P[x]]]]:[G[Q[x]]]]]:[B[a]]]'],
            '[[c]:[B[c]]]',
            '[[u][T[u]]:[[F[]][F[V[P[u]]]]:[F[u]]]]')

    example(126, 'guard_construction','Constructing terms from guard consequences','T[][] P[] V[] Q[] W[] B[]',
            ['[[u][x][T[x][u]]:[T[P[x]][V[u]]]]',
             '[[x][u][T[x][V[u]]]:[T[Q[x]][W[V[u]]]]]',
             '[[a][H[]][[x][T[x][a]]:[T[H[x]][W[V[a]]]]]:[B[a]]]'],
            '[[c]:[B[c]]]',
            '[[x][u][T[x][V[u]]]:[T[Q[x]][W[V[u]]]]]')

    example(127, 'partner_terms','Extending a match to sibling terms','T[] P[][] I[] Q[] L[] R[]',
            ['[[u][T[u]]:[P[L[I[u]]][R[I[u]]]]]',
             '[[a][b][P[a][b]]:[Q[a]]]'],
            '[[x][[Q[L[I[x]]]]:[[H[]][v]:[H[v]]]]:[[T[x]]:[[H[]][v]:[H[v]]]]]',
            '[[u][T[u]]:[P[L[I[u]]][R[I[u]]]]]')

    example(128, 'tracejoin',
        'Scoped case analysis with joint premises',
        'P[] Q[] R[] S[]',
        ['[[a][P[a]]:[R[a]]]', '[[a][Q[a]][S[a]]:[R[a]]]'],
        '[[a][[H[]][v][[P[a]]:[H[v]]][[:[S[a]][Q[a]]]:[H[v]]]:[H[v]]]:[R[a]]]',
        '[[a][P[a]]:[R[a]]]',
    )

    example(129, 'templatejoin',
        'Abstraction across rule boundaries',
        'B[] M[][] F[][] K[] L[][]',
        [
            '[[a][P[]][B[a]]:[y][[v][M[v][y]][B[a]]:[P[v]]][K[y]]]',
            '[[a][b][y][[v][M[v][y]][B[b]]:[F[a][v]]][K[y]][L[y][a]]:[[H[]][v]:[H[v]]]]',
            '[[a][b][y][M[a][b]][K[y]]:[L[y][a]]]',
        ],
        '[[b][a][B[b]][M[a][b]]:[[H[]][v]:[H[v]]]]',
        '[[a][P[]][B[a]]:[y][[v][M[v][y]][B[a]]:[P[v]]][K[y]]]',
    )

    example(130, 'exemplar',
        'Inferring operations from scoped conditions',
        'A[] B[] N[] T[]',
        [
            '[[z][F[]][[x][A[x]]:[B[F[x]]]][[x][y][[H[]][H[F[x]]]:[H[F[y]]]]:[[H[]][H[x]]:[H[y]]]]:[T[z]]]',
            '[[x][A[x]]:[B[N[x]]]]',
            '[[x][y][[H[]][H[N[x]]]:[H[N[y]]]]:[[H[]][H[x]]:[H[y]]]]',
        ],
        '[[t]:[T[t]]]',
        '[[x][y][[H[]][H[N[x]]]:[H[N[y]]]]:[[H[]][H[x]]:[H[y]]]]',
    )

    example(131, 'scoped_specialization',
        'Specialization under dependent assumptions',
        'K[] R[][] T[] U[] S[][]',
        ['[[a][Q[]][K[a]][[b][R[b][a]]:[Q[T[b]]]]:[[x][R[x][U[a]]]:[Q[x]]]]', '[[a][b][R[b][a]]:[S[b][T[b]]]]'],
        '[[a][K[a]]:[[x][R[x][U[a]]]:[y][R[y][a]][S[y][x]]]]',
        '[[a][b][R[b][a]]:[S[b][T[b]]]]',
    )

    example(132, 'joined_equations',
        'Connecting decompositions by equality',
        'K[] F[]',
        ['[[a][K[a]]:[:[y][[P[]][P[F[y]]]:[P[a]]]]]', '[[v]:[[P[]][P[F[F[v]]]]:[P[F[v]]]]]'],
        '[[z][K[z]]:[[Q[]][Q[F[z]]]:[Q[z]]]]',
        '[[a][K[a]]:[:[y][[P[]][P[F[y]]]:[P[a]]]]]',
    )

    example(133, 'lifted_presentation',
        'Abstraction over inputs and witnesses',
        'K[] D[][] E[][] Q[][][] U[] J[]',
        [
            '[[a][x][K[a]][D[x][a]]:[:[y][E[y][a]][Q[a][x][y]]]]',
            '[[a][P[][]][[x][D[x][a]]:[y][E[y][a]][P[x][y]]][[x][y][P[x][y]]:[U[x]]]:[J[a]]]',
            '[[a][x][y][Q[a][x][y]]:[U[x]]]',
        ],
        '[[b][K[b]]:[J[b]]]',
        '[[a][x][y][Q[a][x][y]]:[U[x]]]',
    )

    example(134, 'recovered_chain','Chaining after schematic input recovery','R[] A[] U[] S[]',
            ['[[P[]][Q[]][[t][S[t]]:[P[t]]][[t][P[t]]:[Q[t]]][[t][Q[t]]:[P[t]]]:[[x][U[x]]:[P[x]]]]',
             '[[x][S[x]]:[A[x]]]','[[x][A[x]]:[R[x]]]'],
            '[[a][A[a]]:[[z][U[z]]:[R[z]]]]','[[x][A[x]]:[R[x]]]')

    example(135, 'contested_goal','Implication closure under a local challenge','R[] A[] B[] F[]',
            ['[[x][[R[x]]:[F[x]]]:[B[x]]]','[[x][A[x]][B[x]]:[R[x]]]'],
            '[[z][A[z]][[P[]][[[P[z]]:[F[z]]]:[F[z]]]:[P[z]]]:[R[z]]]','[[x][A[x]][B[x]]:[R[x]]]')

    example(136, 'stream_witness','Joining consequences of opened witnesses','U[] V[][] W[] X[]',
            ['[[x][U[x]]:[y][V[x][y]][W[y]]]','[[a][b][V[a][b]][W[b]]:[X[a]]]'],
            '[[z][U[z]]:[X[z]]]','[[a][b][V[a][b]][W[b]]:[X[a]]]')

    example(137, 'premise_frame','Reactivating a rule after a conditional subproof','P[] H[][] R[] V[] B[]',
            ['[[t][P[t]][[u][H[u][t]]:[R[u]]]:[V[t]]]','[[u][t][P[t]][H[u][t]]:[B[u]]]','[[u][B[u]]:[R[u]]]'],
            '[[z][P[z]]:[V[z]]]','[[u][B[u]]:[R[u]]]')

    example(138, 'sibling_terms','Terms paired by enabled conclusions','P[] F[] G[] K[] H[][] C[]',
            ['[[x][P[x]]:[H[F[x]][G[x]]]]','[[x][y][H[x][y]][K[y]]:[C[x]]]','[[x][P[x]]:[K[G[x]]]]'],
            '[[z][P[z]][K[G[G[z]]]]:[C[F[z]]]]','[[x][P[x]]:[K[G[x]]]]')

    example(139, 'improve_witness','Strengthening a witness by predicate abstraction','U[] Q[] T[] B[]',
            ['[[P[]][:[a][U[a]][P[a]]]:[:[b][U[b]][P[b]][T[b]]]]','[[x][T[x]][Q[x]]:[B[x]]]'],
            '[[z][U[z]][Q[z]]:[:[b][U[b]][B[b]]]]','[[x][T[x]][Q[x]]:[B[x]]]')

    example(140, 'framed_predicate','Abstraction of a nested conclusion','S[] H[][] A[] B[] V[][]',
            ['[[a][P[]][S[a]][[u][B[u]]:[P[u]]]:[[u][H[u][a]]:[P[u]]]]',
             '[[x][y][B[x]][A[y]]:[V[x][y]]]'],
            '[[z][S[z]]:[[u][H[u][z]]:[[w][A[w]]:[V[u][w]]]]]','[[x][y][B[x]][A[y]]:[V[x][y]]]')

    example(141, 'composed_guard','Composing conditional witnesses','H[][] V[] K[][] R[]',
            ['[[a][[u][H[u][a]]:[w][K[u][w]]]:[R[a]]]'],
            '[[z][[x][H[x][z]]:[V[x]]][[x][V[x]]:[y][K[x][y]]]:[R[z]]]','[[a][[u][H[u][a]]:[w][K[u][w]]]:[R[a]]]')

    example(142, 'witness_arrangement','Exposing an output condition for matching','A[] U[] H[][] F[]',
            ['[[a][L[]][A[a]][[x][H[x][a]]:[U[L[x]]]]:[c][U[c]][[y][H[y][c]]:[:[x][H[x][a]][[P[]][P[y]]:[P[L[x]]]]]][[y][:[x][H[x][a]][[P[]][P[y]]:[P[L[x]]]]]:[H[y][c]]]]',
             '[[x][a][H[x][a]]:[U[F[x]]]]'],
            '[[z][A[z]]:[d][U[d]][[u][H[u][z]]:[H[F[u]][d]]][[v][H[v][d]]:[u][H[u][z]][[P[]][P[v]]:[P[F[u]]]]]]','[[x][a][H[x][a]]:[U[F[x]]]]')

    example(143, 'shared_output','Joining output rules through auxiliary equations','A[] B[][] H[][] U[] Q[] R[] S[] V[] W[][] F[] G[]',
            ['[[a][A[a]]:[:[x][B[a][x]]]]','[[a][x][B[a][x]]:[c][U[c]][[t][H[t][c]]:[u][W[t][u]]]]',
             '[[c][U[c]]:[Q[c]]]','[[c][U[c]][[t][H[t][c]]:[V[F[t]]]]:[R[c]]]','[[c][R[c]]:[S[c]]]',
             '[[t][u][W[t][u]]:[V[G[t]]]]','[[t][u][W[t][u]]:[[P[]][P[G[t]]]:[P[F[t]]]]]'],
            '[[z][A[z]]:[d][Q[d]][S[d]]]','[[t][u][W[t][u]]:[V[G[t]]]]')

    example(144, 'local_alternatives','Case splitting with local term activation','P[] H[] U[] V[]',
            ['[[x][P[x]]:[[R[]][w][[H[x]]:[R[w]]][[U[x]]:[R[w]]]:[R[w]]]]',
             '[[y][H[y]]:[V[y]]]','[[x][U[x]]:[V[x]]]'],
            '[[z][P[z]]:[V[z]]]','[[y][H[y]]:[V[y]]]')

    example(145, 'general_case_rule','Generalizing a dependency before case analysis','U[] A[] Q[][] V[][]',
            ['[[P[]][a][U[a]][[w][A[w]]:[P[w]]]:[P[a]]]','[[w][y][A[w]][Q[y][w]]:[V[y][w]]]'],
            '[[x][z][U[z]][Q[x][z]]:[V[x][z]]]','[[w][y][A[w]][Q[y][w]]:[V[y][w]]]')

    example(146, 'reusable_output','Holding a witness fixed across inputs','U[] K[][] H[][] R[][] J[][] V[] B[][]',
            ['[[c][U[c]][[z][K[z][c]]:[J[z][c]]]:[V[c]]]',
             '[[c][U[c]]:[[u][K[u][c]]:[:[x][R[x][c]][H[u][x]]]][[u][:[x][R[x][c]][H[u][x]]]:[K[u][c]]]]',
             '[[x][c][R[x][c]][[t][H[t][x]]:[K[t][c]]]:[B[x][c]]]',
             '[[z][x][c][B[x][c]][H[z][x]]:[J[z][c]]]'],
            '[[a][U[a]]:[V[a]]]','[[x][c][R[x][c]][[t][H[t][x]]:[K[t][c]]]:[B[x][c]]]')

    example(147, 'scatter','Term expansion by shared subexpressions','A[] B[] R[][] F[] G[]',
            ['[[x][A[x]]:[R[F[x]][G[x]]]]',
             '[[x][B[x]]:[R[G[x]][x]]]',
             '[[x][y][z][R[x][y]][R[y][z]]:[R[x][z]]]'],
            '[[z][A[z]][B[z]]:[R[F[z]][z]]]','[[x][B[x]]:[R[G[x]][x]]]')

    example(148, 'packbranches','Local equations and witnesses by cases','U[] V[] D[] K[] R[]',
            ['[[x][U[x]]:[R[D[x]]]]','[[x][V[x]]:[R[K[x]]]]'],
            '[[a][b][[T[]][c][[:[U[a]][[L[]][L[b]]:[L[D[a]]]]]:[T[c]]][[:[V[a]][[L[]][L[b]]:[L[K[a]]]]]:[T[c]]]:[T[c]]]:[R[b]]]',
            '[[x][U[x]]:[R[D[x]]]]')

    example(149, 'outputslots','Abstract a witness condition','C[] R[][] W[] S[] V[][][]',
            ['[[a][P[][]][[x][R[x][a]]:[z][W[z]][P[x][z]]][[x][z][P[x][z]]:[S[z]]]:[C[a]]]',
             '[[x][a][R[x][a]]:[z][W[z]][V[z][x][a]]]',
             '[[x][z][a][V[z][x][a]]:[S[z]]]'],
            '[[a]:[C[a]]]','[[x][z][a][V[z][x][a]]:[S[z]]]')

    example(150, 'guardtemplates','Complete operation templates from guard facts','G[][] I[] Q[][] C[] k',
            ['[[a][P[]][[x][y][[L[]][L[P[x]]]:[L[P[y]]]]:[Q[x][y]]]:[C[a]]]',
             '[[x][y][i][I[i]][[L[]][L[G[x][i]]]:[L[G[y][i]]]]:[Q[x][y]]]',
             '[I[k]]'],
            '[[a]:[C[a]]]','[I[k]]')

    example(151, 'parallelterms','Intermediate terms after joint abstraction','A[] H[][] Q[][] K[][] R[][] C[][] P[][]',
            ['[[F[]][G[]][x][A[x]][[u][A[u]]:[R[F[u]][G[u]]]]:[P[F[x]][G[x]]]]',
             '[[a][t][A[t]]:[[L[]][L[H[a][t]]]:[L[K[a][Q[a][t]]]]]]',
             '[[a][b][t][C[a][b]][A[t]]:[R[K[a][Q[a][t]]][K[a][Q[b][t]]]]]',
             '[[a][b][t][C[a][b]][A[t]]:[R[K[a][Q[b][t]]][K[b][Q[b][t]]]]]',
             '[[x][y][z][R[x][y]][R[y][z]]:[R[x][z]]]'],
            '[[a][b][x][A[x]][C[a][b]]:[P[H[a][x]][H[b][x]]]]','[[x][y][z][R[x][y]][R[y][z]]:[R[x][z]]]')

    example(152, 'argrecovery','Recover compound arguments for a witness','A[] B[][] C[] D[][] H[][] L[] R[][] T[] W[]',
            ['[[a][F[]][A[a]][[u][R[u][a]]:[W[F[u]]]]:[z][H[z][a]][[u][R[u][a]]:[[P[]][P[D[z][u]]]:[P[F[u]]]]]]',
             '[[u][a][R[u][C[a]]][A[a]]:[W[T[L[u]]]][R[u][C[a]]][[P[]][P[C[L[u]]]]:[P[u]]]]',
             '[[x][a][B[x][a]]:[R[C[x]][C[a]]][[P[]][P[L[C[x]]]]:[P[x]]]]',
             '[[a][A[a]]:[A[C[a]]]]'],
            '[[a][A[a]]:[z][H[z][C[a]]][[x][B[x][a]]:[[P[]][P[T[x]]]:[P[D[z][C[x]]]]]]]',
            '[[x][a][B[x][a]]:[R[C[x]][C[a]]][[P[]][P[L[C[x]]]]:[P[x]]]]')

    example(153, 'openproducer','Witness matching through intermediate facts','Q[][] D[][] B[] C[] R[][]',
            ['[[a][F[]][[x][Q[x][a]]:[D[F[x]][a]]][[y][D[y][a]]:[x][Q[x][a]][[P[]][P[F[x]]]:[P[y]]]]:[C[a]]]',
             '[[x][a][Q[x][a]]:[D[B[x]][a]]]',
             '[[y][a][D[y][a]]:[x][R[x][a]][[P[]][P[B[x]]]:[P[y]]]]',
             '[[x][a][R[x][a]]:[Q[x][a]]]'],
            '[[a]:[C[a]]]','[[x][a][R[x][a]]:[Q[x][a]]]')

    example(154, 'links','Chaining through alternative arguments','P[] T[] U[] V[] J[][]',
            ['[[x][P[x]]:[J[T[x]][U[x]]]]','[[x][P[x]]:[J[V[x]][U[x]]]]','[[x][y][z][J[x][z]][J[y][z]]:[J[x][y]]]'],
            '[[x][P[x]]:[J[T[x]][V[x]]]]','[[x][P[x]]:[J[V[x]][U[x]]]]')

    example(155, 'linkeq','Chaining with equation instances','F[] S[] V[] W[]',
            ['[[x][V[x]]:[[J[]][J[F[x]]]:[J[S[x]]]]]','[[x][V[x]]:[W[S[x]]]]'],
            '[[y][V[y]]:[W[F[y]]]]','[[x][V[x]]:[W[S[x]]]]')

    example(156, 'pivot_domain','Lifting paired conclusions into larger terms','J[][] S[] G[] D[] V[] T[]',
            ['[[x][V[x]]:[[Q[]][Q[D[x]]]:[Q[G[x]]]]]','[[x][V[x]]:[J[G[x]][S[x]]]]',
             '[[x][y][J[x][y]]:[J[T[x]][T[y]]]]'],
            '[[b][V[b]]:[J[T[D[b]]][T[S[b]]]]]','[[x][V[x]]:[J[G[x]][S[x]]]]')

    example(157, 'anchored_abstraction','Chaining under a shared abstraction','U[] V[] W[] B[] H[] e',
           ['[[Q[]][x][U[x]][Q[e]][[t][U[t]][Q[t]]:[Q[H[t]]]]:[Q[x]]]',
           '[V[B[e]]]','[[x][V[B[x]]]:[W[x]]]','[[x][U[x]][W[x]]:[V[B[H[x]]]]]'],
           '[[z][U[z]]:[V[B[z]]]]','[[x][V[B[x]]]:[W[x]]]')

    example(158, 'condition_abstraction','Abstracting premises with a conclusion','S[] A[] Q[] J[][]',
            ['[[P[]][y][A[y]][[x][A[x]][[t][J[t][x]]:[P[t]]]:[P[x]]]:[P[y]]]',
             '[[x][S[x]]:[A[x]]]','[[x][S[x]][[t][J[t][x]][S[t]]:[Q[t]]]:[Q[x]]]'],
            '[[a][S[a]]:[Q[a]]]','[[x][S[x]]:[A[x]]]')

    example(159, 'choose_guard','Choosing a test from related implications','U[] H[] T[]',
        ['[[x][P[]][[j][H[j]]:[U[j]]]:[[Q[]][v][[P[x]]:[Q[v]]][[[P[x]]:[[B[]][w]:[B[w]]]]:[Q[v]]]:[Q[v]]]]',
         '[[t][U[t]]:[[H[t]]:[T[t]]]]','[[t][U[t]][[H[t]]:[[B[]][w]:[B[w]]]]:[T[t]]]'],
        '[[z][[j][H[j]]:[U[j]]][U[z]]:[T[z]]]','[[t][U[t]]:[[H[t]]:[T[t]]]]')

    example(160, 'discharged_joins','Conditional closure inside residual premises','A[] B[] R[][] T[] U[] V[]',
        ['[[x][A[x]][[y][B[y]]:[R[x][y]]]:[T[x]]]','[[z][A[z]]:[[w][V[w]]:[R[z][w]]]]','[[s][B[s]]:[V[s]]]'],
        '[[s][A[s]][[t][B[t]]:[U[t]]][[t][U[t]]:[V[t]]]:[T[s]]]','[[z][A[z]]:[[w][V[w]]:[R[z][w]]]]')

    example(161, 'common_abstraction','Intersecting witness abstractions','A[] B[] R[][][] H[] Q[] L[]',
            ['[[z][P[][]][[x][A[x]]:[y][B[y]][P[x][y]]][[y][B[y]]:[x][A[x]][P[x][y]]]:[Q[z]]]',
             '[[x][A[x]]:[y][B[y]][[w][H[w]]:[R[w][x][y]]]]',
             '[[v][B[v]]:[u][A[u]][[t][H[t]]:[R[t][u][v]]]]'],
            '[[s][L[s]]:[Q[s]]]','[[v][B[v]]:[u][A[u]][[t][H[t]]:[R[t][u][v]]]]')

    example(162, 'witness_consequences','Consequences of terms built from witnesses','A[] R[][] U[][] B[] C[][] F[]',
            ['[[x][A[x]]:[:[z][R[z][x]]]]',
             '[[z][x][R[z][x]]:[U[F[z]][x]]]',
             '[[y][x][U[y][x]]:[B[y]]]',
             '[[z][x][R[z][x]]:[C[x][F[z]]]]'],
            '[[a][A[a]]:[:[v][B[v]][C[a][v]]]]','[[z][x][R[z][x]]:[C[x][F[z]]]]')

    example(163, 'witness_decomposition', 'Witnesses from conditional decompositions',
            'A[] C[][] B[] R[][] D[][] F[][] G[][]',
            ['[[a][A[a]]:[:[z][C[z][a]]]]',
             '[[z][a][C[z][a]]:[[L[]][L[F[z][D[a][z]]]]:[L[a]]]]',
             '[[x][y]:[B[D[x][y]]]]',
             '[[x][y][a][C[x][a]][B[y]]:[R[G[a][y]][F[x][y]]]]'],
            '[[a][A[a]]:[:[v][B[v]][R[G[a][v]][a]]]]',
            '[[z][a][C[z][a]]:[[L[]][L[F[z][D[a][z]]]]:[L[a]]]]')

    example(164, 'component_flow','Independent component scopes','U[] V[] W[] q',
            ['[V[q]]','[[t][U[t]]:[V[t]]]','[[t][V[t]]:[W[t]]]'],
            '[V[q]][[x][U[x]]:[W[x]]][[x][V[x]]:[W[x]]]',
            '[[t][U[t]]:[V[t]]]')


if __name__ == "__main__":
    html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
    with runtime(html) as engine:
        ada = engine.ada
        search = importlib.import_module("ada_search")
        examples()
    print("All v20 examples and negative controls passed.")
