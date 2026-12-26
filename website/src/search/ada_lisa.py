"""Lisa v1. Try scoped rule chaining early in structured arguments.

Use Anna's relevance ranking and time reserve. The priority and time share
are local to this search, including its preview and full-context passes.
"""
import ada_anna as anna


def propose(trial, request, hints, row, budget, *, similar, pattern, max_depth,
            max_attempts, record_alternate=None, nearby=(), advice=None):
    """Prefer scoped chains within the shared automatic search budget."""
    return anna._propose(
        trial, request, hints, row, budget, similar=similar, pattern=pattern,
        max_depth=max_depth, max_attempts=max_attempts, record_alternate=record_alternate,
        nearby=nearby, advice=advice, scoped_first=True, engine_version=1,
    )
