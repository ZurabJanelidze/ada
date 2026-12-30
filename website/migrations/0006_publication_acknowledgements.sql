-- These IDs identify five publication series, even after a change of title.
-- Pick the latest edition at migration time. Leave drafts, earlier editions,
-- previously edited covers and any acknowledgements supplied by the author alone.
WITH notes(seed_id, literature, assistance) AS (VALUES
  ('1bdd1eac-3276-460c-a512-fa5bb0642955',
   'For the natural deduction treatment of propositional and first-order logic, see Gerhard Gentzen, “Untersuchungen über das logische Schließen. I”, Mathematische Zeitschrift 39 (1935), 176–210. In this theory the law of excluded middle appears as an explicit hypothesis where needed.',
   'OpenAI’s ChatGPT assisted with the formalisation of elementary logical arguments in [ADA].'),
  ('9901f3d6-9eef-497c-96f9-431750f4e968',
   'For background on extensionality, the formation of subsets, pairing, unions and power sets, see Paul R. Halmos, Naive Set Theory (1960), Chapters 1–5.',
   'OpenAI’s ChatGPT assisted with the formulation of set constructions and their elementary properties in [ADA].'),
  ('3f1d361f-d5e7-4ba6-9a26-e1cf6c3690c5',
   'For the treatment of relations as sets of ordered pairs and the development of functions from relations, see Herbert B. Enderton, Elements of Set Theory (1977), Chapter 3.',
   'OpenAI’s ChatGPT assisted with the [ADA] formalisation of relations and functions and with adapting it to the inherited theories.'),
  ('0707e020-acef-4688-bf01-d7b3b2942666',
   'The proof passes from a fixed point on a power set to a decomposition of the two sets and then to a bijection. For the fixed-point method and its applications, see Alfred Tarski, “A lattice-theoretical fixpoint theorem and its applications”, Pacific Journal of Mathematics 5 (1955), 285–309.',
   'OpenAI’s ChatGPT assisted with expressing the fixed-point argument and the construction of the bijection in [ADA].'),
  ('45596dfb-ce56-4929-b13f-dad1c3649c15',
   'For background on von Neumann ordinals, transfinite induction and ordinal arithmetic, see Herbert B. Enderton, Elements of Set Theory (1977), Chapters 7–8.',
   'OpenAI’s ChatGPT assisted with the initial [ADA] formalisation of ordinals and ordinal arithmetic.')
)
INSERT INTO publication_covers (publication_id, cover)
SELECT p.id, json_object('acknowledgements', n.literature || char(10) || char(10) || n.assistance)
FROM notes n
JOIN publications seed ON seed.id=n.seed_id
JOIN publications p ON p.draft_id=seed.draft_id
WHERE seed.author='zurabjanelidze' AND p.author=seed.author
  AND p.edition=(SELECT MAX(edition) FROM publications WHERE draft_id=seed.draft_id)
  AND instr(p.raw,'"acknowledgements"')=0
ON CONFLICT(publication_id) DO NOTHING;
