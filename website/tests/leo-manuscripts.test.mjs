// Differential reader test. This checks command extraction and the exact
// source ranges. Full proofs, their evidence and Python replay are checked
// separately by editor_leo_{math,structure,rewrites}.py.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../public/assets/argument-parser.js';

const samples={
 'Principles_before_publication_check_2026-12-26': [
  ["x, y, z, X(), Y(), Z()", "(X(x) or Y(y)), (X(x) implies Z(z)), (Y(y) implies Z(z))", "Theorem 1.5", "x, y, z, X(), Y(), Z()", "if X(x) or Y(y) then Z(z)"],
 ],
 Posets_v3: [
  ["x, y", "M(x,Dom(P)), M(y,Dom(Q))", "adjunction", "f, g, P, Q, x, y", "Below(Q,Val(f,x),y) iff Below(P,x,Val(g,y))"],
  ["f, g, P, Q, t, b", "LF(f,g,P,Q), RF(f,g,P,Q), Top(P,t), Bot(Q,b)", "Frobenius at the top", "f, g, P, Q, t", "LM(f,g,P,Q,t)"],
  ["x", "M(x,Dom(Part(P,S)))", "substitution rule for equality", "Dom(Part(P,S)), S, M(x,)", "M(x,S)"],
  ["f, g, A, B", "Law of Excluded Middle, Rel(f,A,B), Rel(g,B,A)", "fixed point of the double complement", "f, g, A, B, calling the witness X₀", "X₀ and Sub(X₀,A) and X₀ = Diff(A,Image(g,Diff(B,Image(f,X₀))))"],
 ],
 Ordinals_v8_ADA: [
  ["j, k", "Trans(j), M(k, j)", "transitivity data", "j", "j is a set and (for any b, M(b, j) implies Sub(b, j))"],
 ],
 Functions_v5_ADA: [
  ["j, k, l", "Functional(j), Edge(j, k, l)", "Relations.edge data", "j, k, l", "j is a set and k is a set and l is a set and M(Op(k, l), j)"],
  ["j, k, l", "Functional(k), Functional(j), M(l, Dom(k)), M(Val(k, l), Dom(j))", "value at a point of the domain", "k, l", "(Val(k, l)) is a set and Edge(k, l, Val(k, l))"],
  ["j, k, l, m", "Fun(j, l, m), Fun(k, m, l), Comp(k, j) = Id(l), Comp(j, k) = Id(m)", "functions with a one-sided inverse", "k, j, l, m", "Inj(j, l, m) and Surj(k, m, l)"],
 ],
 Peano_Arithmetic_Predicate_Induction_v3: [
  ["n", "N(n)", "reflexivity of equality", "Zero", "Zero = Zero"],
  ["a", "N(a), a ≠ Zero", "predecessor", "a, calling the witness k₁₁₉", "k₁₁₉ and N(k₁₁₉) and a = Succ(k₁₁₉)"],
  ["b", "N(b)", "multiplying by zero", "Zero", "Times(Zero,Zero) = Zero"],
 ],
 Foundations_of_Analysis_I_v5: [
  ["x", "M(x,Real), P(x), Rlt(Abs(Radd(x,Neg(a))),δ₉)", "[6.82.2]#3", "x", "M(F(x),Real)"],
  ["P(), F(), a, d", "Diff(P(),F(),a,d)", "derivative at a real point", "P(), F(), a, d", "M(a,Real) and M(d,Real)"],
  ["x", "M(x,Real), Cut(Z,a,x)", "puncture from a name", "P(), Z, a, x", "Cut(P(),a,x)"],
  ["x, n, k", "M(x,Real), M(n,Nat), Rlt(Abs(x),n), M(k,Nat), Le(n,k)", "order witness", "n, k, calling the witness j₃₀₁₁", "j₃₀₁₁ and M(j₃₀₁₁,Nat) and Plus(n,j₃₀₁₁) = k"],
 ],
 Cardinals_v9: [
  ["u", "M(u,D)", "the starting points", "f, g, D, u", "Reach(f,g,D,Empty,u)"],
  ["A, B", "Emb(A,B)", "comparison by injection#2", "A, B", "Emb(A,B) = (there exists f such that Inj(f,A,B))"],
  ["y", "M(y,B)", "[7.56.1]#8", "y, calling the witness x₁", "x₁ and M(x₁,A) and F(x₁) = y"],
  ["A, a", "Law of Excluded Middle, Card(a), Same(A,a)", "sethood from equinumerosity", "A, a", "A is a set and a is a set"],
  ["A", "Law of Excluded Middle, A is a set", "an ordinal too large to embed", "A", "(there exists a such that Ord(a) and ¬(Emb(a,A)))"],
  ["b", "b is a set, (for any x, if M(x,l) then Sub(Aleph(x),b))", "upper bound at a limit index", "l, b", "Sub(Aleph(l),b)"],
 ],
 Relations_v5_ADA: [
  ["j, k", "j is a set, k is a set", "Kuratowski pair", "j, k", "Op(j, k) = Pair(One(j), Pair(j, k))"],
 ],
 Equivalence_Relations_v1: [
  ["R, A, C, y", "Eqv(R,A), M(C,Quot(A,R)), M(y,C)", "representative of a class", "R, A, C, calling the witness a₁₄", "a₁₄ and M(a₁₄,A) and C = Cl(R,a₁₄)"],
 ],
 Abstract_Ordinals_Anna_v4: [
  ["j, k", "Cut(j, k)", "the cut at a successor", "j, k", "Cut(j, k) = (k = j or Le(Succ(k), j))"],
  ["j", "Vac(j)", "predicate with no instances", "j", "Vac(j) = (we have O(j) and false)"],
 ],
};

// Read only the ten source manuscripts, when explicitly requested. Normal
// checkouts carry a small, fixed cross-section including difficult names.
function extract(title){
 const raw=readFileSync(join(process.env.LEO_MANUSCRIPTS,title+'.ada'),'utf8');
 const heads=new Map();
 const pair=/^Let ([^.\n]{1,70}?) be such that ([^.\n]{2,70})\. (?:\[[.\d]+\] )?Conclude by ((?:(?!\. )[^:\n]){1,60}) with ([^:.\n]{1,59}): ([^:.\n]{2,72})\./;
 for(const line of raw.split(/\r?\n/)){
   const hit=pair.exec(line.trim());
   if(hit)heads.set(JSON.stringify(hit.slice(1)),hit.slice(1))
 }
 return [...heads.values()]
}

function commands(sentence,title){
 // Give the two forms the same isolated reference address. This test
 // neither assumes nor checks the donor theory's original dependencies.
 const raw='Theory 1 (Reading).\nFormulators 1.1. a, P(), Q().\nAxiom 1.2'+
   (title?' ('+title+')':'')+'. If P(a) then Q(a).\nTheorem 1.3. If P(a) then Q(a).\nProof. '+sentence+' QED.';
 const {rows,proofPlan}=globalThis.ADAArgumentParser(raw,[],{writer:'leo'});
 for(const step of rows[4].paragraph.steps){
   assert.equal(raw.slice(step.from,step.to),step.raw);
   if(step.raw.includes('(Conclusion 1)')){
     assert.equal(step.mark?.role,'Conclusion',sentence);
     assert.equal(step.raw.slice(step.mark.from,step.mark.to),'(Conclusion 1)',sentence)
   }
 }
 return proofPlan(rows).lines.slice(5,-2).map(s=>s.trim().replace(/\uFE01$/,'')
   .replace(/^Conclude /,'conclude ').replace(/^Assume /,'assume ').replace(/\s+/g,' '))
}

function canonicalArguments(text){
 let depth=0;
 return text.replace(/[()]|, */g,t=>{
   if(t==='(')depth++;
   if(t===')')depth--;
   return t.startsWith(',')&&!depth?' and ':t
 }).replace(' and calling ',' calling ')
}

function checkPair([vars,premise,rule,args,result],named){
 const title=named?rule:'',reference=title||'Axiom 1.2',reason=reference+' with '+args;
 const start='Let '+vars+' be such that '+premise,input=vars+', '+premise;
 const explicit=commands(start+'. Conclude by '+reason+': '+result+'.',title);
 assert.equal(explicit.length,2);
 assert.match(explicit[0],/^assume /);
 assert.match(explicit[1],/^conclude by @3 with /);
 explicit[1]=explicit[1].replace(' with '+args+':',' with '+canonicalArguments(args)+':');
 // First six exhaust the permutations of assumption, conclusion and reason.
 const rewrites=[
   'Assuming '+input+', we can derive '+result+' by '+reason+'.',
   'We obtain '+result+' by '+reason+' under the assumption that '+input+'.',
   'By '+reason+', assuming '+input+', we infer '+result+'.',
   'Supposing '+input+', by '+reason+' we deduce that '+result+'.',
   'We get '+result+' by assuming '+input+' since '+reason+'.',
   'By '+reason+' we get '+result+' assuming '+input+'.',
   start+', we obtain '+result+' by '+reason+'.',
   start+'; by '+reason+' we conclude that '+result+'.',
   start+'. By '+reason+', we infer '+result+'.',
   start+'. Hence '+result+' by '+reason+'.',
   start+'. We get '+result+' using '+reason+'.',
   start+'. We therefore deduce '+result+' by applying '+reason+'.'
 ];
 for(const sentence of rewrites)assert.deepEqual(commands(sentence,title),explicit,sentence);
 // Keep the preceding assumption to catch accidental continuation of it.
 // Test the citation independently of explicit specialisation inputs.
 const cited=[explicit[0],'conclude by @3: '+result.replace(/\s+/g,' ')];
 let readings=rewrites.length;
 for(const keyword of ['By','From']){
   const before=keyword+' '+reference+', ',after=' '+keyword.toLowerCase()+' '+reference;
   for(const verbal of [false,true]){
     // Cross the placement of the label with both forms of the conclusion.
     const label=named!==verbal;
     const prefix=(label?'(Conclusion 1) ':'')+before+(verbal?'we have ':'')+result;
     const suffix=(verbal?'We have ':'')+result+after+(label?' (Conclusion 1)':'');
     for(const statement of [prefix,suffix]){
       const sentence=start+'. '+statement+'.';
       assert.deepEqual(commands(sentence,title),cited,sentence);
       readings++
     }
   }
 }
 return readings
}

for(const [title,fixtures] of Object.entries(samples)){
 const pairs=process.env.LEO_MANUSCRIPTS?extract(title):fixtures;
 test(title+' preserves deductions with explicit and implicit conclusion starters',t=>{
   assert.ok(pairs.length);
   let readings=0;
   for(const pair of pairs){
     readings+=checkPair(pair,false);
     if(/^[A-Za-z][A-Za-z' -]+$/.test(pair[2]))readings+=checkPair(pair,true)
   }
   t.diagnostic(pairs.length+' pairs, '+readings+' readings')
 })
}
