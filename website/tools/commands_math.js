// Expression and typesetting patterns in the manuscript language. Examples are
// fragments in a suitable scope, as in the editor's translation dictionary.
const commandMath = [
  {title:'Writing expressions',items:[
    ['P(…)','Fill a place in a declared formulator. If P() is unary, P(a) uses a as its argument. A second pair of parentheses can contain a nested expression.','P(f(a))','apply predicate function term unary formula'],
    ['R(…, …)','Supply several arguments in order. R(a,b) and R(a)(b) fill the same two consecutive places of R(,).','R(a,b)','application binary R(a)(b) T(a,b,c)'],
    ['… precedes …','Fill a pattern with an expression on either side. Here the theory must have declared () precedes (). The same method works for a symbol such as ∈.','f(a) precedes b','infix relation a ∈ b operator'],
    ['… is valid','Fill a place before a fixed phrase. The words come from your declaration, here () is valid. Parenthesise a compound argument to show where the phrase starts.','(f(a)) is valid','postfix predicate formulator'],
    ['⟨…, …⟩','If the theory declares ⟨(,)⟩, the angle brackets belong to that pattern. The comma separates its two inputs.','⟨a,f(b)⟩','delimiters pair bracket enclosing pattern'],
    ['(…)','Group an expression to set its scope. Here the negation applies to the whole alternative. Removing the parentheses negates only Q(a).','(P(a) or Q(a)) is false','parentheses round brackets precedence'],
    [',','Separate entries of a statement or arguments of a formulator. In this example the first comma belongs to R. The second separates two assertions.','R(a,b), P(a) or Q(a)','comma list conjunction and'],
    [':  ·  group the rest','In a proof paragraph, a grouping colon takes the rest of the expression together, up to a closing bracket, the sentence end or a trailing proof hint. Here it groups Q(a) or S(a).','Suppose P(a) and: Q(a) or S(a).','colon scope force brackets parentheses'],
    ['Raw [ADA]','Choose Raw [ADA] at the caret to enter literal brackets and colons in a fixed-width font. LaTeX shortcuts stay off in this expression. Outside an argument, an isolated expression is displayed without asserting it. Inside a proof, submit a statement as a step. The example repeats an available premise.','Proof. [R[a][b]]. QED.','Notebook raw native bracket mode'],
    ['[…]  ·  exact [ADA]','Use square brackets to write the underlying expression directly. Each argument has its own brackets. The outer pair makes the formula one component of a statement.','[R[a][b]]','explicit literal raw formula square brackets'],
    ['[…]:[…]','Write an inference in explicit [ADA]. Its inputs and conditions come before the colon and its outputs after it. The outer brackets enclose the inference as one component.','[[x][P[x]]:[Q[x]]]','colon inference explicit syntax statement'],
    ['$  ·  choose a formulator','In Source, type $ and press Space to list names in scope. Type part of a name to narrow the list and press Tab to accept. The chosen expression replaces the prompt.','P($)','tokens lookup vocabulary suggestions autocomplete']
  ]},
  {title:'Quantifiers and conditions',items:[
    ['For any …','Bind the listed inputs for this inference. A name such as x has no places. A parameter such as F() ranges over admissible unary inputs.','For any x, F(), if F(x) then F(x)','universal arbitrary all parameter ∀'],
    ['For all …','An alternative to “For any”. Put a comma after the inputs. A second quantifier can then introduce an output that depends on them.','For all x, there exists y such that R(x,y)','universal quantification ∀'],
    ['If … then …','State what follows when the conditions hold. Separate several conditions with commas or “and”. The conclusion can itself be an inference.','If P(a) and Q(a) then S(a)','conditional implication implies hypotheses premises ⇒'],
    ['If we are given … then …','Infer additional inputs from the conditions in order of first use. Names already fixed in the context keep their meanings.','If we are given x = y then y = x','implicit inputs infer parameters'],
    ['Given …, we can conclude …','Leo reads theorem statements with the same phrases as proof lines. “Assuming P(x), we obtain Q(x)” and “We obtain Q(x) by assuming P(x)” both state “If we are given P(x) then Q(x)”. A proof is still required.','Given P(x), we can conclude P(x)','conditional premise conclusion implicit inputs'],
    ['then …','End the conditions and begin the result. The result extends to the end of the current group. Here both Q(a) and S(a) follow from P(a).','If P(a) then Q(a) and S(a)','consequent conclusion conditional'],
    ['we have …','Inside an inference, introduce its assertions explicitly. In “For any x, we have P(x)” the words “we have” may be omitted. At the start of a proof step they have a separate search function.','For any x, we have P(x)','result assertion inference conclusion'],
    ['There exists …','Introduce one or more fresh outputs. Their shared condition comes after “such that”. Distinct names alone do not assert inequality.','There exists x, y such that R(x,y)','existential witness witnesses ∃'],
    ['There is some …','Another spelling of “There exists”. With no property, this simply asks for an output of the indicated shape.','There is some x','existential existence witness ∃'],
    ['such that …','State what holds for the outputs just introduced. Here the same x must satisfy both P and Q.','There exists x such that P(x) and Q(x)','existential condition property witness'],
    ['then for some … we have …','Introduce fresh outputs under a condition. Applying this rule to a with evidence for P(a) yields a witness and its relation to a.','For any x, if P(x) then for some y we have R(x,y)','conditional existence then there exists output witness'],
    ['There does not exist …','Negate the full existence claim. The example rules out a single x satisfying both properties. P and Q could still hold at different points.','There does not exist x such that P(x) and Q(x)','negative existential nonexistence ∄']
  ]},
  {title:'Logical expressions',items:[
    ['… and …','Join statement components. In this example P(a) and Q(a) travel together as the first alternative.','P(a) and Q(a) or S(a)','conjunction both ∧'],
    ['… or …','Give alternatives. In the default reading, derive a common result by establishing it in each case. A declared infix () or () can give the word its own meaning.','P(a) or Q(a) or S(a)','disjunction cases alternatives ∨'],
    ['… implies …','Write an implication with the premise first. By default this has the same reading as “If P(x) then Q(x)” under the given input. A declared infix can override the shortcut.','For any x, P(x) implies Q(x)','conditional implication ⇒'],
    ['… iff …','State both implications. Here each direction has the same input x. To use one direction, select it by name or component number. To prove the equivalence, establish both.','For any x, P(x) iff Q(x)','if and only if equivalence biconditional ⇔'],
    ['Truth','In kernels 63 and 64, Truth means [:]. Prove it with “Assume nothing. Conclude nothing.” Earlier kernels use [:[x]] for Truth.','Truth','empty inference premises conclusion nothing'],
    ['true','Both true and True expand to the identity rule. For any R() and u, the premise R(u) gives R(u).','true','truth identity tautology'],
    ['false','The default expansion gives R(u) for arbitrary R() and u without a premise. A proof of false therefore supports any instance of this rule.','false','falsity contradiction absurdity explosion'],
    ['contradiction','A spelling of “false”. As a conclusion it requires evidence just like any other assertion.','If P(a) then contradiction','falsity absurdity negation'],
    ['… holds','You can add “holds” after an assertion without changing its meaning. The same wording works in “Assume P(a) holds.” and “Conclude P(a) holds.”','If P(a) holds then Q(a)','condition hypothesis assume suppose conclude optional wording'],
    ['… is false','Negate the preceding assertion. “P(a) is false” means that P(a) implies false. In this example only Q(a) is negated.','P(a) or Q(a) is false','postfix negation not ¬'],
    ['It is false that …','Negate everything that follows within this group. The example excludes P(a) and Q(a) holding together.','It is false that P(a) and Q(a)','prefix negation not ¬'],
    ['It is not true that …','Another wording for “It is false that”. Close the group with a parenthesis to end the negation early.','(It is not true that P(a)) and Q(a)','prefix negation ¬'],
    ['Law of Excluded Middle','Abbreviate double negation elimination for arbitrary X() and x. To use this principle, supply it as a hypothesis or establish it in the current context.','If Law of Excluded Middle then P(a) or P(a) is false','LEM classical logic double negation elimination'],
    ['… = …','By default, a = b transports an arbitrary unary property from a to b. A declared or inherited () = () takes its meaning from the theory.','For any x, y, F(), if x = y, F(x) then F(y)','equality Leibniz substitution'],
    ['… ≠ …','By default, abbreviate the negation of equality. Use the equality reading of the current theory.','a ≠ b','inequality unequal not equal negation']
  ]},
  {title:'Symbolic logic',items:[
    ['¬(…)','Negate a complete assertion. The parentheses show that the entire conjunction is assumed in deriving a contradiction.','¬(P(a) ∧ Q(a))','negation not is false'],
    ['… ∧ …','In new theories, ∧ groups the assertions into one inference with no premises. An unparenthesised chain forms a single group. Use the word “and” to list separate components. Older theories keep the flat reading. A declared operation takes precedence.','P(a) ∧ Q(a)','and conjunction'],
    ['… ∨ …','Express a logical alternative. To use it by cases, show that each side leads to the desired assertion.','P(a) ∨ Q(a)','or disjunction'],
    ['… ⇒ …','Express an implication between filled assertions. In the example, evidence for P(a) lets you infer Q(a).','P(a) ⇒ Q(a)','implies if then implication'],
    ['… ⇔ …','Express both directions of a logical implication. The first goes left to right and the second goes right to left.','P(a) ⇔ Q(a)','iff equivalence biconditional'],
    ['∀(…)(…)','Bind one nullary name in the formula that follows. Here the entire implication is within the quantifier. Use “For any” to bind several inputs or a formulator with places.','∀(x)(P(x) ⇒ Q(x))','for all for any universal quantifier'],
    ['∃(…)(…)','Introduce one fresh nullary output and give its property in the second pair of parentheses. Nest another quantifier for a second name.','∃(x)(P(x) ∧ Q(x))','there exists existential witness quantifier']
  ]},
  {title:'LaTeX input in Notebook',items:[
    ['\\frac{…}{…}',
     'In prose, typeset a fraction. In a formal expression, use the theory’s matching fraction template or division notation. Its meaning depends on the available formulators.',
     '\\frac{a+b}{c}','fraction division latex dfrac tfrac'],
    ['\\sqrt{…}',
     'In prose, typeset a square root. In a formal expression the editor looks for the theory’s square-root template or uses the radical symbol. The theory must provide the operation.',
     '\\sqrt{x}','radical square root latex'],
    ['\\operatorname{…}',
     'Write an operator name upright. In a formal expression use the corresponding declared formulator. A typesetting command does not declare a name.',
     '\\operatorname{Size}(A)','operator upright mathrm latex'],
    ['\\left(…\\right)',
     'In prose, scale the delimiters to their contents. In a formal expression the parentheses group the terms.',
     '\\left(\\frac{a}{b}\\right)','delimiters sized brackets latex'],
    ['_{…} and ^{…}',
     'Write subscripts or superscripts. The editor can convert common scripts to Unicode. In prose, use dollar signs around a formula for full LaTeX layout. A raised numeral alone does not define exponentiation.',
     'x_{12}^{2}','subscript superscript latex power index'],
    ['\\binom{…}{…}',
     'In prose, typeset a binomial coefficient. To reason about it in a theory, define and use a formulator for the coefficient.',
     '$\\binom{n}{k}$','combinations latex choose']
  ]}
];

// These fragments belong to comments, headings and the display editor.
// They change the printed presentation without becoming proof steps.
commandMath.push({title:'Typesetting and diagrams',items:[
  ['$…$  ·  inline mathematics',
   'In a comment, heading, cover field or display template, set a LaTeX formula within the sentence. In an ordinary Source deduction a single $ starts the formulator picker.',
   'Every $x\\in A$ has an image.','inline latex dollar text'],
  ['\\(…\\)',
   'An alternative pair of delimiters for inline LaTeX in prose, headings and the cover.',
   'An arrow \\(f\\colon A\\to B\\) has domain \\(A\\).','inline mathematics'],
  ['$$…$$  ·  displayed mathematics',
   'Centre a formula on a separate line in a comment or display template. In a manuscript comment, keep the two delimiters on the same source line.',
   '$$\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$$','block equation latex dollar'],
  ['\\[…\\]',
   'Use this pair in a comment for a displayed LaTeX formula. Double braces are available if you want the manuscript’s own notation instead.',
   '\\[A\\cap B=B\\cap A\\]','block equation display'],
  ['#1, #2, …  ·  template inputs',
   'In a formulator display, replace each numbered slot by the corresponding input. The display can reverse their order. For R(a,b) the example prints “b is reachable from a”.',
   '$#2$ is reachable from $#1$','argument placeholders formulator display'],
  ['#3(x)  ·  template application',
   'In a display template, fill a place of a formulator supplied as an input. Here input 3 is a property with one place and input 2 is the bounding set.',
   '$\\{x\\in #2\\mid #3(x)\\}$','argument slot bound letter'],
  ['\\begin{tikzcd} … \\end{tikzcd}',
   'Display a commutative diagram in a template. For Arr(C,f,A,B) the third and fourth inputs are the endpoints. The second labels the arrow.',
   '$$\\begin{tikzcd}\n#3 \\arrow[r,"#2"] & #4\n\\end{tikzcd}$$','tikz-cd arrow diagram matrix'],
  ['\\xymatrix{…}',
   'In Notebook, type \\xym and press Tab to start a diagram. Use & between columns and \\\\ between rows. Add @C=3em or @R=2em before the opening brace to adjust spacing. Open Live PDF in the online Notebook to compile with Xy-pic. Full LaTeX preserves Xy-pic options and labels.',
   '\\xymatrix{A \\ar[r]^f \\ar[d]_g & B \\ar[d]^h \\\\ C \\ar[r]_k & D}','xy-pic diagram arrows commutative square'],
  ['\\ar[ … ]','Draw an Xy-pic arrow inside a matrix. Use r, l, u and d to move right, left, up and down. Combine letters for a diagonal. Place the label above with ^ or below with _.','\\ar[dr]^{f}','xymatrix arrow label'],
  ['\\ar@{…}[ … ]','Select an Xy-pic arrow style. A double arrow, a dashed arrow and two arrowheads have distinct meanings chosen by the author.','\\ar@{->>}[r]_{q}','xymatrix arrow style'],
  ['\\usepackage{…}','Load a package for Full LaTeX. Enter this as a separate LaTeX block. Live PDF uses the browser package collection. Choose Add files for an extra style and its dependencies.','\\usepackage{mathtools}','latex preamble'],
  ['\\newcommand{…}','Define an author macro in the LaTeX preamble. Use #1 for the first input and #2 for the second. Notebook previews simple braced definitions.','\\newcommand{\\catname}[1]{\\mathbf{#1}}','latex macro preamble'],
  ['\\DeclareMathOperator{…}{…}','Give a named operator the standard upright type and spacing in a native LaTeX document.','\\DeclareMathOperator{\\Hom}{Hom}','latex operator preamble'],
  ['\\begin{tikzpicture} … \\end{tikzpicture}',
   'Use named nodes and arrows in a display template. The editor recognises a subset of TikZ for diagrams. Start with Insert a diagram to see supported forms.',
   '\\begin{tikzpicture}\n\\node (a) at (0,0) {$A$};\n\\node (b) at (3,0) {$B$};\n\\draw[->] (a) -- node[above] {$f$} (b);\n\\end{tikzpicture}','tikz draw arrows node diagram']
]});

// Leave the examples on one line so authors can insert them in a paragraph.
{
 const matrix='a & b \\\\ c & d',equations='a &= b \\\\ c &= d';
 function environment(name,description,body){
   return ['\\begin{'+name+'} … \\end{'+name+'}',description,
     '\\begin{'+name+'} '+body+' \\end{'+name+'}','math environment '+name]
 }
 const matrices=[
   ['matrix','without delimiters'],['pmatrix','in parentheses'],['bmatrix','in square brackets'],
   ['Bmatrix','in braces'],['vmatrix','between single vertical bars'],['Vmatrix','between double vertical bars']
 ];
 commandMath.push({title:'Math environments',items:[
   ['\\begin{…}','Open a LaTeX environment inside a mathematical display. For a complete pair, select the environment by name.','\\begin{matrix}','start math environment'],
   ['\\end{…}','Close the environment with the same name and capitalisation as its opening.','\\end{matrix}','close math environment'],
   ...matrices.map(([name,style])=>environment(name,'Set a matrix '+style+'. Use & between cells and \\\\ between rows.',matrix)),
   environment('smallmatrix','Fit a compact matrix within a line of text. Add your own delimiters if needed.',matrix),
   environment('array','Specify the alignment of each column in the first group. Here both columns are centred.','{cc} '+matrix),
   environment('cases','Set branches after a left brace. Each row gives a value followed by its condition.','x & x \\ge 0 \\\\ -x & x < 0'),
   environment('aligned','Align several rows within one formula. Place & before the relation in each row.',equations),
   environment('alignedat','Choose the number of aligned column pairs in the first group. This example uses one pair.','{1} '+equations),
   environment('gathered','Centre several formulas on separate rows inside one display.','a = b \\\\ c = d'),
   environment('split','Break one long equation across several aligned rows.','a &= b + c \\\\ &\\quad + d'),
   ...['align','align*'].map(name=>environment(name,'Align equations at the & marks in a display. An asterisk suppresses automatic equation numbers in LaTeX.',equations)),
   ...['gather','gather*'].map(name=>environment(name,'Centre successive equations in a display. An asterisk suppresses automatic equation numbers in LaTeX.','a = b \\\\ c = d')),
   ...['equation','equation*'].map(name=>environment(name,'Set one equation on a separate line. An asterisk suppresses automatic equation numbering in LaTeX.','a = b'))
 ]})
}
