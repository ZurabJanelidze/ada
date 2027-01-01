"""Separate a strict editor replay into module bodies at publication time."""
import re


def one_line(value):
    return re.sub(r'[\x00-\x1f\x7f-\x9f\u2028\u2029\ud800-\udfff]', ' ', value).strip()


def module_bodies(code, lines, numbers, *, count, boolean, headings):
    """Return the checked bodies in order, including restored imports.

    The serializer quotes manuscript literals using repr. Split only at its
    fixed boundaries before adding display comments. The Lab provides the
    imports, runtime and module names from the resolved edition chain.
    """
    prefix, *imports = code.split('\n# Imported theory.\n')
    if len(imports) != count or '\n# Imported public premises' in code:
        raise ValueError('The Python replay does not match the inherited theories.')
    last = imports[-1] if imports else prefix
    start = re.search(r'^# @[0-9.]+$', last, re.M)
    if not start or not re.search(r'^theories = \(theory,', last, re.M):
        raise ValueError('Missing main theory in Python replay.')
    if imports:
        imports[-1] = last[:start.start()]
    else:
        prefix = last[:start.start()]
    if boolean or 'import ADA_Boolean\n' in prefix:
        raise ValueError('Unexpected Boolean runtime in Python replay.')
    bodies = []
    parent = None
    for index, block in enumerate(imports, 1):
        header = f'imported_{index} = ada.argument('
        if index == 1 and block.startswith('common = ada.argument()\n' + header + 'common, '):
            parent = 'common'
        elif block.startswith(header):
            parent = 'imported_' + str(index - 1) if index > 1 else None
        # Consecutive extractions advance the archive, but each new
        # receiver opens under the same logical parent as its source.
        elif not (parent and block.startswith('proof_0_1 = ada.argument(imported_' + str(index-1) + ')\n')
                  and '\n' + header + parent + ', ' in block):
            raise ValueError('Invalid import order in Python replay.')
        bodies.append(block.strip())

    labels = {str(n): one_line(line) for n, line in zip(numbers, lines)}
    titles = {n: one_line(line) for n, line in headings}
    labels.update(titles)

    def comment(marker):
        text = labels.get(marker[1]) or marker[0][2:]
        proof = re.fullmatch(r'Proof !checking @([0-9.]+)\ufe02?', text)
        if proof:
            text = 'Proof of ' + titles.get(proof[1], proof[1])
        return '# ' + text

    main = re.sub(r'^# @([0-9.]+)$', comment, last[start.start():], flags=re.M)
    bodies.append(main.strip())
    for body in bodies:
        compile(body, '<checked theory>', 'exec')
    return bodies
