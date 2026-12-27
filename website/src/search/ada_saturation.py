"""Saturation test and temporary policy for searches restricted to saturation.

Every empty place in a completed expression must belong to a declaration.
An ordinary specialisation template may additionally have formal holes. ADA
validates those against the arity of the parameter being specialised.
"""

from contextlib import contextmanager

import ada
import ada_editor_engine as editor


def saturated(expr, fixed=()):
    """Use the same scope-relative predicate as the editor's diagnostics."""
    return editor._saturated_expression(expr, fixed)


def _eligible(expr, fixed=(), *, template=False):
    if template:
        return saturated(ada._input_body(expr), fixed)
    # The evidence index extracts components of a statement individually.
    # Keep bare declarations there, without exempting nested occurrences.
    return saturated(expr, fixed) or ada._isDeclarationToken(expr)


def _require(expr, fixed, where):
    if not saturated(expr, fixed):
        raise editor._NonUniform(f'This search requires a saturated {where}.')


def _input(token, supplied, fixed):
    if isinstance(supplied, ada.Abstraction):
        value = editor._normal_input(token, supplied, fixed)
        _require(value.body, fixed, 'named template')
        return value
    # Positional inputs use every hole once. Filling them by distinct formal
    # parameters leaves no holes. Retain the shared conversion of mixed
    # spellings into explicit abstractions, and check the resulting body.
    return editor._uniform_input(token, supplied, fixed)


@contextmanager
def scope():
    """Apply the policy for one synchronous search or replay in this worker."""
    with editor._uniform_scope(True):
        # In v60 the argument and its replacements determine saturation.
        # Earlier versions also check each rule and its full instance.
        prior = editor._require_uniform, ada.uniform_expression, ada._prepare_specialisation
        previous = ada.saturated_arguments_only
        try:
            ada.saturated_arguments_only = editor._ORDER_ZERO
            editor._require_uniform = _require
            ada.uniform_expression = _eligible
            ada._prepare_specialisation = _input
            yield
        finally:
            ada.saturated_arguments_only = previous
            editor._require_uniform, ada.uniform_expression, ada._prepare_specialisation = prior
