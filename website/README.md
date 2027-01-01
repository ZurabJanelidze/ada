# Mathematical Theory Lab [ADA] · v25

[Open the Lab](https://ada-library.pages.dev/) · [Libraries](https://ada-library.pages.dev/libraries) · [Theory map](https://ada-library.pages.dev/map) · [Argument mapper](https://ada-library.pages.dev/arguments) · [Editor](https://ada-library.pages.dev/editor/) · [Workspace](https://ada-library.pages.dev/workspace)

The Lab publishes mathematics written in the Assembler of Deductive Arguments. The website includes the interactive portrait, a searchable catalogue, a map of published dependencies, the v133 proof editor and private workspaces.

Use **The Lab → Browse** to return to the start screen and **The Lab → Create** to open the editor in a new tab. **Theory map**, **Argument mapper**, **Meet the team**, **Train Milo** and **About** are also under **The Lab**.

## Libraries

**The Lab → Libraries** lists public collections. Search by name, curator or theory. Signed-in users can create private or public libraries of published theories from any author. Choose **Add to library** on a reading page or select several theories under **New library**. **Workspace → My libraries** links to the owner's collections.

Choose **Map** beside **Cards** inside a library to explore inheritance and extension links in 2D, 3D or list view. **Include outside prerequisites** shows the current editions’ prerequisite chains without changing the library. **Copy link** on a public library includes the chosen view and focus.

Each library follows the latest surviving edition of each selected publication history. Any number of libraries can select the same theory. Neither membership nor visibility changes authorship, proof records, inherited editions or the theory map. Removing the final edition also removes the reference from libraries.

Apply migration `0016_libraries.sql` through `bash deploy.sh --migrate` before uploading the site. The Worker serves public and own libraries via `GET /api/libraries`. Only the curator can save or delete a library. Updates and deletions check the revision. Run `node --test tests/backend-libraries.test.mjs` for access, membership and edition tests.

## Theory splitter

On the current edition, the author can choose **Split theory** in the workspace or reader. Draw regions or assign results, check the directed parts graph and enter each cover. One chosen part continues the series. A private review constructs the manuscripts on the server, rewrites affected citations and inheritance in dependency order, and checks each output with the publication checker. Reviews can resume for seven days. Publication uses one conditional database transaction, including the new Python archives. Prior editions and working drafts remain available.

Apply migration `0019_theory_splits.sql` via `bash deploy.sh --migrate` before uploading the site. Run `node --test tests/backend-split.test.mjs tests/split-core.test.mjs` and `python3 -B tests/browser.py --split` to exercise the parser, permissions, rollback, checking and publication in an isolated database.

## Editing a Notebook with Leo selected

**View → Display → Indent subarguments** is on by default. Entering a subargument starts a new line one solid proof square farther in. Leaving it starts a new line at the parent’s indentation. Wrapped text keeps the same indentation. These breaks work like Shift+Enter within a paragraph and leave the source and proof numbering unchanged. Turn the option off and click **Apply** to put the squares back inline. Save the manuscript to keep that choice.

The manuscript is the editable record. Typing, deleting, leaving a paragraph and saving it do not ask Leo to interpret it. An unfinished expression may stay unfinished. The Notebook keeps the opening words that were visible before the edit. A hidden declaration stays in the source. Only an explicit rewrite should change the wording on the author's behalf.

- **Text and formatting** live in `tools/notebook_input.js`, `tools/notebook_typing.js` and `tools/manuscript_authorship.js`. Input owns the pending word, text substitutions and caret positions. The Notebook and Leo share the word and punctuation rules in `tools/manuscript_syntax.js`.
- **Standalone and inline expressions** go through `tools/notebook_text.js`. The Notebook recognises calls such as `P()` and `P(x)` in prose. Write `{{x}}` for an isolated variable. In `if P(x) then Q(x)`, variables use math italic while words and parentheses stay upright. Formatting preserves the characters as written, including unmatched parentheses and spaces. Only explicit LaTeX goes to the TeX typesetter. Keep Leo's expression templates out of this path.
- **Margin comments** start with `#`. Backspace at the start of the text removes that marker first and leaves the caret in the paragraph. To create a heading, start an unmarked line in Auto with `Section Relations` or `Subsection Examples`.
- **Independent arguments** start with `Argument.` or `Argument (Identity).` and Enter. Arguments and proofs share the same paragraph layout, math typography and opening and closing squares. Type `QED.` to finish. **Confirm** beside the heading checks every deduction, without searching for steps or comparing the result to a theorem. Saving preserves the confirmation even if no theorem names the argument as its proof. Reopening the same manuscript with the same imports and proof kernel restores the checkmark. Editing the argument or a premise it used clears the affected checks.
- **Proofs** open with *Proof.* ■ and end with □. Leo supplies the opening label even when the first line starts directly with a deduction. While you edit, the margins and proof output show the previous verdict. On leaving the proof, blank lines alone preserve the confirmation. A changed deduction requires a new check.
- **Stating a theorem** starts with an empty heading such as `Theorem.` or `Theorem (Identity).` on a new line. Click **State** in the right margin to see earlier completed arguments by number and name. Select one and choose **Leo’s language** or **Raw [ADA]**. Leo then checks every deduction. If they all pass, Leo writes the result. Inside a theory he verifies the statement against the selected argument and shows a checkmark on both. Saving the document preserves the proof reference and the confirmation. Confirm beside an argument also checks the theorems that use it as their proof. Outside a theory the result is editable prose. Undo restores the empty heading in one step. Typing a statement yourself removes **State**. The word `Conclude` remains a deduction.
- **Requests to Leo** pass through `tools/leo_bridge.js`. Each request records the document, imports and kernel. The reader in `tools/leo_requests.js` sends a copy of the requested clauses to a worker. Double-clicking a proof opens its Fitch display. Confirm publishes a margin result only for the matching manuscript, including a check for typing still waiting to enter undo history.
- **Python commands** are a translation of the requested snapshot. `tools/editor_languages.js` asks for that translation when needed. A translation does not write back to the Notebook. The separate rewrite command lives in `tools/leo_rewrite.js`.

The browser still lays out the page and maintains paragraph and reference positions. Browsers that block local workers can run the reader on the page during an explicit request.

Run `node --test tests/notebook-boundary.test.mjs` for isolated input, expression display, rewriting and delayed reader tests. Use `tools/preview_test.py` with the built HTML and `tests/editor-local-argument.js`, `tests/editor-notebook-argument.js`, `tests/editor-notebook-state.js`, `tests/editor-notebook-expression-text.js`, `tests/editor-notebook-margin-backspace.js`, `tests/editor-notebook-literal.js`, `tests/editor-leo-on-demand.js` or `tests/editor-notebook-snapshot.js` for the corresponding browser tests. Run `tests/editor-notebook-body-parity.js`, `tests/editor-website-state.js`, `tests/editor-website-state-scope.js` and `tests/editor-website-argument-link.js` against `public/editor/index.html?new=1` for the default website controls.

## Documentation and editor languages

**Learn → Documentation** and **Help → Documentation** open the [manual](https://ada-library.pages.dev/manual). The [v60 walkthrough](https://ada-library.pages.dev/manual#v60) shows which applications can share a rewrite. All 26 editable examples use the strict v60 checker with search disabled. You can edit, check, reset, copy or save each one. The online manual can also open the example in a fresh editor tab. Choose **View → Notebook** to edit words and mathematics directly in the PDF layout. Beside **+ Paragraph** choose **Auto**, **Sections**, **Expressions**, **Raw [ADA]**, **LaTeX** or **Deductions**. Auto recognises declarations, prose, scoped formulators and argument steps. Type `$\frac{1}{2}$` in prose, or complete a symbol such as `\alpha` with Tab. Raw [ADA] keeps bracket expressions literal. Start a handwritten proof with `Proof.` and finish with `QED.`. Notebook prefixes ordinary prose with `# ` in Source and explicit [ADA]. The marker appears in the left margin on the page. Double quotes in prose become “typographic quotes”. Confirm, find proofs and inspect diagnostics in the margins. The editor uses the same document and cover in all views.

**Inferring inputs in Source and Notebook** is disabled while Leo is selected. With other writers it works when you finish a sentence such as `Conclude by reverse: R(b,a).` with a full stop. The editor matches the result and available premises against the cited rule. From v57 onward the checker tries dropping trailing arguments before filling them and stops at the first valid application. When the step needs inferred inputs, the editor inserts `with a, b` in declaration order. This works independently of Auto recheck and leaves explicit input lists alone.

**Suggestions** in Notebook remembers its setting locally. It offers command-reference entries and in-scope pinned formulators, including inherited ones. Use the arrow keys to select, Tab or a click to accept and Escape to dismiss. Try `Theo`, `Proof. Le` and `\xym`. The latter inserts an editable Xy-pic example. Choose **LaTeX** to preserve native fragments, preamble lines or a complete document. Edit a block with **TeX** in the margin. The `.ada` file stores each block as a non-logical `// @latex` JSON string.

**Notebook → Live PDF** compiles the entire manuscript in a browser worker after a pause in typing. The first use loads about 28 MB of self-hosted compiler, font and package files. Xy-pic and TikZ-cd are included. **Save PDF** downloads the current compiled version. **Add files** makes supporting files available for the open draft in this tab. These files are not saved in the manuscript. The online editor requires HTTPS or localhost. No separate launcher, package installation or server-side TeX endpoint is needed. Shell escape and external programs are disabled.

**Export → Full LaTeX → Compile PDF** uses the same browser compiler for an editable copy of the source. The fast Notebook preview and ordinary PDF export still use the built-in renderer. The following local option is for standalone builds only.

**Export → Full LaTeX** prepares an editable `.tex` file, including author packages and macros. Normal PDF and LaTeX exports keep the restricted renderer. To add **Compile PDF** locally, use a standalone build and Tectonic. Run `python3 -B tools/notebook_server.py` from the website directory. Use `--editor PATH` for another standalone build, `--tectonic PATH` for a custom installation, `--bundle DIR` for a local package directory, or `--fetch-packages` to allow Tectonic to retrieve missing packages. The default uses the local package cache. The launcher starts a new loopback address each time. Save a copy of your `.ada` file before stopping it with Ctrl+C. Compile only trusted material. The launcher runs Tectonic with `--untrusted` in a temporary directory. That flag cannot provide OS-level isolation.

**Commands** in the lower right opens the searchable command reference in every view. It is also available under View and Help. The text entries live in `tools/commands_manuscript.js`, `tools/commands_proof.js`, `tools/commands_math.js` and `tools/commands_legacy.js`. Each row contains a phrase, an explanation, a sample and optional search keywords. Choose a category and a topic. Sections includes declarations and reservations. Expressions includes LaTeX, the symbol table and pinned formulators in the current theory and its ancestors. Deductions selects Arguments. Legacy syntax stays last. The adjacent zoom controls remember each view separately in browser storage and leave the manuscript and PDF layout unchanged.

Use **View → Explicit [ADA] · Fitch** to inspect scopes and rule applications, or **View → Python commands** to read the replay. Select an address in the local Fitch proof to edit its source. **View → Hide badges** hides all the badges in the editor. The browser remembers this choice. Hiding badges leaves the manuscript, proof verdicts and generation records intact.

**Proof** appears after **Theory** in the main menu. **Proof → Proof kernel** selects v65, v64, v63, v62, v61, v60, v59, v58, v57, v55, v54 or v53 for the interactive editor, including all search workers, checks, source and Python downloads. A new browser starts on v65. Saved choices persist. After changing the kernel, use **Recheck all** to refresh verdicts. **Publish** and **Update** use the kernel shown in the review. Each successful check records that kernel and its checker build in the edition’s proof report. Its Python ZIP includes the same `ada.py`. Switching kernels later leaves published certificates and downloads unchanged. An older report without a kernel field belongs to v53.

### Named theories and extraction in v65

Open [Section Extraction](public/examples/Section_Extraction.ada) in Notebook to check four proofs with Leo. The theories Tiles and Examples both inherit Shapes. The last proof uses a result from Tiles while Examples keeps Shapes as its parent.

Start with `Theory (Shapes).` or `Theory Shapes.` A theory has a name and no number. Items at its root are numbered 1, 2, … . Each `Section (Title).` starts a new letter and its own sequence A.1, A.2, … . Each `Subsection (Title).` starts a separate sequence such as A1.1, A1.2 or A2.1. Inserting a statement in A1 preserves the numbers in A2 and B. These headings are manuscript commands. Notebook writes them without a comment prefix. A new heading of the same level ends its predecessor. Use `End Subsection.` or `End Section.` to return to an enclosing scope. Older files with `# Section (Title):` and `## Subsection (Title):` remain readable. Numbered theory headings such as `Theory 1 (Shapes).` keep the original numbering and heading semantics.

Each section is an argument. Its declarations and axioms are local. A completed result carries all assumptions in scope at that point from each boundary it crosses, including assumptions its proof never cited. To use it, supply the local formulators in declaration order before the theorem's own inputs and establish all the premises. Assumptions still in scope are already available. The seven proof search engines can search these results.

* In one manuscript, place `Inherit Theory Shapes.` below each sibling's heading. Cite an earlier sibling by name, as in `By applying Tiles.Theorem A1.3 with tile, we get Polygon(tile).`
* For separate files, load the common parent and then the source theory. Choose **Use by extraction** for the last source in **Inherited theories**, or write `Extract from Theory Tiles.` directly below the new theory heading using the source alias. The file retains the source for verification and replay. The receiving theory extends the common parent. Applying the result requires the source edition's top-level assumptions as well as its local premises.
* In Python, `receiver.extract(proof)` records the completed argument's result with the crossed assumptions. Use `receiver.rewrite(ada.use(proof, ...))` to specialise it. The result must already have been completed when the receiving branch opened under the common parent.

Version 64 lives in `src/editor/ada_v64.py`. In Notebook, **By Argument 1.1, [:].** takes the result of Argument 1.1 by closure if it proved `[:]`. You can use the argument directly without stating a separate theorem. If the result is an inference, **by applying Argument 1.1** also applies it. A reference to a theorem stating the same result remains a citation.

In Python, if `first` ended before `second` opened in the same parent, use `second.conclude(first)` or `second.rewrite(ada.close(first))`. Nested arguments inherit that access. Only the direct parent can choose a different ending or obtain the full transcript. Existing v63 publications and earlier kernels retain their original closure rules.

Version 63 lives in `src/editor/ada_v63.py`. With no local assumption block an argument returns its selected statement `A` directly. Write **Assume nothing.** in Notebook or use `child.assume()` or `child.assume(ada.N)` in Python to record an empty `!` block. Discharging it gives `[:A]`. In contrast, `Assume [].` contributes an open slot, giving `[[]:A]`. Write **Conclude nothing.** or call `child.conclude(ada.N)` to record a conclusion with zero components. After **Assume nothing.** this produces `[:]`. After **Assume [][].** it produces `[[][]:]`. Applying a rule with no outputs supplies no fact, witness or contradiction. Closing without a conclusion or calling `child.end(ada.N)` still returns the empty statement.

Every nonempty sequence of `!` and `:` is reserved for argument structure. From v63, **Truth** denotes the nullary inference `[:]`. The earlier expansion `[:[x]]` is still available as **There is some x**. The separate **true** shortcut still denotes the identity rule. To replay a saved proof that used the old meaning of Truth, select its original kernel.

Version 62 lives in `src/editor/ada_v62.py`. An argument with no local assumptions and a nonempty conclusion `A` proves `[:A]`. Closing a second assumption-free argument around this result gives `[:[:A]]`. In Python, `parent.conclude(child)` imports the inference and `parent.conclude(child, apply=True)` applies it immediately to obtain `A`. An explicit `[]` still counts as a premise. Closing without a conclusion still returns `N`. In Notebook, **State** writes the inference. Select v61 to retain the previous closure rule for older proofs.

Version 60 lives in `src/editor/ada_v60.py`. One deduction can rewrite multiple selections from the same context. Introduction by equality remains a separate rule. The v59 kernel remains available under **Proof → Proof kernel**.

Version 59 lives in `src/editor/ada_v59.py`. Arguments are the single family of reserved formulators. An inference is an argument with a single conclusion block and an optional initial block of assumptions. Its leading `!` is implicit, so `[P[a]]:[Q[a]]` and `![P[a]]:[Q[a]]` express the same inference. An unconditional inference such as `:[P[a]]` has no assumption block. The syntax grants no evidence. An application still requires an established inference and checks its premises and witnesses.

Version 58 lives in `src/editor/ada_v58.py`. It accepts named abstractions and explicit position lists. A plain template can also duplicate the argument of a unary formulator. For example, given a declared binary `V`, specialising `F()` by `V(,)` turns `F(a)` into `V(a,a)`. The corresponding Python input is `'V[][]'`.

Version 57 lives in `src/editor/ada_v57.py`. It counts free slots for standard specialisation. The first declaration of a local pin reserves its slots. A replacement with fewer free slots uses the leading arguments and drops the rest. For example, `with false for Z()` makes every `Z(z)` in that rule false, independently of `z`. Use `order` for the number of free slots and `writtenOrder` for the literal count of `[]` pairs.

The v55 source is in `src/editor/ada_v55.py`. It chooses names while constructing assumptions, specialising rules, introducing witnesses and embedding completed arguments. For example, after `a.assume('P[]')`, the application `a.conclude(a.assume(':[x][P[x]]'))` records `[x₁][P[x₁]]` directly. Use the returned declaration in subsequent steps. The stored transcript `a()`, the explicit [ADA] lines and the Python replay all use the checker’s actual spellings. A written prime can still be significant.

A new declaration must avoid earlier occurrences, even inside private subproofs. A completed child that introduces no declaration can reuse local spellings in disjoint subtrees. Its enclosing declarations stay fixed. The editor tracks manuscript aliases separately and replays inherited proofs in separate caches for v55, v57, v58, v59 and v60.

The v54 source lives in `src/editor/ada_v54.py`. In Python, call `A.proof_source()` for a compact formal transcript of the argument, including its closing selection. `A()` still returns the exact transcript. The editor uses `ada.ProofSource` with the scope of each checked line. A shortening must preserve structural signatures, pin positions, fixed names up to the manuscript's aliases, witness scope and ordered rule inputs. The source pass leaves the checked steps, name reservations, certificates and Python replay alone. A failed check keeps the original spellings together.

Edit the chapters in `src/manual_*.html` and the page in `src/manual.html`. Rebuild the manual after changes to the reader, v60 verification worker or Ask Ada library to update the optional self-contained copy. To rebuild both from the website directory, then run the practice and language tests, use the following commands with Python 3 and PySide6.

```sh
python3 -B tools/build_editor.py
python3 -B tools/build_manual.py --offline /tmp/ADA_Manual_v60.html
python3 -B tests/manual-v60.py
python3 -B tools/build_learning.py /tmp/ADA_Learning_v60.zip
python3 -B tests/editor_language_views.py
python3 -B tests/kernel_source.py
python3 -B tests/kernel_freshness.py
python3 -B tests/editor_kernel_history.py
python3 -B tests/editor_fresh_aliases.py
TIMEOUT=180000 python3 -B tools/preview_test.py public/editor/index.html /tmp/ada-kernels.png 1280 900 tests/editor-kernels.js
TIMEOUT=180000 python3 -B tools/preview_test.py public/manual.html /tmp/ada-manual.png 1280 900 tests/manual-practice.js
TIMEOUT=180000 python3 -B tools/preview_test.py public/editor/index.html /tmp/ada-views.png 1280 900 tests/editor-languages.js
node --test tests/notebook-latex.test.mjs tests/notebook-completions.test.mjs
python3 -B tests/test_notebook_server.py
for test in suggestions xy native-tex notebook-comments; do
  TIMEOUT=180000 python3 -B tools/preview_test.py public/editor/index.html /tmp/ada-$test.png 1280 900 tests/editor-$test.js
done
TIMEOUT=180000 python3 -B tools/preview_test.py public/editor/index.html /tmp/ada-direct.png 1280 900 tests/editor-direct.js
TIMEOUT=180000 python3 -B tools/preview_test.py public/editor/index.html /tmp/ada-entry.png 1280 900 tests/editor-notebook-entry.js
TIMEOUT=180000 python3 -B tools/preview_test.py public/editor/index.html /tmp/ada-notebook.png 1280 900 tests/editor-notebook.js
TIMEOUT=180000 python3 -B tools/preview_test.py public/editor/index.html /tmp/ada-reference.png 1280 900 tests/editor-reference.js
python3 -B tools/preview_test.py 'public/editor/index.html?new=1&example=00000000-0000-4000-b000-000000000001' /tmp/ada-draft.png 1280 900 tests/manual-editor.js
```

The learning archive links the six learning pages locally. It includes the standalone proof editor, proof strategies and the manual’s Python examples beside the matching v60 kernel. Extract the ZIP before opening `manual.html`.

### Checking Leo’s proof reader

Run the reader, verification and notebook regressions after rebuilding the editor.

~~~sh
python3 -B tools/build_editor.py
python3 -B tests/leo_regression.py
~~~

The reader tests compare an explicit deduction with twelve rewrites, including every ordering of an assumption, a conclusion and its reason. They check the inputs, witnesses, citations and source spans. To exercise the larger local corpus, set `LEO_MANUSCRIPTS` to the folder containing the ten manuscript editions listed in `tests/leo-manuscripts.test.mjs`. Without it the tests use the examples in the repository.

The verification tests use fresh theories and compare the explicit and inferred nested arguments. They check the exported Python evidence and reject altered claims, wrong labels, missing premises and use of local facts outside their scope. Proof search is disabled for the complete rewrites. A separate case exercises search on an incomplete proof.

Leo tries the written structure first. A conclusion can restate a discharged inference without replaying its proof. If an attached proof fails and has no explicit depth changes, the checker can try balanced subarguments suggested by its assumptions and requested inferences. Every candidate must pass the regular checker, including the link to the stated theorem. The automatic pass has limits of 32 attempts and 650 ms per check, and considers proofs of at most 65 interior commands. Use `\+` and `\-` to specify the structure explicitly. Leo leaves the manuscript wording intact.

## Meet the team

Open **The Lab → Meet the team** or **Proof → Meet the team** in the hosted editor. The page has seven shareable portraits, for example [Anna](https://ada-library.pages.dev/team#anna). Select a portrait or use the arrow keys to move between profiles. The large portraits react to touch or a pointer. **Pause animations** controls the whole gallery and motion starts paused when the browser requests reduced motion. Expand **One theorem, seven perspectives** for a worked example.

In the proof animation, each channel shows its engine. A single active channel shows a larger portrait that opens its profile in a separate tab in the online editor. ADA represents proof checking. Milo appears as an adviser with suggestions enabled. The small WebP images in `public/assets/portraits/` also supply the standalone editor. Rebuild the hosted editor with `python3 -B tools/build_editor.py` after editing the visualiser.

Browser checks use the existing offscreen runner.

```sh
python3 -B tools/preview_test.py public/team.html#jake /tmp/ada-team.png 1280 800 tests/team.js
python3 -B tools/preview_test.py public/team.html /tmp/ada-motion.png 390 844 tests/team-motion.js
python3 -B tools/preview_test.py public/editor/index.html /tmp/ada-channels.png 1280 800 tests/editor-lens-controls.js
```

## Ask Ada and Messages

Select the portrait beside the [ADA] wordmark to chat. The wordmark still goes home. Choose one of Ada’s replies to follow a branch, or type a new question to search again. Clearing chat or leaving the page ends that local conversation.

Choose **What’s new in v60?** for a guided discussion. Try “Can one selection use another?”, “How do I supply several replacements?” and “How do I request S2I1A?”. The portable courses and manual include the local conversation library. Account messages and follow-up requests are available on the website.

The four scripts under `public/assets/ada-help/` generate 10,000 entries each for casual conversation, using the Lab, writing mathematics and explanations. The first three offer reply trees. The entries combine authored answers, reusable situations, worked examples and computed examples. The technical examples illustrate syntax and reasoning. The editor remains responsible for checking a manuscript.

On the first question the browser builds a local index in a worker. Each entry has 100 sentence keys generated from question forms and conversational introductions. The index compares all distinct stems using weighted term overlap, word order, common synonyms and spelling corrections. Introductions such as “Hi Ada,” share a score with the same question asked directly. Ada displays the matching key and varies her opening across ten confidence levels. The score describes the wording match. It does not verify the answer.

### Sending and answering a question

For an unresolved question choose **Ask for a follow-up**. Ada also offers this for requests for a person, bug reports and weak matches. Review the text, sign in if needed and select **Send question**. Lab support can see the submitted text and your username. The local chat history and the open manuscript stay in the browser.

Open **Workspace → Messages** to answer. Recipients see a pulsing count on the portrait and can open the reply in Ada’s chat. Use **Reply in Messages** to continue that private conversation, or **Workspace → Messages** to revisit it later. With the site visible, the portrait checks for replies every 30 seconds while closed and every 10 seconds while open. It checks again when the page regains focus. Messages stay in the account when the site is closed.

Migration 0012 records the existing account ID for `zurabjanelidze` once. Only the original account receives private questions. An absent recipient disables delivery. Apply pending migrations with `bash deploy.sh --migrate`. Local checks use an in-memory database and an offline browser.

```sh
node --test --test-concurrency=1 tests/ada-help.test.mjs tests/messages.test.mjs
python3 -B tools/preview_test.py public/index.html /tmp/ada-chat.png 390 820 tests/ada-chat.js
python3 -B tools/preview_test.py public/workspace.html /tmp/ada-inbox.png 1280 850 tests/workspace-messages.js
bash deploy.sh --check
```

## Interactive tutorial

Open **Learn → Tutorial** or choose **Try your first proof** on the Lab homepage. The 28 short lessons include a complete greenhouse theory, five linked ferry problems, two exercises on independent and dependent deductions, and an independent manuscript. You can work without signing in. The browser stores practice drafts, completed answers and the last lesson under `ada-tutorial-v1`. **Reset** restores the starter for the current exercise. **Save .ada** downloads the complete current source, which you can open and recheck in a fresh editor tab.

**See steps** shows the parser's subproof boundaries. **Check proof** verifies the actual manuscript with the v60 publication checker and no search. Several short exercises ask for specific declarations and check the given vocabulary or conditions before verification. In proof exercises the target and prior assumptions are fixed. Different valid derivations are welcome. The ferry project includes earlier verified answers when available, using model proofs for skipped steps.

The course uses the existing reader and checker assets. Editing lesson text does not change the checker version. Build an offline copy and run the checks from the website directory. The browser tests use PySide6 with network requests blocked.

```sh
python3 -B tools/build_tutorial.py /tmp/ADA_Tutorial_v60.html
python3 -B tests/tutorial.py
TIMEOUT=240000 python3 -B tools/preview_test.py public/tutorial.html /tmp/tutorial.png 1366 900 tests/tutorial_ui.js
TIMEOUT=240000 python3 -B tools/preview_test.py /tmp/ADA_Tutorial_v60.html /tmp/tutorial-mobile.png 390 900 tests/tutorial_ui.js
```

## Masterclass

Choose **Learn → Masterclass** or continue from the tutorial. The 32 activities build six manuscripts across seven chapters. In **Rewriting in v60**, learners choose results, retain a premise and practise explicit replacements, including a repeated argument. The ferry project returns in Chapter 6. The final project develops a closure operator from a Galois connection and ends with a theorem chosen by the learner.

Each chapter stands on its own. In a returning browser, the two ferry chapters can carry forward checked proofs from the introductory tutorial. A checkbox lets learners switch back to supplied proofs. The masterclass keeps its own drafts and completion history under `ada-masterclass-v1`. Downloads include the complete current theory.

The checker runs the strict publication check with search disabled. All three learning pages use `python-export-v60.js`. The Masterclass reads the verified replay to count deductions and sum their Fitch depths in the current proof. A rewrite that applies several inferences contributes once. This follows `cost` in `src/search/ada_search.py`. Only the two opening drafts set economy targets. The other lessons accept alternative confirmed proofs, including a learner's own final claim.

```sh
python3 -B tools/build_tutorial.py --masterclass /tmp/ADA_Masterclass_v60.html
TIMEOUT=300000 python3 -B tools/preview_test.py public/masterclass.html /tmp/masterclass.png 1366 900 tests/masterclass.js
TIMEOUT=300000 python3 -B tools/preview_test.py /tmp/ADA_Masterclass_v60.html /tmp/masterclass-mobile.png 390 844 tests/masterclass.js
```

## Writing and publishing

Sign in to **Workspace** and choose **New theory**. To use an existing manuscript, choose **File → Open file…** in the editor and select the .ada file. **Save to workspace** stores a private draft under your username. Local files and unsaved browser drafts stay on your device. Close editor tabs on shared computers before leaving.

On the first private save, the editor suggests an existing project when its name matches the title or the opened filename. Check the project and the next revision number before saving. You can also select any of your private projects or choose **New project**. If several projects match, select one explicitly. **Open current draft** lets you inspect the current contents in a separate tab. Saving a revision replaces the project's current private manuscript and keeps its link. Earlier private revisions are not archived. Published editions are unchanged.

Once linked, the **Save to workspace** toolbar button continues the same project. Use **File → Save to workspace…** to choose a different project or make a separate copy. If another tab changes the selected draft before you save, the editor checks the revision again to protect that work.

**Save to workspace** also saves a private certificate for each matching confirmed proof. To transfer earlier checks, save once in the browser where the proofs were confirmed. Sign in on another device and reopen the same private draft with the same kernel. The editor retrieves the certificates even after a browser reset. Confirming an unchanged saved proof can add a certificate without creating a revision. If a certificate upload fails, use **Save to workspace** again.

In a private workspace draft, each new proof triggers a save of the whole current manuscript, including edits, proof badges, strategies and pending results. During a fast batch, several proofs can share a revision. The dot on **Save to workspace** is amber while a save is pending and green when the server confirms it. If a newer revision exists in another tab, automatic saves pause. Use **Save to workspace** to compare the copies or save separately. These automatic saves leave public editions and their badges unchanged. Use **Save to workspace** for edits made after the last generated proof.

The editor groups document commands under **File**, **Theory**, **View** and **Help**. Choose **Theory** to edit the cover, inherit a theory or open the dependence graph. **Proof** holds the search settings, badge controls, proof strategies and bulk proof deletion. **Symbols** shows or hides the math palette. Use **Export** for PDF and LaTeX.

Choose a setting under **View → Display → Logical notation** and click **Apply**. **As written** preserves the manuscript. **Convention 1** uses words at the outer level and symbols for nested inferences. **Convention 2** adds one exception. If an inference binds a non-nullary formulator such as P() or R(,), that inference uses words. Each parent and child inference follows its own rule. Both conventions omit outer parentheses where a symbolic expression meets prose. Save the .ada file or draft to retain the choice. The wiki, PDF and LaTeX downloads follow each edition’s saved choice. Changing notation leaves the proof source and checker versions intact.

Opening a saved .ada file or private draft restores the last recorded proof statuses and looks up the inherited editions without running their proofs. Older files can have unchecked proofs. Changing a result checks its proof and the proofs that rely on it, directly or indirectly. Unrelated results retain their confirmations. After reopening, the editor looks for matching certificates in the browser and private workspace. If a required certificate is unavailable, the checker must establish that premise again. **Recheck all** runs the checker on demand. Save the file or workspace draft to keep these results. A proof search can find new steps. Insert those steps into the manuscript so the publication checker can verify them.

A progress bar tracks completed proof checks. The counter shows how many proofs have passed. If any proof is still unconfirmed, a separate count shows how many have been checked. **Recheck all**, **Update** and **Publish** count only proofs that need verification. Publication uses the public statements of the matched editions and never runs their proofs. A manual check of an unrecognised local import can show its own progress. An incremental check counts only the proofs being rechecked. On smaller screens the editor shows progress in the status bar. Open **Proof output** to see progress alongside the steps.

Use the up and down arrows beside **Proof output** to move to the previous or next unchecked or unproved result. The editor expands the selected proof and its enclosing sections and places the cursor on the statement. The arrows skip confirmed proofs and conjectures, wrap around at either end and become inactive when there are no outstanding results. Navigation uses the current proof statuses without starting a check or search.

Choose **No A** beside **Proof output** to open the next written proof without [ADA] generation credit. The count includes unconfirmed written proofs. The button skips missing proofs, conjectures and inherited results and wraps around at the end. **No S** finds written proofs that fail saturation. The public reader offers corresponding controls for confirmed local proofs.

Choose **View → Axioms first** in the editor or **Axioms first** beside the wiki search field to see the theory’s axioms and axiom-definitions together at the start. In the editor, the arrow beside a statement reveals its original line even inside a folded section. In the wiki, select its heading to read it in context. The list preserves the displayed numbers and excludes inherited declarations. Switching it on or off leaves the .ada file, proof records and exports unchanged.

In a named theory, **A1 Diagonals** identifies the subsection containing items **A1.1**, **A1.2** and so on. The editor, reader, PDF and LaTeX exports keep the heading unchanged as items are added or removed. The subsection receives generation credit when it contains at least one result requiring proof and [ADA] generated all such proofs. Badges appear on screen only.

Choose **Find proof** beside a statement. The Ada logo lights up immediately. Click it to see what ADA is doing. During preparation the viewer identifies any inherited theory being verified and counts its completed checks. **Searching** means the selected engine is looking for a derivation. For a Theorem-Definition by equality, ADA constructs the `Introduce` and `QED` steps directly. Choose **Confirm** to check an existing proof, even with automatic rechecking off. The small arrow folds or expands a written proof and **+** starts a blank line for writing your own.

Restoring only the final full stop preserves existing confirmations. With automatic rechecking and search enabled, it retries a missing proof. A single **Find proof** request gets its own **Proof search time** even when an earlier theorem remains open. The engine uses only established premises for a new proof.

**Check after search** starts on. The engine always validates its deductions. This switch controls the subsequent check of the generated text. Turn it off to insert editable, unchecked steps. **Confirm** checks a written proof on demand. **Recheck all** and publication still verify written proofs. **Auto recheck** controls subsequent edits independently.

The toolbar shows **Find** for engine time and **Check** for the separate check of generated text. **Find** sums search time across workers, so this total can exceed the elapsed batch time. Preparation and imports are excluded from both figures. A skipped check is explicitly labelled.

### Extending a theory backwards

To work backwards from an earlier result B, start a separate theory A. Choose **File → Extend a theory…** in A. Select a published edition or a local file, then select the last result, an earlier result, or **Whole theory** for the conjunction of the proved results. Review the parameters and premises, select **Insert theorem** and run **Recheck all**.

The editor writes an ordinary theorem and its proof into A. It abstracts B’s formulators as parameters, makes its axioms and defining equations local premises, and turns its proofs into subarguments. Use the usual **Conclude by** with the parameter list to apply the theorem. You can introduce your own theorem-definitions for those arguments. A source declaration of a formulator fixes a name and arity in B without asserting a law.

This command accepts a single self-contained source theory with numbered declarations, simple prefix formulators and explicit paragraph proofs. A can have its own context. An extension grants B no access to A. The checker must accept A’s proof independently. Source editions with ordinary parents and sources that use mixfix declarations are currently outside the command’s scope.

For a published B, a citation above the new theorem records its edition and selected conclusion in A. Publication checks the statement against that source. The wiki links back to B and the map draws a dashed teal arrow upwards from A to B. A local file has no public map link. Removing the citation leaves the proof in place. Neither deletion of the citation nor publication of A edits B.

### Reusing published proofs

Opening a manuscript loads the public formulators, axioms, definitions, established theorems and references of its matched editions. Conjectures remain unproved. Private steps cannot be cited as public results. The editor shares these declarations across searches and checks. Import preparation takes place before the search clock starts.

**Publish** and **Update** require the entire set of inherited editions to match, including their ordered dependencies and sources. Both actions use the published statements when filling abbreviated steps and checking local proofs. If the editor cannot establish the complete set, the draft stays private. Review the links under **Theory → Inherited**. Publication never runs a parent’s proofs to make up for a missing match.

The browser can also store up to eight recent import analyses in IndexedDB and attach an authenticated result to local .ada downloads and file saves. It checks the browser signature, ordered import plan, sources, edition identifiers, kernel and checker code before reuse. The editor can share a result in memory when persistent storage is unavailable. Private workspace uploads keep their original format. An editable attachment alone cannot certify an import.

### Publishing and updating an edition

Set the title, author, address, abstract, Mathematics Subject Classification (MSC) and acknowledgements in **Edit cover**. Use acknowledgements for literature, contributors and a description of any AI assistance. Choose **Review publication** to check the manuscript and see which action applies. **Publish v1** creates the first edition. Opening one of your own editions in the editor selects its history, even if you rename the copy or reopen it from your workspace.

Choose **Update** to revise proofs, comments or display settings in the latest edition. You may add any declarations, including primitives, axioms, definitions and theorems, as long as all existing statements and numbers stay intact. The Lab checks the saved draft against the current edition before applying it. An update keeps the link, version number, publication date and references from other theories. The proof report and Python download reflect the updated text.

You may switch a prerequisite to another published edition in the same history if its citation prefix and relative position are preserved and the existing statements and numbers still match. The Lab rechecks the proofs. Earlier publications can continue using the original chain. If an imported copy requires a different edition of a prerequisite, the review lists both versions. For a single unambiguous conflict in a base theory, you can restore the required edition in the draft and check the proofs again.

Changing, removing or renumbering an existing declaration requires **Publish**. The review shows the reason and the next version number. This includes display settings that change published item numbers. Inheriting theories stay linked to their chosen edition. The editor refreshes compatible additions on opening a draft and before publication. If a refresh could redirect a citation or clash with a local alias, the saved import stays in place.

If the connection drops or the server times out or returns a server error, the editor retries the statement comparison once. This check never publishes anything. If it still fails, the review shows the error and offers **Try comparison again**. You can also choose to publish a new edition in the selected history. This keeps the previous edition at its existing link. The Lab checks the saved revision, inherited editions and all proofs before publishing.

When publishing, the editor saves the private revision first. It uploads the saturation report separately for that exact revision. The server checks proof credit during publication. For a complete set of portable proof records it compares each local command, claim, proof identity and strategy record against the checked manuscript and its import snapshot. Incomplete records use the full attribution and history check. Ordinary **Save to workspace** still recognises matching published proofs.

The editor recovers an interrupted save only if the title and entire file match the saved revision. When copies differ, **Cancel** leaves the tab unchanged, **Open workspace copy** lets you compare them, and **Save a separate copy and continue** preserves the workspace draft and continues the reviewed publication. If the final response is lost, the editor checks for the exact published revision without sending a second publication request.

For an uploaded file, the Lab suggests your own theory if exactly one current title matches. Use **Version history** to select a different theory or **Start a separate theory (v1)** to publish independent work. If several titles match, choose a history before publishing. If another edition appears while you are checking proofs, review the new version before publishing again. Each edition has a permanent link.

Migration 0007 joins the two Ordinals editions by their public IDs and assigns the later one v2. It preserves both working drafts, publication dates, covers, proof records and pinned references. Publishing from either draft continues the same history.

Open the **Proof certificate** beside QED for a proof generated by [ADA] in the editor’s rendered preview or the wiki. The certificate shows the engine and version, search time, deduction count, sum of Fitch depths, main strategy and expandable strategy tree. It lists any recommendations from Milo separately from the recorded methods. The checker supplies the current verdict. A search record by itself cannot confirm a proof. The panel uses the saved search record, even after you change the selected engine. Automatic naming steps and missing historical records are identified separately. The badges stay out of the editable source, LaTeX and PDF. Comments, display changes and shifts in line references preserve credit. Replacing the deductions removes generation credit from that proof alone. A handwritten proof can pass the checker without receiving generation credit.

The published theory gets generation credit when it has at least one local proof and [ADA] generated all the required local proofs. This includes theorem-definition proofs and excludes inherited proofs. A checker upgrade preserves the badges and search records attached to a completed report for the same published proofs. New publications, updates and reusable proof contexts still require the current checker. **Save** can credit a matching proof already in the published edition without sharing private text. A different proof becomes public only after you confirm **Update** or **Publish**. When an inherited result moves, the Lab can recover credit and saved methods from an earlier checked edition in the same history with identical local text and theorem numbers. This also covers Sets v8 without requiring another publication. Migration 0013 previously restored the credit for Sets v7 using the compared v6 and v7 snapshots. It leaves the manuscripts, proof reports and downloads unchanged.

Review the source, comments, author details and cover before confirming **Update** or **Publish**. Other readers can find, download and inherit published editions. The server checks the provenance and contents of imported theories. The author’s browser checks the saved revision with proof search off before publication. All proofs must pass, including when publishing an update. The checker waits for the final report after the last proof. The three-minute timeout restarts on each progress update. A failed or interrupted check keeps the revision private. The server checks the source hash and checker version, independently parses the required declarations and validates that the report covers each one. The mathematical check runs in the author’s browser. Publisher reports are identified separately from results that the Lab subsequently checks independently. An unavailable report never counts as zero.

The catalogue cards and the 2D theory map use every title initial and the publication date in South African time, for example `[BTOS[20261219]]` for Basic Theory of Sets.

The main catalogue, search results, map, map list and new imports show only the latest edition of each manuscript. Older editions remain in version history and existing imports keep the exact version used. The map groups dependencies by manuscript. The main and library maps show only immediate inheritance links, even when a library omits an intermediate theory. The reader links to the exact editions used in each publication. The catalogue and reader display the stored publication date, counts of formulators, axioms and theorems, and the number of confirmed proofs. These totals exclude imported statements. Axiom-definitions count as axioms. Lemmas, propositions, corollaries and theorem-definitions contribute to the theorem total.

**Formulators** displays `x+y`. The first number counts new names from explicit declarations, axioms, axiom-definitions and other introductions outside theorem-definitions. The second counts new names introduced by theorem-definitions. The Lab distinguishes names by spelling and arity. Repeated declarations, inherited names, bound variables and names private to proofs do not increase either count. For example, a theory that declares `a` and `P()` and then introduces one new name by theorem-definition has `2+1` formulators.

The landing page shows totals across all current theories, even while searching. Authors counts distinct publishing accounts. Theorems/Proofs shows a single number when the two counts agree. If they differ, the theorem count comes first. A dash marks an unavailable total. Deductions counts rule applications in the selected editions, excluding inherited proofs, restatements and subproof closures.

### Exploring dependencies in 3D

In the main theory map or a library map, choose a theory under **Focus on**. Choose **Inherits** to see its prerequisites or **Inherited by** to see the theories that inherit it. Each direction follows the full chain within the map's scope. **Both directions** restores the combined view, including extensions. The choice applies to the 2D diagram, 3D map and list.

Open **The Lab → Theory map → 3D**. Drag the background to rotate, drag a theory to move it with its sections, or hold Alt while dragging to move in depth. Scroll or pinch to zoom. Pan with two fingers, Shift-drag or the pan button. With the map focused, use the arrow keys to rotate, + and − to zoom and Home to fit. With a node focused, Shift and the arrow keys move it.

Select a theory to expand its sections. Blue arrows show citations within that theory. Pink arrows show citations between theories. Every arrow points from a prerequisite to the result that uses it. An unexpanded theory acts as one endpoint. Select a second theory to compare its sections with the first. Dashed purple arrows trace citations through intermediate theories. Select a section to isolate its neighbours and read the lists of prerequisites and dependants. Select a legend entry to hide or restore that kind of arrow. The small outward arrow on a theory opens the publication.

The 3D view reads public manuscripts on demand with the publication reader. Cross-theory routes follow explicit references between individual statements, including local steps in intermediate theories. Shared notation and implicit checker premises alone do not establish a displayed citation. Where an inherited edition differs from the latest, comparisons use the pinned edition and show its version. A plain inheritance arrow remains when no section citation is available. The map runs no proof searches or verification passes.

### Mapping arguments in 3D

Open **The Lab → Argument mapper**, choose **Argument mapper** in the publication outline, or choose **Theory → Argument mapper** in the hosted editor. The editor sends a one-time snapshot of the current manuscript and its imports directly to a new tab. You can also drop an .ada file on the map. The mapper reads sources locally. It never submits a draft, searches for a proof or changes the manuscript.

The starting theory is purple. Its immediate prerequisites appear below it in red. Theories that inherit it directly appear above it in green. Expand a theory to follow the next step in either direction. A shared theory appears once and stays visible while any of its direct parents is open. The mapper uses the newest matching edition of each inheriting publication and preserves any other editions pinned by those manuscripts. A local manuscript gains these public links only when its body and ordered ancestry identify a published edition. An unrelated file with the same title stays independent.

Select a theory and use **Theories only** to explore one direction without opening proofs. **Inherits** goes down to its prerequisites. **Inherited by** goes up to the theories that inherit it. With no selection, the purple theory is the starting point. Choose **One level** for immediate neighbours or **All levels** for the full branch. You can expand further or select another theory and switch direction. **Back to arguments** restores your previous selection and proof folds.

Drag the background to rotate, use the pan tool or two fingers to pan, and scroll or pinch to zoom. Drag a node to move its branch, or Alt-drag to move it in depth. Shift-click to toggle a selection, Shift-drag to add a rectangle, or use the box tool. Double-click to toggle a branch. **Expand** and **Collapse** operate on the selection, or on the whole map with no selection. **One level** opens the next closed nodes or closes the deepest open nodes of each branch. **All levels** runs through the entire subtree. Find searches inside closed branches.

Gold **Hierarchy** arrows lead from parent to child. If A inherits B and B inherits C, the hierarchy shows C → B → A. A proof in A can still cite C directly. Pink **Direct citations** point from the cited result or formulator to its user. If A cites B, the arrow runs B → A. Cyan **Dependence** arrows follow the same direction between closed branches. Choose **All**, **Outgoing** or **Incoming** independently for each layer. Outgoing shows arrows starting at any selected node, and Incoming shows arrows ending at any selected node. With no selection, hover over a node to preview these arrows.

Dependence combines references between closed branches, including individual leaves. Each ordered pair gets one arrow and internal links disappear. Click the count beside a dependency to see the individual witnesses, then select one to reveal both endpoints. **Include formulator uses** includes explicit applications in the appropriate scope. Search hints and hidden checker premises do not count as written citations.

**Complexity** opens a ranked bar chart and a searchable table of the selected theory’s own declarations. The default ranks proofs from highest to lowest. **Fit all** shows the entire ranking at once, including after filtering or resizing. Use − and + for horizontal zoom, and click the percentage to restore the original width. Switch to **Statement** to compare expressions, including axioms. A dash marks a declaration with no proof. Select a bar or row and choose **Show on map** to reveal its branch.

**Depth** starts with the proof’s own complexity. Each use of a theorem proved in the same theory adds that theorem’s full depth. A proof of complexity 0.30 that uses a local theorem of depth 0.20 twice has depth 0.70. An inherited theorem can justify a step, but its proof adds no depth. The step itself still counts toward the local proof’s complexity. The expression reader traces explicit citations and the premises of recorded deductions. Axioms, local proof steps and occurrences of names alone add no separate proof. Merged arrows and hidden branches have no effect. The chart uses integer hundredths of arbitrary precision. Missing or circular local dependencies leave the affected depth unknown.

**Substantiality** is depth × proof complexity. In the example above, 0.70 × 0.30 = 0.2100. Both charts calculate the exact product in ten-thousandths. Select a bar to see the two factors. A declaration without a proof or a known depth has no substantiality score.

Each node in the ADA expression tree contributes 0.01, with a pin contributing 0.01 per distinct formulator pinned there. The root and empty argument slots count. A declaration’s area represents its total complexity. A small marker keeps tiny nodes selectable. Headings sum their immediate contents, counting nested declarations once. A theory uses its own complete argument expression, including embedded proofs and excluding inherited contexts. The argument wrapper and its pins are counted at their actual locations, so the theory score can differ from the sum of section scores.

A private worker uses the bundled v60 reader and the editor’s public declaration import path. It reads recorded operations at zero search budget. Missing proof data is labelled separately from measured scores. Only numeric results keyed by the complete input plan are cached in the browser. Rebuild the worker with `python3 -B tools/build_argument_runtime.py` after changing its reader, measure or expression counter. Run `tools/preview_test.py` with `public/arguments.html` and `tests/argument-complexity.js` for the chart and kernel integration.

The browser worker uses the grammar extracted by `tools/build_argument_parser.py` whenever `tools/build_declarations.py` regenerates the publication parser. Run `node --test tests/argument*.test.mjs tests/editor-argument-mapper.test.mjs` to check the model, projection and loading. Use `tools/preview_test.py` with `public/arguments.html` and `tests/argument-map.js` to exercise the controls.

### Deleting a publication

Choose **Delete…** beside a published version in the workspace or on its reading page. Review the selected version or choose **All versions**. The Lab lists any surviving editions that inherit the selection, including older versions and indirect dependencies. One blocked version prevents the entire selection from being deleted. The server checks ownership, exact IDs and dependencies in the deletion statement.

Deletion removes public links, proof reports, covers, verified contexts and Python downloads. Private drafts and downloaded files remain. The highest remaining version becomes current. Migration 0010 keeps the next version number on the surviving history so later updates skip deleted numbers. After removal of the entire history, publishing anew starts at v1.

### Correcting an existing publication

As the publisher, choose **Edit cover** beside an edition in your workspace or next to the author on its reading page. Review the edition number and choose **Save cover** to make the correction public. This updates the front matter for that edition only. The link, version number, publication date, proof report, dependencies and private draft stay unchanged. If another tab saved a change to the same field, review both values before saving.

The checked .ada snapshot stays in D1. Cover corrections are stored separately and applied to the public catalogue, reader and downloads. Migration 0006 adds background references and AI acknowledgements to the latest edition of each of five selected series, skipping existing credits or previously edited covers. It leaves private drafts and older editions untouched. In an existing workspace draft with no acknowledgements, **Edit cover** offers to copy the latest published acknowledgements. Review the text before publishing a new edition.

### Reading a proof

Choose **Proof** for paragraphs or **Fitch** for numbered lines with nested subproofs. The leftmost vertical line marks the whole proof. Each new subproof starts a further line to the right, with a horizontal rule under its last premise. Expand a line for its role, references and source, or choose **Expand all**. Confirmation refers to the whole proof. The public reader uses the saved report and does not start a new check.

**Download** offers the PDF, LaTeX source and .ada file of the selected edition. Each uses the current cover and the latest checked manuscript for that edition with its publication details and display settings. In both the editor and the wiki, PDF and LaTeX exports place any acknowledgements immediately after the table of contents, before the main text. To include the cover portrait, save the linked **ada-logo.png** beside the .tex file before compiling with LuaLaTeX or XeLaTeX. An unavailable check is reported separately from a count of zero.

**Download → Python sources (.zip)** retrieves the saved archive for the selected edition immediately. The reader runs no proof checks during the download. The ZIP contains `ada.py`, a Python file for each inherited edition, the selected theory and a README. Extract everything into a new folder. From that folder, run the command in `README.txt`, for example `python3 Ordinals_v2.py`. The files replay the proofs offline with Python 3.

**Update** and **Publish** export the Python steps during the same verification pass, with proof search disabled. The verified import context includes the steps as they were checked inside the inheriting theory. This preserves internal formulator names that can differ in a standalone file. If an older context lacks these steps, the publisher checks that inherited source and records them. The server matches the report to the saved revision and the selected checker build. It requires the same kernel on the Python replay, restricts the statements to the [ADA] replay syntax and supplies the runtime and filenames from trusted sources. It saves the ZIP and the edition in one transaction. A successful same-link **Update** replaces both for the revised manuscript. Publishing a new version preserves them on all earlier editions. Rechecking an inherited source with a different kernel leaves the parent edition unchanged. If a new ZIP cannot be created, the draft stays private. Cover corrections leave the saved proof files unchanged. The editor’s **File → Export Python theory** still offers its single-file format.

The **Display** panel offers **Show theory numbers**, **Number sections**, **Number subsections** and **Nest item numbers**. Nested items restart at 1 under each numbered heading. These settings affect the displayed references, graph labels, public reader and PDF and LaTeX exports. Existing documents keep their numbering until the author changes it. Canonical source references stay stable. When editing a number, the manuscript shows its source spelling.

The catalogue, theory map and editor start with no bundled editions. **Inherit theory** lists published editions from the server, including each author's public username. A local .ada file can be opened directly. Use **Publish** to make it available for inheritance under your account. The first publication of each manuscript is v1.

An uploaded .ada file includes copies of its inherited theories. The editor can check proofs against those copies offline. Before publication review, the Lab compares every copy and its prerequisites with the history of published editions. Open **Theory → Inherited** to see which copies need attention. **Change edition** lets you link an older file that has no publication ID. Select the edition explicitly and recheck your proofs.

Before choosing **Remove**, review **Also removes** for any other theories that will leave the draft. The editor follows the entire prerequisite chain and keeps every prerequisite still needed by another inherited theory. Published editions stay unchanged. The window stays open even when the list is empty, so you can remove another theory or add one before choosing **Done**.

## Creating a theorem

Type `Create a theorem.` on a line of its own in a theory, outside a proof.
The full stop starts the search. The same command in the editor chat uses
the end of the manuscript. Choose **Leo**, **Anna**, **Cole**, **Lisa**, **Jake**, **Iris** or **Tess** (kernel v60) and set **Proof
search time** above zero before you start.

Ada combines earlier axioms, definitions and verified results, including
inherited ones. Later statements can rule out a duplicate but cannot support
the proof. Ada favours short statements with multi-step proofs. The number
of deductions and their nesting estimate difficulty. A shorter proof may
exist, and a new statement in this theory may already be known elsewhere.

Ada checks the proposed written proof with search switched off. Choose
**View proof** to inspect it, **Another theorem** when more candidates are
available, or **Insert theorem and proof** to add both together. **Undo**
removes both. Cancelling or running out of candidates leaves the theory
unchanged.

## Proof search and verification

Open **Proof → Required badge** to set the conditions for new searches. Turn on **S · Saturated** to require saturation throughout each proof, including intermediate deductions and replacements. **Maximum per replacement** limits the number of argument occurrences that any one replacement passes on. Leave the field blank for no numerical bound, or enter **0** to allow none.

The **I** slider works independently of **S**. With **I0**, each replacement must pass on all its arguments once in order or none. **I1** also allows omissions, provided the remaining arguments occur once each in their original order. **I2** also allows reordering. **Off** removes the restriction on order and repetition. To clear both badge requirements, turn **S** off and move the slider to **Off**.

For **S2I1A**, turn on **S**, enter **2** and set the slider to **I1**. Ada can return a proof earning **S1I0A**, since it meets all three conditions. The proof displays the strongest badge it earns. **A** follows automatically from generation by Ada.

The same settings apply to each parallel stream and to **Compute all proofs**. Changing them leaves existing proofs and publication verification unchanged. With **S** off, Leo, Anna, Cole, Lisa and Tess can use non-uniform expressions. Jake and Iris always require saturation. Use **View → Hide badges** to hide the displayed badges.

Select Ada’s glowing portrait during a search or proof check. The circle
shows up to 20 distinct ADA expressions from the current operation. They
move from right to left at different sizes and speeds. Hover over one to
light it up and slow it down individually. Click outside the circle or press
Escape to close it while Ada continues working. With reduced motion
enabled, the expressions update in place.

Choose **Leo**, **Anna**, **Cole**, **Lisa**, **Jake**, **Iris** or **Tess** (kernel v60) beside **Proof search time**. This sets the default engine. Use **Proof → Engines by stream** to override the default for individual parallel searches. The editor remembers these assignments on this device. During a run, click the engine name in the visualizer to change just that stream. Use **Compute all proofs** to try the remaining gaps. Written proofs stay in place. All seven engines share the same proof checker. The [catalogue of 233 strategies](public/strategies/index.html) describes the available techniques. A search policy sets their order, when to widen the search and how to divide the time. The shape of the current goal determines which strategies apply. Automatic searches can use up to 64 nested goals. A longer allowance also increases the number of applications considered in the local and theorem searches. If an engine finishes early without finding a proof, the editor reports both the elapsed time and the allowance.

All seven engines can try nearby results in the current theory. Put a group of **Lemmas** immediately before the **Theorem** or **Proposition** they support. Comments and paragraph proofs can separate them. Two consecutive theorems may share a group. A **Corollary** can draw on the preceding theorem or proposition and any intervening corollaries. A nearby proposition or corollary can also support the next result. Earlier proved results remain available in the full search.

Tess uses nearby rules to break ties in her search. For the other engines the nearby search uses up to 15% of the remaining time, capped at 0.6 seconds. Only verified statements already in scope can be prioritised. The engines receive their anonymous expressions. An unsuccessful attempt leaves the rest of the time for the regular search. Explicit hints and Similarly keep their usual meaning. With proof search off, the checker verifies the supplied steps for every heading without invoking a search engine.

- **Leo** is the default. After the nearby results, it uses the standard v22 search order.
- **Anna v4** gives early turns to four [strategies for higher-order rules, equations and induction](#anna-v4). She can join premises in a local scope and work backward through conclusions that are themselves rules. She ranks anonymous rules by how well their conclusions fit the goal and how their premises fit the available hypotheses. She counts rules that differ only in bound names once during ranking. The quick pass uses up to 16 direct matches, 12 supporting rules and 4 schematic rules. For the second pass, Anna follows the definitions of symbols in the goal and its hypotheses. She tries general strategies on rules expressed in that vocabulary, retaining the available facts. This pass runs when the selection reduces the context by at least a quarter. Both passes share one clock. When the goal has no fixed symbols, Anna can match local hypotheses and earlier rules that also have no fixed symbols. She can specialise a universal premise and follow any one of the resulting implications. The remaining time goes to the full search with all evidence.

- **Cole v1** checks for an immediately available statement, then tries nearby rules and short derivations. Cole gives eligible methods a turn with a target of one deduction, then two, then four. A longer successful proof can wait while other methods try to improve it. If these rounds fail, Cole tries joining local premises, then uses the full search with the time left. The early passes reserve at least 55% of the initial remaining clock for the full search, subject to the cost of finishing a running operation. The targets express a preference for shorter proofs. They do not guarantee the shortest possible proof.

- **Lisa v1** follows Anna’s policy with an earlier turn for [Strategy 23, scoped rule chaining](public/strategies/index.html#s23). On eligible structured arguments, Lisa tries scoped chaining at the start of her structured search and prioritises it in the wider agenda. In that agenda she allows up to 28% of its budget, capped at ten seconds, for this strategy. Anna, Leo and Cole keep their previous priority and time share for Strategy 23. Each search carries its own policy, so a Lisa stream cannot change another stream’s priorities.

- **Jake v1** searches for saturated proofs even when **S** is off. An ordinary formulator can have open places in its declaration. Every use must fill all its places. A specialisation template can still have holes for its formal parameters. Jake indexes fully applied expressions by structure and arity, tries direct proofs and a small selection of relevant rules, then widens the search using the shared strategies. The restriction applies to Jake’s search and replay of his proposals. Checking an existing written proof uses the ordinary checker.

- **Iris v2** searches with compressed expressions throughout automatic proof search. She recognises the binding patterns of Leibniz equality, disjunction, negation and contradiction. For example, given `a = x or b = x`, `P(a)` and `P(b)`, she can search for `P(x)` by substituting in the two cases. Iris keeps a shared copy of repeated subexpressions. She applies her own logical method and shared strategies directly to the compressed expressions, then translates a solution into ordinary [ADA] steps for replay against the original evidence. Iris requires saturated proofs even when **S** is off. Her certificate records **Compressed logical expressions** or the name of the shared strategy that found the proof. Iris v2 never delegates an automatic search to Jake. Author-supplied hints use the editor’s separate guided proof commands.

- **Tess v1** plans [simultaneous rewrites](#simultaneous-search-with-kernel-v60) with kernel v60. She searches for independent applications that can share a single deduction, even when the theorem has only one conclusion. Choose Tess in one stream and Leo in another to try both approaches on the same goal.

The shared search strategies match locally bound arguments by scope and position. For example, matching `Rep(A,u,v,P(u,v))` with `Rep(A,x,y,R(x,y))` can recover `R(,)` as the input for `P(,)`. The local names stay inside their respective terms. Search can also use fully applied auxiliary terms directly and recover the inputs of a formation rule when its arity differs from the number of positions in the term. Run `python3 -B tests/search_saturation.py` to check these cases, including reversed arguments and missing premises.

Strategy 23 uses the kernel’s binding information when matching a predicate argument. It can follow a rule that produces a conditional rule and match a missing premise to a local conclusion to suggest a new input. Every condition remains an obligation. The common agenda includes [joining premises in local scopes](public/strategies/index.html#local-premise-joins) and [strategies 224–227](public/strategies/index.html#s224) after the existing passes. A policy can schedule them earlier. Suggestions from Milo can reorder eligible methods within a pass.

The user’s selection is separate from the manuscript. All engines submit candidate deductions for replay in the original scope. The optional strategy record keeps the catalogue version and adds `engine: "anna"` for Anna. New Anna records store `engineVersion: 4`. Cole, Lisa and Jake use `engine: "cole"`, `engine: "lisa"` and `engine: "jake"` respectively, each with `engineVersion: 1`. Iris uses `engine: "iris"` with `engineVersion: 2`. Tess uses `engine: "tess"` with `engineVersion: 1`. Signed Iris v1 records keep their original version. Anna records with `engineVersion: 2` retain their v2 label. Anna records without this field retain the v1 label, and untagged v22 records identify Leo. Older versions retain their original labels. Search ignores these records. In a manuscript with several engines, **Proof → Proof strategies** can filter by engine and strategy.

All seven engines use the same printer for generated proofs. When a subproof establishes an inference, the printer matches its inputs to the theorem’s declarations and uses the author’s formulator names throughout that subproof. For example, a premise written as `(X(x) or Y(y)) is false` keeps those four names in the assumption and in both cases. The search itself still uses anonymous symbols. The printer gives auxiliary variables short names, including variables bound inside terms. Independent comprehensions can both use `{x∈A|F(x)}`. Inside a clause that already binds `x`, the printer can use `{y∈A|F(y)}` to keep the two variables distinct. When ADA reformats a generated proof, it retains the same names for the inputs of the outer argument. Generating a new proof leaves previously saved proof text unchanged.

Run `python3 -B tests/search_engines.py` and `python3 -B tests/search_result_kinds.py` for retrieval, renaming, missing evidence, fallback and isolation tests. Run `python3 -B tests/search_proof_names.py` to test binder names and replay each engine’s written steps with search disabled. The offline editor test `tests/editor-result-kinds.js` checks citation choice and verifies written proofs with search disabled. Use the editor test runner with `tests/editor-engines.js` for switching, history and file round trips.

### Reproducing the Iris comparison

Run `python3 -B tests/search_iris.py` against a built editor for compression, scope and replay tests. To compare the original six engines, place the two exported manuscripts in a fresh directory named by `CORPUS`. Run these commands from `ADA_Website` with the Python version used for that editor.

```sh
python3 -B tests/benchmark_iris_plans.py --out "$CORPUS" \
  "$CORPUS/Ordinals_v12_Saturated.ada" "$CORPUS/Cardinals_v15_Saturated_ADA.ada"
PYTHONHASHSEED=0 python3 -B tests/benchmark_iris.py \
  --plan "$CORPUS/Ordinals.json" "$CORPUS/Ordinals.context.json" \
  --plan "$CORPUS/Cardinals.json" "$CORPUS/Cardinals.context.json" \
  --seconds 1 --cache "$CORPUS/cache" --out "$CORPUS/trials.jsonl"
python3 -B tests/benchmark_iris_report.py --corpus "$CORPUS" \
  --out "$CORPUS/Iris_Ordinals_and_Cardinals.html" "$CORPUS/trials.jsonl"
```

The benchmark gives every engine the same earlier verified evidence and replays each proposed proof on a fresh branch with search disabled. It times ordinary theorems only. The editor checks its time limit between operations. To divide the work over five processes, prepare the cache once with `--prepare`, then use `--shard 0/5` through `--shard 4/5` with separate output files. Supply all five files to the report command. The report compares search times on shared goals. For Iris v2 it distinguishes her dedicated logical method from shared strategies on compressed expressions. Older Iris v1 runs keep their distinction between the compressed pass and Jake’s fallback. Machine load, engine order and cache warmth can affect these measurements.

### Saturation and uniformity

The editor, wiki, catalogue, workspace and theory map use the same badges. Hover for the scope of a result or open the badge to read the [interactive guide](public/structure.html). The v60 badge can have three parts. Each property is assessed separately.

- **S** means saturated. On a saturated proof or theory, **S** is followed by the least nonnegative integer **n** bounding the sizes of the domains of all replacement mappings. Take zero if no replacements occur.
- **I0**, **I1** or **I2** describes the replacement mappings, including those in subarguments. This qualifier also applies when saturation fails.
- **A** records a proof generated by [ADA]. A theory receives **A** if there is at least one local proof and [ADA] generated every required local proof, including theorem-definition proofs.

The replacement mapping sends each occurrence of an argument in the replacement formula to the argument’s original position. Number the occurrences and the arguments from 1, reading from left to right. For `[x][y][z][F[x][y][z]]%[R[x][y][y][z]]` the mapping has values `(1,2,2,3)`. Its domain has four elements. Each occurrence counts, including the second use of `y`. Take the largest such count across the individual replacements, even when a single deduction supplies several of them.

| Qualifier | Condition on all replacement mappings | Values for a single replacement of a ternary formulator |
| --- | --- | --- |
| **I0** | Every mapping is empty or passes all arguments once, in order. | `()` or `(1,2,3)` |
| **I1** | Every mapping is strictly increasing and at least one nonempty mapping omits an argument. | `(1,2)` or `(1,3)` |
| **I2** | Every mapping is injective and at least one changes the order. | `(3,1)` |
| No **I** | At least one mapping repeats an argument. | `(1,2,2,3)` |

A saturated proof that passes no arguments has **S0I0**. A saturated theory with local proofs marked **S3I0A** and **S2I2A** and no further proofs or replacements has **S3I2A**. If one axiom makes the theory unsaturated, the same proofs give **I2A**. An unsaturated proof generated by [ADA] that repeats an argument receives **A** alone.

Earlier editions may provide only a saturation verdict or a record of proof generation. The Lab shows **S**, **A** or **SA** according to the available evidence. A missing number means the bound is unknown. Only an established zero bound warrants **S0**.

The editor updates line readings automatically and drops stale readings on an edit. The workspace can store a late result for the exact saved revision, even if a proof autosave finished first. The same result follows that revision to publication. The server checks line and step coverage and aggregation. The S and I checks are independent of proof confirmation and generation. The editor and reader add A from the recorded proof origins. They are kept outside the .ada source, including the source served for download.

Choose **Show [ADA] expression** to inspect saturation and uniformity for one expression. Choose **Proof → Assign badges** to recompute badges from the current manuscript, including folded proof steps. The summary reports the results of the scan. The **Unsaturated** and **Non-uniform** counters jump to the affected lines. This operation leaves proof verdicts intact and starts no proof search. An incomplete scan leaves any property without a counterexample undetermined.

In v60, an expression is **saturated** if and only if its order is zero. To compute the order, look at each formulator declared locally. Its declaration gives the number of arguments by leaving them all empty. At the expression that pins this formulator, disregard the empty brackets in just one occurrence that declares it. Count all remaining `[]` pairs, including empty components of statements and inferences. If the formulator is already fixed in the surrounding context, all its empty brackets count.

A declaration can occur inside an ordinary formula. In `K[P[]]`, the order is zero if `P[]` is declared here and one if `P[]` is already fixed. In `[P[]][P[]]:[P[a]]`, both premises declare the same local `P[]`. One pair of brackets still counts, so the order is one. Earlier kernels exempt the empty slots of local declarations directly on a statement line or directly among the premises or conclusions of an inference.

An expression is **uniform** if all uses of each formulator referring to the same declaration fill the same argument positions. Saturation implies uniformity.

Assume that P() and M(,) have been declared.

| Expression | Filled places of P at the two uses | Uniform | Saturated |
| --- | --- | --- | --- |
| M(P(a),P(b)) | {1}, {1} | Yes | Yes |
| M(P(),P()) | ∅, ∅ | Yes | No |
| M(P(),P(b)) | ∅, {1} | No | No |

In v60 an argument is saturated if and only if its complete expression and every replacement supplied in its deductions are saturated. This includes every subargument. Even an unused replacement counts. In particular, the resulting expression alone cannot establish that a deduction is saturated. A theory is an argument, so the same definition applies.

A witness is a fresh formulator introduced by a deduction. When a subargument closes, its result must declare the witnesses used in the selected facts. Inside the subargument those witnesses have already been declared. In v60 the closing selection can therefore cite just the facts that use them. The kernel omits a repeated declaration with empty slots only when it can recover the exact result, including the order of the declarations. A declaration that is itself the only selected result stays explicit. The same order test applies to every occurrence left in the proof.

An axiom, definition or theorem statement receives the test in its incoming context. An inference includes its premises and conclusions together. Earlier kernels also check the cited inference and its full specialisation before discharging premises. From v58 onward the checker inspects positional templates with their free slots filled by the arguments they represent. In a named replacement, the checker reads the supplied formula with the argument names fixed.

A proof has the property when all of its deductions have it. A theorem combines its statement with its proof. A theory badge requires all of its own formal lines, including folded proof steps and nested subarguments, to have the property in their respective scopes. Inherited declarations supply context. Each inherited theory receives its own independent assessment. Comments, headings and blank lines do not enter the calculation. A statement can have a proof that lacks one of the properties.

In the v60 kernel, `ada.isSaturated(expression, context)` tests whether `ada.order(expression, context) == 0`. For an argument `A`, use `A.isSaturated()` to include all replacements and `A.replacementBadge()` for the S and I parts of the badge. This returns the empty string for an unsaturated argument that repeats an input in a replacement. The editor exposes `ada.expression_structure(expression, fixed)` with two Boolean fields, `saturated` and `uniform`. Supply the formulator tokens fixed before the expression. Jake, Iris and the line diagnostics share the same binding and slot analysis. Run `python3 -B tests/saturation_v60.py` and `python3 -B tests/editor_structure.py` for the regression tests.

### Milo · theorem and strategy suggestions

Open **The Lab → Train Milo** and choose **Train Milo**. An older model can continue to suggest strategies. Choose **Retrain Milo** to include theorem citations. In the hosted editor, turn on **Proof → Milo suggestions** and open **Proof output** during a search to see the recommended theorem references and strategies. Leo, Anna, Cole, Lisa, Jake and Iris can use the advice. Tess plans simultaneous rewrites independently of Milo.

Training runs in the browser on the separate training page. It considers each theory’s latest public edition, provided its current proof report is complete, every theorem is confirmed and the proof inventory agrees with the reader. Each local proof can provide two kinds of evidence.

- **Theorem selection.** The direct dependency graph links each proof to the earlier local or inherited theorems it cites. The direct citation total counts each distinct statement pattern once per proof, even if several citations share that pattern. A theorem used only inside a cited lemma contributes to the lemma’s dependencies. Handwritten proofs can supply citations without a strategy record. Inherited proofs contribute as training examples in their own editions.
- **Strategy selection.** Generated proofs with recorded methods identify a main strategy and, where available, supporting strategies. Multiple uses of the same supporting strategy count once per proof. A proof with no theorem citations can still provide a strategy record.

To represent a theorem pattern, Milo replaces each ordinary name in the statement with its position in the order of first occurrence. Repeated names get the same number. Milo stores a compact key for the resulting pattern and counts how often proofs of goals with different features cite it. For each goal he also compares the formulators applied in its statement with those applied in each available theorem. He learns how often proofs cite patterns with a given number of shared and additional formulators, relative to how often those patterns were available. This comparison can bring a previously unseen pattern into consideration. If several theorems have the same pattern, he prefers the one with more formulators in common with the goal. The references shown in **Proof output** come from the current manuscript and its inherited theories.

The strategy predictor uses a categorical naive Bayes classifier with 16 counts grouped into ranges. They describe features of the goal such as nesting, quantification, equality and repeated arguments. The theorem predictor also distinguishes individual logical connectives and quantifiers. The saved model holds aggregate statistics and anonymous pattern keys. It contains no statements, proof text, theorem references, formulator names or private drafts. Retraining replaces the previous model only after a successful run. When you train while signed in, the Lab saves one model in your account. The editor loads it when you sign in on another device. Guest models remain in the browser. Signing in does not upload a guest model. **Remove model** clears the model in the indicated location. If saving fails, use **Retry saving** on the training page without repeating the training run. A concurrent update requires a fresh reading of the saved model.

The private Milo API requires migration `0015_milo_models.sql`. Apply the migrations through `bash deploy.sh --migrate` before deploying the site. Reads and writes use the current session. A model update includes its owner and revision to detect changes in another tab. The proof checker never needs the model or the account connection.

The training page tests each theory in turn using a model fitted to the others. It compares Milo’s top three suggestions with the three most frequent choices in those other theories. For theorem selection, both rankings use only patterns available for that goal. A match means that at least one directly cited theorem has a suggested pattern. For strategies, a match means that the list includes the recorded main strategy. The two tests can cover different sets of proofs. The final model uses all eligible examples. To measure changes in proof success or speed, compare fresh searches using the same premises, engine and time limit.

A batch takes one snapshot of the model for the lead and all parallel searches. Within each eligible search phase, matching methods move earlier, with preference for a planner that can implement both members of a suggested pair. The engine retains its other methods, time limit, explicit author directions and independent replay. If no model is available, normal search continues.

The editor build regenerates the shared predictor and strategy catalogue from `tools/milo.js`, `tools/build_milo_catalogue.py` and the registered methods. After changing the catalogue, run `python3 -B tools/build_editor.py`. Run `node --test tests/milo*.test.mjs`, `python3 -B tests/milo_catalogue.py`, `python3 -B tests/search_milo.py` and the browser tests `tests/editor-milo.js` and `tests/editor-milo-theorems.js`.

### Strategy catalogue

**Learn → Proof strategies** opens the [illustrated catalogue](public/strategies/index.html). Its first six pages describe the eleven strategies and the search controls in v12. In v13, **Strategy 01 · Context-Sensitive Goal Revisiting** allows another attempt at the same goal when a branch gains new evidence. The local planner compares the goal and the set of available facts using binding-aware signatures. Identical states stop expansion along that path. Discharged assumptions stay local. A proposed plan goes through normal replay. A revisit on a failed branch does not earn the label.

Version 14 adds four entries to the catalogue.

| Number | Name | When the search uses it |
| --- | --- | --- |
| 13 | Constant Predicate Instantiation | A predicate input can return the same target for every argument. The engine must still prove the instantiated premises. |
| 14 | Nested rule specialisation | Applying an available rule to inputs in scope can expose another rule. The engine explores a bounded set of these applications. |
| 15 | Equivalent instance pruning | For one rule, scope and target, identical ordered obligations need only one attempt. This saves work without adding a deduction. |
| 16 | Backward chaining through derived rules | An inner conclusion can match the target before the rule producing it is available. Prove the outer premises, obtain that rule and then satisfy its premises. |

Version 15 adds nine general methods.

| Number | Name | What the search tries |
| --- | --- | --- |
| 17 | Equational transfer | Use a visible defining equation to transport evidence through an expression. |
| 18 | Scoped rule saturation | Derive consequences of the available premises, keeping local assumptions inside each subproof. |
| 19 | Parameter lifting | Derive a rule with a fresh parameter and specialise it to a constant expression. |
| 20 | Joint specialisation | Match several requested conclusions with one consistent choice of inputs. |
| 21 | Hypothetical closure | Derive missing implications by opening and discharging temporary assumptions. |
| 22 | Guarded congruence | Prove the conditions for an equality before substituting into a larger expression. |
| 23 | Scoped rule chaining | Chain rules within each scope. Infer predicate inputs from visible applications and use a missing premise to suggest an input to a local rule. |
| 24 | Intermediate implication | Find a rule whose unresolved premise is an implication ending in the goal. Prove that implication and continue with the rule's conclusion. |
| 25 | Composite term discovery | Match visible terms against components of a rule's conclusion to propose a larger term. |

The local planners run first. If they find no proof and an available inference shares a fixed symbol with the request, a bounded pass explores the wider context. Its first checked proposal goes into comparison with other rule applications. The engine compares the candidates it found within the budget. This gives no guarantee of global minimality. The same agenda applies to all manuscripts. The ordinary automatic route has no access to names, recorded strategies or prescribed sequences of tactics.

Version 16 adds six general methods.

| Number | Name | What the search tries |
| --- | --- | --- |
| 26 | Equational paths | Connect expressions by several justified substitutions, including substitutions in arguments. |
| 27 | Joint witness matching | Seek values that satisfy all the requested conclusions with one consistent assignment. |
| 28 | Linked witness search | Use evidence from earlier witness choices to determine the next rule application. |
| 29 | Branch-local terms and equality | Use newly available terms and equations within each subproof, respecting their scope. |
| 30 | Matching through equations | Recover missing arguments by matching an equation or compound expression and check the other premises. |
| 31 | Aligned facts | Use justified substitutions to make facts agree on a shared argument before combining them. |

The catalogue illustrates each method with a schematic example. Run `python3 -B tests/search_schemas.py` for the six examples and their negative controls. The editor retains v13–v15 records when reopening earlier manuscripts.

Version 17 adds sixteen general methods.

| Number | Name | What the search tries |
| --- | --- | --- |
| 32 | Collecting definitions | Prove the parts of a defining expression separately and combine them before applying the definition. |
| 33 | Sequential discharge | Reuse each proved conclusion as evidence for the rest of the request. |
| 34 | Premise completion | Match the conclusion of a rule and prove its outstanding premises. |
| 35 | Witness refinement | Use a partial match to propose a witness and check every remaining condition for that choice. |
| 36 | Bridging equations | Connect terms by composing justified equations that become available after a witness is introduced. |
| 37 | Guarded intermediate terms | Recover an intermediate term from evidence for a conditional equation, checking its conditions. |
| 38 | Premise specialisation | Match facts against premises to infer missing arguments, including predicates. |
| 39 | Output specialisation | Align the requested outputs with the conclusions of a rule and check its inputs. |
| 40 | Predicate synthesis | Construct a candidate predicate from the available expressions and prove the conditions for using it. |
| 41 | Scoped rule obligations | Prove a rule required as a premise in a subproof with fresh names and local assumptions. |
| 42 | Definition matching in both directions | Use either side of an unconditional defining equation to discover a match. |
| 43 | Nested rule discharge | Apply rules inside a subproof to establish an implication required by an outer rule. |
| 44 | Independent case splits | Prove the same goal in every branch while keeping branch evidence separate. |
| 45 | Conclusion abstraction | Abstract over terms in the desired conclusion to infer a missing predicate while respecting bound names. |
| 46 | Witness continuation | Retain a witness and its evidence while proving further conditions for that same witness. |
| 47 | Scoped term activation | Reconsider rule instances as new terms and facts appear in the current scope. |

Run `python3 -B tests/search_examples17.py` for schematic examples and negative controls. Run `python3 -B tests/search_automatic17.py` to check the ordinary automatic route on the same examples, then on renamed and weakened versions. The editor can also reopen records from v13 through v16. The automatic search receives the visible mathematical statements with their symbols anonymised. Strategy records describe successful searches and carry no weight in subsequent proof choices.

Version 18 adds sixteen general methods. A single search schedule applies across theories. The engine can try several methods on the same goal. It decides which ones to apply from the available evidence and the structure of the request.

| Number | Name | What the search tries |
| --- | --- | --- |
| 48 | Local rule propagation | Apply rules to local facts and make the resulting evidence available to subsequent deductions in the same scope. |
| 49 | Premise term discovery | Recover an intermediate term by comparing a required premise with conclusions that could establish it. |
| 50 | Scoped premise selection | Select available facts relevant to the premises of a rule inside a subproof. |
| 51 | Matching with auxiliary terms | Complete a partial rule match using terms obtained from the current evidence. |
| 52 | Witness extension by definition | Unfold a definition and prove the additional properties requested of a witness. |
| 53 | Equation-guided term discovery | Use a justified equation to find a missing term in a rule application. |
| 54 | Witness elimination and reconstruction | Open an existential conclusion and use its local evidence to build the requested witnesses. |
| 55 | Casewise witness construction | Construct a suitable witness in each case and discharge the case assumptions. Each subargument can derive new facts even when it inherits many facts. |
| 56 | Parameter recovery through definitions | Recover a rule argument by matching an expanded definition. |
| 57 | Conditional term propagation | Check the conditions for using a term and propagate the facts they entail. |
| 58 | Open conclusion activation | Use conclusions with free parameters when their instances can supply needed evidence. |
| 59 | Witness sources | Look for an inference whose outputs can supply the witnesses of a goal. |
| 60 | Tracing a witness through a rule | Work back through an inference to find earlier evidence that supplies the required witness. |
| 61 | Matching quantified outputs | Match a quantified premise of one inference with a quantified conclusion of another. |
| 62 | Auxiliary witnesses | Fill a missing argument using a witness supplied by another inference and verify the remaining premises. |
| 63 | Witness discovery under assumptions | Explore a local assumption to discover a candidate independent of the local variables. Check every obligation for that candidate. |

Run `python3 -B tests/search_examples18.py` to exercise each method directly. Run `python3 -B tests/search_automatic18.py` for automatic search on the examples, their renamed copies and weakened controls. A failed search within a time limit leaves a goal open. The editor reads strategy records from v13 through v18. These observations have no role in selecting methods.

Version 19 adds 48 general strategies for using hypotheses, comparing terms up to proved equations, abstracting predicates and constructing witnesses. The engine chooses an order from the structure of the request. It shares the visible declarations between attempts on that request. It keeps no answers across requests and receives no saved strategy records.

| Number | Name | What the search tries |
| --- | --- | --- |
| 64 | Guarded predicate abstraction | Use a premise to identify a varying input of the goal, turn the goal into a predicate and prove the specialised conditions in fresh scopes. |
| 65 | Specializing conditional rules | Follow conditional conclusions to an applicable rule, specialise its open output to the goal and discharge each required implication. |
| 66 | Constructing witnesses from predicate arguments | Use a predicate from the request as a rule input, then combine the resulting facts and implications to construct a witness. |
| 67 | Specializing hypotheses with fresh witnesses | Apply a hypothesis at an available input to reach a witness source, then apply it again to the fresh witness. |
| 68 | Conditional predicate abstraction | Abstract a predicate from the request and specialise conditional rules within the subproofs needed to verify that predicate. |
| 69 | Splitting on missing conditions | Infer a useful case distinction from the conditions of candidate equations and verify the requested equality independently in each case. |
| 70 | Local implication activation | Revisit implications as new evidence appears and make any further rules they yield available within the current scope. |
| 71 | Abstraction along a premise | Use an independently matched premise to choose the argument of a predicate abstracted from the goal. Check the resulting premises. |
| 72 | Activation in local cases | Look for a case rule that shares inputs with the goal, then derive the same conclusion in every branch under its own assumptions. |
| 73 | Applying a definition as a rule | Expose a quantified implication in a definition, choose an input from available evidence and verify the implication’s premises. |
| 74 | Repackaging local witnesses | Open a local existence statement, check the requested properties for its witness and bind that witness in the conclusion. |
| 75 | Matching under renamed binders | Compare bound variables using fresh common names before matching a predicate to a formula that introduces its own scope. |
| 76 | Auxiliary term specialization | Build an auxiliary term from in-scope inputs, name it locally and use the defining equation to connect the facts needed by a rule. |
| 77 | Witness-bearing implications | Prove the existential premise of a local implication by finding one value that satisfies all its conditions. Then apply the implication. |
| 78 | Answering a challenge by an implication | Specialise a rule to the goal and prove its required implication by supplying the antecedent of a local conditional statement. |
| 79 | Identifying a provisional witness | Prove the desired property for a provisional witness, identify it with the requested term using an available criterion and transfer the result. |
| 80 | Matching operators in premises | Match an operator and its arguments inside a premise against available evidence, keeping the same operator throughout the rule. |
| 81 | Nested witness propagation | Open a local existence rule, follow its consequences and check all requested properties for the same witness. |
| 82 | Equality of complete statements | Instantiate an equation at a needed input and use it to replace a complete assertion, including a quantified rule, by its equal. |
| 83 | Nested witness sources | Match a quantified property of the desired witness to a rule output and construct any witnesses that the rule itself requires. |
| 84 | Strengthening by retained hypotheses | Include a useful hypothesis in the predicate supplied to a rule, prove the stronger claim and extract the requested conclusion. |
| 85 | Partial specialization of rules | Use a known quantified premise to fix some inputs of a rule. Derive a new rule for the remaining inputs and conditions. |
| 86 | Specialization after witness elimination | Use facts about a newly opened witness to fill missing arguments of another rule, including those inside a quantified premise. |
| 87 | Binding through intermediate equations | Match two equations against opposite sides of the goal to recover a missing input. Verify the conditions of both equations before combining them. |
| 88 | Predicate abstraction for witness construction | Express an existence goal as a predicate of an input, then construct the witnesses needed to verify that predicate under a rule’s premises. |
| 89 | Predicate specialization under a guard | Match a required property to a conditional rule output, infer a predicate and its parameters, then prove its guard and other premises. |
| 90 | Local propagation after abstraction | After choosing a predicate, use the terms introduced in a local subproof to derive the facts needed by its specialised premises. |
| 91 | Schematic input recovery | Use constraints in the premises of a partially matched rule to recover its missing inputs, then check every premise. |
| 92 | Propagation through dependent premises | Use a local rule to obtain a witness, keep the facts about it together and apply later rules whose premises depend on that witness. |
| 93 | Local names for compound inputs | Give a compound input a local name, transport evidence along the defining equation and replace the name again in the conclusion. |
| 94 | Guarded operator specialization | Use a known guard to fix an ordinary input before matching an operation in the desired conclusion. Test that operation in the other premises. |
| 95 | Casewise conditional rewriting | Use the equalities and witnesses supplied in each case to prove the same goal. Keep every conditional replacement inside its branch. |
| 96 | Vacuous premise specialization | Specialise the available rule and prove a remaining implication by deriving a contradiction within its temporary assumptions. |
| 97 | Chaining after predicate abstraction | Include a dependent assumption in an abstracted predicate and chain local implications at fresh inputs to establish its required instances. |
| 98 | Nested predicate decomposition | Match local evidence to the premises of an inner rule, infer the predicate it needs and discharge its obligations in separate scopes. |
| 99 | Abstraction through intermediate rules | Abstract a predicate from the goal and prove its quantified premise by deriving intermediate facts under fresh local assumptions. |
| 100 | Operation inference from premises | Recover a missing operation by varying a known argument inside an available premise. Use the same operation to verify all remaining premises. |
| 101 | Demand-guided saturation | Use a partial match with a needed term to select rule instances, then add their checked results in bounded rounds. |
| 102 | Simultaneous operation inference | Infer several operations over common inputs, verify that their joint substitution gives the whole target and discharge each premise. |
| 103 | Equality-guarded decomposition | Keep the requested assertion fixed in a decomposition rule and prove it under the condition that a varying argument equals the actual input. |
| 104 | Chaining scoped witnesses | Activate a rule inside a conclusion, open the witness it supplies and use its properties in later rules before closing the local scope. |
| 105 | Scoped hypothesis transport | Keep a dependent hypothesis inside the predicate being varied. Prove its changed form locally before applying the predicate at a new input. |
| 106 | Conditional rewriting modulo equality | Match a conditional equation after replacing a nested argument by a known equal term. Prove its condition and justify each replacement. |
| 107 | Matching equivalent arguments | Combine facts with provably equal arguments, using the evidence for each replacement to obtain a common rule instance. |
| 108 | Rewriting after abstraction | Infer a predicate from the goal, then use verified equations and quantified rules to prove the premises produced by that choice. |
| 109 | Witnesses from equivalent terms | Find a candidate witness by matching a term containing the unknown against a provably equal expression, then verify all its conditions. |
| 110 | Opening relevant witness conclusions | Open an existential conclusion whose properties share a term with the current goal and use the resulting facts inside the abstraction. |
| 111 | Refining a conditional proof | Inside a conditional argument, use a local equation to rewrite the goal or prove a quantified premise of a rule that yields it. |

Run `python3 -B tests/search_examples19.py` to test the individual methods. Run `python3 -B tests/search_automatic19.py` to let search choose among the methods on schematic examples, renamed copies and controls with a necessary rule or premise removed. The editor reads v13 through v19 records. A timeout leaves a question open.

Version 20 adds 53 general proof strategies, bringing the catalogue to 164. They include ways to recover missing inputs, combine evidence about witnesses and find intermediate terms. The engine chooses which methods to try from the structure of the goal and the evidence in scope. The search works with anonymous symbols. Each proposed proof must check in the original vocabulary.

A strategy upgrade changes how the engine looks for proofs. Training would use earlier results to guide future choices. The engine does not read proof histories or saved strategy labels to make those choices.

| Number | Name | What the search tries |
| --- | --- | --- |
| 112 | Witness joins with open inputs | Build a missing input to a rule by combining facts obtained from separate witnesses. |
| 113 | Scope matching with shared witnesses | Match a quantified premise with a local rule and keep the witness it produces fixed while proving a further quantified premise. |
| 114 | Operator synthesis from shared outputs | Find a common expression in several outputs, abstract its varying input and verify the resulting operation at an arbitrary argument. |
| 115 | Alignment through an intermediate equality | Find an expression shared by two proposed equations and prove their conditions before joining them. |
| 116 | Strengthening existential outputs | Match an existence statement to a rule that adds a property. Use all the resulting properties with one fresh witness. |
| 117 | Nested scopes with local consequences | Open the scope required by a rule and combine local implications with available rules to prove its premise. |
| 118 | Coordinating hidden inputs | Recover a shared intermediate term by matching the two sides of a goal against independent applications of the same rule. |
| 119 | Transport from a repeated argument | Try an instance with a repeated argument, then use a proved equality to restore the requested arguments. |
| 120 | Constructing a shared middle term | Infer the same middle term from the two ends of a desired chain. Verify both links using the inferred term. |
| 121 | Abstracting a nested condition | Read a condition inside a witness obligation as a candidate predicate. Use it to select a witness and verify the requested property. |
| 122 | Intermediate expressions from context | Use the arguments of a known fact to build an intermediate expression inside a goal term, then verify both links of the chain. |
| 123 | Projecting a condition into successive rules | Project one argument out of a relation to select witnesses, then use the full relation in a second rule. |
| 124 | Joining evidence through fresh witnesses | Open a witness statement and use verified equalities to match its facts with other premises of a rule. |
| 125 | Abstraction over a structured argument | Build an operation on a compound input by finding a rule that recovers its components. Prove the required equation on the stated domain. |
| 126 | Constructing terms from guard consequences | Use the assumed condition at an arbitrary input to derive a useful expression. Abstract that expression to supply an operation. |
| 127 | Extending a match to sibling terms | Match an expression inside a conclusion and retain the other arguments required to apply the rule in a local subproof. |
| 128 | Scoped case analysis with joint premises | Prove the same goal in every alternative, combining the premises supplied within each branch. |
| 129 | Abstraction across rule boundaries | Match a quantified premise to a witness property from another rule. Abstract the varying input and check every remaining premise. |
| 130 | Inferring operations from scoped conditions | Infer an operation from its occurrences inside quantified conditions. Check that the same operation meets every condition. |
| 131 | Specialization under dependent assumptions | Keep dependent inputs fixed when abstracting a witness condition and establish it for the arguments covered by a supplied rule. |
| 132 | Connecting decompositions by equality | Use a witness to describe an argument by an expression, then join that description to an available equation. |
| 133 | Abstraction over inputs and witnesses | Infer a relation by matching both a variable input and a dependent witness to a supplied rule, then check the remaining premise. |
| 134 | Chaining after schematic input recovery | Infer missing inputs from a rule’s premises, then use local implications to establish the resulting conditions. |
| 135 | Implication closure under a local challenge | Specialise a local rule to the goal and follow implications under the temporary assumption that its remaining premise introduces. |
| 136 | Joining consequences of opened witnesses | Open an existence statement supplied by a rule. Keep its witness and properties together, then follow rules that build new terms from that witness. |
| 137 | Reactivating a rule after a conditional subproof | Set aside a rule while proving its conditional premise in a fresh scope. Apply the rule once that subproof is complete. |
| 138 | Terms paired by enabled conclusions | When a rule can already be used, inspect the terms it places side by side. Test the companion term against any further premise. |
| 139 | Strengthening a witness by predicate abstraction | Package evidence about an existing input as an existence statement. Apply a rule that strengthens it and use its new witness. |
| 140 | Abstraction of a nested conclusion | Abstract a quantified implication as a single predicate and use it consistently inside a surrounding rule. |
| 141 | Composing conditional witnesses | Combine local implications into a single quantified premise that supplies a witness depending on its input. |
| 142 | Exposing an output condition for matching | Align a direct witness output with an equivalent nested existence condition. Verify both directions needed in the conclusion. |
| 143 | Joining output rules through auxiliary equations | Chain witness outputs and use a proved auxiliary equation to meet a conditional requirement on the final output. |
| 144 | Case splitting with local term activation | Select an available case rule by comparing its alternatives with the premises of rules that can prove the goal. |
| 145 | Generalizing a dependency before case analysis | Generalise a dependent premise together with its parameter before choosing a predicate for a rule that changes the input. |
| 146 | Holding a witness fixed across inputs | Fix an opened witness and vary the input of a conditional rule. Use the resulting implication with the original witness. |
| 147 | Term expansion by shared subexpressions | Match a compound expression to part of a rule output, collect related terms and test which ones connect the needed facts. |
| 148 | Local equations and witnesses by cases | Open alternatives in separate scopes. Use each branch’s own equations and witnesses to obtain the same result. |
| 149 | Abstract a witness condition | Infer a relation from the properties of a supplied witness. Verify the other conditions of the rule with that relation. |
| 150 | Complete operation templates from guard facts | Use an available fact to fill a fixed argument in a partially specified operation and verify the resulting quantified condition. |
| 151 | Intermediate terms after joint abstraction | Infer two operations from one goal, rewrite them at an arbitrary input and join the resulting terms through a verified intermediate. |
| 152 | Recover compound arguments for a witness | Recover an input from a compound argument, infer an operation for a witness rule and verify the requested equation. |
| 153 | Witness matching through intermediate facts | Find an operation that produces witnesses and use intermediate implications to align the properties of those witnesses with the goal. |
| 154 | Chaining through alternative arguments | Match a goal argument to the conclusion of a rule. Try the companion argument as an intermediate term and verify the whole chain. |
| 155 | Chaining with equation instances | Instantiate conditional equations where they can connect known facts to a goal, then replay each substitution. |
| 156 | Lifting paired conclusions into larger terms | Find useful argument pairs in rule outputs and test whether another rule carries those pairs into the larger terms of the goal. |
| 157 | Chaining under a shared abstraction | Abstract the same predicate throughout a rule and chain local implications to prove its required instances. |
| 158 | Abstracting premises with a conclusion | Include a dependent premise in the predicate abstracted from a conclusion. Use the resulting conditional statement at varying inputs. |
| 159 | Choosing a test from related implications | Compare implications that yield the desired result. Use their complementary conditions to specialise an available case rule. |
| 160 | Conditional closure inside residual premises | Use an available condition to derive an implication inside a remaining premise. Apply that implication when its local input is known. |
| 161 | Intersecting witness abstractions | Compare witness requirements in opposite directions and select a common relation that can satisfy both. |
| 162 | Consequences of terms built from witnesses | Open an existence statement, derive properties of terms built from its witness and test these terms against the requested properties. |
| 163 | Witnesses from conditional decompositions | Use an available equation to decompose a required argument. Try a component of that decomposition as the missing witness. |
| 164 | Independent component scopes | Prove each component of a conjunction in its own scope. Reuse available components directly and combine the proofs once every component is established. |

Run `python3 -B tests/search_examples20.py` to check each method directly. Run `python3 -B tests/search_automatic20.py` to let the engine choose its own methods on the same examples. The test renames the symbols, checks that search receives the same anonymous input, and then removes a needed premise or rule as a control. A timeout leaves the goal open. The editor reads strategy records from v13 through v20.

Version 21 adds 23 general proof strategies, bringing the catalogue to 187. They include ways to infer predicates from a goal, work in local scopes and justify changes of terms using the available equations. The engine chooses its own methods. It sees the symbols in anonymous form, with their arities preserved.

An upgrade changes the procedures used to find proofs. Training would use earlier experience to guide decisions about later searches. The engine receives the current problem and the evidence in scope. Stored proof histories and strategy records supply no search instructions.

| Number | Name | What the search tries |
| --- | --- | --- |
| 165 | Rewriting within a predicate abstraction | Infer a predicate from the desired equation and rewrite each instance with the evidence available there. |
| 166 | Local responses under predicate abstraction | Abstract a local implication and prove the input it needs inside its own scope. |
| 167 | A common conclusion across branches | Prove one conclusion in each branch, allowing the branches to supply different witnesses. |
| 168 | Closing a scope by incompatible equations | Match equations against an exclusion rule and use the resulting contradiction only within the current argument. |
| 169 | Recovering inputs by conditional rewriting | Recover an input missing from a conclusion by rewriting a conditional equality and checking the resulting premises. |
| 170 | Transporting conditions on shared witnesses | Keep the witness supplied by a rule while deriving new conditions for that same witness. |
| 171 | Completing a scope by operator matching | Match the inputs of an available rule against a local goal and apply the implication it returns. |
| 172 | Retaining constraints in a predicate argument | Try the whole conclusion first. Inside nested implications, combine a local condition with the desired predicate. To supply a missing fact, try a rule whose remaining premises follow by repeating their own assumptions after substitution. Prove each premise and close the subarguments in reverse order. |
| 173 | Pairing rewrites across shared contexts | Pair an equality from a witness with a conditional rewrite through a common surrounding operation. |
| 174 | Meeting by reductions on both sides | Rewrite both sides of an equation to a common term and join the two justified paths. |
| 175 | Backward matching through an intermediate equality | Find an input omitted by an equality rule by matching its premise with an available intermediate term. |
| 176 | Nested alternatives under a shared conclusion | Apply a second case split inside a branch while keeping the same conclusion in every case. |
| 177 | Sharing an operator across local obligations | Use one supplied operator in several local arguments and verify the conditions for each use. |
| 178 | Activating a universally supplied definition | Specialise a universal assertion, expand a defined conclusion and supply the premise of the resulting rule. |
| 179 | Matching rules through an intermediate scope | Match a complete local implication produced by one rule against the quantified premise of another. |
| 180 | Conversion under successive binders | Open successive scopes and use a defining equation where its actual arguments are available. |
| 181 | Joining arguments modulo proved equations | Use a proved equation to align two argument positions that must receive the same input. |
| 182 | Case analysis on a fresh witness | Open a witnessed assertion and use the alternatives supplied for its fresh witness to prove the requested cases. |
| 183 | Strengthening by a quantified prerequisite | Use a quantified premise of a local rule as a stronger predicate and recover the original goal from it. |
| 184 | Feeding derived equations into conditional rules | Use an equation obtained in the current argument as a premise of a rule that supplies a further rewrite. |
| 185 | Applying a rule through a definition | Unfold a definition to recover a predicate argument, then verify each condition of a rule about that argument. |
| 186 | Identifying witnesses by equality | Open a witnessed assertion, identify the witness by an equation and substitute it into the required property. |
| 187 | Discharging conditions of a matched rule | Match the goal to a rule and prove each required implication under its own assumptions. |

Run `python3 -B tests/search_examples21.py` to exercise the new methods directly and check their proposals in the anonymous and original vocabularies. Run `python3 -B tests/search_automatic21.py` to let the search choose methods for the same examples. The latter test consistently renames the symbols and compares the anonymous inputs. Each test includes a control with a missing premise or rule. Failure within the time limit leaves derivability open. The editor reads strategy records from v13 through v21.

Version 22 adds 35 general proof strategies, bringing the catalogue to 222. The engine chooses its own methods from the goal, local assumptions, axioms, definitions and available established results. It sees anonymous symbols with their arities preserved. The checker replays each proposed proof in the original context.

An upgrade changes the procedures for finding proofs. Training would use earlier experience to guide subsequent searches. Stored proof histories and strategy records supply no search instructions.

| Number | Name | What the search tries |
| --- | --- | --- |
| 188 | Joining evidence from projected rules | Extract rules from compound conclusions and apply each using evidence supplied by the other conclusions. |
| 189 | Completing a witness with local conditions | Open a witness that meets part of the goal and prove its remaining conditions in the same scope. |
| 190 | Filling witness conditions by cases | Use an existing witness to obtain alternatives that supply either its missing conditions or a complete replacement. |
| 191 | Instantiating local rules under an abstraction | Form a predicate with the requested witnesses and specialise local rules within each argument that the predicate requires. |
| 192 | Splitting a guard in an abstract premise | Find a case split that supplies a missing premise while proving an argument of a rule for predicates. |
| 193 | Alternatives under a definition | Open a defined alternative, derive the target in each branch and use the definition to close each argument. |
| 194 | Interchanging arguments to supply a shared input | Combine inputs from two expressions to propose a shared term, then prove every premise in which it occurs. |
| 195 | Linking fresh witnesses through a guarded rule | Carry a witness into a new condition by proving its equation inside a larger expression and checking the rule that removes that expression. |
| 196 | Composing contexts on a shared argument | Fit a term obtained from a premise into an expression from the goal, keeping its other arguments fixed. |
| 197 | Closing alternatives by incompatibility | Close a branch using a contradiction derived from its local evidence and an available exclusion rule. |
| 198 | Reusing contexts of fresh witnesses | Use the expression supplied with a fresh witness to suggest related expressions and prove each required comparison. |
| 199 | Case analysis on an unmet premise | Find a rule with one missing premise, then look for an available choice that supplies it in one branch. |
| 200 | Reusing intermediate conclusions across conjuncts | Prove a shared conclusion once and make it available inside each subsequent argument that needs it. |
| 201 | Redistributing arguments across a relation | Follow a rule that moves an input from one side of a relation to the other and check the required direction. |
| 202 | Parallel rewriting in a predicate instance | Use several instances of one equation to put the arguments of a predicate into a form covered by an available rule. |
| 203 | Recovering rule inputs from local equations | Recover a missing input by matching a term in a premise to one side of an equation from a local definition. |
| 204 | Inferring witness images from conclusions | Match a witness statement to the goal to infer a replacement term and prove the required equality using its definition. |
| 205 | Supplying inputs from a second presentation | Match a term in the goal to one output of a rule and use the other outputs to justify an application in a different form. |
| 206 | Obtaining a witness for part of an expansion | Expand an expression and use a witness for one component to satisfy a condition on the whole expression. |
| 207 | Refuting a ground instance by substitution | Use an equation to express a proposed instance in a form ruled out by the available evidence. |
| 208 | Conditional tests as predicate arguments | Use an implication from a variable test to the goal as a predicate argument, then exploit an available decision of the test. |
| 209 | Joining witnesses to local implications | Supply a missing input to a local implication using an available witness, then identify the resulting output by an equation. |
| 210 | Resolving alternatives through local implications | Use the local assumptions of a requested implication to apply rules supplied separately by each alternative. |
| 211 | Deciding a condition on a fresh output | Find a choice concerning a fresh output and show how each case supplies one of the requested alternatives. |
| 212 | Recasting a predicate on equivalent arguments | Open a defined predicate, prove it at an equal argument and use the definition again at the requested argument. |
| 213 | Joining inputs across a conditional conclusion | Match the inputs of a rule together with the inputs of the implication it returns, then apply the two in order. |
| 214 | Varying contexts along shared arguments | Vary one argument in a compound expression that supports a premise and keep the other arguments fixed. |
| 215 | Joining facts across images of a local equality | Apply an operation to both sides of a local equality and link the resulting expressions to the goal through conditional equations. |
| 216 | Choosing alternatives by rewriting an image | Choose an alternative in each case by substituting a possible value of a term occurring in an available assertion. |
| 217 | Comparing certificates using fresh witnesses | Prove a requested equation using a witness that supplies a second instance of an assertion with a unique input. |
| 218 | Choosing witnesses under an intermediate condition | Use a case distinction about an intermediate witness to choose how to construct the requested witness. |
| 219 | Opening successive witnesses after substitution | Use an equation supplied with one witness to transform a premise and obtain a second witness. |
| 220 | Expanding an input before matching a conclusion | Use an available equation to express an input in a form that matches a rule, then recover the remaining arguments from its premises. |
| 221 | Closing relations over active subterms | Limit a sequence of rule applications to expressions built from the active terms, retaining auxiliary relations needed for the goal. |
| 222 | Reversing a supported equation before reduction | Expand one side of the requested equation using an applicable rule in reverse and seek a reduction of the new expression. |

Run `python3 -B tests/search_examples22.py` to exercise the new methods directly and check their proposals in the anonymous and original vocabularies. Run `python3 -B tests/search_automatic22.py` to let the search choose methods for the same examples. The latter test consistently renames the symbols and compares the anonymous inputs. Each test includes a control with a missing premise or rule. Failure within the time limit leaves derivability open. The editor reads strategy records from v13 through v22.

### Anna v3

**223 · [Joining premises in local scopes](public/strategies/index.html#local-premise-joins)** (`local-premise-joins`)

Anna bounds the forward search for compatible combinations of local facts. She matches operators and partial applications by their structure and joins matches only when they agree on shared inputs. Working backward, she can follow a rule whose conclusion is itself a rule. When seeking a contradiction, she considers such rules introducing up to two additional declared symbols. Grouping brackets do not count towards this limit. She reuses established premises and opens fresh subarguments for missing obligations, keeping the assumptions of each case separate. The checker replays the proposed deductions in their original scopes.

**Deferred Rule Expansion** is part of strategy 223. Repeatedly applying rules that yield further rules can fill the local table before a subargument adds its assumptions. Anna first prioritises the current goals, local rules and direct consequences of given premises. She reserves half of the remaining time and attempts for a wider search. If she needs that second pass, she clears the records of exhausted branches and tries again with the deferred rules. Both passes share the same overall limits.

**Immediate refutation** is a refinement of strategy 223 shared by Leo, Anna, Cole, Lisa, Jake and Iris. If a rule yields a negation and all its premises are already available in the current scope, the first pass keeps it even when a premise is an equality. The engine reuses the existing proof of that equality or the local assumption that supplied it. The resulting contradiction stays within the scope of those premises.

**Predicate inputs under a binder.** When seeking a contradiction, strategy 223 can use the free predicate `P` in `D(∀x P(x))` to specialise a rule that expects a unary predicate. It tries explicit inputs first and considers only operators of the required arity. Parameters and witnesses bound inside the argument stay local. Jake gives this strategy an early turn on his shortlist when the goal contains such an argument. Each premise still needs a proof in its own scope.

**Matching quantified conclusions within strategy 223** draws on the ideas of [matching quantified outputs](public/strategies/index.html#s61) and [abstraction of a nested conclusion](public/strategies/index.html#s140). Before opening a quantified goal as a subargument, Anna compares the entire statement with conclusions of available rules. Aligning the bound inputs can determine which argument of a partially applied formulator stays open. Anna first tries matches with more premises already established, then those with fewer premises left to prove. She must establish every remaining premise in the enclosing scope. If these matches fail, she opens the usual subargument.

**Rewriting a whole implication** combines strategy 223 with equality substitution. To prove `P(a) ⇒ Q(a)`, Anna first looks for a rule that gives the implication directly. Given `a = b`, she can also look for `P(b) ⇒ Q(b)` before assuming `P(a)`. She checks whether any rewrite is already available before searching for a proof of a rewritten goal. This works with or without bound inputs and also applies to negation. Anna must justify every premise and the substitution itself. If the whole statement remains unproved, she can still open the usual subargument.

### Anna v4

These strategies use the anonymous terms, rules and definitions in the current scope. The editor replays the proposed deductions with the original names. Milo can rank the eligible strategies. The search keeps at least 60% of the time remaining after nearby results for the complete agenda, subject to the cost of finishing the current operation.

- **224 · [Specialising derived rules](public/strategies/index.html#s224)**. A group of premises can determine a predicate argument. Anna derives the missing instance, keeps the steps that established the rule and applies that rule to the current goal.
- **225 · [Structured premises under alternatives](public/strategies/index.html#s225)**. Anna matches whole quantified conclusions. Each alternative must supply the goal or lead to a contradiction. Proof by double negation requires an available elimination rule.
- **226 · [Transport through local equations](public/strategies/index.html#s226)**. Anna unpacks grouped hypotheses and composes substitutions inside the scope where the equations hold. She can use equality of two expressions as a predicate argument.
- **227 · [Strengthening an induction predicate](public/strategies/index.html#s227)**. Anna looks for a stronger predicate with a rule that recovers the desired property. Another option is to guard a conclusion by equality to a compound term. Both require a suitable induction rule in scope and proofs of its instantiated premises.

### Inferring terms and unfolding evidence

Leo, Anna, Cole, Lisa, Jake and Iris can try these strategies on anonymous statements in scope. They record the strategy that produced the proof, and the editor checks the deductions with the original names.

- **228 · [Inferring intermediate terms](public/strategies/index.html#s228)**. A rule may require an input that its conclusion leaves undetermined. Match the known parts of a quantified premise against the conclusions of available rules. Use the match to infer the input, then check the entire premise and each remaining obligation. An existential conclusion can provide a fresh witness inside the argument that needs it.
- **229 · [Unfolding definitions during forward search](public/strategies/index.html#s229)**. A fact can match a premise after expanding a defined operation in the fact or one of its arguments. Keep the equality steps that justify the expansion. Follow matching rules, including implications obtained by specialising a rule, only when their conditions are available. Revisit earlier facts as new conditions become available.
- **230 · [Lifting predicate arguments](public/strategies/index.html#s230)**. Match a premise to determine the ordinary inputs of a rule with a predicate parameter. Build a predicate from the goal. Its body can carry the matched premise as an extra conclusion. When the goal omits an argument, an equality condition can restrict the predicate to the required value. Each instantiated premise has to be proved in its own scope. Jake tries predicate lifting early on indexed evidence when a local predicate and an omitted argument suggest it. In a large context, these engines can first try rules using only the vocabulary of the goal and its immediate definitions. The search reserves time for the full context in case a needed rule mentions another symbol.
- **231 · [Inferring witnesses from shared conditions](public/strategies/index.html#s231)**. Several requirements on a single witness can suggest a term that satisfies them. Matching the requirements helps bind unknown inputs in quantified premises. The engine must then derive every requirement for the same term. It introduces a fresh name for the term and transfers the results by equality.
- **232 · [Closing relations under local assumptions](public/strategies/index.html#s232)**. Start each subargument with the outer evidence and its own assumptions. Follow applicable rules on the active terms, keeping each deduction in its scope. Discharge the assumptions before using the resulting implication elsewhere. Matching either side of an equation can suggest another argument to try. A transfer requires a proved equation and a derivation of the fact being transferred.
- **233 · [Unfolding terms for schematic rules](public/strategies/index.html#s233)**. Unfold a defined term in an equality to match a rule with a predicate parameter, or unfold defined hypotheses to expose local rules. A fact from one hypothesis can satisfy a premise of a rule from another. When the proof unpacks the same definition several times, try proving a local lemma for arbitrary inputs and applying it at each use. A visible theorem can turn the defining equality into the needed implication. Keep the shorter proof only after replay checks every condition.

[Strategy 136](public/strategies/index.html#s136) can use an existence statement obtained by applying a rule to known facts. Once the witness has a local name, another rule may suggest a term built from it, even if the operation never occurs in the goal. The engine must prove each fact involving that term and retain the applications that supplied it.

[Strategy 221](public/strategies/index.html#s221) first tries the terms in the current argument. When that fails, it can also try terms appearing alongside them in a relation supplied by a rule. A match suggests an expression to try. The search still needs to establish the relation and any conditions required to use it.

Run `python3 -B tests/search_saturation.py` to check these methods under renaming, replay their proposals and test cases with missing or incompatible evidence.

### Proof strategy records

**Proof → Proof strategies…** lists the successful automatic searches associated with the current proofs. Choose a method to filter the list, expand a tree to see how it was combined with other methods, or select a proof to visit it. Each optional record in the existing `// @proofs v1` header stores the proof unit, engine version, primary strategy, application count and depth sum. New records store `searchMillis` for the successful attempt on that goal, including any advisory ranking. This excludes startup, inherited context preparation, waiting for other searches and the later written-proof check. A parallel result keeps the search time of the worker that found the accepted proposal. A failed replay followed by a fresh search uses the fresh result. Up to three suggested strategy combinations are stored in `milo` when available. Where the planner records nested calls, it also saves a tree of the successful search before simplification. It discards abandoned branches. The final counts use the selected, simplified proof. A single label can mean that finer observations were unavailable. Search controls such as pruning need no proof line.

The editor checks each record against the current manuscript before displaying it. An edit to a proof or its dependencies can invalidate it. Older files and manual proofs can lack this information. The checker and the search engines ignore the manuscript’s individual records. Recomputing an automatic proof begins from the current goal and available evidence.

Run `python3 -B tools/build_editor.py` after changing the interactive controls. Use `python3 -B tools/build_search_editor.py /tmp/ADA_Editor_Iris.html` with an unused output path for a self-contained copy. The standalone editor embeds the guide. Keep the catalogue, display labels in `tools/editor_strategies.js` and engine labels in sync. Give new methods stable numbers and explain them using schematic examples.

The Python tests in `tests/search_revisiting.py`, `tests/search_constants.py` and `tests/search_composition.py` exercise scope, renaming, premises, combinations and attribution. Run each with `python3 -B`. Additional checks in `tests/search_joint.py`, `tests/search_chaining.py` and `tests/search_scopes.py` exercise the new methods on schematic examples. The anonymity and separation tests are in `tests/search_opacity.py` and `tests/search_separation.py`. The browser test `tests/editor-strategies.js` exercises single and batch insertion, downloading and reopening, stale and damaged metadata, filtering and explicitly guided proofs.

With automatic checking on, ADA checks each complete proof sentence as you type, including a proof that comes before another theorem. **QED** closes the proof. Until then the theorem remains open and assumptions inside the proof stay private.

Typing **Then** or **Prove** requests a search for the new step. ADA can read earlier declarations and verify earlier deductions to establish the context. It replays checked steps for unchanged requests in the current session. It leaves unrelated search requests alone. Use **Recheck all** to check the whole manuscript and run its search commands with the selected **Proof search time**.

The editor uses the core ADA rules and the theories you import. Ordinary logic notation and Basic Logic remain available. If an old document explicitly requires the retired Boolean add-on, opening or importing it displays a warning and leaves its source unchanged.

**Prove** can ask the interactive search engine to find a derivation. The editor runs the proposed steps through ADA again in the original scope. A search result must supply checked deductions. Use **Insert proof steps** to keep the written derivation in the manuscript. A citation that points to an already proved assertion needs no search.

When the engines compare the vocabulary of two expressions, they look inside groups and respect the scope of bound names. Grouping brackets neither consume a symbol allowance nor establish a shared name. All engines retain the groups when matching the structure of a term. For example, `B[P[a]]` and `B[[P[a]]]` have the same vocabulary and different structures.

For an ordinary **Prove** request, the solver assigns anonymous symbols in first-occurrence order, preserving arity and binding. It receives the current goal, visible evidence and checked definitions. It discards theory titles, line numbers, formulator spellings, definition roles and strategy tags. The adapter restores the original vocabulary for independent replay. An author can request **by using** or **Similarly** explicitly. Those commands follow a separate path. A previous proof can be inspected in the expression viewer with search off. The automatic search cannot retrieve that proof as a proposed solution.

All theories share the same methods. Search matches conclusions against goals, derives consequences from known premises, opens subproofs, tries local witnesses, substitutes equals and applies definitions in justified directions. For a higher-order rule it instantiates the matching conclusion and asks ADA which premises remain. This can use an induction principle supplied by the theory without identifying it as induction. The final fallback uses ordinary kernel rule application with definition strategies disabled.

To measure discovery, start with statements alone. Record the time limit and whether you used a batch or individual searches. Count confirmed proofs separately from conditional proofs, naming introductions and replays of existing proofs.

**Theory → Complexity** reads the open manuscript, including unsaved edits, with the selected kernel. The header measures the local argument. The theory total excludes inherited proofs. Depth includes the proof itself and the depths of local theorems it uses, counted once per use. Choose **Proof**, **Depth**, **Substantiality** or **Statement** to sort the chart. **Go to source** returns to the selected declaration.

**View → Complexity and depth** adds margin scores to Source, Notebook and explicit [ADA]. **C** is proof complexity for proved items and statement complexity for axioms, axiom-definitions and formulator declarations. Sections and subsections show the sum of statement and proof complexities. **D** is local proof depth. A dash marks a missing or inapplicable score. Hover over a pair for the full values.

The **Theory → Complexity** chart has four sliders for **Observation**, **Lemma**, **Proposition** and **Theorem**. Choose **Proof complexity**, **Depth** or **Substantiality**. Adjust the bands or enter the three inclusive minimum scores. Scores are exact in hundredths for complexity and depth, ten-thousandths for substantiality. Tied scores share a label. The coloured bars preview the choice until **Confirm labels**. Closing discards the preview. **View → Classify theorems…** also offers the three thresholds.

The `depthClasses` section of the `.ada` display header stores the metric, thresholds, canonical statement numbers, assigned classes and a source signature. Older depth-only choices still work. Inheriting theories use the saved labels. The measurement reader records the source of implicit premises as well as explicit references.

Editing prose or adding a blank line preserves scores and confirmations when the formal commands and their references still match. A written **by citation** step without a saved replay can be measured when the kernel accepts the restatement from the available premises. Measuring never grants a confirmation.

In Notebook, hover over a paragraph or place the caret in it to see **+** and the trash icon in the left margin. The trash icon deletes that manuscript line. If the line includes hidden proof text, the editor warns you first. For a separate hidden proof you can keep it or delete it with the statement. Use **Undo** or **⌘Z** (**Ctrl+Z** on Windows and Linux) to restore the deletion in one step.

Notebook, Source, the wiki, PDF and LaTeX keep the statements and omit observation proofs and deductions that use observations. If every deduction in a completed proof uses an observation, the entire proof disappears, including the **Proof** heading and **QED**. **View → Show omitted proof steps** temporarily reveals the full proofs in Notebook and Source. The switch leaves print output unchanged. [ADA], the checked manuscript, the downloaded `.ada` file and Python replay retain every step.

Theorem-definitions appear as **Definition** with their proofs intact and are excluded from the four groups. The source commands stay unchanged. Moving the cursor onto a heading reveals its editable command. Numbered references follow the display labels.

**Improve proof** in the chart or **Proof → Improve proof** at the cursor compares verified alternatives by proof complexity. Each available engine gets the selected time and badge restrictions. The editor replays the written candidates and offers the smallest strict improvement for review. **Use improved proof** checks the edit in its manuscript before applying it in a single undoable operation. A tie leaves the original in place. Naming introductions and shared or detached proof blocks are outside the automatic replacement workflow.

Choose **Proof → Revise all proofs…** or **Revise all proofs…** in the editor’s complexity chart. Select **Substantiality** (the default) or **Proof complexity**, then **Start revision**. Ada considers verified local proofs in manuscript order, skipping shared or detached proofs, naming introductions and proofs she cannot verify or measure. Each available engine gets the current search time per proof and follows your badge settings. Ada selects the lowest verified score found for each proof and keeps the original on a tie. In Substantiality mode, each selected revision updates the depth used to compare later proofs.

Expand a result to compare the original and proposed proofs. **Cancel** leaves the manuscript unchanged. **Apply revisions** checks all selected replacements together before applying them. One **Undo** restores the originals.

**Proof → Find a shorter proof** compares the proof at the cursor. **Find shorter proofs for all** compares eligible completed proofs in the manuscript. Each available engine gets the selected search time per theorem and follows the required badge. Parallel searches limit concurrency. The editor checks the written candidates, keeps the original on ties and offers the shortest improvements for review. It checks the combined edit before applying it as one undoable change. The visualizer totals count each newly inserted or shortened proof once and sum only the deductions in the selected proofs. During comparison, **Steps saved** shows the cumulative difference between the original and selected deduction counts.

**Compute all proofs** works through missing proofs in manuscript order and preserves written proofs and conjectures. **Proof search time** sets one limit of up to **10 hours** for the entire run, including search, insertion and checking of local proofs. The first minute has one-second steps. Longer settings follow an exponential scale rounded to convenient durations. **Find proof** gives the selected theorem the full slider setting. The same limit applies to **Create a theorem** and to each search requested by a written step when you choose **Confirm**, **Check edit** or **Recheck all**. Changing the time during an individual search restarts it. Searches started automatically as you type use at most 10 minutes. Adjusting the slider during a batch changes its total allowance, including time already spent. Zero stops the search. The countdown starts after inherited theories are ready. One worker always tries the earliest remaining goal without a separate per-proof timeout. It proceeds after a proof has been found or the engine has exhausted its search. A difficult goal can use the whole remaining batch time.

Set **Parallel searches** in **Proof** or on the dial inside the visualizer. In a batch, a second dial controls **On the same proof**. Drag a dial up or down, tap its arc, use the plus and minus buttons or focus it and press the arrow keys. The dials and sliders stay in sync. The editor remembers 1–8 searches on this device and starts at 1. You can increase or decrease it during a batch. Workers assigned to search ahead use a bounded share of the remaining time. Decreasing the count cancels surplus work and returns interrupted goals to the queue. The main search keeps running. Each active parallel search has its own labelled stream of expressions. The visualizer flashes on discovery, including a conditional proposal. Several close discoveries can share one sustained glow.

Click Ada to open the visualizer. Each active stream shows its own search time in seconds beside **Skip**. The timer pauses while waiting for teammates and resets for a new proof or a change of engine. Each stream scrolls complete expressions, including long ones. Between expressions it shows its current activity, such as preparing the context, searching, waiting for teammates or checking a proposed proof. Click the engine name to restart that stream on the same goal with another engine and the remaining time. The browser remembers the choice under **Engines by stream**. **Skip** ends the current attempt on that stream. If teammates are working on the same goal, they continue with any shared deductions. Otherwise the skipped theorem remains open for another run and the batch moves on. Skipping the last stream in **Find proof** ends that request. Click outside the visualizer or press Escape to dismiss it while work continues.

With two or more parallel searches, **Find proof** assigns workers to the same theorem. Under **Engines by stream**, set stream 1 to Anna and stream 2 to Cole, for example. **Default** follows the main engine selector. A team with different engines first gives each stream a brief attempt at the whole goal, up to 20% of the remaining time and at most two seconds. If a complete proof arrives, the editor replays it before accepting it. Iris v2 and Tess v1 each work on the whole goal independently, even when another stream finds a partial proof. The other workers can split a conjunction, work on separate premises of a rule, or investigate subgoals under the same local assumptions. At the end of a short round they exchange proposed deductions. Each recipient checks the steps in its own scope before using them. A worker can combine these steps with a final rule application or continue searching with the established facts. If no useful split is found, workers can try different strategy orders. The editor replays a complete solution in the original proof context. Certificates count contributing searches when multiple workers supplied steps. The time recorded is elapsed search time across the rounds. The results of intermediate searches stay in memory for that request.

For **Compute all proofs**, set **On the same proof** between 1 and the total. This includes the lead search. With four slots and two on the same proof, two workers cooperate on the current theorem and up to two search later theorems. With one on the current theorem (the default), all other slots can search ahead. Set both sliders to the same number to concentrate on each proof in order. Both sliders work during the batch and remember their values on this device. A search already in progress keeps its engine if its display row moves. The next new task uses the engine assigned to that row. Each stream displays its active engine. The proof certificate credits the engine that finished the proof and counts workers whose deductions contributed. Lowering the total also lowers the second setting if needed. Raising the current proof's allocation from one restarts the solo search with the time left. Resizing an active team retains the subproofs already shared. More workers use additional browser memory and may take longer on short proofs.

**Find proof** and **Compute all proofs** give all seven engines the same premises on every stream. They can use all confirmed results in scope, including inherited results. They can also use the statements of earlier open theorems, lemmas, propositions and corollaries in the current theory. This includes results outside the queue, even if a written proof failed. The target, later claims, conjectures and unproved naming declarations are excluded.

The editor tries the proposed deductions using confirmed evidence alone. When the proof needs an unconfirmed theorem, the editor inserts the written paragraph and its search certificate with an amber **Pending** button. It tracks both explicit citations and premises used implicitly. An unrelated gap leaves an independent proof eligible for immediate confirmation. A pending paragraph supplies no verified evidence for checking or publication.

Workers searching ahead prove any intervening automatic definitions privately so later steps use the same fixed symbols as the main worker. A failed declaration blocks the proposal. The editor keeps each proposal pending until the main worker can replay it in order. If replay fails, the main worker can search again.

If time runs out or you choose **Stop**, the pending paragraphs stay in the manuscript. Saving and reopening the .ada file retains their status and certificates. With **Check after search** on, using **Find proof** on an earlier gap also checks the pending paragraphs that follow it. A handwritten proof can release them through **Auto recheck**. To check a pending proof yourself, click **Pending**. A missing premise keeps it pending, even if an independent proof has been confirmed.

The editor inserts each generated proof as an editable paragraph, even if **Insert proof steps** is off. With **Check after search** off, a new independent proof shows **Confirm**. A proof that uses an unchecked result shows **Pending**. Confirming the prerequisite also rechecks the waiting paragraphs. The progress bar shows how many statements have been processed and how many proofs have been inserted. **Proof output** lists the current proof statuses in manuscript order. Select a statement to jump to it, or expand **Checked steps** to inspect a proof verified during the run. **Undo** removes all the proofs inserted by that run in one step.

Choose **Proof → Delete proofs…** and tick the types of proofs to **keep**. Each checkbox represents an exact badge, so **S1I0A** and **S2I1A** are separate choices. The dialog also lists proofs without a badge and unassessed proofs when present. All boxes start ticked. Choose **A** to keep proofs generated by Ada, **S** for saturated proofs or **I0 or I1** for proofs that pass on arguments in their original order without repetition. The last two choices also keep unassessed proofs. You can then adjust individual boxes. **Keep all** restores every tick. **Keep none** clears them all.

Review the counts before confirming. The editor removes proofs in the unticked groups, including folded proofs and headings inside them. It preserves theory headings, statements and inherited theories. If removing a proof would also remove its statement, the editor keeps that command and reports the skipped count. **Undo** restores the whole batch in one step.

For an unhinted inference outside the simultaneous pass described below, the editor tries a direct derivation from the local premises and a derivation that can use earlier results. Both share the chosen time limit. The solver also tries to remove unused applications and lift deductions to shallower subproofs, replaying each proposed edit. It prefers fewer scored deductions, then a smaller sum of their Fitch depths, then the direct proof. An application in the first assumption block or at the outer level counts at depth 1. Each further nested block adds 1. Restatements and subproof closures add no deductions. The score beside a newly computed proof shows both measures. Hover over it for the candidate scores. The search is bounded and can miss a shorter proof.

The editor also records the lowest depth sum found among the same candidates. When it differs from the chosen proof, hovering over the score shows the alternative and the selected strategy. Specialising a conditional rule can keep the missing premise in the resulting implication. The interactive replay records that choice explicitly so an ordinary full application still requires all premises.

When extending search, keep mathematical constructions and theorem-specific examples in theories and tests. Review the algorithm for branches that identify a theorem by its structure even after a complete renaming. A spelling test alone cannot catch a hard-coded sequence of intermediate claims. Each proposed rule and substitution should be traceable to syntax, available evidence or a general operation of the proof calculus.

**Update**, **Publish** and the public reader run with a zero search budget. They can match an explicit rule application to its premises. They cannot look for a chain of intermediate results to fill a gap. The publisher also produces Python replay files from the checked steps.

The common search agenda is in `src/search/ada_search.py`. The local and structured planners are in `src/search/ada_anna.py`. The seven policies enter through `ada_search.py`, `ada_anna.py`, `ada_cole.py`, `ada_lisa.py`, `ada_jake.py`, `ada_iris.py` and `ada_tess.py`. Jake and Iris share the saturation checks in `ada_saturation.py`. For changes to the Python search modules, run `python3 -B tools/build_search.py`. This refreshes only the interactive editor. The optional `bash deploy.sh --check` command validates the embedded search modules and their worker bindings. If an intact module is older than its source, the script runs the search builder in the temporary release copy and checks the result again. Missing or damaged modules still require a full editor rebuild. The reader, publication checker, inheritance contexts and Python archive keys do not depend on this digest.

The interactive adapter in `tools/result_context.py` chooses which checked results to try first. The standalone v133 source supplies the common verification runtime. Keep it stable for search-only work. The hosted editor loads the separate solver inside a positive search deadline. The publication workers never import the solver. The publication build produces separate workers for v53, v54, v55, v57, v58, v59 and v60. The browser loads only the one selected for the check. The v53 checker retains its historical identifier. Each newer identifier covers the manuscript reader and its full publication worker, including the kernel and Python exporter. ADA then verifies inherited proofs on demand when it needs a matching context.

Run `python3 -B tests/search_opacity.py` to check renaming, metadata isolation, the separation of explicit directions and the absence of embedded formula tables. Run `python3 -B tests/search_separation.py` for release isolation, zero-budget verification, rejection of invalid suggestions and replay. The files `tests/posets_search.py` and `tests/peano_search.py` check rule application with both complete and deliberately incomplete premises.

### Deductions with replacements in v60

Select **Proof → Proof kernel → v60**. A replacement identifies a formulator declared in the premises of an inference. Write a distinct name for each argument in brackets, followed by the formulator applied to those names in order. Put `%` between this expression and the bracketed formula to substitute. When the formulator takes no arguments, write `[u]%[a]`. To supply several replacements, bracket each one and concatenate them. They take effect simultaneously.

```text
Theory 1 (Replacements).
Formulators 1.1. a, b, c, R(,,,), P().
Axiom 1.2. [F[][][]]:[F[a][b][c]].
Theorem 1.3. R(a,b,b,c).
Deduce by Axiom 1.2 with [x][y][z][F[x][y][z]]%[R[x][y][y][z]]: R(a,b,b,c). QED.
Axiom 1.4. [u][G[]]:[G[u]].
Theorem 1.5. P(a).
Deduce by Axiom 1.4 with [[t][G[t]]%[P[t]]][[u]%[a]]: P(a). QED.
```

In Python, `A.deduce(rule, replacements)` and `A.deduce(replacements, rule)` have the same effect. You can also pass each replacement separately in any order. To apply several inferences at once, use `A.deduce(ada.use(first, text1), ada.use(second, text2), ada.cite(fact))`. Each selection uses the context at the start of the step. To apply a rule without replacements, use `A.deduce(ada.use(rule))`. The existing `A.rewrite` interface continues to take positional inputs.

The kernel checks the replacement against the declared name, its number of arguments and the scope of each occurrence. It rejects repeated targets and uses the ordinary v60 specialisation checks. A replacement is an instruction supplied separately from the inference. It cannot be assumed as a fact. The form `[]…[]%[]` is reserved for this purpose. The symbols `↦` and `;` remain available in ordinary theories.

Run `python3 -B tests/deduce_kernel_v60.py` and `python3 -B tests/editor_deductions_v60.py` to check the kernel, editor, publication checker and Python replay.

### Simultaneous search with kernel v60

Choose **Tess v1** in the engine selector or under **Proof → Engines by stream**. Tess searches for short sequences of simultaneous rewrites. Leo, Anna, Cole, Lisa, Jake and Iris retain their own search policies. A proof written with v60 simultaneous rewriting can be checked with any engine selected. The same verification also works with search disabled.

For example, suppose the context contains `P(a)` and the rules `P(x) → Q(x)`, `P(x) → R(x)` and `Q(x), R(x) → S(x)`. To prove `S(a)`, Tess works backwards from the final rule and considers the two required premises together. She can derive `Q(a)` and `R(a)` in one deduction. Both depend only on evidence already present. The next deduction may use them to obtain `S(a)`. The certificate records **Tess v1**, **Joint specialisation** and two deductions. The count of selected rules in the first deduction does not change its Fitch depth.

Tess indexes rules by the heads of their conclusions. She works backwards from all requested results and shares intermediate goals. Matching a goal can suggest a substitution, but each premise still needs evidence. A forward pass assigns each result to the earliest layer in which all its premises were available before the layer began. The search widens until it can satisfy the goals, then keeps the applications needed to justify them. A selection can retain particular conclusions of a rule. A final rewrite can include citations and restore the requested order and repetitions. A pure restatement still costs zero.

Tess can open nested arguments and can match an inference as a premise or conclusion. She tries connecting inputs drawn from terms in scope and can rename a local predicate to one of the same arity. When a rule requires an existence claim, Tess can open a subargument, give a witness a fresh name and prove its required properties. She combines independent applications inside the subargument only if the combined step passes the checker. She does not synthesise arbitrary higher-order substitutions. The depth, attempt and time limits can prevent a solution, and the search does not guarantee a shortest proof. Author hints and similarity follow the editor’s guided paths. Introduction by equality remains separate.

The editor replays a proposal against the original context before accepting it. Written v60 proofs preserve the simultaneous step through publication and Python export. The abbreviated proof format in the publication verifier receives equivalent full applications followed by a citation of the selected results. Each checker version includes the shared manuscript reader in its hash. Adding the `Deduce` command to that reader changes these hashes for every supported version, even though the earlier kernels are unchanged. Building the editor leaves existing publication certificates intact.

The following comparison uses a temporary control editor that emits Tess’s selected applications separately. Both runs use the same planner and kernel. The timing script checks generated proof text with search switched off. Omit `--engines tess` to run the historical engine selection against a saved earlier v60 editor.

```sh
python3 -B tests/search_simultaneous.py
python3 -B tests/search_rewrite_recipe.py
python3 -B tests/benchmark_rewrite_control.py public/editor/index.html separate.html
PYTHONHASHSEED=0 python3 -B tests/benchmark_simultaneous.py --baseline separate.html --engines tess --groups independent conditional dependent converging --out separate.json
```

### Timing saturated proof search

For large scopes Jake also tries a wider selection of statements. He ranks the overlap with the symbols in the goal and its definitions, giving more weight to less common symbols. He includes rules expressed in the vocabulary of the leading matches. This selection only affects planning. Every proposed derivation is replayed against the actual scope.

Jake’s local pass accepts the first proof that replays successfully. This can save time and occasionally produce a longer proof. Its smaller selection of rules affects the order of search only. The wider pass retains the shared catalogue and still requires saturation.

Run the following from the website directory to compare the original six engines on seven isolated goals.

```sh
PYTHONHASHSEED=0 python3 -B tests/benchmark_jake.py --repeats 3 --seconds 2 --pause .1
```

For a comparison with imports, supply one or more `--plan plan.json context.json` pairs from the local audit. Each pair selects the first ordinary theorem, keeps its preceding text and matching import context, and omits its proof. Add `--json new-results.json` to keep individual measurements. This benchmark rotates the engine order, requires uniform steps for all six engines and checks the generated text in a second document with search disabled. It compares total proposal times on trials solved and checked by every selected engine. Read the success counts alongside the times. The comparison measures each engine’s entire policy, so a difference cannot be attributed to saturation alone.

For a full comparison on Ordinals and Cardinals, use [the manuscript benchmark](tests/benchmark_iris.py) with trusted checking plans and matching import snapshots. Each trial uses the earlier evidence in scope and a fresh goal. Timeouts and failed checks are separate from successful searches. The **Compressed logical expressions** strategy is specific to Iris. The shared catalogue contains 233 strategy names. Iris v2 can use shared strategies on compressed expressions.

Run `python3 -B tests/search_jake.py` and `python3 -B tests/search_saturation.py` to check the structural matcher, fallback, declaration slots, specialisation inputs, intermediate steps and replay when switching engines.

## Rebuilding the editor and reader

Run `python3 -B tools/build_editor.py` to regenerate the hosted editor, reader, checker, Python publisher and bundled runtime from the same standalone release. Rebuild before deploying a new editor version. Run `python3 -B tools/check_editions.py path/to/file.ada` with PySide6 for an offline check. The reader and proof checker share a version based on their combined SHA-256 digest. A change to the ZIP layout can increment `archiveFormat` in `worker/python.mjs` without invalidating proof reports.

**Update** and **Publish** verify the manuscript and generate the Python download. Once the checker starts, a long local proof or Python export can finish even if it sends no progress messages for several minutes. You can still cancel a check. The Lab saves the report, attribution, counts and Python archive with the edition. Readers can download an existing compatible archive even when the proof checker version changes. A website upload leaves published editions, historical proof reports and ZIPs untouched.

Opening a manuscript reuses an authenticated snapshot or matches the inherited sources and their ordered ancestry against the Lab catalogue. On a match the editor reads public declarations only. Proof paragraphs stay out of the statement worker. Background saturation scans wait for a usable scope. Unrecognised or locally edited imports stay untrusted until an operation needs them. The editor then checks those sources before admitting any results.

Publication and Python export can retrieve the archived modules from the last matching public edition. The read-only Python import endpoint checks the complete chain, archive digest and replay syntax. The editor also compares the source of each item and the selected kernel. When a matching archive is unavailable, publication generates a relative replay. Its Python modules and README identify the published statements it takes as premises. An explicit standalone Python export from the editor can still prepare full modules on request. The Python bodies are data for the download and are never executed to establish evidence in the browser.

The hosted editor records completed strict derivations with their Python steps. The browser authenticates these records in IndexedDB with its local non-exportable key. Workspace saves also store matching receipts via `/api/drafts/:id/confirmations` (migration 0018). Only the owner can read or replace them. Each snapshot is bound to the draft revision, source hash, kernel and checker release. The server validates the receipt format, commands and replay syntax. The mathematical check runs in the editor. Remote records are scoped to the open draft and never imported into the general browser cache. The source file contains display status and optional abbreviated operations only. During publication the editor compares the reader's formal commands, vocabulary and explicit and implicit premises with the saved records. Reused conclusions enter the strict argument in manuscript order. Missing, changed and unsupported groups are checked with search off. Detached arguments crossing declarations use the full check. A failed prerequisite suspends its dependents and prevents publication. The original independent workers remain available for standalone theories and historical replays. For inherited theories, both abbreviation filling and final verification require the same complete import scope. If a scope is missing, partial or incompatible, publication stops without running any parent proof.

Run `python3 -B tests/browser.py --confirmations` to test saving, clearing browser storage and publishing with the local workspace server. Run `python3 -B tests/editor_statement_imports.py` to check opening and publishing a child theory with the inherited proof verifier disabled. Run `python3 -B tests/publication_confirmations.py` with PySide6 to exercise the incremental path and execute its generated Python modules. Run `python3 -B tests/publication_import_replay.py` for the seven kernel versions.

## Google sign-in

The optional Google Identity Services button appears on the Workspace sign-in page and in the editor. The server loads Google’s public verification keys before offering sign-in and checks the signed credential again on submission. New users select a public username. Existing usernames cannot be claimed by signing in with Google. Password sign-in remains independent. The Google client uses the public web client ID from `worker/google-client.json`, with an optional `GOOGLE_CLIENT_ID` runtime override. Leave the ID empty to disable the button. This flow requires no client secret.

Only configure a Web client for trusted origins. Google credentials are verified on the server and the account lookup uses a hash of the Google subject. The server also checks a short-lived, single-use challenge associated with the sign-in browser. The migration `0002_google.sql` is additive.

## Deploying an update

Use Terminal from the website folder. If another release is running, let it finish before starting a new upload.

### First rollout of structure badges

Run `bash deploy.sh --structure-badges` once before resuming ordinary uploads. This command tests the offline scanner, applies only `0014_structure_badges.sql`, deploys to Cloudflare Pages and scans the existing editions and workspace drafts. It does not push to GitHub. The command uses the installed Node.js and Python interpreters. Set `ADA_PYTHON` to override the Python path. No browser or additional Python packages are required.

The scan reads batches from D1, processes them locally and prints counts without titles or manuscript text. Only the structure columns change. The reader and editor use the same sentence and proof boundaries. Python runs the editor's structural checks with search disabled. It may take several minutes per large manuscript, particularly when processing embedded imports. No ZIPs are rebuilt. Concurrent edits supersede the earlier scan. The command can be repeated after an interruption and skips completed snapshots. An unreadable or unfinished deduction cannot earn a positive badge.

### Historical specialisation records

The structural metadata for an earlier revision can include a trailing `|1` or `|0` for the standard specialisation verdict. That verdict alone cannot determine the size of a replacement mapping or establish whether it is the identity.

For the 11 editions checked on 27 December 2026, `worker/standard-editions.json` binds each exact source digest to its independently replayed ZIP digest. A complete v57 publication report and a matching archive are required. To reproduce the manifest from the original trusted local bundle, run `python3 -BI tools/verify-standard-editions.py` in the website directory. This offline audit is separate from uploading.

### Ordinary uploads

```sh
bash deploy.sh
```

The script uploads the current website to Cloudflare Pages. Wrangler bundles the Worker during the upload. The script prints the production URL from the receipt, then syncs the same release to the managed `website/` directory of [ZurabJanelidze/ada](https://github.com/ZurabJanelidze/ada) on main. The catalogue and database contents stay unchanged.

Use `bash deploy.sh --check` separately for local release checks. Ordinary uploads skip the release audit, search rebuild, proof replay and archive generation. Before uploading, the script rebuilds the website editor if its source files are newer than the generated page. Prebuilt bundles still upload without Python. Opening a standalone local HTML file does not update the hosted Lab.

The script uses Node.js, npm, Wrangler and Git. It uses the existing Cloudflare account to resolve the database binding. If the saved Cloudflare sign-in has expired, the script opens Wrangler’s login in your browser. Approve access for the account that owns ADA and return to Terminal. The script retries the database lookup once before uploading. Automation and sessions with explicit API credentials skip browser login. GitHub sync uses existing Git credentials and a temporary checkout. It refuses independent changes to the managed directory and never force-pushes.

| Command | Purpose |
| --- | --- |
| `bash deploy.sh --publish-rh-ii` | Publish Backwards II as an extension of Backwards I. |
| `bash deploy.sh --publish-rh-iv` | Publish Backwards IV as an extension of Backwards III. |
| `bash deploy.sh --publish-rh-iii` | Publish Backwards III as an extension of Backwards II. |
| `bash deploy.sh --publish-rh-i` | Publish the first consolidated volume on its own. |
| `bash deploy.sh --publish-rh` | Upload outstanding editions in the older incremental series. |
| `bash deploy.sh --check-rh` | Check and prepare the incremental series locally. |
| `bash deploy.sh --check-revision` | Check the local website snapshot, the 11 revised editions, their inheritance and their Python archives offline. |
| `bash deploy.sh --revise-theories` | Deploy the website and install the reviewed editions, then sync the website to GitHub. |
| `bash deploy.sh --structure-badges` | Install the badge columns, upload to Cloudflare and populate missing or incomplete readings. |
| `bash deploy.sh --cloudflare-only` | Upload to Cloudflare Pages only. |
| `bash deploy.sh --github-only` | Sync GitHub only, for instance after an interrupted GitHub push. |
| `bash deploy.sh --migrate` | Apply pending production D1 migrations separately. Use this before uploading a release that requires a schema change. |
| `bash deploy.sh --check` | Compile and validate the release locally. |
| `bash deploy.sh --pages-zip ada-pages.zip` | Build a Pages archive for offline testing. |

The D1 binding is `DB` and the production database name is `ada-library`. The checked-in UUID is for local use only. The deployment script resolves the real database by name and uses a temporary Pages configuration. Keep all credentials outside this folder. The production database, passwords, user drafts and session data are never included in the distribution. The default workspace limit is 1,800,000 UTF-8 bytes per manuscript, including headers.

Apply `0017_workspace_sources.sql` through `bash deploy.sh --migrate` before uploading this version. The migration exempts the existing `zurabjanelidze` account by ID from the workspace source-size limit. A later registration cannot acquire that exemption. A signed-in session reports `maxSourceBytes: null` for the exempt account. Cloudflare request, storage and execution limits still apply.

Existing manuscripts remain inline. Larger saves use immutable, compressed blocks in `workspace_source_parts`. The draft and its publication share the same blocks until both release the reference. The Worker verifies the source digest when reassembling a file. For offline maintenance use `readWorkspaceSource` in `tools/workspace-source.mjs` before processing the stored value. Run `node --test tests/backend-large-source.test.mjs tests/workspace-source-limit.test.mjs` to check account isolation, publication and rollback.

### Publishing General Category Theory

Run `bash deploy.sh --publish-category` for the first edition of General Category Theory. It accepts only the reviewed `~/Downloads/General_Category_Theory.ada` and the original workspace account. It matches all seven embedded theories to their published editions, requires a complete kernel v60 report for the exact file, and replays the Python ZIP before writing. An identical saved draft can supply the publication revision. Other drafts stay unchanged. A retry verifies the stored edition and download. If a different edition already exists the command stops.

Run `bash deploy.sh --check-category` for a local rehearsal. It uses the embedded dependencies and a temporary SQLite database. Both commands can reuse a temporary local proof report if its checksum, source and checker version match the verified run. Otherwise they run the native checker and structure scan again.

### Publishing the four revisions for pointed varieties

Run `bash deploy.sh --publish-pointed` from `ADA_Website` to publish the checked local manuscripts for `zurabjanelidze`. This command uses the four sibling theory folders and the checked Python exports in `Theories/Normal_Projections_Rebased/Pointed_Publications.json.gz`. It does not use Downloads or require an open editor.

| Source folder under Theories | Publication | Edition |
| --- | --- | --- |
| General_Category_Theory_Hom_Sets | General Category Theory | v2 |
| Universal_Algebra_Relatively_Free | Universal Algebra | v5 |
| Abelian_Categories_Rebased | Abelian Categories | v2 |
| Normal_Projections_Rebased | Pointed Varieties with Normal Projections | v1 |

The uploader checks each source digest, links the new editions in the order shown above, and validates the exact published prerequisites. Universal Algebra continues from the 641-theorem v4. The uploader creates new drafts and preserves all earlier editions. A single D1 import saves the missing editions, proof reports and Python downloads. The command then reads back the publications, checks the public theory map for the four new editions and their direct links, and prints a map link focused on the paper. If the connection drops, repeat the same command to check what was stored. A changed source, conflicting history or different prerequisite stops the upload.

Use `bash deploy.sh --check-pointed` for an optional local rehearsal. It checks the catalogue, theory map, public reader, edition history and archives. It also tests rollback on a failed final archive, a lost import receipt and duplicate protection. Neither command deploys the website or applies migrations.

### Publishing the RH extensions

Run `bash deploy.sh --publish-rh-iv` to upload only *Riemann-Alpöge Theorem Backwards IV* with its prepared proof report, saturation badges and Python download. It requires Volume III v1 and extends Theorem 1.589. The command leaves earlier volumes unchanged and skips proof replay, website deployment and GitHub sync.

Run `bash deploy.sh --publish-rh-iii` to upload *Riemann-Alpöge Theorem Backwards III* with its prepared proof report, saturation badges and Python download. It extends Volume II v1 at Theorem 1.588. It leaves earlier volumes unchanged and skips proof replay, website deployment and GitHub sync.

Run `bash deploy.sh --publish-rh-ii` to upload the prepared edition of *Riemann-Alpöge Theorem Backwards II*. One database transaction creates its draft and publication with the Python download and an extension link to Volume I, Theorem 1.466. It requires the original Volume I edition, leaves it unchanged and works after retirement of the incremental series. The command skips proof replay, website deployment and GitHub sync. A repeat attempt cannot create a duplicate.

The older `bash deploy.sh --publish-rh` command is specific to the incremental series. That series extends Prime Sums through the star inequality, Theorems A, B and C, Single Lifts at Good Twists, Twists with Few Congruences, and Selmer Twisting.

The uploader reads the IDs and manuscript hashes for this series in one D1 query. It sends only missing editions from the adjacent `RH_Programme/prepared/` folder in one transaction. The upload uses the prepared proof records, saturation reports, extension links and Python archives directly. It skips proof and ZIP replay, catalogue scans and download verification. Another run skips matching editions. A conflict or a missing or changed package stops the upload.

Use `bash deploy.sh --check-rh` separately to prepare the reviewed manuscripts. It checks the proofs locally, rehearses the publication in a temporary SQLite database and tests the map links, rollback and repeat runs. It makes no remote changes. Keep the prepared data alongside the manuscripts and outside the public website.

### Publishing the revised catalogue

The December 2026 revision uses the eleven checked manuscripts in the sibling folder `ADA_Theory_Revision/ready`. Keep this folder beside `ADA_Website`. The deployer checks their sources, v60 reports, badges, proof credits and embedded imports. The manuscripts and local backups stay outside the website source repository.

Run `bash deploy.sh --check-revision` for the local checks. When publishing, use `bash deploy.sh --revise-theories`. The script compares every current public download, including cover edits, with the reviewed original. A new public edition, a changed manuscript or a change in ownership stops the revision. The script backs up the prior public files before uploading the site and submitting the new editions together. It verifies the inserted records and Python archives. Previous editions and private drafts remain available. A second run with the same inputs recognises a completed revision and avoids adding another edition.

The same command can refresh the certificates of the eleven reviewed editions already online. Keep the previous submissions in `ADA_Theory_Revision/prior-closure/ready`. The refresh checks the stored manuscripts and archives, preserves the existing identifiers, publication dates and statement numbering, and updates the proof records and Python downloads. A later edit or an unfamiliar edition stops the operation.

To update only the proof of “Folding the square” in the reviewed Cardinals v3, run `bash deploy.sh --cardinals-s2`. Use `bash deploy.sh --check-cardinals-s2` for a local check. The command selects the checked manuscript matching the published imports, backs up the current edition and replaces its proof data and Python download together. It preserves the edition number, other theories and drafts. Running it again verifies the result without another write. This is a separate update. If publishing the entire revised catalogue, run the catalogue command first.

The S2 proof uses eight more deductions than the S3 proof. It was constructed by expanding the coordinate argument, so the remaining 363 proofs retain ADA credit. The theory has 364 verified results, 4,661 deductions and badge S2.

During offline certification, `ADA_VERIFY_AUTOMATIC=1` makes `tools/revision/certify.mjs` reproduce the archived proof conversions. It can carry an existing ADA origin through a verified conversion and a change of notation. The proof and its recorded deductions must agree with the transformed source. Confirming a proof alone never establishes that ADA generated it.

To reproduce the checked Sets revision, also set `ADA_ALIGN_PROOF_INPUTS=1` for Sets. The offline check renames variables in older proof paragraphs to match their statements before comparing them with the archived originals. It leaves citations and the final restatement of each theorem intact. New search results must still match their own engine output exactly.

After publication, choose **The Lab → Train Milo → Retrain Milo** to learn the new statement patterns and their citations. Sign in before training to use the model across devices. Enable **Milo suggestions** under **Proof** to use that model in searches.

## Local preview and checks

```sh
bash preview.sh
ADA_PYTHON="$(command -v python3)" node --test tests/*.test.mjs
python3 -B tests/backfill.py
python3 -B tests/python_download.py
python3 -B tests/context_roundtrip.py
python3 -B tests/browser.py
```

The preview uses a separate local D1 database on the loopback interface. Open [localhost](http://localhost:8787/). The browser test needs Python with PySide6 and Qt WebEngine. It runs an isolated Chromium profile against the Worker and in-memory SQLite with an offline request bridge. It creates no public accounts or publications.

To test the compiled Google sign-in flow offline, use a Pages ZIP built by the deployment command and a local `workerd` binary on your PATH. You can also set `WORKERD` to its absolute path. The test uses a disposable database and a local issuer. It creates no real Google or Lab accounts.

```sh
bash deploy.sh --pages-zip ada-pages.zip
python3 -B tests/google-runtime/run.py ada-pages.zip
```

## Rebuilding the books or the editor

The site ships prebuilt. The shared theme and wordmark live under `public/assets/`. The publication API and authentication code live in `worker/index.mjs`. The editor build synchronizes the public context routines from `tools/import_context.py` into the standalone release in `src/editor/` before generating the hosted assets.

```sh
python3 -B tools/build_editor.py
python3 -B tools/extract.py
python3 -B tools/catalogue.py
python3 -B tools/builtins.py
python3 -B tools/pages.py
python3 -B tools/publications.py
python3 -B tools/publications.py --check
```

The bundled manifest is empty. Account publications appear online automatically and do not require a rebuild. Extraction uses PySide6. The publication build requires Tectonic, Georgia, Poppler and Python pypdf. Use `--bundle` with a local Tectonic bundle for an offline build. When adding a bundled edition, retain the exact inherited snapshots and update the shared manifest in `src/editions.json`. Rebuild the editor once more if its bundled sources have changed. The publication data and PDF link checks cover rendering. Run the proof checker separately when changing the mathematics.

### Browser LaTeX tests

Run from ADA_Website. The preview tests serve only the release files on a temporary loopback port and block outside requests. The first covers live preview, page navigation, zoom, syntax errors and corrections. The second compiles an export with a custom package.

    python3 -B tools/build_notebook_tex.py --check
    TIMEOUT=145000 python3 -B tests/online_notebook_preview.py tests/editor-online-tex.js /tmp/ada-live.png 1340 960
    TIMEOUT=145000 python3 -B tests/online_notebook_preview.py tests/editor-online-export.js /tmp/ada-export.png 1340 960

The versioned runtime and source notices are in public/assets/notebook-tex. Use a new version directory when changing an immutable asset. Update the worker, PDF viewer paths, deployment allowlist and cache headers together.
