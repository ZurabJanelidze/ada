"""Assembler of Deductive Arguments (ADA), with structural pin semantics.

This module implements Zurab Janelidze's bracket-based higher-order language,
expression utilities, a checked argument-building interface, and notebook
presentation. The implementation follows that language's own binding rules.

Version 65 adds extraction across branches of a common argument.
later.extract(result) records the checked result of a completed argument
under all assumptions inherited along the path below their common parent.
The result's own inference remains intact. Each intervening scope stops
at the opening of the next child, so later additions cannot affect the
extraction. A generated name remains an output, never an arbitrary input.
close(result) and use(result, ...) support the same references. An
extraction records its source without copying the whole section proof.

Version 64 allows closure of an earlier argument visible in the current
scope. If first and second are children of the same theory, and first
finished before second opened, second.conclude(first) and
second.deduce(close(first)) use the checked result of first. A nested
argument inherits the same access. use(first, ...) applies the result.
Only the direct parent may select a different ending or cite the entire
transcript. No formula is made available just by opening an argument.
conclude(N) records the zero-component case of Citation.

Version 63 distinguishes an absent assumption block from an empty one.
Without a local assumption block the result is the selected statement A.
Calling child.assume() or child.assume(N) writes ! without any premise
and closes A as [:A]. The statement [] still contributes an open slot.
child.conclude(N) records an explicit : block with zero conclusions.
Discharge gives [L:] for assumptions L, including [:] for an empty !.
Neither an empty argument nor end(N) creates such a block.
Every nonempty word made entirely of ! and : is structural. An explicit
empty conclusion steps out as an empty conclusion, even when a previous
deduction in the receiving argument was nonempty.

Version 62 closes every nonempty result as an inference. Without local
assumptions, proving the statement A gives [:A]. An empty selection still
returns N. parent.conclude(child) keeps the inference. For a child with
no premises, parent.conclude(child, apply=True) applies it to obtain A.

Version 61 adds # blocks to arguments. A.comment("P[a]", "Q[a]") records
#[P[a]][Q[a]] and returns the statement [P[a]][Q[a]]. A(n) recovers this
statement from its numbered line. These expressions can supply a search
target, never evidence. Comments do not declare names or change closure.
A() and A.proof_source() preserve them, even inside a subargument.

Version 60 has two deduction rules, rewriting and introduction by equality.
Use A.rewrite(cite("P[a]"), use(rule, "a", take=(2, 1))) for one simultaneous
deduction. Each selection sees the same earlier context. close(child) exports
a checked subargument, use(child, ...) specialises its result directly, and
cite(child) keeps its transcript intact. order=(...) selects from the combined
results. Positions start at 1. A.introduce(...) is independent of rewriting.
The familiar restate and conclude calls are single-selection operations.

Version 60 also accepts A.deduce(rule, replacements) in either order.
Write "[x][y][F[x][y]]%[R[y][x]]" for a named replacement and "[a]%[b]"
for a nullary replacement. A statement can contain several such formulas.
The form []…[]%[] is reserved for these instructions. Both ↦ and ;
remain available to theories. A.rewrite keeps its positional inputs.

In v60 isSaturated(E, context) means order(E, context) == 0. A.isSaturated()
also checks all replacements in the recorded argument and its subarguments.
A.replacementBadge() reports the strongest restriction shared by all the
replacement maps. For a saturated argument it also reports the greatest
number of arguments passed to any replacement body. These tests do not
change which deductions are valid.

Version 59 has one class of reserved formulators, the argument formulators.
An inference is an argument with one conclusion block and at most one
initial assumption block. An initial ! before nonempty premises is implicit. Both [P[a]]:[Q[a]]
and ![P[a]]:[Q[a]] have the same argumentBlocks and the same semantics.
:[Q[a]] has no assumptions. Recognition of a form supplies no evidence.

Version 58 keeps named abstractions and explicit position lists. The separate
Free Slots (FS) test records use of plain templates only. Nullary inputs take
no free slots. Unary inputs take zero, one or two (the argument is copied).
Higher arities take all inputs in order for FS. Free slots can be under
different parents when the original uses are filled and do not bind their
own arguments. See freeSlotSpecialisation and argument.freeSlotsOnly().

Version 57 counts the free positions of an expression with order(expr, context).
Only the first bare declaration of each local pin reserves its slots. A plain v57
replacement takes the leading arguments and can omit trailing ones. Supply
(template, [positions]) for other maps. The positions are one-based indices
into the arguments of the formulator being specialised, one per free slot
of the replacement. Use specialisationPositions to see the selection and
specialisationKind to classify it. writtenOrder counts literal [] pairs
for raw construction.

Version 55 allocates short local names when constructing the actual argument.
A(), the recorded steps and embedded proofs use these spellings directly.
Use returned names for subsequent deductions. As before, names written by
the caller may contain primes. Version 54's proof_source() is also available.

Minimality principle
--------------------
Rewriting includes citation, application and closure. Introduction of notation
by equality is a separate rule. Keep the checks on scope, freshness, input positions
and evidence common to every theory. Additional principles belong in theories.

argument.introduce("d[]", ("x",), "G[x][x]") names the diagonal of a
declared binary G. Its equation uses Leibniz equality. Formal parameters
are distinct nullary names and may occur repeatedly or in any order, or
be absent from the expression. With no parameters, introduce("b", (), "a")
gives a fresh b and b = a. One can then transport P[a] to P[b] and close
a subargument to obtain a witness rule. No axiom is added to the premises.

Learning from definitions
-------------------------
A.introduce("Same[][]", ("x", "y"), "[F[]][F[x]]:[F[y]]") concludes a
theorem definition. To identify a definitional axiom, write
A.learn_definition(A.assume(statement)). Both operations register the
actual law in the current scope. A.definitions lists the visible plans.
A.compute(goal) uses them to propose ordinary deductions. The form of
the law determines which strategies apply. A name alone has no effect.
Neither registration nor search adds a new rule of inference.

Invariance principle
--------------------
In a fixed context, the admissible specialisations of an established
inference depend only on its expression. The checker tests a replacement
against its declared arity and the surrounding pins before considering
any use. Proof order, projection and citation cannot change this test.
The origins of declarations still distinguish parameters, inherited
names and fresh outputs when closing an argument.

Scoped evidence equivalence
---------------------------
Resolve pins on the complete expression before comparing evidence. At every
colon, including inside an ordinary application or group, match declarations
separately from facts. Only declarations owned by that colon may move or be
omitted. For example, K[[x]:[P[a]]] matches K[:[P[a]]] for local unused x,
but K[x][[x]:[P[a]]] does not match K[x][:[P[a]]]. The first child pins x
in the second. Use evidenceEquivalence for this comparison. Structural
semanticEquivalence, template slots and application use the written trees.

Reading the representation
--------------------------
An expression is a string with balanced square brackets. All other characters,
including whitespace, punctuation, and Unicode, are literal language data.
The empty string is a valid expression. A statement is the empty string or a
concatenation of bracketed expressions; a formula is any other valid expression.
A proposition, in the specialisation interface, is a formula that is not a bare
formulator. Creating an exp instance does not itself check these conditions.

Each expression has a rooted, ordered tree. An immediate bracket pair encloses
one child's complete expression. Replacing the contents of every immediate
child with the empty string gives the node's token: for example, the root token
of "P[x][Q[y]]" is "P[][]". Ordinary bare formulators have only empty children,
or no children in the case of a variable. Argument markers are reserved.
A string of slots alone is a statement head (conjunctor), not a formulator. The broad lexical predicate
isToken also accepts bare structural formulas; _isDeclarationToken supplies the
stricter test used for ordinary parameter and context declarations.

A pin is a parent node with a bare ordinary-formulator child. That declaration
connects descendant occurrences of the same complete token. A declaration among
a node's children does not bind the node's own token. An outer common pin remains
effective if an inner node repeats the declaration. Equal spelling alone does
not connect independent unpinned occurrences. Thus, without a surrounding pin,
"[f[x]][f[y]]" and "[f[x]][g[y]]" are semantically equivalent. Explicit context
tokens stand for fixed references shared across expressions.

An empty pair "[]" marks a written argument position. A leading
colon gives an inference with no premise. Thus ":[x][P[x]]", stated as
"[:[x][P[x]]]", has no open positions. "[]:[x][P[x]]" has one, on the
premise side. Filling that position with Q[a] gives "[Q[a]]:[x][P[x]]".
Construction alone never establishes the resulting inference.

Inference inputs
----------------
An input declaration grants freedom to substitute notation. It requires
no evidence and makes no assertion about a domain of objects. An unused
local declaration can be omitted. For example, "[x]:[y]" and ":[y]"
both introduce a fresh y, even when no notation is supplied for x.
Repeated declarations of the same local pin count once for deduction.
Each side matches its local declarations separately from its assertions.
Explicit inputs follow the order of first declaration in the written rule.
For "[x][y]:[P[y]]", a single argument supplies x. To supply only y,
use N in the position of x, or cite "[y]:[P[y]]". An input can also
become unused through a later substitution. For "[z][Z[]]:[Z[z]]",
the inputs N, "P[a]" give "[P[a]]" without choosing a value for z.
Validate a supplied input against its declaration even when it is unused.
Ordinary v57 templates continue to work at open positions and arguments
that share a local declaration. The additional v58 templates and named
abstractions require all uses in the inference to pass the checks below.

Only a bare premise controlled by this very inference can receive an
input. In "[X][[X]:[P[a]]]:[Q[X]]", the outer X controls both the inner
premise and the argument of Q. Applying the inner rule while X is fixed keeps
[X] outstanding. The outer rule may supply X once for all of its uses.
A parameter can receive an ambient name (including a selected witness),
a proposition template, a positional map or a named abstraction. Supplying
an input does not establish any of the resulting conditions.

Inference conclusions
---------------------
A bare ordinary formulator in a direct conclusion position introduces
fresh notation. It must be new in the enclosing context and absent from
the entire premise. With x fixed, ":[y][R[x][y]]" permits us to introduce
any fresh y and obtain R[x][y]. In "[x]:[y][R[x][y]]" we may also choose
the notation for x. Substituting w for x still requires a fresh output.
"[X]:[X]" cannot conclude a parameter. In ":[[x][P[x]]]" the pin remains
inside the group. The term "witness" in this API denotes a formulator
introduced by a conclusion. It carries no assertion about an object domain.

isExp checks bracket balance only. isArg reads the argument formulator.
isInf recognises its inference case and checks local witness scope, including
nested inferences. Proof operations also check the ambient context and validate
the result of specialisation before admitting it.

Two forms of insertion
----------------------
Raw synapsis, implemented by construct and exp.__call__, normalises supplied
material to statements and fills the constructor's original "[]" slots. A
statement can be absorbed into its destination, and extra material can extend
the constructor. Lists preserve grouping; tuples concatenate normalised items.

Logical specialisation, implemented by _specialise_tokens and exp.apply, keeps
the enclosing brackets of each free slot. A bare declaration local to the
template reserves its own positions. In [s[]]:[s[b]] there are none to fill
when s[] is local. If s[] is fixed outside the template, the premise s[]
is a use and receives an argument. In K[[s[]]:[s[b]]][] only the final
slot receives an argument when s[] is local. Bound names are freshened in
each copy before inserting the arguments, whose contents are never rescanned.

For an n-ary formulator a standard template has m free slots, m <= n.
They take arguments 1 through m. An empty selection is allowed. For example,
R[a][b][c] with S[][] becomes S[a][b]. With the explicit input (S[][], [3, 1])
it becomes S[c][a]. A dropped declaration must not leave a retained use
without its original pin. Independent copies get separate internal pins.

A standard map is strictly increasing. Without explicit positions it is
the initial segment. For example, [1, 3] is another standard selection.
A permuting map selects distinct arguments in any order. A diagonal map
is nondecreasing, so copies are consecutive.
An abstract map allows any sequence of in-range indices. For example,
[2, 1], [1, 1, 2] and [2, 1, 2] illustrate the last three kinds. These are
overlapping classes. An increasing map is standard and other injective
maps are permuting before testing for a diagonal. Explicit position lists
require a common parent for their free slots. With a plain template, unary
duplication and slots under separate parents additionally require every
use to be filled and to control no local declarations of its own.

Generalised specialisation
--------------------------
abstract(("A", "B"), "[t][E[t][A]]:[E[t][B]]") is an alternative input
for a binary parameter. Each use F[a][b] becomes the indicated implication
with a and b substituted for A and B. Formal parameters are distinct
nullary names. They can be repeated, permuted or omitted in a nonbare
formula, with internal pins freshened independently on each expansion.
The actual arguments can contain their own slots, inferences and local pins.
The replaced head must have no empty immediate arguments and must control
no local declarations. These checks cover every use before simultaneous
replacement. They exclude the input declarations consumed by the call.
The resulting inference still needs its hypotheses and ordinary scope checks.

Logical state and presentation
------------------------------
exp contains immutable string-valued syntax and low-level operations.
An argument inherits the available context of its direct parent when it
opens. Each block keeps its own assumptions and deductions. To make a
child's result available in the parent, close it with child.end() and
use parent.conclude(child). A new child then inherits that result.
To search for a derivation in an open argument A, use A.compute(["Q[a]"]).
The notebook shows the checked steps. If the search fails it returns N
without recording any part of the attempt.
Local declarations introduced by assumptions are parameters. An output
name becomes available once every premise of its inference is discharged.
An empty statement N contributes no proof components. Passing it to
restate adds no line. assume(N) and conclude(N) explicitly record an
empty assumption block and an empty citation respectively. Use NN
("[]") for an explicit open position. Calling conclude() with no input
closes the argument, just like end(). All themes, including language,
use the same proof checks and return the same statements.
end() selects the last conclusion. end(*items) selects
exactly the specified items. Use end(select(v, 2)) to keep the second
component of v with its grouping intact. Closure adds missing fresh declarations in
order of first use in the chosen facts, retaining the relative order of
explicit declarations. No local output may escape into the premise.

The formal transcript records local proof steps. Replay shows explicit
selections, any names restored at closure and the last deduction when
later assumptions would otherwise obscure it.
An explicit empty selection is displayed in words and adds no slot.
A standalone proof also shows its inherited context, including
selected witnesses and the assertions taken as given. Logical availability comes from the
context and recorded steps. Natural reduction loses some structural information.
The lower-level exp.proposition method assembles a closure from supplied proof
information; argument is the interface that tracks actual derivations.

A rewrite discharges conditions only against verified evidence. exp.apply requires all
used parameters, all hypotheses and complete direct output positions.
argument.conclude checks for an existing citation before introducing any
automatic names. It can derive a conditional by full application in a
temporary subargument and closure. No step may
erase a hypothesis from an open template just because the hypothesis
is available. A theory may supply an explicit axiom for such a step.

Every argument uses the same specialisation checks. auto_declare=True
declares local vocabulary in both handwritten and automatically derived
subarguments. The same scope check applies to the open template and the
outstanding hypotheses. Nested pins, including those in bracket groups,
stay local to each copy even when every use fills the positions.
Automatic inputs follow first occurrence in the final outstanding
premises, before any remaining explicit inputs. The older logic keyword
is accepted for compatibility and cannot change the deduction rules.
Equality and other axioms belong to theories. Checking a deduction
does not establish the consistency of those axioms.

Coordinates and entry points
----------------------------
Character segments are (left, right), denoting text[left:len(text)-right].
Cell coordinates instead count opening brackets from the left and closing
brackets from the right, both from one; the complete root is (0, 0).
Parser nodes store ordinary half-open character intervals (start, end), and
tokenTree("cogs") displays those intervals. The relevant methods document which
coordinate convention they accept.

N is exp(""), NN is exp("[]"), and I is exp("[]:[]"). For an unconditional
assertion use exp(":[]")("P[a]") or write ":[P[a]]" directly. The syntax
constructors are defined after exp and before argument. Module-level isExp,
isSta, and related predicates return booleans; same-named diagnostic exp methods
write notebook notes and return None.

The source is organised into notebook utilities, syntax and construction,
name management, structural comparison and specialisation, the exp interface,
and the stateful argument interface. Public builders generally validate before
normalisation or state changes; several older inspection helpers retain their
documented sentinel returns. Underscore-prefixed helpers expose implementation
mechanisms and are not additional proof rules.
"""

__version__ = "65"

import errno as _errno
import os as _os
import random
import stat as _stat
import sys as _sys
from bisect import bisect_left as _bisect_left
from collections import namedtuple
from collections.abc import Mapping as _Mapping, Sequence as _Sequence
from dataclasses import dataclass as _dataclass
from functools import lru_cache, wraps
from io import StringIO as _StringIO
from itertools import combinations as _combinations
from json import dumps as _quote_text
from re import finditer as _finditer
from tempfile import NamedTemporaryFile as _NamedTemporaryFile
from threading import Lock as _Lock
from unicodedata import is_normalized as _is_normalized
        
                #############################################################
_al='╔'         # Symbols for the Fitch-style proof display                 #
_il='║'         #                                                           #   
_ma='╠'         #                                                           #
_cl='╚'         #                                                           #
                ############################################################# 
_comment = '#'
_replacement_marker = '%'
_im=':'         # Symbols for implication, assumpttion, new argument,       #
_as='!'         # left and right bracket in expressions                     #  
_na='@'         #                                                           # 
_lb='['         #                                                           #
_rb=']'         #                                                           #
                #########################################################################
_pr="'"         # Prime - variable suffix                                               #
_pm=5           # Upper bound for number of primes automatically appended to a variable #
_ss=""          # Subscript symbol                                                      #
                #########################################################################

_no_result = "No result selected"
_in_progress = "Proof in progress"

# Escape only literal characters in LaTeX displays and notebook labels. Generated
# commands and the original ADA expression never pass through this mapping.
_latex_escapes = str.maketrans({
    "\\": r"\textbackslash{}", "{": r"\{", "}": r"\}",
    "%": r"\%", "$": r"\$", "&": r"\&", "#": r"\#", "_": r"\_",
    "^": r"\textasciicircum{}", "~": r"\textasciitilde{}",
})


def _hidden_character(c):
    """Expose controls, fillers and selectors while keeping mathematical accents."""
    # Python counts Hangul fillers, Khmer inherent vowels and Braille blank as printable.
    return (not c.isprintable() or c in "\u034f\u115f\u1160\u17b4\u17b5\u2800\u3164\uffa0"
            or "\u180b" <= c <= "\u180d"
            or c == "\u180f" or "\ufe00" <= c <= "\ufe0f"
            or "\U000e0100" <= c <= "\U000e01ef")


def _escape_positions(text):
    """Expose invisible characters and alternate Unicode spellings in displays.

    NFC is a display test only. For example, keep Greek omega readable and
    show the ohm sign by its own code point. Check whole literal runs so a
    decomposed accent is visible without escaping neighbouring ADA components.
    """
    if text.isascii() and text.isprintable():
        return ()
    positions = {i for i, c in enumerate(text) if _hidden_character(c)}
    if not _is_normalized("NFC", text):
        for run in _finditer(r"[^\[\]]+", text):
            if not _is_normalized("NFC", run.group()):
                positions.update(i for i in range(run.start(), run.end())
                                 if not text[i].isascii())
    return positions


def _quoted_spelling(value):
    """Quote once and retain the original code points of each name."""
    text = _quote_text(str(value), ensure_ascii=False)
    # JSON has already escaped quotes, literal backslashes and ASCII controls.
    positions = _escape_positions(text)
    if not positions:
        return text
    return "".join(_quote_text(c, ensure_ascii=True)[1:-1] if i in positions else c
                   for i, c in enumerate(text))


def _single_line(text):
    """Quote formal data when its exact spelling would otherwise be obscured."""
    return _quoted_spelling(text) if _escape_positions(text) else text


def _latex_positions(text):
    """TeX collapses consecutive spaces, even inside a quoted ADA name."""
    positions = _escape_positions(text)
    if "  " in text:
        positions = set(positions)
        for run in _finditer(" {2,}", text):
            positions.update(range(run.start(), run.end()))
    return positions


def _latex_character(c, escape):
    """Keep a visible code point distinct from a literal typed escape."""
    if escape and c == " ":
        return r"\textvisiblespace{}"
    return rf"\fbox{{U+{ord(c):04X}}}" if escape else c.translate(_latex_escapes)


def _latex_label(text):
    """Escape a literal label once, after checking the original token and its pins."""
    positions = _latex_positions(text)
    if not positions:
        return text.translate(_latex_escapes)
    return "".join(_latex_character(c, i in positions) for i, c in enumerate(text))


_par = {                                            # Other parameters
    "name" : "",                                    # Name of the notebook
    "printing" : True,                              # Whether or not output each action to console 
    "new line" : {                                  # New line generator
        "LaTeX" : "\\\\\n",
        "console" : "\n"
        },
    "new paragraph" : {                             # New paragraph generator
        "LaTeX" : "\\\\[7pt]\n",
        "console" : "\n\n"
        }, 
    "mode" : "LaTeX",                             # Mode can be: LaTeX, console
    "notebook cover" : {                            # Prints this when new notebook starts 
        "LaTeX" : "[ADA] Notebook:",  
        "console" : "╔══════════════╗\n║[ADA] Notebook║\n╚══════════════╝\n"
        },                     
    "colon" : ":",                                  # Colons used outside of formal expressions
    "space" : " ",                                  # Spaces used outside of expressions
    "ADA" : "[ADA]",                                # The ADA logo
    "expression title" : "Expression",              # Heading before displaying an expression
    "expressions title" : "Expressions",            # Heading before displaying several expressions
    "action" : "!",                                 # This triggers ADA to react to user input
    "question" : "?",                               # This triggers ADA to answer a question
    "brackets" : ('(',')'),                         # Brackets used outside of expressions
    "comma" : ",",                                  # Commas used outside of expressions
    "period" : "."                                  # Periods used outside of expressions
    }

_notebook = []                                      # Rendered notebook fragments in order
_notebook_lock = _Lock()                            # Covers preparation through commit
_Exp={}                                             # Stores all expressions written in the notebook
_expNo=0                                            # Counter for expressions
_var = set()                                        # Allocated session variables
_var_suffixes = {}                                  # Next suffix for each requested name
# ============================================================================
# Notebook output and reference management
# ============================================================================

def _notebook_operation(operation):
    """Keep the proof context and numbering stable throughout a public change.

    Even before output begins, formatting a label or comment can call user
    code. Reject nested changes immediately, including when printing is off.
    Pure queries remain available. Internal delegation shares the caller's
    guard, so only the outer public operation acquires the lock.
    """
    @wraps(operation)
    def guarded(*args, **kwargs):
        if not _notebook_lock.acquire(blocking=False):
            raise RuntimeError("Cannot change a proof or notebook during notebook output "
                               "or preparation of another entry.")
        try:
            return operation(*args, **kwargs)
        finally:
            _notebook_lock.release()
    return guarded


def _print_notebook(text):
    """Finish a text entry and flush it before committing any proof state."""
    stream = _sys.stdout
    if stream is None:
        raise OSError("No output stream is available for the notebook.")
    start, size = 0, len(text)
    while start < len(text):
        count = stream.write(text[start:start + size])
        if type(count) is not int or not 0 < count <= size:
            raise OSError("The notebook stream did not report a valid write count.")
        start += count
        # A short write suggests the stream can only accept small chunks.
        # Bound later slices so we do not repeatedly copy a long suffix.
        size = min(count, len(text) - start)
    stream.flush()


def _write_notebook(text, settings=None):
    """Print before committing, then append without copying earlier lines."""
    global _notebook
    if settings is None:
        settings = _par
    if settings["printing"]:
        _print_notebook(text)
    if isinstance(_notebook, str):
        # Preserve the representation of an explicitly supplied legacy notebook.
        _notebook += text
    elif text:
        _notebook.append(text)


def _copy_notebook_attributes(source, destination):
    """Copy extended attributes and macOS access controls without copying data."""
    if _sys.platform == "darwin":
        # macOS Python generally lacks os.listxattr. The native operation also
        # handles binary attributes such as the property lists used by Finder.
        import ctypes
        copy_xattr = 1 << 2  # COPYFILE_XATTR in copyfile.h
        libc = ctypes.CDLL(None, use_errno=True)
        copy = libc.fcopyfile
        copy.argtypes = (ctypes.c_int, ctypes.c_int, ctypes.c_void_p, ctypes.c_uint32)
        if copy(source, destination, None, copy_xattr) != 0:
            error = ctypes.get_errno()
            raise OSError(error, _os.strerror(error))
        # COPYFILE_ACL would merge explicit entries with the temporary file's
        # inherited entries. Preserve the original list, including inheritance.
        libc.acl_get_fd.restype = ctypes.c_void_p
        libc.acl_init.restype = ctypes.c_void_p
        libc.acl_set_fd.argtypes = (ctypes.c_int, ctypes.c_void_p)
        libc.acl_free.argtypes = (ctypes.c_void_p,)
        acl = libc.acl_get_fd(source)
        if not acl:
            error = ctypes.get_errno()
            if error in (_errno.ENOTSUP, _errno.EOPNOTSUPP):
                return
            # On an open macOS file ENOENT means there is no ACL. Clear
            # any rules the temporary file acquired from its directory.
            if error != _errno.ENOENT:
                raise OSError(error, _os.strerror(error))
            acl = libc.acl_init(0)
            if not acl:
                error = ctypes.get_errno()
                raise OSError(error, _os.strerror(error))
        try:
            if libc.acl_set_fd(destination, acl) != 0:
                error = ctypes.get_errno()
                raise OSError(error, _os.strerror(error))
        finally:
            libc.acl_free(acl)
    elif hasattr(_os, "listxattr"):
        try:
            names = _os.listxattr(source)
        except OSError as error:
            if error.errno == _errno.ENOTSUP:
                return
            raise
        for name in names:
            _os.setxattr(destination, name, _os.getxattr(source, name))


def _preserve_notebook_metadata(target, stream):
    """Require write access to an existing notebook and preserve its metadata."""
    try:
        info = _os.stat(target)
    except FileNotFoundError:
        return
    if _stat.S_ISDIR(info.st_mode):
        raise IsADirectoryError(_errno.EISDIR, _os.strerror(_errno.EISDIR), target)
    if not _stat.S_ISREG(info.st_mode) or not info.st_mode & 0o222:
        raise PermissionError(_errno.EACCES, _os.strerror(_errno.EACCES), target)
    # A rename only checks the directory. Open without truncation to check
    # the file's own permissions, including access control lists.
    source = _os.open(target, _os.O_WRONLY)
    try:
        _copy_notebook_attributes(source, stream.fileno())
        _os.chmod(stream.name, info.st_mode & 0o777)
    finally:
        _os.close(source)


def save():
    """Write the current notebook text to a UTF-16 file.

    The filename is the current notebook name with spaces changed to underscores,
    followed by ".ada"; it is resolved relative to the process's working directory.
    An empty notebook name therefore gives ".ada". A temporary file in the same
    directory replaces the destination atomically after a successful write and
    close. An existing notebook must be writable. Preserve its permission bits
    and extended attributes on macOS and systems with the os xattr interface.
    On macOS also preserve the notebook's access control list.
    A metadata error leaves the existing notebook untouched. Only the rendered
    notebook text is saved.

    Returns None. Filesystem and encoding errors propagate to the caller.
    """
    # Resolve a link before replacing its target, just as opening it would.
    target = _os.path.realpath(_par["name"].replace(" ", "_") + ".ada")
    temporary = _NamedTemporaryFile(mode="w", encoding="UTF-16", delete=False,
                                    dir=_os.path.dirname(target), prefix=".ada-")
    try:
        with temporary as stream:
            stream.write(_notebook if isinstance(_notebook, str) else "".join(_notebook))
            stream.flush()
            _preserve_notebook_metadata(target, stream)
            _os.fsync(stream.fileno())
        _os.replace(temporary.name, target)
    except BaseException:
        try:
            _os.unlink(temporary.name)
        except FileNotFoundError:
            pass
        raise

def _renameNonContTokens(context=[],expression='',occupied=None):
    """Normalise a statement and freshen its noncontext name groups.

    context is an iterable of expression components, expression is valid material
    accepted by N, and occupied optionally supplies additional names to avoid.
    N first normalises expression to a statement. Bare declarations at the top of
    that statement, together with declarations in context, are treated as fixed.
    All other ordinary groups receive fresh spellings, preserving their original
    common-pin relationships and keeping independent groups distinct.

    Returns a new exp statement. The supplied occupied collection is copied before
    extension; it is not mutated. Malformed material is rejected by the construction
    helpers. This prepares assumptions for recording and does not establish a fact.
    """
    expression = N(expression)
    context = _state(list(context))
    fixed = set(contextTokens(context)) | set(contextTokens(expression))
    occupied = (set() if occupied is None else set(occupied))
    occupied.update(reservedTokens(context))
    occupied.update(reservedTokens(expression))
    return _freshen_local_groups(expression, fixed, occupied)
def writtenOrder(expr):
    """Count literal [] pairs for raw construction, irrespective of binding."""
    return expr.count(_lb + _rb) if isinstance(expr, str) else -1


def order(expr, context=()):
    """Count positions available to specialisation under the surrounding pins.

    A first local declaration reserves all its positions. Later occurrences
    of the same pin and ambient references can contribute free slots.
    A bare formulator at the root has its usual arity. Invalid expressions
    return -1. Use writtenOrder when manipulating the underlying syntax.
    """
    if not isExp(expr):
        return -1
    fixed = context if isinstance(context, _ScopedNames) else _context_tokens(context)
    return len(_free_slot_indices(expr, fixed))


def isSaturated(expression, context=()):
    """An expression is saturated exactly when it has order zero in context.

    Each local pin may introduce a formulator once with all its slots empty.
    Every other slot must be filled. For an argument with its justifications
    use A.isSaturated() instead of inspecting only its written expression A().
    """
    return order(expression, context) == 0


def var(var="x"):
    """Allocate a notebook-session variable name that has not been allocated before.

    The argument is the requested spelling. _rewriteVar keeps it when available,
    otherwise appends prime marks or a numeric suffix; an invalid requested variable
    falls back to "x". The returned value is an exp.

    The chosen spelling is added to the module-level _var set. This registry
    tracks calls to var only: it does not scan existing expressions or proof
    contexts. Deduction hygiene uses its own context-sensitive freshening helpers.
    """
    newVar = _rewriteVar(var, _var, cursors=_var_suffixes)
    _var.add(newVar)
    return newVar
def _notebook_literal(text, *, quoted=False, mode=None):
    """Keep data on one line, applying diagnostic quotes and TeX escaping once."""
    text = _quoted_spelling(text) if quoted else _single_line(text)
    if mode is None:
        mode = _par["mode"]
    return _latex_label(text) if mode == "LaTeX" else text


def _annotation(text, *, mode=None):
    """Keep a typed leading quote distinct from the start of an escaped name."""
    return _notebook_literal(text, quoted=text.startswith('"'), mode=mode)


def _numbered_expression(item):
    """Keep each numbered expression on one line and distinguish literal labels."""
    empty = "Empty statement"
    if item == N:
        return empty
    # A leading quote could itself be the start of an escaped spelling.
    if item == empty or item.startswith('"') or item != item.strip():
        item = _quoted_spelling(item)
    return _notebook_literal(item)


def _newLine():
    """Return the configured newline string for the current output mode.

    The value comes from _par["new line"][_par["mode"]], so console and LaTeX
    notebooks can use different separators. This helper does not print or append
    anything. An unsupported mode or incomplete formatting mapping raises KeyError.
    """
    return _par["new line"][_par["mode"]]


def _line_with_text(text):
    """Start a data line without giving TeX an optional length or a star.

    TeX looks past the newline and spaces after a line break. An empty
    group protects a leading [ or * without changing the displayed text.
    """
    separator = _newLine()
    if _par["mode"] == "LaTeX" and text.lstrip().startswith(("[", "*")):
        separator += "{}"
    return separator + text


def _newParagraph():
    """Return the configured paragraph separator for the current output mode.

    Reads _par["new paragraph"][_par["mode"]] without printing or changing notebook
    state. Console output and LaTeX output can use different spacing. An unsupported
    mode or incomplete formatting mapping raises KeyError.
    """
    return _par["new paragraph"][_par["mode"]]


def _notebook_settings(name, parameters):
    """Validate a private snapshot before displaying or committing any change."""
    def text(key, value):
        if not isinstance(value, str):
            raise ValueError(f"The notebook setting {key!r} requires text.")
        # Retain literal text independent of any custom string operations.
        return str.__str__(value)

    settings = _par.copy()
    if not _notebook:
        settings["name"] = text("name", name)
    formats = ("notebook cover", "new line", "new paragraph")
    for key, value in parameters.items():
        if key not in settings:
            continue
        if key in formats:
            if not isinstance(value, _Mapping):
                raise ValueError(f"The notebook setting {key!r} requires a mode mapping.")
            value = {text("mode", mode): text(key, entry) for mode, entry in value.items()}
        elif key == "brackets":
            if not isinstance(value, _Sequence) or len(value) != 2:
                raise ValueError("Notebook brackets require two strings.")
            value = (text(key, value[0]), text(key, value[1]))
        elif key == "printing":
            value = bool(value)
        else:
            value = text(key, value)
        settings[key] = value

    mode = settings["mode"]
    for key in formats:
        if mode not in settings[key]:
            raise ValueError(f"Notebook mode {mode!r} has no {key!r} format.")
    return settings


@_notebook_operation
def notebook(name='',**parameters):
    """Configure the shared notebook and emit its heading on first use.

    name supplies the notebook name; keyword parameters update matching entries
    in _par, such as mode, printing, or formatting strings. Unknown parameter keys
    are ignored. Once notebook text exists, an attempted name change is reverted
    to the existing name, while the other recognised settings still take effect.

    The built-in modes are "console" and "LaTeX". Custom modes need a text
    name with entries in the notebook cover, new line and new paragraph
    mappings. Use text for each format and two strings for brackets. ADA
    copies the mappings and bracket pair and takes the truth value of printing
    at configuration time. Invalid formats raise ValueError before any change.

    With printing enabled, a text stream must report how many characters it
    accepted. ADA retries short writes and flushes the complete entry. A zero
    or invalid write count raises OSError before the entry is recorded.

    If the notebook is empty, this appends its configured cover and name and prints
    that heading when printing is enabled. Later calls update settings without
    clearing earlier notes, expressions, or arguments. Returns None. This is one
    module-wide notebook, not a factory for independent notebook objects.

    While ADA prepares, prints or flushes an entry, callbacks may read committed
    entries. Changing a proof or writing or reconfiguring the notebook from a
    callback raises RuntimeError, even with printing disabled. If the error
    propagates, the pending entry remains unrecorded and can be retried.
    """
    settings = _notebook_settings(name, parameters)
    if not _notebook:
        mode = settings["mode"]
        heading = _annotation(settings["name"], mode=mode)
        text = settings["notebook cover"][mode] + settings["space"] + heading
        _write_notebook(text, settings)
    _par.update(settings)


def forest(*inputs):
    """Add side-by-side token-tree renderings of valid inputs to the notebook.

    Each input accepted by isExp is converted to exp and rendered with tokenTree().
    Invalid inputs are skipped. The resulting LaTeX strings are joined with a
    one-centimetre horizontal separator and passed to note as ordinary text.
    Returns None; the usual notebook append and printing settings apply.

    This convenience renderer does not perform a logical comparison or deduction.
    """
    note("\\hspace{1cm}".join([exp(i).tokenTree() for i in inputs if isExp(i)]))                        
def note(inp='',*inputs):
    """Write a note or expression, or retrieve an existing notebook reference.

    The first argument selects the operation:

    * An exact Python int performs a lookup. A single index retrieves that top-level
      entry, returning None when it is absent. Additional exact int arguments form
      a dotted reference such as note(0, 3, 1); a missing dotted entry raises
      KeyError. Noninteger extra arguments are ignored in this lookup branch.
    * A valid exp is recorded under the next top-level expression number, displayed
      with any comments, and returned. An explicit N is numbered and shown
      as "Empty statement", including in a list. Quote a literal with that
      spelling and escape hidden characters before display. Lookup always returns
      the original expression. A malformed exp is not recorded.
    * In a list only well-formed exp entries are displayed, numbered and
      returned. Skip malformed text and other types without using a number.
      Return None if no entries remain. This checks bracket syntax only.
    * An argument with a selected result records that expression, including
      an explicitly concluded empty statement. An open
      argument displays its status and returns None. A completed argument
      with no result displays its status and returns N. Neither status takes
      an expression number. This does not close or verify the argument.
    * A plain str is explanatory text, not a numbered formal assertion. It and
      its comments are appended, and the return value is None. LaTeX mode
      preserves raw strings (including generated diagrams) and escapes the
      literal contents of numbered expressions only.

    Expression recording updates _Exp and _expNo. Writing appends to _notebook and
    prints only when _par["printing"] is true. Reference lookup changes no proof
    state. Argument methods also populate _Exp with their hierarchical references,
    so a lookup can return an argument object as well as an expression.
    """
    if type(inp) is int:
        # Only actual integer selectors turn a top-level lookup into a
        # dotted reference. Missing dotted references still raise KeyError.
        path = [str(i) for i in inputs if type(i) is int]
        if not path:
            return _Exp.get(str(inp))
        return _Exp[".".join([str(inp), *path])]
    return _record_note(inp, inputs)


@_notebook_operation
def _record_note(inp, inputs):
    """Prepare and register a note under one stable allocation of numbers."""
    global _expNo
    result = None
    if type(inp)==argument:
        if not inp._closed or (inp._conclusion == N and not inp._exports_empty):
            status = _no_result if inp._closed else _in_progress
            result = inp._conclusion
            inp = status + _par["period"]
        else:
            inp = inp._conclusion
                
    newLine=_newParagraph()
    if type(inp) in (exp, list):
        listed = type(inp) is list
        if listed:
            expressions = [item for item in inp if type(item) is exp and isExp(item)]
            if not expressions:
                return None
        elif isExp(inp):
            expressions = [inp]
        else:
            return None

        title = "expressions title" if len(expressions) > 1 else "expression title"
        lines = [newLine + _par[title] + (_par["colon"] if listed else "")]
        for index, item in enumerate(expressions, _expNo):
            number = str(index)
            text = _numbered_expression(item)
            if listed:
                label = _par["brackets"][0] + number + _par["brackets"][1]
                lines.append(_line_with_text(label + _par["space"] + text))
            else:
                lines.append(_par["space"] + number + _par["colon"] + _line_with_text(text))
        lines.extend(_newLine() + "•" + _par["space"] + str(comment) for comment in inputs)
        entry = "".join(lines)
        _write_notebook(entry)
        # A failed write must not consume numbers or leave references behind.
        for index, item in enumerate(expressions, _expNo):
            _Exp[str(index)] = item
        _expNo += len(expressions)
        return expressions if listed else inp
    elif type(inp)==str:
        newLine=newLine+str(inp)+_par["space"]+"".join([_newLine()+'•'+_par["space"]+f'{i}' for i in inputs])
        _write_notebook(newLine)
        return result
# ============================================================================
# Expression grammar and lexical classifications
# ============================================================================

def _expression_cache(function=None, *, short_size=1024):
    """Cache frequent short expressions separately from growing proof states.

    Each node carries several tuples and offsets. Keeping thousands of complete
    trees for successive versions of a proof retains most of its history many
    times over. Limit long texts to the working pair (context and transcript).
    Apply this policy also to pins, declarations, signatures and token
    classification, since even a small result retains its full text key.
    The source length chooses the tier. All other arguments, including a
    signature's subtree, fixed names and comparison mode, remain in its key.
    Eviction never discards a proof step.
    """
    if function is None:
        return lambda f: _expression_cache(f, short_size=short_size)
    short = lru_cache(maxsize=short_size)(function)
    medium = lru_cache(maxsize=16)(function)
    long = lru_cache(maxsize=2)(function)

    @wraps(function)
    def cached(text, *args, **kwargs):
        size = len(text)
        cache = short if size <= 128 else medium if size <= 1024 else long
        if not args and not kwargs:
            return cache(text)
        return cache(text, *args, **kwargs)

    def cache_clear():
        for part in (short, medium, long):
            part.cache_clear()

    def cache_info():
        stats = [part.cache_info() for part in (short, medium, long)]
        return type(stats[0])(*map(sum, zip(*stats)))

    cached.cache_clear = cache_clear
    cached.cache_info = cache_info
    return cached


def isExp(data):
    """Return whether data is a syntactically valid ADA expression.

    Only exact str and exp objects are accepted. Square brackets must balance and
    no closing bracket may precede its matching opening bracket. Every other
    character is allowed literally. The empty string is valid.

    This checks bracket syntax only: it establishes neither a formula's truth nor
    the correctness of a proof transcript.
    """
    if type(data)!=exp and type(data)!=str:
        return False
    counter=0
    for i in range(0,len(data)):
        if data[i]==_lb:
            counter=counter+1
        if data[i]==_rb:
            counter=counter-1
        if counter<0:
            return False
    if counter!=0:
        return False
    return True
def isSVar(data):
    """True for one bracketed variable. [:] contains a rule, not a variable."""
    return (type(data) in (str, exp) and len(data) >= 3
            and data[0] == _lb and data[-1] == _rb and isVar(data[1:-1]))


def isVar(data):
    """A bracket-free name must contain at least one non-marker character.

    A nonempty word consisting solely of ! and : records structural blocks.
    A name such as a! or x:y remains ordinary, regardless of its binding.
    """
    return (type(data) in (str, exp) and bool(data)
            and _lb not in data and _rb not in data and bool(data.strip(_as + _im)))


def isToken(data):
    """Return whether data is a formula whose bracketed children are all empty.

    For example, "x", "F[]", and "[] relates to []" pass; "F[x]", the empty
    expression, and the statement "[][]" do not. This is a lexical formulator test.
    It also accepts bare structural formulas such as "[]:[]" and "@[]".

    Use _isDeclarationToken when an ordinary formulator that can declare a
    parameter or context name is required. This function does not check declaration
    availability, binding identity, or proof status.
    """
    if data==N or data=="" or isFor(data)==False:
        return False
    if type(data)!=str and type(data)!=exp:
        return False
#    if len(data)==0:
#        return False
    for c in range(0,len(data)):
        if data[c]==_lb and data[c+1]!=_rb:
            return False
    return True 
def isSta(data):
    """Return whether data is a valid statement.

    A statement is the empty expression or a concatenation of bracketed expressions,
    with no literal characters outside the outer brackets. Thus "", "[]", "[x]",
    and "[x][P[x]]" pass, while "P[x]" and "[x]:[y]" do not.

    Invalid bracket syntax and unsupported input types return False. This is a
    syntactic classification, not a test that the stated components are established.
    """
    if isExp(data)==False:
        return False  
    if data=="":
        return True
    if len(data)<2:
        return False        
    counter=0
    for i in range(0,len(data)):
        if data[i]==_lb:
            counter=counter+1
        elif data[i]==_rb:
            counter=counter-1
        elif counter==0:
            return False
    return True
def isValue(data):
    """Return whether data is one complete bracketed expression.

    A value has one surrounding pair of square brackets enclosing the whole input.
    Its contents may be empty, a formula, or another statement: "[]", "[x]", and
    "[[x][y]]" pass. Adjacent values such as "[x][y]", unbracketed text, malformed
    brackets, and unsupported input types return False.

    This is the single-atomic-statement test used when recognising cell boundaries.
    """
    if type(data)!=str and type(data)!=exp:
        return False
    if len(data)<2:
        return False
    d=0
    c=0
    for char in data:
        if char==_lb:
            d=d+1
        elif char==_rb:
            d=d-1
        if d<0:
            return False
        if d==0:
            c=c+1
        if c==2:
            return False
    if d!=0:
        return False
    return True
            
    
def isFor(data):
    """Return whether data is a valid expression that is not a statement.

    A variable, an applied ordinary formulator, an inference, and an argument-shaped
    formula can all satisfy this test. The empty expression is a statement and
    therefore returns False. Malformed syntax or unsupported types also return False.

    This broad classification includes bare formulators. Specialisation checks
    declaration availability and arity separately for a bare input.
    """
    if isExp(data)==False:
        return False
    elif isSta(data)==True:
        return False
    else:
        return True 

@_expression_cache(short_size=4096)
def _argument_shape(token):
    """The marker and width of each block of a reserved formulator.

    Only ! and : may have width zero. In !:[] the first block is empty.
    In ![]:[] it has one open position. Adjacent !s stand for separate
    blocks, including before a comment, subargument or closing selection.
    Keep the implicit ! only for an inference with written premises.
    """
    slot = _lb + _rb
    if not token or not token.endswith((slot, _as, _im)):
        return ()
    parts = token.split(slot)
    implicit = not parts[0]
    blocks = []
    for i, markers in enumerate(parts):
        if not markers and i:
            if i < len(parts) - 1:
                marker, width = blocks[-1]
                blocks[-1] = marker, width + 1
            continue
        # A marker followed immediately by another marker or the end
        # denotes the zero-component statement, never an open [].
        empty = markers if i == len(parts) - 1 else markers[:-1]
        for marker in empty:
            if marker not in (_as, _im):
                return ()
            blocks.append((marker, 0))
        if i < len(parts) - 1:
            marker = markers[-1] if markers else _as
            if marker not in (_as, _im, _na, _comment):
                return ()
            blocks.append((marker, 1))
    if implicit and not (len(blocks) == 2 and blocks[-1][0] == _im):
        return ()
    return tuple(blocks)


def _argument_children(node):
    """Exclude immediate comment components from declaration sites."""
    if _comment not in node.token:
        return node.children
    shape = _argument_shape(node.token)
    if not shape:
        return node.children
    children = []
    start = 0
    for marker, width in shape:
        if marker != _comment:
            children.extend(node.children[start:start + width])
        start += width
    return children


def _replacement_shape(token):
    """Recognise one or more slots followed by % and exactly one slot."""
    return (token.endswith(_replacement_marker + "[]") and len(token) >= 5
            and not token[:-3].replace("[]", ""))


def _semantic_token(token):
    """Expand an implicit ! for comparison, keeping source offsets literal."""
    if token.startswith(_lb) and _argument_shape(token):
        return _as + token
    return token


@_expression_cache(short_size=4096)
def _premise_count(token):
    """Read an inference's premise width from the argument's block structure."""
    blocks = _argument_shape(token)
    if not blocks or blocks[-1][0] != _im:
        return None
    if len(blocks) == 1:
        return 0
    if len(blocks) == 2 and blocks[0][0] == _as:
        return blocks[0][1]
    return None


def argumentBlocks(formula):
    """Return the root argument as (marker, statement) pairs in written order.

    For either [A][B]:[C] or ![A][B]:[C] this gives
    (('!', '[A][B]'), (':', '[C]')). With no premises, :[C] has just
    the conclusion block, whereas !:[C] starts with ('!', N).
    Children remain verbatim, including any
    nested arguments. A # block is a comment and contains a statement
    like any other line. Return () for other syntax. Like isArg, this
    reads the structure without asserting or checking a deduction.
    """
    nodes = _expressionStructure(formula)
    if not nodes:
        return ()
    children = nodes[0].children
    result = []
    start = 0
    for marker, width in _argument_shape(nodes[0].token):
        if not width:
            result.append((marker, N))
            continue
        first = nodes[children[start]].start - 1
        start += width
        last = nodes[children[start - 1]].end + 1
        result.append((marker, exp(formula[first:last])))
    return tuple(result)


def _inference_parts(formula):
    """Split the inference into statements without including its optional !."""
    nodes = _parsedExpression(str(formula))
    root = nodes[0]
    count = _premise_count(root.token)
    if count is None:
        raise ValueError("Expected an inference.")
    colon = (nodes[root.children[count]].start - 2
             if count < len(root.children) else len(formula) - 1)
    first = 1 if formula.startswith(_as) else 0
    return exp(formula[first:colon]), exp(formula[colon + 1:])


def isInf(formula):
    """Recognise the inference case of isArg, with local witness checks.

    A single conclusion block may be preceded by one assumption block.
    [P[a]]:[Q[a]] and ![P[a]]:[Q[a]] are the same inference. A leading
    colon has no premises. !:[P[a]] explicitly records an empty premise
    block. []:[P[a]] instead has an open premise slot. The final
    colon in [P[a]]: has no outputs. The rule : has no inputs or outputs.
    An outer statement wrapper, as in [:[P[a]]], is not part of the rule.

    A bare conclusion declares a fresh witness. A parameter or an outer
    declaration cannot be redeclared as a witness. Proof operations also
    check the external context and require evidence for the inference.
    """
    nodes = _expressionStructure(formula)
    return bool(nodes and _premise_count(nodes[0].token) is not None
                and _witness_scope(str(formula))[0] is None)


def isArg(formula):
    """Recognise the one reserved family, including inferences and fragments.

    This checks the shape of the root formulator. A malformed witness
    can still have argument syntax. No proof, closure or witness check
    is implied. Use isInf for locally well-scoped inferences.
    """
    nodes = _expressionStructure(formula)
    return bool(nodes and _argument_shape(nodes[0].token))


def _transcript_only(formula):
    """Exclude general transcripts where a formula or inference is expected."""
    nodes = _expressionStructure(formula)
    return bool(nodes and _argument_shape(nodes[0].token)
                and _premise_count(nodes[0].token) is None)


def _isDeclarationToken(expression):
    """Return whether expression is a bare ordinary declaration formulator.

    This refines isToken by excluding argument and replacement formulators.
    Variables and higher-arity bare ordinary formulators can declare parameters,
    context names, or selected witnesses; the operation that records the declaration
    determines its role. Conjunctors already fail isToken.

    A successful classification says nothing about freshness or existing origins;
    the argument checks these separately when recording and closing steps.
    """
    return isToken(expression) and not _argument_shape(expression) and not _replacement_shape(expression)
    
    
# ============================================================================
# Component extraction and raw synapsis construction
# ============================================================================

def nonemptyComponents(expression):
    """Return the nonempty contents of immediate bracketed components.

    The input can be any valid expression, including a formula with literal text
    between its immediate children. Each returned entry is an exp containing one
    child's complete contents, with that child's enclosing brackets removed.
    Order and repeated components are retained. Empty children are omitted.

    For example, "F[][x][[y]]" yields ["x", "[y]"]. Invalid input yields [].
    Use components when empty children must retain their positions.
    """
    comp = []
    if isExp(expression)==False:
        return comp
    current_comp = []
    depth = 0
    for char in expression:
        if char == _lb:
            if depth > 0:
                current_comp.append(char)
            depth += 1
        elif char == _rb:
            depth -= 1
            if depth > 0:
                current_comp.append(char)
            elif depth == 0 and current_comp:
                comp.append(exp(''.join(current_comp)))
                current_comp = []
        elif depth > 0:
            current_comp.append(char)
    return comp
def components(expression):
    """Return the contents of every immediate bracketed component in order.

    Each item is an exp with exactly the child's enclosing brackets removed.
    Nested structure, repeated components, and empty contents are preserved.
    Literal root text is ignored, so this works for statements and formulas:
    components("F[][x][[y]]") gives ["", "x", "[y]"].
    For proof selections use select(statement, position). Stripping the
    brackets of a group can change which fact end() or restate() requests.

    The empty expression and a bare variable have no components. Invalid input
    returns []. Unlike nonemptyComponents, this function retains empty children;
    deduction and structural reconstruction rely on that distinction.
    """
    comp = []
    if isExp(expression)==False:
        return comp
    current_comp = []
    depth = 0
    for char in expression:
        if char == _lb:
            if depth > 0:
                current_comp.append(char)
            depth += 1
        elif char == _rb:
            depth -= 1
            if depth > 0:
                current_comp.append(char)
            elif depth == 0:
                comp.append(exp(''.join(current_comp)))
                current_comp = []
        elif depth > 0:
            current_comp.append(char)
    return comp
def distinctComponents(expression):
    """Return immediate components with literal duplicates removed.

    The first occurrence of each component determines its position in the returned
    list of exp values. The empty component is retained when present. Equality here
    is exact string equality, not semantic equivalence under pins.

    Extraction follows components, including its empty-list result for invalid
    input. No brackets are added to the returned component contents.
    """
    return list(dict.fromkeys(components(expression)))


def _normalise_material(value, *, proof=False, strict=True):
    """Build statement text iteratively, checking every leaf and active path.

    A tuple concatenates its items. A list groups them, unless the only
    remaining child is a formula that already gets its own brackets. Proof
    inputs discard empty material before this decision. Raw construction
    keeps it as a position. Only toExp permits invalid leaves to disappear.
    """
    parts = []
    # One flag per completed child distinguishes a direct formula from
    # a statement or nested collection with identical normalised text.
    formulas = []
    active = set()
    pending = [(value, None, None)]
    while pending:
        item, opening, first = pending.pop()
        if opening is not None:
            active.remove(id(item))
            count = len(formulas) - first
            if proof and not count:
                parts.pop()  # The entire collection was empty.
                continue
            single = count == 1 and formulas[first]
            if not item or (isinstance(item, list) and not single):
                parts[opening] = _lb
                parts.append(_rb)
            del formulas[first:]
            formulas.append(False)
        elif isinstance(item, (list, tuple)):
            if id(item) in active:
                raise ValueError("An expression collection cannot contain itself.")
            active.add(id(item))
            # Reserve the opening bracket until the surviving children
            # are known. One final join avoids copying each nested group.
            pending.append((item, len(parts), len(formulas)))
            parts.append("")
            pending.extend((child, None, None) for child in reversed(item))
        elif isExp(item):
            if proof and not item:
                continue
            wrap = not item or not isSta(item)
            formulas.append(wrap)
            if wrap:
                parts.extend((_lb, item, _rb))
            else:
                parts.append(item)
        elif strict:
            if isinstance(item, str):
                raise ValueError("An expression collection contains an invalid expression.")
            raise ValueError("Supply an expression or a list/tuple of expressions.")
        elif not active:
            return ""
        else:
            # Invalid legacy leaves contribute no text but still count
            # as list entries when deciding whether to group the rest.
            formulas.append(False)
    return exp("".join(parts))


def toExp(inp=''):
    """Normalise one construction material to its statement representation.

    A formula is wrapped once; a nonempty statement keeps its existing brackets.
    An explicit empty string, empty tuple, or empty list contributes "[]". Tuples
    concatenate the normalised representations of their entries. Lists group those
    entries inside one extra bracket pair, except that a singleton formula or empty
    string is wrapped only once.

    Examples: ("a", "b") becomes "[a][b]"; ["a", "b"] becomes "[[a][b]]";
    ["F[]"] becomes "[F[]]"; ["[a][b]"] becomes "[[a][b]]".
    Valid normalisations return exp values.

    This low-level helper retains the plain empty-string fallback for an
    invalid leaf. Construction and proof operations raise ValueError instead.
    All three reject cycles but allow a shared acyclic collection. Calling
    construct with no material differs from explicitly passing empty material.
    """
    return _normalise_material(inp, strict=False)


def _state(lis):
    """Build a statement with one enclosing bracket pair per supplied component.

    lis is a sequence of valid expression components, or one str/exp component.
    A component that is itself a statement keeps its inner brackets and receives
    its own outer pair: _state(["[a][b]"]) gives "[[a][b]]". This prevents the raw
    synapsis absorption that direct tuple concatenation might otherwise permit.

    An empty sequence yields N (""). A single empty item yields NN ("[]"). Returns an
    exp, using N and the collection conventions of toExp. Invalid supplied leaves
    are rejected by construction. The input sequence is not modified.
    """
    if type(lis)==str or type(lis)==exp:
        lis=[lis]
    if len(lis)==0:
        return N
    else:
        return N(tuple([[i] for i in lis]))

def construct(constructor=0,*material):
    """Build an expression by synapsis at the constructor's original empty slots.

    constructor is a valid expression or a list of valid expression fragments to
    concatenate. Each material uses the grouping conventions of toExp and is used
    to fill the next slot not reserved by a dictionary entry. Dictionary materials
    map positive integer positions to values; positions start at one and count
    original "[]" occurrences from left to right, including nested slots. Booleans
    are not valid positions. Later dictionaries override earlier entries at the
    same position without consuming an ordinary material.

    Unspecified positions stay empty. Extra ordinary materials, or a specified
    position beyond the original slots, extend the expression to the right.
    Inserted material is never scanned again for slots during the same call.
    Statement material is absorbed according to synapsis: "F[][]" filled with
    "[a][b]" and "c" becomes "F[a][b][c]". This is distinct from logical
    specialisation, which retains a template slot's enclosing brackets.

    Returns a new exp without mutating the constructor or material collections.
    Invalid positions, invalid material leaves, invalid constructor-list items or
    an inference with a witness scope conflict raise ValueError.
    A non-list invalid constructor retains the legacy N fallback,
    after material validation. With no material, a valid constructor is unchanged;
    construct("") is empty while construct("", "") is "[]".
    """
    replacement = []
    arrangement = {}
    for item in material:
        if isinstance(item, dict):
            for position, value in item.items():
                if type(position) is not int or position < 1:
                    raise ValueError("Synapsis positions must be positive integers.")
                arrangement[position] = _normalise_material(value)
        else:
            replacement.append(_normalise_material(item))
    if type(constructor)==list:
        if not all(isExp(expr) for expr in constructor):
            raise ValueError("A constructor list must contain valid expressions.")
        constructor="".join(str(expr) for expr in constructor)
    elif isExp(constructor)==False:
        return N
    # Split the original constructor once: empty slots introduced by a
    # material value must never consume another material in this call.
    literals = str(constructor).split(_lb + _rb)
    result = [literals[0]]
    last_position = max(len(literals) - 1, max(arrangement, default=0))
    position = 1
    next_replacement = 0
    while position <= last_position or next_replacement < len(replacement):
        if position in arrangement:
            result.append(arrangement[position])
        elif next_replacement < len(replacement):
            result.append(replacement[next_replacement])
            next_replacement += 1
        else:
            result.append(_lb + _rb)
        if position < len(literals):
            result.append(literals[position])
        position += 1
    built = exp("".join(result))
    _check_inferences(built)
    return built
def optimizeStatement(statement):
    """Remove literal duplicates only when this preserves all argument positions.

    Keep the first copy of each slot-free component in its original order.
    Preserve every component with an open position, including a direct [].
    For example, "[][P[a]][][P[a]]" becomes "[][P[a]][]". Nested components
    are not flattened.

    This does not identify semantically equivalent but differently spelled
    components. A nonstatement input returns NN as the legacy fallback.
    """
    if isSta(statement)==False:
        return NN
    kept, seen = [], set()
    for component in components(statement):
        if not component or writtenOrder(component) or component not in seen:
            kept.append(_lb + component + _rb)
            seen.add(component)
    return exp(''.join(kept))

# ============================================================================
# Declared and occupied name inspection
# ============================================================================

def _bracketed(component):
    """Wrap one balanced component for inspection, retaining even a group or slot.

    Construction via _state would also check witness freshness. Inspection
    must preserve the text of an invalid inference so that it can be examined.
    """
    return exp(_lb + component + _rb)


def values(expression):
    """Return each immediate component as a separately stated expression.

    For a valid expression, the result is a list of exp values, each retaining an
    outer bracket pair around one component. Nested statements remain one grouped
    value, and an empty component becomes "[]". For example, "F[x][[y]]" gives
    ["[x]", "[[y]]"]. Use select(statement, *positions) to choose one or
    more such values by their positions starting at 1.

    A valid expression with no components yields []. Invalid input has the legacy
    NN return value instead of a list. This is an inspection/construction helper,
    not a deduction from the expression.
    """
    if isExp(expression)==False:
        return NN
    return [_bracketed(item) for item in components(expression)]


def select(statement, *positions):
    """Select stated components by position, counting from 1.

    Keep the enclosing brackets, order and repetitions requested. For
    v = "[P[a]][[P[a]]]", select(v, 2) gives "[[P[a]]]" and select(v, 2, 1)
    gives "[[P[a]]][P[a]]". Each slot counts as one component and stays "[]".
    Supply a statement and at least one in-range positive integer position.
    Invalid requests raise ValueError. The returned exp is syntax only.
    Pass it to restate() or end() for the usual evidence and scope checks.
    """
    if not isSta(statement):
        raise ValueError("Select components from a valid statement.")
    items = components(statement)
    if not positions or any(type(i) is not int or not 1 <= i <= len(items)
                            for i in positions):
        raise ValueError("Supply one or more valid component positions starting at 1.")
    return exp("".join(_bracketed(items[i - 1]) for i in positions))


def contextVars(expression):
    """List distinct immediate variable declarations in first-occurrence order.

    Only immediate bracketed component contents satisfying isVar are selected;
    nested variables and higher-arity formulators are not included. For example,
    "[x][P[]][P[y]]" gives ["x"]. Entries retain the exp type from components.

    The same extraction works on a formula's immediate children, including children
    on both sides of an inference. This describes a syntactic context at that root,
    not all externally fixed names in an enclosing argument. Invalid input yields [].
    """
    return list(dict.fromkeys(c for c in components(expression) if isVar(c)))

def contextTokens(expression):
    """List distinct immediate ordinary-formulator declarations in source order.

    Selects components satisfying _isDeclarationToken, including variables and
    higher-arity bare formulators, while excluding argument formulators.
    Nested declarations and comment components are not returned. An
    assumption can declare parameters and a conclusion
    can introduce fresh witnesses.

    Entries are exp values; literal duplicates are removed. Invalid input yields [].
    This helper identifies declaration spellings. It does not determine whether a
    declaration's origin is an arbitrary parameter or a selected witness.
    """
    # Preserve the first occurrence of each declaration without scanning
    # the list of earlier names for every component.
    if isinstance(expression, str) and _comment in expression:
        nodes = _expressionStructure(expression)
        if nodes and _comment in nodes[0].token:
            return list(dict.fromkeys(exp(nodes[i].token) for i in _argument_children(nodes[0])
                                      if nodes[i].bare and not _fixedSemanticToken(nodes[i].token)))
    return list(dict.fromkeys(c for c in components(expression) if _isDeclarationToken(c)))


def _context_tokens(context, *, declarations_only=False):
    """Read a single name, a statement, or an iterable of ordinary names.

    Only immediate declarations in a context statement are ambient pins.
    For explicit witness selection every supplied component must be a name.
    In particular an exp is a string, never a sequence of individual pins.
    """
    if isinstance(context, str):
        if isSta(context):
            if not declarations_only:
                return set(contextTokens(context))
            context = components(context)
        else:
            context = (context,)
    try:
        names = set(context)
    except TypeError as exc:
        raise ValueError("Supply a name, a statement or an iterable of names.") from exc
    if any(not _isDeclarationToken(name) for name in names):
        raise ValueError("Each supplied name must be an ordinary formulator.")
    return names


def reservedTokens(expression):     
    """Return every ordinary node token in preorder, retaining repeated occurrences.

    The immutable structural parser supplies the tokens. Statement heads
    and argument formulators are excluded. Both zero-arity variables
    and higher-arity ordinary formulators are included. The root is included when
    ordinary, and every entry is an exp.

    The result is an occurrence list, not a deduplicated set and not a declaration
    list. Its main use is collecting spellings that fresh names must avoid.
    Invalid input returns [].
    """
    if isExp(expression)==False:
        return []
    return [exp(node.token) for node in _expressionStructure(expression)
            if not _fixedSemanticToken(node.token)]

def nonContTokens(expression):
    """Return ordinary token occurrences not declared by immediate components.

    Starts with reservedTokens(expression) and removes every occurrence whose
    complete spelling is present in contextTokens(expression). Order and remaining
    duplicates are preserved. Invalid input consequently yields [].

    This is a name-collection helper for hygiene. It does not itself partition
    independent pin groups; _freshen_local_groups performs that structural work.
    """
    declared = set(contextTokens(expression))
    return [t for t in reservedTokens(expression) if t not in declared]

def reservedVars(expression):     
    """Return the distinct zero-arity variable spellings occurring in an expression.

    A bare whole-expression variable is returned as a one-element list. Otherwise
    the scan collects nonempty bracketed leaf contents in their encounter order,
    without duplicates. Literal pieces of a higher-arity formulator are not counted
    as separate variables, and empty cells are omitted. Entries are exp values.

    For example, "F[x][G[y]][x]" gives ["x", "y"], while the root token "F[][][]"
    does not add "F". Invalid input returns []. This reads spellings without deciding
    which occurrences share pins.
    """
    if not isExp(expression):
        return []
    if isVar(expression):
        return [exp(expression)]
    # Only the most recent opening bracket can still begin a leaf. A
    # closing bracket ends that possibility for all enclosing cells too.
    variables = {}
    start = None
    for i, char in enumerate(expression):
        if char == _lb:
            start = i + 1
        elif char == _rb:
            if start is not None and start < i:
                variables[expression[start:i]] = None
            start = None
    return [exp(name) for name in variables if isVar(name)]

# ============================================================================
# Fresh-name allocation and pin-preserving renaming
# ============================================================================

class _ScopedNames:
    """Append-only spellings with a separate opening boundary at each level.

    Membership visits only the enclosing blocks. Intersections and differences
    iterate the small set of names in a formula, never the whole vocabulary.
    Growing an ancestor cannot change the answer for an existing child.
    """
    __slots__ = ("local", "parent", "limit")

    def __init__(self, parent=None):
        self.local = {}
        self.parent = parent
        self.limit = len(parent.local) if parent is not None else 0

    def add(self, name):
        self.local.setdefault(name, len(self.local))

    def update(self, names):
        for name in names:
            self.add(name)

    def inherited(self, name):
        scope = self
        while scope.parent is not None:
            position = scope.parent.local.get(name)
            if position is not None and position < scope.limit:
                return True
            scope = scope.parent
        return False

    def __contains__(self, name):
        return name in self.local or self.inherited(name)

    def __and__(self, names):
        return {name for name in names if name in self}

    __rand__ = __and__

    def __rsub__(self, names):
        return {name for name in names if name not in self}


class _NameHistory:
    """Remember only suffixes ruled out by permanent names in a proof.

    The candidate that is free on one step can be used again if that step
    fails or its result omits the name. Temporary exclusions must therefore
    never advance the saved starting point past a gap. Each stored pair
    gives the number of local spellings needed to rule out a prefix of
    suffixes, and the first suffix still to check. A child can reuse those
    results only up to its own opening boundary.
    """
    def __init__(self, parent=None, *, shared=()):
        self.parent = parent
        self.literals = _ScopedNames(parent.literals if parent is not None else None)
        # When embedding a proof, private exclusions supplement all current
        # public spellings. Each search retains its own suffix positions.
        self.shared = shared
        self.starts = {}

    def reserve(self, tokens):
        self.literals.update(t.replace(NN, "") for t in tokens)

    def start(self, name):
        """Find the most recent search position visible in this block."""
        scope, limit = self, None
        while scope is not None:
            entries = scope.starts.get(name)
            if entries:
                if limit is None or entries[-1][0] <= limit:
                    return entries[-1][1]
                stop = _bisect_left(entries, (limit + 1,))
                if stop:
                    return entries[stop - 1][1]
            limit, scope = scope.literals.limit, scope.parent
        return 1

    def _advance(self, name, candidate, counter):
        # Earlier suffixes may have been reserved later than this one.
        # Keep the largest required boundary for the complete prefix.
        entries = self.starts.setdefault(name, [])
        required = self.literals.local.get(candidate, -1) + 1
        if entries and required <= entries[-1][0]:
            entries[-1] = (entries[-1][0], counter + 1)
        else:
            entries.append((required, counter + 1))

    def blocked(self, name, candidate, counter):
        if candidate not in self.literals and candidate not in self.shared:
            return False
        if counter != self.start(name):
            return True  # An earlier candidate was excluded only temporarily.
        self._advance(name, candidate, counter)
        # A child may be the first to search names declared by hand. Let
        # siblings reuse the work only where an ancestor independently
        # rules out the entire prefix. Skip intervening blocks in one pass.
        scope = self.parent
        while scope is not None and name not in scope.starts and candidate not in scope.literals.local:
            scope = scope.parent
        if scope is not None and counter == scope.start(name) and candidate in scope.literals:
            scope._advance(name, candidate, counter)
        return True


class _FixedNames(_ScopedNames):
    """Index the literal spellings which can bind inside a closed subproof."""
    __slots__ = ("history",)

    def __init__(self, parent=None):
        super().__init__(parent)
        self.history = _NameHistory(parent.history if parent is not None else None)

    def add(self, name):
        super().add(name)
        self.history.literals.add(name.replace(NN, ""))


_source_subscripts = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")


def _source_stem(token):
    """Undo generated suffixes before the first slot, retaining its entire tail."""
    head, slot, tail = token.partition("[")
    # A numeric suffix may itself have been freshened in a containing proof.
    base = head.rstrip("'0123456789")
    if not base or "'" not in head[len(base):]:
        return token
    stem = base + slot + tail
    return stem if _isDeclarationToken(stem) else token


def _source_letters(stem, start):
    """Try a plain letter first, then indexed names of exactly the same arity."""
    head, slot, tail = stem.partition("[")
    pool = "xyzuvwabcdefghijklmnopqrst"
    if len(head) == 1 and head in pool:
        i = pool.index(head)
        letters = pool[i:] + pool[:i]
    else:
        letters = (head,)
    while True:
        if start < len(letters):
            name = letters[start]
        else:
            name = head + str(start - len(letters) + 1).translate(_source_subscripts)
        start += 1
        yield name + slot + tail, start


def _proof_stem(token):
    """Keep indices flat even after repeated discharge of a subproof."""
    head, slot, tail = _source_stem(token).partition("[")
    base = head.rstrip("₀₁₂₃₄₅₆₇₈₉")
    stem = base + slot + tail
    if not base and not _isDeclarationToken(stem):
        stem = head[:1] + slot + tail
    return stem


def _proof_spelling(token, exclude, literals, cursors, history):
    """Choose a fresh ordinary spelling, preserving every slot and the tail.

    Only generated names are normalised. Keep one monotonically increasing
    cursor per *candidate sequence*, even when a copied binder was already
    indexed. The persistent cursor skips only permanently reserved literals.
    Temporary exclusions apply for the duration of this allocation batch.
    """
    stem = _proof_stem(token)
    first = history.start(stem)
    if cursors is not None:
        first = max(first, cursors.get(stem, 1))
    # Preserve the base letter for the author's next declaration.
    # In particular, a collision on x must never consume a free y.
    prefix, sep, suffix = stem.partition("[")
    counter = first
    while True:
        candidate = prefix + str(counter).translate(_source_subscripts) + sep + suffix
        literal = candidate.replace(NN, "")
        if (not history.blocked(stem, literal, counter) and candidate not in exclude
                and literal not in literals and not _fixedSemanticToken(candidate)):
            if cursors is not None:
                cursors[stem] = counter + 1
            return exp(candidate)
        counter += 1


def _rewriteVar(oldName, exclude=(), literal_exclude=(), *, cursors=None, history=None):
    """Choose an available variable spelling without registering it.

    oldName is kept if it is a valid variable not in exclude; an invalid oldName
    first becomes "x". On a collision, append prime marks up to the configured _pm
    threshold, counting primes already at the end of the requested name. After that,
    try the original spelling followed by _ss and successive integers from zero.

    Check both exclusion collections without copying them. A caller allocating
    several names can pass a cursor dictionary shared only while its occupied
    sets grow. It must reserve each result before the next allocation.
    For proof steps, history selects short names instead of prime suffixes.
    """
    if not isVar(oldName):
        oldName = "x"
    if oldName not in exclude and oldName not in literal_exclude:
        return exp(oldName)
    if history is not None:
        return _proof_spelling(oldName, exclude, literal_exclude, cursors, history)
    trailing = len(oldName) - len(oldName.rstrip(_pr))
    primes = max(0, _pm - trailing)
    counter = cursors.get(oldName, 1) if cursors is not None else 1
    while True:
        suffix = _pr * counter if counter <= primes else _ss + str(counter - primes - 1)
        candidate = oldName + suffix
        if candidate not in exclude and candidate not in literal_exclude:
            if cursors is not None:
                cursors[oldName] = counter + 1
            return exp(candidate)
        counter += 1


def _rewriteRootToken(expression,exclude=[]):
    """Freshen only an ordinary root token, keeping its complete arguments intact.

    Rejects invalid expressions with ValueError. For a statement or an argument
    formulator at the root, returns the expression unchanged. Otherwise
    _rewriteToken chooses a root spelling outside exclude, and the original immediate
    children are reconstructed with explicit list grouping so nested statements
    are not absorbed or flattened.

    Returns an exp. No descendant token is renamed, no fact is recorded, and the
    caller is responsible for whether this syntactic change is appropriate.
    """
    if not isExp(expression):
        raise ValueError("A root can only be renamed in a valid expression.")
    expression = exp(expression)
    token = expression.rootToken()
    if not _isDeclarationToken(token):
        return expression
    replacement = _rewriteToken(token, exclude)
    return replacement(*[[c] for c in components(expression)])

def _rewriteToken(name, exclude=(), literal_exclude=(), *, cursors=None, history=None):
    """Choose a token spelling outside exact and bracket-erased exclusions.

    name must satisfy isToken, with the empty string also accepted as a special
    identity case. If neither the full token nor its literal spelling with "[]"
    removed is excluded, return it unchanged as an exp. Other invalid inputs raise
    ValueError.

    With a proof history use short letters or indexed names. Otherwise
    _rewriteVar supplies primes or a numeric suffix. For a token
    with slots, insert a suffix immediately before its first slot, preserving arity
    and the remaining literal/slot arrangement. Generated candidates must avoid
    both exclusion collections and must not become argument formulators.
    The exclusion collections are read, not mutated. As in _rewriteVar,
    cursors may be shared for one growing collection of occupied names.

    The bracket-erased exclusion protects a local spelling across arities and slot
    arrangements. Callers select which ordinary groups need fresh names; this
    utility alone is not a semantics-preserving renaming or deduction rule.
    """
    if not isToken(name) or (_lb not in name and not isVar(name)):
        if name == "":
            return exp(name)
        raise ValueError("Only a formulator can be given a fresh name.")
    if not isinstance(exclude, (set, frozenset, _ScopedNames)):
        exclude = set(exclude)
    if not isinstance(literal_exclude, (set, frozenset)):
        literal_exclude = set(literal_exclude)
    if name not in exclude and name.replace(_lb + _rb, "") not in literal_exclude:
        return exp(name)
    if history is not None:
        return _proof_spelling(name, exclude, literal_exclude, cursors, history)
    if isVar(name):
        return _rewriteVar(name, exclude, literal_exclude, cursors=cursors)
    # Insert the suffix before the first slot so that arity is unchanged.
    split = name.index(_lb)
    prefix, suffix = name[:split], name[split:]
    counter = cursors.get(name, 1) if cursors is not None else 1
    while True:
        candidate = prefix + (_pr * counter if counter <= _pm
                              else _pr * _pm + str(counter - _pm)) + suffix
        literal = candidate.replace(NN, "")
        if (candidate not in exclude and literal not in literal_exclude
                and not _argument_shape(candidate) and not _replacement_shape(candidate)):
            if cursors is not None:
                cursors[name] = counter + 1
            return exp(candidate)
        counter += 1

def _freshen_local_groups(expression, fixed=(), occupied=None, selected=None,
                          occupied_literals=None, *, cursors=None, history=None,
                          retain=False):
    """Rename selected local pin groups injectively without changing expression shape.

    expression must be valid or ValueError is raised. fixed is a collection of
    complete context-token spellings that must remain unchanged. selected optionally
    limits freshening to a collection of token spellings; None selects every
    nonfixed ordinary token. Structural syntax is always left unchanged.

    Bindings are computed in the original tree. A shared group is identified by
    its outermost actual pin and complete token; an unpinned occurrence gets its
    own group even if another unpinned occurrence has the same spelling. Every
    selected group receives one fresh spelling, and different groups receive
    different spellings. All source spellings are reserved before allocation, so
    freshening can change a local name even without an external collision.
    With retain=True the first eligible group may keep its original literal
    when neither the surrounding history nor any other arity claims it.

    occupied and occupied_literals, when supplied, are mutable sets extended in
    place. They can be shared across multiple expansions to prevent later copies
    from reusing a fresh name. The latter set reserves bracket-erased spellings
    across arities. When omitted, local sets are created. An argument may
    supply its permanent exclusions in history, leaving only the current
    step's additions in the temporary sets. Returns a new exp with
    the original arguments, arities, and common-pin pattern; this is name hygiene,
    not term substitution or a new deduction.
    """
    nodes = _expressionStructure(expression)
    if not nodes:
        raise ValueError("Cannot freshen an invalid expression.")
    bindings = _pinBindings(expression)
    if not isinstance(fixed, (set, frozenset)):
        fixed = set(fixed)
    if cursors is None:
        cursors = {}
    if occupied is None:
        occupied = set()
    expression_tokens = {node.token for node in nodes
                         if not _fixedSemanticToken(node.token)}
    # Only self-contained groups on entry to a proof can retain their
    # original spelling. Reserve every source name before allocating any
    # alternatives, including names belonging to groups not yet visited.
    if retain:
        if history is None:
            history = _NameHistory()
        blocked = {t.replace(NN, "") for t in occupied | fixed}
        reusable = {t.replace(NN, "") for t in expression_tokens} - blocked
        if occupied_literals:
            reusable.difference_update(occupied_literals)
    occupied.update(expression_tokens)
    occupied.update(fixed)
    if occupied_literals is None:
        occupied_literals = {token.replace(_lb + _rb, "") for token in occupied}
    else:
        occupied_literals.update(token.replace(_lb + _rb, "")
                                 for token in expression_tokens | fixed)
    names = {}
    replacements = {}
    for index, node in enumerate(nodes):
        token = node.token
        if (_fixedSemanticToken(token) or token in fixed
                or (selected is not None and token not in selected)):
            continue
        pin = bindings[index]
        # None is not a shared binder. Each unpinned node must have its own
        # group, even when another such node uses the identical spelling.
        group = ("pin", pin, token) if pin is not None else ("occurrence", index)
        if group not in names:
            if retain:
                literal = token.replace(NN, "")
                if (literal in reusable and literal not in history.literals
                        and literal not in history.shared):
                    reusable.remove(literal)
                    names[group] = token
            if group not in names:
                names[group] = _rewriteToken(token, occupied, occupied_literals,
                                             cursors=cursors, history=history)
                occupied.add(names[group])
                occupied_literals.add(names[group].replace(NN, ""))
        replacements[index] = str(names[group])
    return _renderExpressionTokens(nodes, replacements)


def _embedded_transcript(proof, inherited, occupied, history):
    """Allocate private names as their pins open in a closed child.

    An outer declaration controls every descendant, even before its bare
    occurrence. Allocate all groups owned by that pin at entry. A spelling
    can be reused only after leaving its subtree. Unpinned occurrences
    have no such boundary and stay distinct throughout the transcript.
    The exported conclusion is allocated separately, outside these names.
    """
    nodes = _parsedExpression(str(proof))
    pins = _cachedPinBindings(str(proof))
    groups, edits, cursors = {}, {}, {}
    # All source spellings are unavailable throughout this one embedding.
    # Skip them once even if hundreds of siblings reuse the same stem.
    # This temporary index cannot reserve a name in the outer argument.
    history = _NameHistory(history)
    history.reserve(occupied)
    active = set()
    for index, node in enumerate(nodes):
        token = node.token
        if token in inherited or _fixedSemanticToken(token):
            continue
        pin = pins[index]
        if pin is None:
            name = _proof_spelling(token, occupied, active, cursors, history)
            history.literals.add(name.replace(NN, ""))
            occupied.add(name)
            edits[index] = name
        else:
            groups.setdefault(pin, {}).setdefault(token, []).append(index)

    # Only the active path constrains siblings. The enclosing conclusion
    # must also avoid the names of already closed subtrees in occupied.
    stack = []
    for pin, node in enumerate(nodes):
        if pin not in groups:
            continue
        entries = groups[pin]
        while stack and stack[-1][0] <= nodes[pin].start:
            _, literal, stem, previous = stack.pop()
            active.remove(literal)
            cursors[stem] = previous
        for token, indices in entries.items():
            stem = _proof_stem(token)
            previous = cursors.get(stem, 1)
            name = _proof_spelling(token, (), active, cursors, history)
            literal = name.replace(NN, "")
            stack.append((nodes[pin].end, literal, stem, previous))
            active.add(literal)
            occupied.add(name)
            for index in indices:
                edits[index] = name
    return _renderExpressionTokens(nodes, edits)


def rewriteExp(resTokens,expression,contTokensOnly=True):
    """Freshen conflicting token spellings while retaining their original pin groups.

    resTokens supplies one name, a context statement or an iterable of names
    to avoid, and expression must be valid. When
    contTokensOnly is true, conflict selection starts with the expression's immediate
    declaration spellings. When false, it starts with all ordinary token occurrences.
    Only spellings that also occur in resTokens are selected for freshening.

    _freshen_local_groups then renames the selected occurrences by their actual
    groups, so repeated spellings with independent pins can receive different fresh
    names. Unselected spellings remain as written. Returns an exp and does not
    mutate the supplied collection. Invalid expression syntax raises ValueError.

    This helper preserves binding structure within the supplied expression; the
    caller determines which external names must be protected or avoided.
    """
    if not isExp(expression):
        raise ValueError("Cannot rename an invalid expression.")
    conflicts = _context_tokens(resTokens)
    tokens = (contextTokens(expression) if contTokensOnly
              else reservedTokens(expression))
    occupied = conflicts | set(reservedTokens(expression))
    selected = set(tokens) & conflicts
    return _freshen_local_groups(expression, occupied=occupied, selected=selected)

# ============================================================================
# Literal/statement decomposition and raw Forest formatting
# ============================================================================

def decomposeFor(formula):  
    """Split a formula into alternating maximal literal and statement runs.

    Returns [literal_runs, statement_runs, starts_with_literal]. Literal runs are
    the maximal nonbracket text at the root, and statement runs are maximal adjacent
    runs of complete immediate bracketed components. Nested contents are retained
    verbatim. The list entries are ordinary strings.

    For example, "A[x][y]B[z]" gives
    [["A", "B"], ["[x][y]", "[z]"], True].
    "[x][y]:[z]" gives [[":"], ["[x][y]", "[z]"], False].
    The aligned runs distinguish a root inference colon from text inside a child.

    A nonformula, including a statement or malformed expression, returns
    [[], [], False]. This is structural decomposition, not semantic interpretation.
    """
    if isFor(formula)==False:
        return [[],[],False]
    statements=[]
    variables=[]
    statBuilder=''
    varBuilder=''
    varFirst=True
    i=0
    while i in range(0,len(formula)):
        if formula[i]==_lb:
            if i==0 and varBuilder=='':
                varFirst=False
            if varBuilder!='':
                variables.append(varBuilder) 
            varBuilder=''
            s=_lb
            d=1
            j=i+1
            while j in range(i+1,len(formula)) and d>0:
                if formula[j]==_lb:
                    d=d+1
                elif formula[j]==_rb:
                    d=d-1
                s=s+formula[j]
                j=j+1
            statBuilder=statBuilder+s
            i=j
        else:
            if statBuilder!='':
                statements.append(statBuilder)
            if formula[i]!=_rb:
                varBuilder=varBuilder+formula[i]
            statBuilder=''
            i=i+1
    if statBuilder!='':
        statements.append(statBuilder)
    if varBuilder!='':
        variables.append(varBuilder)        
    return [variables,statements,varFirst]

def tree(tree='',space=0.5):
    """Render raw bracketed Forest input as one or more LaTeX trees.

    Each top-level bracketed component supplies a separate Forest root. Text
    outside those components is not used as a root label. If there are no
    components, the entire input becomes one node, so a bare label and the
    empty expression both have a defined rendering. Invalid expression input
    is replaced by a node containing an error message.

    The space argument is the horizontal gap, in centimetres, between roots.
    Return a plain string of LaTeX; this function neither prints nor records
    it in the notebook. This is the older raw Forest interface. Use
    exp.tokenTree() to display the actual token structure of an ADA expression.
    """

    if not isExp(tree):
        tree = "error: expression expected"
    trees = values(tree) or [_bracketed(tree)]
    output='\\medskip'
    for i in range(0,len(trees)-1):
        output=output+"\\medskip\\begin{forest} baseline=(current bounding box.north) baseline, for tree={grow'=north, draw, rectangle, fill=white}"
        output=output+trees[i]+'\\end{forest}\\hspace{'+str(space)+'cm}'
    output=output+"\\begin{forest} baseline=(current bounding box.north) baseline, for tree={grow'=north, draw, rectangle, fill=white}"
    output=output+trees[len(trees)-1]+'\\end{forest}'
    return output

# ============================================================================
# Structural parsing, actual pins, and semantic identity
# ============================================================================

# Nodes are immutable and indexed in preorder.  ``cell`` uses the same bracket
# coordinates as exp.cells(); ``start:end`` is the node's unbracketed content.
_ExpressionNode = namedtuple(
    "_ExpressionNode", "token children parent start end cell bare"
)


@_expression_cache(short_size=4096)
def _fixedSemanticToken(token):
    """Fix statement heads, argument formulators and replacement formulators."""
    return (not token.replace(_lb + _rb, "") or bool(_argument_shape(token))
            or _replacement_shape(token))


@_expression_cache
def _parsedExpression(text):
    """Parse validated expression text into an immutable preorder node tuple.

    A stack scans the text once. Opening a bracket creates a child frame;
    closing it finalises that child. This avoids recursive descent and
    therefore does not impose Python's recursion limit on expression depth.
    The caller must supply balanced expression text; validation belongs in
    _expressionStructure().

    Each _ExpressionNode contains:
        token: Literal root text with each immediate argument replaced by [].
        children: Child indices in left-to-right order.
        parent: Parent index, or -1 for the root.
        start, end: The half-open slice of the node's unbracketed contents.
        cell: Opening-bracket rank from the left and closing-bracket rank
            from the right, both one-based; the root uses (0, 0).
        bare: Whether all immediate children are empty. Leaves satisfy this
            condition as well, so structural tokens must be excluded when
            using this flag to recognise ordinary declarations.

    Even empty text has a root node spanning [0:0]. Mutable construction
    frames are discarded; cached callers share only the immutable result.
    """
    # Mutable frames are discarded after building the immutable node tuple.
    frames = [[[], [], -1, 0, 0]]
    nodes = [None]
    stack = [0]
    opened = 0
    closed = 0
    total = text.count(_lb)
    for position, char in enumerate(text):
        current = stack[-1]
        if char == _lb:
            frames[current][0].append(_lb + _rb)
            opened += 1
            child = len(frames)
            frames[current][1].append(child)
            frames.append([[], [], current, position + 1, opened])
            nodes.append(None)
            stack.append(child)
        elif char == _rb:
            index = stack.pop()
            parts, children, parent, start, left_cell = frames[index]
            nodes[index] = _ExpressionNode(
                "".join(parts), tuple(children), parent, start, position,
                (left_cell, total - closed),
                all(nodes[child].start == nodes[child].end for child in children),
            )
            closed += 1
        else:
            frames[current][0].append(char)
    parts, children, parent, start, left_cell = frames[0]
    nodes[0] = _ExpressionNode(
        "".join(parts), tuple(children), -1, 0, len(text), (0, 0),
        all(nodes[child].start == nodes[child].end for child in children),
    )
    return tuple(nodes)


def _expressionStructure(expression):
    """Validate an expression and return its immutable structural node tuple.

    Accept the same str/exp inputs as isExp(). Invalid input returns an empty
    tuple rather than entering the parser. Valid input is converted to plain
    str for the parser's cache key. The empty expression is valid and returns
    one root node, so an empty tuple consistently means invalid input.

    Node fields, ordering, and coordinate conventions are documented by
    _parsedExpression(). No expression text or proof state is changed.
    """
    if not isExp(expression):
        return ()
    return _parsedExpression(str(expression))


@_expression_cache
def _witness_scope(text):
    """Return (first conflict, witness names) in a balanced expression.

    A declaration in a conclusion must belong to this very inference.
    Test using parsed nodes so colon-like literal text and separate sibling
    scopes are never confused with shared pins. Ambient names are checked
    separately, outside the cache.
    """
    if _im not in text:
        return None, frozenset()
    nodes = _parsedExpression(text)
    bindings = _cachedPinBindings(text)
    names = set()
    # Preorder makes this a linear scan even for deeply nested rules.
    earliest = {}
    for index, node in enumerate(nodes):
        if bindings[index] is not None:
            earliest.setdefault((bindings[index], node.token), index)
    for index, node in enumerate(nodes):
        first = _premise_count(node.token)
        if first is None:
            continue
        for child_index in node.children[first:]:
            child = nodes[child_index]
            if not child.bare or _fixedSemanticToken(child.token):
                continue
            name = child.token
            # An outer pin wins even when the inner declaration is repeated.
            if bindings[child_index] != index:
                return name, frozenset()
            # Preorder indices before the first conclusion belong to the premise.
            if earliest[(index, name)] < node.children[first]:
                return name, frozenset()
            names.add(name)
    return None, frozenset(names)


def _check_inferences(expression, fixed=()):
    """Validate witness scope and keep replacement instructions out of evidence."""
    if ("]%[" in expression
            and any(_replacement_shape(n.token) for n in _parsedExpression(str(expression)))):
        raise ValueError("A replacement belongs in deduce and cannot serve as a fact.")
    if _im not in expression:
        return
    conflict, witnesses = _witness_scope(str(expression))
    if conflict is not None:
        raise ValueError(f"Witness {conflict!r} must be fresh in its inference.")
    if witnesses:
        overlap = {name for name in witnesses if name in fixed}
        if overlap:
            raise ValueError(f"Witness {min(overlap)!r} is already fixed in this context.")


@_expression_cache
def _cachedPinBindings(text):
    """Compute the controlling structural pin of every node in validated text.

    A parent is a pin for a token when one of its immediate children is a
    bare occurrence of that ordinary formulator. During an iterative preorder
    walk, outer_pins holds the first enclosing pin found for each token.
    An inner repeated declaration does not replace an outer common pin.

    The current node is classified before its own child declarations are
    installed. Thus a node does not bind its own root token merely because
    it has a matching bare child; those declarations govern descendants.
    A second stack entry removes only declarations introduced at that node
    after its children have been visited.

    Return a tuple aligned with _parsedExpression(text): each entry is the
    outermost controlling pin's node index, or None. Structural nodes and
    unpinned ordinary occurrences both use None; callers distinguish them
    with _fixedSemanticToken(). Equal unpinned spellings remain independent.

    This cached helper assumes validated text. External fixed-context names
    are handled separately by signature and renaming callers.
    """
    nodes = _parsedExpression(text)
    bindings = [None] * len(nodes)
    # The outermost declaration wins: an outer common pin still connects
    # occurrences when an inner node also has a bare child of that name.
    outer_pins = {}
    # Entry items carry None; exit items carry this scope's new names.
    # Exiting removes only those names, leaving outer common pins live.
    pending = [(0, None)]
    while pending:
        index, introduced = pending.pop()
        if introduced is not None:
            for token in introduced:
                del outer_pins[token]
            continue
        node = nodes[index]
        if not _fixedSemanticToken(node.token):
            bindings[index] = outer_pins.get(node.token)
        introduced = []
        for child in _argument_children(node):
            declaration = nodes[child]
            token = declaration.token
            if (declaration.bare and not _fixedSemanticToken(token)
                    and token not in outer_pins):
                outer_pins[token] = index
                introduced.append(token)
        pending.append((index, introduced))
        pending.extend((child, None) for child in reversed(node.children))
    return tuple(bindings)


def _pinBindings(expression):
    """Return each node's outermost actual pin index, or None when unpinned.

    The tuple is aligned with _expressionStructure(expression). Invalid
    expression input returns (). Valid empty input has one None entry.

    An ordinary binding group is identified by the pair (pin index, token).
    Two occurrences with None entries do not acquire a shared identity from
    having equal spelling. Logical and conjunctor nodes also have None,
    because their fixed structural meaning is classified separately.
    This wrapper validates input before using the cached pin walk.
    """
    if not isExp(expression):
        return ()
    return _cachedPinBindings(str(expression))


def _pinNodeIndices(nodes):
    """Return the preorder indices of every parent containing a declaration.

    The nodes argument is a parsed node sequence. A parent qualifies when an
    immediate child is bare and its token is an ordinary formulator. Return
    a tuple, with each parent included once even if it declares several names.

    This reports syntactic pin locations, including an inner repeated
    declaration beneath an outer common pin. It does not decide which pin
    controls a particular occurrence; use _pinBindings() for that question.
    The parsed nodes are read without modification.
    """
    return tuple(index for index, node in enumerate(nodes)
                 if any(nodes[child].bare
                        and not _fixedSemanticToken(nodes[child].token)
                        for child in _argument_children(node)))


def _comment_ranges(nodes):
    """Locate only complete # blocks of reserved argument formulators.

    A literal hash inside a longer ordinary formulator stays in place.
    Skip descendants once we discard a complete comment statement.
    """
    parts = []
    pending = [0]
    while pending:
        node = nodes[pending.pop()]
        shape = _argument_shape(node.token) if _comment in node.token else ()
        if not shape:
            pending.extend(reversed(node.children))
            continue
        # The spans can occur in nested proofs as well as on this line.
        pos = 0
        for marker, width in shape:
            if marker == _comment:
                begin = nodes[node.children[pos]].start - 2
                end = nodes[node.children[pos+width-1]].end + 1
                parts.append((begin, end))
            else:
                pending.extend(node.children[pos:pos+width])
            pos += width
    return sorted(parts)


def _without_comments(text, nodes):
    pieces = []
    start = 0
    for begin, end in _comment_ranges(nodes):
        pieces.append(text[start:begin])
        start = end
    return exp("".join(pieces) + text[start:])


def complexityUnits(expression):
    """Measure an ADA expression or argument in integer hundredths.

    Count the root and every child, including empty slots. A pin counts
    once for each distinct ordinary formulator declared by its immediate
    children. As in exp.pins(), each pin is measured locally, including
    a repeated declaration under an outer pin. A repeated spelling at
    the same pin still represents just one formulator there.

    An argument contributes its own transcript, with embedded subproofs.
    The inherited context, # comments, display annotations and search history
    are outside that expression. Invalid inputs raise ValueError.
    """
    if isinstance(expression, argument):
        expression = expression._logical_stat
    nodes = _expressionStructure(expression)
    if not nodes:
        raise ValueError("Expected a valid ADA expression or argument.")
    if _comment in expression:
        nodes = _expressionStructure(_without_comments(expression, nodes))
    units = len(nodes)
    for node in nodes:
        if len(node.children) < 2:
            continue
        declarations = {nodes[i].token for i in node.children
                        if nodes[i].bare and not _fixedSemanticToken(nodes[i].token)}
        if declarations:
            units += len(declarations) - 1
    return units


def complexity(expression):
    """Return the complexity of an expression or argument, at 0.01 per unit."""
    return complexityUnits(expression) / 100


def _subtreeNodes(nodes, root):
    """List the root and all descendant indices of a parsed subtree.

    The caller supplies a valid index root into nodes. Return a list in the
    same left-to-right preorder used by the full parser. Children are pushed
    in reverse order so the iterative stack visits the leftmost child first.
    No validation, parsing, or mutation is performed here.
    """
    pending = [root]
    result = []
    while pending:
        index = pending.pop()
        result.append(index)
        pending.extend(reversed(nodes[index].children))
    return result


@_expression_cache(short_size=4096)
def _cachedSubtreeSignature(text, root, context_tokens, *, proof=False):
    """Build the immutable comparison signature of a subtree in its full text.

    The caller supplies validated text, a valid preorder root index, and a
    normalised tuple of fixed context tokens. Preorder arities encode the
    ordered tree shape. Each node also receives one of these semantic labels:

        fixed: Structural syntax with any implicit assumption marker expanded.
        context: An ordinary token fixed by the supplied surrounding context.
        unpinned: An independent occurrence with no controlling actual pin.
        external: A pin outside this subtree, retaining the enclosing text,
            pin index, and token spelling.
        internal: An actual local group, numbered by first occurrence.

    Numbering internal groups removes accidental local-name differences
    while preserving their sharing pattern. Repeated 'unpinned' labels do
    not denote a shared binder: those nodes are independent occurrences.

    Fixed context names take precedence over internal declarations. External
    pin labels permit occurrence comparisons within the same full expression;
    cross-expression callers identify shared ambient names explicitly through
    context_tokens. Proof matching visits declarations first on each side
    of every inference, including those inside ordinary formulas and groups.
    Both traversals use the pins of the whole tree, never isolated children.
    The tuple is not a proof certificate.
    """
    nodes = _parsedExpression(text)
    bindings = _cachedPinBindings(text)
    rigid = set(context_tokens)
    indices = (_proof_nodes(nodes, bindings, root, rigid) if proof
               else _subtreeNodes(nodes, root))
    inside = set(indices)
    groups = {}
    signature = []
    # Preorder arities encode the ordered tree; labels add the fixed-name
    # and common-pin constraints needed to compare that tree's meaning.
    for index in indices:
        node = nodes[index]
        arity = len(node.children)
        token = node.token
        if _fixedSemanticToken(token):
            label = ("fixed", _semantic_token(token))
        elif token in rigid:
            label = ("context", token)
        else:
            pin = bindings[index]
            if pin is None:
                label = ("unpinned",)
            elif pin not in inside:
                # External pins may be compared only in the same enclosing
                # expression, unless explicitly supplied as rigid context.
                label = ("external", text, pin, token)
            else:
                group = (pin, token)
                if group not in groups:
                    groups[group] = len(groups)
                label = ("internal", groups[group])
        signature.append((arity, label))
    return tuple(signature)


def _signature_context(nodes, root, fixed):
    """Keep only fixed tokens tested by this subtree's signature.

    Both label selection and proof ordering consult complete node tokens.
    A cache key for a small fact need not retain the entire proof context.
    Pin bindings still come from the original, complete expression.
    """
    if not fixed:
        return ()
    subtree = nodes if root == 0 else (nodes[i] for i in _subtreeNodes(nodes, root))
    return tuple(sorted({node.token for node in subtree if node.token in fixed}))


def _subtreeSignature(expression, node=0, context_tokens=()):
    """Return a canonical structure-and-pin signature for one expression node.

    The node argument is a zero-based preorder index, with 0 selecting the
    whole expression. Internal binding groups are numbered independently
    of spelling. Actual pins outside the selected subtree retain their
    enclosing occurrence identity. Tokens in context_tokens are instead
    rigid by name, allowing comparison under a shared external context.

    Return None for invalid expression text, a non-integer/out-of-range node,
    or a context iterable that cannot be converted to a set. Otherwise
    return the immutable tuple produced by _cachedSubtreeSignature().
    Normalising the context also gives equivalent iterables the same cache
    key. The expression and caller's context collection are not changed.
    """
    nodes = _expressionStructure(expression)
    if not nodes or type(node) is not int or not 0 <= node < len(nodes):
        return None
    try:
        if not isinstance(context_tokens, (set, frozenset, _ScopedNames)):
            context_tokens = set(context_tokens)
        rigid = _signature_context(nodes, node, context_tokens)
    except (TypeError, ValueError):
        return None
    return _cachedSubtreeSignature(str(expression), node, rigid)


def _semanticSignature(expression, context_tokens=()):
    """Return the full-expression signature under the supplied fixed context.

    This is _subtreeSignature() with root node 0. It returns an immutable
    shape-and-pin tuple, or None on the validation failures described there.
    These signatures express structural semantic identity. Proof operations
    use _proof_signature to compare local declarations separately from facts.
    """
    return _subtreeSignature(expression, 0, context_tokens)


def _renderExpressionTokens(nodes, replacements):
    """Rebuild a parsed expression with simultaneous node-token replacements.

    nodes is a nonempty immutable parser result. replacements maps preorder
    node indices to replacement token strings; absent indices retain their
    original tokens. Emit literal fragments and brackets in reading order
    and join once. Each child keeps one enclosing bracket pair, without
    storing a copy of its entire rendered subtree at every ancestor.

    A replacement must have exactly as many [] slots as the node has children;
    otherwise raise ValueError. Callers supply valid token strings and decide
    whether the replacement preserves pins. This renderer checks arity, but
    does not perform capture avoidance or establish semantic equivalence.

    Return a new exp. Original nodes, replacement mappings, and expressions
    are unchanged; unused mapping keys have no effect.
    """
    pieces = []
    pending = [0]
    while pending:
        index = pending.pop()
        if isinstance(index, str):
            pieces.append(index)
            continue
        node = nodes[index]
        token = replacements.get(index, node.token)
        parts = token.split(_lb + _rb)
        if len(parts) != len(node.children) + 1:
            raise ValueError("A replacement token must preserve its arity")
        pieces.append(parts[0])
        for position in reversed(range(len(node.children))):
            pending.extend((parts[position + 1], _rb, node.children[position], _lb))
    return exp("".join(pieces))


def _separateExpressionTokens(expression, variables_only=False):
    """Give independently bound groups distinct spellings within one expression.

    Compute actual pins, then group ordinary nodes by (pin, token). Each
    unpinned node forms its own group, even when its spelling is repeated.
    The first group using a spelling keeps it; later independent groups get
    fresh same-arity tokens. All original ordinary tokens are reserved before
    renaming, so a newly chosen name cannot capture an existing group.

    With variables_only=True, only zero-arity ordinary variables are renamed;
    higher-arity formulators and structural syntax remain as written. This is
    the implementation behind exp.sepVars() and exp.sepTokens().

    Return a new exp while preserving the tree and common-pin pattern.
    Malformed expression text is returned as exp(expression) unchanged.
    No external fixed context is accepted: the grouping is intrinsic to the
    supplied expression.
    """
    nodes = _expressionStructure(expression)
    if not nodes:
        return exp(expression)
    bindings = _pinBindings(expression)
    used = {node.token for node in nodes if not _fixedSemanticToken(node.token)}
    cursors = {}
    names = {}
    seen_tokens = set()
    replacements = {}
    for index, node in enumerate(nodes):
        token = node.token
        if _fixedSemanticToken(token) or (variables_only and not isVar(token)):
            continue
        pin = bindings[index]
        group = ("pin", pin, token) if pin is not None else ("occurrence", index)
        if group not in names:
            if token not in seen_tokens:
                name = token
                seen_tokens.add(token)
            else:
                name = _rewriteToken(token, used, cursors=cursors)
                used.add(name)
            names[group] = name
        if names[group] != token:
            replacements[index] = names[group]
    return _renderExpressionTokens(nodes, replacements)


def semanticEquivalence(first, second, contextTokens=()):
    """Compare ADA expressions by ordered structure and actual pin relationships.

    Return True when the full-expression signatures agree. Corresponding
    nodes must have the same arity and fixed structural syntax. Local names
    may differ, provided their common-pin pattern is the same. Occurrences
    without a common pin remain independent even if their text is identical.

    contextTokens accepts one ordinary formulator, a statement with immediate
    declarations, or an iterable of ordinary formulator names. Those names
    must match literally and cannot be renamed as local groups. An iterable
    is consumed once, so a generator has the same meaning for both operands.

    For example, '[f[x]][f[y]]' and '[f[x]][g[y]]' match with no external pins;
    they do not match when 'f[]' is fixed by context. Invalid expressions
    or an invalid context return False.

    This is the language's structural semantic-identity test. For example,
    '[x]:[y]' and ':[y]' have different syntax even though, with x local,
    either can be cited in place of the other in a deduction. This function
    records no assumption, proof step, or notebook entry.
    """
    if not isExp(first) or not isExp(second):
        return False
    # A generator must describe the same context for both operands.
    try:
        context = _context_tokens(contextTokens)
    except (TypeError, ValueError):
        return False
    first_signature = _semanticSignature(first, context)
    second_signature = _semanticSignature(second, context)
    return first_signature is not None and first_signature == second_signature

# ============================================================================
# Presentation helpers for natural reduction
# ============================================================================

def formulateMultuple(statement):
     """Format statement components using the compact legacy 'multuple' style.

     A single statement-valued component is surrounded by parentheses. A
     single formula with fewer than two immediate arguments is returned
     directly; a more compound single formula retains a statement wrapper
     inside parentheses. Multiple components become comma-separated stated
     components inside parentheses, without spaces after commas.

     Return an exp containing presentation text. With no components, including
     invalid input whose components() result is empty, the result is '()'.
     The historical function spelling is retained for compatibility. This
     helper builds natural-display notation and performs no deduction.
     """
     return _format_multuple(components(statement), ",")


def _format_multuple(items, separator):
    if len(items) == 1:
        if isSta(items[0]):
            return exp("(" + items[0] + ")")
        if len(components(items[0])) < 2:
            return items[0]
    return exp("(" + separator.join(map(_bracketed, items)) + ")")

def formulateTuple(statement):
    """Format immediate components as compact tuple-style presentation text.

    A single component with no immediate bracketed arguments is returned
    with its statement wrapper and without outer parentheses. Otherwise
    return parenthesised, comma-separated stated components, with no spaces
    after commas. With no components, the result is '()'.

    Return an exp. The helper uses components() and therefore accepts its
    empty fallback for invalid input. It does not validate a proof or
    preserve all distinctions of the original formal notation.
    """
    items = components(statement)
    if len(items) == 1 and not components(items[0]):
        return _bracketed(items[0])
    return exp("(" + ",".join(map(_bracketed, items)) + ")")

def formulateList(statement):
    """Format immediate components as a natural-language list.

    Zero components produce empty exp text; one produces its stated form.
    Two components are joined by ' and '. Three or more are comma-separated
    with ', and ' before the final component. The two-component branch uses
    ordinary statement absorption without checking witness freshness.

    Return display text: the zero/one-component branches return exp, while
    concatenation in the other branches returns plain str. Invalid input
    inherits the empty components() fallback. No notebook or proof state is
    changed; this helper is used while constructing natural displays.
    """
    items = components(statement)
    if len(items) > 2:
        return ", ".join(map(_bracketed, items[:-1])) + ", and " + _bracketed(items[-1])
    if len(items) == 2:
        return toExp(items[0]) + " and " + toExp(items[1])
    return _bracketed(items[0]) if items else N
 
def formulateTupleList(statement):
    """Format components as a spaced tuple, with a compact singleton case.

    When there is exactly one formula component and none of its literal
    runs contains a space, return that component in a statement wrapper.
    Otherwise use parentheses around comma-and-space-separated stated
    components. No components produce '()'.

    Return an exp of presentation text. The space test is a display
    heuristic from decomposeFor(), not a semantic classification of words.
    Invalid input inherits components()'s empty fallback.
    """
    items = components(statement)
    if len(items) == 1 and isFor(items[0]):
        if all(" " not in part for part in decomposeFor(items[0])[0]):
            return _bracketed(items[0])
    return exp("(" + ", ".join(map(_bracketed, items)) + ")")

def formulateMultupleList(statement):
    """Format components using the spaced version of the legacy multuple style.

    Handle a singleton as formulateMultuple() does: a statement-valued
    component gets parentheses; a formula with fewer than two immediate
    arguments is returned directly; a more compound formula keeps its
    statement wrapper inside parentheses. Multiple components are stated,
    then joined by ', ' inside parentheses. No components produce '()'.

    Return an exp containing display notation. The historical spelling is
    retained, and invalid input follows components()'s empty fallback.
    This formatting helper does not assert any mathematical consequence.
    """
    return _format_multuple(components(statement), ", ")


# ============================================================================
# Validated logical specialisation at original template slots
# ============================================================================

def _local_declarations(nodes, pins, root, *, outputs=False):
    """Indices of declarations owned by this inference on the chosen side."""
    node = nodes[root]
    count = _premise_count(node.token)
    if count is not None:
        children = node.children[count:] if outputs else node.children[:count]
        for i in children:
            if nodes[i].bare and pins[i] == root:
                yield i


@_expression_cache
def _redundant_declarations(text):
    """Locate repeated local declarations and unused inputs before ambient checks.

    Keep the first declaration of a used input or a witness at its own pin.
    Every other occurrence controlled by an input pin counts as a use,
    including a bare premise of an inner rule. Distinct scopes can reuse
    a spelling. Repetitions of fixed conditions are handled by the caller.
    """
    nodes = _parsedExpression(text)
    pins = _cachedPinBindings(text)
    inputs, repeated = {}, set()
    for root, node in enumerate(nodes):
        if _premise_count(node.token) is None:
            continue
        for i in _local_declarations(nodes, pins, root):
            key = (root, nodes[i].token)
            if key in inputs:
                repeated.add(i)
            else:
                inputs[key] = i
        witnesses = set()
        for i in _local_declarations(nodes, pins, root, outputs=True):
            token = nodes[i].token
            if token in witnesses:
                repeated.add(i)
            witnesses.add(token)
    if inputs:
        declarations = repeated.union(inputs.values())
        used = {(pin, nodes[i].token) for i, pin in enumerate(pins)
                if pin is not None and i not in declarations}
        repeated.update(i for key, i in inputs.items() if key not in used)
    return frozenset(repeated)


def _omit_unused(rule, fixed, *, nested=False):
    """Omit redundant declarations of an inference or list of assertions.

    Application simplifies only the rule being used. For evidence comparison
    nested=True visits all inferences. Decide ownership in the original tree.
    A removed declaration has either a surviving same-pin declaration or no
    other use in its scope. No surviving occurrence can lose its owner.
    Never feed this comparison-only nested form to template instantiation.
    """
    text = str(rule)
    redundant = _redundant_declarations(text)
    if not redundant:
        return rule
    nodes = _parsedExpression(text)
    pieces, start = [], 0
    for i in sorted(redundant):
        node = nodes[i]
        if (nested or node.parent == 0) and node.token not in fixed:
            opening = node.start - 1
            parent = nodes[node.parent]
            # If the first premise disappears, omit its explicit ! too.
            # The remaining premises use the ordinary implicit notation.
            # With no premise left the result must start with : and never !:.
            if parent.token.startswith(_as) and i == parent.children[0]:
                opening = parent.start
            pieces.append(text[start:opening])
            start = node.end + 1
    return exp("".join(pieces) + text[start:]) if pieces else rule


def _proof_nodes(nodes, pins, root, fixed):
    """Visit inputs, hypotheses, outputs and facts in their respective orders.

    Only move declarations actually owned by the current inference. Inherited
    bare conditions and open positions keep their order among assertions.
    Keep ordinary children in order, but visit any inferences beneath them
    with the very same binding table and shared group numbering.
    """
    pending = [root]
    ordered = []
    while pending:
        index = pending.pop()
        node = nodes[index]
        ordered.append(index)
        count = _premise_count(node.token)
        if count is None:
            pending.extend(reversed(node.children))
            continue
        # Push the conclusion first so the premise is visited first.
        for side in (node.children[count:], node.children[:count]):
            declarations, assertions = [], []
            for i in side:
                child = nodes[i]
                if child.bare and pins[i] == index and child.token not in fixed:
                    declarations.append(i)
                else:
                    assertions.append(i)
            pending.extend(reversed(assertions))
            pending.extend(reversed(declarations))
    return ordered


def _proof_signature(component, fixed):
    """Use one scope-aware evidence record for a complete expression."""
    if _im in component:
        if not isExp(component):
            return None
        # Omit only local redundancies, before narrowing the cache key.
        text = str(_omit_unused(component, fixed, nested=True))
        rigid = _signature_context(_parsedExpression(text), 0, fixed)
        return _cachedSubtreeSignature(text, 0, rigid, proof=True)
    return _semanticSignature(component, fixed)


def evidenceEquivalence(first, second, contextTokens=()):
    """Compare complete, well-scoped expressions as evidence under shared pins.

    The context is supplied as for semanticEquivalence. Compare at every
    depth under enclosing and sibling pins. Preserve group boundaries, the
    order of conditions and facts, and the identities of fixed names.
    This neither proves the expressions nor admits them as templates.
    """
    if not isExp(first) or not isExp(second):
        return False
    try:
        fixed = _context_tokens(contextTokens)
        _check_inferences(first, fixed)
        _check_inferences(second, fixed)
    except (TypeError, ValueError):
        return False
    return _proof_signature(first, fixed) == _proof_signature(second, fixed)


def _missing_components(requested, context, fixed, *, hypotheses=False, known=()):
    """Check all requests under the same pins in a single pass over the facts.

    First consult any known proof signatures for these exact fixed pins.
    Search the remaining context only for outstanding signatures. Return components in
    their written order, including repetitions. An empty position never supplies
    evidence. A bare hypothesis also stays outstanding even if its name has
    been declared, whereas exp.restate may explicitly cite a declaration.
    """
    queries = []
    for component in requested:
        signature = None
        if component and not (hypotheses and _isDeclarationToken(component)):
            signature = _proof_signature(component, fixed)
        if signature is None or signature not in known:
            queries.append((component, signature))
    missing = {key for _, key in queries if key is not None}
    for fact in context:
        if not missing:
            break
        missing.discard(_proof_signature(fact, fixed))
    return [item for item, key in queries if key is None or key in missing]


def _available_component(component, context, fixed):
    """Match an established component. A slot itself supplies no evidence."""
    return not _missing_components((component,), context, fixed)


def _inference_parameters(expression, fixed, root=0):
    """List distinct input names controlled by the indicated inference node.

    Examine the complete expression before removing any declaration. Both
    an enclosing structural pin and an ambient name take precedence. The
    caller supplies the index of an inference, never a literal colon.
    """
    nodes = _expressionStructure(expression)
    pins = _pinBindings(expression)
    return list(dict.fromkeys(
        nodes[i].token for i in _local_declarations(nodes, pins, root)
        if nodes[i].token not in fixed
    ))


@_dataclass(frozen=True)
class Abstraction:
    """A named, simultaneous substitution input, distinct from ADA syntax.

    Construct with abstract(("x", "y"), "R[y][x]"). The parameters bind
    only in the body, including when the caller has a name spelled x or y.
    The surrounding pins and the target's uses are checked at application.
    """
    parameters: tuple
    body: str

    def __post_init__(self):
        if not isinstance(self.parameters, (tuple, list)):
            raise ValueError("Supply an ordered list or tuple of nullary parameters.")
        params = tuple(self.parameters)
        if (not params or not all(isVar(p) and _isDeclarationToken(p) for p in params)
                or len(set(params)) != len(params)):
            raise ValueError("Use distinct nullary formulator names in an abstraction.")
        body = self.body
        if isValue(body):
            body = body[1:-1]
        if not isFor(body) or _isDeclarationToken(body) or _transcript_only(body):
            raise ValueError("An abstraction needs one nonbare formula as its body.")
        _check_inferences(body, set(params))
        object.__setattr__(self, "parameters", params)
        object.__setattr__(self, "body", exp(body))

    def __str__(self):
        return "(" + ", ".join(self.parameters) + ") ↦ (" + self.body + ")"

    def __repr__(self):
        return f"ada.abstract({self.parameters!r}, {str(self.body)!r})"


def abstract(parameters, body):
    """Make a generalised input for apply, conclude or subInToken."""
    return Abstraction(parameters, body)


class _SlotMap(namedtuple("_SlotMap", "body positions")):
    """Immutable validated positional input, including during proof replay."""
    __slots__ = ()

    def __str__(self):
        return f"{self.body} at {list(self.positions)}"


@_dataclass(frozen=True)
class _FreeTemplate:
    """A plain input whose free positions need protection during freshening."""
    text: str
    body: str
    marker: str
    slots: tuple


def _input_body(value):
    if isinstance(value, _FreeTemplate):
        return value.text
    if isinstance(value, Abstraction):
        return value.body
    if isinstance(value, (list, tuple)) and len(value) == 2:
        return value[0]
    return value


def _map_kind(positions):
    if all(x < y for x, y in zip(positions, positions[1:])):
        return "standard"
    if len(set(positions)) == len(positions):
        return "permuting"
    if all(x <= y for x, y in zip(positions, positions[1:])):
        return "diagonal"
    return "abstract"


def specialisationPositions(token, supplied, context=()):
    """Return the one-based source positions used by a specialisation.

    The first argument is a bare formulator, for example R[][][]. The
    surrounding context declares the vocabulary of the replacement.
    A plain template takes a prefix or repeats a unary argument twice.
    An explicit pair (template, positions)
    specifies which original argument each successive free slot receives.
    For a named abstraction the sequence is read from its formal occurrences.
    This classifies the map only. Application still checks scope at each use.
    """
    if not _isDeclarationToken(token):
        raise ValueError("Supply an ordinary formulator as the parameter.")
    fixed = _context_tokens(context)
    value = _prepare_specialisation(token, supplied, fixed)
    return _checked_positions(token, value, fixed)


def _checked_positions(token, value, fixed):
    """Read a checked input without validating or applying the rule again."""
    if isinstance(value, Abstraction):
        indices = {p: i for i, p in enumerate(value.parameters, 1)}
        return tuple(indices[n.token] for n in _expressionStructure(value.body)
                     if n.token in indices)
    if isinstance(value, _SlotMap):
        return value.positions
    count = len(_free_slot_indices(_input_body(value), fixed))
    if count == 2 and writtenOrder(token) == 1:
        return (1, 1)
    return tuple(range(1, count + 1))


def specialisationKind(token, supplied, context=()):
    """Return the least class containing this argument selection.

    Strictly increasing maps are standard, other injections permuting,
    other nondecreasing maps diagonal, and all remaining maps abstract.
    A named input and a positional input can have the same argument pattern
    even when the placement of their arguments requires a named binder.
    """
    return _map_kind(specialisationPositions(token, supplied, context))


def _free_slot_count_allowed(arity, count):
    return count == arity or (arity == 1 and count in (0, 2))


def freeSlotSpecialisation(token, supplied, context=()):
    """Test one input against the FS convention, before checking actual uses.

    The form supplied matters. Even an explicit identity sequence or an
    equivalent named abstraction is outside FS. For a checked deduction,
    freeSlotsOnly also checks the original pins of the rule at every use.
    """
    if not isinstance(supplied, str) or not _isDeclarationToken(token):
        return False
    fixed = _context_tokens(context)
    try:
        value = _prepare_specialisation(token, supplied, fixed)
    except ValueError:
        return False
    return _free_slot_count_allowed(writtenOrder(token),
                                    len(_free_slot_indices(_input_body(value), fixed)))


def _check_abstract_use(nodes, pins, index, fixed):
    """Check the original use, even when an outer replacement discards it."""
    head = nodes[index]
    for i in head.children:
        argument = nodes[i]
        if argument.start == argument.end:
            raise ValueError(f"Cannot abstract {head.token!r} at an empty argument.")
        if argument.bare and pins[i] == index and argument.token not in fixed:
            raise ValueError(f"Cannot abstract {head.token!r} where it pins "
                             f"its own argument {argument.token!r}.")


def _prepare_specialisation(token, supplied, fixed):
    """Check one supplied name, template or abstraction for a parameter.

    supplied may be a name, a str/exp proposition, or [template, positions] (a list
    or tuple whose second item is a list or tuple). A single atomic-statement
    wrapper is accepted and removed. Name inputs denote an existing pin
    and follow the same position rules as ordinary templates. A plain
    replacement consumes a prefix or repeats a unary argument twice.
    An explicit list supplies one source
    position for each free slot. For a named abstraction, check its formal
    list and scope here. The caller checks each use under its original pins.

    Return the validated template. No proof state changes.
    """
    if isinstance(supplied, Abstraction):
        if len(supplied.parameters) != order(token):
            raise ValueError(f"The abstraction for {token!r} must match its arity.")
        body = supplied.body
        scope = (fixed & set(reservedTokens(body))) | set(supplied.parameters)
        _check_inferences(body, scope)
        for node, pin in zip(_expressionStructure(body), _pinBindings(body)):
            if pin is None and node.token not in scope and not _fixedSemanticToken(node.token):
                raise ValueError(f"Undeclared formulator {node.token!r} in abstraction.")
        return supplied
    arrangement = None
    if isinstance(supplied, (list, tuple)):
        supplied = tuple(supplied)
        if len(supplied) != 2 or not isinstance(supplied[1], (list, tuple)):
            raise ValueError("Use [template, [argument positions]] for an arrangement.")
        supplied, arrangement = supplied
        arrangement = tuple(arrangement)
    if not isExp(supplied):
        raise ValueError("A specialisation must be a valid expression.")
    if isSta(supplied):
        atoms = components(supplied)
        if len(atoms) != 1:
            raise ValueError("A specialisation must contain exactly one formula.")
        supplied = atoms[0]
    if not isFor(supplied):
        raise ValueError("Supply a proposition or an available formulator.")
    template = exp(supplied)
    # Inference syntax is structural even when all its positions are
    # open. The uniformity check below decides whether it can be supplied.
    if isToken(template) and _premise_count(template) is None:
        if _argument_shape(template):
            raise ValueError(f"{template!r} is reserved for argument transcripts "
                             "and cannot be declared as a formulator.")
        if template not in fixed:
            raise ValueError("A formulator input must be declared in the surrounding context.")
    return _validate_specialisation(token, template, arrangement, fixed)


def _instantiate_inference(rule, inputs, fixed, occupied, *, parameter=None, copies=None,
                           history=None, checked=None, origins=None):
    """Specialise local inputs, leaving every condition for the caller to check.

    Positional application uses premise order. The expression helper may
    instead identify one local parameter by its original spelling. In both
    cases, only that pin's direct input declarations disappear. Inner uses
    of the same pin are substituted, even in a nested premise.
    If requested, retain the validated immutable templates in input order.
    Preserve any nonstandard map for conditional replay and display.
    """
    parameters = _inference_parameters(rule, fixed)
    if parameter is not None:
        if parameter not in parameters:
            raise ValueError(f"{parameter!r} is not a local input of this inference.")
        parameters = [parameter]
    if len(inputs) > len(parameters):
        raise ValueError("Too many specialisations for the locally pinned inputs.")
    substitutions = {}
    skipped = []
    for i, (token, supplied) in enumerate(zip(parameters, inputs)):
        # N between positional inputs means no substitution at this pin.
        # Leave the declaration in scope until every actual map has acted.
        if (parameter is None and i + 1 < len(inputs)
                and isinstance(supplied, str) and not supplied):
            skipped.append(i)
            continue
        entry = _prepare_specialisation(token, supplied, fixed)
        substitutions[token] = entry
        occupied.update(reservedTokens(_input_body(entry)))
        if isinstance(entry, Abstraction):
            occupied.update(entry.parameters)
    abstracted = {t for t, entry in substitutions.items()
                  if isinstance(entry, (Abstraction, _FreeTemplate))}
    if abstracted:
        nodes, pins = _expressionStructure(rule), _pinBindings(rule)
        declarations = set(_local_declarations(nodes, pins, 0))
        for i, node in enumerate(nodes):
            if node.token in abstracted and pins[i] == 0 and i not in declarations:
                _check_abstract_use(nodes, pins, i, fixed)
    if checked is not None:
        # The proof records the entire input as supplied, including identity
        # lists. A protected free template replays from its plain spelling.
        for p in parameters[:len(inputs)]:
            entry = substitutions.get(p, N)
            checked.append(entry.text if isinstance(entry, _FreeTemplate) else entry)
    if skipped and copies is not None:
        # Preserve the correspondence between inputs and their fresh copies.
        copies.update((p, []) for p in parameters[:len(inputs)])

    # Every occurrence of a local input is controlled by the root pin.
    # Keep those tokens identifiable while separating all other local groups.
    if history is not None:
        # All earlier names already participate in freshness through history.
        # Only pins in the rule and the supplied inputs affect substitution.
        fixed = fixed & (occupied | set(reservedTokens(rule)))
    revised = _freshen_local_groups(rule, fixed | set(substitutions), occupied, history=history)
    if origins is not None:
        # Track local groups through hygienic freshening, independently of
        # how often an actual template uses its arguments.
        for before, after in zip(_expressionStructure(rule), _expressionStructure(revised)):
            if before.token in origins and before.token not in substitutions:
                origins[before.token].add(after.token)
    premise, conclusion = _inference_parts(revised)
    remaining = [c for c in components(premise) if c not in substitutions]
    source = exp(_state(remaining) + _im + conclusion)
    instance = _specialise_tokens(source, substitutions, fixed, occupied=occupied,
                                  copies=copies, history=history)
    if not skipped:
        return instance

    # Identify skipped pins by their fresh names. A single independent
    # use, even inside a nested inference, prevents omission. Keep any
    # trailing declarations in place for a subsequent partial application.
    names = _inference_parameters(revised, fixed)
    nodes = _parsedExpression(str(instance))
    unused = {nodes[j].token for j, redundant in _input_positions(str(instance), fixed)
              if redundant}
    omitted = set()
    for i in skipped:
        if names[i] not in unused:
            raise ValueError(f"Input {i+1} ({parameters[i]}) is still used after specialisation.")
        omitted.add(names[i])
    premise, conclusion = _inference_parts(instance)
    return exp(_state([c for c in components(premise) if c not in omitted]) + _im + conclusion)


def _fill_slots(template, arguments):
    """Insert whole arguments once, retaining each original slot's brackets."""
    pieces = template.split(_lb + _rb)
    if len(pieces) != len(arguments) + 1:
        raise ValueError("Supply one argument per template slot.")
    result = [pieces[0]]
    for argument, literal in zip(arguments, pieces[1:]):
        result.extend((_lb, argument, _rb, literal))
    return exp("".join(result))


@_expression_cache
def _slot_origins(text):
    """Pair each empty slot with the name whose first declaration owns it.

    None denotes a slot that always contributes to order. Ignore the ambient
    vocabulary here so the same parse works in each scope. The editor also
    uses these exact declarations for its per-position diagnostics.
    """
    nodes = _expressionStructure(text)
    pins = _pinBindings(text)
    # A use may precede its actual declaration in a different subtree.
    # Scan only direct bare children of their controlling pin. Reserve the
    # entire first such child, even when it has several slots.
    seen, protected, slots = set(), {}, []
    comments = iter(_comment_ranges(nodes)) if _comment in text else iter(())
    span = next(comments, None)
    for i, node in enumerate(nodes):
        while span and node.start >= span[1]:
            span = next(comments, None)
        if span and node.start >= span[0] and node.end < span[1]:
            continue
        if node.start == node.end:
            if node.parent >= 0:
                slots.append((i, protected.get(node.parent)))
        elif (node.bare and node.children and node.parent >= 0
              and pins[i] == node.parent):
            key = (node.parent, node.token)
            if key not in seen:
                seen.add(key)
                protected[i] = node.token
    return tuple(slots)


def _free_slot_indices(template, fixed):
    """Empty slots in reading order, except those at a first local declaration."""
    if NN not in template:
        return ()
    return tuple(i for i, name in _slot_origins(str(template))
                 if name is None or name in fixed)


def freeOrder(expression, context=()):
    """Compatibility spelling of order(expression, context)."""
    return order(expression, context)


def _fill_free_slots(template, arguments, slots, *, protected=False):
    """Fill a fresh copy at the previously identified nodes, retaining brackets."""
    if len(slots) != len(arguments):
        raise ValueError("Supply one argument per free template slot.")
    if not slots:
        return exp(template)
    if not protected and len(slots) == writtenOrder(template):
        return _fill_slots(template, arguments)
    # Freshening changes character offsets but preserves tree indices.
    nodes = _expressionStructure(template)
    pieces, start = [], 0
    for i, argument in zip(slots, arguments):
        slot = nodes[i]
        pieces.extend((template[start:slot.start], argument))
        start = slot.end
    pieces.append(template[start:])
    return exp("".join(pieces))


def _slot_preview(template, fixed, slots):
    """Fill just the free leaves with a fresh nullary for scope inspection."""
    marker = "slot"
    names = set(reservedTokens(template))
    while marker in names or marker in fixed:
        marker += "'"
    body = _fill_free_slots(template, (marker,) * len(slots), slots)
    return body, marker, (fixed & names) | {marker}


def _protect_free_slots(template, fixed, slots):
    """Keep slot leaves distinct from bare declarations and fresh witnesses.

    Insert a fresh, fixed leaf at the original tree indices. This changes
    neither their order nor the indices. The marker is internal and every
    occurrence is replaced in a single pass before admitting the instance.
    """
    nodes = _expressionStructure(template)
    for i in slots:
        parent = nodes[nodes[i].parent]
        count = _premise_count(parent.token)
        if count is not None and i in parent.children[count:]:
            raise ValueError("An argument position directly after a colon could "
                             "declare an already fixed name as fresh.")
    body, marker, scope = _slot_preview(template, fixed, slots)
    _check_inferences(body, scope)
    for node, pin in zip(_expressionStructure(body), _pinBindings(body)):
        if pin is None and node.token not in scope and not _fixedSemanticToken(node.token):
            raise ValueError(f"Undeclared formulator {node.token!r} in free-slot template.")
    return _FreeTemplate(template, body, marker, slots)


def _validate_specialisation(token, template, arrangement, fixed):
    """Validate every input, including unused and fully applied parameters."""
    slots = _free_slot_indices(template, fixed)
    arity = writtenOrder(token)  # the target is a bare formulator
    if arrangement is None:
        if arity == 1 and len(slots) == 2:
            return _protect_free_slots(template, fixed, slots)
        if len(slots) > arity:
            limit = 2 if arity == 1 else arity
            raise ValueError(
                f"Specialising {token!r} has too many open argument positions. "
                f"Expected at most {limit} free template slots, "
                f"found {len(slots)}. Supply explicit positions to repeat an argument.")
    elif (len(arrangement) != len(slots)
          or any(type(i) is not int or not 1 <= i <= arity for i in arrangement)):
        raise ValueError(
            f"Specialising {token!r} requires one source index per free template slot "
            f"for its open argument positions. Expected {len(slots)} integer indices "
            f"from 1 to {arity}.")
    try:
        _check_uniform_template(template, fixed, slots)
    except ValueError:
        # Preserve the entire v57 path when applicable. Split slots and
        # apparent bare witnesses need the additional checks at every use.
        if arrangement is not None or not slots or not _free_slot_count_allowed(arity, len(slots)):
            raise
        return _protect_free_slots(template, fixed, slots)
    # Retain even an identity list. FS is a test of the actual deduction.
    if arrangement is not None:
        return _SlotMap(template, arrangement)
    return template


def _check_uniform_template(template, fixed, slots=None):
    """All actual holes must respect a shared pin and the scope of witnesses.

    Filling never touches a declaration. Only the free slots can carry
    related arguments such as x and P[x], so only they need one parent.
    A free slot directly after a colon could introduce a fixed name as fresh.
    """
    _check_inferences(template, fixed)
    if slots is None:
        slots = _free_slot_indices(template, fixed)
    if not slots:
        return
    nodes = _expressionStructure(template)
    parents = {nodes[i].parent for i in slots}
    if len(parents) != 1:
        raise ValueError("All argument positions must have the same parent "
                         "to preserve every common pin.")
    head = nodes[parents.pop()]
    count = _premise_count(head.token)
    if count is not None and not set(slots).isdisjoint(head.children[count:]):
        raise ValueError("An argument position directly after a colon could "
                         "declare an already fixed name as fresh.")


def _expand_abstraction(template, body, arguments, fixed, owners, index,
                        occupied, occupied_literals, cursors, history):
    """Graft complete argument trees at formal leaves of a fresh body.

    Source-local groups already have distinct spellings. For extra copies
    of an argument, retain ambient names and groups owned above this use.
    Rename every internal group independently. Slice at the original leaves
    so that slots or parameter-like text inside an argument are never visited.
    """
    values = dict(zip(template.parameters, arguments))
    used, pieces, start = set(), [], 0
    for leaf in _expressionStructure(body):
        if leaf.token not in values:
            continue
        value = values[leaf.token]
        if leaf.token in used:
            inherited = {t for t in reservedTokens(value)
                         if t in fixed or owners.get(t, index) < index}
            value = _freshen_local_groups(value, inherited, occupied,
                                          occupied_literals=occupied_literals,
                                          cursors=cursors, history=history)
        used.add(leaf.token)
        pieces.extend((body[start:leaf.start], value))
        start = leaf.end
    pieces.append(body[start:])
    return exp("".join(pieces))


def _select_arguments(nodes, pins, index, children, positions, fixed, substitutions,
                      owners, occupied, literals, cursors, history):
    """Project, reorder and duplicate complete source arguments without capture."""
    head = nodes[index]
    retained = set(positions)
    if len(retained) < len(children):
        # A pin belonging to this head must not disappear from a surviving
        # use. Dropping an entire group or a redundant declaration is fine.
        local = {i: nodes[j].token for i, j in enumerate(head.children, 1)
                 if pins[j] == index and nodes[j].bare and nodes[j].token not in fixed
                 and nodes[j].token not in substitutions}
        lost = set(local.values()) - {local[i] for i in retained if i in local}
        if lost and any(not lost.isdisjoint(reservedTokens(children[i - 1]))
                        for i in retained):
            raise ValueError("Dropping an argument would remove a common pin "
                             "needed by a retained argument.")
    selected, seen = [], set()
    for i in positions:
        value = children[i - 1]
        if i in seen and value:
            # The head's own local bindings are shared among its arguments.
            # Repeated copies share these and ambient bindings, while each
            # group inside the copied subtree gets an independent name.
            keep = {t for t in reservedTokens(value)
                    if t in fixed or owners.get(t, index + 1) <= index}
            value = _freshen_local_groups(value, keep, occupied,
                                          occupied_literals=literals,
                                          cursors=cursors, history=history)
        selected.append(value)
        seen.add(i)
    return selected


def _specialise_tokens(expression, substitutions, fixed=(), *, occupied=None, copies=None,
                       history=None):
    """Instantiate prepared tokens with names, slot templates or abstractions.

    substitutions maps complete token spellings to validated templates.
    fixed lists surrounding context tokens whose identity must be preserved.
    The caller separates source-local names and removes consumed declarations
    before this walk. Keep whole arguments at each template slot or named
    leaf, with brackets retained even when an argument is a statement.

    Specialise the source tree from the inside out. Do not revisit inserted
    templates. Shared pins of the substituted head and of the template
    must survive in each actual expansion.

    Occupied names and bracket-erased spellings are reserved across all
    template copies to prevent capture. An optional copies dictionary records
    the fresh templates in input order for automatic vocabulary declarations
    when a proof needs a subargument. The iterative walk avoids Python's
    recursion limit and releases each finished child string after use.

    Return a new exp; an empty substitution mapping returns the original
    text as exp. Invalid source structure raises ValueError. Mapping entries
    are trusted internal inputs and must have been validated beforehand.
    """
    fixed = set(fixed)
    if fixed.intersection(substitutions):
        raise ValueError("An externally pinned formulator cannot be specialised here.")
    nodes = _expressionStructure(expression)
    if not nodes:
        raise ValueError("Invalid expression structure during specialisation.")
    _check_inferences(expression, fixed)
    if not substitutions:
        return exp(expression)
    if copies is not None:
        copies.update((token, []) for token in substitutions)
    if occupied is None:
        occupied = set()
    occupied.update(reservedTokens(expression))
    occupied.update(fixed)
    # All surrounding names remain reserved across copies. Only the fixed
    # tokens occurring in a given template can control its local groups.
    template_pins = {}
    template_slots = {}
    owners = None
    pins = None
    for template in dict.fromkeys(substitutions.values()):
        names = set(reservedTokens(_input_body(template)))
        occupied.update(names)
        template_pins[template] = fixed.intersection(names)
        if isinstance(template, Abstraction):
            template_pins[template].update(template.parameters)
            occupied.update(template.parameters)
        elif isinstance(template, _FreeTemplate):
            template_pins[template].add(template.marker)
            template_slots[template] = template.slots
        else:
            template_slots[template] = _free_slot_indices(_input_body(template), fixed)
        if isinstance(template, (Abstraction, _SlotMap, _FreeTemplate)) and owners is None:
            pins = _pinBindings(expression)
            owners = {n.token: pin for n, pin in zip(nodes, pins)
                      if pin is not None and n.token not in fixed}
    # Reserve spellings before building any template copy. Only local groups
    # receive fresh names; fixed references and separated source arguments
    # retain their intended identities.
    occupied_literals = {token.replace(_lb + _rb, "") for token in occupied}

    # Finish children from left to right before expanding their parent, just as
    # the recursive walk did. This keeps fresh-name allocation deterministic
    # while making valid expression depth independent of Python's call stack.
    cursors = {}
    pending = [(0, False)]
    rendered = {}
    while pending:
        index, complete = pending.pop()
        node = nodes[index]
        if not complete:
            pending.append((index, True))
            pending.extend((child, False) for child in reversed(node.children))
            continue
        token = node.token
        # Each source node has only one parent. Releasing finished child strings
        # avoids retaining every nested subtree while rebuilding a deep term.
        children = [rendered.pop(child) for child in node.children]
        if token in substitutions:
            template = substitutions[token]
            if isinstance(template, Abstraction):
                body = _freshen_local_groups(template.body, template_pins[template], occupied,
                                             occupied_literals=occupied_literals,
                                             cursors=cursors, history=history)
                rendered[index] = _expand_abstraction(
                    template, body, children, fixed, owners, index,
                    occupied, occupied_literals, cursors, history)
                # Its free vocabulary was checked in the caller. No new
                # automatic declarations are needed during conditional replay.
                continue
            slots = template_slots[template]
            protected = isinstance(template, _FreeTemplate)
            repeat = protected and len(children) == 1 and len(slots) == 2
            positions = (template.positions if isinstance(template, _SlotMap)
                         else (1, 1) if repeat else range(1, len(slots) + 1))
            if isinstance(template, _SlotMap) or repeat or len(slots) < len(children):
                if pins is None:
                    pins = _pinBindings(expression)
                children = _select_arguments(nodes, pins, index, children, positions,
                                             fixed, substitutions, owners, occupied,
                                             occupied_literals, cursors, history)
            ambient = template_pins[template]
            template = template.body if protected else _input_body(template)
            if template not in fixed:
                template = _freshen_local_groups(template, ambient, occupied,
                                                  occupied_literals=occupied_literals,
                                                  cursors=cursors, history=history)
            if copies is not None and not protected:
                # Protected templates, like named ones, were checked against
                # the enclosing vocabulary and need no automatic declarations.
                copies[token].append(template)
            # Specialisation inserts an entire argument inside each original
            # slot. Unlike syntactic synapsis, it must not absorb statement
            # brackets or visit empty slots inside newly inserted arguments.
            rendered[index] = _fill_free_slots(template, children, slots, protected=protected)
        else:
            rendered[index] = _fill_slots(token, children)

    # Validate the assembled instance before discharging any premise.
    _check_inferences(rendered[0], fixed)
    return rendered[0]


class _IncompleteApplication(ValueError):
    """A well-formed request lacking inputs, evidence or a filled position.

    Only this particular failure permits an attempt at a derived proof.
    The information here describes a goal and confers no proof status.
    """
    def __init__(self, rule, parameters, outstanding, conclusion):
        super().__init__("Full application needs all used inputs, established hypotheses "
                         "and filled direct positions on both sides.")
        self.rule = rule
        self.parameters = parameters
        self.outstanding = outstanding
        self.conclusion = conclusion


def _prepare_assumption(statement, fixed, reserved, *, history=None):
    """Protect past occurrences from newly declared names in this statement."""
    _check_inferences(statement, fixed)
    conflicts = (set(contextTokens(statement)) - fixed) & reserved
    if not conflicts:
        return exp(statement)
    if history is None:
        return _freshen_local_groups(statement, fixed, reserved.copy(), conflicts)
    pins = fixed & set(reservedTokens(statement))
    return _freshen_local_groups(statement, pins, selected=conflicts, history=history)


def _apply_established(deduction, inputs, fixed, reserved, copies, *, context=(), known=(),
                       history=None, checked=None, origins=None):
    """Check a full application against indexed facts and/or raw components.

    The expression interface validates the context at entry. A live argument
    validates each step before inserting its facts and names in the index.
    Both paths check the same inference, input positions and hypotheses.
    """
    if not isExp(deduction):
        raise ValueError("An inference must be a valid expression.")
    _check_inferences(deduction, fixed)
    if isSta(deduction):
        atoms = components(deduction)
        if len(atoms) != 1:
            raise ValueError("Supply exactly one inference.")
        deduction = atoms[0]
    if not isInf(deduction):
        raise ValueError("The supplied expression is not an inference.")
    if _missing_components((deduction,), context, fixed, known=known):
        raise ValueError("The inference has not been established in this context.")

    # In a temporary subargument the parent supplies indexed evidence and
    # permanent name exclusions. Only the additional premises are local.
    occupied = (reserved.copy() if history is None else
                {name for fact in context for name in reservedTokens(fact)})
    instance = _instantiate_inference(deduction, inputs, fixed, occupied, copies=copies,
                                      history=history, checked=checked, origins=origins)
    # Delay omission until all explicit inputs have been validated.
    specialised = _omit_unused(instance, fixed)
    premise, conclusion = _inference_parts(specialised)
    # Parameters and witnesses are distinct pins of this inference.
    local = set(contextTokens(specialised)) - fixed
    # Fresh local pins cannot affect earlier signatures. If a pin is ever
    # reused, compare the original facts under the extended scope instead.
    if known and any(name in reserved for name in local):
        context = list(context) + list(known.facts())
        known = ()
    rigid = fixed
    if local:
        if isinstance(fixed, _ScopedNames):
            rigid = _ScopedNames(fixed)
            rigid.update(local)
        else:
            rigid = fixed | local
    outstanding = _missing_components(components(premise), context, rigid,
                                      hypotheses=True, known=known)
    if outstanding or N in components(conclusion):
        # Keep the written order of omitted parameters for a possible
        # full replay, including unused inputs before used ones.
        raise _IncompleteApplication(deduction, _inference_parameters(instance, fixed),
                                     outstanding, conclusion)
    # Rule-local witness names were freshened against the entire context.
    return exp(conclusion)


def _automatic_groups(statement, declared):
    """Yield (token, node indices, eligible for declaration) in first-use order.

    Only unpinned occurrences and lone bare arguments of top-level ordinary
    formulas are eligible. A nested or shared pin keeps its group local.
    Resolve all groups before renaming any independent uses of the same name.
    """
    nodes = _expressionStructure(statement)
    pins = _pinBindings(statement)
    groups = {}
    for i, (node, pin) in enumerate(zip(nodes, pins)):
        if node.token in declared or _fixedSemanticToken(node.token):
            continue
        # Equal spellings alone never join two unpinned occurrences.
        key = (pin, node.token) if pin is not None else (None, i)
        groups.setdefault(key, []).append(i)
    for group in groups.values():
        first = group[0]
        pin = pins[first]
        eligible = pin is None or (nodes[pin].parent == 0 and len(group) == 1
                                   and not _fixedSemanticToken(nodes[pin].token))
        yield nodes[first].token, group, eligible


def _automatic_inputs(premise, inputs, copies, fixed):
    """Find vocabulary eligible in both the open template and the unmet hypotheses.

    Never promote a local positive-arity declaration from a supplied
    template. Making it ambient on replay would turn its reserved slots
    into free positions, even when it has no other occurrence.
    """
    declared = fixed | set(contextTokens(premise))
    added = [name for name, _, eligible in _automatic_groups(premise, declared)
             if eligible]
    if not added:
        return N, inputs

    reference = {}
    replay = []
    for supplied, variants in zip(inputs, copies.values()):
        if not variants:
            replay.append(supplied)
            continue
        replay.append(_SlotMap(variants[0], supplied.positions)
                      if isinstance(supplied, _SlotMap) else variants[0])
        # Each copy already has a distinct name for each independent group.
        # Identify corresponding eligible groups by position in the open copy.
        open_copy = _state(variants[0])
        pins = _pinBindings(open_copy)
        eligible_names = {name for name, group, eligible in
                          _automatic_groups(open_copy, fixed)
                          if eligible and not (order(name) and pins[group[0]] is not None)}
        if eligible_names:
            first = reservedTokens(variants[0])
            for variant in variants:
                reference.update((name, original)
                                 for name, original in zip(reservedTokens(variant), first)
                                 if original in eligible_names)
    names = dict.fromkeys(reference[name] for name in added if name in reference)
    return _state(list(names)), replay


def _complete_outputs(items, declared, selected):
    """Insert required fresh declarations without reordering chosen items.

    Walk the facts in first-use order. A missing declaration goes immediately
    after the latest explicit declaration needed so far, or at the front if
    none is needed yet. The insertion point only moves forward, even if the
    caller deliberately lists some names in reverse order.
    """
    missing = selected - declared
    if not missing:
        return items
    positions = {item: i for i, item in enumerate(items, 1) if item in declared}
    insertions = {}
    after = 0
    for fact in items:
        if fact in declared:
            continue
        for name in reservedTokens(fact):
            if name in positions:
                after = max(after, positions[name])
            elif name in missing:
                insertions.setdefault(after, []).append(name)
                missing.remove(name)
    result = insertions.get(0, [])
    for i, item in enumerate(items, 1):
        result.append(item)
        result.extend(insertions.get(i, ()))
    return result


def _close_application(context, assumptions, result):
    """Discharge the local assumptions of a verified full application."""
    closed = context.proposition(assumptions, statement=result,
                                 witnesses=contextTokens(result))
    proof = exp(_na + _lb + _as + assumptions + _im + result + _rb)
    return closed, proof


def _derive_application(parent, inputs, request, copies=None):
    """Justify a conditional result by citation or by an explicit local proof.

    Use immutable expressions so unsuccessful attempts cannot add lines,
    introduce witnesses or change notebook numbering. Only the conclusion
    of a verified full application is passed to the closure assembler.
    """
    # Only names in the rule or its already validated inputs can be
    # referenced from this proof. Freshening still sees all occupied names.
    mentioned = set(reservedTokens(request.rule))
    for value in inputs:
        mentioned.update(reservedTokens(_input_body(value)))
    fixed = parent._fixed_tokens & mentioned
    context = _state(sorted(fixed))
    index = parent._evidence()

    def apply_locally(assumptions, values, variants=None):
        """Apply the rule with temporary premises, keeping the parent unchanged."""
        _check_inferences(assumptions, fixed)
        added = set(contextTokens(assumptions)) - fixed
        if any(name in parent._reserved_tokens for name in added):
            # An overriding pin requires a new comparison of the ambient facts.
            local = exp(_state(parent._available()) + assumptions)
            return local._full_application(request.rule, values, variants)
        return _apply_established(request.rule, values, fixed | added,
                                  parent._reserved_tokens, variants,
                                  context=components(assumptions), known=index,
                                  history=parent._name_history)

    # The caller has checked for a citation under the original pins.
    vocabulary = N
    while copies:
        names, replay = _automatic_inputs(
            _state(request.outstanding), inputs, copies,
            fixed | set(contextTokens(vocabulary)))
        if not names:
            break
        # A new pin can change which earlier facts still match. Recheck all
        # hypotheses, including those that appeared discharged. Each pass
        # fixes at least one previously local group of a supplied template.
        vocabulary = exp(vocabulary + names)
        inputs, copies = replay, {}
        try:
            result = apply_locally(vocabulary, inputs, copies)
        except _IncompleteApplication as pending:
            request = pending
        else:
            return _close_application(context, vocabulary, result)

    outstanding = _state(request.outstanding)
    if vocabulary:
        # Rechecking can restore an earlier hypothesis after we already
        # declared names from a later one. Order only the automatic inputs
        # by their first use in the final premises. Keep any unreferenced
        # declarations last and leave the rule's own parameter order intact.
        automatic = set(contextTokens(vocabulary))
        ordered = dict.fromkeys(name for name in reservedTokens(outstanding + vocabulary)
                                if name in automatic)
        vocabulary = _state(list(ordered))
    premise = exp(vocabulary + outstanding)
    candidate = exp(premise + _im + request.conclusion)
    if vocabulary and _proof_signature(candidate, fixed) in index:
        _check_inferences(candidate, fixed)
        return N(candidate), N

    if N in request.outstanding or N in components(request.conclusion):
        raise ValueError("A direct [] is an open position. Changing this template "
                         "requires a separate proof or an explicit theory axiom.")
    if fixed.intersection(request.outstanding):
        raise ValueError("A fixed bare premise cannot be discharged by declaring it again.")

    # Preserve unused inputs in their original positional arguments during
    # replay. The resulting theorem can omit them by ordinary citation.
    declared = set(contextTokens(premise))
    unused = [p for p in request.parameters if p not in declared]
    assumptions = _prepare_assumption(_state(unused) + premise, fixed, parent._reserved_tokens,
                                      history=parent._name_history)
    result = apply_locally(assumptions, (*inputs, *request.parameters))
    closed, proof = _close_application(context, assumptions, result)

    # The requested spelling must be a citation of the actual theorem.
    # This also checks scope after renaming and omission of unused inputs.
    return exp(context + closed).restate(N(candidate)), proof


# ============================================================================
# Immutable expression interface
# ============================================================================

def _valid_interval(text, start, end):
    """Check absolute, half-open character bounds before indexing or slicing."""
    return type(start) is int and type(end) is int and 0 <= start <= end <= len(text)


def _cell_index(nodes, cell):
    """Resolve an exact bracket-rank pair, or return None for an invalid pair.

    Opening brackets are visited in preorder. The left rank therefore is
    the node index, including zero for the root. Check the right rank too.
    """
    if (type(cell) not in (list, tuple) or len(cell) != 2
            or type(cell[0]) is not int or type(cell[1]) is not int):
        return None
    left, right = cell
    if 0 <= left < len(nodes) and nodes[left].cell[1] == right:
        return left
    return None


def _forest_tree(text, nodes, view, highlighted=()):
    """Render Forest labels in parser order, using the original cell coordinates."""
    def label(i):
        node = nodes[i]
        if view in ("ranks", "cogs", "cells"):
            left, right = (node.start, node.end) if view == "cogs" else node.cell
            middle = r"\," if view == "cells" else r"\," + _latex_label(node.token) + r"\,"
            return (r"{\text{\fbox{" + str(left) + "}" + middle
                    + r"\fbox{" + str(right) + "}}}")
        token = _latex_label(node.token)
        if i in highlighted:
            return r"{\textbf{" + token + "}}, fill=black!20"
        return r"{\text{" + token + "}}"

    display = "$$" if view == "cells" else ""
    scale = "0.8" if view == "" else "0.9"
    output = [display, r"\medskip\scalebox{", scale, "}{",
              r"\medskip" if view == "highlight" else "",
              r"\begin{forest} baseline=(current bounding box.north) baseline, "
              r"for tree={grow'=north, draw, rectangle, fill=white} [", label(0)]
    # Each opening bracket introduces exactly one more node in preorder.
    index = 0
    for character in text:
        if character == _lb:
            index += 1
            output.extend(("[", label(index)))
        elif character == _rb:
            output.append("]")
    output.extend((r"]\end{forest}}", display))
    return "".join(output)


def _input_positions(text, fixed, root=0):
    """Keep each local input's first position, including unused ones.

    Positions survive the renaming of a subproof. An unused first declaration
    is redundant in the reading, but still takes an argument in a written call.
    """
    nodes = _parsedExpression(text)
    pins = _cachedPinBindings(text)
    redundant = _redundant_declarations(text)
    seen, positions = set(), []
    for i in _local_declarations(nodes, pins, root):
        name = nodes[i].token
        if name not in fixed and name not in seen:
            seen.add(name)
            positions.append((i, i in redundant))
    return tuple(positions)


def _display_spelling(value, *, natural=False):
    """Quote literal text that could be read as proof punctuation or a slot."""
    punctuation = ',()|←→"\\' + ("*" if natural else "")
    if "=>" in value or _escape_positions(value) or any(
            c in punctuation or c.isspace() for c in value):
        return _quoted_spelling(value)
    return value


def _input_order(text, positions, supplied=None):
    """Render a rule's input list or the actual arguments of one application."""
    nodes = _parsedExpression(text)
    entries = []
    for k, (i, unused) in enumerate(positions):
        entry = _display_spelling(nodes[i].token)
        if supplied is not None:
            if k < len(supplied) and supplied[k] == N:
                entry += " omitted"
            else:
                entry += " ← " + _display_spelling(str(supplied[k])) if k < len(supplied) else " unsupplied"
        if unused:
            entry += " (unused)"
        entries.append(entry)
    return "Inputs (" + ", ".join(entries) + ")" if entries else ""


_restatement = object()
_apply_child = object()
_ClosureNote = namedtuple("_ClosureNote", "source apply")
_ExtractionNote = namedtuple("_ExtractionNote", "source apply")
_Introduction = namedtuple("_Introduction", "formulator parameters expression")
_ApplicationNote = namedtuple(
    "_ApplicationNote", "rule source positions values fixed citation literal derived"
)


# ============================================================================
# Formal proof source (v54). Independent of deduction and freshness history.
# ============================================================================

class ProofSource:
    """A spelling scope for a checked proof, never a source of evidence.

    The optional mapping is from complete fixed tokens to their manuscript
    spellings. It must be injective. A declared x' can thus be shown as x
    across an entire subproof, while a different x bound in an applied rule
    is kept separate. The editor shares one scope across consecutive lines.
    """

    def __init__(self, fixed=()):
        self.names = dict(fixed) if isinstance(fixed, _Mapping) else {t: t for t in fixed}
        self.before = frozenset(self.names)
        self.after = frozenset(self.names.values())
        self.occupied = {s.replace("[]", "") for s in self.after}
        self.aliases = {t: s for t, s in self.names.items() if s != t}
        if len(self.before) != len(self.after) or any(
                not _isDeclarationToken(t) or not _isDeclarationToken(s)
                or s.count("[]") != t.count("[]")
                for t, s in self.aliases.items()):
            raise ValueError("Proof spellings must be distinct and preserve arity.")

    def _matches(self, original, candidate):
        """Check each pin, including distinct declarations at the very same pin."""
        if _pinBindings(original) != _pinBindings(candidate):
            return False
        left = _semanticSignature(original, self.before)
        right = _semanticSignature(candidate, self.after)
        if not left or not right:
            return False
        if self.aliases:
            left = tuple((arity, ("context", self.names[label[1]])
                          if label[0] == "context" else label) for arity, label in left)
        if left != right:
            return False
        # Unpinned occurrences have no identity in a signature. Keep their
        # literal tokens too, including names confined to substitution inputs.
        old, new = _parsedExpression(str(original)), _parsedExpression(str(candidate))
        for i, node in enumerate(old):
            chosen = new[i].token
            if node.token == chosen:
                continue
            role = left[i][1][0]
            if role == "unpinned":
                return False
            # A display hint must obey the same cross-arity exclusion as
            # the allocator, even if both complete tokens would be legal.
            if role == "internal" and chosen.replace("[]", "") in self.occupied:
                return False
        try:
            _check_inferences(candidate, self.after)
        except ValueError:
            return False
        return True

    def expression(self, value, *, hint=None, simplify=True):
        """Return checked formal source for one expression under these fixed names.

        A hint (e.g. the spelling before discharge) is only a candidate.
        Otherwise allocate per outermost pin, outer binders first. A stack
        releases names for siblings without copying the vocabulary at each
        level. On an unsafe shortening keep the original wherever possible.
        """
        if not isExp(value):
            raise ValueError("Expected an ADA expression.")
        text = str(value)
        if not text or (not self.aliases and (not simplify or "'" not in text) and not hint):
            return exp(text)
        if hint and hint != text and isExp(hint) and self._matches(text, hint):
            return exp(hint)

        nodes = _parsedExpression(text)
        pins = _cachedPinBindings(text)
        edits, local, reserved = {}, {}, set()
        for i, node in enumerate(nodes):
            token = node.token
            if _fixedSemanticToken(token):
                continue
            if token in self.before:
                if token in self.aliases:
                    edits[i] = self.aliases[token]
            elif pins[i] is not None and (token in self.after or
                                          simplify and _source_stem(token) != token):
                local.setdefault((pins[i], token), []).append(i)
            else:
                reserved.add(token.replace("[]", ""))

        groups = {}
        for (pin, token), indices in local.items():
            parent = nodes[pin].token
            # A single bare argument such as the x in P[x] need not be
            # a variable binding. Shorten a term binder only with a use.
            if (token not in self.after and not _fixedSemanticToken(parent)
                    and (len(indices) < 2 or sum(nodes[i].parent == pin for i in indices) != 1)):
                reserved.add(token.replace("[]", ""))
                continue
            groups.setdefault(pin, []).append((token, indices))

        stack, active, cursors = [], set(), {}
        for pin, node in enumerate(nodes) if groups else ():
            while stack and stack[-1][0] <= node.start:
                _, literal, stem, previous = stack.pop()
                active.remove(literal)
                cursors[stem] = previous
            for token, indices in groups.get(pin, ()):
                stem = _source_stem(token)
                previous = cursors.get(stem, 0)
                for chosen, cursor in _source_letters(stem, previous):
                    literal = chosen.replace("[]", "")
                    if (literal not in self.occupied and literal not in reserved
                            and literal not in active and _isDeclarationToken(chosen)):
                        break
                cursors[stem] = cursor
                active.add(literal)
                stack.append((node.end, literal, stem, previous))
                edits.update((i, chosen) for i in indices)

        candidate = _renderExpressionTokens(nodes, edits) if edits else exp(text)
        if (not self.aliases and candidate == text) or self._matches(text, candidate):
            return candidate
        if self.aliases and simplify:
            return self.expression(text, simplify=False)
        if self.aliases:
            # The caller must fall back to a consistent original scope. A
            # single unrenamed reference among renamed premises is unsafe.
            raise ValueError("The proof spelling would change a binding.")
        return exp(text)

    def input(self, value):
        """Keep a named abstraction's parameters local, in the supplied order."""
        if isinstance(value, _SlotMap):
            return _SlotMap(self.expression(value.body), value.positions)
        if not isinstance(value, Abstraction):
            return self.expression(value)
        wrapped = _state(value.parameters) + _im + _state([value.body])
        scope = self
        if self.before.intersection(value.parameters):
            scope = ProofSource({k: v for k, v in self.names.items() if k not in value.parameters})
        clean = scope.expression(wrapped)
        if clean == wrapped:
            return value
        left, right = _inference_parts(clean)
        return abstract(tuple(components(left)), components(right)[0])

    def application(self, note):
        """Derive input labels from the same rule that appears in the source."""
        rule = self.expression(note.rule)
        if _input_positions(str(rule), self.after) != note.positions:
            raise ValueError("The ordered inputs of the rule changed.")
        nodes = _parsedExpression(str(rule))
        return rule, tuple((nodes[i].token, self.input(value))
                           for (i, _), value in zip(note.positions, note.values))


# Requests are instructions, never evidence. Both rewrite and deduce check them.
_Selection = namedtuple("_Selection", "kind source inputs take keep rename full_only outputs")
_CheckedRewrite = namedtuple("_CheckedRewrite", "statement proof call embedded annotated",
                             defaults=(None, None, None, None))


def _positions_tuple(value, label, *, empty=False):
    if type(value) is int:
        value = (value,)
    if (not isinstance(value, (list, tuple)) or (not empty and not value)
            or any(type(v) is not int or v < 1 for v in value)):
        raise ValueError(f"{label} requires positive one-based positions.")
    return tuple(value)


def _renamings(rename):
    if rename is None:
        return ()
    if not isinstance(rename, _Mapping) or any(not isinstance(x,str) or not isinstance(y,str)
                                               for x, y in rename.items()):
        raise ValueError("Supply a mapping of local formulators to their new spellings.")
    return tuple(rename.items())


def cite(*facts, rename=None):
    """Keep selected facts intact, optionally renaming nonambient formulators.

    An inference cited this way remains an inference, even with no premises.
    A completed direct child can instead be cited as a whole proof transcript.
    """
    source = facts[0] if len(facts) == 1 and isinstance(facts[0], argument) else _proof_statement(facts)
    return _Selection("cite", source, (), None, (), _renamings(rename), False, ())


def close(child, *facts, rename=None):
    """Use the checked closure of a visible completed argument.

    With no explicit selection, keep the argument's end() result. Only
    the direct parent may choose a different selection. In that case,
    select established facts in the child's own scope before discharging its
    assumptions. No changes are made to the child or its original selection.
    """
    return _Selection("close", child, facts, None, (), _renamings(rename), False, ())


def use(source, *inputs, take=None, keep=(), rename=None, full_only=False, outputs=()):
    """Extract results of an established inference or a visible completed argument.

    take=(2,1,2) selects the second, first and second conclusions. keep=(1,3)
    retains the first and third written premises, counting declarations too.
    In rewrite, inputs fill declarations in order, skipping those explicitly
    retained. In deduce, give one replacement statement naming the inputs.
    Remaining unsupplied parameters and unproved conditions stay local. Set
    full_only=True to require complete discharge. Use outputs for fresh
    witnesses and rename for local names. To use earlier results of a child,
    pass close(child, *facts) as the source. Nothing is proved by this request.
    """
    if type(full_only) is not bool or not isinstance(outputs, (tuple, list)):
        raise ValueError("Supply a boolean full_only and an ordered list of output names.")
    return _Selection("use", source, inputs,
                      None if take is None else _positions_tuple(take, "take"),
                      _positions_tuple(keep, "keep", empty=True), _renamings(rename),
                      full_only, tuple(outputs))


@_expression_cache
def _replacement_statement(text):
    """Parse a single replacement or a statement of replacements.

    A percent sign in a longer name is literal. Only the root of each
    component identifies the target, its argument names and the right side.
    The cached result contains no information from the caller's context.
    """
    entries = []
    for formula in components(text) if isSta(text) else (text,):
        nodes = _expressionStructure(formula)
        children = nodes[0].children
        if not _replacement_shape(nodes[0].token):
            raise ValueError("Expected a replacement [x][F[x]]%[W] or [a]%[W].")

        def content(i):
            return str(formula[nodes[i].start:nodes[i].end])

        names = tuple(content(i) for i in children[:-2])
        target = nodes[children[-2]]
        if (not _isDeclarationToken(target.token) or
                tuple(content(i) for i in target.children) != names):
            raise ValueError("Write the target with exactly the listed names in their given order.")
        body = content(children[-1])
        if not isFor(body):
            raise ValueError("The right side of a replacement must contain exactly one formula.")
        if not names:
            _check_inferences(body)
        # The original v60 validators check the formal names and body here,
        # and the vocabulary and actual occurrences at application time.
        entries.append((target.token, abstract(names, body) if names else body))
    return tuple(entries)


def isReplacement(formula):
    """Recognise one replacement. The selected inference determines applicability."""
    if not isFor(formula):
        return False
    try:
        _replacement_statement(str(formula))
    except ValueError:
        return False
    return True


def isReplacementStatement(statement):
    """Recognise zero or more bracketed replacements, before checking their targets."""
    if not isSta(statement):
        return False
    try:
        _replacement_statement(str(statement))
    except ValueError:
        return False
    return True


def _deduction_inputs(rule, item, fixed, spellings):
    """Align named replacements with the original declarations, without
    constructing an expanded inference or changing its pins.
    """
    if not item.inputs:
        return item, frozenset()
    if len(item.inputs) != 1 or not isExp(item.inputs[0]):
        raise ValueError("Supply one [ADA] statement containing the replacements for this inference.")
    entries = _replacement_statement(str(item.inputs[0]))
    parameters = _inference_parameters(rule, fixed)
    available = set(parameters)
    held = set()
    if item.keep:
        premises = components(_inference_parts(rule)[0])
        if any(i > len(premises) for i in item.keep):
            raise ValueError("A retained premise is outside this inference.")
        held = {premises[i-1] for i in item.keep} & available
    supplied = {}
    for target, value in entries:
        # A child's local declarations may already have been freshened.
        # Resolve the written name at the child's own declaration.
        if spellings is not None:
            candidates = spellings.get(target, set()) & available
            if len(candidates) != 1:
                raise ValueError(f"{target!r} is not a unique input of the selected subargument.")
            target, = candidates
        if target not in available:
            raise ValueError(f"{target!r} is not declared by the premise of this inference.")
        if target in held:
            raise ValueError(f"Cannot both retain and replace {target!r}.")
        if target in supplied:
            raise ValueError(f"More than one replacement for {target!r}.")
        supplied[target] = value
    free = [p for p in parameters if p not in held]
    implicit = frozenset()
    if any(p not in supplied for p in free[:len(supplied)]):
        # A gap before a supplied parameter can be a real, still used
        # parameter. Preserve it in the resulting conditional if needed.
        implicit = frozenset(available - held - supplied.keys())
    values = tuple(supplied[p] for p in free if p in supplied)
    if implicit and item.outputs:
        # Named outputs require full discharge. Let the ordinary v60
        # omission check verify that each skipped input became unused.
        last = max(i for i, p in enumerate(free) if p in supplied)
        values = tuple(supplied.get(p, N) for p in free[:last+1])
        implicit = frozenset()
    return item._replace(inputs=values), implicit


def _python_input(value):
    if isinstance(value, Abstraction):
        return f"ada.abstract({tuple(map(str, value.parameters))!r}, {str(value.body)!r})"
    if isinstance(value, _SlotMap):
        return repr((str(value.body), tuple(value.positions)))
    if isinstance(value, str):
        return repr(str(value)) if value else 'ada.N'
    raise ValueError("Invalid recorded specialisation.")


class _RewriteNote(namedtuple("_RewriteNote", "selections order parts")):
    """The ordered instructions and evidence of a single simultaneous step."""
    __slots__ = ()
    method = "rewrite"

    def python(self, receiver, child_names=None):
        """Reconstruct the rewrite, using the caller's checked block names."""
        def source_name(source):
            if isinstance(source, str):
                return repr(str(source))
            if isinstance(source, _Selection) and source.kind == "close":
                args = [source_name(source.source), *map(_python_input, source.inputs)]
                return "ada.close(" + ", ".join(args) + ")"
            if isinstance(source, argument) and child_names is not None:
                name = child_names.get(id(source._steps))
                if isinstance(name, str) and name.isidentifier():
                    return name
            raise ValueError("Name the original argument when replaying a subproof.")

        expressions = []
        for item in self.selections:
            args = [source_name(item.source)]
            if self.method == "deduce" and item.kind == "use":
                args.extend(repr(str(value)) for value in item.inputs)
            else:
                args.extend(_python_input(value) for value in item.inputs)
            if item.take is not None:
                args.append(f"take={item.take!r}")
            if item.keep:
                args.append(f"keep={item.keep!r}")
            if item.rename:
                args.append(f"rename={dict(item.rename)!r}")
            if item.full_only:
                args.append("full_only=True")
            if item.outputs:
                args.append(f"outputs={tuple(map(str, item.outputs))!r}")
            expressions.append("ada." + item.kind + "(" + ", ".join(args) + ")")
        if self.order is not None:
            expressions.append(f"order={self.order!r}")
        return receiver + "." + self.method + "(" + ", ".join(expressions) + ")"


class _DeduceNote(_RewriteNote):
    """Keep the written replacements as well as each checked application."""
    __slots__ = ()
    method = "deduce"


def _renamed_selection(expression, rename, fixed):
    """Rename simultaneously, checking arities, outer pins and local binding."""
    if not rename:
        return expression
    names = set(reservedTokens(expression))
    mapping = dict(rename)
    if (any(old not in names or old in fixed or new in fixed
            or not _isDeclarationToken(new) or writtenOrder(old) != writtenOrder(new)
            for old, new in rename)
            or len({mapping.get(name, name) for name in names}) != len(names)):
        raise ValueError("Rename only nonfixed formulators, injectively and at the same arity.")
    nodes = _expressionStructure(expression)
    renamed = _renderExpressionTokens(nodes, {i: mapping[n.token] for i, n in enumerate(nodes)
                                               if n.token in mapping})
    if (_pinBindings(renamed) != _pinBindings(expression) or
            _semanticSignature(renamed, fixed) != _semanticSignature(expression, fixed)):
        raise ValueError("Renaming would change the selected pins.")
    _check_inferences(renamed, fixed)
    return renamed


def _select_outputs(statement, positions):
    """Project results while keeping each necessary witness declaration once."""
    if positions is None:
        return statement
    chosen = components(select(statement, *positions))
    declarations = set(contextTokens(statement))
    seen = set()
    items = []
    for item in chosen:
        if not item:
            raise ValueError("An open slot is not a proved result.")
        if item in declarations:
            if item in seen:
                continue
            seen.add(item)
        items.append(item)
    return _state(_complete_outputs(items, seen, declarations))


def _merge_rewrites(parts, fixed, history):
    """Preserve independent output pins even when two uses choose the same name.

    If a new declaration also occurs elsewhere, move the declaration and
    its own uses together. A later selection never gets to bind a spelling
    in an earlier one, even if it occurs only inside a local rule.
    """
    if len(parts) == 1:
        return parts[0].statement
    occupied, shared = set(), set()
    for part in parts:
        names = set(reservedTokens(part.statement))
        shared.update(names & occupied)
        occupied.update(names)
    material = []
    for part in parts:
        value = part.statement
        collisions = (set(contextTokens(value)) & shared) - fixed
        if collisions:
            value = _freshen_local_groups(value, fixed & set(reservedTokens(value)),
                                          occupied, collisions, history=history)
        material.append(value)
    return exp("".join(material))


def _recorded_applications(note, embedded=None):
    """Yield checked applications and, for deduce, their written % statements."""
    pending = [(note, embedded)]
    while pending:
        call, child = pending.pop()
        if child:
            pending.extend(child[0].values())
        if isinstance(call, _DeduceNote):
            for item, part in zip(call.selections, call.parts):
                if part.embedded:
                    pending.extend(part.embedded[0].values())
                if item.kind == "use" and item.inputs:
                    yield part.call, item.inputs[0]
        elif isinstance(call, _RewriteNote):
            pending.extend((part.call, part.embedded) for part in reversed(call.parts))
        elif isinstance(call, _ApplicationNote):
            yield call, None


def _recorded_replacements(note, embedded=None):
    """Yield each supplied replacement with the vocabulary in which it was used.

    A replacement may be unused, or the resulting conditional may have been
    justified by citation. Neither fact removes an input from the deduction.
    Keep the original % expressions. For older calls, name the formal slots
    of positional inputs before measuring order.
    """
    for call, statement in _recorded_applications(note, embedded):
        if statement is not None:
            yield statement, call.fixed
            continue
        for value in call.values:
            if isinstance(value, Abstraction):
                yield value.body, call.fixed.union(value.parameters)
            elif value:
                text = _input_body(value)
                slots = _free_slot_indices(text, call.fixed)
                if slots:
                    text, _, fixed = _slot_preview(text, call.fixed, slots)
                    yield text, fixed
                else:
                    yield text, call.fixed


def _replacement_grade(steps, notes, begin, end):
    """Return the largest domain size and least common restriction in [begin, end).

    Count each argument occurrence in the replacement body, including copies.
    The two maxima may come from different deductions. The second is 0 for
    identity or empty maps, 1 for strictly increasing maps, 2 for injections
    and 3 when some map repeats an argument. Saturation is checked separately.
    """
    if not 0 <= begin <= end <= len(steps):
        raise ValueError("Incomplete deduction range.")
    n = restriction = 0
    for i in range(begin, end):
        note, child = notes.get(i, (None, None))
        for call, _ in _recorded_applications(note, child):
            if not call.values:
                continue
            if len(call.values) > len(call.positions):
                raise ValueError("Missing input positions.")
            nodes = _expressionStructure(call.rule)
            for (j, _), value in zip(call.positions, call.values):
                if not value:  # N leaves a parameter untouched.
                    continue
                token = nodes[j].token
                positions = _checked_positions(token, value, call.fixed)
                n = max(n, len(positions))
                if restriction == 3 or not positions:
                    continue
                kind = _map_kind(positions)
                if kind == "standard":
                    # A strictly increasing self-map of a finite chain is
                    # the identity. A proper selection has smaller domain.
                    if len(positions) != writtenOrder(token):
                        restriction = max(restriction, 1)
                elif kind == "permuting":
                    restriction = 2
                else:
                    restriction = 3
    return n, restriction


def _free_slot_steps(steps, notes, begin, end):
    """Inspect only the given checked range. Never infer the input from its result."""
    if not 0 <= begin <= end <= len(steps):
        raise ValueError("Incomplete deduction range.")
    for i in range(begin, end):
        note, child = notes.get(i, (None, None))
        if child and not _free_slot_steps(child[1], child[0], 0, len(child[1])):
            return False
        if isinstance(note, _RewriteNote):
            for part in note.parts:
                if not _free_slot_steps((("conclusion", part.statement),),
                                        {0: (part.call, part.embedded)}, 0, 1):
                    return False
            continue
        if not isinstance(note, _ApplicationNote) or not note.values:
            continue
        if len(note.values) > len(note.positions):
            raise ValueError("Missing input positions.")
        nodes = _expressionStructure(note.rule)
        guarded = set()
        for (j, _), value in zip(note.positions, note.values):
            if not isinstance(value, str):
                return False
            if not value:  # N leaves an unused rule parameter untouched.
                continue
            token = nodes[j].token
            arity = writtenOrder(token)
            if not _free_slot_count_allowed(arity, len(_free_slot_indices(value, note.fixed))):
                return False
            if arity:
                guarded.add(token)
        if guarded:
            pins = _pinBindings(note.rule)
            declarations = set(_local_declarations(nodes, pins, 0))
            for j, node in enumerate(nodes):
                if pins[j] == 0 and node.token in guarded and j not in declarations:
                    try:
                        _check_abstract_use(nodes, pins, j, note.fixed)
                    except ValueError:
                        return False
    return True


def _application_note(rule, inputs, fixed, index, citation, derived):
    """Describe the successful step, independently of the formal transcript.

    A fallback citation is justified by the returned inference itself. For
    an application the source is the inference chosen by the caller. Prefer
    a literal occurrence in the context over an equivalent earlier spelling.
    """
    text = str(rule)
    target = text if citation is None else str(citation)
    source = index.source(_proof_signature(target, fixed), target)
    positions = _input_positions(text, fixed)
    values = tuple(v if isinstance(v, (Abstraction, _SlotMap)) else str(v) for v in inputs)
    # Store only the ambient names actually mentioned by this call.
    used = {n.token for item in {text, source, *values} for n in _parsedExpression(str(_input_body(item)))
            if n.token in fixed}
    literal = (source == text if citation is None else
               index.source(_proof_signature(text, fixed), text) == text)
    return _ApplicationNote(text, source, positions, values, frozenset(used),
                            citation is not None, literal, derived)


def _show_justification(note, fixed, renamed, statement, reading, dialect):
    """Keep the source, any reformulation and the result in this proof's scope."""
    def labelled(label, separator=" · ", *, request=None):
        # Escape data before inserting the spacing between two proof labels.
        labels = (label,) if request is None else (request, label)
        if dialect == "cell" or _par["mode"] == "LaTeX":
            labels = map(_latex_label, labels)
        label = "  |  ".join(labels)
        # Keep the exact expression or its box separate from its justification.
        if dialect == "original":
            return reading + " · " + label
        if dialect == "cell":
            return reading + r"\quad\texttt{" + label + "}"
        return label + separator + reading

    if isinstance(note, _ExtractionNote):
        label = "Extraction and application of " if note.apply else "Extraction of "
        return labelled(label + "Argument " + note.source._lineNoPrefix.rstrip("."))
    if isinstance(note, _ClosureNote):
        label = "Closure and application of " if note.apply else "Closure of "
        return labelled(label + "Argument " + note.source._lineNoPrefix.rstrip("."))
    if isinstance(note, _RewriteNote):
        operations = []
        for item in note.selections:
            if isinstance(item.source, _Selection):
                source = "subargument selecting " + _single_line(_proof_statement(item.source.inputs))
            elif isinstance(item.source, argument):
                source = "Argument " + item.source._lineNoPrefix.rstrip(".")
            else:
                source = _single_line(item.source)
            if isinstance(item.source, argument) and item.kind in ("use", "close"):
                label = ("Closure of " if item.kind == "close" else "Closure and application of ") + source
            else:
                label = "Citation of nothing" if item.kind == "cite" and not item.source else item.kind + " " + source
            if item.kind == "close" and item.inputs:
                label += " selecting " + _single_line(_proof_statement(item.inputs))
            elif item.inputs:
                label += " with " + ", ".join(_single_line(str(x)) for x in item.inputs)
            if item.take:
                label += " taking " + str(item.take)
            if item.keep:
                label += " retaining " + str(item.keep)
            if item.rename:
                label += " renaming " + str(dict(item.rename))
            operations.append(label)
        suffix = " in order " + str(note.order) if note.order else ""
        return labelled(note.method.capitalize() + " " + " | ".join(operations) + suffix)
    if note is _restatement:
        return labelled("Citation")
    if note is _apply_child:
        return labelled("Apply the subargument without premises")
    if isinstance(note, _Introduction):
        return labelled("Introduction by equality")

    text, source, values = note.rule, note.source, note.values
    if renamed is not None:
        original = note.fixed
        # A name confined to a supplied template may never occur in the
        # result. Protect it from names introduced by embedding the proof.
        occupied = set(fixed).union(original)
        conflicts = set(fixed).difference(original)

        def replay(value):
            if isinstance(value, _SlotMap):
                return _SlotMap(replay(value.body), value.positions)
            if isinstance(value, Abstraction):
                # Treat the formal parameters as a local binder for display.
                # This also keeps a renamed caller pin from capturing a formal.
                wrapped = _state(value.parameters) + _im + _state([value.body])
                scope = original.difference(value.parameters)
                wrapped = _freshen_local_groups(wrapped, scope, occupied, history=_NameHistory())
                nodes = _parsedExpression(str(wrapped))
                changes = {i: renamed[n.token] for i, n in enumerate(nodes)
                           if n.token in scope and n.token in renamed}
                left, right = _inference_parts(_renderExpressionTokens(nodes, changes))
                return abstract(components(left), components(right)[0])
            nodes = _parsedExpression(value)
            if any(n.token in conflicts for n in nodes):
                value = _freshen_local_groups(value, original, occupied, conflicts, history=_NameHistory())
                nodes = _parsedExpression(str(value))
            changes = {i: renamed[n.token] for i, n in enumerate(nodes)
                       if n.token in original and n.token in renamed}
            return str(_renderExpressionTokens(nodes, changes)) if changes else str(value)

        # Only a rule actually used under its established spelling can
        # inherit the source's input names. A reformulation has its own
        # positions, even if a later outer step used the same spelling.
        text = renamed[text] if note.literal and text in renamed else replay(text)
        if note.source == note.rule:
            source = text
        else:
            source = renamed[source] if source in renamed else replay(source)
            if not note.citation and text == source:
                # Embedding can rename a rule to the very spelling used in
                # its reformulation. Give the latter distinct local names.
                text = str(_freshen_local_groups(text, fixed, occupied, history=_NameHistory()))
        values = tuple(replay(value) for value in values)

    inputs = _input_order(text, note.positions, values)
    rule, origin = _display_spelling(text), _display_spelling(source)
    if note.citation:
        # Use the result in the current frame, including any renamed pins.
        cited, = components(statement)
        label = "Citation of " + origin
        if cited != source:
            label += " as " + _display_spelling(cited)
        request = "Request " + rule + " · " + inputs if values else None
        return labelled(label, request=request)

    if text != source:
        label = "Reformulate " + origin + " as " + rule
        if note.derived:
            label += " · Subargument"
    else:
        label = ("Subargument using " if note.derived else "Apply ") + rule
    if inputs:
        label += " · " + inputs
    return labelled(label, " → ")


def _natural_claim(nodes, pins, root, fixed, *, as_data, redundant, introduced):
    """Return the words and child indices for one inference under its original pins."""
    node = nodes[root]
    split = _premise_count(node.token)
    left, right = node.children[:split], node.children[split:]
    # Hide redundant declarations only in the mathematical reading. The
    # proof's input list still uses the original declaration positions.
    if redundant and not as_data:
        left = [i for i in left if i not in redundant or nodes[i].token in fixed]
        right = [i for i in right if i not in redundant or nodes[i].token in fixed]

    # Test only direct slots. A position belonging to F[] is part of F.
    open_slots = any(not nodes[i].token for i in node.children)
    if open_slots or as_data or not right:
        # Both open templates and rules used as data show each declaration
        # in place. A bare premise fixed outside this rule is a condition.
        def separated(children, role):
            parts = []
            for i in children:
                if parts:
                    parts.append(", ")
                if nodes[i].bare and pins[i] == root and nodes[i].token not in fixed:
                    parts.append(role)
                parts.append(i)
            return parts

        label = "open template" if open_slots else "rule"
        before = separated(left, "input ") or ["no premises"]
        after = separated(right, "fresh ") or ["no conclusions"]
        return [label + " ( ", *before, " => ", *after, " )"]

    # A repeated declaration is shown once. Keep fixed bare conditions
    # among the hypotheses and never turn them into parameters.
    parameters, witnesses = {}, {}
    conditions, facts = [], []
    for i in left:
        child = nodes[i]
        if child.bare and pins[i] == root and child.token not in fixed:
            parameters.setdefault(child.token, i)
        else:
            conditions.append(i)
    for i in right:
        child = nodes[i]
        if child.bare and pins[i] == root:
            witnesses.setdefault(child.token, i)
        else:
            facts.append(i)

    prefix = ["for ", *parameters.values(), ", "] if parameters else []
    if witnesses:
        verb = "we introduce" if introduced else "we may introduce"
        claim = [verb + " fresh notation ", *witnesses.values()]
        if facts:
            claim.extend([" and obtain ", *facts])
        if conditions:
            claim = ["( ", *conditions, " => ", *claim, " )"]
        return prefix + claim
    if conditions:
        if not parameters:
            return ["( ", *conditions, " => ", *right, " )"]
        word = ", conclusion " if len(right) == 1 else ", conclusions "
        prefix.extend(["given ", *conditions, word])
    if len(right) == 1 and _premise_count(nodes[right[0]].token) is not None:
        if not conditions:
            prefix.append("we obtain ")
        return [*prefix, *right]
    return [*prefix, *right, " holds" if len(right) == 1 else " hold"]


def _leaf_names(nodes):
    """Collect literal spellings for layout, independently of their scope."""
    return {node.token for node in nodes if not node.children and node.token}


_natural_list_punctuation = ":;.,!?"


def _natural_labels(text, fixed, *, proof_line, conclusion, abbreviations):
    """Defer input lists and quoted names until after bracket layout.

    The stack holds node indices, literal fragments and one-item tuples
    for input lists. Each deferred string occupies one known offset so its
    exact ADA spelling cannot change grouping in the surrounding expression.
    """
    nodes = _parsedExpression(text)
    # A local name can also look like an application, even when its
    # declaration is later omitted from the reading as redundant.
    names = _leaf_names(nodes)
    pins = _cachedPinBindings(text) if _im in text else ()
    # Only the outer statement and directly nested rules use the reading
    # for assertions. An intervening group or ordinary formula ends it.
    assertions = {0}
    statement = not nodes[0].token.replace(NN, "")
    if statement:
        assertions.update(nodes[0].children)
    redundant = _redundant_declarations(text) if pins else ()
    # A checked declaration uses a synthetic outer colon for its scope.
    # Only that colon describes an action taken on this proof line.
    introduced = conclusion and not statement
    outputs = set(nodes[0].children) if conclusion else set()
    result = _StringIO()
    verbatim = {}
    pending = [0]
    while pending:
        index = pending.pop()
        if isinstance(index, str):
            result.write(index)
            continue
        if isinstance(index, tuple):
            # Keep raw input spellings out of the bracket layout pass.
            # The separator marks one known offset, never a searched token.
            result.write(" ")
            verbatim[result.tell()] = "· " + index[0]
            result.write("·")
            continue
        node = nodes[index]
        split = _premise_count(node.token)
        if split is not None:
            as_data = index not in assertions
            if not as_data:
                assertions.update(node.children)
                outputs.update(node.children[split:])
            parts = _natural_claim(nodes, pins, index, fixed, as_data=as_data,
                                   redundant=redundant, introduced=introduced and index == 0)
            if index in outputs:
                # Obtaining an inference does not establish its right side.
                if parts[0] == "( " and parts[-1] == " )":
                    parts.insert(0, "the rule ")
                else:
                    parts = ["the rule ( ", *parts, " )"]
                if conclusion and statement and node.parent == 0 and len(nodes[0].children) == 1:
                    parts.insert(0, "we obtain ")
            elif (proof_line and statement and node.parent == 0
                  and all(i in redundant and nodes[i].token not in fixed
                          for i in node.children[:split])
                  and all(nodes[i].token for i in node.children[split:])):
                # A given or cited unconditional rule still needs application.
                # Its unused local inputs may have disappeared from the reading.
                parts = ["the rule ( ", *parts, " )"]
            elif (not as_data and node.parent >= 0
                  and _premise_count(nodes[node.parent].token) is not None
                  and parts[0] not in ("( ", "open template ( ")):
                # A rule used as a premise must end before the next premise.
                # Conditionals and open templates already have delimiters.
                parts = ["the rule ( ", *parts, " )"]
            if proof_line and node.parent == 0:
                positions = _input_positions(text, fixed, index)
                if positions:
                    pending.append((_input_order(text, positions),))
            for part in reversed(parts):
                if isinstance(part, int):
                    pending.extend((_rb, part, _lb))
                else:
                    pending.append(part)
            continue

        # The root may be free prose such as 'Given "this" [a][b][c].'
        # Preserve its punctuation and separators. In a proof, a name with
        # delimiters must stay one unit even when its arguments are filled.
        token = node.token
        # A transcript fragment used as data must retain its brackets.
        # Otherwise ![a] reads as the ordinary name !a. Keep the usual
        # prose reduction for a standalone sequence of several steps.
        if (node.children and token.startswith((_as, _na, _im, _comment))
                and _fixedSemanticToken(token)
                and (index or token[1:] == NN * len(node.children))):
            verbatim[result.tell()] = _display_spelling(text[node.start:node.end])
            result.write('"')
            continue
        bare = node.bare and not _fixedSemanticToken(token)
        # A previous live line may already have used Pa for P[a]. Quote
        # the new literal name so the two readings stay distinguishable.
        if abbreviations and not node.children and token in abbreviations:
            result.write(_quoted_spelling(token))
            continue
        spelling = token
        # List punctuation can swallow an argument's brackets, making
        # [a]! look like the literal a!. Keep the operator and its slots
        # together, except in structural syntax or unmarked root prose.
        if (node.children and any(c in token for c in _natural_list_punctuation)
                and not _fixedSemanticToken(token)
                and (index or token in fixed or not any(c.isspace() for c in token))):
            spelling = _quoted_spelling(token)
        elif (index or token in fixed or _escape_positions(token)
              or (bare and ("*" in token or token.startswith('"')))):
            spelling = _display_spelling(token, natural=True)
        if spelling != token:
            verbatim[result.tell()] = spelling
            result.write('"')
            if not bare:
                for child in reversed(node.children):
                    pending.extend((_rb, child, _lb))
        elif index and bare:
            result.write(token.replace(NN, "*"))
        elif not node.children:
            result.write(token)
        else:
            literals = token.split(NN)
            for k in reversed(range(len(node.children))):
                pending.extend((literals[k+1], _rb, node.children[k], _lb))
            result.write(literals[0])
    return result.getvalue(), verbatim, names


def _natural_runs(text, nodes, node):
    """Classify adjacent bracketed arguments by their surrounding literal text."""
    separators = " " + _natural_list_punctuation
    first = 0
    children = node.children
    for pos, index in enumerate(children):
        stop = nodes[index].end + 1
        if pos + 1 < len(children) and nodes[children[pos+1]].start - 1 == stop:
            continue
        start = nodes[children[first]].start - 1
        if ((start == node.start or text[start-1] in separators) and
                (stop == node.end or text[stop] in separators)):
            style = formulateTupleList if text[node.start] == _lb else formulateList
        else:
            style = formulateTuple
        yield children[first:pos+1], style
        first = pos + 1


def _natural_display(expression, fixed, *, proof_line=False, conclusion=False,
                     display_names=(), abbreviations=None):
    """Lay out the original tree using only fixed names for scope.

    Replay can reserve literal names from the entire proof for punctuation.
    Live output reserves earlier literal names and tracks abbreviations
    already used, so either order of a literal and an application is clear.
    """
    text, verbatim, names = _natural_labels(
        str(expression), fixed, proof_line=proof_line, conclusion=conclusion,
        abbreviations=abbreviations)
    nodes = _parsedExpression(text)
    pieces = list(text)
    for node in nodes:
        if not node.children:
            continue
        statement = not node.token.replace(NN, "")
        short_head = node.token.endswith(NN) and len(node.token[:-2].rstrip(_pr + '₀₁₂₃₄₅₆₇₈₉')) == 1
        for run, style in _natural_runs(text, nodes, node):
            child = nodes[run[0]]
            count = len(run)
            # These are the same choices as decompound, with child brackets
            # removed only after all decisions about grouping have been made.
            spaced = style is formulateTupleList
            if statement:
                # The outer statement lists facts. Each nested statement
                # keeps a pair of its own, even around one name or slot.
                parentheses = node.parent != -1
            elif node.start in verbatim:
                # A quoted formulator gives the positions in its exact
                # spelling. Its displayed arguments follow as a tuple.
                parentheses = True
            elif style is formulateList:
                parentheses = False
            elif spaced:
                parentheses = count != 1 or not child.token or " " in child.token
            else:
                # Keep ordinary Pa and P'x'. Delimit longer names on either
                # side so F[ab] and Fa[b] read F(ab) and Fa(b), respectively.
                short_argument = len(child.token.rstrip(_pr + '₀₁₂₃₄₅₆₇₈₉')) == 1
                parentheses = (count != 1 or bool(child.children) or
                               (bool(child.token) and not (short_head and short_argument)))
                if not parentheses and child.token:
                    compact = node.token[:-2] + child.token
                    parentheses = compact in fixed or compact in names or compact in display_names
                    if not parentheses and abbreviations is not None and child.start not in verbatim:
                        abbreviations.add(compact)
            if statement:
                separator = "," if parentheses else ", "
            else:
                separator = ", " if spaced or style is formulateList else ","
            for pos, index in enumerate(run):
                cell = nodes[index]
                if not pos:
                    opening = "(" if parentheses else ""
                elif not statement and style is formulateList and pos == count - 1:
                    opening = " and " if count == 2 else ", and "
                else:
                    opening = separator
                pieces[cell.start-1] = opening + ("*" if cell.start == cell.end else "")
                pieces[cell.end] = ")" if parentheses and pos == count - 1 else ""
    for offset, label in verbatim.items():
        pieces[offset] = label
    return "".join(pieces)


def _diagnostic(result, description, *expressions):
    """Quote the original expressions for display after evaluating the test."""
    prefix = _par["ADA"] + _par["colon"] + _par["space"]
    subjects = " and ".join(_notebook_literal(str(item), quoted=True) for item in expressions)
    note(f"{prefix}It is {result} that {subjects} {description}.")


_omitted = object()


class exp(str):
    """Immutable text representing an ADA expression and its syntax operations.

    This is a subclass of str, so the stored value is the expression's exact text.
    Constructing exp(content) uses normal string construction; it does not validate
    balanced brackets or certify a mathematical assertion. Use isExp(value) to
    check the expression grammar. Many inherited string operations, such as
    slicing and concatenation, return plain str objects rather than exp objects.

    Calling an expression normally performs synapsis: original empty slots are
    filled with supplied material, statements may be absorbed, and extra material
    extends the expression. The integer shortcuts are described in __call__.
    Methods returning modified expressions construct new values; they do not
    change this receiver. The note/diagnostic methods can write to the notebook.

    Three coordinate systems occur in this API:
    - A segment (left, right) selects self[left:len(self)-right], where right is
      a count of characters excluded from the end. The root segment is (0, 0).
    - A cell (left_rank, right_rank) identifies an enclosing bracket pair by
      counting opening brackets from the left and closing brackets from the right.
      Both ranks are one-based for nonroot cells; (0, 0) denotes the root.
    - The relative-context helpers take ordinary Python start/end offsets, with
      end excluded. tokenTree('cogs') also displays start/end offsets, rather than
      the segment's right-hand exclusion count.

    Syntax construction and display do not establish facts. Proof-facing methods
    such as apply and restate perform their documented availability checks; the
    argument class additionally tracks proof history and declaration origins.
    """
    def __init__(self, content=''):
        """Complete initialization of the immutable str subclass.

        The text has already been created by inherited str.__new__ using content.
        This initializer creates no mutable expression state and does not validate
        the text. In particular, exp(']') can be constructed even though isExp rejects
        it. Parsing and validation occur when the relevant operation requires them.
        """
        super().__init__()
    def __call__(self,*expressions):
        """Construct an expression by synapsis, or use the integer shortcuts.

        Ordinary inputs are passed to construct(self, *expressions). Formulas become
        stated material, statements are absorbed into the filled slot, lists preserve
        their grouping conventions, and dictionaries address original one-based empty
        slots. Newly inserted slots are not revisited in the same call. With no inputs,
        a valid receiver is returned as an equal exp value. The receiver is immutable.

        One exact int argument has two legacy meanings. For a variable receiver it is
        appended to the name, so exp('x')(2) returns the plain string 'x2'. Otherwise,
        a positive integer within the component count returns that component's
        contents as exp; exp('F[a][b]')(2) returns exp('b'). An integer that fits neither
        shortcut falls through to construction and is rejected as unsupported material.

        Construction returns exp and can raise ValueError for malformed material,
        cyclic collections, or invalid dictionary positions. This creates syntax and
        does not record a deduction.
        """
        if len(expressions)==1:
            if type(expressions[0])==int:
                if isVar(self):
                    return self+str(expressions[0])
                elif 0<expressions[0]<len(components(self))+1:
                    return components(self)[expressions[0]-1]
        return construct(self,*expressions)
    def isVar(self):
        """Write a notebook remark saying whether this expression is a variable.

        The result of module-level isVar(self) is included in ordinary note text.
        This diagnostic returns None; use isVar(expression) when a Boolean value is
        needed in code. Notebook text is appended even when console printing is off.
        """
        _diagnostic(isVar(self), "is a variable", self)
    def isCon(self):
        """Write the legacy constant/formulator diagnostic to the notebook.

        The displayed Boolean is true when deleting every empty pair '[]' leaves a
        nonempty bracket-free variable and the original receiver is not itself a
        variable. On valid ordinary expressions this recognizes bare positive-arity
        formulators. It is a syntactic classification, without any fixed semantic
        meaning or proof status. The method returns None and uses note for output.
        """
        constant = isVar(self.replace(_lb + _rb, "")) and not isVar(self)
        _diagnostic(constant, "is a constant", self)
    def isExp(self):
        """Write a notebook remark about whether the text is a valid expression.

        The displayed value comes from module-level isExp(self), which checks balanced
        square brackets. This diagnostic returns None and appends note text; use
        isExp(expression) directly to obtain a Boolean without notebook output.
        """
        _diagnostic(isExp(self), "is an expression", self)
    def isSta(self):
        """Write a notebook remark about whether this expression is a statement.

        The displayed value is module-level isSta(self). A statement is empty or
        consists entirely of adjacent bracketed components at its outer level.
        This method returns None; use isSta(expression) for a Boolean test.
        """
        _diagnostic(isSta(self), "is a statement", self)
    def isFor(self):
        """Write a notebook remark about whether this expression is a formula.

        The displayed value is module-level isFor(self): a valid expression that is
        not a statement. The diagnostic returns None and writes through note.
        It neither asserts the formula nor establishes it in an argument.
        """
        _diagnostic(isFor(self), "is a formula", self)
    def isEquiv(self,expression):
        """Write whether two expressions are semantically equivalent in isolation.

        The comparison is semanticEquivalence(self, expression), using the expressions'
        structure and internal pins without an additional fixed surrounding context.
        Independent unpinned occurrences may therefore match despite different
        spellings. Supply expression as str or exp. The result is included in notebook
        text and this method returns None; call semanticEquivalence directly when a
        Boolean result or explicit surrounding context is needed.
        """
        _diagnostic(semanticEquivalence(self, expression), "are semantically equivalent",
                    self, expression)
    def components(self):
        """Return the contents of the receiver's outermost bracketed components.

        This delegates to module-level components and returns a list of exp objects,
        including an empty exp for each empty component. Literal text between top-level
        components is not included. For example, exp('F[a][][b]').components() gives
        [exp('a'), exp(''), exp('b')]. Invalid expression text gives an empty list.
        """
        comp=components(self)
        #note(_par["ADA"]+_par["colon"]+_par["space"]+'The components of "'+self+'" are: "'+'", "'.join(str(c) for c in comp)+'".')
        return comp
    def compSegments(self):
        """Return each outermost component together with its content segment.

        Each entry has the form ((left, right), exp(component)), where component is
        self[left:len(self)-right]. The enclosing square brackets are excluded from
        that content. right counts excluded characters from the end; it is not an
        absolute end offset. Entries follow source order and include empty components.

        Literal text outside the components is skipped. Invalid expression text
        returns an empty list. For ordinary absolute start/end offsets, convert the
        second coordinate with end = len(self) - right.
        """
        comp = []
        leftRanks=[]
        rightRanks=[]
        if isExp(self)==False:
            return comp
        current_comp = []
        depth = 0
        for i in range(0,len(self)):
            if self[i] == _lb:
                if depth > 0:
                    current_comp.append(self[i])
                else:
                    leftRanks.append(i+1)    
                depth += 1
            elif self[i] == _rb:
                depth -= 1
                if depth > 0:
                    current_comp.append(self[i])
                elif depth == 0:
                    comp.append(exp(''.join(current_comp)))
                    current_comp = []
                    rightRanks.append(len(self)-i)
            elif depth > 0:
                current_comp.append(self[i])
        return [((leftRanks[i],rightRanks[i]),comp[i]) for i in range(0,len(comp))]
    def note(self,*comments):
        """Record this expression and its comments, then return the same receiver.

        For a valid receiver, module-level note assigns a notebook reference,
        appends its formal text and optional comments, and prints if configured to do
        so. Returning self allows construction and noting to be combined in an
        assignment or method chain. A malformed receiver is returned without being
        recorded. No proof assertion is created.
        """
        note(self,*comments)
        return self
    
    def dual(self):
        """Reverse the text while exchanging opening and closing square brackets.

        Every ordinary character is reversed as well as the order of components:
        exp('F[ab]').dual() is exp('[ba]F'). This is a syntactic involution, so applying
        it twice restores the original text. Valid balanced input remains balanced.
        The returned exp is new; this operation does not claim a logical duality or
        semantic equivalence of the original and reversed expressions.
        """
        dualExpression=""
        for i in range(0,len(self)):
            if self[len(self)-i-1]==_lb:
                dualExpression=dualExpression+_rb
            elif self[len(self)-i-1]==_rb:
                dualExpression=dualExpression+_lb
            else:
                dualExpression=dualExpression+self[len(self)-i-1]
        return exp(dualExpression)
    
    def subExpressions(self):
        """List segments of all nonempty substrings that are valid expressions.

        Include literal fragments and substrings that are not whole cells.
        A successful interval self[i:j] with i < j is
        reported as (i, len(self)-j), using the segment convention, not an end offset.
        Entries are ordered by increasing start and then increasing end; repeated text
        at different positions has separate entries. Empty substrings are omitted.

        The work is linear in the input length plus the number of returned
        intervals. Use cellSegments when only actual cells are wanted.
        """
        # The shortest balanced unit at each offset is a literal character
        # or a complete bracket pair. Unmatched brackets cannot start a unit,
        # but the balanced substrings inside them are still valid.
        size = len(self)
        after = [None] * (size + 1)
        openings = []
        for i, char in enumerate(self):
            if char == _lb:
                openings.append(i)
            elif char == _rb:
                if openings:
                    after[openings.pop()] = i + 1
            else:
                after[i] = i + 1
        subs = []
        for start in range(size):
            end = after[start]
            while end is not None:
                subs.append((start, size - end))
                end = after[end]
        return subs
    def sepTokens(self):
        """Give independent ordinary-formulator groups distinct spellings.

        The first group using a token's spelling keeps it; later independent groups
        receive fresh names. Occurrences connected by an actual common pin are renamed
        together, while equal spellings with no common pin remain independent.
        Variables and higher-arity ordinary formulators are both considered. Structural
        conjunctors and logical tokens are preserved.

        The returned exp has the same tree and pin relationships. Invalid input text
        is returned unchanged as exp. This is a syntactic name-separation helper and
        does not add a proof step.
        """
        return _separateExpressionTokens(self)

    def sepVars(self):
        """Separate independent variable groups while leaving other tokens intact.

        This is sepTokens restricted to zero-arity variables. A pinned group receives
        one spelling throughout; independent occurrences of the same variable can
        receive different fresh spellings. Higher-arity formulator tokens and fixed
        structural syntax are left unchanged. Return an exp with the same structure
        and pin relationships; invalid receiver text is returned unchanged.
        """
        return _separateExpressionTokens(self, variables_only=True)

    def cogsContents(self):
        """Split valid expression text into maximal outer literal and statement runs.

        A cog is either a maximal bracket-free run at depth zero or a maximal run of
        adjacent outer bracketed components. Brackets are retained in the statement
        runs. For example, 'a[x][y]b[z]' gives 'a', '[x][y]', 'b', '[z]', each as exp.

        This lexical decomposition differs from atoms, which separates adjacent
        outer bracketed components individually, and from components, which removes
        their outer brackets. The empty receiver gives an empty list. The routine
        expects valid expression text and does not perform a separate validation pass.
        """
        # Depth -1 denotes a literal run. Depth 0 is just after an outer
        # cell, allowing adjacent cells to stay in one maximal statement.
        d=-1
        ats=[]
        reading=''
        for i in range(0,len(self)):
            if self[i]==_lb:
                if d==-1:
                    if reading!="" and i>0:
                        ats.append(exp(reading))
                    reading=_lb
                    d=1
                elif d>-1:
                    reading=reading+_lb
                    d=d+1
            elif self[i]==_rb:
                reading=reading+_rb
                d=d-1
            else:
                if d==0:
                    ats.append(exp(reading))
                    reading=self[i]
                    d=-1
                else:
                    reading=reading+self[i]
        if reading!="":
            ats.append(exp(reading))
        return ats
    def cogs(self):
        """Return the lexical cogs together with their complete text segments.

        The decomposition is the same as cogsContents: maximal outer literal runs
        alternate with maximal runs of adjacent bracketed components. Each entry is
        ((left, right), exp(cog)), satisfying self[left:len(self)-right] == cog.
        Unlike compSegments, these segments include a statement cog's outer brackets.

        Source order and exact literal text are preserved. The empty receiver gives
        an empty list. The routine expects valid expression text.
        """
        # As in cogsContents, depth 0 allows another adjacent cell to join
        # the same cog; literal text switches the scan back to depth -1.
        d=-1
        ats=[]
        reading=''
        cogLeftIndex=[0]
        cogRightIndex=[]
        for i in range(0,len(self)):
            if self[i]==_lb:
                if d==-1:
                    if reading!="" and i>0:
                        ats.append(exp(reading))
                        cogLeftIndex.append(i)
                        cogRightIndex.append(len(self)-i)
                    reading=_lb
                    d=1
                elif d>-1:
                    reading=reading+_lb
                    d=d+1
            elif self[i]==_rb:
                reading=reading+_rb
                d=d-1
            else:
                if d==0:
                    ats.append(exp(reading))
                    cogRightIndex.append(len(self)-i)
                    cogLeftIndex.append(i)
                    reading=self[i]
                    d=-1
                else:
                    reading=reading+self[i]
        if reading!="":
            cogRightIndex.append(0)
            ats.append(exp(reading))
        return [((cogLeftIndex[i],cogRightIndex[i]),ats[i]) for i in range(0,len(ats))]
        
    def atoms(self):
        """Split valid expression text into literal runs and individual outer cells.

        Return exp objects for each maximal bracket-free outer literal run and each
        separate outer bracketed component, preserving the component's brackets.
        For 'a[x][y]b' the result contains 'a', '[x]', '[y]', and 'b'.

        Adjacent cells are separate atoms here; cogsContents groups them into one
        statement run. No parsing is performed inside a returned outer cell. The empty
        receiver gives an empty list, and the routine expects balanced input text.
        """
        # Finish a separate atom at each outer closing bracket, even when
        # the next character opens another cell. Cogs group that case.
        d=0
        ats=[]
        reading=''
        for i in range(0,len(self)):
            if self[i]==_lb:
                if d==0:
                    if reading!="" and i>0:
                        ats.append(exp(reading))
                    reading=_lb
                elif d>0:
                    reading=reading+self[i]
                d=d+1
            elif self[i]==_rb:
                if d==1:
                    reading=reading+_rb
                    ats.append(exp(reading))
                    reading=""
                elif d>1:
                    reading=reading+self[i]
                d=d-1
            else:
                reading=reading+self[i]
        if reading!="":
            ats.append(exp(reading))
        return ats
                
    
    def assume(self,statement=''):
        """Prepare an assumption statement while protecting existing local names.

        self supplies the current context's occupied ordinary tokens. A valid
        formula argument is wrapped as one statement; a valid statement keeps
        its grouping. Invalid statement input uses the legacy fallback NN ('[]').

        If a top-level declaration conflicts with a non-context token in self,
        choose a fresh name outside all previous tokens, including fixed names.
        This prevents capture of an earlier local or an existing declaration.
        Other new local groups are not all freshened by this low-level helper;
        argument.assume() performs the additional proof-level preparation.

        Return a new exp statement. An assumption may introduce new facts, so
        availability is not checked. This method does not record an argument
        step or write to the notebook.
        """
        if isExp(statement)==False:
            statement=NN
        elif isSta(statement)==False:
            statement=_state([statement])
        return _prepare_assumption(statement, set(contextTokens(self)), set(reservedTokens(self)))

    def replaceToken(self,token,replacement):
        """Replace complete node tokens throughout an expression, preserving arity.

        token and replacement must both satisfy isToken() and have the same
        number of [] argument slots. Every original node whose full root token
        equals token receives replacement, with all of that node's arguments
        retained. A name such as 'x' is not replaced inside an opaque token 'xx'.

        This operation is syntactic: it rewrites matching spellings in all local
        groups and performs no capture avoidance. Reserved argument
        formulators satisfying isToken() are also accepted. Callers needing semantic
        identity must preserve pins separately; constructing this result does
        not establish a theorem or invoke a theory-defined equality rule.

        Return a new exp. Invalid receiver text, non-token inputs, and arity
        changes raise ValueError. The receiver is immutable and remains unchanged.
        """
        # isToken also admits bare structural forms. This rebuilds syntax;
        # the caller decides whether a replacement preserves meaning.
        if not isToken(token) or not isToken(replacement):
            raise ValueError("Renaming requires two ordinary formulators.")
        if order(token) != order(replacement):
            raise ValueError("Renaming must preserve the formulator's arity.")
        nodes = _expressionStructure(self)
        if not nodes:
            raise ValueError("Cannot rename an invalid expression.")
        return _renderExpressionTokens(
            nodes, {i: str(replacement) for i, node in enumerate(nodes)
                    if node.token == token})
    
    def subInToken(self, context, token, replacement, valueSeries=None, *, occurrence=None):
        """Specialise one input or unpinned occurrence without asserting the result.

        context supplies a name, a context statement or an iterable of names.
        A fixed name can replace a local input using the same position
        rules as other templates. It cannot itself be the target.
        For a rule or a one-rule statement, consume
        the chosen input declaration as in apply(), preserving the wrapper
        and all resulting hypotheses, without checking availability of facts.

        In any other expression, select one unpinned occurrence of token.
        When several match, supply occurrence=1, occurrence=2, etc. Count
        only unpinned matches in preorder (parent before children, left
        to right). An absent target or invalid choice raises ValueError.
        An inference input is one pin controlling all its uses, so a rule
        does not accept an occurrence selector. Select the declaring rule
        separately for nested parameters. replaceToken() remains available
        for syntactic renaming of every matching spelling.

        As in apply(), supply a formula or a named abstraction. A group
        or an empty position cannot supply a formula. If given, valueSeries
        lists one source position per free slot. Otherwise the template
        takes the leading arguments or repeats a unary argument twice. It checks
        witness scope and never establishes or records a fact.
        """
        if not isExp(self):
            raise ValueError("Only a valid expression can be specialised.")
        if not _isDeclarationToken(token):
            raise ValueError("A specialisation parameter must be an ordinary formulator.")
        fixed = _context_tokens(context)
        if token in fixed:
            raise ValueError(f"{token!r} is already pinned by the surrounding context.")
        _check_inferences(self, fixed)
        supplied = replacement if valueSeries is None else (replacement, valueSeries)
        occupied = set(reservedTokens(self)) | fixed
        wrapped = isValue(self)
        rule = exp(self[1:-1]) if wrapped else self
        if isInf(rule):
            if occurrence is not None:
                raise ValueError("An inference input controls all its uses. "
                                 "Omit occurrence when specialising a rule.")
            result = _instantiate_inference(rule, [supplied], fixed, occupied,
                                            parameter=token)
            return N(result) if wrapped else result

        nodes = _expressionStructure(self)
        matches = [i for i, pin in enumerate(_pinBindings(self))
                   if pin is None and nodes[i].token == token]
        if not matches:
            raise ValueError(f"No unpinned occurrence of {token!r}. "
                             "For a pinned input, select its declaring inference.")
        if occurrence is None:
            if len(matches) > 1:
                raise ValueError(f"Found {len(matches)} unpinned occurrences of {token!r}. "
                                 f"Specify occurrence=1 through {len(matches)}.")
            occurrence = 1
        if type(occurrence) is not int or not 1 <= occurrence <= len(matches):
            raise ValueError(f"Choose an integer occurrence from 1 to {len(matches)}.")
        entry = _prepare_specialisation(token, supplied, fixed)
        if isinstance(entry, (Abstraction, _FreeTemplate)):
            _check_abstract_use(nodes, _pinBindings(self), matches[occurrence - 1], fixed)
            if isinstance(entry, Abstraction):
                occupied.update(entry.parameters)
        occupied.update(reservedTokens(_input_body(entry)))
        # Freshening preserves preorder and assigns each independent group a
        # unique token. Only the chosen occurrence can now match this spelling.
        source = _freshen_local_groups(self, fixed, occupied)
        target = _expressionStructure(source)[matches[occurrence - 1]].token
        return _specialise_tokens(source, {target: entry}, fixed, occupied=occupied)

    def restate(self, statement='', newVars=''):
        """Return available statement components, optionally with fresh local names.

        self is a context statement; statement is the requested statement;
        newVars is a statement of proposed zero-arity variable names. All three
        must be valid statements. Each requested component must match an
        available component of self under its fixed context tokens, up to
        renaming, unused inputs and repeated local declarations. At all depths
        compare declarations and assertions separately in their respective
        orders on each side. A direct [] cannot be cited as evidence. Templates
        can be cited as a whole. Order and multiplicity are retained.

        New names are assigned in preorder to distinct local variable groups.
        All occurrences sharing an actual pin receive one name; independently
        unpinned occurrences are separate groups even when spelled alike.
        Higher-arity formulators and fixed context names are not renamed.
        Fewer names than groups are allowed and leave later groups unchanged.

        Names must be distinct ordinary variables, absent from the requested
        statement's reserved tokens and the context's fixed names. Too many
        names, an unavailable component, or a rename that changes the pin pattern
        raises ValueError. A final semantic comparison guards the result.

        Return a new exp statement without changing the context, any proof
        record, or the notebook.
        """
        if not isSta(self) or not isSta(statement) or not isSta(newVars):
            raise ValueError("A restatement, its context, and its names must be statements.")
        _check_inferences(self)
        fixed = set(contextTokens(self))
        _check_inferences(statement, fixed)
        if _missing_components(components(statement), components(self), fixed):
            raise ValueError("The requested statement has not been established.")
        if not newVars:
            return exp(statement)
        names = components(newVars)
        if any(not isVar(name) for name in names) or len(names) != len(set(names)):
            raise ValueError("New variable names must be distinct ordinary variables.")
        occupied = set(reservedTokens(statement)) | fixed
        if any(name in occupied for name in names):
            raise ValueError("New variable names must be fresh in the statement and context.")

        nodes = _expressionStructure(statement)
        bindings = _pinBindings(statement)
        groups = {}
        for index, node in enumerate(nodes):
            if not isVar(node.token) or node.token in fixed or _fixedSemanticToken(node.token):
                continue
            pin = bindings[index]
            group = ("pin", pin, node.token) if pin is not None else ("occurrence", index)
            groups.setdefault(group, []).append(index)
        if len(names) > len(groups):
            raise ValueError("More new names were supplied than local variable groups.")
        replacements = {index: str(name)
                        for indices, name in zip(groups.values(), names)
                        for index in indices}
        result = _renderExpressionTokens(nodes, replacements)
        if not semanticEquivalence(statement, result, fixed):
            raise ValueError("The proposed names would change the statement's pins.")
        return result

    def call(self,inp=''):
        """Prepare an input statement using the legacy variable-freshening passes.

        A balanced formula is wrapped as a statement. A statement keeps its
        grouping. Malformed input falls back to NN ('[]'). Preparing syntax
        does not check witness freshness. First, declarations in the input
        are freshened if their variable spellings occur anywhere in self.
        A second pass freshens matching occurrences of variables that are
        top-level context declarations in self.

        The two passes use reservedVars(), contextVars(), and rewriteExp()
        to prepare variable spellings. Return a new exp statement.
        No availability check is made, no proof line is recorded, and no notebook
        text is written.
        """
        if not isExp(inp):
            inp = NN
        elif not isSta(inp):
            inp = _bracketed(inp)
        # Return prepared text only; recording belongs to argument methods.
        return rewriteExp(contextVars(self),rewriteExp(reservedVars(self),inp),False)

                
    
    def proposition(self, assumption=_omitted, proof='', statement=_omitted, *, witnesses=None):
        """Assemble a conclusion and retain the pins of selected witnesses.

        self is the ambient context statement. assumption contains the premises
        being discharged; proof contains earlier deduction statements; statement
        is the requested final statement. All four must be valid statements.

        Top-level assumption declarations supply the premise's declared names.
        New local declarations serve as arbitrary parameters; names already
        declared by the ambient context remain fixed. When witnesses is supplied,
        it supplies fresh outputs introduced by the calling argument as one
        name, an iterable of names or a statement of declarations only. They must
        be disjoint from its ambient declarations and local parameters.
        When omitted, the helper infers candidate witnesses from declarations in
        proof that are absent from the ambient context. Overlap with assumption
        declarations is then ambiguous and raises ValueError.

        A bare conclusion that repeats a parameter or an ambient declaration
        is an error. If an earlier witness occurs in the final statement, add
        its declaration in order of first use in the facts, preserving the
        order of explicitly selected names. Repeated declarations of a
        local parameter or witness count once. A witness cannot appear
        in the premise of the resulting inference. An empty selection
        creates no inference and discharges no premise. Failure preserves the
        original proof and does not detach a reference from its pin.

        Omit assumption to return the selected statement directly. Passing
        N explicitly discharges an empty block and yields [:A]. An explicit
        "[]" contributes a premise slot. Omitting statement returns N.
        An explicit statement=N with an assumption block yields [L:].

        This is the low-level closure assembler supplied with proof information.
        It does not replay or verify proof, or check that statement was established;
        argument.end() supplies checked statements and chronological witness
        tracking. No proof or notebook state is mutated here.
        """
        discharge = assumption is not _omitted
        conclude = statement is not _omitted
        if not conclude:
            statement = N
        if not discharge:
            assumption = N
        for value in (self, assumption, proof, statement):
            if not isSta(value):
                raise ValueError("Argument closure requires valid statements.")
            _check_inferences(value)
        ambient = set(contextTokens(self))
        parameters = set(contextTokens(assumption))
        if witnesses is None:
            earlier = set(contextTokens(proof)) - ambient
            if earlier & parameters:
                raise ValueError("Declaration origins are ambiguous; close an argument "
                                 "or supply its selected witnesses explicitly.")
            selected = earlier
        else:
            selected = _context_tokens(witnesses, declarations_only=True)
            if selected & (ambient | parameters):
                raise ValueError("A local output cannot also be an ambient name or an input.")
        # Discarding a proof differs from discharging a proof of N.
        # Even with no outputs a discharged premise cannot leak witnesses.
        if not conclude:
            return N
        fixed = ambient | parameters
        declared = set(contextTokens(statement))
        # Every discharge must check the entire premise, even for a
        # local name that is absent from the selected facts.
        for token in reservedTokens(assumption):
            if token in selected:
                raise ValueError(f"Witness {token!r} must be fresh in its inference.")
        # An explicit output declaration must be fresh even when there is
        # no premise. Silently dropping it would close a different argument.
        if declared & fixed:
            raise ValueError("A witness cannot redeclare a parameter or an ambient name.")
        # Each local pin needs one declaration, even if explicitly selected
        # several times. Keep all facts, fixed conditions and direct slots.
        def local_components(value):
            seen = set()
            for component in components(value):
                if component not in ambient and _isDeclarationToken(component):
                    if component in seen:
                        continue
                    seen.add(component)
                yield component

        items = list(local_components(statement))
        output = _state(_complete_outputs(items, declared, selected))
        premise = _state(list(local_components(assumption)))
        result = _state(exp(premise + _im + output)) if discharge else output
        _check_inferences(result, ambient)
        return result


    def apply(self, deduction=0, *inputs, logic=None):
        """Apply one established inference in full, without changing the context.

        Supply local inputs in their original order. A name must already be
        declared. A template takes the first m arguments, where m is its
        order in this context. A pair (template, positions) instead selects
        one original argument for each free slot, using one-based indices.
        A surviving use must keep its pin even if some inputs are dropped.
        Alternatively supply abstract(("x", "y"), "R[y][x]") for a binary
        input whose uses have no immediate holes or pins of their own.
        Even an explicitly supplied unused input must pass these checks.
        Legacy logic keywords do not change these requirements.

        Trailing unused inputs need no values. Use N before a later input
        to omit an input unused after the supplied specialisations. No
        expression is substituted for it. A surviving use is an error.
        Supply all used inputs and establish every hypothesis. Neither side
        may have a direct empty slot. A fixed bare condition cannot be
        satisfied by a declaration. A nested template may be cited as a whole.

        Return the entire conclusion with fresh witnesses or raise ValueError.
        The argument interface can separately derive a conditional result by
        full application under local assumptions followed by closure.
        """
        return self._full_application(deduction, inputs)

    def _full_application(self, deduction, inputs, copies=None):
        """Check a full application, optionally tracking fresh input copies."""
        if not isExp(self) or not isSta(self):
            raise ValueError("Inference application requires a valid context statement.")
        _check_inferences(self)
        return _apply_established(deduction, inputs, set(contextTokens(self)),
                                  set(reservedTokens(self)), copies, context=components(self))

    def uniqueVars(self,expression=''):
        """Filter a query's variables by occurrences outside matching stated subtrees.

        A match is the exact text inside a nonroot cell, without that cell's enclosing
        brackets. All such matching subtrees and their descendants are excluded while
        inspecting the receiver's original tree. Variables found in the remaining
        nodes are removed from reservedVars(expression). Thus ancestor tokens retain
        their original arity: excluding [x] from 'x[x]' does not turn its unary root
        token x[] into a variable.

        Return exp names in the order supplied by reservedVars(expression). Matching
        is literal, without alpha-renaming. The root itself is never an excluded
        match, and a variable absent from the receiver also survives this filter.
        An invalid query returns an empty list. This is an inspection helper; it does
        not modify either expression or decide deduction availability.
        """
        if isExp(expression)==False:
            return []
        excluded = set()
        outside = set()
        for index, node in enumerate(_expressionStructure(self)):
            if node.parent >= 0 and (node.parent in excluded or
                    (node.end - node.start == len(expression)
                     and self[node.start:node.end] == expression)):
                excluded.add(index)
            elif isVar(node.token):
                outside.add(node.token)
        return [variable for variable in reservedVars(expression)
                if variable not in outside]

    def localVars(self,start=0,end=0):
        """Find variables in a selected statement that have no surrounding declaration.

        start and end are ordinary Python offsets selecting self[start:end], with
        end excluded. The selected text must be a statement; it may contain several
        components. This differs from the (left, right-exclusion) segment convention
        used by contents and cellSegments.

        Begin with reservedVars of the selected statement. Walk out through enclosing
        brackets on the left and on the right, removing every variable declared by a
        surrounding component. Higher-arity declarations are not variable declarations
        for this method. Return the surviving exp names in their original order.

        Out-of-range or reversed bounds, or a selected slice that is not a statement,
        return an empty list. This lexical context inspection is separate from the
        proof kernel's complete token and declaration-origin tracking.
        """
        if not _valid_interval(self, start, end):
            return []
        selected = self[start:end]
        if not isSta(selected):
            return []
        # Collect the surrounding names once, then filter in encounter order.
        declared = {c for c in self.relativeComponents(start, end) if isVar(c)}
        return [v for v in reservedVars(selected) if v not in declared]

    def relativeLeftComponents(self,start=0,end=0):
        """Collect surrounding components to the left of a selected text interval.

        start and end are ordinary start/end offsets, with end excluded. The intended
        selection is a complete bracketed subexpression. The scan takes components to
        its left at the current enclosing level, then repeats at successive outer
        levels. Components within each level retain their left-to-right order; levels
        are visited from the inside out. Return their contents as exp objects.

        The method checks interval bounds but does not require the selected slice
        itself to be a statement. Invalid bounds return an empty list. Literal text
        between surrounding bracketed components is not included.
        """
        if not _valid_interval(self, start, end):
            return []
        relComp=[]
        leftPos=start
        # rightPos=end
        while leftPos>0:
            d=0
            i=leftPos
            while d<1 and i>0:
                i=i-1
                if self[i]==_lb:
                    d=d+1
                if self[i]==_rb:
                    d=d-1
            for c in components(self[i+d:leftPos]):
                relComp.append(c)
            leftPos=i
        return relComp
    def relativeComponents(self,start=0,end=0):
        """Collect components surrounding a selected text interval at every outer level.

        start/end use ordinary Python slice offsets. The intended selection is a
        complete bracketed subexpression. First collect left-hand components from
        inner to outer enclosing levels; then collect right-hand components from inner
        to outer levels. Preserve order within each collected group and keep duplicates.
        The result contains component contents as exp objects, excluding their brackets.

        Only interval bounds are checked here, rather than the grammar of the selected
        slice. Invalid bounds return an empty list. See relativeContextTokens when
        only surrounding declarations around one atomic statement are needed.
        """
        if not _valid_interval(self, start, end):
            return []
        relComp=[]
        leftPos=start
        rightPos=end
        while leftPos>0:
            d=0
            i=leftPos
            while d<1 and i>0:
                i=i-1
                if self[i]==_lb:
                    d=d+1
                if self[i]==_rb:
                    d=d-1
            for c in components(self[i+d:leftPos]):
                relComp.append(c)
            leftPos=i
        while rightPos<len(self)-1: 
            d=0
            j=rightPos
            while d<1 and j<len(self):
                if self[j]==_rb:
                    d=d+1
                if self[j]==_lb:
                    d=d-1
                j=j+1
            for c in components(self[rightPos:j-d]):
                relComp.append(c)
            rightPos=j 
        return relComp
    def relativeContextTokens(self,start=0,end=0):
        """List ordinary-formulator declarations surrounding one atomic statement.

        Select the complete bracketed atomic statement with ordinary Python start/end
        offsets, including its brackets and excluding end. The selection must pass
        both isSta and isValue. Inspect siblings at each enclosing level, collecting
        contextTokens on the left from inner to outer levels, then on the right in the
        same inside-out order.

        Return exp tokens of all arities. Duplicate declarations can remain when they
        come from different inspected levels. Invalid bounds or a selection that is
        not one atomic statement return an empty list. This reports lexical surrounding
        declarations; it does not choose one binding group for each occurrence.
        """
        if not _valid_interval(self, start, end):
            return []
        if isSta(self[start:end])==False:
            return []
        if isValue(self[start:end])==False:
            return []
        relContTokens=[]
        leftPos=start
        rightPos=end
        while leftPos>0:
            d=0
            i=leftPos
            while d<1 and i>0:
                i=i-1
                if self[i]==_lb:
                    d=d+1
                if self[i]==_rb:
                    d=d-1
            for v in contextTokens(self[i+d:leftPos]):
                relContTokens.append(v)
            leftPos=i
        while rightPos<len(self)-1: 
            d=0
            j=rightPos
            while d<1 and j<len(self):
                if self[j]==_rb:
                    d=d+1
                if self[j]==_lb:
                    d=d-1
                j=j+1
            for v in contextTokens(self[rightPos:j-d]):
                relContTokens.append(v)
            rightPos=j 
        return relContTokens
    def relativeContextVars(self,start=0,end=0):
        """List variable declarations surrounding one selected atomic statement.

        Use ordinary Python start/end offsets, including the selected statement's
        brackets and excluding end. The slice must be exactly one atomic statement.
        The outward scan is the same as relativeContextTokens, but contextVars keeps
        only zero-arity variable declarations, not higher-arity formulators.

        Return exp variable names, with the left inside-out groups followed by the
        right inside-out groups. Repetitions from different enclosing levels are kept.
        Invalid bounds or a non-atomic selection return an empty list.
        """
        if not _valid_interval(self, start, end):
            return []
        if isSta(self[start:end])==False:
            return []
        if isValue(self[start:end])==False:
            return []
        relContVars=[]
        leftPos=start
        rightPos=end
        while leftPos>0:
            d=0
            i=leftPos
            while d<1 and i>0:
                i=i-1
                if self[i]==_lb:
                    d=d+1
                if self[i]==_rb:
                    d=d-1
            for v in contextVars(self[i+d:leftPos]):
                relContVars.append(v)
            leftPos=i
        while rightPos<len(self)-1: 
            d=0
            j=rightPos
            while d<1 and j<len(self):
                if self[j]==_rb:
                    d=d+1
                if self[j]==_lb:
                    d=d-1
                j=j+1
            for v in contextVars(self[rightPos:j-d]):
                relContVars.append(v)
            rightPos=j 
        return relContVars
    def isSegment(self,segment=(-1,-1)):
        """Check the shape and bounds of a character-exclusion segment.

        A segment must be a list or tuple of exactly two exact int values (booleans
        are not accepted). For (left, right), require both values to be nonnegative
        and left + right <= len(self). Its contents would be
        self[left:len(self)-right], so an empty interval is allowed.

        Return a Boolean. This checks only coordinates: it does not require balanced
        text, bracket boundaries, or an actual cell. (0, 0) is the whole receiver.
        """
        if type(segment)!=tuple and type(segment)!=list:
            return False
        if len(segment)!=2:
            return False
        if type(segment[0])!=int:
            return False
        if type(segment[1])!=int:
            return False
        if segment[0]<0 or segment[0]+segment[1]>len(self) or segment[1]<0:
            return False
        return True         
    def isCellSegment(self,segment=[-1,-1]):
        """Check whether a segment denotes the root or one complete cell's contents.

        Use the (left, right-exclusion) character coordinates accepted by isSegment.
        The root is (0, 0). For a nonroot candidate, both coordinates must be positive
        and adding back the immediately surrounding brackets must give one isValue
        expression. This prevents a span covering several sibling cells from being
        treated as one cell.

        Return a Boolean. The root convention is accepted by coordinates alone; use
        isExp separately when validating arbitrary receiver text.
        """
        if self.isSegment(segment)==False:
            return False
        if segment[0]==0 and segment[1]!=0:
            return False
        if segment[0]!=0 and segment[1]==0:
            return False
        if segment[0]==0 and segment[1]==0:
            return True
        else:
            return isValue(self[segment[0]-1:len(self)-segment[1]+1])
    def isPinSegment(self,pin=[-1,-1]):
        """Test whether a cell segment denotes a node that declares an ordinary token.

        The input uses character-exclusion segment coordinates, not bracket ranks.
        The selected parent node must have a direct bare ordinary-formulator child;
        the declaration child's own argument cells must all be empty, so higher-arity
        formulators can also supply such a declaration.
        Argument formulators and statement heads do not declare pins.

        Return False for an invalid cell segment or malformed receiver. This tests
        whether the selected node is a pin, rather than whether its own token is bound
        by some outer pin. The latter question is answered by scope.
        """
        if self.isCellSegment(pin)==False:
            return False
        nodes = _expressionStructure(self)
        segment = (pin[0], len(self) - pin[1])
        return any((nodes[index].start, nodes[index].end) == segment
                   for index in _pinNodeIndices(nodes))
    def contents(self,*segment):
        """Extract a substring using character-exclusion segment coordinates.

        Accept contents(left, right) or contents((left, right)), with list form also
        supported. Extract self[left:len(self)-right]. A balanced extracted expression
        is returned as exp; an unbalanced text fragment is returned as a plain str.
        For a complete cell's contents, supply a segment from cellSegments.

        With no coordinates, or with coordinates rejected by isSegment, return N,
        the empty exp. This method does not remove enclosing brackets automatically:
        whether they are included depends on the supplied segment.
        """
        if len(segment) == 1:
            segment = segment[0]
        if not self.isSegment(segment):
            return N
        left, right = segment
        text = self[left:len(self)-right]
        return exp(text) if isExp(text) else text
    def cellContents(self,cell):
        """Return the root token of a cell identified by its bracket-rank coordinates.

        cell is a valid (left_rank, right_rank) pair as returned by cells; (0, 0)
        selects the expression root. The selected cell's direct children are replaced
        by empty slots, so this returns its formulator/conjunctor token rather than
        the full selected expression. For the complete contents, combine
        contents(cellSegments([cell])[0]) instead.

        Return exp. A nonexistent or malformed cell selector is not given a fallback:
        indexing the failed cell lookup raises IndexError. The receiver is unchanged.
        """
        return self.contents(self.cellSegments([cell])[0]).rootToken()
    def cellSegments(self,cells=[]):
        """List content segments for all cells, or translate selected bracket ranks.

        With no argument or an empty list, return the root segment [0, 0] followed by
        all nonroot cell-content segments in opening-bracket order. Every valid
        expression, including the empty one, has a root. A content segment [left, right]
        selects self[left:len(self)-right] without the cell's enclosing brackets.

        A nonempty list supplies cell rank pairs: count opening brackets from the left
        and closing brackets from the right, both one-based; [0, 0] is the root.
        Translate valid pairs in the supplied order, keeping repeated selections and
        skipping invalid ones. Pairs may be lists or tuples of exact ints. A top-level
        argument other than a list returns an empty list.

        The empty list means all cells, so it does not request an empty selection.
        These coordinates differ from the absolute end offsets shown by
        tokenTree('cogs'). The scan expects valid receiver text.
        """
        if type(cells) is not list:
            return []
        nodes = _expressionStructure(self)
        if cells:
            indices = (_cell_index(nodes, cell) for cell in cells)
            selected = (nodes[i] for i in indices if i is not None)
        else:
            selected = nodes
        return [[node.start, len(self) - node.end] for node in selected]

    def componentCells(self):
        """Return bracket-rank coordinates of the outermost component cells.

        Each result is a two-element list [left_rank, right_rank], with opening
        brackets counted from the left and closing brackets counted from the right.
        Only depth-one cells are selected, in source order; the root and descendants
        of components are omitted. A formula's literal text between its components
        does not affect the bracket counts.

        Return an empty list for invalid expression text or an expression with no
        outer bracketed components. Use cells for every node in the expression tree.
        """
        cells = []
        if isExp(self)==False:
            return cells
        current_cell = []
        oBracketCount = 0
        cBracketCount = self.count(_rb)
        depth = 0
        for char in self:
            if char == _lb:
                oBracketCount = oBracketCount+1
                if depth==0:
                    current_cell.append(oBracketCount)
                depth += 1
            elif char == _rb:
                cBracketCount = cBracketCount-1
                depth -= 1
                if depth == 0:
                    current_cell.append(cBracketCount+1)    
                    cells.append(current_cell)
                    current_cell = []
        return cells
    def cells(self,cellSegments=[]):
        """Return cell rank pairs for all cells or supplied content segments.

        An omitted or empty list selects every segment returned by cellSegments.
        Otherwise supply a list of character-exclusion segments; invalid segments are
        skipped. For each valid nonroot segment, count opening brackets up to its
        content start and closing brackets from its content end toward the right.
        Return these one-based ranks as tuples. The root is always (0, 0).

        Preserve the supplied order and repeated selections. A top-level argument
        that is not a list returns an empty list. The empty expression has one root,
        so exp('').cells() returns [(0, 0)].
        """
        if type(cellSegments) is not list:
            return []
        nodes = _expressionStructure(self)
        if not cellSegments:
            return [node.cell for node in nodes]
        by_segment = {(node.start, len(self) - node.end): node.cell for node in nodes}
        result = []
        for segment in cellSegments:
            if self.isSegment(segment):
                cell = by_segment.get(tuple(segment))
                if cell is not None:
                    result.append(cell)
        return result

    def pins(self):
        """Return the bracket-rank cells of every node that declares an ordinary token.

        A pin node has a direct child that is a bare ordinary formulator, including a
        variable or a higher-arity formulator whose child slots are all empty.
        The returned coordinates identify the parent nodes, not their declaration
        children. Results follow parser preorder and include the root when applicable.

        Structural tokens do not act as ordinary declarations. Repeated inner
        declarations still identify pin nodes even when an outer pin already connects
        the same token. Invalid receiver text gives an empty list.
        """
        nodes = _expressionStructure(self)
        return [nodes[index].cell for index in _pinNodeIndices(nodes)]

    def complexity(self):
        """Return the sum of node complexities in this expression tree.

        Each node contributes 0.01, multiplied at a pin by the number of
        distinct formulators it pins. For example, exp('[a][b]').complexity()
        gives 0.04. The root pins two formulators and there are two leaves.
        """
        return complexity(self)

    def scope(self,cellSegment=(-1,-1)):
        """Find the outermost actual pin of the token occurrence in a selected cell.

        cellSegment uses character-exclusion coordinates, not bracket ranks. Locate
        the corresponding structural node and consult its actual enclosing pin.
        For an ordinary occurrence with a pin, return that pin node's content segment.
        A local pin is not created merely because an unpinned occurrence has a familiar
        spelling. An outer pin remains effective across repeated inner declarations.

        Return [-1, -1] if the selection is invalid, the receiver cannot be parsed,
        or the ordinary occurrence has no pin. Fixed structural tokens use the legacy
        display convention [0, 0]; this value does not mean that those tokens have an
        ordinary-formulator binding. The returned coordinates never mutate the text.
        """
        if not self.isCellSegment(cellSegment):
            return [-1,-1]
        nodes = _expressionStructure(self)
        segment = (cellSegment[0], len(self) - cellSegment[1])
        for index, node in enumerate(nodes):
            if (node.start, node.end) != segment:
                continue
            if _fixedSemanticToken(node.token):
                return [0,0]
            pin = _pinBindings(self)[index]
            if pin is None:
                return [-1,-1]
            bound = nodes[pin]
            return [bound.start, len(self) - bound.end]
        return [-1,-1]

    def findPos(self, string='', n=1):
        """Return the zero-based character position of a one-based occurrence.

        Search for the nth occurrence of string in the receiver, advancing one
        character after each hit so overlapping matches count. For example,
        exp('aaaa').findPos('aa', 2) returns 1. string follows the normal str.find
        substring contract, including its behavior for an empty substring.

        Return -1 when the occurrence does not exist or n is not a positive exact
        int. Boolean values are not accepted as occurrence numbers. No expression
        parsing or bracket-boundary filtering is performed.
        """
        if type(n)!=int:
            return -1
        elif n<0:
            return -1
        find = self.find(string)
        if find>-1:
            i=1
            while find != -1 and i != n:
                find = self.find(string, find + 1)
                i = i+1
        return find
       
    def cellSegment(self,start=-1):
        """Find a content segment from the character offset where a cell begins.

        start is the offset immediately after a cell's opening bracket, not the
        offset of the opening bracket itself. Scan forward to its matching closing
        bracket and return [start, right], where right is the number of characters
        from that closing bracket through the end of the receiver. The extracted
        contents are self[start:len(self)-right].

        The special start value 0 selects the root and returns [0, 0]. A non-int,
        out-of-range start, or a position not preceded by '[' returns [-1, -1].
        This scanner expects balanced receiver text; it does not independently
        validate the entire expression.
        """
        if type(start)!=int:
            return [-1,-1]
        elif start==0:
            return [0,0]
        elif start<0 or start>len(self)-1:
            return [-1,-1]
        if self[start-1]==_lb:
            d=1
            j=start-1
            last=j
            while d>0 and j<len(self)-1:
                j=j+1
                old_d=d
                if self[j]==_lb:
                    d=d+1
                elif self[j]==_rb:
                    d=d-1
                if d==1 or (old_d==1 and d==2):
                    last=j
            return [start,len(self)-(last+1)]          
        else:
            return [-1,-1]
    def subComponentToken(self,i=-1):
        """Return the token of the cell whose opening bracket is at offset i.

        This index refers to the opening bracket itself, unlike cellSegment's content
        start. Scan just inside that bracket and retain the selected root's literal
        text while replacing each direct child expression by '[]'. Return exp.
        The sentinel i == -1 selects the whole expression's rootToken.

        An invalid index or a character other than an opening bracket returns N.
        On valid text an empty selected cell also has token N. No proof or semantic
        comparison is performed.
        """
        if type(i)!=int:
            return N
        elif i<-1 or i>len(self)-1:
            return N
        if i==-1:
            return self.rootToken()
        expression=self
        if expression[i]==_lb:
            d=1
            j=i
            token=''
            while d>0 and j<len(expression)-1:
                j=j+1
                old_d=d
                if expression[j]==_lb:
                    d=d+1
                elif expression[j]==_rb:
                    d=d-1
                if d==1 or (old_d==1 and d==2):
                    token=token+expression[j]
            return exp(token)
        else:
            return N        
    def rootToken(self):
        """Remove each direct child's contents while retaining its empty slot.

        Return an exp consisting of the outer literal text and one '[]' for each
        direct child. For example, exp('F[x][G[y]]').rootToken() returns exp('F[][]'),
        and a statement with two components has token exp('[][]'). The empty root has
        token N. This is a depth scan for valid expression text and leaves the receiver
        unchanged; it does not validate arbitrary malformed input.
        """
        i=0
        d=0
        j=i
        token=''
        while j<len(self):
            old_d=d
            if self[j]==_lb:
                d=d+1
            elif self[j]==_rb:
                d=d-1
            if d==0 or (old_d==0 and d==1):
                token=token+self[j]
            j=j+1
        return exp(token)    

    def doMatch(self,cell1,cell2):
        """Compare two cell occurrences in their shared enclosing expression.

        cell1 and cell2 are bracket-rank pairs, normally obtained from cells.
        Each must be a list or tuple of two exact integers, as in cellSegments.
        Both selected subtrees must have the same ordered tree structure and fixed
        structural syntax. Their internal common-pin patterns must agree; a pin
        outside a selected subtree must retain its actual enclosing identity and token
        spelling in the other occurrence. Equal unpinned spellings alone do not create
        a common identity.

        Return a Boolean. Invalid receiver text, malformed rank pairs, and nonexistent
        cells return False. This uses occurrence-aware subtree signatures, so it
        retains surrounding pins that would be lost by simply extracting two strings
        and comparing them in isolation.
        """
        nodes = _expressionStructure(self)
        if not nodes:
            return False
        first = _cell_index(nodes, cell1)
        second = _cell_index(nodes, cell2)
        if first is None or second is None:
            return False
        return _subtreeSignature(self, first) == _subtreeSignature(self, second)

    def tree(self,caption,sibling=2,level=2,formulaColor='white',statementColor='white'):
        """Return a TikZ expression-tree drawing with tokens as node labels.

        The root and every bracketed cell become nodes. Each label is that node's
        root token, with its child contents replaced by empty slots. Each leaf
        receives its own column. A parent is centered over the columns of its
        descendants. sibling and level set the horizontal column spacing and
        vertical level spacing in centimetres. formulaColor and statementColor choose fills
        according to whether the displayed token is a formula or a statement.

        caption is a retained compatibility parameter; the current renderer does not
        insert it into the output. Return LaTeX source as str without printing,
        recording a notebook item, or modifying the expression. Malformed text raises
        ValueError. Escape literal labels after choosing the colour of each node.
        """
        nodes = _expressionStructure(self)
        if not nodes:
            raise ValueError("A tree requires a valid expression.")

        # Reverse preorder visits children before parents. Each subtree
        # occupies as many consecutive columns as it has leaves.
        widths = [1] * len(nodes)
        for i in reversed(range(len(nodes))):
            if nodes[i].children:
                widths[i] = sum(widths[c] for c in nodes[i].children)

        output = [r"\begin{tikzpicture}[baseline=(current bounding box.north), "
                  rf"x={sibling}cm, y={level}cm, "
                  r"every node/.style={shape=rectangle, draw=black, align=center, "
                  r"fill=white, font=\ttfamily}]"]
        depths = [0] * len(nodes)
        column = 0
        for i, node in enumerate(nodes):
            if i:
                depths[i] = depths[node.parent] + 1
            # In preorder, the next free column is the first leaf below i.
            # Subtract the root's midpoint to put it at the origin.
            x = column + (widths[i] - widths[0]) / 2
            if x.is_integer():
                x = int(x)
            color = formulaColor if isFor(node.token) else statementColor
            output.append(rf"\node[fill={color}] (ada{i}) at ({x},{-depths[i]}) "
                          rf"{{{_latex_label(node.token)}}};")
            if i:
                output.append(rf"\draw (ada{node.parent}) -- (ada{i});")
            if not node.children:
                column += 1
        output.append(r"\end{tikzpicture}")
        return "".join(output)

    def cell(self, show=''):
        """Return a nested boxed LaTeX display of a valid expression.

        A formula is wrapped in one pair of brackets for layout. This display
        requires balanced syntax only, so a witness conflict can be inspected
        without accepting the inference. The default layout and show == 'compact'
        use different spacing and box styles. Other show values select the
        default. The original expression remains unchanged.

        A structural prepass identifies each node's token and the literal marker
        positions owned by genuine argument nodes. Only ':', '!' and '#' at
        those positions receive proof-oriented line breaks or labels. A leading
        colon in a transcript fragment labels its first conclusion, distinguishing
        it from the premise of a conditional inference.
        Ordinary punctuation inside names, including children of actual inferences,
        remains literal text. Both layouts escape LaTeX special characters
        in the literal labels. An outlined square marks each empty position
        in both layouts, including slots inside a formulator. The empty
        statement itself has no positions.

        Return a LaTeX string. Invalid receiver text raises ValueError. This is a
        presentation operation; it does not record a proof step or check an assertion.
        """
        if not isExp(self):
            raise ValueError("A cell display requires a valid expression.")
        if not isSta(self):
            self = _bracketed(self)
        escapes = _latex_positions(self)
        nodes = _expressionStructure(self)
        tokens = {node.start - 1: node.token for node in nodes[1:]}
        logical_boxes = set()
        logical_markers = set()
        transcript_starts = set()
        for node in nodes:
            if not _argument_shape(node.token):
                continue
            if _premise_count(node.token) is None and node.token.startswith(_im):
                transcript_starts.add(node.start)
            if _im in node.token:
                logical_boxes.add(node.start - 1)
            # Only literal positions owned by this node are markers. Its
            # children may contain ordinary punctuation-bearing formulators.
            cursor = node.start
            for child_index in node.children:
                child = nodes[child_index]
                logical_markers.update(range(cursor, child.start - 1))
                cursor = child.end + 1
            logical_markers.update(range(cursor, node.end))
        # Emit a complete box at the opening of each empty cell. Its
        # closing bracket still controls spacing before adjacent cells.
        slot = r"{\setlength{\fboxsep}{1pt}\fbox{\rule{0pt}{.65em}\hspace{.65em}}}"
        if show=='compact':
            output="\\smallskip $$\\scalebox{0.8}{"
            text=''
            for i in range(0,len(self)):
                if self[i]==_lb:
                    #if i>0 and self[i-1]==_rb:
                    #    output=output+", 
                    if i in logical_boxes:
                        output=output+'\\texttt{'+text+'}\\colorbox{gray!60}{\\minibox[frame]{'
                    elif not tokens[i]:
                        output += r"\texttt{" + text + "}" + slot
                    elif isVar(tokens[i]):
                        output=output+'\\texttt{'+text+'}\\colorbox{white}{{'
                    else: 
                        output=output+'\\texttt{'+text+'}\\colorbox{gray!30}{\\minibox[frame]{'
                    text=''
                elif self[i]==_rb:
                    if self[i - 1] != _lb:
                        output=output+'\\texttt{'+text+'}}}'
                    text=''
                    if i+1<len(self):
                        if self[i+1]==_lb:
                            output=output+'\\hspace{0.5mm}'
                elif i in transcript_starts:
                    output += r"\textbf{Conclusion }"
                elif self[i]==_im and i in logical_markers:
                    output=output+'\\texttt{'+text+'}\\vspace{2mm}\\\\'
                    text=''
                elif self[i]==_comment and i in logical_markers:
                    output += r"\texttt{" + text + r"}\vspace{2mm}\\ \textbf{Comment: }"
                    text=''
                elif self[i]==_as and i in logical_markers:
                    output=output+'\\texttt{'+text+'}\\vspace{2mm}\\\\ \\textbf{Assuming:}'
                    text=''
                else:
                    text += _latex_character(self[i], i in escapes)
            output=output+'\\texttt{'+text+'}}$$\\smallskip'
            return output
        else:
            output="\\smallskip\\setlength{\\ULdepth}{8pt} $$"
            text=''
            for i in range(0,len(self)):
                if self[i]==_lb:
                    #if i>0 and self[i-1]==_rb:
                    #    output=output+", 
                    if i in logical_boxes:
                        output=output+'\\texttt{'+text+'}\\colorbox{gray!30}{\\minibox[frame]{'
                    elif not tokens[i]:
                        output += r"\texttt{" + text + "}" + slot
                    elif isVar(tokens[i]):
                        output=output+'\\texttt{'+text+'}{\\colorbox{white}{'
                    else: 
                        output=output+'\\texttt{'+text+'}{\\minibox[frame]{'
                    text=''
                elif self[i]==_rb:
                    if self[i - 1] != _lb:
                        output=output+'\\texttt{'+text+'}}}'
                    text=''
                    if i+1<len(self):
                        if self[i+1]==_lb:
                            output=output+'\\hspace{1mm}'
                elif i in transcript_starts:
                    output += r"\textbf{Conclusion }"
                elif self[i]==_im and i in logical_markers:
                    if self[i+1]!=_im and self[i+1]!=_as and self[i-1]!=_lb and self[i-2:i]!=_lb+_im:
                        output=output+'\\texttt{'+text+'}\\vspace{2mm}\\\\'
                        text=''
                elif self[i]==_comment and i in logical_markers:
                    output += r"\texttt{" + text + r"}\vspace{2mm}\\ \textbf{Comment: }"
                    text=''
                elif self[i]==_as and i in logical_markers:
                    if self[i+1]!=_im and self[i+1]!=_as:
                        if self[i-2:i]!=_lb+_im:
                            output=output+'\\texttt{'+text+'}\\vspace{2mm}\\\\ \\textbf{Assume: }'
                        else:
                            output=output+'\\texttt{'+text+'}\\textbf{Assume: }'
                        text=''
                else:
                    text += _latex_character(self[i], i in escapes)
            output=output+'$$'
            return output     
    def tokenTree(self, show=''):
        """Return a Forest token tree, optionally annotated with coordinates.

        Every cell, including the root, is labelled by its token. With show == '',
        return the plain token tree. With show == 'ranks', add each node's cell ranks:
        opening brackets counted from the left, closing brackets from the right,
        and (0, 0) for the root.

        With show == 'cogs', display ordinary Python start/end offsets of the node's
        contents: self[start:end], with end excluded and the enclosing brackets omitted.
        The root interval is [0, len(self)) and an empty cell has equal endpoints.
        These are not the (left, right-exclusion) segments used by contents.

        Return LaTeX source as str, with no notebook side effects. An unrecognized show
        value returns None. Malformed text raises ValueError. Escape literal
        labels while keeping coordinates relative to the original expression.
        """
        if show not in ("", "ranks", "cogs"):
            return None
        nodes = _expressionStructure(self)
        if not nodes:
            raise ValueError("A token tree requires a valid expression.")
        return _forest_tree(self, nodes, show)

    def cellTree(self):
        """Return a Forest expression tree labelled only by cell rank coordinates.

        The root is labelled (0, 0); every other cell is labelled by its one-based
        opening-bracket rank from the left and closing-bracket rank from the right.
        The hierarchy follows the receiver's bracket structure and includes empty
        cells. Return a LaTeX math-display string without printing or notebook changes.
        Malformed text raises ValueError.
        """
        nodes = _expressionStructure(self)
        if not nodes:
            raise ValueError("A cell tree requires a valid expression.")
        return _forest_tree(self, nodes, "cells")

    def scopeTree(self,variable='x'):
        """Return a Forest tree highlighting exact token matches and their actual pins.

        The legacy parameter name variable also accepts higher-arity formulators such
        as 'F[]', or a structural token. Select every node whose token exactly equals
        the supplied text, then also highlight each selected occurrence's outermost
        actual pin. Highlighted nodes are bold with a shaded fill.

        Unpinned occurrences are highlighted individually without inventing a pin.
        Selecting a structural token highlights its occurrences alone. The expression
        and its binding relationships are unchanged. Return LaTeX source as str;
        invalid receiver text raises ValueError.
        """
        nodes = _expressionStructure(self)
        if not nodes:
            raise ValueError("A scope tree requires a valid expression.")
        bindings = _pinBindings(self)
        selected = {index for index, node in enumerate(nodes)
                    if node.token == variable}
        highlighted = selected | {bindings[index] for index in selected
                                  if bindings[index] is not None}

        return _forest_tree(self, nodes, "highlight", highlighted)

    def matchTree(self, cell=(0, 0)):
        """Highlight matching subtree roots using the same pin semantics as doMatch.

        Select a bracket-rank pair from cells, with (0, 0) for the root.
        A nonexistent cell raises IndexError. Match in the original tree so
        external pins retain their identities. Return Forest source without
        changing the expression or recording a proof.
        """
        nodes = _expressionStructure(self)
        selected = _cell_index(nodes, cell)
        if selected is None:
            raise IndexError("No such cell in this expression.")

        # Only equal-sized subtrees can match. They are disjoint, so their
        # signatures together visit at most the nodes of the whole tree.
        sizes = [1] * len(nodes)
        for i in range(len(nodes) - 1, 0, -1):
            sizes[nodes[i].parent] += sizes[i]
        text = str(self)
        target = _cachedSubtreeSignature(text, selected, ())
        highlighted = {i for i, size in enumerate(sizes)
                       if size == sizes[selected]
                       and _cachedSubtreeSignature(text, i, ()) == target}
        return _forest_tree(self, nodes, "highlight", highlighted)

    def plotCells(self):
        """Return a rotated TikZ coordinate plot of the expression's cells.

        Plot each bracket-rank pair from cells on a square grid, include the root
        (0, 0), and shade rectangles extending from each point to the far grid corner.
        The drawing's grid size is the number of cells, including the root, and the
        coordinate scope is rotated through 45 degrees.

        Draw all rectangles before placing a single dot at each cell. No
        notebook or proof state is changed. The receiver is expected to be
        valid expression text.
        """
        cells = self.cells()
        n = len(cells)
        parts = [r"\begin{tikzpicture}[scale=0.3]\begin{scope}[rotate=45]" + "\n",
                 rf"\draw[gray] (0,0) grid ({n},{n});"]
        for x, y in cells:
            parts.append(rf"\draw[thick, fill=gray, fill opacity=0.4] ({n},{n}) rectangle ({x},{y});")
        for x, y in cells:
            parts.append(rf"\draw[fill=white] ({x},{y}) circle (5pt);")
        parts.append(r"\end{scope}\end{tikzpicture}")
        return "".join(parts)

    def decompound(expr):
        """Perform one presentation-level reduction of an expression's outer syntax.

        For a statement with several components, join individually stated components
        with commas. Empty expressions and single-component statements are returned
        unchanged. For a formula, decompose it into outer literal runs and statement
        runs, then use tuple or list formatting according to the neighboring literal
        characters. Spaces and common punctuation are treated as natural separators.

        Return exp for use by the later stages of natural. This helper does not
        recursively reduce every nested cell on its own and does not establish a
        semantic equivalence; formatting may lose information. The receiver should
        be a valid expression. Invalid text raises ValueError.
        """
        if not expr:
            return expr
        if isSta(expr):
            items = components(expr)
            if len(items) == 1:
                return expr
            return exp(", ".join(map(_bracketed, items)))

        nodes = _expressionStructure(expr)
        if not nodes:
            raise ValueError("Natural rendering requires a valid expression.")
        parts = []
        start = 0
        for run, formatter in _natural_runs(expr, nodes, nodes[0]):
            opening = nodes[run[0]].start - 1
            end = nodes[run[-1]].end + 1
            parts.extend((expr[start:opening], formatter(expr[opening:end])))
            start = end
        parts.append(expr[start:])
        return exp("".join(parts))

    def reservedVars(self):
        """Return the receiver's reserved variable names and optionally print a remark.

        Delegate to module-level reservedVars, retaining its ordered exp-name list and
        invalid-input fallback. When the global notebook printing option is True,
        print and flush a diagnostic line directly to the console. Short writes
        are retried and an invalid write count raises OSError. With printing=False,
        return the same list silently. The remark adds no notebook entry.
        """
        variables = reservedVars(self)
        if _par["printing"]:
            names = ", ".join(_notebook_literal(name, quoted=True) for name in variables) or '""'
            subject = _notebook_literal(self, quoted=True)
            _print_notebook(f'Remark: Reserved variables of {subject} are: {names}.\n')
        return variables
    def natural(self, logic="", instruction="", *, fixed=()):
        """Render an expression in the requested display dialect.

        instruction == 'original' returns this exp unchanged, and instruction == 'cell'
        delegates to cell and returns its boxed LaTeX string. Any other instruction
        uses natural reduction and returns a plain str. fixed supplies ambient
        names so an existing condition is not displayed as a new parameter.
        Supply a single name, a context statement or an iterable of names.

        Classify inference nodes and pins before displaying empty slots as
        stars. Quote a literal "F*" so it remains distinct from unary F[].
        Label an inference with a direct slot on either side as an open
        template. Within it, mark local declarations as "input" or "fresh"
        and leave fixed conditions unmarked. Slots inside a component
        belong to that component.
        Describe fresh output notation and distinguish input notation from
        conditions in every logic. Omit unused local parameters of
        assertions. Mark each inference obtained as a conclusion as a
        separate rule. Delimit nested premises and longer names in unary
        applications. Quote formulators with spaces or list punctuation,
        so [a]! reads as "[]!"(a) and a! stays literal. Preserve the brackets
        of transcript fragments such as ![a] used as premises. Escape invisible
        characters and mark non-NFC spellings inside quoted names. Write P(a)
        if Pa is fixed or occurs as a name in the expression. Inside a formula
        or group, show a rule's declarations in their written positions
        with repetitions intact. Give each group
        its own parentheses. No display pass changes the original bindings
        or proof statements.

        The original text is immutable. Natural reduction is intentionally lossy:
        different formal expressions can have the same readable rendering, and the
        formal grouping cannot in general be reconstructed from it. Use the original
        expression for proof operations and semantic comparison. Natural
        reduction raises ValueError for malformed text or a fresh output
        conflicting with a premise or enclosing pin, including an ambient
        name in fixed. No notebook entry or deduction is created.
        """
        if instruction=="original":
            return self
        if instruction=="cell":
            return self.cell()
        # Phase 1: classify inferences with their original token spellings.
        if not isExp(self):
            raise ValueError("Natural rendering requires a valid expression.")
        fixed = _context_tokens(fixed)
        _check_inferences(self, fixed)
        return _natural_display(self, fixed)

                                         ##############################
N=exp('')                                # ADA Tokens               #
NN=exp('')('')                        #                            #
I=exp(NN+_im+NN)              #                            #
                                        ##############################

# ============================================================================
# Stateful argument construction, deduction, and closure
# ============================================================================



def _proof_statement(items):
    """Combine proof inputs without turning an empty statement into a slot.

    Check all leaves before recording a step. Empty materials disappear
    at every depth before grouping. An explicit [] keeps its position.
    """
    statement = _normalise_material(items, proof=True)
    _check_inferences(statement)
    return statement


def extraction_statement(assumptions, statement, *, context=N, witnesses=()):
    """Assemble the outer inference for a nested result, without proving it.

    Supply the crossed assumption lines in outer-to-inner order, the
    already closed statement and the common ambient vocabulary. Use ()
    for no assumptions, (N,) for an explicit empty assumption. The names
    generated by deductions in the crossed scopes are witnesses. Names
    generated by the result itself are declared directly in statement.
    As with exp.proposition, the caller supplies the checked origins.
    Only argument.extract or a checked rewrite establishes evidence.
    """
    if not isSta(statement):
        raise ValueError("Extraction requires a completed statement.")
    ambient = _context_tokens(context)
    generated = _context_tokens(witnesses, declarations_only=True)
    declared = ambient | generated
    premise = []
    discharge = False
    if isinstance(assumptions, str):
        assumptions = (assumptions,)
    for line in assumptions:
        # A single declaration is returned bare by argument.assume.
        if _isDeclarationToken(line):
            line = _state(line)
        if not isSta(line):
            raise ValueError("Supply the crossed assumption statements in order.")
        discharge = True
        _check_inferences(line, declared)
        for component in components(line):
            if _isDeclarationToken(component):
                if component in declared:
                    continue
                declared.add(component)
            premise.append(component)
    return _state(sorted(ambient)).proposition(
        _state(premise) if discharge else _omitted, statement=statement,
        witnesses=generated | set(contextTokens(statement)))


def _propositional_assumption(statement, fixed, declared, history=None):
    """Supply missing vocabulary without joining independent pin groups."""
    if history is None:
        history = _NameHistory()
    occupied = _ScopedNames(fixed)
    occupied.update(declared)
    groups = list(_automatic_groups(statement, occupied))
    names = {name for name, _, eligible in groups if eligible}
    if not names:
        return statement
    occupied.update(reservedTokens(statement))
    literals = {t.replace(NN, "") for t in reservedTokens(statement)}
    cursors = {}
    claimed = set()
    replacements = {}
    automatic = []
    for name, group, eligible in groups:
        if name in names and (not eligible or name in claimed):
            name = _rewriteToken(name, occupied, literals, cursors=cursors, history=history)
            occupied.add(name)
            literals.add(name.replace(NN, ""))
            replacements.update((i, name) for i in group)
        if eligible:
            claimed.add(name)
            automatic.append(name)
    if replacements:
        statement = _renderExpressionTokens(_expressionStructure(statement), replacements)
    return _state(automatic) + statement


class _ProofContext:
    """Share the append-only records visible when a child was opened.

    Each level stops at its own boundary, including for a grandchild opened
    after the root has advanced. Replay uses the same boundary for the
    witness list to distinguish introduced notation from parameters.
    """
    __slots__ = ("outer", "steps", "limit", "outputs", "output_limit", "closure_limit",
                 "assumption_limit")

    def __init__(self, parent):
        self.outer = parent._context if parent is not None else None
        self.steps = parent._steps if parent is not None else ()
        self.limit = len(self.steps)
        # Two children can finish without any intervening line in their
        # parent. A step count alone cannot tell which one finished first.
        self.closure_limit = parent._completed if parent is not None else 0
        self.assumption_limit = len(parent._assumption_lines) if parent is not None else 0
        self.outputs = parent._witness_tokens if parent is not None else ()
        self.output_limit = len(self.outputs)

    def _levels(self):
        levels = []
        scope = self
        while scope is not None:
            levels.append(scope)
            scope = scope.outer
        return reversed(levels)

    def __iter__(self):
        for scope in self._levels():
            for i in range(scope.limit):
                yield from components(scope.steps[i][1])

    def witnesses(self):
        return {scope.outputs[i] for scope in self._levels() for i in range(scope.output_limit)}


class _CitationIndex:
    """Share earlier evidence without admitting a parent's later spellings.

    Each spelling stores its first local step. Repetition must never move
    that step past an existing child's boundary. Groups retain insertion
    order so a reformulation can still cite the earliest visible source.
    """
    __slots__ = ("groups", "parent", "limit")

    def __init__(self, parent, limit):
        self.groups = {}
        self.parent = parent
        self.limit = limit

    def add(self, key, fact, step):
        self.groups.setdefault(key, {}).setdefault(fact, step)

    def _levels(self):
        index, limit = self, None
        while index is not None:
            yield index.groups, limit
            index, limit = index.parent, index.limit

    def __contains__(self, key):
        for groups, limit in self._levels():
            group = groups.get(key)
            if group and (limit is None or next(iter(group.values())) < limit):
                return True
        return False

    def source(self, key, requested):
        """Prefer an exact citation, otherwise use the earliest visible spelling."""
        source = None
        for groups, limit in self._levels():
            group = groups.get(key)
            if not group:
                continue
            if requested in group and (limit is None or group[requested] < limit):
                return requested
            first = next(iter(group))
            if limit is None or group[first] < limit:
                source = first
        if source is None:
            raise KeyError(key)
        return str(source)

    def facts(self):
        """Supply the original facts when a changed pin requires a fresh check."""
        for groups, limit in self._levels():
            for group in groups.values():
                for fact, step in group.items():
                    if limit is None or step < limit:
                        yield fact


def _restore_comments(source, proof):
    """Overlay a child's annotations after freshening its logical transcript.

    The two proof trees agree on every logical block and its width. Match
    those blocks by position, retaining aliases for declarations in scope
    at each comment. An annotation cannot affect allocation of a proof name.
    """
    before, after = _expressionStructure(source), _expressionStructure(proof)
    additions = []
    pending = [(0, 0, {})]
    while pending:
        i, j, aliases = pending.pop()
        old, new = before[i], after[j]
        pos = target = 0
        offset = new.start
        blocks = _argument_shape(old.token)
        for k, (marker, width) in enumerate(blocks):
            if marker == _comment:
                start = before[old.children[pos]].start - 1
                end = before[old.children[pos+width-1]].end + 1
                statement = source[start:end]
                if aliases:
                    nodes = _expressionStructure(statement)
                    names = {n: aliases[node.token] for n, node in enumerate(nodes)
                             if node.token in aliases}
                    statement = _renderExpressionTokens(nodes, names)
                additions.append((offset, _comment + statement))
            else:
                for n in range(width):
                    a, b = old.children[pos+n], new.children[target+n]
                    if marker == _na:
                        # The final @ of a body is a selected result.
                        if not i or k + 1 < len(blocks):
                            pending.append((a, b, aliases.copy()))
                    elif before[a].bare and before[a].token != after[b].token:
                        aliases[before[a].token] = after[b].token
                target += width
                # A zero-width block still occupies a literal ! in the proof.
                offset = after[new.children[target-1]].end + 1 if width else offset + 1
            pos += width
    start = 0
    parts = []
    # Equal offsets retain the order of consecutive comments.
    for offset, text in sorted(additions, key=lambda pair: pair[0]):
        parts.extend((proof[start:offset], text))
        start = offset
    return exp("".join(parts) + proof[start:])


def _naming_proof(notes, steps):
    """Recognise a checked final introduction with no new premises.

    Preliminary deductions may be used in the proof, but cannot bind
    another local name on which the exported expression could depend.
    """
    if not steps or steps[-1][0] != "conclusion":
        return False
    if not isinstance(notes.get(len(steps)-1, (None, None))[0], _Introduction):
        return False
    return all(kind == "conclusion" and not contextTokens(statement)
               for kind, statement in steps[:-1])


class argument():
    """Build a deductive argument with explicit assumptions, conclusions, and scope.

    The public workflow is to introduce assumptions with assume(), restate
    available facts with restate(), and apply established inferences or completed
    children with conclude(). introduce() gives an expression a fresh name
    with a checked defining equality. compute() searches for the intervening steps to
    a requested conclusion. end() closes the local assumptions into a resulting
    statement. It returns an inference when there is a local assumption block.
    The parent and later blocks in its scope can incorporate this
    result with conclude(child). extract(child) also reaches a completed
    result in a nested branch by discharging intervening assumptions.
    A later block can use only the selected result and cannot acquire
    the child's private statements.

    An argument keeps its logical record separate from its presentation.

    - _context is an immutable snapshot of the parent's available components
      when this block opened. A root starts with no inherited components.
    - _display_notes keeps citations, applied rules, equivalent spellings
      and written inputs for replay. None adds a step to the formal transcript.
    - _comments holds statements at logical step boundaries. _commented_children
      preserves annotated copies of embedded proofs. Neither supplies evidence.
    - _steps stores local (kind, statement) pairs in chronological order.
      _available() combines their components with _context for deduction checks.
    - _fixed_tokens tracks declarations. _reserved_tokens also includes
      local names in available facts. _private_tokens reserves spellings in
      embedded proofs without making them available to the argument.
    - _citation_index groups established spellings by their proof signatures
      under the current fixed pins. The order within a group is for display.
    - _witness_tokens records the outputs introduced by this block for
      closure and replay. Only these names can be exported as fresh.
    - _stat assembles the formal argument transcript from _transcript_parts
      for replay and for reserving names already appearing in stored proofs.
      Logical availability comes from _context and _steps.
    - _lines, _lineNo, and _lineNoPrefix support numbered queries and notebook
      references. Child openings occupy a line in the parent.
    - _conclusion stores the completed result, and _closed prevents further proof
      steps once end() has succeeded. _parent identifies the direct parent.
    - _auto_declare enables automatic vocabulary declarations. _dialect selects
      expression rendering; _theme selects the surrounding proof presentation.

    Creating and using arguments also updates the module's notebook and expression
    registry. The printing setting controls console output without disabling that
    recording. If printing fails, the operation can be retried without losing a
    line number or adding a proof step. Narrative phrases are chosen randomly
    for presentation only. Each argument has its own notebook identity and
    cannot be copied or pickled. Open a child to reason from an existing
    context. Expressions can be pickled separately from their proofs.

    For example, an identity inference under a fixed vocabulary can be built with:

        theory = argument()
        theory.assume("P[]", "a")
        child = argument(theory)
        fact = child.assume("P[a]")
        child.restate(fact)
        child.end()
        theorem = theory.conclude(child)

    Assumptions are explicit premises, not automatically certified truths. The
    class checks the implemented deduction and scope conditions; it does not
    decide whether an arbitrary supplied axiom system is consistent.
    """
    @_notebook_operation
    def __init__(self, cont=None, *, name=_omitted, theme=_omitted, dialect=_omitted,
                 logic=_omitted, auto_declare=_omitted):
        """Create a root argument or a child of an existing open argument.

        If cont is an argument, retain it as the direct parent and take a snapshot
        of its currently available components for the child. The snapshot
        stays fixed for the lifetime of this child. The child inherits vocabulary
        settings, theme and dialect before applying explicit keyword overrides.
        A closed parent raises ValueError before the child is registered. A value of
        cont that is not an argument follows the root-argument branch; it is not
        interpreted as a list of initial assumptions.

        The keywords name, theme, dialect and auto_declare configure an argument.
        Roots default to theme="basic", dialect="original" and auto_declare=False.
        The legacy logic="propositional" enables automatic vocabulary unless
        auto_declare is supplied. Other legacy labels select explicit declarations.
        The specialisation rules are identical for every root and child.
        The themes basic, fitch, narrative, theory and language select only
        the presentation. The language theme distinguishes vocabulary and
        open positions from assumptions and conclusions. An unmatched theme
        produces no _addLine text.

        Initialize an empty transcript and proof record, register the argument under
        its notebook number, and write its opening heading. A child opening also
        reserves the parent's next line and installs a child-object notebook reference.
        A supplied child name joins the nonempty parts of the parent and child
        names with " - ". Omitting the name leaves the child heading unnamed.
        Reinitializing an argument or using it as its own parent raises ValueError.
        Construction returns None, as usual for __init__.
        """
        self._open(cont, name, theme, dialect, logic, auto_declare)

    def _open(self, cont, name=_omitted, theme=_omitted, dialect=_omitted,
              logic=_omitted, auto_declare=_omitted):
        global _expNo
        # Old notebook references and descendant snapshots rely on this
        # object's original identity and append-only record.
        if cont is self:
            raise ValueError("An argument cannot be its own parent.")
        if hasattr(self, "_steps"):
            raise ValueError("An argument cannot be reinitialized. Create a new argument.")
        self._parent = parent = cont if isinstance(cont, argument) else None
        if parent is not None:
            parent._require_open()
        self._start_record(parent)
        self._pending = parent._pending if parent is not None else None
        self._auto_declare = False
        self._theme="basic"
        self._dialect="original" #"cell", "natural"
        self._prefix=''
        self._name=''
        self._maxDigits=3
        self._lineLabel='L:'
        self._space=' '
        self._assumptionPhrases=[' Assume: ',' Suppose we have: ', ' Let us assume: ', ' Let us suppose: ', ' We assume: ', ' We suppose: ']
        self._conclusionPhrases=[' Therefore, ',' So, ',' Then: ', ' We thus obtain: ',' This gives us: ', ' We then get the following: ',' Hence: ']
        self._argumentPhrases=['Consider the following argument.','We argue as follows.','Let us argue as follows.', 'Let us consider the following argument.','Here is an argument.', 'Let us look into the following.','Let us indulge in the following.']
        self._closeArgumentPhrases=['Let us now step out from the argument.','Stepping out from the argument.','We step out from the argument.', 'We now return to the encompassing argument.']
        self._endProofPhrases=['This completes the proof.','The proof is now complete.','The proof is complete.', 'This ends the proof.']
        self._lineNo=0
        self._lineNoPrefix=""
        self._label=""
        if name is not _omitted:
            self._name = name
        if isinstance(cont,argument):
            if name is not _omitted:
                self._name = " - ".join(part for part in (cont._name, name) if part != "")
            self._theme=cont._theme
            self._dialect=cont._dialect
            if cont._theme=="fitch":
                self._prefix=cont._prefix+_il
            else:
                self._prefix=_par["space"]
            self._lineNoPrefix=cont._lineNoPrefix+str(cont._lineNo)+"."
            if _notebook and _notebook[-1].endswith("\n"):
                fitchNewLine=self._space+self._prefix+_al+self._space+"Argument"+self._no(self._name)+_par["period"]
                naturalNewLine=_newParagraph()+"Argument"+self._no(self._name,True)+_par["period"]
                theoryNewLine=_newParagraph()+"Theory"+self._no(self._name)+_par["period"]
                basicNewLine=_newParagraph()+"Deductive Argument"+self._no(self._name)
            else:
                if cont._theme=="fitch":
                    fitchNewLine=_newLine()+self._space+self._prefix+_al+self._space+"Argument"+self._no(self._name)+_par["period"]
                else:
                    fitchNewLine=_newParagraph()+self._space+self._prefix+_al+self._space+"Argument"+self._no(self._name)+_par["period"]                    
                naturalNewLine=_newParagraph()+"Argument"+self._no(self._name, True)+_par["period"]
                theoryNewLine=_newParagraph()+"Theory"+self._no(self._name)+_par["period"]           
                basicNewLine=_newParagraph()+"Deductive Argument"+self._no(self._name)+_par["period"]
            self._auto_declare = cont._auto_declare
        else:
            self._lineNoPrefix=str(_expNo)+"."
            if _notebook and _notebook[-1].endswith("\n"):
                fitchNewLine=self._space+self._prefix+_al+self._space+"Argument"+self._no(self._name)+_par["period"]
                naturalNewLine="Argument"+self._no(self._name)+_par["period"]
                theoryNewLine="Theory"+self._no(self._name)+_par["period"]        
                basicNewLine="Deductive Argument"+self._no(self._name)+_par["period"]
            else:
                fitchNewLine=_newParagraph()+self._space+self._prefix+_al+self._space+"Argument"+self._no(self._name)+_par["period"]
                naturalNewLine=_newParagraph()+"Argument"+self._no(self._name)+_par["period"]
                theoryNewLine=_newParagraph()+"Theory"+self._no(self._name)+_par["period"]  
                basicNewLine=_newParagraph()+"Deductive Argument"+self._no(self._name)+_par["period"]
        if dialect is not _omitted:
            self._dialect = dialect
        if theme is not _omitted:
            self._theme = theme
        if logic is not _omitted:
            self._auto_declare = logic == "propositional"
        if auto_declare is not _omitted:
            self._auto_declare = bool(auto_declare)
        # Reserve a root number or parent slot only after the heading succeeds.
        self._addLine(fitchNewLine, naturalNewLine, theoryNewLine, basicNewLine, entry=self)
        self._lines.append(NN)
        if self._parent is None:
            _expNo += 1

    def _start_record(self, parent):
        """Start an empty local record at this exact boundary in the parent."""
        self._definitions = parent._definitions if parent is not None else ()
        self._definition_indices = frozenset()
        self._context = _ProofContext(parent)
        # Two disjoint branches need a shared ordering even when neither
        # has concluded a line in its parent. Count successful completions
        # and publication of staged branches, never notebook labels.
        self._timeline = parent._timeline if parent is not None else [0]
        self._opened_at = self._timeline[0]
        self._ended_at = self._attached_at = None
        self._assumption_lines = []
        self._completed = 0
        self._closed_at = self._published_at = None
        self._witness_tokens = []
        self._exports_empty = False
        self._transcript_parts = []
        self._comments = []
        self._commented_children = []
        self._steps = []
        # Name indexes have the same opening boundary as the proof record.
        self._fixed_tokens = _FixedNames(parent._fixed_tokens if parent is not None else None)
        self._reserved_tokens = _ScopedNames(parent._reserved_tokens if parent is not None else None)
        self._private_tokens = set()
        self._name_history = _NameHistory(parent._name_history if parent is not None else None)
        self._transcript_history = None
        self._citation_index = None
        # Keep the checked inputs for proof display and classification. An
        # unused input is irrecoverable from the formal result.
        self._display_notes = {}
        self._abbreviations = _ScopedNames(parent._abbreviations if parent is not None else None)
        self._display_names = _ScopedNames(parent._display_names if parent is not None else None)
        self._closed = False
        self._lines=[]
        self._conclusion = None  # Open until end() stores a statement, possibly N.
        # None needs no extra line. N is an explicitly empty selection.
        self._closing_selection = None

    def _branch(self):
        """Stage extra lines at the current numbering and evidence boundary.

        Like a child, this has its own append-only indexes and cannot change
        earlier evidence. Unlike a child it has no heading or local premises.
        Only the checked extensions of a successful branch will be published.
        """
        branch = object.__new__(argument)
        branch.__dict__.update(self.__dict__)  # Inherit presentation settings.
        branch._parent = self
        branch._start_record(self)
        branch._pending = []
        if self._private_tokens:
            branch._private_tokens.update(self._private_tokens)
            branch._transcript_history = _NameHistory(shared=branch._name_history.literals)
            branch._transcript_history.reserve(self._private_tokens)
        return branch

    def _accept_branch(self, branch):
        """Commit a checked extension without replacing any live snapshot source."""
        self._require_open()
        if (branch._parent is not self or branch._context.limit != len(self._steps)
                or branch._pending is None or branch._closed
                or any(kind != "conclusion" for kind, _ in branch._steps)):
            raise ValueError("Only an extension of this proof can be committed here.")
        offset = len(self._steps)
        if self._pending is None:
            text = "".join(line for line, _, _ in branch._pending)
            if text:
                _write_notebook(text)
        else:
            self._pending.extend(branch._pending)
        if branch._completed:
            self._timeline[0] += 1
        for _, key, entry in branch._pending:
            if isinstance(entry, argument) and entry._parent is branch:
                # Reattach a closed subproof at its precise opening boundary.
                entry._parent = self
                entry._attached_at = self._timeline[0]
                frame = entry._context
                frame.outer, frame.steps = self._context, self._steps
                frame.limit += offset
                frame.closure_limit += self._completed
                frame.assumption_limit += len(self._assumption_lines)
                if entry._closed_at is not None:
                    entry._closed_at += self._completed
                if entry._published_at is not None:
                    entry._published_at += offset
                frame.outputs = self._witness_tokens
                frame.output_limit += len(self._witness_tokens)
                entry._fixed_tokens.parent = self._fixed_tokens
                entry._fixed_tokens.limit += len(self._fixed_tokens.local)
            if self._pending is None:
                if isinstance(entry, argument):
                    entry._pending = None
                _Exp[key] = entry
        self._completed += branch._completed
        self._lines.extend(branch._lines)
        self._lineNo = branch._lineNo
        self._definitions = branch._definitions
        self._steps.extend(branch._steps)
        self._transcript_parts.extend(branch._transcript_parts)
        self._comments.extend((offset+i, s) for i, s in branch._comments)
        self._commented_children.extend((offset+i, s) for i, s in branch._commented_children)
        self._display_notes.update((offset + i, note) for i, note in branch._display_notes.items())
        self._witness_tokens.extend(branch._witness_tokens)
        self._fixed_tokens.update(branch._fixed_tokens.local)
        self._display_names.update(branch._display_names.local)
        self._abbreviations.update(branch._abbreviations.local)
        self._reserved_tokens.update(branch._reserved_tokens.local)
        self._name_history.reserve(branch._reserved_tokens.local)
        if branch._private_tokens:
            self._private_tokens.update(branch._private_tokens)
            if self._transcript_history is None:
                self._transcript_history = _NameHistory(shared=self._name_history.literals)
            self._transcript_history.reserve(branch._private_tokens)
        if self._citation_index is not None:
            for i, (_, statement) in enumerate(branch._steps, offset):
                for fact in components(statement):
                    if fact:
                        self._citation_index.add(_proof_signature(fact, self._fixed_tokens), fact, i)

    def __copy__(self):
        """An argument's proof record and notebook number belong together."""
        raise TypeError("ADA arguments cannot be copied. Use ada.argument(parent) "
                        "to open a child of an open argument, or proof() to replay it.")

    def __deepcopy__(self, memo):
        """A deep copy would still duplicate the argument's notebook number."""
        return self.__copy__()

    def __reduce_ex__(self, protocol):
        """A restored proof would reuse this argument's notebook references."""
        raise TypeError("ADA arguments cannot be pickled. Save the notebook with "
                        "ada.save() or pickle individual expressions instead.")

    def __setstate__(self, state):
        """Reject older pickles before they can reuse a live notebook number."""
        raise TypeError("A pickled ADA argument cannot be restored into this notebook.")

    def _require_open(self):
        """Raise ValueError if this argument has already been completed.

        An open argument returns None without changing any state. Read-only
        line queries and replaying a transcript do not use this guard.
        """
        if self._closed:
            raise ValueError("This argument is already complete.")

    @property
    def _logical_stat(self):
        """The transcript used by the kernel, excluding comment lines."""
        return exp(_na + _lb + "".join(self._transcript_parts) + _rb)

    @property
    def _stat(self):
        """Return a snapshot with all comments and embedded child proofs."""
        if not (self._comments or self._commented_children):
            return self._logical_stat
        parts = self._transcript_parts.copy()
        for index, proof in self._commented_children:
            parts[3 * index] = proof
        annotated = []
        start = 0
        for index, statement in self._comments:
            annotated.extend(parts[start:3 * index])
            annotated.extend((_comment, statement))
            start = 3 * index
        annotated.extend(parts[start:])
        return exp(_na + _lb + "".join(annotated) + _rb)

    def complexity(self):
        """Measure this argument's transcript, excluding its inherited context.

        A.complexity() equals A().complexity() both before and after closure.
        """
        return complexity(self)

    def _available(self):
        """Return the ambient and locally established components available for use.

        The result is a new list consisting of _context followed by the top-level
        components of every local statement in _steps, in chronological order. Both
        assumptions and conclusions contribute; declaration components are included
        because they determine the surrounding fixed names. Duplicate components and
        empty components are retained.

        This function does not parse _stat, include a child's private steps,
        or add the separately stored closing theorem to the local fact list. Separating
        availability from the transcript prevents display text and embedded child
        proofs from being mistaken for established facts. No state is changed.
        """
        return list(self._context) + [c for _, statement in self._steps
                                      for c in components(statement)]

    def _evidence(self):
        """Index visible facts once, preserving exact spellings and their order."""
        if self._citation_index is not None:
            return self._citation_index
        pending = []
        block = self
        while block._citation_index is None:
            pending.append(block)
            parent = block._parent
            if parent is None or parent._closed or block._context.steps is not parent._steps:
                break
            block = parent
        inherited = block._citation_index
        for block in reversed(pending):
            index = _CitationIndex(inherited, block._context.limit)
            # A closed parent has released its index. Its bounded record
            # remains available, and precedes every local step.
            if inherited is None:
                for fact in block._context:
                    if fact:
                        index.add(_proof_signature(fact, block._fixed_tokens), fact, -1)
            for step, (_, statement) in enumerate(block._steps):
                for fact in components(statement):
                    if fact:
                        index.add(_proof_signature(fact, block._fixed_tokens), fact, step)
            block._citation_index = inherited = index
        return self._citation_index

    def _display_statement(self, statement, fixed, *, conclusion, summary=False,
                           call=None, renamed=None, display_names=(), abbreviations=None):
        """Render a proof line or summary with its original scope.

        Direct declarations in a checked conclusion introduce fresh notation.
        Show the same scope as on the right of a colon, even when the premise
        is implicit or has already been discharged.
        Keep multiline and invisible names explicit in the display only.
        The stored statement and the spelling used for scope stay intact.
        """
        if not statement:
            text = "nothing"
        elif self._dialect == "original":
            # Quote before attaching a justification, which has its own labels.
            text = _single_line(statement)
        elif self._dialect == "cell":
            text = exp(statement).cell()
        else:
            if call is _restatement or (isinstance(call, _ApplicationNote) and call.citation):
                # Cite the available statement without suggesting an application.
                conclusion = False
            outputs = contextTokens(statement) if conclusion else ()
            if outputs:
                # A closing summary repeats names under the original outer pins.
                if summary:
                    fixed = (fixed & set(reservedTokens(statement))).difference(outputs)
                statement = _im + statement
            if _im in statement or display_names or abbreviations is not None:
                # Live and replayed proof lines already carry checked pins.
                # Avoid revalidating the whole vocabulary for every line.
                if not isinstance(fixed, (set, frozenset, _ScopedNames)):
                    fixed = _context_tokens(fixed)
                _check_inferences(statement, fixed)
                text = _natural_display(statement, fixed, proof_line=True, conclusion=conclusion,
                                        display_names=display_names, abbreviations=abbreviations)
            else:
                text = exp(statement).natural(fixed=fixed)
        # Boxes already contain generated LaTeX. Escape other readings once,
        # separately from the justification's own literal data.
        if self._dialect != "cell":
            text = _notebook_literal(text)
        if call:
            text = _show_justification(call, fixed, renamed, statement, text, self._dialect)
        return text

    def _display_comment(self, statement):
        # This is data. Rendering must not invoke inference or witness checks.
        if self._dialect == "cell":
            return exp(statement).cell()
        return _notebook_literal(_single_line(statement))

    @_notebook_operation
    def comment(self, *expressions, name=""):
        """Record a numbered # statement and return its expression blocks.

        Only balanced syntax is required. As with assume, a sequence of
        expressions becomes one statement. The number is usable with A(n)
        and select(A(n), k). A.compute(A(n)) must independently establish
        the requested result. No names, hypotheses or facts are introduced.
        """
        self._require_open()
        statement = _normalise_material(expressions, proof=True)
        if not statement:
            return N
        reading = self._display_comment(statement)
        fitch = (_newLine() + self._space + self._prefix + _comment +
                 self._space + reading + self._no(name))
        natural = _newParagraph() + "Comment " + reading + self._no(name, True) + _par["period"]
        basic = _newParagraph() + "Comment" + self._no(name) + self._space + reading + _par["period"]
        self._addLine(fitch, natural, basic, basic, entry=statement)
        self._comments.append((len(self._steps), statement))
        self._lines.append(statement)
        return statement

    def _result_sentence(self, statement, reading, *, replay=False):
        """Choose an introduction from the structure of the selected result."""
        if self._dialect not in ("original", "cell"):
            facts = components(statement)
            if contextTokens(statement) or (len(facts) == 1 and isInf(facts[0])):
                # These readings already contain a subject and a verb.
                return ("In conclusion, " if replay else "Under the stated assumptions, ") + reading
            if len(facts) > 1:
                return ("The results are " if replay else
                        "The results under the stated assumptions are ") + reading
        return ("The result is " if replay else
                "The result under the stated assumptions is ") + reading

    def _record(self, kind, statement, name="", proof="", *, call=None, embedded=None):
        """Record a statement that its caller has already justified or assumed.

        Internal callers use kind="assumption" or kind="conclusion". statement must be
        a valid statement, and a nonempty proof must be a valid expression; otherwise
        raise ValueError. proof is an optional child transcript already checked by
        _use, not a proof certificate independently verified here. name is a display
        annotation for this line. call and embedded preserve the written
        arguments for display independently of the logical record.

        The caller checks availability before recording. Only a new declaration
        needs the occupied names from earlier steps.
        If a new declaration would capture an earlier occurrence, freshen its group
        while retaining existing context names. Rendering and line-label construction
        are also prepared before the logical record is changed.

        Track fresh outputs introduced by a conclusion. Repeating a declaration
        preserves its role. Record the step and any embedded child proof
        only once _addLine has successfully written the numbered line.

        Return the recorded exp statement, including any fresh spelling required for
        hygiene. The caller should use that returned value rather than assuming an
        automatically chosen local name. This method commits validated data; availability
        or inference correctness is established by its public caller.
        """
        self._require_open()
        if not isSta(statement) or (proof and not isExp(proof)):
            raise ValueError("Only valid statements can be recorded as proof steps.")
        # Only explicit empty steps are numbered. A missing result, an
        # empty citation request or a discarded child supplies no step.
        if not statement and kind != "assumption" and call is None:
            return N
        statement = exp(statement)
        fixed = self._fixed_tokens
        _check_inferences(statement, fixed)
        introduced = set(contextTokens(statement)) - fixed
        proof_names = set(reservedTokens(proof)) if proof else set()
        conflicts = (introduced & self._reserved_tokens) | (introduced & self._private_tokens)
        if conflicts:
            pins = fixed & set(reservedTokens(statement))
            statement = _freshen_local_groups(
                statement, pins, proof_names.copy(), conflicts,
                history=self._transcript_history or self._name_history)
            introduced = set(contextTokens(statement)) - fixed
        statement_names = set(reservedTokens(statement))
        assumption = kind == "assumption"
        # Commit display history only after the numbered line succeeds.
        abbreviations = _ScopedNames(self._abbreviations)
        literal_names = _leaf_names(_parsedExpression(str(statement)))
        natural = self._display_statement(statement, fixed, conclusion=not assumption,
                                          call=call, display_names=self._display_names,
                                          abbreviations=abbreviations)
        marker = _as if assumption else _im
        fitch_marker = _ma if assumption else _il
        title = "Assumption" if assumption else "Conclusion"
        phrase = self._step_phrase(assumption, call)
        fitch_line = (_newLine() + self._space + self._prefix + fitch_marker
                      + self._space + natural + self._no(name))
        natural_line = phrase + natural + self._no(name, True) + _par["period"]
        # A label such as "1." must not turn "Lemma 2" into "Lemma 2.1".
        suffix = self._no(name) + _par["period"]
        if self._label:
            suffix += _line_with_text("Label " + _annotation(self._label))
        suffix += _line_with_text(_par["space"] + natural + _par["period"])
        theory_title = "Theorem"
        language_title = title
        if assumption:
            atoms = components(statement)
            has_token = any(_isDeclarationToken(c) for c in atoms)
            has_axiom = any(c and not _isDeclarationToken(c) for c in atoms)
            slots = atoms.count(N)
            position = "open position" + ("s" if slots > 1 else "")
            if has_axiom:
                prefix = "Formulator and " if has_token else ""
                theory_title = prefix + "Axiom"
                language_title = prefix + "Assumption"
                if slots:
                    roles = "Formulator, assumption" if has_token else "Assumption"
                    language_title = roles + " and " + position
            elif slots:
                theory_title = "Formulator and " + position if has_token else position.capitalize()
                language_title = theory_title
            else:
                theory_title = language_title = "Formulator" if atoms else "Assumption"
        elif introduced:
            language_title = "Fresh notation"
            if any(c not in introduced for c in components(statement)):
                language_title += " and conclusion"
        basic_line = _newParagraph() + title + suffix
        theory_line = _newParagraph() + theory_title + suffix
        language_line = _newParagraph() + language_title + suffix
        # A new declaration is fresh throughout the earlier facts, so their
        # signatures cannot change. Index even a reformulation's exact spelling
        # so a later application can cite it as written.
        additions = ()
        if self._citation_index is not None:
            pins = (fixed & statement_names) | introduced if introduced else fixed
            additions = [(_proof_signature(c, pins), c) for c in components(statement) if c]
        self._addLine(fitch_line, natural_line, theory_line, basic_line, language_line,
                      entry=statement)
        self._abbreviations.update(abbreviations.local)
        # A name inside a group affects typography without becoming fixed.
        self._display_names.update(literal_names)
        if assumption:
            self._assumption_lines.append(statement)
        else:
            self._witness_tokens.extend(introduced)
        if call or embedded:
            self._display_notes[len(self._steps)] = (call, embedded)
        self._steps.append((kind, statement))
        self._lines.append(statement)
        self._fixed_tokens.update(introduced)
        self._reserved_tokens.update(statement_names)
        if proof_names:
            self._private_tokens.update(proof_names)
            if self._transcript_history is None:
                self._transcript_history = _NameHistory(shared=self._name_history.literals)
            self._transcript_history.reserve(proof_names)
        self._name_history.reserve(statement_names)
        for key, fact in additions:
            self._citation_index.add(key, fact, len(self._steps) - 1)
        # Retain child proof text for replay, but add only its checked
        # conclusion to _steps and hence to logical availability.
        self._transcript_parts.extend((proof, marker, statement))
        return statement

    def _no(self,name="",brackets=False):
        """Format the current notebook line number and an optional descriptive name.

        Combine the dotted argument prefix, the next line number, and ": " plus name
        when name is nonempty. Remove a final period from the supplied annotation so
        the caller can add its own punctuation. If brackets is true, enclose the
        number and annotation in parentheses. The returned string always starts with
        self._space.

        This is a formatting helper: it does not increment the line number, register
        an expression, or append notebook text.
        """
        if name!="":
            name=": "+_annotation(name)
            if name[len(name)-1]==".":
                name=name[:len(name)-1]
        number=self._lineNoPrefix+str(self._lineNo)+name
        if brackets:
            number="("+number+")"
        return self._space+number
    def __call__(self, inp=-1):
        """Query a line or the transcript, or set a display label.

        A positive in-range integer selects a numbered line. Other integers,
        including the default -1, return the complete formal transcript. A
        child opening reserves a blank line with a separate notebook reference.
        A string sets the persistent label for subsequent steps and returns None.
        The basic, theory and language themes show it on its own line after the
        numbered heading. An empty string clears it. These operations leave
        logical availability unchanged and work after closure.
        Other inputs raise ValueError.
        """
        if type(inp) is int:
            return self._lines[inp] if 0 < inp < len(self._lines) else self._stat
        if isinstance(inp, str):
            return self._set_label(inp)
        if isinstance(inp, argument):
            raise ValueError("Arguments cannot exchange contexts. Open a child with "
                             "argument(parent), then use child.end() and parent.conclude(child).")
        raise ValueError("Query a line with an integer or set a label with a string.")

    @_notebook_operation
    def _set_label(self, label):
        self._label = label

    def _step_phrase(self, assumption, call):
        """Let a leading proof label supply its own narrative introduction."""
        if call and self._dialect not in ("original", "cell"):
            return _newParagraph()
        return self._assumptionPhrase() if assumption else self._conclusionPhrase()

    def _assumptionPhrase(self):
        """Return a randomly selected narrative introduction for an assumption.

        The choice comes from _assumptionPhrases and affects presentation only. It
        consumes the module's random-number stream but changes no proof state.
        """
        return self._assumptionPhrases[random.randint(0, len(self._assumptionPhrases) - 1)]
    def _conclusionPhrase(self):
        """Return a randomly selected narrative introduction for a conclusion.

        The choice comes from _conclusionPhrases and affects presentation only. It
        consumes the module's random-number stream but changes no proof state.
        """
        return self._conclusionPhrases[random.randint(0, len(self._conclusionPhrases) - 1)]
    def _argumentPhrase(self):
        """Return a randomly selected narrative introduction for a nested argument.

        The choice comes from _argumentPhrases. It is used while replaying a transcript,
        consumes the random-number stream, and does not open or modify a logical scope.
        """
        return self._argumentPhrases[random.randint(0, len(self._argumentPhrases) - 1)]
    def _closeArgumentPhrase(self):
        """Return a randomly selected sentence for leaving a replayed subargument.

        The choice comes from _closeArgumentPhrases. It supplies presentation text only;
        it does not close an argument object or make a child's conclusion available.
        """
        return self._closeArgumentPhrases[random.randint(0, len(self._closeArgumentPhrases) - 1)]
    def _endProofPhrase(self):
        """Return a randomly selected narrative sentence marking the end of replay.

        The choice comes from _endProofPhrases. It is a display marker, not a call to
        end() and not an independent check that a proof object has been completed.
        """
        return self._endProofPhrases[random.randint(0, len(self._endProofPhrases) - 1)]
    def _addLine(self, fitchLine="", naturalLine="", theoryLine="", basicLine="",
                 languageLine=None, *, entry):
        """Write the chosen display, register its entry and advance the line counter.

        Callers supply separate fitchLine, naturalLine, theoryLine, basicLine, and
        languageLine strings. The language view shares the basic opening and
        closing lines. Print before changing the notebook, registry or counter.
        A stream error propagates to the caller before it commits the logical
        step. An unmatched theme registers the entry without displaying it.
        """
        if self._theme == "fitch":
            line = fitchLine
        elif self._theme == "narrative":
            line = naturalLine
        elif self._theme == "theory":
            line = theoryLine
        elif self._theme == "basic":
            line = basicLine
        elif self._theme == "language":
            line = basicLine if languageLine is None else languageLine
        else:
            line = ""
        # A search buffers even child headings and their two notebook keys.
        # The complete proof must succeed before any of them becomes visible.
        key = self._lineNoPrefix + str(self._lineNo)
        if self._pending is not None:
            self._pending.append((line, key, entry))
        elif line:
            _write_notebook(line)
        if entry is self and self._parent is not None:
            # The child's opening occupies a slot in the parent as well as
            # a heading of its own. Register both only after printing succeeds.
            parent = self._parent
            parent_key = parent._lineNoPrefix + str(parent._lineNo)
            if self._pending is None:
                _Exp[parent_key] = self
            else:
                self._pending.append(("", parent_key, self))
            parent._lines.append("")
            parent._lineNo += 1
        if self._pending is None:
            _Exp[key] = entry
        self._lineNo += 1

    def _proof_givens(self, names, display_names):
        """Yield the headings for one standalone proof in its own dialect."""
        fixed = set(names)
        declarations, witnesses = [], []
        inherited_witnesses = self._context.witnesses()
        for name in names:
            if name in inherited_witnesses:
                witnesses.append(name)
            else:
                declarations.append(name)
        # Ignore direct empty positions. Keep nested groups and all the
        # positions in a template intact, even if the template recurs.
        facts = [c for c in self._context if c and c not in fixed]
        for label, statement in (
                ("Given context", _state(declarations)),
                ("Previously introduced notation", _state(witnesses)),
                ("Given assumptions", optimizeStatement(_state(facts)))):
            if not statement:
                continue
            # Each heading shares one scope. Validate its fixed names once.
            text = self._display_statement(statement, fixed, conclusion=False,
                                           display_names=display_names)
            yield label + self._space + text

    def proof_source(self):
        """Return the formal proof with short private names, including a selection.

        A() still returns the exact transcript. Keep the argument's own
        declarations and inherited names fixed. Only the completed source
        copy passes through the cleanup, never a rule, search branch, or
        history used by the checker.
        """
        source = self._replay_transcript()
        if "'" not in source:
            return source
        fixed = set(self._fixed_tokens.local)
        scope = self._fixed_tokens
        while scope.parent is not None:
            fixed.update(t for t, pos in scope.parent.local.items() if pos < scope.limit)
            scope = scope.parent
        scope = ProofSource(fixed)
        if self._comments or self._commented_children:
            return _restore_comments(source, scope.expression(self._replay_transcript(comments=False)))
        return scope.expression(source)

    def _replay_transcript(self, *, comments=True):
        """Keep the closing result in its proof frame so all pins are renamed together.

        An embedded @ subargument always precedes its checked : conclusion.
        A terminal @ therefore unambiguously marks the chosen result. Keep
        it in the same scope as the steps so their pins are renamed together.
        It adds neither a numbered step nor a new fact. An empty selection
        has no theorem to embed. Its standalone replay uses words, since
        an empty pair of brackets would introduce an argument position.
        """
        transcript = self._stat if comments else self._logical_stat
        if not self._closing_selection:
            return transcript
        return exp(transcript[:-1] + _na + self._closing_selection + _rb)

    @_notebook_operation
    def proof(self, theme="fitch"):
        """Replay the stored transcript with the declarations in scope at each step.

        First show the ambient context of this argument. Separate ordinary
        declarations, previously selected witnesses and assertions available
        as assumptions. These are the givens of the standalone argument, even
        when an assertion was proved in the source. Omit empty sections.
        Embedded proofs already have their dependencies in the enclosing scope.

        Each frame carries an iterator over the argument's marker and statement
        pairs and its own set of fixed names. A child inherits the current names.
        Its private declarations expire when the child ends. The enclosing
        argument receives only the recorded conclusion that follows the child.
        Reserve literal names across the proof for display. For example,
        render P[a] as P(a) even before a later declaration of Pa. Only the
        declarations already in scope affect the interpretation of a line.
        Distinguish citations from applications and show which rule was used.
        In every dialect, show the ordered inputs of an application and
        carry their names through any renaming of an embedded proof.

        Append the Fitch or narrative display to the notebook and print when
        enabled. Other themes produce no output. Replay is presentation only.
        It does not check or close an argument, alter line numbers or establish
        facts. Show explicit selections and the completed output when
        closure restores declarations or assumptions follow the last deduction.
        Mark an open argument as unfinished. A closed argument with no
        conclusion ends with "No result selected", even on default closure.
        """
        if theme not in ("fitch", "narrative"):
            return None

        def steps(body, notes, source=(), renamed=None):
            # Only markers at the root of this argument separate proof lines.
            # Literal punctuation within a formula belongs to the formula.
            blocks = argumentBlocks(body)
            # Each embedded frame precedes its parent's next conclusion.
            # Neither a frame nor a result summary consumes a local step.
            index = 0
            branches = None
            for position, (marker, raw) in enumerate(blocks):
                call, embedded = notes.get(index, (None, None))
                if marker == _comment:
                    # Comment lines never consume a deduction or its notes.
                    yield marker, raw, (None, None)
                elif marker == _na and position + 1 == len(blocks):
                    yield "result", raw, (None, None)
                elif marker == _na:
                    if isinstance(call, _RewriteNote):
                        if branches is None:
                            branches = iter(p.embedded for p in call.parts if p.proof)
                        embedded = next(branches, None)
                    child_notes, child_steps = embedded or ({}, ())
                    yield marker, raw, (child_notes, child_steps, dict(renamed or {}))
                else:
                    branches = None
                    yield marker, raw, (call, renamed)
                    if source:
                        # Pair an embedded line with the same line before
                        # freshening. Only earlier names and whole rules
                        # may supply labels to a subsequent application.
                        old = components(source[index][1])
                        for before, after in zip(old, components(raw)):
                            if _isDeclarationToken(before) or isInf(before):
                                renamed[str(before)] = str(after)
                    index += 1

        fitch = theme == "fitch"
        context = _state(list(self._context))
        names = contextTokens(context)
        transcript = self._replay_transcript()
        # Reserve later names for typography alone. They must never bind
        # earlier inputs or change the scope of an embedded argument.
        display_names = set()
        if self._dialect not in ("original", "cell"):
            for source in (context, transcript):
                display_names.update(_leaf_names(_parsedExpression(str(source))))
        separator = _newLine() if fitch else _newParagraph()
        lines = [separator + line + ("" if fitch else _par["period"])
                 for line in self._proof_givens(names, display_names)]
        lines.append(separator + "Proof." + (_newLine() if fitch else ""))
        stack = [(steps(transcript[2:-1], self._display_notes), set(names))]
        while stack:
            iterator, fixed = stack[-1]
            marker, raw, note = next(iterator, (None, None, None))
            if marker is None:
                stack.pop()
                if stack and not fitch:
                    lines.append(_newParagraph() + self._closeArgumentPhrase())
                continue
            if marker == _na:
                if not fitch:
                    lines.append(_newParagraph() + self._argumentPhrase())
                stack.append((steps(raw[1:-1], *note), fixed.copy()))
                continue

            statement = exp(raw)
            if marker == _comment:
                displayed = self._display_comment(statement)
                if fitch:
                    lines.append(self._space + _il * (len(stack)-1) + _comment +
                                 self._space + displayed + _newLine())
                else:
                    lines.append(_newParagraph() + "Comment " + displayed + _par["period"])
                continue
            call, renamed = note
            displayed = self._display_statement(statement, fixed, conclusion=marker != _as,
                                                summary=marker == "result", call=call,
                                                renamed=renamed, display_names=display_names)
            if marker == "result":
                lines.append((self._space + _il * len(stack) + self._space
                              + "Result " + displayed + _newLine()) if fitch else
                             _newParagraph() + self._result_sentence(statement, displayed, replay=True)
                             + _par["period"])
                continue
            fixed.update(contextTokens(statement))
            if fitch:
                prefix = self._space + _il * (len(stack) - 1)
                symbol = _ma if marker == _as else _il
                lines.append(prefix + symbol + self._space + displayed + _newLine())
            else:
                phrase = self._step_phrase(marker == _as, call)
                lines.append(phrase + displayed + _par["period"])

        if self._closed:
            discarded = self._conclusion == N and not self._exports_empty
            if fitch:
                ending = _no_result if discarded else "QED"
                lines.append(self._space + _cl + self._space + ending)
            else:
                ending = (_no_result + _par["period"] if discarded
                          else self._endProofPhrase())
                lines.append(_newParagraph() + ending)
        else:
            lines.append((self._space + _il + self._space if fitch else _newParagraph())
                         + _in_progress + _par["period"])
        replay = "".join(lines)
        _write_notebook(replay)

    @property
    def definitions(self):
        """Checked definition plans visible at this point of the argument."""
        return self._definitions

    def learn_definition(self, statement, *, origin="axiom"):
        """Register an established definition for proof search.

        Example: A.learn_definition(A.assume(s)) for a definitional axiom.
        introduce() registers its own conclusion. After concluding a proof
        ending with that introduction, the parent may explicitly learn
        its checked result with A.learn_definition(result, origin="theorem").
        This annotation never adds proof steps or changes their logical status.
        """
        self._require_open()
        if not self._steps or origin not in ("axiom","theorem"):
            raise ValueError("Select an existing definition and its actual origin.")
        index = len(self._steps)-1
        kind, actual = self._steps[index]
        if actual != statement or kind != ("assumption" if origin=="axiom" else "conclusion"):
            raise ValueError("The last step must be the stated definition with this origin.")
        if origin == "theorem":
            call, child = self._display_notes.get(index, (None, None))
            if not isinstance(call, _Introduction):
                # The parent's only new evidence is conclude(child). Check the
                # final introduction and match its output up to fresh names.
                if not child or not _naming_proof(*child):
                    raise ValueError("Only a checked introduction can have this origin.")
                original = child[1][-1][1]
                pins = (self._fixed_tokens & set(reservedTokens(actual))) - set(contextTokens(actual))
                signature = _semanticSignature(actual, pins)
                if signature is None or signature != _semanticSignature(original, pins):
                    raise ValueError("The proof did not return the defining equality.")
                self._definition_indices = self._definition_indices.union((index,))
        else:
            if index in self._definition_indices:
                return statement
            self._definition_indices = self._definition_indices.union((index,))
        try:
            plan = _compile_definition(actual, origin, self._fixed_tokens)
        except (ValueError, IndexError, TypeError, RecursionError):
            # Valid definitions outside the planner's fragment remain valid.
            plan = None
        if plan and plan not in self._definitions:
            self._definitions += (plan,)
        return statement

    def _try_learned(self, request, max_depth, max_attempts):
        if (not self._definitions or max_depth < 1 or max_attempts < 1
                or not request or contextTokens(request)):
            return None
        _check_inferences(request, self._fixed_tokens)
        search = _DefinitionSearch(min(max_attempts,4096))
        trial = self._branch()
        trial._name_history.reserve(reservedTokens(request))
        try:
            if not search.solve(trial, request, min(max_depth,16)):
                return None
            # Even a successful heuristic must supply real proof evidence.
            if not trial._steps or trial._steps[-1][1] != request:
                trial._restate((request,), "")
        except (_SearchLimit, ValueError, RecursionError):
            return None
        self._accept_branch(trial)
        return request

    @_notebook_operation
    def compute(self, goal, *, max_depth=16, max_attempts=4096, _learned=True):
        """Find and record checked steps establishing goal in this open argument.

        Accept a formula, a statement, or a list/tuple of conclusions. For
        example, after assuming the vocabulary, P[a], and the two rules
        [x][P[x]]:[Q[x]] and [x][Q[x]]:[R[x]], A.compute(["R[a]"])
        displays applications giving Q[a] and R[a] and returns exp("[R[a]]").
        Use a statement such as "[[P[a]][Q[a]]]" to request one grouped fact.

        A bare name requests fresh notation. For example, "[w][P[w]]"
        requires a proof introducing w. A previously fixed name cannot be
        introduced again. No theory-specific axioms are supplied by search.

        Search only visible evidence, trying citations, full applications,
        naming goals given by an explicit equality, and subarguments for
        conditional goals. The normal checker must
        accept every step. The search is bounded and incomplete. max_depth
        limits nested goal solving (0 permits citation alone, up to 64),
        and max_attempts budgets matching and rule applications. Large
        substitutions cost additional units as their expressions grow.
        Return N silently on failure or exhaustion, without adding lines,
        changing the last deduction or closing the argument. Malformed
        inputs and attempts to extend a closed argument raise ValueError.
        """
        self._require_open()
        if type(max_depth) is not int or not 0 <= max_depth <= 64:
            raise ValueError("max_depth must be an integer from 0 to 64.")
        if type(max_attempts) is not int or max_attempts < 0:
            raise ValueError("max_attempts must be a nonnegative integer.")
        request = _proof_statement(tuple(goal) if isinstance(goal, list) else (goal,))
        _check_inferences(request, self._fixed_tokens)
        if not request or N in components(request):
            return N
        if _learned and self._definitions and self._try_learned(request, max_depth, max_attempts):
            return request
        trial = self._branch()
        # A later witness must never turn a formerly unpinned occurrence
        # in another requested fact into a reference to that witness.
        trial._name_history.reserve(reservedTokens(request))
        try:
            if not _ProofSearch(max_attempts).statement(trial, request, max_depth, set()):
                return N
        except _SearchLimit:
            return N
        # A proof introducing a name must finish with that exact output.
        # Its internal binders (such as the equality predicate) may differ.
        # Ordinary fact projections can instead be selected by citation.
        if not trial._steps or trial._steps[-1][1] != request:
            if contextTokens(request):
                result = trial._steps[-1][1] if trial._steps else N
                pins = trial._fixed_tokens & set(reservedTokens(result) + reservedTokens(request))
                if (contextTokens(result) != contextTokens(request)
                        or not semanticEquivalence(result, request, pins)):
                    return N
            else:
                try:
                    trial._restate((request,), "")
                except ValueError:
                    return N
        self._accept_branch(trial)
        return request

    @_notebook_operation
    def conclude(self, input1=_omitted, *input2, name="", logic=None, apply=False):
        """Dispatch a conclusion request to closure, restatement, or deduction.

        With no first input, call end() and return the closing statement.
        This preserves end()'s idempotence after closure. An explicit empty
        statement (N or "") writes a conclusion block with zero components
        and returns N. This needs no evidence and adds no fact or witness.

        For any other request the argument must be open. A visible completed
        argument is passed to _use; a Python list is expanded into restate(*items); and an inference
        formula is passed to _apply. An inference may also be supplied inside a
        one-component statement wrapper. An arbitrary formula is not automatically
        restated by this method: use restate(formula) or conclude([formula]).

        With apply=True, apply a visible completed argument's premise-free
        inference in the same deduction, as in rewrite(use(child)).
        This removes exactly one outer inference and preserves local witnesses.

        Extra positional inputs are specialisations for an inference. They are rejected
        for the child, list, and closing forms before any step is recorded or the
        argument is closed. Each specialisation has the format accepted by exp.apply.
        Inputs follow the written declarations, including any unused ones.
        Use N to skip an earlier input only if its pin becomes unused.
        All dialects use exact ADA spellings for input names. They show
        an equivalent reformulation before its use and label a fallback
        citation separately from any inputs that were requested.
        The name keyword annotates a recorded line. Closure ignores the
        annotation. The legacy logic keyword has no effect on deduction.
        Supply the first input positionally or as input1. Unknown keywords
        raise TypeError before closure or any other change to the argument.

        Return the selected helper's exp result. If full application is
        unavailable, an existing inference can be cited or an ordinary
        conditional proved by a subargument. A changed open template needs
        its own proof. Unsupported or unjustified requests raise
        ValueError in every display theme.
        """
        if type(apply) is not bool or (apply and not isinstance(input1, argument)):
            raise ValueError("Use apply=True only with a visible completed argument.")
        if input2 and (input1 == N or isinstance(input1, (argument, list))):
            raise ValueError("Additional positional inputs are only supported "
                             "when applying an inference.")
        if input1 is _omitted:
            return self._end(())
        self._require_open()
        if input1 == N:
            return self._commit_rewrite(self._check_citation((), explicit=True), name)
        if isinstance(input1, argument):
            return self._use(input1, name=name, apply=apply)
        if isinstance(input1, list):
            return self._restate(tuple(input1), name)
        if isSta(input1):
            c=components(input1)
            if len(c)==1:
                input1=c[0]   
        if isInf(input1):
            return self._apply(input1, *input2, name=name)
        raise ValueError("Conclude an established inference, a completed subargument, "
                         "or a list of established facts.")

    @_notebook_operation
    def restate(self, *inputs, name="", logic=None):
        """Record already available components as a new conclusion statement.

        Accept expressions and nested lists/tuples of expressions through the same
        normalization conventions as construction: tuples concatenate and lists can
        group components. Validate the entire collection first, rejecting malformed
        expressions, unsupported leaves, and cycles with ValueError before recording.

        Flatten only the resulting statement's top-level components. Bare ordinary
        formulator declarations are omitted from the request; this operation does not
        select or redeclare witnesses. Each remaining component must be
        available under the argument's fixed pins, up to renaming, unused
        inputs and repeated local declarations. As in exp.restate(), local
        declaration lists are compared separately from hypotheses and facts.
        Empty statements contribute no components. A standalone [] cannot
        be cited as a fact.
        Component order and repeated requested facts are preserved.

        Pass the resulting statement to _record as a conclusion, optionally with the
        name keyword, and return its exp value. A request containing no retained facts
        returns N without adding a line. The argument must be open,
        and any unavailable requested component causes ValueError without a new step.
        """
        return self._restate(inputs, name)

    def _restate(self, inputs, name):
        return self._commit_rewrite(self._check_citation(inputs), name)

    def _check_citation(self, inputs, *, explicit=False):
        self._require_open()
        statement = _proof_statement(inputs)
        if not statement:
            # An explicit empty citation is a real conclusion. A request
            # for no steps (e.g. restate()) must not change the ending.
            return _CheckedRewrite(N, call=_restatement if explicit else None)
        # Restatement copies facts. Bare declarations must not become new
        # selected witnesses merely by being mentioned again.
        requested = [c for c in components(statement) if not _isDeclarationToken(c)]
        if not requested:
            return _CheckedRewrite(N)
        cited = _state(requested)
        fixed = self._fixed_tokens
        _check_inferences(cited, fixed)
        if _missing_components(requested, (), fixed, known=self._evidence()):
            raise ValueError("The requested statement has not been established.")
        return _CheckedRewrite(cited, call=_restatement)

    @_notebook_operation
    def introduce(self, formulator, parameters, expression, *, name=""):
        """Introduce fresh notation by pointwise Leibniz equality.

        Supply a bare ordinary formulator, a list or tuple of distinct
        nullary parameters and one expression in the current vocabulary
        extended by those parameters. Their order is the order of the
        formulator's slots. They may be repeated, permuted or unused in
        the expression. Formal names shadow existing names locally.

        For example, after A.assume("G[][]", "a"), the following are
        independent checked conclusions:

            b, equality = components(A.introduce("b", (), "a"))
            d, law = components(A.introduce("d[]", ("x",), "G[x][x]"))
            instance = A.conclude(law, "a")

        For nonempty parameters the law quantifies over them. For no
        parameters the result contains the equality directly. The new
        formulator is a fresh output, subject to the normal closure rules.
        Use the returned spelling if a historical local name was reused.
        The rule never infers vocabulary from the right side, even with
        automatic declarations enabled. It grants no textual unfolding.
        """
        return self._introduce(formulator, parameters, expression, name)

    def _introduce(self, formulator, parameters, expression, name=""):
        self._require_open()
        if not isExp(formulator) or not _isDeclarationToken(formulator):
            raise ValueError("Introduce a bare ordinary formulator.")
        fixed = self._fixed_tokens
        if formulator in fixed:
            raise ValueError(f"Formulator {formulator!r} is already fixed. Choose a fresh name.")
        if not isinstance(parameters, (list, tuple)):
            raise ValueError("Supply a list or tuple of distinct nullary parameters.")
        params = tuple(parameters)
        if (not all(isVar(p) and _isDeclarationToken(p) for p in params)
                or len(set(params)) != len(params)):
            raise ValueError("The formal parameters must be distinct nullary names.")
        if len(params) != order(formulator):
            raise ValueError("The number of parameters must match the new formulator's arity.")
        if isValue(expression):
            expression = expression[1:-1]
        if not isFor(expression) or _transcript_only(expression):
            raise ValueError("A defining expression must be a single nonempty formula or name.")

        # Resolve the old expression before binding the output or the equality
        # predicate. Only pre-existing pins and the local parameters are in scope.
        names = set(reservedTokens(expression))
        if formulator in names:
            raise ValueError("The new formulator cannot occur in its own defining expression.")
        ambient = (fixed & names).difference(params)
        scope = ambient.union(params)
        _check_inferences(expression, scope)
        for node, pin in zip(_expressionStructure(expression), _pinBindings(expression)):
            if pin is None and node.token not in scope and not _fixedSemanticToken(node.token):
                raise ValueError(f"Undeclared formulator {node.token!r} in the defining expression.")

        # Build f(x1,...,xn) = E as [H[]][H[f[x1]...]]:[H[E]]. Only the
        # declared slots of f are filled. Open positions inside E are untouched.
        history = self._transcript_history or self._name_history
        occupied = names.union(params, (formulator,))
        if "H[]" in fixed:
            occupied.add("H[]")
        test = _rewriteToken("H[]", occupied, history=history)
        lhs = _fill_slots(formulator, params)
        law = _state([test, _fill_slots(test, [lhs])]) + _im + _state(_fill_slots(test, [expression]))
        if params:
            law = _state(params) + _im + _state(law)
        result = _state([formulator, law])
        # An outer pin wins under ADA's structural binding rules. Rename
        # shadowing formal groups before the outer context sees the law.
        shadowed = fixed & set(params)
        if shadowed:
            result = _freshen_local_groups(result, ambient, selected=shadowed, history=history)
        _check_inferences(_im + result, fixed)
        call = _Introduction(formulator, params, expression)
        result = self._record("conclusion", result, name, call=call)
        return self.learn_definition(result, origin="theorem")

    @_notebook_operation
    def assume(self, *assumptions, name="", logic=None):
        """Introduce explicit assumptions and any new local parameter declarations.

        Accept zero or more expressions, with nested list/tuple normalization as used
        by construction. Validate all inputs before recording; malformed leaves,
        unsupported values, and cyclic collections raise ValueError. Empty
        statements contribute no components. If there are no remaining
        inputs, record ! and return N. This discharges the empty statement
        when closing. An explicit "[]" is a premise slot.
        Separate positional arguments concatenate their normalized statements.

        With auto_declare=True, add missing vocabulary declarations while keeping
        nested and shared pin groups local. Declare a name explicitly to share
        it across independent facts in the same assumption.
        These automatic declarations belong to the local assumptions. Otherwise,
        preserve the existing context names while freshening independent local
        groups and avoiding names reserved in the stored transcript. In either case,
        the expression-level assumption helper also prevents new declarations from
        capturing earlier unpinned occurrences.

        Record an assumption step, using the name keyword as optional display text.
        New declarations receive parameter origins. Mentioning a declaration already
        present in the context does not change an existing witness into a parameter.

        Return the bare exp token when the recorded statement consists of exactly one
        ordinary declaration; otherwise return the complete exp statement. Always use
        the return value when subsequent code needs an automatically freshened name.
        The argument must be open. Assumptions need not be previously established;
        supplying them explicitly makes them premises of the local argument.
        """
        return self._assume(assumptions, name)

    def _assume(self, assumptions, name=""):
        self._require_open()
        statement = _proof_statement(assumptions)
        if not statement:
            return self._record("assumption", N, name)
        fixed = self._fixed_tokens
        # A statement made entirely of declared names has no independent
        # groups to rename. Even then, check for capture by new declarations.
        declared = set(contextTokens(statement))
        names = set(reservedTokens(statement))
        local = bool(names - fixed - declared)
        if self._auto_declare and local:
            statement = _propositional_assumption(
                statement, fixed, declared, self._transcript_history or self._name_history)
        statement = _prepare_assumption(statement, fixed, self._reserved_tokens,
                                        history=self._name_history)
        if not self._auto_declare and local:
            pins = (fixed & names) | set(contextTokens(statement))
            statement = _freshen_local_groups(
                statement, pins, history=self._transcript_history or self._name_history,
                retain=True)
        statement = self._record("assumption", statement, name)
        atoms = components(statement)
        return atoms[0] if len(atoms) == 1 and _isDeclarationToken(atoms[0]) else statement

    def _use(self, arg='', *, name="", apply=False):
        result = self._commit_rewrite(self._check_child(arg, apply=apply), name)
        if not apply and arg._parent is self and arg._published_at is None and (result or arg._exports_empty):
            arg._published_at = len(self._steps) - 1
        return result

    @_notebook_operation
    def extract(self, result, *, name="", apply=False):
        """Record a completed argument's result, including crossed assumptions.

        In a different branch, result must have finished before this branch
        opened under the common parent. The intervening sections may remain
        open. Each contributes exactly its assumptions at the next opening.
        A direct or already visible result follows ordinary closure. Use
        rewrite(use(result, ...)) to specialise and discharge the premises.
        """
        if type(apply) is not bool:
            raise ValueError("Supply a boolean apply option.")
        return self._commit_rewrite(self._check_child(result, apply=apply), name)

    def _closure_scope(self, arg):
        """Find the common owner and both branches' frozen boundaries."""
        if not isinstance(arg, argument) or arg._parent is None or arg is self:
            raise ValueError("Choose a completed argument visible in this context.")
        if not arg._closed:
            raise ValueError("Finish the argument before using its conclusion.")
        if arg._timeline is not self._timeline:
            raise ValueError("The arguments have no common parent.")
        receivers = {self: None}
        frame = self
        while frame._parent is not None:
            receivers[frame._parent] = frame
            frame = frame._parent
        crossed = []
        child = arg
        available_at = arg._ended_at
        while True:
            owner = child._parent
            if (owner is None or child._context.steps is not owner._steps
                    or child._context.limit > len(owner._steps)):
                raise ValueError("The argument's inherited context has changed.")
            if child._attached_at is not None:
                available_at = max(available_at, child._attached_at)
            if child._pending is not None and child._pending is not owner._pending:
                raise ValueError("A staged proof is not yet visible here.")
            if owner in receivers:
                break
            if owner._closed and owner._ended_at < arg._ended_at:
                raise ValueError("The result was completed after its enclosing argument.")
            crossed.append(child)
            child = owner
        receiver = receivers[owner]
        scope = receiver._context if receiver is not None else None
        if scope is not None:
            if (scope.steps is not owner._steps or child._context.limit > scope.limit
                    or available_at > receiver._opened_at
                    or (not crossed and arg._closed_at > scope.closure_limit)):
                raise ValueError("The earlier argument is not visible in this context.")
        return scope, crossed

    def _check_extraction(self, arg, crossed, spellings, apply):
        """Check a reference to the result, without copying prior proof trees."""
        assumptions, outputs = [], set()
        for child in reversed(crossed):
            frame = child._context
            assumptions.extend(child._parent._assumption_lines[:frame.assumption_limit])
            outputs.update(frame.outputs[:frame.output_limit])
        outer = crossed[-1]._parent
        mentioned = set(reservedTokens(arg._conclusion))
        for line in assumptions:
            mentioned.update(reservedTokens(line))
        ambient = {name for name in mentioned if outer._fixed_tokens.inherited(name)}
        result = extraction_statement(assumptions, arg._conclusion,
                                      context=ambient, witnesses=outputs)
        if apply:
            if not (assumptions or arg._has_assumption_block()) or not result.startswith("[:"):
                raise ValueError("The extracted inference must have no premises.")
            result = _inference_parts(components(result)[0])[1]
        history = (self._transcript_history or self._name_history
                   if contextTokens(result) else self._fixed_tokens.history)
        fresh = _freshen_local_groups(result, ambient, history=history, retain=True)
        if spellings is not None:
            for old, new in zip(_expressionStructure(result), _expressionStructure(fresh)):
                spellings.setdefault(old.token, set()).add(new.token)
        return _CheckedRewrite(fresh, call=_ExtractionNote(arg, apply))

    def _check_child(self, arg, selection=(), *, intact=False, spellings=None, replay=True, apply=False):
        """Check a direct child or the result of an accessible earlier argument.

        A direct child can be embedded with a chosen conclusion. An earlier
        argument can supply only its completed result. Reuse the parent's
        exact export for facts already in scope. For an output declaration,
        replay the closure with fresh witnesses just as for a direct child.
        """
        self._require_open()
        scope, crossed = self._closure_scope(arg)
        if scope is not None or crossed:
            if intact or selection:
                raise ValueError("Only the direct parent can select private steps or cite a transcript.")
            if not arg._conclusion and not arg._exports_empty:
                raise ValueError("The earlier argument did not export a result.")
            if crossed:
                return self._check_extraction(arg, crossed, spellings, apply)
            at = arg._published_at
            if (at is not None and at < scope.limit and not apply
                    and not contextTokens(scope.steps[at][1])):
                # The proof has already been embedded in the enclosing
                # argument. Duplicating its transcript at each reuse
                # would make chains of closures grow exponentially.
                result = scope.steps[at][1]
                if spellings is not None:
                    for old, new in zip(_expressionStructure(arg._conclusion), _expressionStructure(result)):
                        spellings.setdefault(old.token, set()).add(new.token)
                return _CheckedRewrite(result, call=_ClosureNote(arg, False))
        if intact:
            # Never admit an arbitrary string in place of a verified child.
            # No steps means no formula to cite. A single inference body must
            # still satisfy the witness checks of its receiving context.
            if not arg._steps:
                raise ValueError("An empty subargument has no transcript to cite.")
            conclusion = _state(exp("".join(arg._transcript_parts)))
        elif selection:
            conclusion = arg._selected_closure(selection)[0]
        else:
            conclusion = arg._conclusion
        if apply:
            # Only end() can supply this closure. With zero premises there
            # are no inputs to specialise or conditions to discharge. Select
            # the result before freshening so its witnesses enter parent scope.
            if not arg._has_assumption_block() or not conclusion.startswith('[:'):
                raise ValueError("The subargument must prove an inference with no premises.")
            conclusion = _inference_parts(components(conclusion)[0])[1]
        original = conclusion
        # For explicit rewrites the selection is already in the instruction.
        # Keep the subargument itself free of an extra terminal @ block.
        proof = arg._replay_transcript(comments=False) if replay else arg._logical_stat
        occupied = set(reservedTokens(proof) + reservedTokens(conclusion))
        inherited = {name for name in occupied if arg._fixed_tokens.inherited(name)}
        # With no exported declaration, neither the private transcript
        # nor its result can introduce a pin into the surrounding argument.
        # Only enclosing declarations can bind into these two independent
        # scopes. A new output, by contrast, must avoid the whole history.
        # _record still reserves both sets of names for future declarations.
        if set(contextTokens(conclusion)) - inherited:
            history = self._transcript_history or self._name_history
            proof = _freshen_local_groups(proof, inherited, occupied, history=history)
        else:
            history = self._fixed_tokens.history
            proof = _embedded_transcript(proof, inherited, occupied, history)
        # An immediately discharged, assumption-free introduction has
        # already been checked in exactly the parent's scope. Preserve
        # its public equality exactly as for introduce(). Private proof
        # names above are still fresh, and _record handles all historical
        # name conflicts (including those from private proofs).
        if not (scope is None and arg._context.limit == len(self._steps)
                and _naming_proof(arg._display_notes, arg._steps)
                and arg._steps[-1][1] == conclusion):
            conclusion = _freshen_local_groups(conclusion, inherited, occupied, history=history)
        if spellings is not None:
            for old, new in zip(_expressionStructure(original), _expressionStructure(conclusion)):
                spellings.setdefault(old.token, set()).add(new.token)
        embedded = (arg._display_notes, arg._steps) if arg._display_notes else None
        annotated = None
        if arg._comments or arg._commented_children:
            original = arg._replay_transcript() if replay else arg._stat
            annotated = _restore_comments(original, proof)
        # A child that concluded N contributes an actual : step in its
        # parent. A child with no result, or an explicit discard, does not.
        call = _apply_child if apply else None
        if scope is not None:
            call = _ClosureNote(arg, apply)
        elif not conclusion and arg._exports_empty and not selection and not intact:
            call = _restatement
        return _CheckedRewrite(conclusion, proof, call, embedded, annotated)

    def _commit_rewrite(self, part, name):
        """The sole insertion point for a rewrite, including the v59 shorthands."""
        result = self._record("conclusion", part.statement, name, part.proof or N,
                              call=part.call, embedded=part.embedded)
        if (result or part.call is not None) and part.annotated:
            self._commented_children.append((len(self._steps) - 1, part.annotated))
        return result

    def _retained_application(self, rule, item, implicit=()):
        """Make retained premises explicit and check the full local application.

        An unspecified declaration stays a parameter. A protected declaration
        consumes no input, so any subset may remain. Mere membership of a
        bare name in the vocabulary never discharges a fixed condition.
        """
        fixed, index = self._fixed_tokens, self._evidence()
        _check_inferences(rule, fixed)
        if _missing_components((rule,), (), fixed, known=index):
            raise ValueError("The inference has not been established in this context.")
        premises = components(_inference_parts(rule)[0])
        if any(i > len(premises) for i in item.keep):
            raise ValueError("A retained premise is outside this inference.")
        protect = set(item.keep)
        held = {premises[i-1] for i in protect if _isDeclarationToken(premises[i-1])}
        held.update(implicit)
        parameters = _inference_parameters(rule, fixed)
        if len(item.inputs) > len(set(parameters) - held):
            raise ValueError("Too many specialisations for the unprotected parameters.")
        # Introduce parameters under fresh local spellings, never by fixing a
        # name already occurring in the rule, the context, or a user's input.
        occupied = set(reservedTokens(rule))
        prepared = []
        for token, value in zip((p for p in parameters if p not in held), item.inputs):
            if isinstance(value, str) and not value:
                raise ValueError("Use keep to retain a declaration in a selective rewrite.")
            entry = _prepare_specialisation(token, value, fixed)
            occupied.update(reservedTokens(_input_body(entry)))
            if isinstance(entry, Abstraction):
                occupied.update(entry.parameters)
            prepared.append(entry.text if isinstance(entry, _FreeTemplate) else entry)
        supplied = iter(prepared)
        local = _ScopedNames(fixed)
        retained = {}
        values, actual = [], []
        for token in parameters:
            value = None if token in held else next(supplied, None)
            if value is None:
                value = _rewriteToken(token, occupied, history=self._name_history)
                occupied.add(value)
                local.add(value)
                retained[token] = value
            else:
                actual.append(token)
            values.append(value)

        # Every input must pass normal specialisation checks, even for a
        # conclusion that will eventually be omitted.
        instance = _instantiate_inference(rule, values, local, set(), history=self._name_history)
        conditions, _ = _inference_parts(instance)
        used = set(reservedTokens(instance)) if implicit else ()
        pending = iter(components(conditions))
        assumptions, seen = [], set()
        for i, premise in enumerate(premises, 1):
            if premise in parameters:
                if (premise in retained and premise not in seen
                        and (premise not in implicit or retained[premise] in used)):
                    assumptions.append(retained[premise])
                    seen.add(premise)
                continue
            fact = next(pending)
            if not fact or _isDeclarationToken(fact):
                raise ValueError("Cannot discharge a fixed bare condition or an open slot.")
            if i in protect or _missing_components((fact,), (), local, hypotheses=True, known=index):
                assumptions.append(fact)
        if next(pending, None) is not None:
            raise ValueError("Specialisation changed the premise structure.")
        if item.full_only and assumptions:
            raise ValueError("Full discharge requires all parameters and conditions.")
        # Each local fact is a new assumption in the derivation of this selection.
        # This second check also catches any change of scope caused by them.
        origins = {k:set() for k, _ in item.rename}
        application = _apply_established(rule, values, local, self._reserved_tokens, None,
                                         context=assumptions, known=index,
                                         history=self._name_history, origins=origins or None)
        proof = N
        if assumptions:
            pins = fixed & set(reservedTokens(application) + reservedTokens(_state(assumptions)))
            application, proof = _close_application(_state(sorted(pins)), _state(assumptions), application)
        if origins:
            remaining = set(reservedTokens(application))
            aliases = []
            for old, new in item.rename:
                if old in retained:
                    origins[old].add(retained[old])
                aliases.extend((name, new) for name in origins[old] if name in remaining)
            application = _renamed_selection(application, aliases, fixed)
        note = _application_note(rule, prepared, fixed, index, None, bool(proof))
        # Only explicit substitutions count for specialisation badges.
        nodes = _expressionStructure(rule)
        positions = tuple(p for p in note.positions if nodes[p[0]].token in actual)
        note = note._replace(positions=positions)
        return _CheckedRewrite(application, proof, note)

    def _resolve_selection(self, item, *, deducing=False):
        """Read one independent instruction against the unchanged context."""
        fixed = self._fixed_tokens
        source, selection = item.source, ()
        if item.kind == "use" and isinstance(source, _Selection):
            if source.kind != "close" or source.rename:
                raise ValueError("Use close(child, *facts) to choose a subargument's results first.")
            source, selection = source.source, source.inputs
        child = isinstance(source, argument)
        spellings = None
        if child:
            spellings = {} if item.rename or (deducing and item.kind == "use" and item.inputs) else None
            origin = self._check_child(source, item.inputs if item.kind == "close" else selection,
                                       intact=item.kind == "cite", spellings=spellings, replay=False)
            if item.rename:
                aliases = []
                for old, new in item.rename:
                    if old not in spellings:
                        raise ValueError("Unknown local name in the selected subargument.")
                    aliases.extend((name, new) for name in spellings[old])
                item = item._replace(rename=tuple(aliases))
        if item.kind == "cite":
            part = origin if child else self._check_citation((source,), explicit=True)
        elif item.kind == "close":
            if not child:
                raise ValueError("Only a visible completed argument can be closed here.")
            part = origin
        elif item.kind == "use":
            if child:
                rule = origin.statement
            else:
                origin = None
                rule = item.source
            if isSta(rule) and len(components(rule)) == 1:
                rule = components(rule)[0]
            if not isInf(rule):
                if child and not item.inputs and not item.keep and not item.outputs and not item.full_only:
                    # A child without a discharge may return several facts directly.
                    result = _select_outputs(origin.statement, item.take)
                    result = _renamed_selection(result, item.rename, fixed)
                    return item, origin._replace(statement=result)
                raise ValueError("Select one established inference or a completed subargument.")
            receiver = self
            if child:
                # Give only this selection access to the child's checked theorem.
                # Do not add a synthetic step, or make the theorem available to
                # another selection in the same deduction.
                receiver = self._branch()
                index = _CitationIndex(self._evidence(), len(self._steps))
                index.add(_proof_signature(rule, fixed), rule, 0)
                receiver._citation_index = index
            if item.rename:
                _renamed_selection(rule, item.rename, fixed)
            implicit = ()
            if deducing:
                item, implicit = _deduction_inputs(rule, item, fixed, spellings)
            if item.keep or item.rename or implicit:
                if item.outputs:
                    raise ValueError("Name fresh outputs separately from retained inputs.")
                part = receiver._retained_application(rule, item, implicit)
            else:
                part = receiver._check_application(rule, item.inputs, item.full_only, item.outputs)
            result = part.statement
            conditional = part.call.derived or part.call.citation
            if item.take is not None:
                if conditional:
                    premise, facts = _inference_parts(components(result)[0])
                    if N in components(premise) or N in components(facts):
                        raise ValueError("A changed open template needs its own proof.")
                    result = _state(exp(premise + _im + _select_outputs(facts, item.take)))
                else:
                    result = _select_outputs(result, item.take)
            item = item._replace(inputs=part.call.values)
            if child:
                part = part._replace(proof=origin.proof, embedded=origin.embedded,
                                     annotated=origin.annotated)
            return item, part._replace(statement=result)
        else:
            raise ValueError("Unknown rewrite instruction.")
        result = _renamed_selection(part.statement, item.rename, fixed)
        return item, part._replace(statement=result)

    @_notebook_operation
    def rewrite(self, *selections, order=None, name=""):
        """Make one deduction from independent selections in the earlier context.

        Each selection is cite(...), close(child) or use(rule, *inputs).
        A string selects a fact intact. Each use may select and repeat outputs,
        retain premises and specialise its source independently. A completed
        visible argument can be used without first adding its result to the parent.
        Optionally give a one-based order across the concatenated results.
        For example, A.rewrite(use(r, "a"), cite("P[a]"), order=(1,3,2)).
        All facts and applications are checked before the one commit. A
        sibling result cannot act as evidence or supply a new parameter.
        Empty requests add no proof line. Introduction by equality is separate.
        """
        return self._simultaneous(selections, order, name, _RewriteNote)

    @_notebook_operation
    def deduce(self, *selections, replacements=None, order=None, name=""):
        """Check one deduction with replacements written as [ADA] expressions.

        A.deduce(rule, "[x][F[x]]%[P[x]]") and the reversed argument order
        select an established inference and replace its input F[]. To supply
        multiple inputs use "[[x]%[a]][[y]%[b]]" or pass the replacements
        separately, as in A.deduce("[y]%[b]", rule, "[x]%[a]").
        Targets match the source's declarations by name and arity. Their
        order in the statement is immaterial. The right sides act together.

        For several independent selections use A.deduce(ada.use(rule, text),
        ada.cite(fact), ada.close(child), ...). Each use takes at most one
        replacement statement. The options of use and order are as in
        rewrite. An ordinary string on its own cites the fact unchanged.
        Use ada.use(rule) to apply a rule without replacements.
        """
        if replacements is not None:
            if len(selections) != 1:
                raise ValueError("Specify one source for this replacement statement.")
            selections = (use(selections[0], replacements),)
        elif len(selections) > 1 and not any(isinstance(x, _Selection) for x in selections):
            # Only the outer shape distinguishes the rule from replacements.
            # In particular, a replacement can itself contain an inference.
            rule, specs = None, []
            for value in selections:
                if isinstance(value, argument) or isInf(value[1:-1] if isValue(value) else value):
                    if rule is not None:
                        raise ValueError("Group each inference with its own replacements using ada.use.")
                    rule = value
                elif isExp(value):
                    specs.append(value)
                else:
                    raise ValueError("Write the replacements as [ADA] expressions.")
            if rule is None:
                raise ValueError("Supply an inference and replacements, or use cite for facts.")
            text = specs[0] if len(specs) == 1 else "".join(
                s if isSta(s) else "[" + s + "]" for s in specs)
            selections = (use(rule, text),)
        return self._simultaneous(selections, order, name, _DeduceNote)

    def _simultaneous(self, selections, order, name, record):
        """Check independent selections against a single context and commit once."""
        self._require_open()
        deducing = record is _DeduceNote
        instructions, parts = [], []
        for item in selections:
            if isinstance(item, str):
                item = cite(item)
            if not isinstance(item, _Selection):
                raise TypeError("Select a fact, cite(...), close(child), or use(rule, ...).")
            instruction, part = self._resolve_selection(item, deducing=deducing)
            instructions.append(item if deducing else instruction)
            parts.append(part)
        if any(i.outputs for i in instructions):
            # A user-selected output must never turn into an alias of an
            # independent fact, or silently get a different spelling.
            used = set()
            explicit = set()
            for instruction, part in zip(instructions, parts):
                names = set(reservedTokens(part.statement))
                if (used.intersection(instruction.outputs) or explicit.intersection(names)
                        or explicit.intersection(instruction.outputs)):
                    raise ValueError("Choose fresh output names across all selections.")
                used.update(names)
                explicit.update(instruction.outputs)
        result = _merge_rewrites(parts, self._fixed_tokens,
                                 self._transcript_history or self._name_history)
        if order is not None:
            order = _positions_tuple(order, "order")
            result = _select_outputs(result, order)
        # Empty citations and zero-output applications still conclude N.
        # A missing selection or discarded child does not create a line.
        if not result and not any(part.call is not None for part in parts):
            return N
        _check_inferences(_im + result, self._fixed_tokens)
        note = record(tuple(instructions), order, tuple(parts))
        proof = exp("".join(p.proof for p in parts if p.proof))
        annotated = None
        if any(p.annotated for p in parts):
            annotated = exp("".join(p.annotated or p.proof for p in parts if p.proof))
        result = self._commit_rewrite(_CheckedRewrite(result, proof, note, annotated=annotated), name)
        if len(instructions) == 1 and order is None:
            item = instructions[0]
            if (item.kind == "close" and not item.inputs and not item.rename
                    and item.source._parent is self and item.source._published_at is None):
                item.source._published_at = len(self._steps) - 1
        return result

    def isSaturated(self):
        """Check the argument expression and every replacement in its proof.

        Only names inherited when this argument opened are fixed outside
        the expression. The transcript contains the actual embedded proofs,
        while the application records preserve their replacement expressions.
        """
        text = self._logical_stat
        if NN in text and any(name is None or self._fixed_tokens.inherited(name)
                              for _, name in _slot_origins(str(text))):
            return False
        return all(not _free_slot_indices(value, fixed)
                   for note, child in self._display_notes.values()
                   for value, fixed in _recorded_replacements(note, child))

    def replacementBadge(self):
        """Report the saturation and replacement restrictions of this argument.

        A saturated argument receives Sn, where n is the greatest number
        of arguments passed to any one replacement body, counting copies.
        Independently of saturation, I0 means each selection takes all
        arguments once in order or takes none of them. Otherwise I1 means
        all are strictly increasing, and failing that, I2 means all are
        injective. A repeated argument rules out every I qualifier.

        Without replacements the bound is zero and I0 holds. Return an
        empty string only for an unsaturated argument with a repeated input.
        """
        n, restriction = _replacement_grade(self._steps, self._display_notes, 0, len(self._steps))
        prefix = f"S{n}" if self.isSaturated() else ""
        return prefix + (f"I{restriction}" if restriction < 3 else "")

    def freeSlotsOnly(self):
        """Whether all recorded applications, including subproofs, use FS."""
        return _free_slot_steps(self._steps, self._display_notes, 0, len(self._steps))

    def _apply(self, deduction='', *inputs, name="", full_only=False, outputs=()):
        return self._commit_rewrite(self._check_application(deduction, inputs, full_only, outputs), name)

    def _check_application(self, deduction, inputs, full_only, outputs):
        """Check a full application, a citation or a checked subargument.

        Malformed requests and invalid substitutions fail before any step
        is recorded. Only an incomplete application can request a derivation.
        """
        self._require_open()
        index = self._evidence()
        proof = N
        citation = None
        copies = {} if self._auto_declare else None
        # A caller's input pair can change while its positions are read.
        # Use the templates actually checked for both local proofs and display.
        checked = []
        try:
            application = _apply_established(deduction, inputs, self._fixed_tokens,
                                             self._reserved_tokens, copies, known=index,
                                             history=self._name_history, checked=checked)
        except _IncompleteApplication as request:
            if full_only:
                raise
            # Try the original pins before introducing any automatic names.
            # Repeated partial applications can cite the conditional directly.
            candidate = exp(_state(request.outstanding) + _im + request.conclusion)
            if _proof_signature(candidate, self._fixed_tokens) in index:
                _check_inferences(candidate, self._fixed_tokens)
                application = N(candidate)
            else:
                application, proof = _derive_application(self, checked, request, copies)
            # Here an incomplete application without a subproof is a citation.
            if not proof:
                citation, = components(application)
        if outputs:
            # Only rename the fresh declarations of a verified result.
            # The complete statement must retain the same pins and arities.
            witnesses = contextTokens(application)
            if (len(witnesses) != len(outputs) or len(set(outputs)) != len(outputs)
                    or any(x in self._reserved_tokens or x in self._private_tokens
                           or not _isDeclarationToken(x) for x in outputs)):
                raise ValueError("Each output must be a distinct fresh formulator. "
                                 "Choose a name unused even in previous bound positions.")
            names = dict(zip(witnesses, outputs))
            nodes = _expressionStructure(application)
            replacements = {i: names[n.token] for i, n in enumerate(nodes) if n.token in names}
            renamed = _renderExpressionTokens(nodes, replacements)
            _check_inferences(_im + renamed, self._fixed_tokens)
            if (_semanticSignature(application, self._fixed_tokens)
                    != _semanticSignature(renamed, self._fixed_tokens)):
                raise ValueError("The requested output names would change the result's pins.")
            application = renamed
        call = _application_note(deduction, checked, self._fixed_tokens,
                                 index, citation, bool(proof))
        return _CheckedRewrite(application, proof, call)

    @_notebook_operation
    def end(self, *conclusions):
        """Close local assumptions into a resulting statement and mark the proof complete.

        With no arguments, select the most recent local conclusion, or N if
        there has been no conclusion. Its fresh outputs keep their local
        declarations through closure.

        With arguments, select exactly the requested components in order,
        preserving repeated facts. To keep a previous result alongside another
        fact, pass both to end(result, fact). To keep just the second component
        of v, including its enclosing brackets, use end(select(v, 2)).
        Each expression must be available under the current pins. Only a
        locally selected witness can be exported as a bare declaration.
        For example, after deriving [w][P[w]], end(w)
        keeps just the witness, while end("P[w]") also keeps its required pin.
        For R[w][z], selecting just the fact or also naming w keeps w before
        z. Explicitly selecting z then w preserves that order instead.
        An empty statement selects nothing. A standalone [] cannot serve as a
        proved conclusion. A template containing slots can be requested if
        available as a whole.

        Build the premise from local assumption steps. Include each genuinely local
        parameter declaration once, while retaining ordinary assumption components in
        order. Ambient declarations and declarations of already selected witnesses do
        not become arbitrary parameters merely because an assumption mentioned them
        again. Ambient facts remain dependencies rather than being silently discharged.

        Pass the premise, earlier deduction components, selected final statement, and
        explicit local witness set to exp.proposition. The assembler checks
        whether the conclusion or a discharged premise needs a witness pin.
        Without an assumption block return A directly. An explicitly
        empty block gives [:A]. An explicit slot still counts as a premise.
        With a local assumption block, conclude(N) followed by end()
        gives an inference with no outputs. Omitting the conclusion or
        discarding the selection with end(N) closes without
        exporting any inference or discharging any premise. For every
        nonempty result, a local witness in a discharged premise raises
        ValueError and leaves the proof open.

        Prepare the closing display before committing. Store the result in _lines and
        _conclusion, mark _closed, register the numbered closing result,
        and append the closing notebook text. The assembled
        theorem is stored separately from the existing formal transcript.

        Return the completed exp statement. A later call with no additional
        conclusions returns that same result without another line; supplying any new
        conclusions after closure raises ValueError. Invalid or unavailable
        selections are rejected before the argument is marked complete.
        """
        return self._end(conclusions)

    def _end(self, conclusions):
        if self._closed:
            if conclusions:
                raise ValueError("A completed argument cannot receive more conclusions.")
            return self._conclusion
        proposition, output, selection = self._selected_closure(conclusions)
        fixed = self._fixed_tokens
        # Preserve the distinction after closure. In particular end(N)
        # discards even when the last step explicitly concluded nothing.
        empty = (not proposition and not conclusions and bool(self._steps)
                 and self._steps[-1] == ("conclusion", N))
        return self._finish_closure(proposition, output, selection, fixed, empty)

    def _has_assumption_block(self):
        """An inherited context or an assumption inside a child does not count."""
        return any(kind == "assumption" for kind, _ in self._steps)

    def _selected_closure(self, conclusions):
        fixed = self._fixed_tokens
        # Only first declarations of local parameters belong in the premise.
        declared = set(self._witness_tokens)
        assumptions = []
        for kind, local_statement in self._steps:
            if kind != "assumption":
                continue
            for component in components(local_statement):
                if _isDeclarationToken(component):
                    if component in declared or fixed.inherited(component):
                        continue
                    declared.add(component)
                assumptions.append(component)
        deductions = [statement for kind, statement in self._steps
                      if kind == "conclusion"]
        if conclusions:
            if any(not isExp(item) for item in conclusions):
                raise ValueError("Each selected conclusion must be an expression.")
            # Check the selection as a single citation, retaining explicit
            # declarations so proposition() can check their origins.
            statement = _proof_statement(conclusions)
            _check_inferences(statement, fixed)
            if _missing_components(components(statement), (), fixed, known=self._evidence()):
                raise ValueError("The requested statement has not been established.")
        else:
            if not deductions:
                return N, N, None
            statement = deductions.pop()
        if conclusions and not statement:
            return N, N, None
        proof = _state([c for earlier in deductions for c in components(earlier)])
        discharge = self._has_assumption_block()
        premise = _state(assumptions)
        # With explicit witness origins, only names used in the exported
        # premise and conclusion can be affected by an ambient declaration.
        mentioned = set(reservedTokens(premise)) | set(reservedTokens(statement))
        ambient = _state(sorted(name for name in mentioned if fixed.inherited(name)))
        proposition = ambient.proposition(
            premise if discharge else _omitted, proof, statement, witnesses=self._witness_tokens)
        # Only strip the outer implication created by this closure. An
        # unconditional result may itself be an implication or a conjunction.
        if discharge and proposition:
            output = _inference_parts(components(proposition)[0])[1]
        else:
            output = proposition
        # Repeat the result if it was selected explicitly, needs a restored
        # declaration, or is no longer the last line because of a later premise.
        later_premise = bool(self._steps) and self._steps[-1][0] == "assumption"
        selection = output if conclusions or output != statement or (output and later_premise) else None
        # Inside the proof, a witness is already fixed. Writing its empty
        # slots again would turn the replay into an unsaturated expression.
        # Keep the declaration in the exported result. Omit it from the
        # private selection only if the selected facts recover the exact
        # same result, including the order of all explicitly chosen names.
        if selection and self._witness_tokens and "[]" in selection:
            witnesses = set(self._witness_tokens)
            items = components(selection)
            reduced = [c for c in items if c not in witnesses or "[]" not in c]
            if reduced and len(reduced) < len(items):
                candidate = _state(reduced)
                retained = set(contextTokens(candidate))
                if _state(_complete_outputs(reduced, retained, witnesses)) == output:
                    selection = candidate
        return proposition, output, selection

    def _finish_closure(self, proposition, output, selection, fixed, empty=False):
        conclusion_natural = (_no_result if not proposition and not empty else
                              self._display_statement(output, fixed, conclusion=True, summary=True,
                                                      display_names=self._display_names,
                                                      abbreviations=_ScopedNames(self._abbreviations)))
        fitch_line = (_newLine() + self._space + self._prefix + _cl + self._space
                      + conclusion_natural + self._no())
        summary = (conclusion_natural if not output else
                   self._result_sentence(output, conclusion_natural))
        closing = summary + self._no("", True) + _par["period"]
        natural_line = _newParagraph() + "Argument complete. " + closing
        theory_line = _newParagraph() + "Theory complete. " + closing
        basic_line = _newParagraph() + "Deductive argument complete. " + closing
        # The closing theorem has a numbered result of its own and stays
        # separate from the transcript of already recorded proof steps.
        self._addLine(fitch_line, natural_line, theory_line, basic_line, entry=proposition)
        self._lines.append(proposition)
        self._conclusion = proposition
        self._exports_empty = empty
        self._closing_selection = selection
        self._closed = True
        self._timeline[0] += 1
        self._ended_at = self._timeline[0]
        if self._parent is not None:
            self._parent._completed += 1
            self._closed_at = self._parent._completed
        # Retain fixed names for transfer. Existing children keep their
        # bounded references to the other indexes until they too close.
        self._citation_index = self._name_history = self._transcript_history = None
        self._reserved_tokens = self._display_names = self._abbreviations = None
        self._private_tokens.clear()
        return proposition


# ============================================================================
# Bounded proof search. Matching suggests inputs only. Every proposed proof
# step must pass the ordinary argument checks before it can be used.
# ============================================================================

class _SearchLimit(Exception):
    """The search budget is exhausted. Discard the entire pending proof."""


class _ProofSearch:
    def __init__(self, attempts):
        self.remaining = attempts

    def _try(self, cost=1):
        if self.remaining < cost:
            raise _SearchLimit
        self.remaining -= cost

    def _charge_application(self, rule, inputs, fixed):
        # Repeated parameters can double or triple the size of a subgoal
        # at each step. Account for expansion before building the instance.
        supplied = dict(zip(_inference_parameters(rule, fixed), inputs))
        sizes = {p: len(_input_body(v)) for p, v in supplied.items()}
        nodes = _parsedExpression(str(rule))
        growth = sum(sizes.get(n.token, 0) for n in nodes)
        if any(isinstance(v, (Abstraction, tuple, list)) for v in inputs):
            # An outer map can copy an already expanded inner map. Estimate
            # the extra copies before allocating them during proof search.
            repeats = {}
            for name, value in supplied.items():
                if isinstance(value, Abstraction):
                    leaves = reservedTokens(value.body)
                    repeats[name] = [leaves.count(p) for p in value.parameters]
                elif isinstance(value, (list, tuple)) and len(value) == 2:
                    repeats[name] = [value[1].count(i) for i in range(1, writtenOrder(name) + 1)]
            lengths = {}
            for i in reversed(range(len(nodes))):
                node = nodes[i]
                children = [lengths.pop(j) for j in node.children]
                if node.token in repeats:
                    counts = repeats[node.token]
                    growth += sum((n-1)*k for n, k in zip(counts, children) if n > 1)
                    if growth // 32 >= self.remaining:
                        raise _SearchLimit
                    lengths[i] = sizes[node.token] + sum(n*k for n, k in zip(counts, children))
                else:
                    lengths[i] = sizes.get(node.token, len(node.token)) + sum(children)
        self._try(1 + growth // 32)

    def _match_abstraction(self, value, children, target, fixed):
        """Recover ordinary arguments inside an explicitly supplied map.

        A formal leaf matches the corresponding entire subtree. One sample
        per formal suffices to propose an input. The later full application
        checks repeated occurrences, skipped positions, and all pin groups.
        """
        body = _parsedExpression(str(value.body))
        right = _parsedExpression(str(target))
        parameters = dict(zip(value.parameters, children))
        found, pending = {}, [(0, 0)]
        while pending:
            self._try()
            i, j = pending.pop()
            source, dest = body[i], right[j]
            if source.token in parameters:
                if source.token not in found:
                    found[source.token] = target[dest.start:dest.end]
            elif (len(source.children) != len(dest.children) or
                  ((source.token in fixed or _fixedSemanticToken(source.token))
                   and _semantic_token(source.token) != _semantic_token(dest.token))):
                return None
            else:
                pending.extend(zip(source.children, dest.children))
        return [(parameters[p], found[p]) for p in value.parameters if p in found]

    def _templates(self, target, arity, fixed=None):
        """Invert filling by exposing positions at a single parent, in order."""
        if not arity:
            yield target, ()
            return
        nodes = _parsedExpression(str(target))
        for parent in nodes:
            for selected in _combinations(parent.children, arity):
                self._try(1 + len(target) // 128)
                start, removed, positions, pieces, args = 0, 0, [], [], []
                for index in selected:
                    node = nodes[index]
                    pieces.append(target[start:node.start])
                    args.append(target[node.start:node.end])
                    positions.append(node.start - removed)
                    removed += node.end - node.start
                    start = node.end
                template = "".join(pieces) + target[start:]
                # Check which positions were exposed, not just their count.
                # External enumerators without a scope validate at application.
                if fixed is None:
                    if writtenOrder(template) != arity:
                        continue
                else:
                    tree = _parsedExpression(template)
                    free = _free_slot_indices(template, fixed)
                    if [tree[i].start for i in free] != positions:
                        continue
                yield template, args

    def _match(self, pattern, target, parameters, fixed, assigned):
        """Suggest substitutions by comparing one assertion to a goal or fact.

        A pattern F[x] can match P[Q[a]] with F = P[] or F = P[Q[]].
        Keep the alternatives separate. Final pin and hypothesis comparisons
        belong to the checker, including for nested and renamed inferences.
        """
        def alternatives(pairs, values, token, children, right):
            # Try the shortest prefix first. Suspend template inversion
            # until the caller actually asks for another candidate.
            known = values.get(token)
            if known is None:
                counts = range(len(children) + 1)
                selected = children
            elif isinstance(known, (list, tuple)):
                selected = [children[j - 1] for j in known[1]]
                counts = (len(selected),)
            else:
                selected = children
                counts = (len(_free_slot_indices(known, fixed)),)
            for count in counts:
                for template, args in self._templates(right, count, fixed):
                    if known is not None and _input_body(known) != template:
                        continue
                    if known is None:
                        try:
                            _prepare_specialisation(token, template, fixed)
                        except ValueError:
                            continue
                    updated = dict(values)
                    updated[token] = template if known is None else known
                    yield pairs + list(zip(selected, args)), updated

        pending = [iter([([(pattern, target)], assigned)])]
        while pending:
            try:
                pairs, values = next(pending[-1])
            except StopIteration:
                pending.pop()
                continue
            while pairs:
                left, right = pairs.pop()
                source = _parsedExpression(str(left))[0]
                dest = _parsedExpression(str(right))[0]
                token = source.token
                if token in parameters:
                    children = components(left)
                    if isinstance(values.get(token), Abstraction):
                        matches = self._match_abstraction(values[token], children, right, fixed)
                        if matches is None:
                            break
                        pairs.extend(matches)
                        continue
                    pending.append(alternatives(pairs, values, token, children, right))
                    break
                if len(source.children) != len(dest.children):
                    break
                if ((token in fixed or _fixedSemanticToken(token)) and
                        _semantic_token(token) != _semantic_token(dest.token)):
                    break
                if source.children:
                    pairs.extend(zip(components(left), components(right)))
            else:
                yield values

    def _inputs(self, rule, target, facts, fixed):
        """Bind inputs from the requested result, then from matching evidence.

        A parameter absent from the conclusion may be constrained by several
        hypotheses, or by an intermediate fact still to be proved. Try the
        visible vocabulary as well, always in the rule's written input order.
        """
        left, right = _inference_parts(rule)
        parameters = _inference_parameters(rule, fixed)
        names = set(parameters)
        hypotheses = [c for c in components(left) if c not in names]
        if any(not c or _isDeclarationToken(c) for c in hypotheses) or N in components(right):
            return
        def seeds():
            # When choosing fresh outputs, existing facts in the requested
            # list can determine the inputs before pursuing other consequences.
            targets = target if isinstance(target, list) else [target]
            for item in targets:
                if item is not None:
                    for output in components(right):
                        if not _isDeclarationToken(output):
                            yield from self._match(output, item, names, fixed, {})
            if target is None or isinstance(target, list):
                yield {}
        visited = set()
        guesses = {}
        for seed in seeds():
            pending = [seed]
            while pending:
                assigned = pending.pop()
                key = tuple(assigned.get(p) for p in parameters)
                if key in visited:
                    continue
                visited.add(key)
                if None not in key:
                    yield key
                    continue
                self._try()
                # Prefer an observed joint assignment to guesses about one
                # name at a time. Values need not all be bare formulators.
                missing = names.difference(assigned)
                param = parameters[key.index(None)]
                options = []
                for h in hypotheses:
                    if not missing.intersection(reservedTokens(h)):
                        continue
                    for fact in facts:
                        if not fact or _isDeclarationToken(fact):
                            continue
                        self._try()
                        for match in self._match(h, fact, names, fixed, assigned):
                            if len(match) > len(assigned):
                                options.append(match)
                arity = order(param)
                if arity not in guesses:
                    choices = sorted((f for f in facts if f in fixed and writtenOrder(f) <= arity),
                                     key=writtenOrder)
                    if not arity:
                        # The missing link P[t] -> Q[t] may need a composite
                        # input t seen only inside a fact such as P[H[a]].
                        for f in facts:
                            if not f or isInf(f) or _isDeclarationToken(f):
                                continue
                            for node in _parsedExpression(str(f))[1:]:
                                if node.children and node.token in fixed and not node.bare:
                                    term = f[node.start:node.end]
                                    if not _free_slot_indices(term, fixed):
                                        choices.append(term)
                    guesses[arity] = list(dict.fromkeys(choices))
                pending.extend({**assigned, param: f} for f in reversed(guesses[arity]))
                pending.extend(reversed(options))

    def _candidates(self, rules, goal, facts, fixed):
        """Give every relevant rule a turn before enumerating more inputs."""
        active = [(rule, self._inputs(rule, goal, facts, fixed)) for rule in rules]
        while active:
            more = []
            for rule, choices in active:
                inputs = next(choices, None)
                if inputs is not None:
                    yield rule, inputs
                    more.append((rule, choices))
            active = more

    def _apply(self, trial, rule, inputs, depth, path, outputs=()):
        """Fill all missing hypotheses and retry the original full application."""
        self._charge_application(rule, inputs, trial._fixed_tokens)
        try:
            trial._apply(rule, *inputs, full_only=True, outputs=outputs)
        except _IncompleteApplication as pending:
            if any(not h or _isDeclarationToken(h) for h in pending.outstanding):
                return False
            for h in pending.outstanding:
                if not self._prove(trial, h, depth, path):
                    return False
            trial._apply(rule, *inputs, full_only=True, outputs=outputs)
        return True

    def _conditional(self, trial, goal, depth, path):
        """Prove the requested inference under its own local inputs and hypotheses."""
        self._try()
        fixed = trial._fixed_tokens & set(reservedTokens(goal))
        renamed = _freshen_local_groups(goal, fixed, history=trial._name_history)
        premise, result = _inference_parts(renamed)
        child = object.__new__(argument)
        child._open(trial)
        child._assume((premise,))
        if not result:
            child._commit_rewrite(child._check_citation((), explicit=True), "")
        elif not self.statement(child, result, depth, path, closing=True):
            return False
        if (not child._steps or child._steps[-1] != ("conclusion", result)) and not contextTokens(result):
            child._restate((result,), "")
        child._end(() if child._steps[-1] == ("conclusion", result) else (result,))
        trial._use(child)
        return True

    def _prove(self, proof, goal, depth, path):
        fixed = proof._fixed_tokens
        signature = _proof_signature(goal, fixed)
        if signature in proof._evidence():
            return True
        if depth == 0 or signature in path or not goal or _isDeclarationToken(goal):
            return False
        path = path | {signature}
        facts = list(dict.fromkeys(proof._available()))
        rules = list(dict.fromkeys(_omit_unused(f, fixed) for f in facts if isInf(f)))
        # Try full applications before expanding any missing premises. In
        # particular a recursive rule must not hide a one-step proof.
        deferred = []
        for rule, inputs in self._candidates(rules, goal, facts, fixed):
            self._charge_application(rule, inputs, fixed)
            attempt = proof._branch()
            try:
                attempt._apply(rule, *inputs, full_only=True)
            except _IncompleteApplication as gap:
                deferred.append((len(gap.outstanding), rule, inputs))
                continue
            except ValueError:
                continue
            if signature in attempt._evidence():
                proof._accept_branch(attempt)
                return True
        if isInf(goal):
            attempt = proof._branch()
            try:
                if (self._conditional(attempt, goal, depth - 1, path)
                        and signature in attempt._evidence()):
                    proof._accept_branch(attempt)
                    return True
            except ValueError:
                pass
        if depth < 2:
            return False
        for _, rule, inputs in sorted(deferred, key=lambda item: item[0]):
            attempt = proof._branch()
            try:
                if (self._apply(attempt, rule, inputs, depth - 1, path)
                        and signature in attempt._evidence()):
                    proof._accept_branch(attempt)
                    return True
            except ValueError:
                continue

        # Some steps enable a later application without yielding one of
        # its requested assertions directly. Try newly obtained rules and
        # fresh names once per specialisation along this path.
        auxiliary = []
        for rule in rules:
            result = _inference_parts(rule)[1]
            if contextTokens(result) or any(isInf(c) for c in components(result)):
                auxiliary.append(rule)
        # Try a direct continuation first so an unrelated fresh output
        # does not get included just because it came earlier in the theory.
        for remaining in dict.fromkeys((1, depth - 1)):
            for rule, inputs in self._candidates(auxiliary, None, facts, fixed):
                key = (rule, inputs)
                if key in path:
                    continue
                attempt = proof._branch()
                try:
                    if not self._apply(attempt, rule, inputs, depth - 1, path | {key}):
                        continue
                    new = components(attempt._steps[-1][1])
                    if not any(_isDeclarationToken(c) or (isInf(c) and
                               _proof_signature(c, fixed) not in proof._evidence()) for c in new):
                        continue
                    if self._prove(attempt, goal, remaining, (path - {signature}) | {key}):
                        proof._accept_branch(attempt)
                        return True
                except ValueError:
                    continue
        return False

    def _naming(self, proof, request, output, law):
        """Try a fresh declaration paired with its defining equality.

        Extract candidates only. Reconstruct the entire law using the same
        checked operation as manual proof, then compare both sides with all
        ambient names and the requested output held fixed.
        """
        if not isInf(law):
            return False
        params = ()
        if order(output):
            inputs, result = _inference_parts(law)
            params = components(inputs)
            if len(params) != order(output) or not isValue(result):
                return False
            law = result[1:-1]
            if not isInf(law):
                return False
        left, right = _inference_parts(law)
        premises, facts = components(left), components(right)
        if len(premises) != 2 or len(facts) != 1 or order(premises[0]) != 1:
            return False
        body = components(facts[0])
        if len(body) != 1:
            return False
        self._try(1 + len(request) // 128)
        attempt = proof._branch()
        try:
            actual = attempt._introduce(output, params, body[0])
        except ValueError:
            return False
        fixed = attempt._fixed_tokens & set(reservedTokens(actual) + reservedTokens(request))
        if not semanticEquivalence(actual, request, fixed):
            return False
        proof._accept_branch(attempt)
        return True

    def statement(self, proof, request, depth, path, *, closing=False):
        """Prove all the requested assertions with one consistent choice of pins."""
        outputs = contextTokens(request)
        if not outputs:
            return all(self._prove(proof, goal, depth, path) for goal in components(request))
        # A bare declaration cannot be cited as a fact. It must be obtained
        # as a new output, with all the other facts using that same pin.
        if not depth or any(x in proof._reserved_tokens or x in proof._private_tokens
                            for x in outputs):
            return False
        assertions = [c for c in components(request) if c not in outputs]
        if (len(outputs) == len(assertions) == 1 and
                self._naming(proof, request, outputs[0], assertions[0])):
            return True
        fixed = proof._fixed_tokens
        facts = list(dict.fromkeys(proof._available()))
        for fact in facts:
            if not isInf(fact):
                continue
            rule = _omit_unused(fact, fixed)
            introduced = contextTokens(_inference_parts(rule)[1])
            if list(map(order, outputs)) != list(map(order, introduced)):
                continue
            for inputs in self._inputs(rule, assertions, facts, fixed):
                attempt = proof._branch()
                try:
                    if not self._apply(attempt, rule, inputs, depth - 1, path, outputs):
                        continue
                    exact = attempt._steps[-1][1] == request
                    if exact or (closing and all(self._prove(attempt, c, depth - 1, path)
                                                for c in assertions)):
                        proof._accept_branch(attempt)
                        return True
                except ValueError:
                    continue
        if not closing and depth >= 2:
            # To keep just some outputs, or new facts about the same fresh
            # name, close a local proof and apply that exact theorem.
            attempt = proof._branch()
            theorem = exp(_im + request)
            try:
                if self._prove(attempt, theorem, depth - 1, path):
                    self._try()
                    result = attempt._apply(theorem, full_only=True, outputs=outputs)
                    if result == request:
                        proof._accept_branch(attempt)
                        return True
            except ValueError:
                pass
        return False


# Definition-directed proof search. All proof steps go through the standard checker.
@_dataclass(frozen=True)
class DefinitionPlan:
    """A search hint identified by its checked law, independent of its spelling.

    Strategies may select a proof, but never supply evidence. A definition
    by equality retains its actual quantified Leibniz rule. An equivalence
    retains only the available directions. A formation law supplies one
    forward rule. Names here are actual ADA pins.
    """
    origin: str
    token: str
    parameters: tuple
    body: str
    law: str
    rules: tuple
    role: object
    strategies: tuple


def _leibniz_sides(rule, fixed):
    if not isInf(rule):
        return None
    before, after = map(components, _inference_parts(rule))
    if len(before) != 2 or len(after) != 1:
        return None
    h, first = before
    if (not _isDeclarationToken(h) or order(h) != 1 or h in fixed
            or first.rootToken() != h or after[0].rootToken() != h):
        return None
    left, right = components(first)[0], components(after[0])[0]
    if not left or not right or h in reservedTokens(left) or h in reservedTokens(right):
        return None
    return left, right


def _definition_role(params, body, pins):
    """Recognise the logical shape up to local renaming, never by print name."""
    if not isInf(body):
        return None
    if len(params) == 2 and _leibniz_sides(body, pins) == params:
        return "equality"
    left, right = map(components, _inference_parts(body))
    if len(left) not in (2, 4) or len(right) != 1:
        return None
    head, arg = left[:2]
    if (head in pins or arg in pins or not _isDeclarationToken(head) or
            order(head) != 1 or not isVar(arg) or right[0] != _fill_slots(head, [arg])):
        return None
    if len(params) == 1 and len(left) == 2:
        return "false"
    if (len(params) == 2 and len(left) == 4 and
            all(branch == _state(operand) + _im + _state(right[0])
                for branch, operand in zip(left[2:], params))):
        return "or"
    return None


def _definition_strategies(role):
    methods = {'or': ('left','right','cases'), 'false': ('explosion',),
               'equality': ('reflexivity','symmetry','transport')}
    return ('fold','unfold') + methods.get(role, ())


def _compile_definition(statement, origin, fixed):
    plan = _rewrite_definition(statement, origin, fixed)
    if plan is not None or origin != "axiom":
        return plan
    # One declaration followed by its own formation law. Only the
    # supplied inference may be applied. There is no converse or rewrite.
    parts = components(statement)
    if len(parts) != 2 or not _isDeclarationToken(parts[0]) or not isInf(parts[1]):
        return None
    token, rule = parts
    body = _inference_parts(rule)[1]
    if token not in fixed or token not in reservedTokens(body):
        return None
    params = tuple(_inference_parameters(rule, fixed))
    return DefinitionPlan(origin, token, params, body, N, (rule,), None, ("apply",))


def _rewrite_definition(statement, origin, fixed):
    facts = tuple(t for t in components(statement) if t and not _isDeclarationToken(t))
    # Equivalence is two genuine implications. An arbitrary pair of clauses
    # never becomes a new equation or an additional proposition.
    if len(facts) == 2 and all(map(isInf, facts)):
        rule, reverse = facts
        params = tuple(_inference_parameters(rule, fixed))
        left, right = _inference_parts(rule)
        prefix = _state(params)
        before = components(left[len(prefix):]) if left.startswith(prefix) else ()
        after = components(right)
        token = before[0].rootToken() if before else N
        body = after[0] if len(after)==1 else right
        role = None
        if (len(before) == len(after) == 1 and tuple(components(before[0])) == params
                and all(isVar(p) for p in params) and token in fixed and
                _proof_signature(prefix + right + _im + _state(before[0]), fixed) ==
                _proof_signature(reverse, fixed)):
            role = _definition_role(params, body, (fixed & set(reservedTokens(body))) | set(params))
        return DefinitionPlan(origin, token, params, body, N, facts, role, _definition_strategies(role))
    if len(facts) != 1 or not isInf(facts[0]):
        return None
    law = rule = facts[0]
    params = ()
    pins = fixed & set(reservedTokens(rule))
    sides = _leibniz_sides(rule, pins)
    if sides is None:
        before, after = map(components, _inference_parts(rule))
        if len(after) != 1 or not before or not all(isVar(p) and p not in fixed for p in before):
            return None
        params = tuple(before)
        if len(set(params)) != len(params):
            return None
        pins.update(params)
        sides = _leibniz_sides(after[0], pins)
    if not sides:
        return None
    lhs, body = sides
    token = lhs.rootToken()
    if (token not in fixed or tuple(components(lhs)) != params or
            token in reservedTokens(body)):
        return None
    role = _definition_role(params, body, pins)
    return DefinitionPlan(origin, token, params, body, law, (), role,
                          _definition_strategies(role))


def _learned_child(parent, *premises):
    child = object.__new__(argument)
    child._open(parent)
    child._assume(premises)
    return child


def _finish_learned(parent, child, target):
    requested = _state(target)
    if not child._steps or child._steps[-1] != ("conclusion", requested):
        child._restate((requested,), "")
    child._end(())
    return components(parent._use(child))[0]


def _learned_identity(proof, value):
    return _finish_learned(proof, _learned_child(proof, value), value)


def _local_names(proof, *patterns):
    """Fresh parameters for a proposed proof. No change to the notebook."""
    used = set()
    for pattern in patterns:
        name = exp(pattern)
        while (name in proof._reserved_tokens or name in proof._fixed_tokens or
               name in proof._private_tokens or name in used):
            used.add(name)
            name = _rewriteToken(pattern, used, history=proof._name_history)
        used.add(name)
        yield name


def _implication(a,b):
    return exp(_state(a) + _im + _state(b))


def _definition_instance(proof, plan, args):
    """Obtain the actual equality at the requested arguments by application."""
    law = plan.law
    if args:
        law, = components(proof._apply(law, *args, full_only=True))
    lhs, body = _leibniz_sides(law, proof._fixed_tokens)
    if _isDeclarationToken(lhs) or _isDeclarationToken(body):
        raise ValueError("A bare name cannot serve as an assertion.")
    return law, lhs, body


def _fold_definition(proof, plan, args):
    if plan.rules:
        if len(plan.rules) < 2:
            raise ValueError("This definition supplies no reverse rule.")
        return components(proof._apply(plan.rules[1], *args, full_only=True))[0]
    # A = B transports the identity A -> A to B -> A.
    law, a, b = _definition_instance(proof, plan, args)
    _learned_identity(proof, a)
    w, = _local_names(proof, 'w')
    backward, = components(proof._apply(law, abstract((w,), _implication(w,a)), full_only=True))
    return components(proof._apply(backward, full_only=True))[0]


def _unfold_definition(proof, plan, args):
    if plan.rules:
        return components(proof._apply(plan.rules[0], *args, full_only=True))[0]
    # From A prove (A -> B) -> B. Transport along A = B, then use B -> B.
    law, a, b = _definition_instance(proof, plan, args)
    ab = _implication(a,b)
    step = _learned_child(proof, ab)
    step._apply(ab, full_only=True)
    _finish_learned(proof, step, b)
    w, = _local_names(proof, 'w')
    test = abstract((w,), _implication(_implication(w,b),b))
    final, = components(proof._apply(law, test, full_only=True))
    _learned_identity(proof, b)
    return components(proof._apply(final, full_only=True))[0]


class _ChoiceLemmas:
    """Materialise only the directions a proposed route needs, in its scope."""
    def __init__(self, proof, plan, charge):
        self.proof, self.plan, self.charge = proof, plan, charge
        self.done = {}

    def __len__(self):
        return 3

    def __getitem__(self, index):
        if index not in self.done:
            self.done[index] = self.derive(index)
        return self.done[index]

    def derive(self, index):
        self.charge()
        proof = self.proof
        xh,x,yh,y,zh,z = _local_names(proof, 'X[]','x','Y[]','y','Z[]','z')
        p, q, goal = (_fill_slots(f,[a]) for f,a in ((xh,x),(yh,y),(zh,z)))
        choice = _fill_slots(self.plan.token, [p,q])
        premises = [xh,x,yh,y]
        cases = [_implication(p,goal), _implication(q,goal)]
        if index == 2:
            premises.extend([zh,z,choice,*cases])
            wanted = goal
        else:
            premises.append((p,q)[index])
            wanted = choice
        rule = exp(_state(premises) + _im + _state(wanted))
        signature = _proof_signature(rule, proof._fixed_tokens)
        evidence = proof._evidence()
        if signature in evidence:
            return evidence.source(signature, rule)
        block = _learned_child(proof, *premises)
        if index == 2:
            elimination = _unfold_definition(block, self.plan, (p,q))
            block._apply(elimination, zh,z, full_only=True)
        else:
            test = _learned_child(block, zh,z,*cases)
            test._apply(cases[index], full_only=True)
            _finish_learned(block, test, goal)
            _fold_definition(block, self.plan, (p,q))
        return _finish_learned(proof, block, wanted)


def _plan_choice(proof, request, formulator, rules, depth, charge):
    """Route compact alternatives through their three checked theorems.

    Plan introductions from the target and splits from available evidence.
    Only a completed plan is replayed, with one checked child per missing
    case. The planner never treats the spelling of a symbol as evidence.
    """
    goals = components(request)
    if len(goals) != 1 or len(rules) != 3 or depth < 1:
        return False
    goal = goals[0]
    if not goal or _isDeclarationToken(goal):
        return False
    fixed = proof._fixed_tokens
    known = proof._evidence()
    signatures, choices, forms = {}, {}, {}

    def key(item):
        if item not in signatures:
            signatures[item] = _proof_signature(item, fixed)
        return signatures[item]

    literal = max(formulator.split(NN), key=len)
    def arms(item):
        if not item or literal not in item:
            return ()
        if item not in choices:
            pair = components(item) if item.rootToken() == formulator else ()
            choices[item] = pair if len(pair) == 2 and all(
                x and not _isDeclarationToken(x) for x in pair) else ()
        return choices[item]

    target = key(goal)
    if target in known:
        return True
    facts = list(dict.fromkeys(proof._available()))
    sources = [item for item in reversed(facts) if arms(item)]
    if not sources and not arms(goal):
        return False

    # Invert a unary application, including when its argument is itself
    # composite. A full specialisation checks every proposed decomposition.
    matcher = _ProofSearch(4096)
    def view(item):
        if item not in forms:
            for template, (arg,) in matcher._templates(item, 1, fixed):
                charge()
                try:
                    _prepare_specialisation("X[]", template, fixed)
                    _prepare_specialisation("x", arg, fixed)
                except ValueError:
                    continue
                forms[item] = (template, arg)
                break
            else:
                # An embedded binder such as F[] in expanded equality
                # need not be a genuine argument position. Use a constant
                # abstraction and a closed, slotless dummy argument.
                name = _rewriteVar("v", fixed, reservedTokens(item), history=_NameHistory())
                forms[item] = (abstract((name,), item), exp(_im + _state(name)))
        return forms[item]

    # Only local implications with no missing formal inputs are candidates
    # here. A route cannot invent a witness or introduce new vocabulary.
    routes = {}
    for rule in reversed(facts):
        if not isInf(rule) or _inference_parameters(rule, fixed):
            continue
        premise, result = _inference_parts(rule)
        if not contextTokens(result):
            for out in components(result):
                if out:
                    routes.setdefault(key(out), []).append((rule, components(premise)))

    def direct(item, extra, remaining, path):
        charge()
        sig = key(item)
        if sig in known or sig in extra:
            return ()
        if remaining <= 0 or sig in path:
            return None
        trail = path | {sig}
        pair = arms(item)
        for index, side in enumerate(pair):
            plan = direct(side, extra, remaining-1, trail)
            if plan is not None:
                return rules[index], pair, (plan,), ()
        for rule, needs in routes.get(sig, ()):
            parts = []
            for need in needs:
                sub = direct(need, extra, remaining-1, trail)
                if sub is None:
                    break
                parts.append(sub)
            else:
                return rule, (), parts, ()
        return None

    def split(item, extra, remaining):
        charge()
        pair = arms(item)
        if not pair or remaining <= 0:
            return None
        branches = []
        for side in pair:
            if key(side) in known or key(side) in extra:
                return None
            given = extra | {key(side)}
            route = direct(goal, given, remaining-1, set())
            if route is None:
                route = split(side, given, remaining-1)
            if route is None:
                return None
            branches.append((side, route))
        return rules[2], (*pair, goal), (), branches

    def replay(block, plan):
        if not plan:
            return
        charge()
        rule, terms, premises, branches = plan
        for sub in premises:
            replay(block, sub)
        for side, sub in branches:
            implication = exp(_state(side) + _im + request)
            if _proof_signature(implication, block._fixed_tokens) in block._evidence():
                continue
            child = object.__new__(argument)
            child._open(block)
            child._assume((side,))
            replay(child, sub)
            if child._steps[-1] != ("conclusion", request):
                child._restate((request,), "")
            child._end(())
            block._use(child)
        inputs = tuple(v for term in terms for v in view(term))
        matcher._charge_application(rule, inputs, block._fixed_tokens)
        block._apply(rule, *inputs, full_only=True)

    def plans():
        yield direct(goal, set(), depth, set())
        for source in sources:
            yield split(source, set(), depth)

    for plan in plans():
        if not plan:
            continue
        attempt = proof._branch()
        try:
            replay(attempt, plan)
            if target in attempt._evidence():
                proof._accept_branch(attempt)
                return True
        except ValueError:
            continue
    return False




@_expression_cache
def _equivalence_outputs(rule, pins):
    """Retain pattern structure only. Availability is checked on each use."""
    if not isInf(rule):
        return (), ()
    left, right = _inference_parts(rule)
    prefix = _state(_inference_parameters(rule, pins))
    if not left.startswith(prefix) or contextTokens(right):
        return (), ()
    premises = components(left[len(prefix):])
    direct, exposed = [], []
    for result in components(right):
        if not result:
            continue
        direct.append((result.rootToken(), result))
        # E.g. Sub(A,B) gives the rule In(t,A) -> In(t,B).
        if (isInf(result) and len(premises) == 1 and premises[0]
                and not isInf(premises[0]) and not _isDeclarationToken(premises[0])):
            for out in components(_inference_parts(result)[1]):
                if out and out.rootToken() in pins:
                    exposed.append((out.rootToken(), premises[0]))
    return tuple(direct), tuple(exposed)


def _plan_equivalence(proof, request, rules, depth, charge):
    """Apply only the directions supplied by the local definitions.

    Index conclusion heads, not names supplied by the user. A conditional
    exposed by unfolding a known fact can itself be used as a rule. Every
    match is just a proposal for ordinary checked full application.
    """
    if not rules or not request or depth < 1 or contextTokens(request):
        return False
    direct, exposed = {}, {}
    for rule in dict.fromkeys(rules):
        pins = _signature_context(_parsedExpression(str(rule)), 0, proof._fixed_tokens)
        outputs, inner = _equivalence_outputs(rule, pins)
        for head, result in outputs:
            direct.setdefault(head, []).append((rule, result))
        for head, premise in inner:
            exposed.setdefault(head, []).append((rule, premise))

    if not any(t in direct or t in exposed for t in reservedTokens(request)):
        return False

    class FoldSearch(_ProofSearch):
        def _try(self, cost=1):
            charge()
            super()._try(cost)

        def inputs(self, rule, pattern, target, block):
            pins = block._fixed_tokens
            self._try()
            if pattern.rootToken() != target.rootToken():
                return
            names = _inference_parameters(rule, pins)
            for binding in self._match(pattern, target, set(names), pins, {}):
                if all(n in binding for n in names):
                    yield tuple(binding[n] for n in names)
                    continue
                # A projection can omit some inputs. Recover these from
                # a matching premise, never by guessing fresh parameters.
                missing = set(names).difference(binding)
                for hyp in components(_inference_parts(rule)[0]):
                    if _isDeclarationToken(hyp) or not missing.issubset(reservedTokens(hyp)):
                        continue
                    for fact in block._evidence().facts():
                        if fact.rootToken() != hyp.rootToken():
                            continue
                        self._try()
                        for full in self._match(hyp, fact, set(names), pins, binding):
                            if all(n in full for n in names):
                                yield tuple(full[n] for n in names)

        def candidates(self, block, goal):
            pins, head = block._fixed_tokens, goal.rootToken()
            for rule, result in direct.get(head, ()):
                for values in self.inputs(rule, result, goal, block):
                    yield block, rule, values
            for link, premise in exposed.get(head, ()):
                for fact in block._evidence().facts():
                    if fact.rootToken() != premise.rootToken():
                        continue
                    for values in self.inputs(link, premise, fact, block):
                        branch = block._branch()
                        self._charge_application(link, values, pins)
                        try:
                            expanded = branch._apply(link, *values, full_only=True)
                        except ValueError:
                            continue
                        for rule in components(expanded):
                            if not isInf(rule):
                                continue
                            for out in components(_inference_parts(rule)[1]):
                                for args in self.inputs(rule, out, goal, branch):
                                    yield branch, rule, args

        def _prove(self, block, goal, levels, path):
            if not goal or _isDeclarationToken(goal):
                return False
            key = _proof_signature(goal, block._fixed_tokens)
            if key in block._evidence():
                return True
            if levels < 1 or key in path:
                return False
            path = path | {key}
            for source, rule, args in self.candidates(block, goal):
                trial = source._branch()
                try:
                    if self._apply(trial, rule, args, levels - 1, path) and key in trial._evidence():
                        source._accept_branch(trial)
                        if source is not block:
                            block._accept_branch(source)
                        return True
                except ValueError:
                    continue
            if isInf(goal) and not contextTokens(_inference_parts(goal)[1]):
                trial = block._branch()
                try:
                    if self._conditional(trial, goal, levels - 1, path) and key in trial._evidence():
                        block._accept_branch(trial)
                        return True
                except ValueError:
                    pass
            return False

    trial = proof._branch()
    search = FoldSearch(384)
    if not search.statement(trial, request, min(8, depth), set()):
        return False
    if not trial._steps or trial._steps[-1][1] != request:
        trial._restate((request,), "")
    proof._accept_branch(trial)
    return True


class _DefinitionSearch(_ProofSearch):
    """Bounded, reversible use of the plans in a proof's own context."""

    def solve(self, proof, request, depth):
        self._try()
        if not request or contextTokens(request):
            return False
        pins = proof._fixed_tokens
        for goal in components(request):
            if not goal:
                return False
            if _proof_signature(goal,pins) in proof._evidence():
                continue
            if not depth or not self.goal(proof, goal, depth):
                return False
            if _proof_signature(goal,pins) not in proof._evidence():
                return False
        return True

    def goal(self, proof, goal, depth):
        request = _state(goal)
        pins = proof._fixed_tokens
        facts = tuple(dict.fromkeys(proof._available()))
        roots = {f.rootToken() for f in facts if f and not _isDeclarationToken(f)}
        active = set(reservedTokens(goal)) | roots
        plans = proof._definitions
        # A term to expand may occur below the root of a known predicate.
        if any(d.role is None and d.law and d.token not in active for d in plans):
            for fact in facts:
                if fact and not isInf(fact) and not _isDeclarationToken(fact):
                    active.update(reservedTokens(fact))

        def attempt(fn):
            self._try()
            branch = proof._branch()
            try:
                if fn(branch) and _proof_signature(goal, pins) in branch._evidence():
                    proof._accept_branch(branch)
                    return True
            except ValueError:
                pass
            return False

        if isInf(goal) and depth > 1 and any(d.token in active for d in plans):
            def conditional(branch):
                fresh = _freshen_local_groups(goal,pins & set(reservedTokens(goal)),history=branch._name_history)
                premises, result = _inference_parts(fresh)
                if not premises or contextTokens(result):
                    return False
                child = _learned_child(branch,premises)
                if not self.solve(child,result,depth-1):
                    return False
                child._restate((result,),"")
                child._end(())
                branch._use(child)
                return True
            if attempt(conditional):
                return True

        for d in reversed(plans):
            if d.role == "or" and d.token in active:
                if attempt(lambda b: _plan_choice(b, request, d.token, _ChoiceLemmas(b,d,self._try), depth, self._try)):
                    return True
            elif d.role == "equality" and d.token in active:
                if attempt(lambda b: self.equality(b,d,goal,facts)):
                    return True
            elif d.role == "false":
                if attempt(lambda b: self.explosion(b,d,goal,facts)):
                    return True
        rules = tuple(rule for d in plans for rule in d.rules)
        if rules and attempt(lambda b: _plan_equivalence(b, request, rules, depth, self._try)):
            return True
        for d in reversed(plans):
            if d.role is None and d.law and d.token in active:
                if attempt(lambda b: self.rewrite(b,d,goal,facts)):
                    return True
        return False

    def explosion(self, proof, plan, goal, facts):
        for fact in reversed(facts):
            if not fact or _isDeclarationToken(fact):
                continue
            item = fact
            if isInf(fact):
                _,outputs = _inference_parts(fact)
                choices = components(outputs)
                if len(choices)!=1 or choices[0].rootToken()!=plan.token:
                    continue
                if _inference_parameters(fact,proof._fixed_tokens):
                    continue
                try:
                    self._try()
                    item, = components(proof._apply(fact,full_only=True))
                except ValueError:
                    continue
            if item.rootToken()!=plan.token:
                continue
            if _proof_signature(item,proof._fixed_tokens)==_proof_signature(goal,proof._fixed_tokens):
                return True
            self._try()
            raw = _unfold_definition(proof,plan,components(item))
            name, = _local_names(proof,'w')
            # A constant predicate also covers compound target assertions.
            proof._apply(raw,abstract((name,),goal),exp(':['+name+']'),full_only=True)
            return True
        return False

    def equality(self, proof, plan, goal, facts):
        pins = proof._fixed_tokens
        def reflexive(block, value):
            f, = _local_names(block,'F[]')
            test = _fill_slots(f,[value])
            child = _learned_child(block,f,test)
            _finish_learned(block,child,test)
            return _fold_definition(block,plan,(value,value))
        if goal.rootToken()==plan.token:
            x,y = components(goal)
            if x == y:
                reflexive(proof,x)
                return True
        nodes = _expressionStructure(goal)
        for pair in reversed(facts):
            if not pair or pair.rootToken()!=plan.token or _isDeclarationToken(pair):
                continue
            x,y = components(pair)
            if not x or not y or x==y:
                continue
            for node in nodes[1:]:
                target = goal[node.start:node.end]
                if target not in (x,y):
                    continue
                self._try()
                reverse = target == x
                left,right = goal[:node.start],goal[node.end:]
                source = exp(left+(y if reverse else x)+right)
                known = _proof_signature(source,pins) in proof._evidence()
                if not known and (reverse or source != _fill_slots(plan.token,(x,x))):
                    continue
                stage = proof._branch()
                try:
                    if not known:
                        reflexive(stage,x)
                    raw = _unfold_definition(stage,plan,(x,y))
                    w, = _local_names(stage,'w')
                    test = exp(left+w+right)
                    if reverse:
                        # x = y sends P(x) -> P(x) to P(y) -> P(x).
                        _learned_identity(stage, goal)
                        step, = components(stage._apply(raw,abstract((w,),_implication(test,goal)),full_only=True))
                        stage._apply(step,full_only=True)
                    else:
                        stage._apply(raw,abstract((w,),test),full_only=True)
                    if _proof_signature(goal,pins) in stage._evidence():
                        proof._accept_branch(stage)
                        return True
                except ValueError:
                    continue
        return False

    def rewrite(self, proof, plan, goal, facts):
        # A term definition can also act inside another predicate. Use the
        # surrounding assertion as the Leibniz test, in either direction.
        pins = proof._fixed_tokens
        for candidate in (goal,*reversed(facts)):
            if not candidate or _isDeclarationToken(candidate) or isInf(candidate):
                continue
            backwards = candidate==goal
            for node in _expressionStructure(candidate):
                if node.token!=plan.token:
                    continue
                self._try()
                term = exp(candidate[node.start:node.end])
                args = components(term)
                if len(args)!=len(plan.parameters) or not all(args):
                    continue
                stage = proof._branch()
                try:
                    if term==candidate:
                        if backwards:
                            _fold_definition(stage,plan,args)
                        else:
                            _unfold_definition(stage,plan,args)
                    else:
                        law = plan.law
                        if args:
                            law, = components(stage._apply(law,*args,full_only=True))
                        w, = _local_names(stage,'w')
                        test = exp(candidate[:node.start]+w+candidate[node.end:])
                        if backwards:
                            _learned_identity(stage,goal)
                            step, = components(stage._apply(law,abstract((w,),_implication(test,goal)),full_only=True))
                            stage._apply(step,full_only=True)
                        else:
                            stage._apply(law,abstract((w,),test),full_only=True)
                    if _proof_signature(goal,pins) in stage._evidence():
                        proof._accept_branch(stage)
                        return True
                except ValueError:
                    continue
        return False
