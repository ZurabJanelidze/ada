"""Check both manuscripts printed on the Deduction rules page with v60."""

from html import unescape
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from unittest import TestCase, main

from benchmark_iris_plans import extract
from search_separation import ROOT, runtime


class DeductionGuide(TestCase):
    def test_guide_manuscripts(self):
        article = (ROOT / "public/deduction.html").read_text()
        bundle = (ROOT / "public/editor/index.html").read_text()
        with TemporaryDirectory() as directory, runtime(bundle, kernel="60") as editor:
            for section, operation in (("rewriting", "rewrite"), ("replacements", "deduce")):
                with self.subTest(section=section):
                    block = article.split(f'<section id="{section}">', 1)[1].split("</section>", 1)[0]
                    example = re.search(r"<pre><code>(.*?)</code></pre>", block, re.S)
                    self.assertIsNotNone(example)
                    path = Path(directory) / f"{section}.ada"
                    path.write_text(unescape(example.group(1)))
                    plan = extract(path)["plan"]
                    editor.ada.notebook(printing=False, mode="console")
                    result = editor.run_document(plan["lines"], plan["numbers"], seconds=0)
                    self.assertEqual([row["message"] for row in result["rows"]
                                      if row["status"] != "ok"], [])
                    source = result["pythonTheory"]
                    self.assertEqual(source.count(f".{operation}("), 1)
                    exec(source, {"__name__": "deduction_guide_replay"})


if __name__ == "__main__":
    main()
