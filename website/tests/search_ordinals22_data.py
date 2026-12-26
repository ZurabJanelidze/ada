"""Public statements for the original Ordinals 3.69 training target.

The scopes contain Basic Logic, Basic Theory of Sets and Ordinals 3.1–3.68,
in publication order. Each checked result appears once, including named
definitions. All proof blocks and duplicate proof conclusions are omitted.
"""

TARGET = {
  "source": "Ordinals_v7.ada",
  "sha256": "5e02892ac2ae3a865e0efd4abfbef636a2513827ddae6dd3da9b64c3f7a2f874",
  "declaration": "Theorem (bounded separation) 3.69. For any a, P(), if a is a set, (for any x, if P(x) then M(x,a)) then (there exists b such that b is a set and (for any x, M(x,b) iff P(x))).",
  "scopes": [
    {
      "fixed": [
        "Atom[]"
      ],
      "witnesses": [],
      "definitionIndices": [],
      "definitions": [],
      "steps": [
        [
          "conclusion",
          "[[x]:[[F₀[]][F₀[x]]:[F₀[x]]]]"
        ],
        [
          "conclusion",
          "[[x][y][[F₀[]][F₀[x]]:[F₀[y]]]:[[F₀[]][F₀[y]]:[F₀[x]]]]"
        ],
        [
          "conclusion",
          "[[x][y][z][[F₀[]][F₀[x]]:[F₀[y]]][[F₀[]][F₀[y]]:[F₀[z]]]:[[F₀[]][F₀[x]]:[F₀[z]]]]"
        ],
        [
          "conclusion",
          "[[x][y][F[]][[F₀[]][F₀[x]]:[F₀[y]]][F[x]]:[F[y]]]"
        ],
        [
          "conclusion",
          "[[x][y][z][X[]][Y[]][Z[]][[X[x]]:[Z[z]]][[Y[y]]:[Z[z]]]:[[[R₀[]][u₀][[X[x]]:[R₀[u₀]]][[Y[y]]:[R₀[u₀]]]:[R₀[u₀]]]:[Z[z]]]]"
        ],
        [
          "conclusion",
          "[[x][y][z][X[]][Y[]][Z[]][[R₀[]][u₀][[X[x]]:[R₀[u₀]]][[Y[y]]:[R₀[u₀]]]:[R₀[u₀]]][[X[x]]:[Z[z]]][[Y[y]]:[Z[z]]]:[Z[z]]]"
        ],
        [
          "conclusion",
          "[[x][y][z][X[]][Y[]][Z[]][[[R₀[]][u₀][[X[x]]:[R₀[u₀]]][[Y[y]]:[R₀[u₀]]]:[R₀[u₀]]]:[Z[z]]]:[[X[x]]:[Z[z]]][[Y[y]]:[Z[z]]]]"
        ],
        [
          "conclusion",
          "[[x][y][z][X[]][Y[]][Z[]][[R₁[]][u₁][[[R₀[]][u₀][[X[x]]:[R₀[u₀]]][[Y[y]]:[R₀[u₀]]]:[R₀[u₀]]]:[R₁[u₁]]][[Z[z]]:[R₁[u₁]]]:[R₁[u₁]]]:[[R₁[]][u₁][[X[x]]:[R₁[u₁]]][[[R₀[]][u₀][[Y[y]]:[R₀[u₀]]][[Z[z]]:[R₀[u₀]]]:[R₀[u₀]]]:[R₁[u₁]]]:[R₁[u₁]]]][[x][y][z][X[]][Y[]][Z[]][[R₁[]][u₁][[X[x]]:[R₁[u₁]]][[[R₀[]][u₀][[Y[y]]:[R₀[u₀]]][[Z[z]]:[R₀[u₀]]]:[R₀[u₀]]]:[R₁[u₁]]]:[R₁[u₁]]]:[[R₁[]][u₁][[[R₀[]][u₀][[X[x]]:[R₀[u₀]]][[Y[y]]:[R₀[u₀]]]:[R₀[u₀]]]:[R₁[u₁]]][[Z[z]]:[R₁[u₁]]]:[R₁[u₁]]]]"
        ],
        [
          "conclusion",
          "[[R₀[]][u₀][R₀[u₀]]:[R₀[u₀]]]"
        ],
        [
          "conclusion",
          "[[x][X[]][[R₀[]][u₀]:[R₀[u₀]]]:[X[x]]]"
        ],
        [
          "conclusion",
          "[[x][y][X[]][Y[]][[R₁[]][u₁][[[X[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]][[[Y[y]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]]:[R₁[u₁]]]:[[X[x]][Y[y]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[x][y][X[]][Y[]][[[R₀[]][u₀][[X[x]]:[R₀[u₀]]][[Y[y]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[X[x]]:[[R₀[]][u₀]:[R₀[u₀]]]][[Y[y]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[x][y][X[]][Y[]][[X[x]]:[[R₀[]][u₀]:[R₀[u₀]]]][[Y[y]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[R₀[]][u₀][[X[x]]:[R₀[u₀]]][[Y[y]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[x][X[]]:[[R₁[]][u₁][[[X[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]][[X[x]]:[R₁[u₁]]]:[R₁[u₁]]]]][[[x][X[]]:[[R₁[]][u₁][[[X[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]][[X[x]]:[R₁[u₁]]]:[R₁[u₁]]]]:[[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]]"
        ],
        [
          "conclusion",
          "[[x][X[]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[R₁[]][u₁][[[X[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]][[X[x]]:[R₁[u₁]]]:[R₁[u₁]]]]"
        ],
        [
          "conclusion",
          "[[x][X[]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][[[X[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X[x]]]"
        ],
        [
          "conclusion",
          "[[x][y][X[]][Y[]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][[X[x]][Y[y]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₁[]][u₁][[[X[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]][[[Y[y]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]]:[R₁[u₁]]]]"
        ],
        [
          "conclusion",
          "[[a][b][F[]][[F₀[]][F₀[a]]:[F₀[b]]]:[[F₀[]][F₀[F[a]]]:[F₀[F[b]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][X[]][[F₀[]][F₀[a]]:[F₀[b]]]:[[X[a]]:[X[b]]][[X[b]]:[X[a]]]]"
        ],
        [
          "conclusion",
          "[[a][X[]][[t][[F₀[]][F₀[t]]:[F₀[a]]]:[X[t]]]:[X[a]]][[a][X[]][X[a]]:[[t][[F₀[]][F₀[t]]:[F₀[a]]]:[X[t]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[t][[F₀[]][F₀[t]]:[F₀[a]]]:[[F₀[]][F₀[t]]:[F₀[b]]]][[t][[F₀[]][F₀[t]]:[F₀[b]]]:[[F₀[]][F₀[t]]:[F₀[a]]]]:[[F₀[]][F₀[a]]:[F₀[b]]]][[a][b][[F₀[]][F₀[a]]:[F₀[b]]]:[[t][[F₀[]][F₀[t]]:[F₀[a]]]:[[F₀[]][F₀[t]]:[F₀[b]]]][[t][[F₀[]][F₀[t]]:[F₀[b]]]:[[F₀[]][F₀[t]]:[F₀[a]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][V[]][[d][[R₀[]][u₀][[[F₀[]][F₀[d]]:[F₀[p]]]:[R₀[u₀]]][[[F₀[]][F₀[d]]:[F₀[q]]]:[R₀[u₀]]]:[R₀[u₀]]]:[V[d]]]:[V[p]][V[q]]][[p][q][V[]][V[p]][V[q]]:[[d][[R₀[]][u₀][[[F₀[]][F₀[d]]:[F₀[p]]]:[R₀[u₀]]][[[F₀[]][F₀[d]]:[F₀[q]]]:[R₀[u₀]]]:[R₀[u₀]]]:[V[d]]]]"
        ],
        [
          "conclusion",
          "[[x][y][X[]][Y[]][X[x]]:[[R₀[]][u₀][[X[x]]:[R₀[u₀]]][[Y[y]]:[R₀[u₀]]]:[R₀[u₀]]]]"
        ],
        [
          "conclusion",
          "[[x][y][X[]][Y[]][Y[y]]:[[R₀[]][u₀][[X[x]]:[R₀[u₀]]][[Y[y]]:[R₀[u₀]]]:[R₀[u₀]]]]"
        ],
        [
          "conclusion",
          "[[x][y][X[]][Y[]][[R₀[]][u₀][[X[x]]:[R₀[u₀]]][[Y[y]]:[R₀[u₀]]]:[R₀[u₀]]][[X[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[Y[y]]]"
        ],
        [
          "conclusion",
          "[[x][y][X[]][Y[]][[X[x]]:[Y[y]]]:[[[Y[y]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[X[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[x][y][z][X[]][Y[]][Z[]][X[x]][[R₀[]][u₀][[Y[y]]:[R₀[u₀]]][[Z[z]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀][[X[x]][Y[y]]:[R₀[u₀]]][[X[x]][Z[z]]:[R₀[u₀]]]:[R₀[u₀]]]][[x][y][z][X[]][Y[]][Z[]][[R₀[]][u₀][[X[x]][Y[y]]:[R₀[u₀]]][[X[x]][Z[z]]:[R₀[u₀]]]:[R₀[u₀]]]:[X[x]][[R₀[]][u₀][[Y[y]]:[R₀[u₀]]][[Z[z]]:[R₀[u₀]]]:[R₀[u₀]]]]"
        ],
        [
          "conclusion",
          "[[X[]][Y[]][Z[]][[t][X[t]]:[Y[t]]][[t][Y[t]]:[Z[t]]]:[[t][X[t]]:[Z[t]]]]"
        ],
        [
          "conclusion",
          "[[P[]][Q[]][R[]][[s][P[s]]:[Q[s]]][[s][Q[s]]:[P[s]]][[s][Q[s]]:[R[s]]][[s][R[s]]:[Q[s]]]:[[s][P[s]]:[R[s]]][[s][R[s]]:[P[s]]]]"
        ],
        [
          "conclusion",
          "[[X[]][Y[]][Z[]][[t][X[t]]:[Y[t]]][[t][X[t]]:[Z[t]]]:[[t][X[t]]:[Y[t]][Z[t]]]][[X[]][Y[]][Z[]][[t][X[t]]:[Y[t]][Z[t]]]:[[t][X[t]]:[Y[t]]][[t][X[t]]:[Z[t]]]]"
        ],
        [
          "conclusion",
          "[[X[]][Y[]][Z[]][[t][X[t]]:[Z[t]]][[t][Y[t]]:[Z[t]]]:[[t][[R₀[]][u₀][[X[t]]:[R₀[u₀]]][[Y[t]]:[R₀[u₀]]]:[R₀[u₀]]]:[Z[t]]]][[X[]][Y[]][Z[]][[t][[R₀[]][u₀][[X[t]]:[R₀[u₀]]][[Y[t]]:[R₀[u₀]]]:[R₀[u₀]]]:[Z[t]]]:[[t][X[t]]:[Z[t]]][[t][Y[t]]:[Z[t]]]]"
        ],
        [
          "conclusion",
          "[[a][X[]][X[a]]:[x][X[x]]]"
        ],
        [
          "conclusion",
          "[[a][X[]][X[a]]:[:[x][X[x]]]]"
        ],
        [
          "conclusion",
          "[[X[]][R[]][u][:[x][X[x]]][[t][X[t]]:[R[u]]]:[R[u]]]"
        ],
        [
          "conclusion",
          "[[X[]][Y[]][[t][X[t]]:[Y[t]]][:[x][X[x]]]:[:[y][Y[y]]]]"
        ],
        [
          "conclusion",
          "[[X[]][[:[x][X[x]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[t]:[[X[t]]:[[R₀[]][u₀]:[R₀[u₀]]]]]][[X[]][[t]:[[X[t]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[:[x][X[x]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][a]:[[[x]:[R[x]]]:[R[a]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[x]:[[R[x]]:[S[x]]]][[x]:[R[x]]]:[[x]:[S[x]]]]"
        ],
        [
          "conclusion",
          "[[R[]][a]:[[R[a]]:[:[x][R[x]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][:[x][R[x]]][[x]:[[R[x]]:[S[a]]]]:[S[a]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[x]:[[R[x]]:[S[x]]]][:[x][R[x]]]:[:[x][S[x]]]]"
        ],
        [
          "conclusion",
          "[[R[][]][a]:[[[x]:[:[y][R[x][y]]]]:[:[y][R[a][y]]]]]"
        ],
        [
          "conclusion",
          "[[R[][]][[x]:[[y]:[R[x][y]]]]:[[y]:[[x]:[R[x][y]]]]]"
        ],
        [
          "conclusion",
          "[[R[][]][:[y][[x]:[R[x][y]]]]:[[x]:[:[y][R[x][y]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[[F₁[]][F₁[a]]:[F₁[b]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[F₀[]][F₀[a]]:[F₀[b]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[x]:[[[[F₀[]][F₀[x]]:[F₀[x]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][R[a]][S[a]]:[R[a]][S[a]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a]:[[R[a]][S[a]]:[R[a]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a]:[[R[a]][S[a]]:[S[a]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][R[a]]:[[R₀[]][u₀][[R[a]]:[R₀[u₀]]][[S[a]]:[R₀[u₀]]]:[R₀[u₀]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][S[a]]:[[R₀[]][u₀][[R[a]]:[R₀[u₀]]][[S[a]]:[R₀[u₀]]]:[R₀[u₀]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][T[]][a][[R₀[]][u₀][[R[a]]:[R₀[u₀]]][[S[a]]:[R₀[u₀]]]:[R₀[u₀]]][[R[a]]:[T[a]]][[S[a]]:[T[a]]]:[T[a]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][[R[a]]:[S[a]]][R[a]]:[S[a]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][[R[a]]:[S[a]]][[S[a]]:[R[a]]][R[a]]:[S[a]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][[R[a]]:[S[a]]][[S[a]]:[R[a]]]:[[R[a]]:[S[a]]][[S[a]]:[R[a]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][[x]:[[R[x]]:[S[x]]][[S[x]]:[R[x]]]][S[a]]:[R[a]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][:[x][R[x]][S[x]]]:[:[x][R[x]]][:[x][S[x]]]]"
        ],
        [
          "conclusion",
          "[[R[]][a][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][[[R[a]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[R[a]]]"
        ],
        [
          "conclusion",
          "[[R[]][f[]][a]:[[[x]:[R[x]]]:[R[f[a]]]]]"
        ],
        [
          "conclusion",
          "[[R[]]:[[[:[x][R[x]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[x]:[[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]][[[x]:[[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[:[x][R[x]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][:[x][[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[[x]:[R[x]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][[[x]:[R[x]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[:[x][[R[x]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[[x]:[R[x]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[:[x][[R[x]]:[[R₁[]][u₁]:[R₁[u₁]]]]]][[:[x][[R[x]]:[[R₁[]][u₁]:[R₁[u₁]]]]]:[[[x]:[R[x]]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]]:[[[:[x][[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[x]:[[[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]][[[x]:[[[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[:[x][[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][[x]:[R[x]]]:[[:[x][[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[:[x][[R[x]]:[[R₁[]][u₁]:[R₁[u₁]]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[x]:[R[x]]]][[[x]:[R[x]]]:[[:[x][[R[x]]:[[R₁[]][u₁]:[R₁[u₁]]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][:[x][R[x]]]:[[[x]:[[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[R[]]:[[[[x]:[[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[:[x][R[x]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]][[[[:[x][R[x]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[x]:[[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][[[x]:[[R[x]]:[[R₁[]][u₁]:[R₁[u₁]]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[:[x][R[x]]]]"
        ],
        [
          "conclusion",
          "[[R[]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[[x]:[[R[x]]:[[R₁[]][u₁]:[R₁[u₁]]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[:[x][R[x]]]][[:[x][R[x]]]:[[[x]:[[R[x]]:[[R₁[]][u₁]:[R₁[u₁]]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[x]:[[R[x]]:[S[x]]]]:[[[x]:[R[x]]]:[[x]:[S[x]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[x]:[[R[x]]:[S[x]]]]:[[:[x][R[x]]]:[:[x][S[x]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[x]:[[R[x]]:[S[x]]][[S[x]]:[R[x]]]]:[[x]:[[R[x]]:[S[x]]]][[x]:[[S[x]]:[R[x]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[x]:[[R[x]]:[S[x]]][[S[x]]:[R[x]]]]:[[[x]:[R[x]]]:[[x]:[S[x]]]][[[x]:[S[x]]]:[[x]:[R[x]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[x]:[[R[x]]:[S[x]]][[S[x]]:[R[x]]]]:[[:[x][R[x]]]:[:[x][S[x]]]][[:[x][S[x]]]:[:[x][R[x]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a]:[[[:[x][R[x]]]:[S[a]]]:[[x]:[[R[x]]:[S[a]]]]][[[x]:[[R[x]]:[S[a]]]]:[[:[x][R[x]]]:[S[a]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a]:[[[R[a]]:[[x]:[S[x]]]]:[[x]:[[R[a]]:[S[x]]]]][[[x]:[[R[a]]:[S[x]]]]:[[R[a]]:[[x]:[S[x]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][:[x][[R[x]]:[S[a]]]]:[[[x]:[R[x]]]:[S[a]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][:[x][[R[a]]:[S[x]]]]:[[R[a]]:[:[x][S[x]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][:[x][[R[x]]:[S[x]]]]:[[[x]:[R[x]]]:[:[x][S[x]]]]]"
        ],
        [
          "conclusion",
          "[[R[][]][:[x][:[y][R[x][y]]]]:[:[y][:[x][R[x][y]]]]]"
        ],
        [
          "conclusion",
          "[[R[][]][[x]:[[y]:[R[x][y]]]]:[[x]:[R[x][x]]]]"
        ],
        [
          "conclusion",
          "[[R[][]][:[x][R[x][x]]]:[:[x][:[y][R[x][y]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][a]:[[[x]:[R[a]]]:[R[a]]][[R[a]]:[[x]:[R[a]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][a]:[[:[x][R[a]]]:[R[a]]][[R[a]]:[:[x][R[a]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[x]:[[R[x]]:[S[x]]]]:[[x]:[[[S[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[x]:[[R[x]]:[S[x]]]]:[[:[x][[S[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[:[x][[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[x]:[[R[x]]:[S[x]]]]:[[[x]:[[S[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[x]:[[R[x]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][T[]][[x]:[[R[x]]:[S[x]]]]:[[[x]:[[S[x]]:[T[x]]]]:[[x]:[[R[x]]:[T[x]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][T[]][[x]:[[R[x]]:[S[x]]]]:[[:[x][R[x]][T[x]]]:[:[x][S[x]][T[x]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][T[]][a][:[x][R[x]][S[x]]][[x]:[[R[x]]:[[S[x]]:[T[a]]]]]:[T[a]]]"
        ],
        [
          "conclusion",
          "[[R[][]]:[[[:[x][:[y][R[x][y]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[x]:[[y]:[[R[x][y]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]][[[x]:[[y]:[[R[x][y]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]:[[:[x][:[y][R[x][y]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[R[][]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[[x]:[[y]:[R[x][y]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[:[x][:[y][[R[x][y]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]][[:[x][:[y][[R[x][y]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]:[[[x]:[[y]:[R[x][y]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[R[][]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[[x]:[:[y][R[x][y]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[:[x][[y]:[[R[x][y]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]][[:[x][[y]:[[R[x][y]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]:[[[x]:[:[y][R[x][y]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[R[][]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[:[x][[y]:[R[x][y]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[x]:[:[y][[R[x][y]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]][[[x]:[:[y][[R[x][y]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]:[[:[x][[y]:[R[x][y]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]]:[[[x]:[R[x]][S[x]]]:[[x]:[R[x]]][[x]:[S[x]]]][[[x]:[R[x]]][[x]:[S[x]]]:[[x]:[R[x]][S[x]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[R₀[]][u₀][[[x]:[R[x]]]:[R₀[u₀]]][[[x]:[S[x]]]:[R₀[u₀]]]:[R₀[u₀]]]:[[x]:[[R₀[]][u₀][[R[x]]:[R₀[u₀]]][[S[x]]:[R₀[u₀]]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][R[a]][S[a]]:[:[x][R[x]][S[x]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][:[x][[R₀[]][u₀][[R[x]]:[R₀[u₀]]][[S[x]]:[R₀[u₀]]]:[R₀[u₀]]]]:[[R₀[]][u₀][[:[x][R[x]]]:[R₀[u₀]]][[:[x][S[x]]]:[R₀[u₀]]]:[R₀[u₀]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][[R₀[]][u₀][[:[x][R[x]]]:[R₀[u₀]]][[:[x][S[x]]]:[R₀[u₀]]]:[R₀[u₀]]]:[:[x][[R₀[]][u₀][[R[x]]:[R₀[u₀]]][[S[x]]:[R₀[u₀]]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]]:[[:[x][[R₀[]][u₀][[R[x]]:[R₀[u₀]]][[S[x]]:[R₀[u₀]]]:[R₀[u₀]]]]:[[R₀[]][u₀][[:[x][R[x]]]:[R₀[u₀]]][[:[x][S[x]]]:[R₀[u₀]]]:[R₀[u₀]]]][[[R₀[]][u₀][[:[x][R[x]]]:[R₀[u₀]]][[:[x][S[x]]]:[R₀[u₀]]]:[R₀[u₀]]]:[:[x][[R₀[]][u₀][[R[x]]:[R₀[u₀]]][[S[x]]:[R₀[u₀]]]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a]:[[[x]:[R[x]][S[a]]]:[[x]:[R[x]]][S[a]]][[[x]:[R[x]]][S[a]]:[[x]:[R[x]][S[a]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a]:[[:[x][R[x]][S[a]]]:[:[x][R[x]]][S[a]]][[:[x][R[x]]][S[a]]:[:[x][R[x]][S[a]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a]:[[:[x][[R₀[]][u₀][[R[x]]:[R₀[u₀]]][[S[a]]:[R₀[u₀]]]:[R₀[u₀]]]]:[[R₀[]][u₀][[:[x][R[x]]]:[R₀[u₀]]][[S[a]]:[R₀[u₀]]]:[R₀[u₀]]]][[[R₀[]][u₀][[:[x][R[x]]]:[R₀[u₀]]][[S[a]]:[R₀[u₀]]]:[R₀[u₀]]]:[:[x][[R₀[]][u₀][[R[x]]:[R₀[u₀]]][[S[a]]:[R₀[u₀]]]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][[R₀[]][u₀][[[x]:[R[x]]]:[R₀[u₀]]][[S[a]]:[R₀[u₀]]]:[R₀[u₀]]]:[[x]:[[R₀[]][u₀][[R[x]]:[R₀[u₀]]][[S[a]]:[R₀[u₀]]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][[x]:[[R₀[]][u₀][[R[x]]:[R₀[u₀]]][[S[a]]:[R₀[u₀]]]:[R₀[u₀]]]][[R₁[]][u₁][[[S[a]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]][[S[a]]:[R₁[u₁]]]:[R₁[u₁]]]:[[R₀[]][u₀][[[x]:[R[x]]]:[R₀[u₀]]][[S[a]]:[R₀[u₀]]]:[R₀[u₀]]]]"
        ],
        [
          "conclusion",
          "[[R[]][S[]][a][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[x]:[[R₁[]][u₁][[R[x]]:[R₁[u₁]]][[S[a]]:[R₁[u₁]]]:[R₁[u₁]]]]:[[R₁[]][u₁][[[x]:[R[x]]]:[R₁[u₁]]][[S[a]]:[R₁[u₁]]]:[R₁[u₁]]]][[[R₁[]][u₁][[[x]:[R[x]]]:[R₁[u₁]]][[S[a]]:[R₁[u₁]]]:[R₁[u₁]]]:[[x]:[[R₁[]][u₁][[R[x]]:[R₁[u₁]]][[S[a]]:[R₁[u₁]]]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[[F₀[]][F₀[a]]:[F₀[b]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[F₀[]][F₀[b]]:[F₀[a]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][c][[F₀[]][F₀[a]]:[F₀[b]]][[[F₁[]][F₁[a]]:[F₁[c]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[F₁[]][F₁[b]]:[F₁[c]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][c][[[F₁[]][F₁[a]]:[F₁[b]]]:[[R₀[]][u₀]:[R₀[u₀]]]][[F₀[]][F₀[b]]:[F₀[c]]]:[[[F₁[]][F₁[a]]:[F₁[c]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[f[]][a][b][[[F₀[]][F₀[f[a]]]:[F₀[f[b]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[F₀[]][F₀[a]]:[F₀[b]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][a][b][R[a]][[R[b]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[F₀[]][F₀[a]]:[F₀[b]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][a][b][[F₀[]][F₀[a]]:[F₀[b]]][[R[a]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R[b]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[f[][]][a][b][c][d][[F₀[]][F₀[a]]:[F₀[b]]][[F₀[]][F₀[c]]:[F₀[d]]]:[[F₀[]][F₀[f[a][c]]]:[F₀[f[b][d]]]]]"
        ],
        [
          "conclusion",
          "[[R[][]][a][b][c][d][[F₀[]][F₀[a]]:[F₀[b]]][[F₀[]][F₀[c]]:[F₀[d]]][R[a][c]]:[R[b][d]]]"
        ],
        [
          "conclusion",
          "[[a]:[:[x][[F₀[]][F₀[x]]:[F₀[a]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][a]:[[:[x][[F₀[]][F₀[x]]:[F₀[a]]][R[x]]]:[R[a]]][[R[a]]:[:[x][[F₀[]][F₀[x]]:[F₀[a]]][R[x]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][a][R[a]][[y]:[[R[y]]:[[F₀[]][F₀[y]]:[F₀[a]]]]]:[:[x][R[x]][[y]:[[R[y]]:[[F₀[]][F₀[y]]:[F₀[x]]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][:[x][R[x]][[y]:[[R[y]]:[[F₀[]][F₀[y]]:[F₀[x]]]]]]:[:[x][R[x]]]]"
        ],
        [
          "conclusion",
          "[[R[]][a][b][:[x][R[x]][[y]:[[R[y]]:[[F₀[]][F₀[y]]:[F₀[x]]]]]][R[a]][R[b]]:[[F₀[]][F₀[a]]:[F₀[b]]]]"
        ],
        [
          "conclusion",
          "[[R[]][:[x][R[x]]][[x]:[[y]:[[R[x]][R[y]]:[[F₀[]][F₀[x]]:[F₀[y]]]]]]:[:[x][R[x]][[y]:[[R[y]]:[[F₀[]][F₀[y]]:[F₀[x]]]]]]]"
        ],
        [
          "conclusion",
          "[[R[]][:[x][R[x]][[y]:[[R[y]]:[[F₀[]][F₀[y]]:[F₀[x]]]]]]:[[x]:[[y]:[[R[x]][R[y]]:[[F₀[]][F₀[x]]:[F₀[y]]]]]]]"
        ],
        [
          "conclusion",
          "[[a]:[:[x][[F₀[]][F₀[x]]:[F₀[a]]][[y]:[[[F₀[]][F₀[y]]:[F₀[a]]]:[[F₀[]][F₀[y]]:[F₀[x]]]]]]]"
        ],
        [
          "assumption",
          "[Atom[]]"
        ],
        [
          "conclusion",
          "[[p]:[[Atom[p]]:[Atom[p]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[Atom[p]][[Atom[p]]:[Atom[q]]]:[Atom[q]]]]"
        ],
        [
          "conclusion",
          "[[p]:[[Atom[p]][Atom[p]]:[Atom[p]]][[Atom[p]]:[Atom[p]][Atom[p]]]]"
        ],
        [
          "conclusion",
          "[[p]:[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[p]]:[R₀[u₀]]]:[R₀[u₀]]]:[Atom[p]]][[Atom[p]]:[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[p]]:[R₀[u₀]]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[Atom[p]][Atom[q]]:[Atom[q]][Atom[p]]][[Atom[q]][Atom[p]]:[Atom[p]][Atom[q]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀][[Atom[q]]:[R₀[u₀]]][[Atom[p]]:[R₀[u₀]]]:[R₀[u₀]]]][[[R₀[]][u₀][[Atom[q]]:[R₀[u₀]]][[Atom[p]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[Atom[p]][Atom[q]][Atom[r]]:[Atom[p]][Atom[q]][Atom[r]]][[Atom[p]][Atom[q]][Atom[r]]:[Atom[p]][Atom[q]][Atom[r]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[[R₁[]][u₁][[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]:[R₁[u₁]]][[Atom[r]]:[R₁[u₁]]]:[R₁[u₁]]]:[[R₁[]][u₁][[Atom[p]]:[R₁[u₁]]][[[R₀[]][u₀][[Atom[q]]:[R₀[u₀]]][[Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]:[R₁[u₁]]]:[R₁[u₁]]]][[[R₁[]][u₁][[Atom[p]]:[R₁[u₁]]][[[R₀[]][u₀][[Atom[q]]:[R₀[u₀]]][[Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]:[R₁[u₁]]]:[R₁[u₁]]]:[[R₁[]][u₁][[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]:[R₁[u₁]]][[Atom[r]]:[R₁[u₁]]]:[R₁[u₁]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[Atom[p]][[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]:[Atom[p]]][[Atom[p]]:[Atom[p]][[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[p]][Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]:[Atom[p]]][[Atom[p]]:[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[p]][Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[Atom[p]][[R₀[]][u₀][[Atom[q]]:[R₀[u₀]]][[Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀][[Atom[p]][Atom[q]]:[R₀[u₀]]][[Atom[p]][Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]][[[R₀[]][u₀][[Atom[p]][Atom[q]]:[R₀[u₀]]][[Atom[p]][Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]:[Atom[p]][[R₀[]][u₀][[Atom[q]]:[R₀[u₀]]][[Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]][Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]][[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]][[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]][[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]][Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[p]:[[Atom[p]][[R₀[]][u₀][R₀[u₀]]:[R₀[u₀]]]:[Atom[p]]][[Atom[p]]:[Atom[p]][[R₀[]][u₀][R₀[u₀]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[p]:[[[R₁[]][u₁][[Atom[p]]:[R₁[u₁]]][[[R₀[]][u₀]:[R₀[u₀]]]:[R₁[u₁]]]:[R₁[u₁]]]:[Atom[p]]][[Atom[p]]:[[R₁[]][u₁][[Atom[p]]:[R₁[u₁]]][[[R₀[]][u₀]:[R₀[u₀]]]:[R₁[u₁]]]:[R₁[u₁]]]]]"
        ],
        [
          "conclusion",
          "[[p]:[[Atom[p]][[R₀[]][u₀]:[R₀[u₀]]]:[[R₀[]][u₀]:[R₀[u₀]]]][[[R₀[]][u₀]:[R₀[u₀]]]:[Atom[p]][[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[p]:[[[R₁[]][u₁][[Atom[p]]:[R₁[u₁]]][[[R₀[]][u₀][R₀[u₀]]:[R₀[u₀]]]:[R₁[u₁]]]:[R₁[u₁]]]:[[R₀[]][u₀][R₀[u₀]]:[R₀[u₀]]]][[[R₀[]][u₀][R₀[u₀]]:[R₀[u₀]]]:[[R₁[]][u₁][[Atom[p]]:[R₁[u₁]]][[[R₀[]][u₀][R₀[u₀]]:[R₀[u₀]]]:[R₁[u₁]]]:[R₁[u₁]]]]]"
        ],
        [
          "conclusion",
          "[[p]:[[Atom[p]][[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[p]:[[Atom[p]]:[[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[p]:[[[[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]][[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]][[Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]][[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]][[Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[R₁[]][u₁][[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]][[[Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]]:[R₁[u₁]]]:[[Atom[p]][Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[Atom[p]]:[Atom[q]]]:[[[Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]][[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[Atom[q]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[r]]]:[[Atom[p]]:[Atom[r]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[Atom[p]]:[[Atom[q]]:[Atom[p]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[[Atom[p]]:[Atom[q]]]:[[Atom[p]][Atom[r]]:[Atom[q]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[Atom[p]]:[[Atom[p]]:[Atom[q]]]]:[[Atom[p]]:[Atom[q]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[[Atom[p]]:[[Atom[q]]:[Atom[r]]]]:[[Atom[q]]:[[Atom[p]]:[Atom[r]]]]][[[Atom[q]]:[[Atom[p]]:[Atom[r]]]]:[[Atom[p]]:[[Atom[q]]:[Atom[r]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[[Atom[p]][Atom[q]]:[Atom[r]]]:[[Atom[p]]:[[Atom[q]]:[Atom[r]]]]][[[Atom[p]]:[[Atom[q]]:[Atom[r]]]]:[[Atom[p]][Atom[q]]:[Atom[r]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[[Atom[p]]:[Atom[q]][Atom[r]]]:[[Atom[p]]:[Atom[q]]][[Atom[p]]:[Atom[r]]]][[[Atom[p]]:[Atom[q]]][[Atom[p]]:[Atom[r]]]:[[Atom[p]]:[Atom[q]][Atom[r]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]:[Atom[r]]]:[[Atom[p]]:[Atom[r]]][[Atom[q]]:[Atom[r]]]][[[Atom[p]]:[Atom[r]]][[Atom[q]]:[Atom[r]]]:[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]]:[Atom[r]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]][[Atom[p]]:[Atom[r]]][[Atom[q]]:[Atom[r]]]:[Atom[r]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r][s]:[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]][[Atom[p]]:[Atom[r]]][[Atom[q]]:[Atom[s]]]:[[R₀[]][u₀][[Atom[r]]:[R₀[u₀]]][[Atom[s]]:[R₀[u₀]]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[q]]:[R₀[u₀]]]:[R₀[u₀]]][[R₁[]][u₁][[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]][[Atom[r]]:[R₁[u₁]]]:[R₁[u₁]]]:[[R₀[]][u₀][[Atom[q]]:[R₀[u₀]]][[Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[Atom[p]][Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[Atom[p]]:[[Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]]][[[Atom[p]]:[[Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[Atom[p]][Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[R₁[]][u₁][[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[R₁[u₁]]][[Atom[q]]:[R₁[u₁]]]:[R₁[u₁]]]:[[Atom[p]]:[Atom[q]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[Atom[p]][[Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[Atom[p]]:[Atom[q]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[[Atom[p]]:[Atom[q]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]][[Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[p]:[[Atom[p]]:[Atom[p]]][[Atom[p]]:[Atom[p]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]]:[[Atom[q]]:[Atom[p]]][[Atom[p]]:[Atom[q]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r]:[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]][[Atom[q]]:[Atom[r]]][[Atom[r]]:[Atom[q]]]:[[Atom[p]]:[Atom[r]]][[Atom[r]]:[Atom[p]]]]]"
        ],
        [
          "conclusion",
          "[[p][q]:[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]]:[[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]][[[Atom[q]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[Atom[p]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r][s]:[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]][[Atom[r]]:[Atom[s]]][[Atom[s]]:[Atom[r]]]:[[Atom[p]][Atom[r]]:[Atom[q]][Atom[s]]][[Atom[q]][Atom[s]]:[Atom[p]][Atom[r]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r][s]:[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]][[Atom[r]]:[Atom[s]]][[Atom[s]]:[Atom[r]]]:[[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀][[Atom[q]]:[R₀[u₀]]][[Atom[s]]:[R₀[u₀]]]:[R₀[u₀]]]][[[R₀[]][u₀][[Atom[q]]:[R₀[u₀]]][[Atom[s]]:[R₀[u₀]]]:[R₀[u₀]]]:[[R₀[]][u₀][[Atom[p]]:[R₀[u₀]]][[Atom[r]]:[R₀[u₀]]]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r][s]:[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]][[Atom[r]]:[Atom[s]]][[Atom[s]]:[Atom[r]]]:[[[Atom[p]]:[Atom[r]]]:[[Atom[q]]:[Atom[s]]]][[[Atom[q]]:[Atom[s]]]:[[Atom[p]]:[Atom[r]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][r][s]:[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]][[Atom[r]]:[Atom[s]]][[Atom[s]]:[Atom[r]]]:[[[Atom[p]]:[Atom[r]]][[Atom[r]]:[Atom[p]]]:[[Atom[q]]:[Atom[s]]][[Atom[s]]:[Atom[q]]]][[[Atom[q]]:[Atom[s]]][[Atom[s]]:[Atom[q]]]:[[Atom[p]]:[Atom[r]]][[Atom[r]]:[Atom[p]]]]]]"
        ],
        [
          "conclusion",
          "[[p][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[R₂[]][u₂][[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[R₂[u₂]]][[Atom[p]]:[R₂[u₂]]]:[R₂[u₂]]]]"
        ],
        [
          "conclusion",
          "[[p][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[Atom[p]]][[Atom[p]]:[[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[Atom[p]][Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[R₂[]][u₂][[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[R₂[u₂]]][[[Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[R₂[u₂]]]:[R₂[u₂]]]][[[R₂[]][u₂][[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[R₂[u₂]]][[[Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[R₂[u₂]]]:[R₂[u₂]]]:[[Atom[p]][Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[Atom[p]]:[Atom[q]]]:[[R₂[]][u₂][[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[R₂[u₂]]][[Atom[q]]:[R₂[u₂]]]:[R₂[u₂]]]][[[R₂[]][u₂][[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[R₂[u₂]]][[Atom[q]]:[R₂[u₂]]]:[R₂[u₂]]]:[[Atom[p]]:[Atom[q]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][[[Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]]:[[Atom[p]]:[Atom[q]]]]"
        ],
        [
          "conclusion",
          "[[p][q][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[[Atom[p]]:[Atom[q]]]:[Atom[p]]]:[Atom[p]]]]"
        ],
        [
          "conclusion",
          "[[p][q][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[[Atom[p]]:[Atom[q]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[Atom[p]][[Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]][[Atom[p]][[Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[[Atom[p]]:[Atom[q]]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[R₁[]][u₁][[Atom[p]]:[R₁[u₁]]][[Atom[q]]:[R₁[u₁]]]:[R₁[u₁]]]:[[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[Atom[q]]]][[[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[Atom[q]]]:[[R₁[]][u₁][[Atom[p]]:[R₁[u₁]]][[Atom[q]]:[R₁[u₁]]]:[R₁[u₁]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][[Atom[p]]:[Atom[q]]][[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[Atom[q]]]:[Atom[q]]]"
        ],
        [
          "conclusion",
          "[[p][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[Atom[p]]]:[Atom[p]]]]"
        ],
        [
          "conclusion",
          "[[p][q][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[R₁[]][u₁][[[Atom[p]]:[Atom[q]]]:[R₁[u₁]]][[[Atom[q]]:[Atom[p]]]:[R₁[u₁]]]:[R₁[u₁]]]]"
        ],
        [
          "conclusion",
          "[[p][q][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]]:[[R₂[]][u₂][[Atom[p]][Atom[q]]:[R₂[u₂]]][[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]][[Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[R₂[u₂]]]:[R₂[u₂]]]][[[R₂[]][u₂][[Atom[p]][Atom[q]]:[R₂[u₂]]][[[Atom[p]]:[[R₁[]][u₁]:[R₁[u₁]]]][[Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[R₂[u₂]]]:[R₂[u₂]]]:[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]]]]"
        ],
        [
          "conclusion",
          "[[p][q][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[Atom[p]]:[[Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]][[[Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[Atom[p]]]][[[Atom[p]]:[[Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]][[[Atom[q]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[Atom[p]]]:[[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]]:[[R₁[]][u₁]:[R₁[u₁]]]]]]"
        ],
        [
          "conclusion",
          "[[P[]][Q[]][a][b][[F₀[]][F₀[P[a]]]:[F₀[Q[b]]]]:[[P[a]]:[Q[b]]][[Q[b]]:[P[a]]]]"
        ],
        [
          "conclusion",
          "[[p][q][[F₀[]][F₀[p]]:[F₀[q]]]:[[Atom[p]]:[Atom[q]]][[Atom[q]]:[Atom[p]]]]"
        ]
      ]
    },
    {
      "fixed": [
        "M[][]",
        "[] is a set",
        "Sub[][]",
        "Sep[][]",
        "Out[][]",
        "Empty",
        "Pair[][]",
        "One[]",
        "Power[]",
        "Big[]",
        "Join[][]",
        "Meet[][]",
        "Diff[][]",
        "Tri[][]",
        "Common[][]",
        "Core[]",
        "Avoids[]",
        "Russell[]"
      ],
      "witnesses": [
        "Sub[][]",
        "Out[][]",
        "Empty",
        "One[]",
        "Join[][]",
        "Meet[][]",
        "Diff[][]",
        "Tri[][]",
        "Common[][]",
        "Core[]",
        "Avoids[]",
        "Russell[]"
      ],
      "definitionIndices": [
        2,
        10,
        13,
        16,
        24,
        32,
        37,
        42,
        52,
        58,
        64,
        119,
        143,
        146,
        162,
        163
      ],
      "definitions": [
        {
          "origin": "theorem",
          "token": "Sub[][]",
          "parameters": [
            "A",
            "B"
          ],
          "body": ":[[A] is a set][[B] is a set][[x][M[x][A]]:[M[x][B]]]",
          "law": "[A][B]:[[H[]][H[Sub[A][B]]]:[H[:[[A] is a set][[B] is a set][[x][M[x][A]]:[M[x][B]]]]]]",
          "rules": []
        },
        {
          "origin": "axiom",
          "token": "Sep[][]",
          "parameters": [
            "A",
            "F[]"
          ],
          "body": "[[Sep[A][F[]]] is a set][[t][M[t][Sep[A][F[]]]]:[M[t][A]][F[t]]][[t][M[t][A]][F[t]]:[M[t][Sep[A][F[]]]]]",
          "law": "",
          "rules": [
            "[A][F[]]:[[Sep[A][F[]]] is a set][[t][M[t][Sep[A][F[]]]]:[M[t][A]][F[t]]][[t][M[t][A]][F[t]]:[M[t][Sep[A][F[]]]]]"
          ]
        },
        {
          "origin": "theorem",
          "token": "Out[][]",
          "parameters": [
            "B",
            "x"
          ],
          "body": "[M[x][B]]:[[R₀[]][u₀]:[R₀[u₀]]]",
          "law": "[B][x]:[[H[]][H[Out[B][x]]]:[H[[M[x][B]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Empty",
          "parameters": [],
          "body": "Sep[:[a]][Out[:[a]][]]",
          "law": "[H[]][H[Empty]]:[H[Sep[:[a]][Out[:[a]][]]]]",
          "rules": []
        },
        {
          "origin": "axiom",
          "token": "Pair[][]",
          "parameters": [
            "a",
            "b"
          ],
          "body": "[[Pair[a][b]] is a set][[t][M[t][Pair[a][b]]]:[[R₀[]][u₀][[[F₀[]][F₀[t]]:[F₀[a]]]:[R₀[u₀]]][[[F₀[]][F₀[t]]:[F₀[b]]]:[R₀[u₀]]]:[R₀[u₀]]]][[t][[R₀[]][u₀][[[F₀[]][F₀[t]]:[F₀[a]]]:[R₀[u₀]]][[[F₀[]][F₀[t]]:[F₀[b]]]:[R₀[u₀]]]:[R₀[u₀]]]:[M[t][Pair[a][b]]]]",
          "law": "",
          "rules": [
            "[a][b][[a] is a set][[b] is a set]:[[Pair[a][b]] is a set][[t][M[t][Pair[a][b]]]:[[R₀[]][u₀][[[F₀[]][F₀[t]]:[F₀[a]]]:[R₀[u₀]]][[[F₀[]][F₀[t]]:[F₀[b]]]:[R₀[u₀]]]:[R₀[u₀]]]][[t][[R₀[]][u₀][[[F₀[]][F₀[t]]:[F₀[a]]]:[R₀[u₀]]][[[F₀[]][F₀[t]]:[F₀[b]]]:[R₀[u₀]]]:[R₀[u₀]]]:[M[t][Pair[a][b]]]]"
          ]
        },
        {
          "origin": "theorem",
          "token": "One[]",
          "parameters": [
            "a"
          ],
          "body": "Pair[a][a]",
          "law": "[a]:[[H[]][H[One[a]]]:[H[Pair[a][a]]]]",
          "rules": []
        },
        {
          "origin": "axiom",
          "token": "Power[]",
          "parameters": [
            "A"
          ],
          "body": "[[Power[A]] is a set][[t][M[t][Power[A]]]:[Sub[t][A]]][[t][Sub[t][A]]:[M[t][Power[A]]]]",
          "law": "",
          "rules": [
            "[A][[A] is a set]:[[Power[A]] is a set][[t][M[t][Power[A]]]:[Sub[t][A]]][[t][Sub[t][A]]:[M[t][Power[A]]]]"
          ]
        },
        {
          "origin": "axiom",
          "token": "Big[]",
          "parameters": [
            "A"
          ],
          "body": "[[Big[A]] is a set][[t][M[t][Big[A]]]:[:[y][M[y][A]][M[t][y]]]][[t][:[y][M[y][A]][M[t][y]]]:[M[t][Big[A]]]]",
          "law": "",
          "rules": [
            "[A][[A] is a set]:[[Big[A]] is a set][[t][M[t][Big[A]]]:[:[y][M[y][A]][M[t][y]]]][[t][:[y][M[y][A]][M[t][y]]]:[M[t][Big[A]]]]"
          ]
        },
        {
          "origin": "theorem",
          "token": "Join[][]",
          "parameters": [
            "A",
            "B"
          ],
          "body": "Big[Pair[A][B]]",
          "law": "[A][B]:[[H[]][H[Join[A][B]]]:[H[Big[Pair[A][B]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Meet[][]",
          "parameters": [
            "A",
            "B"
          ],
          "body": "Sep[A][M[][B]]",
          "law": "[A][B]:[[H[]][H[Meet[A][B]]]:[H[Sep[A][M[][B]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Diff[][]",
          "parameters": [
            "A",
            "B"
          ],
          "body": "Sep[A][Out[B][]]",
          "law": "[A][B]:[[H[]][H[Diff[A][B]]]:[H[Sep[A][Out[B][]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Tri[][]",
          "parameters": [
            "A",
            "B"
          ],
          "body": "Join[Diff[A][B]][Diff[B][A]]",
          "law": "[A][B]:[[H[]][H[Tri[A][B]]]:[H[Join[Diff[A][B]][Diff[B][A]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Common[][]",
          "parameters": [
            "F",
            "x"
          ],
          "body": "[A][M[A][F]]:[M[x][A]]",
          "law": "[F][x]:[[H[]][H[Common[F][x]]]:[H[[A][M[A][F]]:[M[x][A]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Core[]",
          "parameters": [
            "F"
          ],
          "body": "Sep[Big[F]][Common[F][]]",
          "law": "[F]:[[H[]][H[Core[F]]]:[H[Sep[Big[F]][Common[F][]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Avoids[]",
          "parameters": [
            "x"
          ],
          "body": "Out[x][x]",
          "law": "[x]:[[H[]][H[Avoids[x]]]:[H[Out[x][x]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Russell[]",
          "parameters": [
            "A"
          ],
          "body": "Sep[A][Avoids[]]",
          "law": "[A]:[[H[]][H[Russell[A]]]:[H[Sep[A][Avoids[]]]]]",
          "rules": []
        }
      ],
      "steps": [
        [
          "assumption",
          "[[] is a set][M[][]]"
        ],
        [
          "assumption",
          "[[x][A][M[x][A]]:[[x] is a set][[A] is a set]]"
        ],
        [
          "conclusion",
          "[Sub[][]][[A][B]:[[H[]][H[Sub[A][B]]]:[H[:[[A] is a set][[B] is a set][[x][M[x][A]]:[M[x][B]]]]]]]"
        ],
        [
          "assumption",
          "[[A][B][Sub[A][B]][Sub[B][A]]:[[F₀[]][F₀[A]]:[F₀[B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set][[x][M[x][A]]:[M[x][B]]]:[Sub[A][B]]]"
        ],
        [
          "conclusion",
          "[[A][B][Sub[A][B]]:[[A] is a set][[B] is a set][[x][M[x][A]]:[M[x][B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][Sub[A][B]]:[[A] is a set][[B] is a set]]"
        ],
        [
          "conclusion",
          "[[A][B][x][Sub[A][B]][M[x][A]]:[M[x][B]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[Sub[A][A]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][Sub[A][B]][Sub[B][C]]:[Sub[A][C]]]"
        ],
        [
          "assumption",
          "[Sep[][]][[A][F[]]:[[Sep[A][F[]]] is a set][[t][M[t][Sep[A][F[]]]]:[M[t][A]][F[t]]][[t][M[t][A]][F[t]]:[M[t][Sep[A][F[]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][H[]][P[]][Q[]][[F₀[]][F₀[B]]:[F₀[H[A]]]][[H[A]] is a set][[x][M[x][H[A]]]:[P[x]][Q[x]]][[x][P[x]][Q[x]]:[M[x][H[A]]]]:[[B] is a set][[x][M[x][B]]:[P[x]][Q[x]]][[x][P[x]][Q[x]]:[M[x][B]]]]"
        ],
        [
          "conclusion",
          "[[A][F[]][[A] is a set]:[[Sep[A][F[]]] is a set][Sub[Sep[A][F[]]][A]]]"
        ],
        [
          "conclusion",
          "[Out[][]][[B][x]:[[H[]][H[Out[B][x]]]:[H[[M[x][B]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]]"
        ],
        [
          "conclusion",
          "[[B][x][[M[x][B]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[Out[B][x]]]"
        ],
        [
          "conclusion",
          "[[B][x][Out[B][x]]:[[M[x][B]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[Empty][[H[]][H[Empty]]:[H[Sep[:[a]][Out[:[a]][]]]]]"
        ],
        [
          "conclusion",
          "[[Empty] is a set][[t][M[t][Empty]]:[M[t][:[a]]][Out[:[a]][t]]][[t][M[t][:[a]]][Out[:[a]][t]]:[M[t][Empty]]]"
        ],
        [
          "conclusion",
          "[[Empty] is a set]"
        ],
        [
          "conclusion",
          "[[x]:[[M[x][Empty]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[Sub[Empty][A]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set][[x]:[[M[x][A]]:[[R₀[]][u₀]:[R₀[u₀]]]]]:[[F₀[]][F₀[A]]:[F₀[Empty]]]]"
        ],
        [
          "conclusion",
          "[[A][:[x][M[x][A]]]:[[[F₀[]][F₀[A]]:[F₀[Empty]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[A][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][[A] is a set][[[F₀[]][F₀[A]]:[F₀[Empty]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[:[x][M[x][A]]]]"
        ],
        [
          "assumption",
          "[Pair[][]][[a][b][[a] is a set][[b] is a set]:[[Pair[a][b]] is a set][[t][M[t][Pair[a][b]]]:[[R₀[]][u₀][[[F₀[]][F₀[t]]:[F₀[a]]]:[R₀[u₀]]][[[F₀[]][F₀[t]]:[F₀[b]]]:[R₀[u₀]]]:[R₀[u₀]]]][[t][[R₀[]][u₀][[[F₀[]][F₀[t]]:[F₀[a]]]:[R₀[u₀]]][[[F₀[]][F₀[t]]:[F₀[b]]]:[R₀[u₀]]]:[R₀[u₀]]]:[M[t][Pair[a][b]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[a] is a set][[b] is a set]:[[t][M[t][Pair[a][b]]]:[[R₀[]][u₀][[[F₀[]][F₀[t]]:[F₀[a]]]:[R₀[u₀]]][[[F₀[]][F₀[t]]:[F₀[b]]]:[R₀[u₀]]]:[R₀[u₀]]]][[t][[R₀[]][u₀][[[F₀[]][F₀[t]]:[F₀[a]]]:[R₀[u₀]]][[[F₀[]][F₀[t]]:[F₀[b]]]:[R₀[u₀]]]:[R₀[u₀]]]:[M[t][Pair[a][b]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[a] is a set][[b] is a set]:[[Pair[a][b]] is a set]]"
        ],
        [
          "conclusion",
          "[[a][b][x][[a] is a set][[b] is a set][M[x][Pair[a][b]]]:[[R₀[]][u₀][[[F₀[]][F₀[x]]:[F₀[a]]]:[R₀[u₀]]][[[F₀[]][F₀[x]]:[F₀[b]]]:[R₀[u₀]]]:[R₀[u₀]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[a] is a set][[b] is a set]:[M[a][Pair[a][b]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[a] is a set][[b] is a set]:[M[b][Pair[a][b]]]]"
        ],
        [
          "conclusion",
          "[[a][b][C][M[a][C]][M[b][C]]:[Sub[Pair[a][b]][C]]]"
        ],
        [
          "conclusion",
          "[[a][b][[a] is a set][[b] is a set]:[[F₀[]][F₀[Pair[a][b]]]:[F₀[Pair[b][a]]]]]"
        ],
        [
          "conclusion",
          "[One[]][[a]:[[H[]][H[One[a]]]:[H[Pair[a][a]]]]]"
        ],
        [
          "conclusion",
          "[[a][[a] is a set]:[[One[a]] is a set]]"
        ],
        [
          "conclusion",
          "[[a][[a] is a set]:[M[a][One[a]]]]"
        ],
        [
          "conclusion",
          "[[a][x][[a] is a set][M[x][One[a]]]:[[F₀[]][F₀[x]]:[F₀[a]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[a] is a set][[b] is a set][[F₀[]][F₀[One[a]]]:[F₀[One[b]]]]:[[F₀[]][F₀[a]]:[F₀[b]]]]"
        ],
        [
          "assumption",
          "[Power[]][[A][[A] is a set]:[[Power[A]] is a set][[t][M[t][Power[A]]]:[Sub[t][A]]][[t][Sub[t][A]]:[M[t][Power[A]]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[t][M[t][Power[A]]]:[Sub[t][A]]][[t][Sub[t][A]]:[M[t][Power[A]]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[Power[A]] is a set]]"
        ],
        [
          "conclusion",
          "[[A][B][Sub[B][A]]:[M[B][Power[A]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][M[B][Power[A]]]:[[B] is a set][Sub[B][A]]]"
        ],
        [
          "assumption",
          "[Big[]][[A][[A] is a set]:[[Big[A]] is a set][[t][M[t][Big[A]]]:[:[y][M[y][A]][M[t][y]]]][[t][:[y][M[y][A]][M[t][y]]]:[M[t][Big[A]]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[t][M[t][Big[A]]]:[:[y][M[y][A]][M[t][y]]]][[t][:[y][M[y][A]][M[t][y]]]:[M[t][Big[A]]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[Big[A]] is a set]]"
        ],
        [
          "conclusion",
          "[[A][B][x][M[B][A]][M[x][B]]:[M[x][Big[A]]]]"
        ],
        [
          "conclusion",
          "[[A][x][[A] is a set][M[x][Big[A]]]:[:[y][M[y][A]][M[x][y]]]]"
        ],
        [
          "conclusion",
          "[[A][B][M[B][A]]:[Sub[B][Big[A]]]]"
        ],
        [
          "conclusion",
          "[[A][C][[A] is a set][[C] is a set][[B][M[B][A]]:[Sub[B][C]]]:[Sub[Big[A]][C]]]"
        ],
        [
          "conclusion",
          "[[A][B][Sub[A][B]]:[Sub[Big[A]][Big[B]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[F₀[]][F₀[Big[One[A]]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[F₀[]][F₀[Big[Empty]]]:[F₀[Empty]]]"
        ],
        [
          "conclusion",
          "[Join[][]][[A][B]:[[H[]][H[Join[A][B]]]:[H[Big[Pair[A][B]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[[Join[A][B]] is a set]]"
        ],
        [
          "conclusion",
          "[[A][B][x][[B] is a set][M[x][A]]:[M[x][Join[A][B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][x][[A] is a set][M[x][B]]:[M[x][Join[A][B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][x][[A] is a set][[B] is a set][M[x][Join[A][B]]]:[[R₀[]][u₀][[M[x][A]]:[R₀[u₀]]][[M[x][B]]:[R₀[u₀]]]:[R₀[u₀]]]]"
        ],
        [
          "conclusion",
          "[[A][B][x][[A] is a set][[B] is a set]:[[M[x][Join[A][B]]]:[[R₀[]][u₀][[M[x][A]]:[R₀[u₀]]][[M[x][B]]:[R₀[u₀]]]:[R₀[u₀]]]][[[R₀[]][u₀][[M[x][A]]:[R₀[u₀]]][[M[x][B]]:[R₀[u₀]]]:[R₀[u₀]]]:[M[x][Join[A][B]]]]]"
        ],
        [
          "conclusion",
          "[Meet[][]][[A][B]:[[H[]][H[Meet[A][B]]]:[H[Sep[A][M[][B]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B]:[[Meet[A][B]] is a set][[t][M[t][Meet[A][B]]]:[M[t][A]][M[t][B]]][[t][M[t][A]][M[t][B]]:[M[t][Meet[A][B]]]]]"
        ],
        [
          "conclusion",
          "[[A][B]:[[Meet[A][B]] is a set]]"
        ],
        [
          "conclusion",
          "[[A][B][x][M[x][A]][M[x][B]]:[M[x][Meet[A][B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][x][M[x][Meet[A][B]]]:[M[x][A]][M[x][B]]]"
        ],
        [
          "conclusion",
          "[[A][B][x]:[[M[x][Meet[A][B]]]:[M[x][A]][M[x][B]]][[M[x][A]][M[x][B]]:[M[x][Meet[A][B]]]]]"
        ],
        [
          "conclusion",
          "[Diff[][]][[A][B]:[[H[]][H[Diff[A][B]]]:[H[Sep[A][Out[B][]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B]:[[Diff[A][B]] is a set][[t][M[t][Diff[A][B]]]:[M[t][A]][Out[B][t]]][[t][M[t][A]][Out[B][t]]:[M[t][Diff[A][B]]]]]"
        ],
        [
          "conclusion",
          "[[A][B]:[[Diff[A][B]] is a set]]"
        ],
        [
          "conclusion",
          "[[A][B][x][M[x][A]][[M[x][B]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[M[x][Diff[A][B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][x][M[x][Diff[A][B]]]:[M[x][A]][[M[x][B]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][x]:[[M[x][Diff[A][B]]]:[M[x][A]][[M[x][B]]:[[R₀[]][u₀]:[R₀[u₀]]]]][[M[x][A]][[M[x][B]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[M[x][Diff[A][B]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[Sub[A][Join[A][B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[Sub[B][Join[A][B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][Sub[A][C]][Sub[B][C]]:[Sub[Join[A][B]][C]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set]:[Sub[Meet[A][B]][A]]]"
        ],
        [
          "conclusion",
          "[[A][B][[B] is a set]:[Sub[Meet[A][B]][B]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][Sub[C][A]][Sub[C][B]]:[Sub[C][Meet[A][B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][Sub[A][B]]:[[F₀[]][F₀[Join[A][B]]]:[F₀[B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][Sub[A][B]]:[[F₀[]][F₀[Meet[A][B]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set][[F₀[]][F₀[Join[A][B]]]:[F₀[B]]]:[Sub[A][B]]]"
        ],
        [
          "conclusion",
          "[[A][B][[B] is a set][[F₀[]][F₀[Meet[A][B]]]:[F₀[A]]]:[Sub[A][B]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[F₀[]][F₀[Meet[A][A]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[F₀[]][F₀[Join[A][A]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[F₀[]][F₀[Join[A][Empty]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[A]:[[F₀[]][F₀[Meet[A][Empty]]]:[F₀[Empty]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[[F₀[]][F₀[Join[A][B]]]:[F₀[Join[B][A]]]]]"
        ],
        [
          "conclusion",
          "[[A][B]:[[F₀[]][F₀[Meet[A][B]]]:[F₀[Meet[B][A]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][[A] is a set][[B] is a set][[C] is a set]:[[F₀[]][F₀[Join[Join[A][B]][C]]]:[F₀[Join[A][Join[B][C]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C]:[[F₀[]][F₀[Meet[Meet[A][B]][C]]]:[F₀[Meet[A][Meet[B][C]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set]:[[F₀[]][F₀[Join[A][Meet[A][B]]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[[F₀[]][F₀[Meet[A][Join[A][B]]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][E][Sub[A][C]][Sub[B][E]]:[Sub[Join[A][B]][Join[C][E]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][E][Sub[A][C]][Sub[B][E]]:[Sub[Meet[A][B]][Meet[C][E]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][[B] is a set][[C] is a set]:[[F₀[]][F₀[Meet[A][Join[B][C]]]]:[F₀[Join[Meet[A][B]][Meet[A][C]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][[A] is a set][[B] is a set][[C] is a set]:[[F₀[]][F₀[Join[A][Meet[B][C]]]]:[F₀[Meet[Join[A][B]][Join[A][C]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set]:[Sub[Diff[A][B]][A]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[F₀[]][F₀[Diff[A][Empty]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[A]:[[F₀[]][F₀[Diff[A][A]]]:[F₀[Empty]]]]"
        ],
        [
          "conclusion",
          "[[A][B]:[[F₀[]][F₀[Diff[A][Meet[A][B]]]]:[F₀[Diff[A][B]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][Sub[A][B]]:[Sub[Diff[A][C]][Diff[B][C]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][Sub[B][C]]:[Sub[Diff[A][C]][Diff[A][B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][[A] is a set][[B] is a set]:[[F₀[]][F₀[Diff[Join[A][B]][C]]]:[F₀[Join[Diff[A][C]][Diff[B][C]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C]:[[F₀[]][F₀[Diff[Meet[A][B]][C]]]:[F₀[Meet[Diff[A][C]][Diff[B][C]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C]:[[F₀[]][F₀[Meet[A][Diff[B][C]]]]:[F₀[Diff[Meet[A][B]][C]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][[B] is a set][[C] is a set]:[[F₀[]][F₀[Diff[Diff[A][B]][C]]]:[F₀[Diff[A][Join[B][C]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][[B] is a set][[C] is a set]:[[F₀[]][F₀[Diff[A][Join[B][C]]]]:[F₀[Meet[Diff[A][B]][Diff[A][C]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C]:[Sub[Join[Diff[A][B]][Diff[A][C]]][Diff[A][Meet[B][C]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][[A] is a set]:[[F₀[]][F₀[Join[Meet[A][B]][Diff[A][B]]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[F₀[]][F₀[Diff[A][Meet[B][C]]]]:[F₀[Join[Diff[A][B]][Diff[A][C]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[F₀[]][F₀[Diff[A][Diff[A][B]]]]:[F₀[Meet[A][B]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]]:[[F₀[]][F₀[Diff[A][Diff[B][C]]]]:[F₀[Join[Diff[A][B]][Meet[A][C]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][x][[F₀[]][F₀[Meet[A][B]]]:[F₀[Empty]]][M[x][A]]:[[M[x][B]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[x][M[x][A]][M[x][B]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[F₀[]][F₀[Meet[A][B]]]:[F₀[Empty]]]]"
        ],
        [
          "conclusion",
          "[[A][B]:[[[F₀[]][F₀[Meet[A][B]]]:[F₀[Empty]]]:[[:[x][M[x][A]][M[x][B]]]:[[R₀[]][u₀]:[R₀[u₀]]]]][[[:[x][M[x][A]][M[x][B]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[F₀[]][F₀[Meet[A][B]]]:[F₀[Empty]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[F₀[]][F₀[Meet[A][B]]]:[F₀[Empty]]]:[[F₀[]][F₀[Meet[B][A]]]:[F₀[Empty]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][D][[F₀[]][F₀[Meet[A][B]]]:[F₀[Empty]]][Sub[C][A]][Sub[D][B]]:[[F₀[]][F₀[Meet[C][D]]]:[F₀[Empty]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][[A] is a set][[B] is a set]:[[[F₀[]][F₀[Meet[Join[A][B]][C]]]:[F₀[Empty]]]:[[F₀[]][F₀[Meet[A][C]]]:[F₀[Empty]]][[F₀[]][F₀[Meet[B][C]]]:[F₀[Empty]]]][[[F₀[]][F₀[Meet[A][C]]]:[F₀[Empty]]][[F₀[]][F₀[Meet[B][C]]]:[F₀[Empty]]]:[[F₀[]][F₀[Meet[Join[A][B]][C]]]:[F₀[Empty]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][C][[A] is a set]:[[Sub[C][Diff[A][B]]]:[Sub[C][A]][[F₀[]][F₀[Meet[C][B]]]:[F₀[Empty]]]][[Sub[C][A]][[F₀[]][F₀[Meet[C][B]]]:[F₀[Empty]]]:[Sub[C][Diff[A][B]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set]:[Sub[Diff[A][B]][A]][[F₀[]][F₀[Meet[Diff[A][B]][B]]]:[F₀[Empty]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set]:[[[F₀[]][F₀[Meet[A][B]]]:[F₀[Empty]]]:[[F₀[]][F₀[Diff[A][B]]]:[F₀[A]]]][[[F₀[]][F₀[Diff[A][B]]]:[F₀[A]]]:[[F₀[]][F₀[Meet[A][B]]]:[F₀[Empty]]]]]"
        ],
        [
          "conclusion",
          "[Tri[][]][[A][B]:[[H[]][H[Tri[A][B]]]:[H[Join[Diff[A][B]][Diff[B][A]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B]:[[Tri[A][B]] is a set]]"
        ],
        [
          "conclusion",
          "[[A][B]:[[F₀[]][F₀[Tri[A][B]]]:[F₀[Tri[B][A]]]]]"
        ],
        [
          "conclusion",
          "[[A]:[[F₀[]][F₀[Tri[A][A]]]:[F₀[Empty]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[[F₀[]][F₀[Join[Diff[A][B]][Diff[B][A]]]]:[F₀[Diff[Join[A][B]][Meet[A][B]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[[F₀[]][F₀[Tri[A][B]]]:[F₀[Diff[Join[A][B]][Meet[A][B]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set][[F₀[]][F₀[Meet[A][B]]]:[F₀[Empty]]]:[[F₀[]][F₀[Tri[A][B]]]:[F₀[Join[A][B]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[[F₀[]][F₀[Big[Join[A][B]]]]:[F₀[Join[Big[A]][Big[B]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B]:[Sub[Big[Meet[A][B]]][Meet[Big[A]][Big[B]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][x][M[x][A]][M[x][B]][[[F₀[]][F₀[A]]:[F₀[B]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[M[x][Meet[A][B]]][[M[x][Big[Meet[One[A]][One[B]]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[M[Empty][Power[A]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[M[A][Power[A]]]]"
        ],
        [
          "conclusion",
          "[[F₀[]][F₀[Power[Empty]]]:[F₀[One[Empty]]]]"
        ],
        [
          "conclusion",
          "[[A][B][Sub[A][B]]:[Sub[Power[A]][Power[B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set][Sub[Power[A]][Power[B]]]:[Sub[A][B]]]"
        ],
        [
          "conclusion",
          "[[X][A][[X] is a set][[A] is a set]:[[Sub[Big[X]][A]]:[Sub[X][Power[A]]]][[Sub[X][Power[A]]]:[Sub[Big[X]][A]]]]"
        ],
        [
          "conclusion",
          "[[X][[X] is a set]:[Sub[X][Power[Big[X]]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[F₀[]][F₀[Big[Power[A]]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set][[F₀[]][F₀[Power[A]]]:[F₀[Power[B]]]]:[[F₀[]][F₀[A]]:[F₀[B]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[[F₀[]][F₀[Power[Meet[A][B]]]]:[F₀[Meet[Power[A]][Power[B]]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[Sub[Join[Power[A]][Power[B]]][Power[Join[A][B]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[[[F₀[]][F₀[Join[Power[A]][Power[B]]]]:[F₀[Power[Join[A][B]]]]]:[[R₀[]][u₀][[Sub[A][B]]:[R₀[u₀]]][[Sub[B][A]]:[R₀[u₀]]]:[R₀[u₀]]]][[[R₀[]][u₀][[Sub[A][B]]:[R₀[u₀]]][[Sub[B][A]]:[R₀[u₀]]]:[R₀[u₀]]]:[[F₀[]][F₀[Join[Power[A]][Power[B]]]]:[F₀[Power[Join[A][B]]]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[a] is a set][[b] is a set][[[F₀[]][F₀[a]]:[F₀[b]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[[F₀[]][F₀[Join[Power[One[a]]][Power[One[b]]]]]:[F₀[Power[Join[One[a]][One[b]]]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[[F₀[]][F₀[Join[Power[One[Empty]]][Power[One[One[Empty]]]]]]:[F₀[Power[Join[One[Empty]][One[One[Empty]]]]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]"
        ],
        [
          "conclusion",
          "[Common[][]][[F][x]:[[H[]][H[Common[F][x]]]:[H[[A][M[A][F]]:[M[x][A]]]]]]"
        ],
        [
          "conclusion",
          "[[F][x][Common[F][x]]:[[A][M[A][F]]:[M[x][A]]]]"
        ],
        [
          "conclusion",
          "[[F][x][[A][M[A][F]]:[M[x][A]]]:[Common[F][x]]]"
        ],
        [
          "conclusion",
          "[Core[]][[F]:[[H[]][H[Core[F]]]:[H[Sep[Big[F]][Common[F][]]]]]]"
        ],
        [
          "conclusion",
          "[[F]:[[Core[F]] is a set][[t][M[t][Core[F]]]:[M[t][Big[F]]][Common[F][t]]][[t][M[t][Big[F]]][Common[F][t]]:[M[t][Core[F]]]]]"
        ],
        [
          "conclusion",
          "[[F]:[[Core[F]] is a set]]"
        ],
        [
          "conclusion",
          "[[F][A][x][M[x][Core[F]]][M[A][F]]:[M[x][A]]]"
        ],
        [
          "conclusion",
          "[[F][x][:[A][M[A][F]]][[B][M[B][F]]:[M[x][B]]]:[M[x][Core[F]]]]"
        ],
        [
          "conclusion",
          "[[F][A][M[A][F]]:[Sub[Core[F]][A]]]"
        ],
        [
          "conclusion",
          "[[F][X][:[A][M[A][F]]][[B][M[B][F]]:[Sub[X][B]]]:[Sub[X][Core[F]]]]"
        ],
        [
          "conclusion",
          "[[F][G][:[A][M[A][F]]][Sub[F][G]]:[Sub[Core[G]][Core[F]]]]"
        ],
        [
          "conclusion",
          "[[F][[F] is a set]:[Sub[Core[F]][Big[F]]]]"
        ],
        [
          "conclusion",
          "[[F][A][M[A][F]][[B][M[B][F]]:[Sub[A][B]]]:[[F₀[]][F₀[Core[F]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[F₀[]][F₀[Core[One[A]]]]:[F₀[A]]]]"
        ],
        [
          "conclusion",
          "[[F][M[Empty][F]]:[[F₀[]][F₀[Core[F]]]:[F₀[Empty]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[F₀[]][F₀[Core[Power[A]]]]:[F₀[Empty]]]]"
        ],
        [
          "conclusion",
          "[[A][B][[A] is a set][[B] is a set]:[[F₀[]][F₀[Core[Pair[A][B]]]]:[F₀[Meet[A][B]]]]]"
        ],
        [
          "conclusion",
          "[[F][A][M[A][F]][[F₀[]][F₀[Core[F]]]:[F₀[Big[F]]]]:[[F₀[]][F₀[A]]:[F₀[Big[F]]]]]"
        ],
        [
          "conclusion",
          "[[F][:[A][M[A][F]]][[F₀[]][F₀[Core[F]]]:[F₀[Big[F]]]]:[[F₀[]][F₀[F]]:[F₀[One[Big[F]]]]]]"
        ],
        [
          "conclusion",
          "[Avoids[]][[x]:[[H[]][H[Avoids[x]]]:[H[Out[x][x]]]]]"
        ],
        [
          "conclusion",
          "[Russell[]][[A]:[[H[]][H[Russell[A]]]:[H[Sep[A][Avoids[]]]]]]"
        ],
        [
          "conclusion",
          "[[x]:[[Avoids[x]]:[Out[x][x]]][[Out[x][x]]:[Avoids[x]]]]"
        ],
        [
          "conclusion",
          "[[A]:[[Russell[A]] is a set][[x][M[x][Russell[A]]]:[M[x][A]][Avoids[x]]][[x][M[x][A]][Avoids[x]]:[M[x][Russell[A]]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[Sub[Russell[A]][A]]]"
        ],
        [
          "conclusion",
          "[[A]:[[M[Russell[A]][A]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[A]:[[[x]:[[[x] is a set]:[M[x][A]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[M[Russell[A]][Power[A]]][[M[Russell[A]][A]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[A]:[[Sub[Power[A]][A]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[[[F₀[]][F₀[Power[A]]]:[F₀[A]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[A][B][Sub[Power[A]][B]]:[[Sub[Power[B]][A]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[A]:[[Sub[Power[Power[A]]][A]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ]
      ]
    },
    {
      "fixed": [
        "Trans[]",
        "Well[]",
        "Ord[]",
        "Suc[]",
        "Lim[]",
        "Unit",
        "Two"
      ],
      "witnesses": [
        "Trans[]",
        "Well[]",
        "Ord[]",
        "Suc[]",
        "Lim[]",
        "Unit",
        "Two"
      ],
      "definitionIndices": [
        0,
        4,
        7,
        21,
        42,
        64,
        65
      ],
      "definitions": [
        {
          "origin": "theorem",
          "token": "Trans[]",
          "parameters": [
            "a"
          ],
          "body": ":[[a] is a set][[x][M[x][a]]:[Sub[x][a]]]",
          "law": "[a]:[[H[]][H[Trans[a]]]:[H[:[[a] is a set][[x][M[x][a]]:[Sub[x][a]]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Well[]",
          "parameters": [
            "a"
          ],
          "body": "[P[]][[x][M[x][a]][[y][M[y][x]]:[P[y]]]:[P[x]]]:[[x][M[x][a]]:[P[x]]]",
          "law": "[a]:[[H[]][H[Well[a]]]:[H[[P[]][[x][M[x][a]][[y][M[y][x]]:[P[y]]]:[P[x]]]:[[x][M[x][a]]:[P[x]]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Ord[]",
          "parameters": [
            "a"
          ],
          "body": ":[Trans[a]][[x][M[x][a]]:[Trans[x]]][Well[a]]",
          "law": "[a]:[[H[]][H[Ord[a]]]:[H[:[Trans[a]][[x][M[x][a]]:[Trans[x]]][Well[a]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Suc[]",
          "parameters": [
            "a"
          ],
          "body": "Join[a][One[a]]",
          "law": "[a]:[[H[]][H[Suc[a]]]:[H[Join[a][One[a]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Lim[]",
          "parameters": [
            "a"
          ],
          "body": ":[Ord[a]][M[Empty][a]][[x][M[x][a]]:[M[Suc[x]][a]]]",
          "law": "[a]:[[H[]][H[Lim[a]]]:[H[:[Ord[a]][M[Empty][a]][[x][M[x][a]]:[M[Suc[x]][a]]]]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Unit",
          "parameters": [],
          "body": "Suc[Empty]",
          "law": "[H[]][H[Unit]]:[H[Suc[Empty]]]",
          "rules": []
        },
        {
          "origin": "theorem",
          "token": "Two",
          "parameters": [],
          "body": "Suc[Unit]",
          "law": "[H[]][H[Two]]:[H[Suc[Unit]]]",
          "rules": []
        }
      ],
      "steps": [
        [
          "conclusion",
          "[Trans[]][[a]:[[H[]][H[Trans[a]]]:[H[:[[a] is a set][[x][M[x][a]]:[Sub[x][a]]]]]]]"
        ],
        [
          "conclusion",
          "[[a][Trans[a]]:[[a] is a set][[x][M[x][a]]:[Sub[x][a]]]]"
        ],
        [
          "conclusion",
          "[[a][[a] is a set][[x][M[x][a]]:[Sub[x][a]]]:[Trans[a]]]"
        ],
        [
          "conclusion",
          "[[a][x][Trans[a]][M[x][a]]:[Sub[x][a]]]"
        ],
        [
          "conclusion",
          "[Well[]][[a]:[[H[]][H[Well[a]]]:[H[[P[]][[x][M[x][a]][[y][M[y][x]]:[P[y]]]:[P[x]]]:[[x][M[x][a]]:[P[x]]]]]]]"
        ],
        [
          "conclusion",
          "[[a][[P[]][[x][M[x][a]][[y][M[y][x]]:[P[y]]]:[P[x]]]:[[x][M[x][a]]:[P[x]]]]:[Well[a]]]"
        ],
        [
          "conclusion",
          "[[a][P[]][Well[a]][[x][M[x][a]][[y][M[y][x]]:[P[y]]]:[P[x]]]:[[x][M[x][a]]:[P[x]]]]"
        ],
        [
          "conclusion",
          "[Ord[]][[a]:[[H[]][H[Ord[a]]]:[H[:[Trans[a]][[x][M[x][a]]:[Trans[x]]][Well[a]]]]]]"
        ],
        [
          "conclusion",
          "[[a][Ord[a]]:[Trans[a]][[x][M[x][a]]:[Trans[x]]][Well[a]]]"
        ],
        [
          "conclusion",
          "[[a][Trans[a]][[x][M[x][a]]:[Trans[x]]][Well[a]]:[Ord[a]]]"
        ],
        [
          "conclusion",
          "[[a][Ord[a]]:[[a] is a set]]"
        ],
        [
          "conclusion",
          "[[a][x][Ord[a]][M[x][a]]:[Sub[x][a]]]"
        ],
        [
          "conclusion",
          "[[a][x][y][Ord[a]][M[x][a]][M[y][x]]:[M[y][a]]]"
        ],
        [
          "conclusion",
          "[[a][P[]][Ord[a]][[x][M[x][a]][[y][M[y][x]]:[P[y]]]:[P[x]]]:[[x][M[x][a]]:[P[x]]]]"
        ],
        [
          "conclusion",
          "[[a][b][Well[a]][Sub[b][a]][Trans[b]]:[Well[b]]]"
        ],
        [
          "conclusion",
          "[[a][x][Ord[a]][M[x][a]]:[Ord[x]]]"
        ],
        [
          "conclusion",
          "[[P[]][a][Ord[a]][[x][Ord[x]][[y][M[y][x]]:[P[y]]]:[P[x]]]:[P[a]]]"
        ],
        [
          "conclusion",
          "[[a][Ord[a]]:[[M[a][a]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[a][Trans[a]][[x][M[x][a]]:[Ord[x]]]:[Well[a]]]"
        ],
        [
          "conclusion",
          "[[a][[a] is a set][[x][M[x][a]]:[Ord[x]]][[x][M[x][a]]:[Sub[x][a]]]:[Ord[a]]]"
        ],
        [
          "conclusion",
          "[Ord[Empty]]"
        ],
        [
          "conclusion",
          "[Suc[]][[a]:[[H[]][H[Suc[a]]]:[H[Join[a][One[a]]]]]]"
        ],
        [
          "conclusion",
          "[[a][Ord[a]]:[M[a][Suc[a]]]]"
        ],
        [
          "conclusion",
          "[[a][Ord[a]]:[Sub[a][Suc[a]]]]"
        ],
        [
          "conclusion",
          "[[a][x][Ord[a]][M[x][Suc[a]]]:[[R₀[]][u₀][[M[x][a]]:[R₀[u₀]]][[[F₀[]][F₀[x]]:[F₀[a]]]:[R₀[u₀]]]:[R₀[u₀]]]]"
        ],
        [
          "conclusion",
          "[[a][x][Ord[a]][M[x][Suc[a]]]:[Sub[x][a]]]"
        ],
        [
          "conclusion",
          "[[a][Ord[a]]:[Ord[Suc[a]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set][[a][M[a][A]]:[Ord[a]]]:[Ord[Big[A]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set][[a][M[a][A]]:[Ord[a]]]:[Ord[Big[A]]][[a][M[a][A]]:[Sub[a][Big[A]]]][[b][Ord[b]][[a][M[a][A]]:[Sub[a][b]]]:[Sub[Big[A]][b]]]]"
        ],
        [
          "conclusion",
          "[[A][[A] is a set]:[:[b][Ord[b]][[M[b][A]]:[[R₀[]][u₀]:[R₀[u₀]]]]]]"
        ],
        [
          "conclusion",
          "[[A]:[[[x]:[[Ord[x]]:[M[x][A]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][Ord[b]][[M[b][a]]:[[R₁[]][u₁]:[R₁[u₁]]]][[x][M[x][a]][[M[x][b]]:[[R₁[]][u₁]:[R₁[u₁]]]][[M[b][x]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[F₀[]][F₀[x]]:[F₀[b]]]]:[Sub[a][b]]]"
        ],
        [
          "conclusion",
          "[[a][b][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][Ord[b]][[x][M[x][a]]:[[d][Ord[d]][[M[x][d]]:[[R₁[]][u₁]:[R₁[u₁]]]][[M[d][x]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[F₀[]][F₀[x]]:[F₀[d]]]]][[y][M[y][b]]:[[[M[a][y]]:[[R₁[]][u₁]:[R₁[u₁]]]][[M[y][a]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[F₀[]][F₀[a]]:[F₀[y]]]]][[M[a][b]]:[[R₁[]][u₁]:[R₁[u₁]]]][[M[b][a]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[F₀[]][F₀[a]]:[F₀[b]]]]"
        ],
        [
          "conclusion",
          "[[a][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][[x][M[x][a]]:[[d][Ord[d]][[M[x][d]]:[[R₁[]][u₁]:[R₁[u₁]]]][[M[d][x]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[F₀[]][F₀[x]]:[F₀[d]]]]]:[[b][Ord[b]][[M[a][b]]:[[R₁[]][u₁]:[R₁[u₁]]]][[M[b][a]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[F₀[]][F₀[a]]:[F₀[b]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][Ord[b]][[M[a][b]]:[[R₁[]][u₁]:[R₁[u₁]]]][[M[b][a]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[F₀[]][F₀[a]]:[F₀[b]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][Ord[b]][[M[a][b]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[Sub[b][a]]]"
        ],
        [
          "conclusion",
          "[[a][b][Ord[b]][Sub[a][b]]:[[M[b][a]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][Ord[b]]:[[R₁[]][u₁][[M[a][b]]:[R₁[u₁]]][[Sub[b][a]]:[R₁[u₁]]]:[R₁[u₁]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][Ord[b]][Sub[a][b]]:[[R₁[]][u₁][[M[a][b]]:[R₁[u₁]]][[[F₀[]][F₀[a]]:[F₀[b]]]:[R₁[u₁]]]:[R₁[u₁]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][Ord[b]]:[[R₂[]][u₂][[M[a][b]]:[R₂[u₂]]][[[R₁[]][u₁][[[F₀[]][F₀[a]]:[F₀[b]]]:[R₁[u₁]]][[M[b][a]]:[R₁[u₁]]]:[R₁[u₁]]]:[R₂[u₂]]]:[R₂[u₂]]]]"
        ],
        [
          "conclusion",
          "[[a][b][Ord[b]][M[a][b]]:[Sub[Suc[a]][b]]]"
        ],
        [
          "conclusion",
          "[[a][b][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[b]][M[a][b]][[M[Suc[a]][b]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[F₀[]][F₀[b]]:[F₀[Suc[a]]]]]"
        ],
        [
          "conclusion",
          "[Lim[]][[a]:[[H[]][H[Lim[a]]]:[H[:[Ord[a]][M[Empty][a]][[x][M[x][a]]:[M[Suc[x]][a]]]]]]]"
        ],
        [
          "conclusion",
          "[[a][Lim[a]]:[Ord[a]][M[Empty][a]][[x][M[x][a]]:[M[Suc[x]][a]]]]"
        ],
        [
          "conclusion",
          "[[a][Ord[a]][M[Empty][a]][[x][M[x][a]]:[M[Suc[x]][a]]]:[Lim[a]]]"
        ],
        [
          "conclusion",
          "[[a][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][[[F₀[]][F₀[a]]:[F₀[Empty]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[M[Empty][a]]]"
        ],
        [
          "conclusion",
          "[[a][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][[[F₁[]][F₁[a]]:[F₁[Empty]]]:[[R₁[]][u₁]:[R₁[u₁]]]][[:[b][Ord[b]][[F₀[]][F₀[a]]:[F₀[Suc[b]]]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[Lim[a]]]"
        ],
        [
          "conclusion",
          "[[a][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][[[F₁[]][F₁[a]]:[F₁[Empty]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[[R₁[]][u₁][[:[b][Ord[b]][[F₀[]][F₀[a]]:[F₀[Suc[b]]]]]:[R₁[u₁]]][[Lim[a]]:[R₁[u₁]]]:[R₁[u₁]]]]"
        ],
        [
          "conclusion",
          "[[a][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]]:[[R₂[]][u₂][[[F₀[]][F₀[a]]:[F₀[Empty]]]:[R₂[u₂]]][[[R₁[]][u₁][[:[b][Ord[b]][[F₀[]][F₀[a]]:[F₀[Suc[b]]]]]:[R₁[u₁]]][[Lim[a]]:[R₁[u₁]]]:[R₁[u₁]]]:[R₂[u₂]]]:[R₂[u₂]]]]"
        ],
        [
          "conclusion",
          "[[a][Ord[a]]:[Sub[Big[a]][a]]]"
        ],
        [
          "conclusion",
          "[[a][Ord[a]]:[[F₀[]][F₀[Big[Suc[a]]]]:[F₀[a]]]]"
        ],
        [
          "conclusion",
          "[[a][b][Ord[a]][Ord[b]][[F₀[]][F₀[Suc[a]]]:[F₀[Suc[b]]]]:[[F₀[]][F₀[a]]:[F₀[b]]]]"
        ],
        [
          "conclusion",
          "[[a][Lim[a]]:[[F₀[]][F₀[Big[a]]]:[F₀[a]]]]"
        ],
        [
          "conclusion",
          "[[a][x][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][Ord[x]][Sub[x][a]]:[M[x][Suc[a]]]]"
        ],
        [
          "conclusion",
          "[[a][Ord[a]]:[[[F₀[]][F₀[Suc[a]]]:[F₀[Empty]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[a][Lim[a]]:[[[F₀[]][F₀[a]]:[F₀[Empty]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][Lim[a]][Ord[b]]:[[[F₀[]][F₀[a]]:[F₀[Suc[b]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]]"
        ],
        [
          "conclusion",
          "[[a][b][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[b]][M[a][b]]:[M[Suc[a]][Suc[b]]]]"
        ],
        [
          "conclusion",
          "[[a][b][Ord[a]][Ord[b]][M[Suc[a]][Suc[b]]]:[M[a][b]]]"
        ],
        [
          "conclusion",
          "[[P[]][x][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[x]][P[x]][[y][M[y][x]]:[[P[y]]:[[R₁[]][u₁]:[R₁[u₁]]]]]:[[z][Ord[z]][P[z]]:[Sub[x][z]]]]"
        ],
        [
          "conclusion",
          "[[P[]][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][:[a][Ord[a]][P[a]]]:[:[b][Ord[b]][P[b]][[z][Ord[z]][P[z]]:[Sub[b][z]]]]]"
        ],
        [
          "conclusion",
          "[[A][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][[x][M[x][A]]:[Ord[x]]][:[x][M[x][A]]]:[M[Core[A]][A]][[z][M[z][A]]:[Sub[Core[A]][z]]]]"
        ],
        [
          "conclusion",
          "[[a][A][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][Sub[A][a]][[[F₀[]][F₀[A]]:[F₀[Empty]]]:[[R₁[]][u₁]:[R₁[u₁]]]]:[M[Core[A]][A]][[z][M[z][A]]:[Sub[Core[A]][z]]]]"
        ],
        [
          "conclusion",
          "[[P[]][a][[x₀][X₀[]][[[X₀[x₀]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[[R₀[]][u₀]:[R₀[u₀]]]]:[X₀[x₀]]][Ord[a]][P[Empty]][[x][Ord[x]][P[x]]:[P[Suc[x]]]][[l][Lim[l]][[y][M[y][l]]:[P[y]]]:[P[l]]]:[P[a]]]"
        ],
        [
          "conclusion",
          "[Unit][[H[]][H[Unit]]:[H[Suc[Empty]]]]"
        ],
        [
          "conclusion",
          "[Two][[H[]][H[Two]]:[H[Suc[Unit]]]]"
        ],
        [
          "conclusion",
          "[Ord[Unit]]"
        ],
        [
          "conclusion",
          "[Ord[Two]]"
        ]
      ]
    }
  ]
}
