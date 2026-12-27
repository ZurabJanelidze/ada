"""Milo ranks eligible methods and earlier, checked theorems for proof search."""
import json
import re

import ada

from ada_milo_catalogue import METHODS


_HEADING = re.compile(r'^(?:Theorem|Lemma|Proposition|Corollary)\s+\S', re.I)
_MAX_LINES = 8192
_MAX_TEXT = 1_500_000


def _imported_theorems(cache):
    """Reuse only the public text and components of a verified import plan."""
    entries = cache.entries
    if not entries:
        return ()
    prior = getattr(cache, '_milo_imports', None)
    if prior is None or prior[0] is not entries:
        records = []
        # Resolve fresh binder spellings once in the verified parent, before
        # the manuscript or any subproof introduces local names.
        parent = cache.options['base']
        available = set(parent._evidence().facts())
        for entry in entries:
            if (entry['kind'] not in ('theorem', 'conclude') or not entry['fact']
                    or not _HEADING.match(entry['text'])):
                continue
            value = entry['value']
            parts = _resolve(parent, value, available)
            if parts:
                records.append((entry['key'], entry['text'], value, parts))
        cache._milo_imports = entries, records
    return cache._milo_imports[1]


def _resolve(arg, value, available):
    """Match a discharged claim to the components accepted by the kernel."""
    parts = tuple(p for p in ada.components(value) if not ada._isDeclarationToken(p))
    if all(p in available for p in parts):
        return parts
    evidence = arg._evidence()
    resolved = []
    for part in parts:
        signature = ada._proof_signature(part, arg._fixed_tokens)
        if signature not in evidence:
            return ()
        resolved.append(ada.exp(evidence.source(signature, part)))
    return tuple(resolved)


def theorem_advice(cache, number, frame, rows, numbers, index, target):
    """Rank only the theorems visible before the statement being proved.

    The callback sees checking-plan text and reference numbers. Only the
    components resolved here, before prediction, can reach the search engine.
    """
    positions = {str(numbers[i]): i for i in range(index)}
    goal = positions.get(target) if target else index
    if goal is None:
        return ()
    statement = cache.rows_key[goal][1].strip()
    stop = min(goal, positions.get(frame.proving, index))
    if not statement:
        return ()

    available = set(frame.arg._evidence().facts())

    def candidates():
        yield from _imported_theorems(cache)
        for i in range(stop):
            row = rows[i]
            # resultKind is attached only to top-level theorem headings.
            if (not row.get('resultKind') or row.get('status') != 'ok'
                    or row.get('pending') or row.get('borrowed') or row.get('provisional')
                    or row.get('dependencies') or row.get('deferred') or row.get('searchDeferred')):
                continue
            proof = row.get('provedBy')
            if proof and positions.get(proof.lstrip('@'), stop) >= stop:
                continue
            line = cache.rows_key[i][1].strip()
            if _HEADING.match(line) and row.get('value'):
                key = str(numbers[i])
                verified = (frame.refs.hint_sources or {}).get(key, row['value'])
                yield key, line, row['value'], _resolve(frame.arg, verified, available)

    checked, lines = {}, []
    remaining = _MAX_TEXT
    for key, line, value, parts in candidates():
        if len(lines) >= _MAX_LINES:
            break
        if key in checked or len(line) > remaining:
            continue
        # Recheck even cached components against the real argument's scope.
        # A note, pending claim or unrelated theory has no such reference.
        if parts and frame.refs.get(key) == value and all(p in available for p in parts):
            checked[key] = parts
            lines.append((key, line))
            remaining -= len(line)
    if not lines:
        return ()
    try:
        choices = json.loads(cache.milo_theorems(statement, number, json.dumps(
            lines, ensure_ascii=False, separators=(',', ':'))))
    except (TypeError, ValueError, RecursionError):
        return ()
    if not isinstance(choices, list) or len(choices) > 5:
        return ()
    return tuple(dict.fromkeys(part for key in choices if isinstance(key, str)
                               for part in checked.get(key, ())))[:16]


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
