"""Milo can change the order of an engine's eligible methods, never its evidence."""
import json

from ada_milo_catalogue import METHODS


def advice_for(cache, number, row, *, statement=None, suggestions=None):
    """Resolve a reference only in the checking plan. Send no proof or metadata."""
    predict = getattr(cache, 'milo_advice', None)
    if not predict:
        return None
    if statement is None:
        key = row.get('target', '').lstrip('@') or number
        statement = next((line for n, line, *_ in reversed(cache.rows_key) if str(n) == key), None)
    if not statement:
        return None
    try:
        choices = json.loads(predict(statement, number))
        if not isinstance(choices, list) or not 1 <= len(choices) <= 5:
            return None
        priorities = {}
        for i, bundle in enumerate(choices):
            if not isinstance(bundle, list) or len(bundle) not in (1, 2) or any(name not in METHODS for name in bundle):
                return None
            primary = METHODS[bundle[0]]
            companion = METHODS[bundle[1]] if len(bundle) == 2 else ()
            # Prefer a planner capable of both members of a learned pair.
            # Second choice is a primary planner, then a supporting method.
            for name in primary + companion:
                priority = 0 if name in primary and name in companion else 1 if name in primary else 2
                priorities.setdefault(name, (i, priority))
        if suggestions is not None:
            suggestions.extend(choices[:3])
        return priorities
    except (ValueError, TypeError, KeyError, RecursionError):
        return None
