"""Wire the optional uniformity policy into the interactive editor only."""

from pathlib import Path


def uniformity(html):
    from build_reader import once

    tag = '<script id="language-source" type="text/plain">'
    before, tail = html.split(tag)
    code, after = tail.split('</script>', 1)
    # Existing checks, including the replay of an imported proof, remain
    # independent of the preference. Search includes parallel recipe replays.
    code = once(code, "def _search_goal(A, request,", "def _search_goal_body(A, request,")
    code = once(code, "    replay(trial, recipe)\n    if not trial._steps", """    try:
        replay(trial, recipe)
        # Inspect the checked operations before committing a candidate from
        # another engine, a parallel worker or a previous search.
        if (ada._instantiate_inference is _standard_instance and
                not _standard_steps(trial._steps, trial._display_notes, 0, len(trial._steps))):
            return False
    except _NonUniform:
        return False
    if not trial._steps""")
    code = once(code, "        key = repr((str(request), tuple(map(str, hints)), rules, choice_refs is not None))",
                "        key = repr((str(request), tuple(map(str, hints)), rules, choice_refs is not None, _search_policy(cache)))")
    code = once(code, "    if key != attached and not ada.contextTokens(request)",
                """    if not prefix and _uniform_enabled(report, seconds, row):
        _uniform_target(request, A._fixed_tokens, row, report)
    if key != attached and not ada.contextTokens(request)""")
    code = once(code, "                        if rest and not ada.contextTokens(goal)",
                """                        if rest and not prefix and _uniform_enabled(report, seconds, row):
                            _uniform_target(goal, A._fixed_tokens, row, report)
                        if rest and not ada.contextTokens(goal)""")
    # This is the original scope, before this line introduces new names.
    marker = "                prior_slot = scopes.current\n                if not prefix and frame is not None:"
    code = once(code, marker, """                prior_slot = scopes.current
                if not prefix:
                    _uniform_diagnostics(row, A, before, scopes.table[prior_slot], body, ending, rows)
                if not prefix and frame is not None:""")
    runtime = Path(__file__).with_name('uniformity_runtime.py').read_text(encoding='utf-8')
    if '</script' in runtime.lower():
        raise ValueError('Unexpected script terminator in uniformity runtime')
    return before + tag + code + '\n' + runtime + '\n</script>' + after
