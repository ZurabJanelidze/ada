"""Manuscript spellings for a checked search result, local to one proof block."""


def _written_inputs(argument, refs):
    """Restore only the inputs declared in this particular handwritten block."""
    aliases = {str(actual): str(name) for name, actual in (refs.aliases or {}).items()}
    return {token: aliases.get(token, token)
            for kind, statement in argument._steps if kind == 'assumption'
            for token in map(str, ada.contextTokens(statement))}


class _ProofNames(dict):
    """Map active tokens to printed names. Preferences are not declarations."""

    def __init__(self, visible, result, premise='', inputs=()):
        super().__init__(visible)
        self.inputs = dict(inputs)
        self.premise = premise
        self.result = result
        self.rules = [part for part in ada.components(result) if ada.isInf(part)]

    def signature(self, statement, compare):
        # Compare the two scopes without spelling an outer name inside the
        # child's expression. The child's private token may have that exact
        # spelling. Only context labels refer to already printed names.
        return tuple((arity, ('context', self[label[1]]) if label[0] == 'context' else label)
                     for arity, label in compare(statement, self))

    def child(self, arg):
        # Prove can wrap the derivation in an assumption-free argument.
        # Only the block that actually discharges the premises owns the inputs.
        if not self.rules or arg is None:
            return self.copy()
        if not any(kind == 'assumption' for kind, _ in arg._steps):
            return _ProofNames(self, self.result)

        # Use the conclusion before export to the parent. Its input tokens
        # still identify the declarations in this child's assumption steps.
        parts = ada.components(arg._conclusion)
        if len(parts) != 1 or not ada.isInf(parts[0]):
            return self.copy()
        actual = parts[0]
        fixed = set(self.values())
        signature = self.signature(actual, ada._proof_signature)
        for i, rule in enumerate(self.rules):
            if ada._proof_signature(rule, fixed) != signature:
                continue
            # Evidence matching can omit unused declarations. Never zip an
            # unused input to a used one just because the counts coincide.
            left, right = actual, rule
            if self.signature(left, ada._semanticSignature) != ada._semanticSignature(right, fixed):
                left = ada._omit_unused(left, self)
                right = ada._omit_unused(right, fixed)
            internal = ada._inference_parameters(left, self)
            wanted = ada._inference_parameters(right, fixed)
            if len(internal) != len(wanted) or any(
                    a.count('[]') != b.count('[]') for a, b in zip(internal, wanted)):
                continue
            self.rules.pop(i)
            premise, result = ada._inference_parts(rule)
            return _ProofNames(self, result, premise, zip(internal, wanted))
        return self.copy()

    def hint(self, statement):
        # An assumption or restatement can itself contain inferences.
        # Suggest their bound names only for the same ordered pin structure.
        fixed = set(self.values())
        signature = self.signature(statement, ada._semanticSignature)
        for target in (self.premise, self.result):
            if ':' in target and signature == ada._semanticSignature(target, fixed):
                return target
