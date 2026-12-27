"""Make a timing control from a trusted built editor or its portable source bundle.

Keep the same demand search, ordering, substitutions and selected rules.
Emit independent applications one by one, with a final citation to assemble
the requested results. Intermediate results already enter the context, so
they need no such citation. This file does not change the installed engines.
"""
from argparse import ArgumentParser
from pathlib import Path


def sequential_control(source):
    marker = "            plan.append(['rewrite', selections, permutation])"
    if source.count(marker) != 1:
        raise ValueError('Expected one simultaneous emission site in the v60 search source.')
    return source.replace(marker, """            plan.extend(part[:4] for part in selections if part[0] == 'apply')
            if level == last:
                plan.append(['restate', _net_seq(wanted)])""")


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    control = sequential_control(args.candidate.read_text(encoding='utf-8'))
    with args.output.open('x', encoding='utf-8') as handle:
        handle.write(control)
