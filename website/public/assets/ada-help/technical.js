'use strict';
// Writing help. The short manuscripts follow the public Tutorial and Masterclass.
// No user manuscript, proof-search result or running editor session is consulted.
(globalThis.AdaSources ||= {}).technical = function* () {
  const code = x => '`' + x + '`';
  const manuscript = (...lines) => code(lines.join('\n'));
  const t = 'Theory 1 (Tiles).', vocab = 'Formulators 1.1. a, () is square, () is rectangular.';
  const square = 'Axiom 1.2. For any x, if x is square then x is rectangular.';
  const given = 'Axiom 1.3. a is square.', result = 'Theorem 1.4. a is rectangular.';
  const apply = 'Conclude by Axiom 1.2 with a: a is rectangular.';
  const tiles = manuscript(t,vocab,square,given,result,apply,'QED.');
  const choir = manuscript('Theory 1 (Choir).','Formulators 1.1. Sings(), Rehearses(), Knows().',
    'Axiom 1.2. For any x, if Sings(x) then Rehearses(x).',
    'Axiom 1.3. For any x, if Rehearses(x) then Knows(x).',
    'Theorem (the choir knows the song) 1.4. For any x, if Sings(x) then Knows(x).',
    'Let x be such that Sings(x).','Conclude by Axiom 1.2 with x: Rehearses(x).',
    'Conclude by Axiom 1.3 with x: Knows(x).','We have shown that for any x, if Sings(x) then Knows(x).','QED.');
  const eq = manuscript('Theory 1 (Three names).','Theorem 1.1. For any x, y, z, if x = y, y = z then x = z.',
    '[1.1.1] Let x, y, z be such that x = y, y = z.','Let F() be such that F(x).',
    'Conclude by [1.1.1]#4 with F(): F(y).','Conclude by [1.1.1]#5 with F(): F(z).','We have shown x = z.',
    'We have shown that for any x, y, z, if x = y and y = z then x = z.','QED.');
  const witness = manuscript('Theory 1 (A night alert).','Formulators 1.1. Flare(), Alert(), tonight.',
    'Axiom 1.2. For any x, if Flare(x) then Alert(tonight).','Axiom 1.3. There exists x such that Flare(x).',
    'Theorem 1.4. Alert(tonight).','Conclude by Axiom 1.3, calling the witness w: w and Flare(w).',
    'Conclude by Axiom 1.2 with w: Alert(tonight).','QED.');
  const definition = 'Definition 1.2 (readiness). For any y, Ready(y) iff (Warm(y) and Damp(y)).';
  const forward = 'Conclude by the forward direction of readiness with t: Warm(t) and Damp(t).';
  const reverse = 'Conclude by the reverse direction of readiness with t: Ready(t).';
  const trays = ['Theory 1 (Seed trays).','Formulators 1.1. t, Ready(), Warm(), Damp().', definition];
  const unpack = manuscript(...trays,'Axiom 1.3. Ready(t).','Theorem 1.4. Warm(t).',forward,'Conclude Warm(t).','QED.');
  const pack = manuscript(...trays,'Axiom 1.3. Warm(t).','Axiom 1.4. Damp(t).','Theorem 1.5. Ready(t).',reverse,'QED.');
  const name = manuscript('Theory 1 (Powers).','Formulators 1.1. M(,).',
    'Theorem-Definition 1.2 (squaring). Square(x) = M(x,x).','Introduce Square(x) = M(x,x).','QED.');
  const separate = manuscript('Theory 1 (Checking a proof).','Formulators 1.1. P(), Q().',
    'Argument 1.2 (First argument).','Assume x, P(x).','Conclude P(x).','QED.',
    'Theorem (Identity for P) 1.3. For any z, if P(z) then P(z).','Proof of Theorem 1.3 by Argument 1.2.');
  const indirect = manuscript('Theory 1 (A missing star).','Formulators 1.1. Bright(), Near(), Listed().',
    'Axiom 1.2. For any x, if Bright(x), Near(x) then Listed(x).',
    'Theorem 1.3. For any x, if Listed(x) is false then (Bright(x) and Near(x)) is false.',
    '[1.3.1] Let x be such that Listed(x) is false.','Assume Bright(x) and Near(x).',
    'Conclude by Axiom 1.2 with x: Listed(x).','Conclude by [1.3.1]#2: contradiction.',
    'We have shown (Bright(x) and Near(x)) is false.',
    'We have shown that for any x, if Listed(x) is false then (Bright(x) and Near(x)) is false.','QED.');
  const cases = manuscript('Theory 1 (Two ways in).','Formulators 1.1. Bright(), Near(), Listed().',
    'Axiom 1.2. For any x, if Bright(x) then Listed(x).','Axiom 1.3. For any x, if Near(x) then Listed(x).',
    'Theorem 1.4. For any x, if Bright(x) or Near(x) then Listed(x).',
    '[1.4.1] Let x be such that Bright(x) or Near(x).','Assume Bright(x).','Conclude by Axiom 1.2 with x: Listed(x).',
    'We have shown that if Bright(x) then Listed(x).','Assume Near(x).','Conclude by Axiom 1.3 with x: Listed(x).',
    'We have shown that if Near(x) then Listed(x).','Conclude by [1.4.1]#2 with Listed(), x: Listed(x).',
    'We have shown that for any x, if Bright(x) or Near(x) then Listed(x).','QED.');
  const route = manuscript('Theory 1 (Island ferries).','Formulators 1.1. Route(,).',
    'Axiom 1.2 (reverse a trip). For any x, y, if Route(x,y) then Route(y,x).',
    'Axiom 1.3 (join two trips). For any x, y, z, if Route(x,y), Route(y,z) then Route(x,z).',
    'Lemma 1.4 (round trip). For any x, y, if Route(x,y) then Route(x,x).','Let x, y be such that Route(x,y).',
    'Conclude by Axiom 1.2 with x, y: Route(y,x).','Conclude by Axiom 1.3 with x, y, x: Route(x,x).',
    'We have shown that for any x, y, if Route(x,y) then Route(x,x).','QED.');
  const cite = 'Conclude by four sides with a: a has four sides.';
  const sprout = manuscript('Theory 1 (Greenhouse).','# Section (Seed trays):','Formulators 1.1. s, t, In(,), Warm(), Damp(), Sprouts().',
    'Axiom 1.2. In(s,t).','Axiom 1.3. Warm(t).','Axiom 1.4. Damp(t).',
    'Axiom 1.5 (germination). For any x, y, if In(x,y), Warm(y), Damp(y) then Sprouts(x).',
    'Theorem (first shoot) 1.6. Sprouts(s).','Conclude by germination with s, t: Sprouts(s).','QED.');
  const txt = s => s.replaceAll('~','`');
  function card(q,labels,answer,example,why,show='Show me an example',explain='Why does this work?'){
    const aliases=labels.split('|').map(x=>/[?.!]$/.test(x)?x:x+'?');
    const sample=txt(example), detail=txt(why);
    return {q,aliases,a:txt(answer),replies:[[show,sample,[[explain,detail]]],[explain,detail,[[show,sample]]]]};
  }

  // Frequent writing questions come first. A follow-up can always switch
  // between a concrete worked example and the reasoning behind that example.
  yield card('How do I write a theorem?','How do I state a theorem|How do I add a theorem|What is the syntax for a theorem|Can you show me a theorem example',
    'Start with ~Theorem~, an optional name, its number and a full stop. Write the statement, then put your proof underneath. For example, ~Theorem (first shoot) 1.6. Sprouts(s).~',sprout,'A theorem needs evidence. The greenhouse rule and its three established conditions give the last sentence of the proof.');
  yield card('How do I write a proof?','How do I prove a theorem|How do I start a proof|Can you help me write my first proof|How do I write a proof in ADA',
    'Put your argument immediately below the theorem. Use ~Conclude by~ to cite a rule, state its result after a colon and end with ~QED.~ Here is a complete first proof.\n'+tiles,choir,'The rule takes any square to a rectangle. Its input is ~a~ because the other axiom supplies exactly ~a is square~.','Show a proof in two steps','Why use Axiom 1.2?');
  yield card('How do I write a theory?','How do I start a theory|How do I create a mathematical theory|What is the basic structure of an ADA theory|How do I formalize a theory',
    'Begin with ~Theory 1 (Tiles).~ Declare the vocabulary with ~Formulators~, list the axioms, then state and prove the first theorem. Try this short manuscript.\n'+tiles,sprout,'An axiom supplies a starting fact or rule. Every theorem should follow from what you already have, including any earlier verified results.','Show a named rule','What belongs in an axiom?');
  yield card('How do I write an axiom?','How do I add an axiom|How do I assume a starting fact|How do I state an axiom in ADA|What syntax does an axiom use',
    'Write ~Axiom 1.2. Warm(t).~ after declaring ~Warm()~ and ~t~. For a rule, include the parameters and conditions in the sentence.',sprout,'The first three axioms state observations. The fourth describes what follows whenever those observations hold for a seed and a tray.');
  yield card('How do I write a lemma?','How can I add a lemma|Can I prove a helper result|What is a lemma used for|How do I name a lemma',
    'Use ~Lemma 1.4 (round trip). For any x, y, if Route(x,y) then Route(x,x).~ Supply a proof just as you would for a theorem.',route,'A lemma gives later proofs a short way to reuse several steps. Here the short name is ~round trip~.');
  yield card('How do I write a conjecture?','Can I leave a theorem unproved|How do I record an open conjecture|How do I pose an open question|What does Conjecture mean',
    'Write ~Conjecture 1.4. a is rectangular.~ to record the question. Change the heading to ~Theorem~ and provide a proof when you solve it.',tiles,'A conjecture records a goal. It cannot supply evidence to another proof.','Show the solved version','Can I cite a conjecture?');
  yield card('How do I write a corollary?','How can I add a corollary|How do I state a consequence|What is the syntax for Corollary|Can a corollary have a proof',
    'Write ~Corollary 1.4. a is rectangular.~ and give the deduction that makes the consequence immediate. You can try this in place of the theorem heading below.',tiles,'A short consequence still has a proof obligation. Cite the already available fact or rule that justifies it.');
  yield card('How do I state a proposition?','How do I write a proposition|Can I use Proposition instead of Theorem|How do I prove a proposition|What is a proposition heading',
    'Use the heading ~Proposition 1.4. a is rectangular.~ followed by a proof. In the example, replace just the word ~Theorem~ with ~Proposition~.',tiles,'The choice of title conveys how you want readers to regard the result. The checker still needs its supporting steps.');
  yield card('How do I turn a conjecture into a theorem?','How can I promote a conjecture|I have proved a conjecture, what next|How do I change Conjecture to Theorem|Can a conjecture become a theorem',
    'Change the heading, retain the exact claim and insert the complete argument. Finish with ~QED.~ and check the proof.',sprout,'In the greenhouse, ~Sprouts(s)~ follows only after all three hypotheses of germination are available.');
  yield card('How do I give a theorem a name?','How do I label a theorem|How do I title a result|Can I use a name instead of a number|How do I write a named theorem',
    'Put the name in parentheses, for instance ~Theorem (first shoot) 1.6. Sprouts(s).~ Choose a name that distinguishes the result from earlier ones.',sprout,'The phrase ~germination~ identifies the rule to apply. The name ~first shoot~ belongs to the result established by that application.');
  yield card('How do I cite an earlier theorem?','How do I use a theorem in a proof|How do I reference a lemma|Can I cite a theorem by name|How do I apply a proved result',
    'Use the name or full numbered reference after ~Conclude by~. For a lemma named four sides, write '+code(cite),route,'In the ferry example, once ~Route(a,b)~ is available, ~Conclude by round trip with a, b: Route(a,a).~ uses the finished lemma.','Show a reusable lemma','How do I cite round trip?');
  yield card('How do I link an argument to a theorem?','How does Proof of work|How do I use Proof of Theorem by Argument|How do I attach a separate proof|Can I prove something before stating it',
    'End the separate argument, state the theorem and add ~Proof of Theorem 1.3 by Argument 1.2.~ Both references must point to the intended statements.',separate,'Bound letters may change from ~x~ to ~z~. The hypothesis and conclusion still need to match.','Show a linked proof','Must the letters match?');
  yield card('How do I write an argument?','How do I start an Argument|What is an argument block|Can I write a standalone derivation|How do I give a proof its own number',
    'Give a separate proof an ~Argument~ heading, supply its assumptions and conclusions and close it with ~QED.~ Link it to the matching theorem if needed.',separate,'The closing argument records a rule from the stated assumptions to its conclusion. The final ~Proof of~ line checks the link.');
  yield card('How do I choose between writing an axiom and proving a theorem?','Which statements need proof|Should I use Axiom or Theorem|Can I assume my goal as an axiom|Do axioms have proofs',
    'An axiom sets a starting assumption. A theorem asks for a deduction from the available assumptions and results. Making the desired result an axiom changes the theory.',tiles,'Here the square rule and the fact about ~a~ are assumptions. Rectangularity is the result we derive.');
  yield card('How do I write a section heading?','How do I add sections to a theory|How do I organize my proof into sections|What is section syntax|How do I insert a subsection',
    'In a named v65 theory, give each heading a line of its own. Write ~Section (Seed trays).~ and then ~Subsection (Observations).~.',
    manuscript('Theory (Greenhouse).','Section (Seed trays).','Subsection (Observations).','End Subsection.','End Section.'),
    'An axiom or formulator introduced here stays local. Results used outside carry all assumptions from the scopes they leave.');
  yield card('How do I inherit an earlier theory in the same file?','How do I write Inherit Theory 1|Can I use one theory inside another|How do I reuse definitions in a second theory|How do I refer to the preceding theory',
    'Start a new numbered theory, then write ~Inherit Theory 1.~ The second theory can use the public results of the first.',unpack+'\nAppend these lines.\n'+manuscript('Theory 2 (New trays).','Inherit Theory 1.','Axiom 2.1. Ready(t).','Theorem 2.2. Warm(t).',forward,'Conclude Warm(t).','QED.'),'A named definition remains available in the new theory. Its private proof lines do not become your local assumptions.');

  // Vocabulary, binders and notation.
  const declare = code('Formulators 1.1. s, t, In(,), Warm(), Damp(), Sprouts().');
  const vocabulary = 'Here ~s~ is a name, ~Warm()~ takes one input and ~In(,)~ takes two. The vocabulary alone supplies no fact about any of them.';
  yield card('What is a formulator?','What are formulators in ADA|What does Formulators mean|What is a formula template|Can a symbol have slots',
    'A formulator is a pattern with zero or more places to fill. For instance, ~Warm()~ becomes ~Warm(t)~ when you fill its slot with ~t~.',declare,vocabulary,'Show a declaration','How do I count slots?');
  yield card('How do I declare formulators?','How do I add a formulator|How do I introduce new symbols|How do I declare my vocabulary|How do I write the Formulators line',
    'List your patterns on a ~Formulators~ line, separating them with commas. Leave the argument slots empty.\n'+declare,sprout,vocabulary);
  yield card('How do I declare a constant?','How do I introduce a constant symbol|What is a nullary formulator|How do I write a zero place symbol|Can I use a fixed name',
    'A fixed name has no slots. Declare ~Formulators 1.1. a, P().~ You can now refer to ~a~ in ~P(a)~.',tiles,'The symbol ~a~ designates a fixed input throughout this theory. In contrast, ~For any x~ makes a parameter for the statement that follows.');
  yield card('How do I write a unary predicate?','How do I write P(x)|How do I declare a property|How does a one place formulator work|How do I write a predicate in ADA',
    'Use ~P()~ in a declaration and ~P(x)~ for the property applied to an object. For example, ~Formulators 1.1. t, Warm().~ and ~Axiom 1.2. Warm(t).~',declare,vocabulary);
  yield card('How do I write a binary relation?','How do I declare R(x,y)|What does R(,) mean|How do I define a two place relation|How do I declare two inputs',
    'Declare ~Formulators 1.1. R(,).~ Then use ~R(x,y)~ with the two inputs in order. State the laws of the relation separately.',route,'A relation need not be symmetric or transitive. The two ferry axioms explicitly give those properties to ~Route(,)~.');
  yield card('How do I declare a ternary formulator?','How do I write three arguments|How do I write a three place relation|How many commas give three slots|How can I express Via(x,y,z)',
    'Use ~Via(,,)~ in the declaration. Write ~Via(x,y,z)~ for the filled expression.',manuscript('Theory 1 (Routes).','Formulators 1.1. Hop(,), Via(,,).','Definition 1.2 (via). For any x, y, z, Via(x,y,z) iff (Hop(x,y) and Hop(y,z)).'),'The first and last inputs are the endpoints. Keeping the middle station explicit lets later proofs refer to it.');
  yield card('How do I declare a function?','How do I write a function symbol|How do I write f(x)|Can a formulator be an operation|How can I introduce a unary operation',
    'Declare ~F()~ and use expressions such as ~F(x)~ or ~F(F(x))~. For a binary operation declare ~M(,)~. Give any intended laws explicitly.',name,'A symbol for forming terms does not prove a set-theoretic function exists. To discuss functions as sets, use the definitions of the inherited theory.');
  yield card('How do I use infix notation?','How do I type x ≤ y|How do I declare an infix relation|Can I put a symbol between two terms|How do I write mathematical notation',
    'Write an empty slot on each side of the relation, as in ~Formulators 1.1. () ≤ ().~ Then type ~x ≤ y~.',manuscript('Theory 1 (Order).','Formulators 1.1. () ≤ ().','Axiom 1.2 (reflexivity). For any x we have x ≤ x.'),'The symbol determines how to write the relation. Its behaviour comes from your axioms or definitions.');
  yield card('How do I use words in a formulator?','Can I write x is square|How do I write English predicates|How can I declare a phrase|How do I put a slot before the words',
    'Use ~() is square~ as the pattern. Once you declare it, you can write ~a is square~ or introduce a variable with ~Let x be such that x is square.~',tiles,'The slot tells the parser which part is the subject. The words following it belong to the pattern.');
  yield card('Can I see examples of different arities?','How many arguments does a formulator have|How do I count argument slots|What does wrong arity mean|Are P and P() different',
    'Arity counts input slots. ~P~ has none, ~P()~ has one, ~P(,)~ has two. Check each use against the declared shape.',declare,vocabulary);
  yield card('How do I pin a formulator across statements?','How does pinning work|What is an unpinned variable|How can occurrences share a symbol|Why are identical names not connected',
    'A declaration ties occurrences of a formulator together within its scope. For a shared property, declare ~P()~ before using it in separate statements.',manuscript('Theory 1 (Shared vocabulary).','Formulators 1.1. P(), Q().','Axiom 1.2. For any x, if P(x) then Q(x).'),'Matching spelling alone does not connect independent unpinned occurrences. The common declaration and the number of slots matter.');
  yield card('How do I introduce a variable?','How do I let x be arbitrary|How do I write Let x|How do I bind a fresh variable|How can I use y in a proof',
    'Use ~Let x be arbitrary.~ inside a proof. To assume a condition at the same time, use ~Let x be such that P(x).~',choir,'The opening line gives a local name. Closing that argument turns the statement about it into a general result.');
  yield card('How do I quantify over a predicate?','Can a property be a variable|How do I say for any P()|How can I bind a one place formulator|How do I assume an arbitrary property',
    'Preserve the slot when introducing the property. Use ~Let F() be such that F(x).~ in a proof, or ~For any F(), x, if F(x) then F(x)~ in a statement.',eq,'The equality argument works for every property accepting one object. If you select a particular fixed property instead, you prove only that instance.');
  yield card('How do I use a compound term as an input?','How can I substitute F(x) for y|Can I nest function applications|How do I specialize a lemma at a term|Can with take a compound expression',
    'Write the entire expression after ~with~. For the reflexivity rule ~For any x we have x ≤ x~, use ~Conclude by reflexivity with F(x): F(x) ≤ F(x).~',manuscript('Formulators 1.1. () ≤ (), F().','Axiom 1.2 (reflexivity). For any x we have x ≤ x.'),'Both occurrences of the parameter receive the same expression. Work from the outside in when checking the parentheses.');
  yield card('How do I pass a property as an argument?','How do I use an empty slot in with|How do I specialize a predicate parameter|When do I type F() instead of F(x)|How do I write a function argument',
    'Pass the pattern ~F()~ when a rule asks for a one-place property. Pass ~F(x)~ when it asks for that filled expression.',eq,'In the equality chain, ~F()~ supplies the property to transport. The available evidence is the statement ~F(x)~.');
  yield card('How do I use the abstraction arrow?','How do I type ↦|What does the mapping arrow mean in an expression|How can I make a substitution template|How do I specify a changing slot',
    'Write ~(t) ↦ (Via(x,t,z))~ to vary only the middle input. You can also type ~|->~ for the arrow.',code('Conclude by Lemma 1.4 with y, (t) ↦ (Via(x,t,z)): there exists t such that Via(x,t,z).'),'Here Lemma 1.4 is the existential introduction lemma from the witness Masterclass. Filling the slot with ~y~ must recover the known fact ~Via(x,y,z)~.');
  yield card('Can two parameters receive the same input?','Can I repeat a value after with|Are different variable names distinct objects|Can I take z equal to x|Do theorem variables have to be different',
    'Yes. A rule with parameters ~x, y, z~ can receive ~x, y, x~. Check that the hypotheses hold at those inputs.',route,'Joining ~Route(x,y)~ to ~Route(y,x)~ requires precisely that repetition. Distinct parameter names alone give no inequality.');
  yield card('How do I write set membership?','How do I type x ∈ A|What syntax declares membership|Can I use M(x,A)|How do I state that x is an element of A',
    'Follow your theory’s vocabulary. With ~M(,)~ use ~M(x,A)~. With ~() ∈ ()~ use ~x ∈ A~. The two spellings need an explicit connection if both are declared.',manuscript('Theory 1 (Membership).','Formulators 1.1. () ∈ (), () ⊆ ().','Axiom-Definition 1.2 (Subset inclusion). For any x, y, x ⊆ y iff for any z, if z ∈ x then z ∈ y.'),'The displayed example introduces a membership pattern and a rule for inclusion. It does not import any other set axioms.');
  yield card('How do I define a subset relation?','How do I express set inclusion|How can I write A ⊆ B|How do I state every element of A belongs to B|What does subset syntax look like',
    'With ~() ∈ ()~ and ~() ⊆ ()~ declared, use ~Definition 1.2 (inclusion). For any A, B, A ⊆ B iff (for any x, if x ∈ A then x ∈ B).~',code('Conclude by the forward direction of inclusion with A, B: for any x, if x ∈ A then x ∈ B.'),'The forward direction produces a rule for arbitrary elements. Apply it to a particular element once you have its membership in ~A~.');
  yield card('How do I express a type restriction?','How do I say x is a natural number|How do I require that A is a set|How do I restrict a quantifier to a domain|How do I specify the domain of a variable',
    'Use the property provided by the theory. With ~N()~ for natural numbers, write ~For any x, if N(x) then P(x)~. For ~() is a set~, the condition can be ~A is a set~.',code('Let x be such that N(x).'),'The condition travels with the theorem. A later application at ~a~ needs evidence for ~N(a)~.');

  // Giving names, declaring assumptions and structuring an argument.
  yield card('How do I write a definition?','How do I define a new concept|What is the syntax of Definition|How can I define a predicate|Can I define something with iff',
    'Put the concept on the left of ~iff~ and its defining condition on the right. Give it a name for later citations.\n'+code(definition),unpack,'This kind of definition supplies two directions. Its status is an axiom-definition, so choose the condition carefully.');
  yield card('Can you show me an axiom-definition?','How do I write an Axiom-Definition|When is Definition an assumption|What does Definition introduce|How do I define a new law by assumption',
    'An ~Axiom-Definition~ takes its defining statement as part of the theory’s assumptions. A ~Definition~ such as readiness below has this role.',unpack,'If the goal is only to name an expression already available, you can instead prove a theorem-definition by introducing that expression.');
  yield card('How do I prove a theorem-definition?','What is a Theorem-Definition|How do I write a theorem definition|How can I define something without a new axiom|What is the Introduce command',
    'State an equation for a fresh name. Repeat its contents with ~Introduce~ and finish the proof. For a diagonal operation use the following.\n'+name,code('Introduce Opp(x,y) = M(y,x).'),'Only existing symbols and the parameters may occur on the right. The two different parameters in the second example are used in reverse order.','Show a two-input example','Which names can I use?');
  yield card('How do I apply a theorem-definition?','What does squaring#2 mean|How do I unfold a named expression|How do I cite an introduced equation|What part of the definition gives an equality',
    'Select the equation with ~#2~. For the proved definition named squaring, write ~Conclude by squaring#2 with x: Square(x) = M(x,x).~',name,'The first component is the new formulator. The second component is the rule expressing its value.');
  yield card('Why is my definition circular?','Can I use a name in its own introduction|Why does Introduce reject a recursive definition|Can I introduce a function recursively|Why is my naming equation invalid',
    'Check whether the right side already makes sense before the new symbol exists. Replace ~Introduce Square(x) = M(Square(x),x).~ by ~Introduce Square(x) = M(x,x).~',name,'A recursive specification needs its own mathematical justification. A naming step alone cannot establish existence of a solution.');
  yield card('May I repeat or omit parameters in a definition?','Can I use x twice on the right hand side|Can I drop an unused argument|How do I define a projection|Can the two sides of a definition have different arities',
    'Give the new formulator distinct parameter names on the left. On the right you may repeat, reorder or omit them. For example, ~Introduce First(x,y) = x.~',name,'A projection uses one of its two inputs. Squaring uses its one input twice. Both right sides can already be formed.');
  yield card('How do I unfold a definition?','How do I use the forward direction|How do I open a defined predicate|How do I unpack an iff|How do I use a definition from left to right',
    'Starting with ~Ready(t)~, cite the forward direction of readiness. State the whole result before selecting a part.\n'+code(forward),unpack,'The known expression is on the left of the equivalence. The forward rule yields both properties on the right.');
  yield card('How do I fold a definition?','How do I use the reverse direction|How do I apply a definition backwards|How can I derive the defined term|How do I use iff from right to left',
    'Prove each defining condition, then use the reverse direction. Here ~Warm(t)~ and ~Damp(t)~ together justify this step.\n'+code(reverse),pack,'The defining conditions occur on the right. The reverse implication ends at ~Ready(t)~.');
  yield card('How do I write if and only if?','What does iff mean|How do I express an equivalence|Can I use iff|How do I write a biconditional',
    'Use ~iff~ between the two sides and group compound conditions with parentheses. For example, ~Ready(t) iff (Warm(t) and Damp(t))~.',code(definition),'Each direction has its own premises. To prove an equivalence yourself, establish the forward implication and its converse.');
  yield card('How do I prove both directions of an equivalence?','How do I prove an iff|How do I prove the converse|How can I split a biconditional proof|Do I need to prove both directions',
    'For ~P(x) iff Q(x)~, first assume ~P(x)~ and derive ~Q(x)~. Close that implication, start a new subproof with ~Q(x)~, and derive ~P(x)~. Keep the same outer ~x~. With Leo, type ~\\qed~ and then ~\\subproof~ between the two directions. The example uses another writer’s closing sentence.',code('We have shown that if P(x) then Q(x).'),'A proof of the reverse implication cannot keep the initial assumption ~P(x)~ in force. Closing the first subproof removes it.','How do I close the first part?','Why close before the converse?');
  yield card('How do I open a subproof?','How do I start a nested argument|How do I write Assume|When does a subproof begin|How do I indent a proof logically',
    'With Leo, type ~\\subproof~ or ~\\+~ before ~Assume P(x).~ or ~Let x be such that P(x).~. Both instructions on their own stay at the current depth. With other writers, an ordinary ~Assume~ or ~Let~ opens a subproof in a paragraph proof.',indirect,'The inner assumption supplies extra evidence only within its own argument. Discharge it with ~\\qed~ in Leo or with a closing sentence in the example.');
  yield card('How do I close a subproof?','What does We have shown mean|What does This shows that mean with Leo|Does This proves close a subproof|How do I finish a nested proof|How can I discharge an assumption|How do I return to the previous level',
    'With Leo, type ~\\qed~, ~\\-~ or ~QED.~ to return one level. Leo reads “This shows that”, “This proves” and “We have shown” as ~Conclude~ at the current depth. Other writers can close a subproof with ~We have shown that if P(x) then Q(x).~',cases,'Closing the subproof makes its result available in the enclosing argument. If a check fails, Leo tries missing subproof markers in the background. A successful reading appears under Hidden in Fitch. Your words stay as written.');
  yield card('How do I finish a proof?','What does QED mean|Where do I put QED|How can I end my theorem proof|How do I mark a proof as complete',
    'Close any open subproofs, compare the final result to the theorem and add ~QED.~ with the full stop. With Leo, ~QED.~ or ~\\qed~ leaves one level at a time and ends the proof at depth 1.',choir,'The theorem about every singer needs a general implication at the end. An intermediate conclusion about the local ~x~ belongs inside that implication.');
  yield card('How do I add a premise without another subproof?','How do I use Assume moreover|What does Suppose mean|Can I add a second assumption at the same level|How do I extend my assumptions',
    'Use ~Assume moreover, Q(x).~ or ~Suppose Q(x).~ at the current level. For simultaneous conditions you can begin with ~Let x be such that P(x), Q(x).~',code('Let x be arbitrary. Assume further, P(x).'),'With Leo, ~Assume~ and ~Let~ also keep the same depth. With other writers, a plain ~Assume~ starts another level in a paragraph proof.');
  yield card('How do I assume several things at once?','How do I list premises|How do I introduce x y and z|What does Assume we are given do|How do I write a list of assumptions',
    'Introduce the parameters first, then list the conditions separated by commas. For example, ~Let x, y, z be such that x = y, y = z.~',eq,'That step supplies five components, the three parameters followed by the two equations.');
  yield card('How do I write explanatory text in a proof?','How do I add intuition to a proof|Can I add a comment in a proof paragraph|What does This means that do|How do I explain a step informally',
    'Write a sentence beginning ~This means that~ to add intuition within a proof, for example ~This means that x has the property we need.~',code('Conclude P(x).'),'Explanatory prose supplies no evidence. The example conclusion still needs ~P(x)~ available in the proof.','What is a checked step?','Can the explanation prove anything?');
  yield card('How do I read a Fitch proof?','How does Fitch indentation work|What do the vertical lines of a proof mean|What is in scope at a proof line|What does proof depth mean',
    'Follow the nested blocks. A premise remains available inside its own block and the arguments within it. When you leave a block you can use its closed result.',cases,'In the second case you may rely on ~Near(x)~ and the outer premises. The temporary assumption ~Bright(x)~ from the first case has already been discharged.');
  yield card('How do I write a paragraph proof?','Can I write a proof in sentences|Do I need an Argument heading|How do I prove something directly under its statement|What does a proof paragraph look like',
    'Start on the line after the theorem. End each instruction with a full stop. For example, ~Conclude by Axiom 1.2 with a: a is rectangular. QED.~',tiles,'The immediately preceding claim provides the target. A separate numbered argument with a ~Proof of~ link is also possible.');
  yield card('How can I avoid a variable escaping its scope?','Why can I no longer use x|Can I refer to a closed subproof|Where is a local name available|Why is a former premise missing',
    'Find the ~Let~ that introduced the name and the end of the argument where you introduced it. Use the general statement outside, instantiating it with an object available there.',choir,'Once the singer proof closes, it gives a rule for any singer. The local singer ~x~ is no longer a fixed subject for the next theorem.');

  // Applying rules and diagnosing proof failures.
  yield card('How do I use Conclude by?','How do I apply an axiom|How do I cite a rule|How do I write a conclusion with a reason|How do I make a deduction',
    'Give the rule, then its inputs after ~with~ and its result after a colon. For instance, '+code(apply),tiles,'Substitute ~a~ for the parameter of Axiom 1.2. Its premise is exactly the square fact supplied by Axiom 1.3.');
  yield card('When can I use Conclude without by?','How do I restate a fact|Can I repeat a premise|How do I extract one conjunct|How do I use Conclude on its own',
    'Use a plain conclusion for evidence already available. After obtaining ~Warm(t) and Damp(t)~, you can write ~Conclude Warm(t).~',unpack,'The unpacking rule supplies both parts in one step. Extracting a part does not require a second rule.');
  yield card('What goes after with?','What order do rule inputs follow|How do I fill in the arguments of a rule|How do I specialize an axiom|When do I specify with',
    'Read the parameters in declaration order. In ~For any x, y~ the first input replaces ~x~ and the second replaces ~y~. For germination use ~with s, t~.',sprout,'Interchanging those letters would ask for ~In(t,s)~. The manuscript gives ~In(s,t)~.');
  yield card('What does the colon after a citation mean?','Do I need a colon after with|What goes after Conclude by|How do I state the result of a rule|How do I punctuate a deduction',
    'The colon introduces the result you expect the citation to produce. In '+code(apply)+' the expected result is the rectangularity of ~a~.',tiles,'Changing the sentence after the colon cannot make the rule derive a stronger claim. Check its actual conclusion first.');
  yield card('How do I refer to an earlier proof line?','How do I use square bracket references|Can I number proof steps|How do I cite a local assumption|How do I label a step',
    'Mark the step with a label such as ~[1.1.1]~. Cite that visible label after ~Conclude by~ and select a component if needed.',eq,'The label records the step. Its suffix, for example ~#4~, selects an individual component of that step.');
  yield card('What does #2 mean in a proof?','How do I select a component|What do the hash numbers mean|How do I count parts of an assumption|What does [1.1.1]#4 mean',
    'Count from one, including newly introduced names. In ~[1.1.1] Let x, y, z be such that x = y, y = z.~ the equations are parts four and five.',eq,'The first three components give ~x~, ~y~ and ~z~. Numbering refers to the chosen step, so the same index can mean something different on another line.');
  yield card('How do I repeat a proof step by reference?','How do I use Conclude as in|Can I cite my premise verbatim|How do I restate a labelled line|How do I conclude as in a previous line',
    'For a labelled premise such as ~Assume further, P(x) [1.2.2].~, write ~Conclude as in [1.2.2].~ while it remains in scope.',
    manuscript('Theory 1 (Logic).','Formulators 1.1. P().','Theorem (Identity) 1.2. For any x, if P(x) then P(x).','Let x be arbitrary. Assume further, P(x) [1.2.2].','Conclude as in [1.2.2].','We have shown for any x, if P(x) then P(x). QED.'),'The reference repeats evidence that the assumption already gave you.');
  yield card('How do I start another subproof at the same level?','What does Now let mean|How do I start a sibling argument|Can I close a subproof and begin another|How do I do two parallel cases',
    'With Leo, type ~\\qed~ to leave the first case, then ~\\subproof~ to start the next one. “Now let”, “Now assume” and “Next,” leave the current argument open. Other writers can use ~Now let~ to close one subproof and begin another.',cases,'Both cases share the outer assumptions. Neither case may rely on the other case’s temporary premise.');
  yield card('How do I find the missing step?','What should I prove next|How do I reason backwards from the goal|How do I know which rule to use|I am stuck in the middle of a proof',
    'Look for a rule whose conclusion matches the goal. Substitute the objects you actually need. Among its premises, which one is missing? Make that your next goal.',choir,'To derive ~Knows(x)~, the second rule needs ~Rehearses(x)~. The first rule supplies precisely that from ~Sings(x)~.');
  yield card('How do I chain two implications?','How do I use two rules in succession|How do I prove transitivity of implication|How do I introduce an intermediate conclusion|How do I prove P implies R from P implies Q and Q implies R',
    'Assume the first condition, derive the middle one and use it as input to the second rule. Close the implication from the first condition to the last.',choir,'The intermediate sentence is evidence available to the next application. It need not appear in the final statement.');
  yield card('Why does my conclusion not match the rule?','Why does Conclude by fail|What does unexpected conclusion mean|Why is my stated result rejected|How do I fix a deduction with the wrong result',
    'Substitute the inputs literally and read every output. If the rule concludes two things, record both after the colon before extracting the one you want.',unpack,'The forward direction of readiness gives warmth and dampness. The theorem only asks for warmth. Those are two different stages.');
  yield card('What does a missing premise mean?','Why are the hypotheses not satisfied|How do I supply evidence for a condition|What if a rule lacks an input fact|Why will my axiom not apply',
    'List the instantiated conditions separately and check them in the current scope. A declaration such as ~Warm()~ gives vocabulary. You still need a statement such as ~Warm(t)~.',sprout,'If you omit ~Damp(t)~, the other two observations cannot activate the germination rule.');
  yield card('Why does QED fail?','Why does my proof not match my theorem|How do I fix a proof ending|Why is the theorem unproved after QED|What if the final line is wrong',
    'Compare the final closed result with the whole target, including its quantifiers. Count any ~Let~ or ~Assume~ blocks that still need a closing statement.',eq,'The inner block gives ~x = z~ under two hypotheses. The outer block proves the universal theorem by discharging them.');
  yield card('Why is my theorem awaiting proof?','What does Awaiting proof mean|How can I repair a dependency|Why is an earlier result blocking my proof|Can I cite an unconfirmed lemma',
    'Inspect the first earlier result your argument needs. Finish or repair its proof, then check the dependent argument again.',separate,'If an earlier argument remains open, its proposed conclusion cannot yet serve as established evidence.');
  yield card('How can I shorten a proof?','How can I reduce deductions|How do I write an economical proof|Can I replace repeated reasoning with a lemma|How do I simplify a long proof',
    'Identify a repeated chain, prove it once as a lemma and cite the lemma at each later use. Count the rule applications before and after the change.',route,'With ~Route(a,b)~ known, the round-trip lemma gives ~Route(a,a)~ in a single application. Its proof performed a reversal and a join.');
  yield card('How can I reduce proof depth?','How can I make a proof shallower|What is the sum of deduction depths|How do I remove unnecessary nesting|How do I improve the depth sum',
    'Move an application earlier if all of its inputs were already available before the inner assumption. Make sure the result remains in scope where you use it.',code('Conclude by Axiom 1.3 with x, y, z: Route(x,z).'),'This transitivity step needs ~Route(x,y)~ and ~Route(y,z)~. If you later suppose ~Route(z,w)~, the first join can stay outside that deeper block.','Show a step to move','Which assumptions does it use?');
  yield card('How do I ask for just the next line?','How can I use Then in a proof|What do Thus and Hence mean|Can I ask for a single intermediate step|How do I give a hint inside an argument',
    'State the intermediate result you need. For a named rule Implication, try ~Then Q(a) by Implication.~ with a positive search budget.',
    manuscript('Argument 1. A single step.','Formulators 1.1. P(), Q().','Assume 1.2 (Implication). For any x, if P(x) then Q(x).','Assume 1.3. a, P(a).','Then Q(a) by Implication.','QED.'),'The hint narrows the search to the indicated rule. Keep the explicit successful deduction for a later check without search.');
  yield card('How do I guide Prove with a lemma?','Can I tell ADA which axioms to use|How do I provide proof search hints|Can I choose suggested results for Prove|How do I search for a conjecture using named facts',
    'After the goal use ~by using~ and name earlier results. For instance, ~Prove Conjecture 1.6 by using equality of sets and pairing axiom.~',code('Axiom 1.4 (Pairing axiom). For any x, y, z, z ∈ {x, y} iff z = x or z = y.'),'That citation assumes your theory actually has the named rules. To check each alone, try a smaller intermediate goal.');
  yield card('What does The proof is easy mean?','How do I request a whole proof in words|How do I ask the editor to prove a theorem|What can I type to generate a proof|How does The rest is easy work',
    'At the beginning of an attached proof, ~The proof is easy.~ requests a search for the entire proof. After your own steps, ~The rest is easy.~ asks for a completion.',code('The proof is easy by germination.'),'Use an earlier named result as a hint. The actual premises must already be available. A search request still needs successful steps before the proof can pass independent checking.','How can I add a hint?','Does this count as proof?');
  yield card('Can you check my proof here?','Can you verify my manuscript|Can you run the checker for me|Can you see which proof I am editing|Do you have access to my proof',
    'I can explain proof patterns here. The editor checks the actual manuscript. Open Proof output, locate the first unsuccessful step and compare it with the cited rule.',tiles,'For a checker issue I cannot resolve, type “Report a bug” with a minimal example and the error message. Review the details, then choose Send question.','Give me a small test case','Who can help with a checker error?');

  // Logical rules in the language of the checker.
  yield card('How do I write an implication?','How can I express if P then Q|What is the syntax for implies|How do I state a conditional theorem|How do I write an if then rule',
    'Use ~if P(x) then Q(x)~ inside a statement. For a nested implication use parentheses, as in ~For any x, if P(x) then (Q(x) implies R(x))~.',choir,'The premise before ~then~ is what you must assume in a proof of the rule. The conclusion is what you need to obtain under that assumption.');
  yield card('How do I prove an implication?','How do I discharge the antecedent|How do I prove if P then Q|How do I make a conditional proof|How do I derive a rule from an assumption',
    'Open an argument with the antecedent. Derive the consequent while that premise is available. With Leo, type ~\\qed~ to close the subproof. Other writers can state the implication with ~We have shown~ to close it.',choir,'The conditional result remains available when the temporary hypothesis itself goes out of scope.');
  yield card('How do I write a conjunction?','How do I express logical and|How do I combine two facts|What is the syntax of and|How do I prove two statements together',
    'Combine established facts with ~and~, for example ~Conclude Warm(t) and Damp(t).~ Both parts must be available for that subject.',pack,'In the example the two observations are given separately. The reverse direction of readiness uses them together.');
  yield card('How do I write a disjunction?','How do I express logical or|Can I use or in an assumption|How do I state one alternative or another|Is or exclusive',
    'Use ~Bright(x) or Near(x)~. This permits both conditions to hold. If you need exclusivity, state separately that they cannot both hold.',cases,'The case argument only uses that each alternative suffices for the same conclusion. It does not test which one holds.');
  yield card('How do I prove something by cases?','How do I eliminate a disjunction|How do I use an or premise|How do I split a proof into two cases|How do I use case analysis',
    'Prove the same target under each alternative and close each implication. Apply the original ~or~ premise with the target property and input.',cases,'Both cases yield ~Listed(x)~. That is why the last application uses ~Listed(), x~ after ~with~.');
  yield card('How do I prove a disjunction?','How do I introduce or|What is an arbitrary common consequence|How can I show P or Q|Can I deduce a disjunction without choosing a side',
    'Take an arbitrary common consequence ~R(u)~ of the two alternatives. Assume the two implications to it, derive ~R(u)~ and close the argument as the disjunction.',code('Let R(), u be such that (P(x) implies R(u)), (Q(x) implies R(u)).'),'If you already know ~P(x)~, use the first implication to reach ~R(u)~. Keeping the consequence arbitrary lets you close with ~P(x) or Q(x)~.','Show the opening','What if I know the left side?');
  yield card('How do I write negation?','How do I say that a proposition is false|What does is false mean|How do I negate an expression|Where do I put is false',
    'Append ~is false~. Parentheses decide what you deny. For example, ~(Bright(x) and Near(x)) is false~ rules out the combination.',indirect,'That statement allows a bright distant star or a faint nearby one. It does not identify which of the two properties fails.');
  yield card('How do I prove a negation by contradiction?','How do I derive a contradiction|How do I prove P is false|How do I write proof by contradiction|How do I use a negative premise',
    'Assume the statement you want to refute. Reach a fact already denied and cite the denial to conclude ~contradiction~. Close with the negation of your temporary assumption.',indirect,'To prove a positive statement by refuting its negation you obtain a double negation first. You need a valid way to eliminate it.');
  yield card('How do I eliminate a double negation?','How do I use the law of excluded middle|Can I use LEM in a proof|How do I go from not not P to P|How do I reason classically',
    'Use an available instance of ~Law of Excluded Middle~ for double-negation elimination. For ~R(u)~ supply the object first, then the property, as ~with u, R()~.',code('Let x, y be such that Law of Excluded Middle.'),'Including the law as a hypothesis makes the classical dependence visible. Without an applicable elimination rule, a double negation can be a valid weaker target.');
  yield card('How do I write a universal quantifier?','How do I say for all x|How do I write for any x|How do I quantify several variables|What does For any mean',
    'Begin with ~For any x, y,~ and give a claim involving those parameters. For example, ~For any x, y, if Route(x,y) then Route(y,x).~',route,'A general rule can later receive particular inputs. Start its proof with arbitrary parameters and only the stated hypotheses.');
  yield card('How do I prove a universal statement?','How can I prove something for every object|How do I generalize a proof|What does let x be arbitrary mean|How do I prove for any x',
    'Choose a fresh arbitrary subject, derive the desired result and close with the whole ~for any~ sentence. If the theorem has a condition, introduce that condition with the subject.',choir,'The proof must work for any object meeting those assumptions. Using an extra fact about one particular singer would restrict the result.');
  yield card('How do I write an existential quantifier?','How do I say there exists|How do I express for some x|What is the syntax for existence|How do I state that something exists',
    'Write ~There exists x such that Flare(x).~ With a parameter, use ~For any x, there exists y such that Hop(x,y).~ The output can then depend on the input.',witness,'Swapping the quantifiers would ask for a single output that works for every input. That is generally a stronger assertion.');
  yield card('How do I choose a witness?','How do I use an existential statement|How do I name an existential witness|How do I eliminate there exists|What does calling the witness mean',
    'Cite the existence statement, supply a fresh name and state both the output and its property. For instance, ~Conclude by Axiom 1.3, calling the witness w: w and Flare(w).~',witness,'The existence axiom supplies the witness. Assuming ~Flare(w)~ would add a new hypothesis and change the claim.');
  yield card('How do I use We can let?','How does ADA find a witness|What is the difference between Let and We can let|How can I ask for a witness|How do I request a fresh name for an existing object',
    'Use ~We can let w be such that Flare(w).~ to request evidence for this choice in the current scope. For an explicit derivation cite a known existence result.',witness,'A plain ~Let~ can open a hypothesis. The words ~We can let~ ask for a justified choice.');
  yield card('How do I prove existence from an example?','How do I introduce an existential quantifier|How do I hide a witness|How do I prove there exists x|How does existential introduction work',
    'Use an existential introduction lemma with the example and its property. With ~Via(x,y,z)~ known, hold the endpoints fixed and supply ~y~ for the middle station.',code('Conclude by Lemma 1.4 with y, (t) ↦ (Via(x,t,z)): there exists t such that Via(x,t,z).'),'In the witness Masterclass, Lemma 1.4 takes ~a, X()~ and sends ~X(a)~ to ~there exists x such that X(x)~. You need that lemma or an equivalent argument.','Show the citation','Which lemma is this?');
  yield card('How do I choose two dependent witnesses?','Can I reuse a witness as input|How do I express a chain of witnesses|How do I write two existential variables|Can a second witness depend on the first',
    'After choosing ~p~ from an input ~x~, use ~p~ as the input to the next application. Give the new output a fresh name ~q~. Keep both facts together before closing.',manuscript('[1.2.1] Assume for any x, there exists y such that Hop(x,y).','Let x be arbitrary.','Conclude by [1.2.1] with x, calling the witness p: p and Hop(x,p).','Conclude by [1.2.1] with p, calling the witness q: q and Hop(p,q).','Conclude Hop(x,p) and Hop(p,q).'),'Different names do not force different objects. Both transmissions could even be loops at a single station.','Show the chain','Are p and q distinct?');

  yield card('How do I prove equality?','How do I show x = y|What does equality mean in ADA|How do I start an equality proof|How do I write a proof that two things are equal',
    'For ~x = y~, take any property ~F()~ true of ~x~ and derive ~F(y)~. With Leo, close the subproof with ~\\qed~. Other writers can close it with ~We have shown x = y.~',eq,'The example transports an arbitrary property from ~x~ through ~y~ to ~z~. This is the same method for the target ~x = z~.');
  yield card('How do I prove reflexivity of equality?','How do I prove x = x|Can I prove equality without axioms|What is the proof of self equality|How do I show a term equals itself',
    'Take an arbitrary property of the object, repeat it and close the argument as equality.',manuscript('Theory 1 (Identity).','Theorem 1.1. For any x we have x = x.','Let x be arbitrary.','Let F() be such that F(x).','Conclude F(x).','We have shown x = x.','We have shown that for any x we have x = x.','QED.'),'For every property, the required result is precisely the premise you just received.');
  yield card('How do I prove symmetry of equality?','Can I reverse an equality|How do I turn a = b into b = a|How do I use equality backwards|How do I swap the sides of an equation',
    'From ~a = b~, transport the property ~(t) ↦ (t = a)~. At ~a~ it asks for reflexivity. At ~b~ it gives the reversed equation.',code('Conclude by [1.2.1]#3 with (t) ↦ (t = a): b = a.'),'This citation assumes ~[1.2.1] Let a, b be such that a = b.~ and an already proved ~a = a~. The second side stays fixed.');
  yield card('How do I prove transitivity of equality?','How do I prove x = z from x = y and y = z|How do I chain equations|Can I use equality twice|How do I show that equality is transitive',
    'Take ~F(x)~ for an arbitrary ~F()~. The first equality gives ~F(y)~ and the second gives ~F(z)~. Close the property argument, then the theorem.',eq,'In the labelled premise, the two equalities follow three variables. Cite ~#4~ first and ~#5~ second.');
  yield card('How do I substitute equals?','How do I replace a by b|How do I rewrite inside an expression|How do I transfer a property using equality|How do I use an equation in a proof',
    'With ~a = b~ and ~Bright(a)~, apply the equality to ~Bright()~ to obtain ~Bright(b)~. For a nested expression specify exactly which slot varies.',manuscript('Theory 1 (Two names).','Formulators 1.1. Bright().','Theorem 1.2. For any a, b, if a = b, Bright(a) then Bright(b).','[1.2.1] Let a, b be such that a = b, Bright(a).','Conclude by [1.2.1]#3 with Bright(): Bright(b).','We have shown that for any a, b, if a = b and Bright(a) then Bright(b).','QED.'),'The equality occupies the third component. The fourth component supplies the fact before substitution.');
  yield card('How do I write an induction proof?','How do I use mathematical induction|How do I state the induction hypothesis|How can I do induction on natural numbers|How do I prove the induction step',
    'Find the induction principle available in your theory. Pick the predicate you want for each number. Prove its base case, close a general successor step and apply the principle to that predicate.',code('For any P(), if P(Zero), (for any n, if N(n), P(n) then P(Succ(n))) then (for any n, if N(n) then P(n)).'),'This is an illustrative law for the vocabulary ~N(), Zero, Succ()~. Match the actual law and symbols of your theory before citing it.','Show an induction schema','Is induction automatic?');
  yield card('How do I state associativity?','How can I define a semigroup|How do I write an associative law|How can I move parentheses in a product|How do I formalize a binary operation',
    'Declare the two-place operation and state the equation comparing its two bracketings.',manuscript('Theory 1 (Powers in a semigroup).','Formulators 1.1. M(,).','Axiom 1.2 (associativity). For any x, y, z, we have M(M(x,y),z) = M(x,M(y,z)).'),'Associativity preserves factor order. It cannot by itself exchange the first and second factors.');
  yield card('How do I write the axioms for a partial order?','How do I define a poset|How can I express antisymmetry|What are the order axioms in ADA|How do I formalize a partial order',
    'Declare the comparison and state reflexivity, transitivity and antisymmetry. Add domain conditions if only some objects carry the order.',manuscript('Theory 1 (Order).','Formulators 1.1. () ≤ ().','Axiom 1.2 (reflexivity). For any x we have x ≤ x.','Axiom 1.3 (transitivity). For any x, y, z, if x ≤ y, y ≤ z then x ≤ z.','Axiom 1.4 (antisymmetry). For any x, y, if x ≤ y, y ≤ x then x = y.'),'The two opposite comparisons give equality. To prove such an equality by antisymmetry, establish the inequalities one at a time.');
  yield card('How do I prove the unit of an adjunction?','How can I prove x ≤ G(F(x))|How do I apply a Galois connection|How can I write the adjunction axiom|How do I formalize a Galois connection',
    'Given ~F(x) ≤ y iff x ≤ G(y)~, take ~y~ to be ~F(x)~. Reflexivity supplies the left side, so the forward implication gives the unit.',manuscript('Let x be arbitrary.','Conclude by reflexivity with F(x): F(x) ≤ F(x).','Conclude by the forward direction of adjunction with x, F(x): x ≤ G(F(x)).','We have shown that for any x, we have x ≤ G(F(x)).','QED.'),'This proof uses the named rules ~reflexivity~ and ~adjunction~ from the closure Masterclass. For the counit start with reflexivity at ~G(y)~ and apply the reverse direction.');

  // Each entry point below is also a short conversation. Reuse the same
  // worked examples and explanations when a learner arrives by another path.
  const branch = (label,answer,...more) => more.length ? [label,txt(answer),more] : [label,txt(answer)];
  const discussion = (questions,answer,...replies) => {
    const [q,...aliases]=questions.split('|').map(s=>s+'?');
    return {q,aliases,a:txt(answer),replies};
  };
  const setup='Open Proof → Proof kernel and choose v60 · Simultaneous rewriting. Select Recheck all to refresh Proof output. The editor remembers your choice in this browser.';
  const rules='The v60 kernel has two deduction rules. Rewriting can cite a fact, apply an inference or close a checked subargument. Introduction by equality gives a fresh name to an expression. Use a separate step for that introduction.';
  const signals=['Theory 1 (Two signals).','Formulators 1.1. a, P(), Q(), R(), S().','Axiom 1.2. P(a).',
    'Axiom 1.3. For any x, if P(x) then Q(x).','Axiom 1.4. For any x, if P(x) then R(x).',
    'Axiom 1.5. For any x, if Q(x), R(x) then S(x).','Theorem 1.6. S(a).'];
  const both='Conclude by Axiom 1.3 with a and by Axiom 1.4 with a: Q(a), R(a).';
  const signalsProof=manuscript(...signals,both,'Conclude by Axiom 1.5 with a: S(a).','QED.');
  const shared='Axioms 1.3 and 1.4 each need only ~P(a)~, already available from Axiom 1.2. The first deduction produces ~Q(a)~ and ~R(a)~ together. Only then can Axiom 1.5 use both to give ~S(a)~.';
  const dependent='Every selection in a simultaneous rewrite starts with the same earlier evidence. If the second needs a new fact or witness from the first, move it to the next line. Reordering the selections cannot make that evidence available sooner.';
  const count=branch('How many deductions?', 'Two. The two independent applications joined by ~and by~ count as one deduction. The application that consumes their results counts as a second.');
  const readSignals=branch('Why does this take two lines?',shared,count);
  const trySignals=branch('Show the complete proof',signalsProof,readSignals);
  const tryTess='Select Proof → Proof kernel → v60 and choose Tess v1 beside Proof search time. Use a positive time budget. Paste this into a new theory and click Find proof beside Theorem 1.6.\n'+manuscript(...signals);
  const inspectTess=branch('What should I look for?', 'In Python view look for one ~rewrite~ containing two ~ada.use~ selections. Search can find other proofs. Compare the steps with this two-deduction solution.',trySignals);
  const selectors=['Theory 1 (Choosing outputs).','Formulators 1.1. a, b, P(), Q(), R().',
    'Axiom 1.2. [x][P[x]]:[Q[x]][R[x]].','Axiom 1.3. P(a).','Axiom 1.4. P(b).'];
  const selected=manuscript(...selectors,'Theorem 1.5. Q(b), R(a), Q(a), R(a).',
    'Conclude by Axiom 1.2 with a taking 2, 1, 2 and by Axiom 1.2 with b taking 1 in order 4, 1, 2, 3: Q(b), R(a), Q(a), R(a).','QED.');
  const ordering='Number from 1. ~taking~ picks conclusions of one application and allows repetition. ~in order~ acts on the combined list after all selections. Put it just before the colon.';
  const trace=branch('Trace the four positions','At ~a~, taking 2, 1, 2 gives ~R(a), Q(a), R(a)~. At ~b~, taking 1 adds ~Q(b)~ as item 4. Putting 4 first gives ~Q(b), R(a), Q(a), R(a)~.');
  const kept=manuscript(...selectors,'Theorem 1.5. [P[a]]:[R[a]], P(a).',
    'Conclude by Axiom 1.2 with a taking 2 keeping 2 and by Axiom 1.3: [P[a]]:[R[a]], P(a).','QED.');
  const keeping='Use ~keeping~ to keep a premise even when you have evidence for it. Count every premise from 1, including parameter declarations. If you keep a parameter, omit its input.';
  const whyKeep=branch('Why does P(a) remain?', 'In ~[x][P[x]]:[Q[x]][R[x]]~, premise 1 declares ~x~ and premise 2 requires ~P(x)~. At ~a~, ~taking 2~ picks ~R(a)~. Adding ~keeping 2~ makes that conclusion conditional on ~P(a)~. The final citation returns ~P(a)~ separately.');
  const pythonRewrite=manuscript('import ada','ada.notebook(printing=False)','A = ada.argument()',
    'A.assume("a", "P[]", "Q[]", "R[]")','first = A.assume("[x][P[x]]:[Q[x]]")',
    'second = A.assume("[x][P[x]]:[R[x]]")','A.assume("P[a]")',
    'step = A.rewrite(ada.use(first, "a"), ada.use(second, "a"))','assert step == "[Q[a]][R[a]]"');
  const restored='Select the fact that uses the witness. If a step gives ~[F[]][F[a]]~, closing on ~F[a]~ restores the declaration ~F[]~ in the exported result. Inside the subargument the formulator is already fixed. Writing ~F[]~ there a second time would leave an open slot.';
  const witnessCode=manuscript('import ada','ada.notebook(printing=False)','T = ada.argument()',
    'T.assume("a")','rule = T.assume(":[F[]][F[a]]")','B = ada.argument(T)',
    'witness, fact = ada.components(B.conclude(rule))','result = B.end(fact)',
    'assert ada.components(result) == [witness, fact]','assert B.replacementBadge() == "S0I0"',
    'assert ada.semanticEquivalence(T.rewrite(ada.close(B)), "[F[]][F[a]]", ("a",))');
  const witnessOrder=branch('When must the declaration stay?', 'The shorter selection must restore the exact result in the chosen order. For ~[F[a]][F[]]~, selecting only the fact would put the declaration first. The checker therefore keeps the explicit order. It also keeps a witness selected on its own.');
  const witnessDemo=branch('Run the witness example',witnessCode,branch('Why S0I0?', 'Closure restores the declaration outside the proof. Inside, the selection uses a filled input. The argument is saturated and there are no replacements.',witnessOrder));
  const child=branch('What if I have a subargument?', 'For a completed direct child ~D~, ~ada.close(D)~ exports its checked result. If that result is an inference, ~ada.use(D, "a")~ applies it directly. ~ada.cite(D)~ keeps the transcript intact.',branch('Do I repeat a witness?',restored,witnessDemo,witnessOrder));
  const replacements=manuscript('Theory 1 (A named replacement).','Formulators 1.1. a, b, R(,).',
    'Axiom 1.2. [F[][]]:[F[a][b]].','Theorem 1.3. R(b,a).',
    'Deduce by Axiom 1.2 with [x][y][F[x][y]]%[R[y][x]]: R(b,a).','QED.');
  const deduce='Use ~Deduce by~ to specialise an available inference by name. In ~[x][y][F[x][y]]%[R[y][x]]~, the first two names stand for the arguments of ~F~. The body after ~%~ puts them in reverse order. So ~F[a][b]~ becomes ~R[b][a]~.';
  const many=manuscript('Theory 1 (Two replacements).','Formulators 1.1. a, P().',
    'Axiom 1.2. [u][G[]]:[G[u]].','Theorem 1.3. P(a).',
    'Deduce by Axiom 1.2 with [[t][G[t]]%[P[t]]][[u]%[a]]: P(a).','QED.');
  const multiple='Enclose each replacement in its own brackets and put the blocks side by side. ~[[t][G[t]]%[P[t]]][[u]%[a]]~ replaces ~G[]~ and the nullary ~u~. Both act on the original inference. Their order in the list is immaterial.';
  const pythonDeduce=manuscript('import ada','ada.notebook(printing=False)','A = ada.argument()',
    'A.assume("a", "P[]")','rule = A.assume("[u][G[]]:[G[u]]")',
    'changes = "[[t][G[t]]%[P[t]]][[u]%[a]]"','assert A.deduce(rule, changes) == "[P[a]]"',
    'assert A.replacementBadge() == "S1I0"');
  const pythonMaps=branch('Why S1I0?', 'Passing ~t~ once through ~P[t]~ is the full identity on one argument. The nullary replacement passes none. The maximum is one and both maps meet I0. The kernel reports structural grades. The Lab tracks generation credit separately.');
  const paired=branch('Try two replacements',many,branch('Read the bracket groups',multiple));
  const howDeduce=branch('Try a named replacement',replacements,branch('Read the % instruction',deduce),paired);
  const fixTarget=branch('Which name goes before %?', 'Find the local input in the cited inference. For ~[F[][]]:[F[a][b]]~ use two distinct names, for example ~[x][y][F[x][y]]~. To swap the inputs, write ~R[y][x]~ in the body and leave ~F[x][y]~ in declaration order.',howDeduce);
  const fixEvidence=branch('Why is the result conditional?', 'If the rule requires ~P(a)~ and you have no evidence for it, that condition remains. Establish it earlier or state the conditional result. The text after the colon is checked against what you derived.',trySignals);
  const order='In v60, an expression is saturated when its order is zero in context. Disregard the empty slots of one bare declaration of each local formulator at its pin. Count every remaining ~[]~. For a proof, also check every supplied replacement, even unused ones, and all subarguments.';
  const fixed=branch('Does a declaration count?', 'Suppose ~K[]~ is fixed. In ~K[P[]]~ a local declaration of ~P[]~ has order zero. When ~P[]~ is already fixed, the same expression has order one. In ~[P[]][P[]]:[P[a]]~ with local ~P[]~, only one declaration is exempt.');
  const uniform='Uniformity compares which slots are filled at every use of the same pin. With ~P[]~ and ~M[][]~ fixed, ~M[P[]][P[]]~ is uniform but unsaturated. In ~M[P[]][P[a]]~ the two uses differ. Filling both, as in ~M[P[a]][P[b]]~, gives saturation and uniformity.';
  const scan='Choose Proof → Assign badges to scan existing work, including folded proofs. Under Proof, choose Next proof without S, Next unsaturated line or Next non-uniform line. Select its marked margin number for details. This leaves your proof text and verdicts intact.';
  const scanMore=branch('Find the affected line',scan,branch('Count the empty slots',order,fixed));
  const bound='S means saturated. The number is the largest number of argument occurrences passed by any one replacement, including copies. A proof with no replacements has bound zero. Repeating the same application does not add to the bound.';
  const qualifier='I0 allows the full list once in order or no arguments. I1 also allows omissions in order. I2 also allows reordering. A repeated argument loses every I qualifier. The badge shows the strongest shared qualifier, independently of S.';
  const compareMaps=branch('Compare four maps', 'For three formal inputs ~x, y, z~, read just their occurrences in the body. ~T(x,y,z)~ gives I0, ~R(x,z)~ gives I1, ~R(z,x)~ gives I2, and ~R(x,x)~ has no I. The last three all pass two arguments.');
  const copies=branch('Does copying change S?', 'A body ~R(x,y,y,z)~ passes four arguments. A saturated proof with this as its only replacement earns S4. The repeated ~y~ rules out I. Using the replacement at two occurrences of the target still gives S4.',compareMaps);
  const credit='A records that [ADA] generated the proof. A theory needs at least one local proof, with generation credit for all required local proofs, including theorem-definitions. A confirmed handwritten proof can earn S and I on its own.';
  const locate=branch('Which proof lacks A?', 'Choose Proof → Next proof without A to visit each written proof without [ADA] credit. In a published theory, use Next proof without [ADA] credit. An inherited proof belongs to its own theory.');
  const requirement='Before Find proof or Compute all proofs, choose Proof → Required badge. Turn on S for saturation, optionally set Maximum per replacement, and choose Off, I0, I1 or I2 on the I slider. These settings constrain new searches. They leave existing proofs intact.';
  const exampleGrade=branch('How do I request S2I1A?', 'Turn on S, enter 2 and select I1. A generated proof earning S1I0A also qualifies. Its largest map is smaller and its I condition is stronger. A comes from generation.',compareMaps);
  const grade='Read ~S2I1A~ in three parts. The proof is saturated and its largest replacement passes two arguments. Every map preserves order without repetition and at least one omits some but not all inputs. [ADA] generated the proof.';
  const readGrades=branch('Read a v60 badge',grade,branch('Compare I0, I1 and I2',qualifier,compareMaps),branch('Set a search requirement',requirement,exampleGrade),scanMore);

  yield discussion('What’s new in v60|What is the v60 kernel|What changed in ADA 60|How does v60 work|Show me v60|What is new in v60|What changed from v59 to v60|Teach me the new kernel|v60',
    'In v60 you can combine independent applications in one rewrite and name replacements with ~Deduce~. Tess can search for simultaneous rewrites. Badges describe saturation, argument use and generation. Choose an example or try one in the editor.',
    trySignals,howDeduce,readGrades,branch('Set up v60',setup,branch('Try Tess',tryTess,inspectTess),branch('What are the rules?',rules,child)));
  yield discussion('How do I switch to kernel v60|How do I change the proof kernel|How do I select v60|Where is Proof kernel|Which kernel am I using|Why is the kernel selector disabled|What is the default kernel|Why is Tess disabled|Why is Tess missing',
    'Check Proof → Proof kernel. The default is v60, but the browser remembers earlier choices. Switch to v60 to enable Tess v1 and run Recheck all to refresh the results.',
    branch('Why is the selector locked?', 'Finish or stop the running check first. A publication can fix its kernel. To experiment, open a separate editable copy.',trySignals),
    branch('Can I still use an older kernel?', 'The picker offers v53, v54, v55, v57, v58 and v59 as well. Use v60 for simultaneous deductions, named replacement instructions and Tess.',readGrades));
  yield discussion('What are the two deduction rules|What are the rules of deduction in v60|How many deduction rules are there|What is rewriting|What is introduction by equality|Is Deduce a third rule',
    rules,branch('How does rewriting work?',signalsProof,readSignals),branch('Introduce a name',name,branch('Why is this allowed?', 'The fresh ~Square~ abbreviates ~M(x,x)~. Its equation lets you transport facts about the expression. No additional axiom is needed.')));
  yield discussion('What is simultaneous rewriting|How do I combine deductions|How do I use and by|What is and by|How do I write a simultaneous rewrite|Can I use two axioms in one step|How do simultaneous deductions work|Can I apply the same rule twice|How do I combine independent applications',
    'Join independent selections with ~and by~. Each uses only evidence already available before the line. If ~P(a)~ supports both applications, you can write\n'+code(both),
    trySignals,branch('Can one selection use another?',dependent,trySignals),branch('Try it with Tess',tryTess,inspectTess),branch('Where can I practise?', 'In Learn → Tutorial try “Two tiles in one step” and “Which facts are ready?”. Then open Chapter 3 of the Masterclass, “Rewriting in v60”.'));
  yield discussion('Why did my simultaneous rewrite fail|Can one selection use another|Can one selection use a result from the same step|Can I use a new witness on the same line|Why is a premise still in my result|Why can’t I chain rules with and by|Why can’t I use results of two rewrites together|What evidence is available in a rewrite',
    dependent,fixEvidence,branch('Show where to split the line',signalsProof,readSignals));
  yield discussion('What does taking mean|How do I reorder conclusions|What does in order do|How do I select outputs in a rewrite|Can taking repeat a conclusion|What is the difference between taking and in order',
    ordering,branch('Apply the same rule twice',selected,trace),branch('Can I select premises?',keeping,branch('See a retained premise',kept,whyKeep)));
  yield discussion('What does keeping mean|How do I retain a premise|How do I use keeping 2|What is the difference between taking and keeping|How do I keep a parameter',
    keeping,branch('Keep a known premise',kept,whyKeep),branch('How are outputs numbered?',ordering,branch('Try a repeated output',selected,trace)));
  yield discussion('How do I use A.rewrite in Python|What is the difference between cite and use|How do I use ada.close|How do I close a subargument in Python|How do I cite an inference without applying it|What does ada.use do',
    'In ~A.rewrite~ use ~ada.cite(rule)~ to keep an inference intact and ~ada.use(rule, "a")~ to apply it at ~a~. In the editor, start a citation with ~Conclude as in~ and an application with ~Conclude by~.',
    branch('Run a Python rewrite',pythonRewrite,branch('Where do the options go?', 'Put ~take=(2, 1)~ and ~keep=(2,)~ on an individual ~ada.use~. Put ~order=(2, 1)~ on ~A.rewrite~ to exchange two combined results. Indices start at 1.')),child);
  yield discussion('Do I have to repeat a witness when closing a subargument|Why did my witness disappear|How does closure restore a witness|Why is a witness declaration missing from the last line|How do I close on a fact alone|How does B.end work|Why is a repeated witness unsaturated|Can I omit a witness declaration|What does ada.close do',
    restored,witnessDemo,witnessOrder,child);
  yield discussion('How do I use Deduce|What does % mean|What is a replacement in v60|How do I write a named replacement|What is the percent sign for|How does the percent symbol work|What does Deduce by mean|How does Deduce differ from Conclude|How do I use replacements|Deduce|%',
    deduce+' Use ~Conclude by~ for ordinary positional inputs. Both commands use rewriting.',howDeduce,paired,branch('Where can I practise?','Open Learn → Masterclass and choose Chapter 3, “Rewriting in v60”. Try selecting results, then keep a premise and write replacements.'),branch('Which symbols are reserved?', 'The complete pattern of one or more boxes followed by ~%~ and one box is reserved. The characters ~↦~ and ~;~ remain available to theories.',fixTarget));
  yield discussion('How do I supply several replacements|How do I replace a nullary input|Can I use two replacements at once|How do I use A.deduce in Python|What is a replacement statement|How do I combine replacements',
    multiple,paired,branch('Run this in Python',pythonDeduce,pythonMaps,branch('Does argument order matter?', 'The inference and replacement statement may be passed to ~A.deduce~ in either order. ~A.rewrite~ keeps positional inputs.')));
  yield discussion('Why does Deduce fail|Why is my replacement rejected|Can I replace the same target twice|Why does the conclusion not match|What does the colon after Deduce mean|Does Deduce infer a missing replacement',
    'Use each declared input of the inference at most once as a target. Give it distinct formal names in declaration order. Check the body in scope. The expected result after the colon supplies neither missing replacements nor evidence.',
    fixTarget,fixEvidence,paired);
  yield discussion('Can Tess prove one goal|Show me a Tess example|Can I try Tess|How do I use Tess|How does Tess get two premises|Why did Tess use two steps|Does Tess need Milo|Does Tess use parallel searches',
    'Tess v1 can derive several independent premises for one goal in a single rewrite. This can happen with one search stream. She plans independently of Milo. The same v60 checker verifies each engine’s proof.',
    branch('Try an unproved theorem',tryTess,inspectTess),trySignals,branch('Why two deductions?',shared,count));
  yield discussion('What is a saturated proof|What is saturation in v60|How do I compute the order of an expression|What does order zero mean|When is an argument saturated|Do unused replacements count|Why is my proof unsaturated',
    order,fixed,scanMore,branch('Check in Python','Use ~ada.order(E, context)~ or ~ada.isSaturated(E, context)~ for an expression. ~A.isSaturated()~ checks the recorded argument and its replacements. ~A.replacementBadge()~ reports its structural grades.',pythonMaps));
  yield discussion('What is uniformity|How is uniform different from saturated|What does non-uniform mean|Can an unsaturated proof be uniform|How do I find the next non-uniform line',
    uniform,branch('Why does scope matter?',order,fixed),scanMore);
  yield discussion('Where is the FS badge|What does FS mean|How do I get FS S and Ada badges|What happened to free slots|Is FS the same as I0|Does v60 use FS|What replaced the FS badge|Can I earn FS in v60',
    'FS was a test for plain free-slot templates in earlier kernels. In v60 read S, I and A separately. FS and I0 measure different things. A plain unary template copying its input twice could pass the earlier FS test. That repetition rules out every I grade.',
    readGrades,branch('Can I keep a named replacement?', 'Yes. A named replacement that passes all arguments once in order can earn I0. Check saturation separately and use the editor to see whether the proof has generation credit.',scanMore));
  yield discussion('What does the number after S mean|What does S mean|How do I count replacement arguments|What does S0 mean|How is the S bound calculated|What does S2 mean|What is the saturation bound|Are replacement counts added together',
    bound,copies,branch('How does this work for a theory?', 'For a saturated theory whose only replacements occur in proofs marked S3I0 and S2I2, the result is S3I2. Take the largest bound and the strongest I condition they satisfy together.',readGrades));
  yield discussion('What is the difference between I0 I1 and I2|What does I0 mean|What does I1 mean|What does I2 mean|Why is the I badge missing|Can I repeat an argument|What is a replacement map|What are the I grades|What does I mean|Is S independent of I',
    qualifier,compareMaps,branch('Grade a swapped pair',replacements,branch('Check the map', 'The body ~R[y][x]~ uses positions 2, 1. It passes two arguments exactly once in reverse order. This handwritten proof earns S2I2.')),copies);
  yield discussion('How do I earn the A badge|What does A mean|Why did my proof lose A|Does Confirm give me A|Does a theorem-definition count toward A|Why do I have S and I but no A|How do I get ADA credit|Can a handwritten proof earn A',
    credit,locate,branch('How do I search for a new proof?', 'Keep a copy of your original proof. Try Find proof on an unproved version of the theorem in a separate draft and save the generated steps.',exampleGrade));
  yield discussion('How do I check badges on existing proofs|How do I assign badges|What does Assign badges do|Why did Assign badges leave a blank|How do I find an unsaturated line|Where are the saturation details|Why is there no S badge|Why is my badge blank|How do I diagnose a missing badge',
    scan,branch('Why might the badge be blank?', 'A scan can be incomplete. A fully assessed handwritten proof can also have no badge if it is unsaturated and repeats an argument in a replacement. Check the proof verdict separately.',scanMore),readGrades);
  yield discussion('How do I request S2I1A|How do I get S2I1A|What does Maximum per replacement mean|What are the Required badge settings|How can I earn an S badge|How do I get all three badges|Can I use I without S|How do I turn off badge requirements|Why did I get a stronger badge|How do I limit replacement size',
    requirement,exampleGrade,branch('What do blank and zero mean?', 'With S on, a blank field sets no numerical limit. Zero allows only empty maps. The I slider works with S on or off.',copies),
    branch('Remove the requirements', 'Switch S off and move the I slider to Off. Jake and Iris still require saturation. Try Leo, Anna, Cole, Lisa or Tess for a goal with unfilled slots.',scanMore));

  // Worked proof cards. Every input term is a concrete expression in the
  // indicated vocabulary. Each question asks for a specific mathematical step.
  // Branches let a learner inspect its prerequisites and check the substitution.
  const terms=['a','F(a)','G(b)','F(G(a))','G(F(b))','M(a,b)','M(b,a)','F(M(a,b))','M(F(a),b)','M(a,G(b))'];
  const predicates=['P','Q','Bright','Warm','Ready','Open','Finite','Listed','Active','Visible'];
  const properties=['Known','Marked','Stable','Admissible','Valid','Tested','Accepted','Chosen','Recorded','Eligible'];
  const relations=['R','S','Route','Hop','Edge','Link','Path','Related','Reach','Connected'];
  const ops=['M','Join','Meet','Plus','Times','Compose','Combine','Merge','Product','Append'];
  const plug=(p,x)=>p+'('+x+')', pair=(op,x,y)=>op+'('+x+','+y+')';
  function step(action,alt,subject,answer,prior,why){
    const aliases=['How can I '+alt+'?', 'Can you help me '+action+'?', 'Show me how to '+alt+'.', 'What do I need for '+subject+'?'];
    const intro=txt(prior), detail=txt(why);
    return {q:'How do I '+action+'?', aliases,a:txt(answer),replies:[
      ['What do I need first?',intro,[['Explain this step',detail]]],
      ['Explain this step',detail,[['Show the prerequisites',intro]]]
    ]};
  }
  // Single facts and their logical uses at simple, nested and binary inputs.
  for (const p of predicates) for (const u of terms) {
    const fact=plug(p,u), pat=p+'()', all=plug(p,'x'), premise=plug('Base',u);
    const vocab=code('Formulators 1.1. '+[pat,...['a','b','F()','G()','M(,)'].filter(s=>u.includes(s[0]))].join(', ')+'.');
    const environment='Declare the pattern and its inputs, for example '+vocab;
    const slot='In ~'+fact+'~, the whole term ~'+u+'~ fills the one slot of ~'+pat+'~.';
    yield step('declare the symbols in '+fact,'write the vocabulary for '+fact,'the expression '+fact,'Use '+vocab+' You can then form ~'+fact+'~.','Start the theory on its own line, for instance ~Theory 1 (Properties).~',slot);
    const startingFact=step('state '+fact+' as an axiom','give '+fact+' as a starting fact','the axiom '+fact,'After the vocabulary line, write ~Axiom 1.2. '+fact+'.~',environment,slot+' This assertion commits your theory to that particular fact.');
    const conjecture=step('leave '+fact+' as an open conjecture','record the question whether '+fact,'a conjecture about '+fact,'Use ~Conjecture 1.2. '+fact+'.~ You can keep developing other results while the question is open.',environment,'To use ~'+fact+'~ as a proved consequence later, supply a proof and change the heading.');
    // For selected nested inputs, compare the two headings side by
    // side. Both sets of questions still reach the concrete lines. Sharing
    // these entries keeps the bank at 10,000 with the v60 discussions above.
    if(u==='M(F(a),b)' || u==='M(a,G(b))' || (p==='P' && u==='F(G(a))')){
      yield {...startingFact,aliases:[...startingFact.aliases,conjecture.q,...conjecture.aliases],
        a:startingFact.a+' To leave the question open instead, write '+code('Conjecture 1.2. '+fact+'.'),
        replies:[...startingFact.replies,['Can I use the conjecture?', 'First supply a proof of '+code(fact)+' and change the heading to Theorem.']]};
    }else{
      yield startingFact;
      yield conjecture;
    }
    yield step('assume '+fact+' temporarily','open a subproof with '+fact,'a temporary assumption of '+fact,'With Leo, write ~\\subproof Assume '+fact+'.~ In a paragraph proof with other writers, write ~Assume '+fact+'.~',environment,'After deriving ~Done('+u+')~, type ~\\qed~ with Leo. With other writers, write ~We have shown that if '+fact+' then Done('+u+').~');
    yield step('extend a premise with '+fact,'keep '+fact+' at the current proof depth','an additional hypothesis '+fact,'At the same level write ~Suppose '+fact+'.~','Open a block whose target allows the extra hypothesis. '+environment,'Leo also accepts ~Assume '+fact+'.~ at the same depth. In a paragraph proof with other writers, this would start another nested argument.');
    yield step('refute '+fact+' in a proof','prove that '+fact+' is false','a refutation of '+fact,'With Leo, write ~\\subproof Assume '+fact+'.~ Derive a contradiction and type ~\\qed~. With other writers, open with ~Assume '+fact+'.~ and close with ~We have shown '+fact+' is false.~',environment+' You need evidence incompatible with the extra assumption.','The refutation closes the block you opened for ~'+fact+'~. The contradiction must have been derived inside that block.');
    yield step('apply a universal fact to get '+fact,'specialize '+all+' to '+u,'specializing a universal rule at '+fact,
       'Write ~Conclude by universal with '+u+': '+fact+'.~','Use a rule such as ~Axiom 1.2 (universal). For any x we have '+all+'.~',slot+' The substitution replaces the parameter ~x~.');
    yield step('obtain '+fact+' from '+premise,'apply a conditional rule ending in '+fact,'a conditional derivation of '+fact,
       'Once ~'+premise+'~ holds, use ~Conclude by transfer with '+u+': '+fact+'.~','Use a rule such as ~Axiom 1.2 (transfer). For any x, if Base(x) then '+all+'.~ Declare ~Base()~ too.',slot+' The rule needs the identical input on both sides.');
    yield step('restate '+fact+' after a conjunction','extract '+fact+' from a combined result','selecting the conjunct '+fact,
       'Write ~Conclude '+fact+'.~ in the scope where both parts are available.','A result like ~'+fact+' and '+premise+'~ supplies both parts.','Once you have the whole conjunction, ~'+fact+'~ is available without a new rule application.');
    yield step('turn '+fact+' into an existence statement','use '+u+' as a witness for '+pat,'existential introduction from '+fact,
       'With the existential introduction lemma, use ~Conclude by existential introduction with '+u+', '+pat+': there exists x such that '+all+'.~',
       'First prove ~'+fact+'~. Use the lemma ~For any a, X(), if X(a) then (there exists x such that X(x))~ under the name existential introduction.',slot+' The conclusion keeps the property and hides the particular input.');
    yield step('introduce a name for the input of '+fact,'abbreviate the argument of '+fact,'naming the term inside '+fact,
       'For a fresh constant ~c~, prove ~Theorem-Definition 1.2 (short name). c = '+u+'.~ with ~Introduce c = '+u+'. QED.~ The abbreviated statement is ~'+p+'(c)~.',environment,'The result names ~'+u+'~. To move between ~'+fact+'~ and ~'+p+'(c)~, transport the property along an equality of the correct direction.');
  }

  // Rule applications, converse reasoning, cases and contradiction.
  for(const p of predicates) for(const q of properties) {
    const A=p+'(x)', B=q+'(x)', C='Result(x)', relation=A+' implies '+B;
    const env='Declare ~'+p+'()~ and ~'+q+'()~ and keep ~x~ in scope.';
    const rule='Use ~Axiom 1.2 (transfer). For any x, if '+A+' then '+B+'.~';
    const pair=A+' and '+B, hypothesis='Let x be such that '+A+', '+B+'.';
    const target='For any x, if '+A+' then '+B+'.';
    yield step('write '+relation,'form the implication from '+A+' to '+B,'the implication '+relation,'Write ~'+target+'~ for the general statement. In a larger formula use ~('+relation+')~.',env,'The assertion ~'+A+'~ is the premise and ~'+B+'~ is the conclusion.');
    yield step('open a proof of '+relation,'begin a derivation of '+B+' assuming '+A,'the hypothesis of '+relation,
      'For the universal version, begin with ~Let x be such that '+A+'.~ Your next goal is ~'+B+'~.',code('Theorem 1.2. '+target),'The local variable ~x~ is arbitrary apart from ~'+A+'~. This is exactly the restriction in the statement.');
    yield step('close a proof of '+relation,'discharge '+A+' after deriving '+B,'the conclusion of '+relation,
      'For the general theorem ~for any x, if '+A+' then '+B+'~, type ~QED.~ at depth 1 with Leo. Other writers can state the result with ~We have shown~ before ~QED.~','Open with ~Let x be such that '+A+'.~ and derive ~'+B+'~.','Closing the whole block generalises the subject and discharges ~'+A+'~ together.');
    yield step('form the conjunction '+pair,'combine '+A+' with '+B,'a conjunction of '+A+' with '+B,
      'Use ~Conclude '+pair+'.~','You need both parts, for example from ~'+hypothesis+'~','Both facts refer to ~x~. One of the two assertions alone does not establish ~'+pair+'~.');
    yield step('reverse the order of '+pair,'write '+B+' before '+A+' in one result','reordering '+pair,
      'Conclude the parts in the desired order with ~Conclude '+B+' and '+A+'.~','A combined premise such as ~'+hypothesis+'~ is enough.','The premise supplies each fact separately. The last line reassembles them in the order ~'+B+'~, ~'+A+'~.');
    yield step('negate the conjunction '+pair,'deny that '+A+' and '+B+' both hold','a denial of '+pair,
      'Use ~('+pair+') is false~. To prove that statement, assume ~'+pair+'~ and reach a contradiction.',env,'Parentheses make the negation apply to both conditions together. It remains possible that ~'+A+'~ holds alone.');
    yield step('prove the contrapositive of '+relation,'refute '+A+' given that '+B+' is false','contraposition of '+relation,
      'Assume ~'+B+' is false~ and temporarily assume ~'+A+'~. Derive ~'+B+'~ by transfer and apply its negation. With Leo, surround the temporary argument with ~\\subproof~ and ~\\qed~. Other writers can close it with ~We have shown '+A+' is false.~',rule,'The contradiction uses the denial of ~'+B+'~. The newly discharged assumption was ~'+A+'~.');
    yield step('use '+A+' or '+B+' by cases','eliminate the disjunction '+A+' or '+B,'a case split on '+A+' or '+B,
      'For a goal ~'+C+'~, prove ~'+A+' implies '+C+'~ and ~'+B+' implies '+C+'~ separately. Then use the disjunction with ~Result(), x~.',
      'For instance, start with ~[1.4.1] Let x be such that '+A+' or '+B+'.~ and declare ~Result()~ in the theory.','After closing both cases apply ~Conclude by [1.4.1]#2 with Result(), x: '+C+'.~ The component following ~x~ is the disjunction.');
    yield step('use '+relation+' as a local rule','cite a local implication to conclude '+B+' from '+A,'applying the premise '+relation,
      'If the rule has label ~[1.3.2]~ and its premise ~'+A+'~ is available, write ~Conclude by [1.3.2]: '+B+'.~',code('Let x be such that '+A+'. [1.3.2] Assume '+relation+'.'),'Here ~x~ was already introduced, so the local implication uses that same ~x~. A universal rule may need ~with x~.');
    yield step('prove '+A+' iff '+B+' in both directions','build an equivalence between '+A+' and '+B,'the equivalence of '+A+' and '+B,
      'Establish ~'+relation+'~ and separately ~'+B+' implies '+A+'~. Keep the same outer ~x~ for both subproofs.',env,'The reverse proof may assume ~'+B+'~. The original temporary premise ~'+A+'~ must already have been discharged.');
    yield step('add a second hypothesis to '+relation,'require Extra(x) together with '+A+' to derive '+B,'an extra condition on '+relation,
      'Write ~For any x, if '+A+', Extra(x) then '+B+'.~','Declare ~Extra()~. To prove the conditional, begin ~Let x be such that '+A+', Extra(x).~','The new rule needs both facts. If you already have ~'+relation+'~, that stronger rule suffices without using the extra assumption.');
  }

  // In these families the learner can ask to see the exact ambient facts
  // before or after following a rule application.
  function worked(action,result,prior,why){
    return {q:'How do I '+action+'?',aliases:['Can you show how to '+action+'?','I need to '+action+'.','Which steps let me '+action+'?','Could you help me '+action+'?'],
      a:txt(result), replies:[
        ['Which facts are needed?',txt(prior),[['Explain the reasoning',txt(why)]]],
        ['Explain the reasoning',txt(why),[['Show the assumptions',txt(prior)]]]
      ]};
  }
  for(const p of predicates) for(const pattern of ['t','F(t)','G(t)','M(t,c)','M(c,t)','F(G(t))','G(F(t))','M(F(t),c)','M(c,G(t))','F(M(t,c))']){
    const expr=z=>pattern.replace('t',z), fact=z=>plug(p,expr(z));
    const A=fact('a'), B=fact('b'), C=fact('c'), T=fact('t'), arg='(t) ↦ ('+T+')';
    const h='Assume the relevant symbols are declared. Use ~[1.2.1] Let a, b be such that a = b, '+A+'.~';
    const hv='The property ~'+arg+'~ sends ~a~ to ~'+A+'~ and ~b~ to ~'+B+'~.';
    const replace='Conclude by [1.2.1]#3 with '+arg+': '+B+'.';
    const reflex=expr('a')+' = '+expr('a');
    yield worked('rewrite '+A+' as '+B+' using a = b','Apply the equality as follows.\n'+code(replace),h,hv);
    yield worked('find a substitution pattern connecting '+A+' and '+B,'Replace the occurrence of ~a~ with a fresh parameter ~t~. Supply ~'+arg+'~.',h,hv);
    yield worked('specialize '+T+' at b','Replacing ~t~ throughout gives ~'+B+'~. A rule for every ~t~ can therefore be applied with ~b~.',code('For any t we have '+T+'.'),hv);
    yield worked('select the equality component for deriving '+B+' from '+A,'The equality is ~[1.2.1]#3~. The known property ~'+A+'~ is component four.',h,code(replace));
    yield worked('state substitution from '+A+' to '+B,code('For any a, b, if a = b, '+A+' then '+B+'.'),'Fix any other symbol such as ~c~ used in the expression. '+h,hv);
    yield worked('finish the substitution theorem from '+A+' to '+B, 'With Leo, end the proof at depth 1 with ~QED.~ For other writers use '+code('We have shown that for any a, b, if a = b and '+A+' then '+B+'. QED.'),h+' Then use '+code(replace),hv);
    yield worked('use b = a to get '+A+' from '+B,'Apply ~b = a~ to ~'+arg+'~. You can write ~Conclude by [1.2.1]#3 with '+arg+': '+A+'.~',code('[1.2.1] Let a, b be such that b = a, '+B+'.'),hv+' Use ~b~ as the starting input here.');
    yield worked('transport the negation of '+A+' along a = b','Use the property ~(t) ↦ ('+T+' is false)~ to reach ~'+B+' is false~.',code('Let a, b be such that a = b, '+A+' is false.'),'The entire negative assertion varies with the argument. Substituting in the positive statement alone would require ~'+A+'~.');
    yield worked('derive '+C+' from '+A+' along a = b and b = c','Use ~'+arg+'~ twice. First obtain ~'+B+'~, then ~'+C+'~.','Take ~a~, ~b~ and ~c~ in scope with the two equations and ~'+A+'~.','The same context surrounds the changing input at both steps. Any other occurrence of ~c~ stays fixed.');
    yield worked('carry '+A+' through equality of the inner terms','If you already know ~'+expr('a')+' = '+expr('b')+'~, supply ~'+p+'()~ directly to that equation. This yields ~'+B+'~.','Start with ~'+A+'~. The left side of the equation must be exactly ~'+expr('a')+'~.','The changing input of ~'+p+'()~ is now the whole inner term. The corresponding reflexive equation is ~'+reflex+'~.');
    yield worked('prove an instance of '+A+' without changing the subject','If ~'+A+'~ is already a premise, write ~Conclude '+A+'.~','For an identity implication you can begin ~Assume '+A+'.~','Use ~\\subproof~ and ~\\qed~ around a local argument with Leo. Other writers can close it with ~We have shown that if '+A+' then '+A+'.~ This needs no equality rule.');
  }

  // Reversals and joins. The assumptions are explicit even for relation names
  // that are often used with different laws in the literature.
  for(const r of relations) for(const u of terms){
    const R=(x,y)=>pair(r,x,y), a=R(u,'c'), b=R('c',u), c=R(u,'d'), d=R('c','d'), e=R('d','c');
    const sym=code('Axiom 1.2 (reverse). For any x, y, if '+R('x','y')+' then '+R('y','x')+'.');
    const trans=code('Axiom 1.3 (join). For any x, y, z, if '+R('x','y')+', '+R('y','z')+' then '+R('x','z')+'.');
    const rev=(x,y)=>'Conclude by reverse with '+x+', '+y+': '+R(y,x)+'.';
    const join=(x,y,z)=>'Conclude by join with '+x+', '+y+', '+z+': '+R(x,z)+'.';
    const laws='Assume these two laws for this exercise.\n'+sym+'\n'+trans;
    yield worked('apply symmetry to '+a,code(rev(u,'c')),'Given ~'+a+'~, use '+sym,'Exchanging the two places gives ~'+b+'~. Symmetry must be available for ~'+r+'(,)~.');
    yield worked('compose '+a+' with '+d,code(join(u,'c','d')),'Given both links, use '+trans,'The shared middle term ~c~ is the second input, giving ~'+c+'~.');
    yield worked('obtain a loop at the start of '+a,manuscript(rev(u,'c'),join(u,'c',u)),laws,'Reverse ~'+a+'~ and join the two links in the original order. The result is ~'+R(u,u)+'~.');
    yield worked('obtain a loop at the end of '+a,manuscript(rev(u,'c'),join('c',u,'c')),laws,'Start the join with ~'+b+'~ and return along ~'+a+'~. Both endpoints are ~c~.');
    yield worked('use a shared destination in '+a+' and '+e,manuscript(rev('d','c'),join(u,'c','d')),laws,'The second link ends at ~c~. Reverse it to make it start at ~c~, then join to obtain ~'+c+'~.');
    yield worked('use a shared origin in '+b+' and '+d,manuscript(rev('c',u),join(u,'c','d')),laws,'Both links leave ~c~. Reverse the link to ~'+u+'~ so it arrives at the start of ~'+d+'~.');
    yield worked('reverse a composite of '+a+' and '+d,manuscript(join(u,'c','d'),rev(u,'d')),laws,'Join first to obtain ~'+c+'~, then reverse that single link to get ~'+R('d',u)+'~.');
    yield worked('extend '+a+' by two more links',manuscript(join(u,'c','d'),join(u,'d','e')),'Assume ~'+d+'~ and ~'+R('d','e')+'~ as well as ~'+a+'~. Use '+trans,'The first join gives ~'+c+'~, so the middle term in the second join is ~d~.');
    yield worked('use antisymmetry on '+a+' and '+b,'Use the opposite comparisons for ~'+r+'(,)~.\n'+code('Conclude by antisymmetry with '+u+', c: '+u+' = c.'),'You need both comparisons and ~Axiom 1.4 (antisymmetry). For any x, y, if '+R('x','y')+', '+R('y','x')+' then x = y.~','The two directions let you identify the endpoints ~'+u+'~ and ~c~. Transitivity alone would give only a loop.');
    yield worked('refute '+a+' using a denial of '+c,'Assume ~'+a+'~. Use '+code(join(u,'c','d'))+' Cite the denial of ~'+c+'~ to conclude contradiction. With Leo, enclose this argument in ~\\subproof~ and ~\\qed~. Other writers can close it with ~We have shown '+a+' is false.~','You also need ~'+d+'~ and '+trans,'The denial concerns the joined link. The only temporary condition discharged is ~'+a+'~.');
    yield worked('specialize a transfer rule along '+a,'From ~'+a+'~ and ~Marked('+u+')~ derive ~Marked(c)~ with ~Conclude by transfer with '+u+', c: Marked(c).~','Assume ~'+a+'~ and ~Axiom 1.2 (transfer). For any x, y, if '+R('x','y')+', Marked(x) then Marked(y).~','The property travels from the first argument of ~'+a+'~ to its second. The opposite direction requires a separate justification.');
  }

  // Defining predicates by two independently checkable conditions.
  for(const p of predicates) for(const q of properties){
    const short=p+q, shortX=short+'(x)', A=p+'(x)', B=q+'(x)', both=A+' and '+B;
    const declaration=code('Formulators 1.1. '+p+'(), '+q+'(), '+short+'().');
    const def=code('Definition 1.2 (criterion). For any x, '+shortX+' iff ('+both+').');
    const unpack='Conclude by the forward direction of criterion with x: '+both+'.';
    const pack='Conclude by the reverse direction of criterion with x: '+shortX+'.';
    const meaning='Here ~'+shortX+'~ abbreviates the simultaneous conditions ~'+both+'~.';
    yield worked('define '+shortX+' by two conditions',def,declaration,meaning);
    yield worked('expand '+shortX+' in a proof',code(unpack),'Start with ~'+shortX+'~ and '+def,meaning);
    yield worked('derive '+shortX+' from its defining conditions',code(pack),'First obtain ~'+both+'~. Use '+def,'The two facts supply the right side of criterion. Its reverse implication concludes ~'+shortX+'~.');
    for(const [want,other] of [[A,B],[B,A]]){
      yield worked('extract '+want+' from '+shortX,manuscript(unpack,'Conclude '+want+'.'),'You need ~'+shortX+'~ with '+def,'Opening the definition yields both ~'+want+'~ and ~'+other+'~. Select the part required by the goal.');
      yield worked('refute '+shortX+' using a denial of '+want,'Temporarily assume ~'+shortX+'~ and use '+code(unpack)+' Apply the denial of ~'+want+'~. With Leo, enclose the temporary argument in ~\\subproof~ and ~\\qed~. Other writers can close it with ~We have shown '+shortX+' is false.~',def+' You also need ~'+want+' is false~.','Refuting one required condition rules out their conjunction. You do not need a refutation of ~'+other+'~.');
      yield worked('finish a proof of '+shortX+' when only '+want+' is known','Find a derivation of ~'+other+'~ first. Once you have it, use '+code(pack),def,'The existing fact ~'+want+'~ alone cannot supply both sides of the conjunction ~'+both+'~.');
    }
    yield worked('specialize the definition of '+shortX+' at F(a)',code(unpack.replace('with x','with F(a)').replaceAll('(x)','(F(a))')),'Assume ~'+short+'(F(a))~ and use '+def,'Each occurrence of ~x~ has the same input ~F(a)~. Replacing just one occurrence would change the rule.');
    yield worked('define '+shortX+' using either condition instead of both',code('Definition 1.2 (alternative). For any x, '+shortX+' iff ('+A+' or '+B+').'),'In a fresh theory, use '+declaration,'The disjunctive version permits ~'+A+'~ alone or ~'+B+'~ alone. Use proof by cases when unpacking it.');
  }

  // Witnesses depending on inputs, including composition of two stages.
  for(const r of relations) for(const u of terms){
    const R=(x,y)=>pair(r,x,y), a=R(u,'w'), b=R('w','v'), c=R(u,'v'), P='there exists y such that '+R(u,'y');
    const total=code('Axiom 1.2 (successor). For any x, there exists y such that '+R('x','y')+'.');
    const first='Conclude by successor with '+u+', calling the witness w: w and '+a+'.';
    const second='Conclude by successor with w, calling the witness v: v and '+b+'.';
    const ready='Assume the rule '+total+' Choose fresh names for the outputs.';
    const both='Conclude '+a+' and '+b+'.';
    yield worked('write an existential claim about an output of '+r+' at '+u,code('Theorem 1.3. There exists y such that '+R(u,'y')+'.'),'Declare ~'+r+'(,)~ and the vocabulary of ~'+u+'~. You need a proof of the existence claim.','Only the second input varies. The particular first input remains ~'+u+'~.');
    yield worked('name a witness for '+P,code(first),ready,'The name ~w~ is the output of this application. Keep ~'+a+'~ as its evidence.');
    yield worked('request a witness satisfying '+a,'Use ~We can let w be such that '+a+'.~ to ask for a justified choice.','For example, '+total+' supplies an output at ~'+u+'~.','A fully explicit alternative is '+code(first));
    yield worked('find a second witness after '+a,'Continue the chain from ~'+u+'~ through ~w~.\n'+code(second),ready+' First write '+code(first),'Feed ~w~ back into the rule, so that ~'+b+'~ starts where ~'+a+'~ ended.');
    yield worked('return the evidence for two successive '+r+' witnesses starting at '+u,manuscript(first,second,both),ready,'Retain both links in the last conclusion. The single fact ~'+b+'~ loses the connection with ~'+u+'~.');
    yield worked('avoid assuming a witness for '+R(u,'y'),'Use the available existence rule explicitly.\n'+code(first),ready,'Writing ~Assume '+a+'.~ gives you a new hypothesis. The citation justifies the choice from the rule already available.');
    yield worked('rename the output of '+a+' to a fresh k',code('Conclude by successor with '+u+', calling the witness k: k and '+R(u,'k')+'.'),ready,'Use ~k~ throughout this application. The output label and the subject in the property ~'+R(u,'k')+'~ must agree.');
    yield worked('use the first '+r+' witness at '+u+' to derive a fact independent of w',manuscript(first,'Conclude by trigger with '+u+', w: Alert('+u+').'),total+' Add ~Axiom 1.3 (trigger). For any x, y, if '+R('x','y')+' then Alert(x).~','The proof uses ~'+a+'~ internally. Its conclusion ~Alert('+u+')~ depends only on the original input.');
    yield worked('hide w in '+a+' by existential introduction','Use ~Conclude by existential introduction with w, (z) ↦ ('+R(u,'z')+'): '+P+'.~','Have ~'+a+'~ available, with the introduction lemma from the witness Masterclass.','The template keeps ~'+u+'~ fixed. Putting ~w~ in its slot recovers ~'+a+'~.');
    yield worked('combine '+a+' and '+b+' using transitivity',code('Conclude by join with '+u+', w, v: '+c+'.'),code('Axiom 1.3 (join). For any x, y, z, if '+R('x','y')+', '+R('y','z')+' then '+R('x','z')+'.')+' Use it after '+code(both),'A sequence of two witnesses does not automatically give the direct link ~'+c+'~. This extra rule licenses the join.');
    yield worked('express two existential outputs joined by '+r+' from '+u,code('There exists y, z such that '+R(u,'y')+' and '+R('y','z')+'.'),'A method to build the evidence is '+manuscript(first,second,both)+' This assumes '+total,'Using ~'+R(u,'z')+'~ for the second link would describe two departures from the original input. The required chain has middle point ~y~.');
  }

  // Operations: associativity, generating new names and rewriting a factor.
  for(const op of ops) for(const u of terms){
    const m=(x,y)=>pair(op,x,y), prod=m(u,'c'), lhs=m(prod,'d'), rhs=m(u,m('c','d'));
    const law=code('Axiom 1.2 (associativity). For any x, y, z, we have '+m(m('x','y'),'z')+' = '+m('x',m('y','z'))+'.');
    const square=m(u,u), diag='Diag('+u+')', sq='Theorem-Definition 1.3 (diagonal). Diag(x) = '+m('x','x')+'.';
    const named=manuscript(sq,'Introduce Diag(x) = '+m('x','x')+'.','QED.');
    const input='Use ~'+op+'(,)~ as a binary operation and declare the symbols in ~'+u+'~.';
    const call='Conclude by associativity with '+u+', c, d: '+lhs+' = '+rhs+'.';
    yield worked('reassociate '+lhs+' to the right',code(call),law,'The factors ~'+u+'~, ~c~ and ~d~ stay in this order. The new inner term is ~'+m('c','d')+'~.');
    yield worked('move from '+rhs+' to '+lhs,'First derive ~'+lhs+' = '+rhs+'~ using associativity. Apply a proved symmetry lemma for equality to get the requested direction.',law,code(call));
    yield worked('state a commutativity instance for '+prod,code('Theorem 1.3. '+prod+' = '+m('c',u)+'.'),input+' You need a commutativity rule or an independent proof.','Associativity only changes parentheses. This statement exchanges ~'+u+'~ and ~c~.');
    yield worked('use a left identity with '+m('e',u),code('Conclude by left identity with '+u+': '+m('e',u)+' = '+u+'.'),'Assume ~Axiom 1.2 (left identity). For any x we have '+m('e','x')+' = x.~','The identity ~e~ occupies the first slot of ~'+m('e',u)+'~. The entire second input replaces ~x~.');
    yield worked('use a right identity with '+m(u,'e'),code('Conclude by right identity with '+u+': '+m(u,'e')+' = '+u+'.'),'Assume ~Axiom 1.2 (right identity). For any x we have '+m('x','e')+' = x.~','The fixed second input ~e~ matches the right identity law at ~'+u+'~.');
    yield worked('apply idempotence to '+square,code('Conclude by idempotence with '+u+': '+square+' = '+u+'.'),'Assume ~Axiom 1.2 (idempotence). For any x we have '+m('x','x')+' = x.~','Both slots receive ~'+u+'~. The idempotence law has one independent input, even though ~'+op+'(,)~ has two.');
    yield worked('introduce a diagonal name for '+square,'Use a general name, then apply it at ~'+u+'~.\n'+named,input,'~Diag(x)~ has one free input because that same input fills both slots of ~'+m('x','x')+'~.');
    yield worked('expand '+diag+' to '+square,code('Conclude by diagonal#2 with '+u+': '+diag+' = '+square+'.'),named,'Component two of diagonal is an equation. Its parameter is replaced twice on the right to give ~'+square+'~.');
    yield worked('expand the first factor of '+m(diag,u),'Apply the equation ~'+diag+' = '+square+'~ with ~P('+m('',u)+')~ to deduce ~P('+m(square,u)+')~.',named+' Also establish ~P('+m(diag,u)+')~.','The outer property ~P()~ stays in place. The second argument ~'+u+'~ is fixed throughout the substitution.');
    yield worked('expand the second factor of '+m(u,diag),'To use ~'+diag+' = '+square+'~, choose ~P('+m(u,'')+')~. This takes ~P('+m(u,diag)+')~ to ~P('+m(u,square)+')~.',named+' Start with the property of the unexpanded product.','Filling the empty slot with ~'+diag+'~ must recover the starting fact. The first factor ~'+u+'~ stays fixed.');
    yield worked('compare the two powers '+m(square,u)+' and '+m(u,square),code('Conclude by associativity with '+u+', '+u+', '+u+': '+m(square,u)+' = '+m(u,square)+'.'),law,'This single substitution uses ~'+u+'~ at all three parameters. No commutativity assumption occurs.');
  }

  // Order examples, following the unit/counit proof in the Masterclass.
  for(const [f,g] of [['F','G'],['L','R'],['Left','Right'],['Lower','Upper'],['Free','Forget'],['Image','Preimage'],['Join','Bound'],['Extend','Restrict'],['Up','Down'],['Send','Return']]) for(const u of terms){
    const F=x=>plug(f,x), G=x=>plug(g,x), unit=x=>x+' ≤ '+G(F(x)), counit=x=>F(G(x))+' ≤ '+x;
    const U=unit(u), V=counit(u), left=F(u)+' ≤ c', right=u+' ≤ '+G('c');
    const adj=code('Axiom 1.5 (adjunction). For any x, y, '+F('x')+' ≤ y iff x ≤ '+G('y')+'.');
    const refl=x=>'Conclude by reflexivity with '+x+': '+x+' ≤ '+x+'.';
    const fw=(x,y)=>'Conclude by the forward direction of adjunction with '+x+', '+y+': '+x+' ≤ '+G(y)+'.';
    const bw=(x,y)=>'Conclude by the reverse direction of adjunction with '+x+', '+y+': '+F(x)+' ≤ '+y+'.';
    const laws=adj+' Assume reflexivity and transitivity of ~≤~.';
    const trans=(x,y,z)=>'Conclude by transitivity with '+x+', '+y+', '+z+': '+x+' ≤ '+z+'.';
    yield worked('derive '+U+' from adjunction',manuscript(refl(F(u)),fw(u,F(u))),laws,'Use ~'+F(u)+'~ as the second input. The reflexive inequality is exactly the left side of the equivalence.');
    yield worked('derive '+V+' from adjunction','Use the counit argument at ~'+u+'~.\n'+manuscript(refl(G(u)),bw(G(u),u)),laws,'Use ~'+G(u)+'~ as the first input. The reflexive inequality is exactly the right side of the equivalence.');
    yield worked('turn '+left+' into '+right,code(fw(u,'c')),adj+' Supply ~'+left+'~ first.','The left adjoint is ~'+f+'()~. Moving across this comparison applies ~'+g+'()~ to ~c~.');
    yield worked('turn '+right+' into '+left,code(bw(u,'c')),adj+' Supply ~'+right+'~ first.','The reverse citation keeps parameter order. Its first input is ~'+u+'~, its second is ~c~.');
    yield worked('specialize the adjunction to compare '+left+' with '+right,'The required instance is ~'+left+' iff '+right+'~. In either direction supply ~with '+u+', c~.',adj,'The names of the variables are local to the axiom. Both occurrences of its first variable now stand for ~'+u+'~.');
    yield worked('obtain the unit at '+G(u)+' with '+f+' and '+g,manuscript(refl(F(G(u))),fw(G(u),F(G(u)))),laws,'The result is ~'+unit(G(u))+'~. For this unit the whole argument is ~'+G(u)+'~.');
    yield worked('obtain the counit at '+F(u)+' with '+f+' and '+g,manuscript(refl(G(F(u))),bw(G(F(u)),F(u))),laws,'The result is ~'+counit(F(u))+'~. Substitute ~'+F(u)+'~ for the right-side variable.');
    yield worked('prove '+F(u)+' ≤ '+F('c')+' using '+g+' and '+u+' ≤ c',manuscript(trans(u,'c',G(F('c'))),bw(u,F('c'))),laws+' Derive the unit ~'+unit('c')+'~ first.','The intermediate target is ~'+u+' ≤ '+G(F('c'))+'~. The reverse direction then gives monotonicity at these inputs.');
    yield worked('prove '+G(u)+' ≤ '+G('c')+' using '+f+' and '+u+' ≤ c',manuscript(trans(F(G(u)),u,'c'),fw(G(u),'c')),laws+' First obtain ~'+V+'~.','The intermediate target is ~'+F(G(u))+' ≤ c~. The forward direction then gives the required comparison.');
    yield worked('show '+G(F(G(u)))+' = '+G(u)+' by antisymmetry','Prove ~'+unit(G(u))+'~ by the unit. Apply monotonicity of ~'+g+'()~ to ~'+V+'~ for the opposite comparison.',laws+' You also need antisymmetry and a proof of monotonicity of ~'+g+'()~.','The two comparable terms are ~'+G(F(G(u)))+'~ and ~'+G(u)+'~. Apply antisymmetry with those terms in that order.');
    yield worked('show '+F(G(F(u)))+' = '+F(u)+' by antisymmetry','The counit gives ~'+counit(F(u))+'~. Apply monotonicity of ~'+f+'()~ to ~'+U+'~ for the other direction.',laws+' You also need antisymmetry and a proof of monotonicity of ~'+f+'()~.','The order axioms identify ~'+F(G(F(u)))+'~ with ~'+F(u)+'~ once you have both comparisons.');
  }

  // Composition via a fresh intermediate point. This is a binary relation
  // built from two arbitrary relations, without any transitivity assumption.
  for(const r of relations) for(const s of ['T','Next','Moves','Follows','Leads','Passes','Sends','Crosses','Visits','Enters']){
    const chain=r+'Then'+s, fact=chain+'(x,z)',via='Via'+r+s, triple=via+'(x,y,z)';
    const path=(m)=>pair(r,'x',m)+' and '+pair(s,m,'z'), exists='there exists y such that '+triple;
    const d1=code('Definition 1.2 (via). For any x, y, z, '+triple+' iff ('+path('y')+').');
    const d2=code('Definition 1.3 (composite). For any x, z, '+fact+' iff ('+exists+').');
    const info=d1+'\n'+d2;
    const tuck='Conclude by the reverse direction of via with x, y, z: '+triple+'.';
    const hide='Conclude by existential introduction with y, (t) ↦ ('+via+'(x,t,z)): '+exists+'.';
    const close='Conclude by the reverse direction of composite with x, z: '+fact+'.';
    const lift='Conclude by the forward direction of composite with x, z, calling the witness w: w and '+via+'(x,w,z).';
    const split='Conclude by the forward direction of via with x, w, z: '+path('w')+'.';
    const why='The middle point connects the second argument of ~'+r+'(,)~ to the first argument of ~'+s+'(,)~.';
    yield worked('declare symbols for composing '+r+' with '+s,code('Formulators 1.1. '+r+'(,), '+s+'(,), '+via+'(,,), '+chain+'(,).'),'Start a theory and choose fresh names for the ternary and binary helpers.',why);
    yield worked('define '+triple+' as a path with a named middle point',d1,'Declare ~'+r+'(,), '+s+'(,), '+via+'(,,)~.',why);
    yield worked('define '+fact+' by hiding the middle point',d2,d1+' Declare ~'+chain+'(,)~ as well.',why+' The resulting relation has just the two endpoints.');
    yield worked('derive '+triple+' from two links',code(tuck),d1+' First establish ~'+path('y')+'~.',why);
    yield worked('unpack '+triple+' into two links',code('Conclude by the forward direction of via with x, y, z: '+path('y')+'.'),d1+' First establish ~'+triple+'~.',why);
    yield worked('hide the middle argument of '+triple,code(hide),'Use the existential introduction lemma from the witness Masterclass and establish ~'+triple+'~.','Only the middle slot in ~'+via+'(x,t,z)~ varies. Substituting ~y~ must recover your original statement.');
    yield worked('prove '+fact+' from '+path('y'),manuscript(tuck,hide,close),info+'\nYou also need the existential introduction lemma.',why+' No transitivity rule is needed.');
    yield worked('choose a relay for '+fact,code(lift),info+' Establish ~'+fact+'~ and use a fresh ~w~.','The chosen witness satisfies ~'+via+'(x,w,z)~. It can depend on both endpoints.');
    yield worked('recover both underlying links from '+fact,manuscript(lift,split),info+' Assume ~'+fact+'~.',why+' Both returned links use ~w~.');
    yield worked('form the theorem giving '+fact+' from composable links',code('Theorem 1.4. For any x, y, z, if '+pair(r,'x','y')+', '+pair(s,'y','z')+' then '+fact+'.'),info,'Begin with ~Let x, y, z be such that '+pair(r,'x','y')+', '+pair(s,'y','z')+'.~ Keep this ~y~ as the witness.');
    yield worked('diagnose a reversed second link when proving '+fact,'After ~'+pair(r,'x','y')+'~ you need ~'+pair(s,'y','z')+'~. The opposite assertion ~'+pair(s,'z','y')+'~ requires a reversal rule before it can help.',info,why);
  }
};
