"""Package the v60 manual, guides, courses and local Ask Ada for use offline."""
import argparse
from html import unescape
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED

if __package__:
    from .build_manual import PUBLIC, ROOT, LAB, build, embed_offline_chat
else:
    from build_manual import PUBLIC, ROOT, LAB, build, embed_offline_chat

PAGES = ('manual', 'tutorial', 'masterclass', 'kernel', 'deduction', 'structure')


def examples(manual):
    """Give each Python listing a filename derived from its closest heading."""
    topic = 'manual'
    names = set()
    for heading, code in re.findall(
            r'<(?:section|h3) id="([\w-]+)"|<pre><code>(import ada\n.*?)</code></pre>', manual, re.S):
        if heading:
            topic = heading
        else:
            name = f'{len(names) + 1:02}_{topic.replace("-", "_")}.py'
            names.add(name)
            yield name, unescape(code) + '\n'


def local_editor():
    # Keep these links relative only in the multi-file teaching archive.
    # A standalone editor still needs the live documentation URLs.
    from build_search_editor import build as build_editor
    with TemporaryDirectory() as folder:
        page = Path(folder) / 'editor.html'
        build_editor(page)
        editor = page.read_text(encoding='utf-8')
    for old, new in (("new URL('https://ada-library.pages.dev/structure.html')",
                      "new URL('../structure.html',document.baseURI)"),
                     ("'https://ada-library.pages.dev/manual'", "'../manual.html'")):
        if editor.count(old) != 1:
            raise ValueError('Check the offline editor link to ' + old)
        editor = editor.replace(old, new)
    return editor


def make_archive(output):
    manual = build()
    editor = local_editor()
    with ZipFile(output, 'w', compression=ZIP_DEFLATED, compresslevel=6) as archive:
        # Shared assets keep only a single copy of the reader and v60 worker.
        files = {'assets/ada-logo.png', 'assets/reader-model.js', 'assets/python-export-v60.js'}
        archive.writestr('editor/index.html', editor)
        guide = (PUBLIC / 'strategies/index.html').read_text(encoding='utf-8')
        archive.writestr('strategies/index.html', guide.replace('../index.html', '../manual.html')
                         .replace('Return to the Lab', 'Return to the manual'))
        files.add('assets/proof-badge.css')
        for page in PAGES:
            name = page + '.html'
            content = embed_offline_chat((PUBLIC / name).read_text(encoding='utf-8'))
            files.update(re.findall(r'<(?:link rel="stylesheet" href|script (?:defer )?src)="([^"?]+)',content))
            # Keep links between the six chapters local. Leave the rest of
            # the Lab accessible online, including links added by app.js.
            nav = """<script>
for (const link of document.querySelectorAll('a[href]')) {
  const path = link.getAttribute('href');
  if (path.startsWith('#') || %s.includes(path.split(/[?#]/)[0])) continue;
  link.href = new URL(path, '%s').href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
}
</script>""" % ([s + '.html' for s in PAGES] + ['editor/index.html','strategies/index.html'], LAB)
            archive.writestr(name, content.replace('</body>', nav + '\n</body>'))
        for asset in sorted(files):
            (PUBLIC / asset).resolve().relative_to(PUBLIC)
            archive.write(PUBLIC / asset, asset)
        archive.write(ROOT / 'src/editor/ada_v60.py', 'python/ada.py')
        for name, code in examples(manual):
            archive.writestr('python/' + name, code)
        archive.writestr('Readme.txt', """[ADA] · Learning with kernel v60

Extract the whole folder. Open manual.html in a browser and select
“What’s new in v60”. Use Learn to move between the six pages and the proof strategies guide.

The Manual, Tutorial and Masterclass check proofs on this computer.
The portrait opens Ask Ada. Its local replies work offline.

To try proof search, choose Save .ada in an exercise. Open the included
editor/index.html and choose File → Open file. The editor contains v60
and the proof search engines. Personal messages, publishing and the rest
of the Lab require the website.

The python folder contains ada.py and the manual’s Python examples
in reading order. Run any one with Python 3 in that folder.
""")
    print('Wrote', output, output.stat().st_size, 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    make_archive(parser.parse_args().output)
