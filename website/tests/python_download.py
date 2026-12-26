"""Unit checks for the publisher's proof replay. The browser test runs its ZIP."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from python_archive import module_bodies

PRELUDE = 'import ada\n\nada.notebook(printing=__name__ == "__main__", mode="console")\n'
MAIN = "\n# @1\ntheory = ada.argument(theme='theory', auto_declare=True)\ntheories = (theory,)\n"
PARENT = "\n# Imported theory.\nimported_1 = ada.argument(theme='theory', auto_declare=True)\n"


def export(code, count=0, boolean=False):
    return module_bodies(code, ['Theory', 'Proof !checking @1'], ['1', '2'],
                         count=count, boolean=boolean,
                         headings=[('1', 'A heading\nraise RuntimeError()')])


class PythonDownloads(unittest.TestCase):
    def test_separates_imports_from_checked_main(self):
        main = MAIN.replace('ada.argument(', 'ada.argument(imported_1, ').replace('theories = ', '# @2\ntheories = ')
        parent, child = export(PRELUDE + PARENT + main, 1)
        self.assertTrue(parent.startswith('imported_1 = ada.argument('))
        self.assertIn('theory = ada.argument(imported_1, ', child)
        self.assertIn('# Proof of A heading raise RuntimeError()', child)
        self.assertNotIn('\nraise RuntimeError()', child)
        self.assertTrue(child.endswith('theories = (theory,)'))
        self.assertNotIn('import ada', child)

    def test_preserves_all_inherited_steps(self):
        first = PARENT + "imported_1.assume('[P]')\n"
        second = PARENT.replace('imported_1', 'imported_2') + "imported_2.restate('[P]')\n"
        main = MAIN.replace('ada.argument(', 'ada.argument(imported_2, ')
        prefix, fresh, selected = export(PRELUDE + first + second + main, 2)
        self.assertIn("imported_1.assume('[P]')", prefix)
        self.assertIn("imported_2.restate('[P]')", fresh)
        self.assertIn('theory = ada.argument(imported_2, ', selected)

    def test_boolean_runtime_must_match(self):
        for flag in (False, True):
            with self.assertRaises(ValueError):
                export('import ADA_Boolean\n' + PRELUDE + MAIN, boolean=flag)
        with self.assertRaises(ValueError):
            export(PRELUDE + MAIN, boolean=True)

    def test_malformed_replay_is_never_served(self):
        for code in [PRELUDE + MAIN, PRELUDE + PARENT,
                     PRELUDE + PARENT.replace('imported_1', 'imported_2') + MAIN]:
            with self.assertRaises(ValueError):
                export(code, 1)
        with self.assertRaises(SyntaxError):
            export(PRELUDE + MAIN + 'theory = (\n')


if __name__ == '__main__':
    unittest.main()
