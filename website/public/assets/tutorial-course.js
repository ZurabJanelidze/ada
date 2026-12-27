// Each exercise is a complete, self-contained manuscript when its editable
// part is filled in. Keep declarations and proofs in the editor's own syntax.
(() => {
'use strict';
const first = `Theory 1 (Tiles).
Formulators 1.1. a, () is square, () is rectangular.
Axiom 1.2. For any x, if x is square then x is rectangular.
Axiom 1.3. a is square.
Theorem 1.4. a is rectangular.`;
const shapes = `Theory 1 (Tiles).
Formulators 1.1. a, () is square, () is rectangular, () has four sides.
Axiom 1.2. For any x, if x is square then x is rectangular.
Axiom 1.3. For any x, if x is rectangular then x has four sides.`;
const rectangle = 'Conclude by Axiom 1.2 with a: a is rectangular.';
const sides = 'Conclude by Axiom 1.3 with a: a has four sides.';
const pair = shapes.replace('1.1. a,','1.1. a, b,')+'\nAxiom 1.4. a is square.\nAxiom 1.5. b is square.';
const rectangles = 'Conclude by Axiom 1.2 with a and by Axiom 1.2 with b: a is rectangular, b is rectangular.';
const bothSides = 'Conclude by Axiom 1.3 with a and by Axiom 1.3 with b: a has four sides, b has four sides.';
const general = 'Lemma (four sides) 1.4. For any x, if x is square then x has four sides.';
const arbitrary = 'Let x be such that x is square.';
const applySquare = 'Conclude by Axiom 1.2 with x: x is rectangular.';
const applyRect = 'Conclude by Axiom 1.3 with x: x has four sides.';
const closeSquare = 'We have shown that for any x, if x is square then x has four sides.';
const squareProof = [arbitrary,applySquare,applyRect,closeSquare,'QED.'].join(' ');
const tiles = [
  {
    id:'first-proof',title:'Your first proof',
    intro:'Tile `a` is square. Can you prove it is rectangular? Start with the two facts below, called axioms. Which one gives you the rule to apply?',
    task:'Choose a conclusion below. Add `QED.` to mark the end, then check your proof.',
    before:first,starter:'',solution:rectangle+' QED.',
    choices:[rectangle,'Conclude by Axiom 1.3: a is rectangular.','QED.'],
    hints:['An axiom is a starting assumption. Which axiom says something about every square?', 'Axiom 1.2 applies to every square. Use `with a` to put your tile in place of `x`.'],
    mistakes:[['by Axiom 1.3','Axiom 1.3 tells you the tile is square. You still need the rule that takes you from square to rectangular.']],
    why:'You applied a general rule to one object. [ADA] found the required fact, `a is square`, among your axioms. Try removing `with a` and checking again. Here the conclusion gives [ADA] enough information to fill in the object.'
  },
  {
    id:'two-steps',title:'Find the missing step',
    intro:'How many sides does the tile have? Axiom 1.3 tells you how many sides a rectangle has. The only fact about `a` says it is square.',
    task:'Work backwards from the goal. Establish the fact needed by Axiom 1.3, then use it.',
    before:shapes+'\nAxiom 1.4. a is square.\nTheorem 1.5. a has four sides.',
    starter:'',solution:rectangle+' '+sides+' QED.',
    choices:[sides,rectangle,'Conclude by Axiom 1.2 with a: a has four sides.','QED.'],
    hints:['What must be true of a tile before Axiom 1.3 applies?', 'Use Axiom 1.2 to obtain `a is rectangular`. That conclusion becomes available to your very next step.'],
    mistakes:[['^Conclude by Axiom 1.3','Axiom 1.3 needs a rectangle. First use the square rule to supply one.'],['1.2 with a: a has','Axiom 1.2 only gives you a rectangle. Save the count for the next step.']],
    why:'A conclusion can serve as a premise for the next rule. Finding a proof often starts with asking what would justify the final sentence.'
  },
  {
    id:'together',title:'Two tiles in one step',
    intro:'Tiles `a` and `b` are both square. You can apply the same rule to each tile in one step. In v60 this is called simultaneous rewriting.',
    task:'Join two applications with `and by`. Read the inputs before the colon and check that the results cover both tiles.',
    before:pair+'\nTheorem 1.6. a is rectangular, b is rectangular.',
    starter:'',solution:rectangles+' QED.',
    choices:[rectangles.replace('with b:', 'with a:'),rectangles,'QED.'],
    hints:['Axiom 1.2 takes one tile at a time. Give each application its own input.', 'Read the two `with` phrases. One should name `a` and the other `b`.'],
    mistakes:[['with a and by Axiom 1.2 with a','Both applications use tile a. Which input would produce the second rectangle?']],
    why:'Each application had its own evidence when the step began. The statement after the colon tells [ADA] which results to check. Writing b in the result cannot turn a second application to a into evidence about b.'
  },
  {
    id:'next-step',title:'Which facts are ready?',
    intro:'Count the sides of both tiles. The square rule gives you two rectangles. Can the rule about sides use those rectangles in the very same step?',
    task:'Try the sentence that mixes the two rules. Read the feedback, reset and group the applications that can run together.',
    before:pair+'\nTheorem 1.6. a has four sides, b has four sides.',
    starter:'',solution:rectangles+' '+bothSides+' QED.',
    choices:[bothSides,rectangles,'Conclude by Axiom 1.2 with a and by Axiom 1.3 with a: a is rectangular, a has four sides.','QED.'],
    hints:['Axiom 1.3 needs a rectangle. List the facts you have before the first step.', 'First establish both rectangles together. In a second sentence apply Axiom 1.3 to both tiles.'],
    mistakes:[['^Conclude by Axiom 1.2 with a and by Axiom 1.3','The second application cannot see the rectangle produced beside it. Start a new sentence to use that result.'],['^Conclude by Axiom 1.3','You know both tiles are square. What must you establish before counting sides?']],
    why:'Every selection sees the facts available at the start of its step. A missing condition stays in the result as a premise. The next step can use both new facts, even when the sentences share one line.'
  },
  {
    id:'any-square',title:'Prove it for every square',
    intro:'Nothing in that argument depended on the particular tile. A lemma is a result you prove so you can use it again. The first sentence below takes an arbitrary square `x`.',
    task:'Repeat the two steps with `x`. Use `We have shown` to close the argument about an arbitrary square, then end the proof.',
    before:shapes+'\n'+general,starter:arbitrary,solution:squareProof,
    choices:[applyRect,closeSquare,applySquare,'QED.'],
    hints:['Inside the argument, `x is square` is a temporary assumption. Axiom 1.2 applies to `x` just as it applied to `a`.','After counting the sides of `x`, state the whole conditional with `We have shown that for any x, …`.'],
    why:'You assumed only what the lemma permits. Closing the argument frees you from that temporary assumption and gives a rule for every square.'
  },
  {
    id:'reuse',title:'Give a proof a name',
    intro:'The lemma now has a name, `four sides`. A new tile arrives. How much of the previous argument do you need to write again?',
    task:'Cite the lemma by its name or number, using `a` in place of `x`. Aim for one conclusion.',
    before:[shapes,general,squareProof,'Axiom 1.5. a is square.','Theorem 1.6. a has four sides.'].join('\n'),
    starter:'',solution:'Conclude by four sides with a: a has four sides. QED.',
    choices:['Conclude by four sides with x: a has four sides.','Conclude by four sides with a: a has four sides.','QED.'],
    hints:['Read the lemma as a rule with a slot. What object do you want to put in it?', 'Try `Conclude by Lemma 1.4 with a: a has four sides.` and finish the proof.'],
    mistakes:[['with x','The letter x belongs to the general rule. The object available here is a.']],
    why:'The lemma packages two steps into one citation. Next you will build the vocabulary and assumptions of a theory yourself.'
  }
];

const heading = 'Theory 1 (Greenhouse).\n# Section (Seed trays):';
const words = 'Formulators 1.1. s, t, In(,), Warm(), Damp(), Sprouts().';
const language = heading+'\n'+words;
const facts = ['Axiom 1.2. In(s,t).','Axiom 1.3. Warm(t).','Axiom 1.4. Damp(t).'];
const observations = [language,...facts].join('\n');
const law = 'Axiom 1.5 (germination). For any x, y, if In(x,y), Warm(y), Damp(y) then Sprouts(x).';
const growth = 'Theorem (first shoot) 1.6. Sprouts(s).';
const growing = [
  {
    id:'new-theory',title:'Start a manuscript',kind:'write',
    intro:'Imagine a greenhouse with a very simple rule for growing seeds. A theory is a place to say what the symbols mean, what you assume and what follows. Begin with its title.',
    task:'Name Theory 1 “Greenhouse” and add a section called “Seed trays”. Keep each heading on its own line.',
    before:'',starter:'',solution:heading,
    choices:['# Section (Seed trays):','Theory 1 (Greenhouse).','## Subsection (Seed trays):'],
    hints:['Begin with the theory. The number identifies it in this manuscript.', 'A section starts with one `#`. The title goes in parentheses and the heading ends with a colon. Two hashes start a subsection.'],
    why:'Headings help readers navigate the manuscript. Adding a section makes no mathematical assumptions. In the full editor the numbering can be filled in for you.'
  },
  {
    id:'formulators',title:'Invent your vocabulary',kind:'write',
    intro:'Call the seed `s` and the tray `t`. A formulator is a pattern for writing expressions. In `Warm()` there is one slot. In `In(,)` there are two, so you can write `In(s,t)`.',
    task:'Declare both names, the two-place relation In, and three one-place properties Warm, Damp and Sprouts.',
    before:heading,starter:'',solution:words,
    choices:['Formulators 1.1. s, t, In(), Warm(), Damp(), Sprouts().',words,'Formulators 1.1. s, t, In(,), Warm, Damp, Sprouts.'],
    hints:['Count the inputs. A bare name needs none. A property needs one. The relation takes the seed first and the tray second.', 'The comma inside `In(,)` separates its two empty slots. Commas outside parentheses separate the formulators.'],
    mistakes:[['In\\(\\)','In needs two inputs, the seed and its tray. Put a comma inside the parentheses.'],['Warm,','A bare Warm cannot take a tray. Give each property a pair of parentheses.']],
    why:'The declaration fixes the vocabulary for later use. It lets you write “the tray is warm” while leaving open whether that statement holds.'
  },
  {
    id:'observations',title:'State the starting facts',kind:'write',
    intro:'You see a seed in a tray. The tray is warm and damp. Record each observation as a separate axiom so it has its own reference.',
    task:'Write Axioms 1.2 to 1.4 in this order. Put the seed in the tray, then describe the tray’s warmth and dampness.',
    before:language,starter:'',solution:facts.join('\n'),
    choices:[facts[2],'Axiom 1.2. In(t,s).',facts[0],facts[1]],
    hints:['Read `In(x,y)` as “x is in y”. Which object goes in the first slot?', 'The last two facts are `Warm(t)` and `Damp(t)`. Give each axiom its own line and full stop.'],
    mistakes:[['In\\(t,\\s*s\\)','That puts the tray in the seed. Both expressions are well formed, so the intended meaning matters.']],
    why:'[ADA] checks deductions from your axioms. You are responsible for choosing assumptions that describe the situation you mean.'
  },
  {
    id:'rule',title:'Write a general rule',kind:'write',
    intro:'In this idealised greenhouse, every seed in a warm, damp tray sprouts. The rule needs two variables. Let `x` stand for a seed and `y` for its tray.',
    task:'Add Axiom 1.5, named “germination”. Require all three conditions and conclude that the seed sprouts.',
    before:observations,starter:'',solution:law,
    choices:[law.replace('Sprouts(x)','Sprouts(y)'),law.replace('Warm(y), Damp(y)','Warm(y)'),law],
    hints:['The subject of `Sprouts` should be the first input of `In`. Both tray properties take its second input.', 'Use the pattern `For any x, y, if …, …, … then …`. A comma between conditions requires them together.'],
    mistakes:[['Sprouts\\(y\\)','That makes the tray sprout. Which letter stands for the seed?'],['Warm\\(y\\) then','This rule also covers a dry tray. Include the dampness condition.']],
    why:'Separate observations from laws. You can replace the seed and tray tomorrow and still use exactly the same rule.'
  },
  {
    id:'theorem',title:'Turn a conjecture into a theorem',kind:'claim',
    intro:'A conjecture records a question for later. To make it a theorem, change the heading and supply a proof. The name “first shoot” will make the result easy to cite.',
    task:'Replace Conjecture with Theorem. On the next line apply germination to the seed and tray, in that order. Finish with QED.',
    before:observations+'\n'+law,starter:growth.replace('Theorem','Conjecture'),
    solution:growth+'\nConclude by germination with s, t: Sprouts(s). QED.',
    choices:['Conclude by germination with t, s: Sprouts(s).','Conclude by germination with s, t: Sprouts(s).','QED.'],
    hints:['Edit the word at the start of the first line. A theorem needs a proof even if the implication looks obvious.', 'Use `with s, t` since the variables of the axiom were introduced in the order `x, y`.'],
    mistakes:[['with t, s','That reverses the roles of seed and tray. It would require In(t,s).']],
    why:'You built a theory with six formulators, four axioms and a proved theorem. Change a hypothesis in a copy to see exactly where the argument depends on it.'
  }
];
const tray = 'Theory 1 (Seed trays).\nFormulators 1.1. t, Ready(), Warm(), Damp().';
const definition = 'Definition 1.2 (readiness). For any y, Ready(y) iff (Warm(y) and Damp(y)).';
const defined = tray+'\n'+definition;
const unpack = 'Conclude by the forward direction of readiness with t: Warm(t) and Damp(t).';
const pack = 'Conclude by the reverse direction of readiness with t: Ready(t).';
const warmth = 'Lemma (warmth) 1.3. For any y, if Ready(y) then Warm(y).';
const openY = 'Let y be such that Ready(y).';
const unpackY = unpack.replaceAll('(t)','(y)').replace('with t','with y');
const closeY = 'We have shown that for any y, if Ready(y) then Warm(y).';
const warmthProof = [openY,unpackY,'Conclude Warm(y).',closeY,'QED.'].join(' ');
const definitions = [
  {
    id:'definition',title:'Define a useful word',kind:'write',
    intro:'“Warm and damp” keeps coming up. Let us agree to call a tray ready exactly when both conditions hold. The abbreviation `iff` means “if and only if”.',
    task:'Name the definition “readiness”. Put the new expression on the left and its two requirements on the right.',
    before:tray,starter:'',solution:definition,
    choices:[definition.replace(' and ',' or '),definition,definition.replace('iff','implies')],
    hints:['If a tray is ready, it is warm and damp. If you know both conditions, you can also call it ready.', 'A single implication only gives one direction. Choose `iff` and require `and`.'],
    why:'You can now move in either direction. This kind of Definition enters the theory as an axiom-definition. Its use is visible in every proof that cites it.'
  },
  {
    id:'forward',title:'Unpack a definition',
    intro:'A colleague tells you a tray is ready. You only need to know that it is warm. Use the forward direction to see what readiness promises.',
    task:'Obtain both properties, then conclude the one the theorem asks for.',
    before:defined+'\nAxiom 1.3. Ready(t).\nTheorem 1.4. Warm(t).',
    starter:'',solution:unpack+' Conclude Warm(t). QED.',
    choices:['Conclude Warm(t).',pack,unpack,'QED.'],
    hints:['You have the left side of the definition. Read it from left to right.', 'Once both properties are available you can simply write `Conclude Warm(t).`'],
    mistakes:[['^Conclude Warm','You know Ready(t). Unpack its meaning before using either part.']],
    why:'A conjunction gives you access to each of its parts. You can use either fact again later in the proof.'
  },
  {
    id:'reverse',title:'Read it backwards',
    intro:'This time the sensors report warmth and dampness separately. Is the tray ready? The definition answers that question too.',
    task:'Use the reverse direction of readiness to prove the theorem in one conclusion.',
    before:defined+'\nAxiom 1.3. Warm(t).\nAxiom 1.4. Damp(t).\nTheorem 1.5. Ready(t).',
    starter:'',solution:pack+' QED.',
    choices:[unpack,'Conclude Ready(t).',pack,'QED.'],
    hints:['The target is on the left of `iff`. Which direction ends there?', 'Use `the reverse direction of readiness with t`. [ADA] can take the two premises from different axioms.'],
    why:'The two sensors supply exactly the premises needed for the reverse direction. A one-way rule from readiness to warmth and dampness would have been insufficient.'
  },
  {
    id:'warmth',title:'Repair a proof',
    intro:'A proof for one tray got copied into a general lemma. The variable changed, and there is a second mistake in how the definition is used.',
    task:'Edit the proof so it works for any ready tray. Find the wrong direction and the stray `t`.',
    before:defined+'\n'+warmth,starter:warmthProof.replace('forward','reverse').replace('Conclude Warm(y).','Conclude Warm(t).'),solution:warmthProof,
    hints:['Ready(y) is the left side of the definition. Move forward to the two conditions.', 'The proof begins with `y`. It must conclude `Warm(y)` before you close it.'],
    mistakes:[['reverse','You already have Ready(y). Use the direction that starts there.'],['Warm\\(t\\)','A fact about t does not give you warmth for arbitrary y. Check the subject of your last conclusion.']],
    why:'Each statement inside the local argument must refer to the right object. You now have a reusable lemma that hides the work of opening the definition.'
  },
  {
    id:'inherit',title:'Build on another theory',
    intro:'Theory 2 inherits Theory 1 in the same file. Its vocabulary, definition and proved lemma are available here. The proof of the lemma stays with its original theory.',
    task:'Use the inherited lemma named `warmth` to prove the new theorem for `t`. Try typing this proof yourself.',
    before:[defined,warmth,warmthProof,'Theory 2 (New trays).','Inherit Theory 1.','Axiom 2.1. Ready(t).','Theorem 2.2. Warm(t).'].join('\n'),
    starter:'',solution:'Conclude by warmth with t: Warm(t). QED.',
    hints:['What happens to the conclusion of Lemma 1.3 when you put `t` in place of `y`?', 'Begin with `Conclude by warmth with t:` and write the result, followed by a full stop and `QED.`.'],
    why:'A new theory can begin where another leaves off. In the online editor, choose Inherit theory to select a published edition by title or author. The manuscript keeps a reference to that edition.'
  }
];
const independent = {
  id:'own-theory',title:'Write your own theory',kind:'free',
  intro:'What could you prove with two rules of your own? Choose a subject you enjoy, or try a small music school. Everyone in the choir rehearses, and everyone who rehearses learns the song.',
  task:'Give your theory a title, declare its formulators and prove at least one theorem or lemma. You can replace everything below. Download your checked manuscript to keep working on it.',
  before:'',starter:'Theory 1 (Choir).',
  solution:`Theory 1 (Choir).
Formulators 1.1. Sings(), Rehearses(), Knows().
Axiom 1.2. For any x, if Sings(x) then Rehearses(x).
Axiom 1.3. For any x, if Rehearses(x) then Knows(x).
Theorem (the choir knows the song) 1.4. For any x, if Sings(x) then Knows(x).
Let x be such that Sings(x).
Conclude by Axiom 1.2 with x: Rehearses(x).
Conclude by Axiom 1.3 with x: Knows(x).
We have shown that for any x, if Sings(x) then Knows(x).
QED.`,
  hints:['For the choir, try three one-place formulators, `Sings()`, `Rehearses()` and `Knows()`. Add separate axioms about all singers and all who rehearse.', 'Prove that every singer knows the song. Let x be a singer, show that x rehearses, then conclude that x knows the song. Close the argument and finish with QED.'],
  why:'[ADA] checked the proofs against your starting assumptions. Revisit those assumptions. Could you weaken one and still get the result? Try a new version and compare the proofs.'
};
window.adaTutorialChapters = [
  {title:'First proofs',lessons:tiles},
  {title:'Build a theory',lessons:growing},
  {title:'Definitions and reuse',lessons:definitions},
  {title:'Proof techniques',lessons:window.adaLogicLessons},
  {title:'Island ferries',lessons:window.adaProjectLessons,sequence:true},
  {title:'Independent work',lessons:[independent]}
];
})();
