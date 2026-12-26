"""Turn the editor's publication models into the offline reader and search index.

Run extract.py first when sources change. Only the active editions are listed in the catalogue.
"""
import base64
import collections
import gzip
import json
from pathlib import Path
import re

BASE = Path(__file__).resolve().parents[1]
DATA = BASE / 'public/data'
DOWNLOADS = BASE / 'public/downloads'
RELEASES = BASE / 'src/releases'
from editions import DESCRIPTIONS as CURRENT, SOURCES
ARCHIVE = {}
TYPES = {
    'theorem': 'Theorem', 'lemma': 'Lemma', 'proposition': 'Proposition',
    'corollary': 'Corollary', 'definition': 'Definition', 'notation': 'Formulators',
    'conjecture': 'Conjecture', 'axiom': 'Axiom', 'introduce': 'Theorem-Definition',
}
PROVED = {'Theorem', 'Lemma', 'Proposition', 'Corollary', 'Theorem-Definition'}


def pack(obj):
    return json.dumps(obj, separators=(',', ':'), ensure_ascii=False)


def load_book(file):
    data = json.loads((BASE / 'src/books' / (file + '.json')).read_text())
    assert not data['notices'], (file, data['notices'])
    path = SOURCES.get(file, DOWNLOADS / (file + ".ada"))
    raw = path.read_text()
    body = '\n'.join(e['line'] for e in data['entries']).rstrip()
    assert raw.rstrip().endswith(body), f'Re-extract {file} after changes to the source'
    title, version = file.split('_')
    assert data['entries'][0]['name'] == title
    data.update(file=file, title=title, version=version, path=path, body=body,
                slug=ARCHIVE.get(file, title.lower()), number=int(data['entries'][0]['stamp']))
    data['imports'] = []
    if raw.startswith('// @imports '):
        encoded = json.loads(raw.split('\n', 1)[0].removeprefix('// @imports '))
        data['imports'] = json.loads(gzip.decompress(base64.b64decode(encoded['gzip'])))
    return data


def dependencies(book, releases):
    # Compressed ADA imports contain transitive ancestors. Resolve the actual
    # source in each import, then remove indirect edges from the public graph.
    imports = [x for x in book['imports'] if x['inherited']]
    ancestors = {name for x in imports for name in x['parents']}
    resolved, direct = {}, []
    for entry in imports:
        source = entry['source'].rstrip()
        matches = [b for b in releases.values() if b['body'] == source]
        assert len(matches) == 1, (book['file'], entry['filename'])
        parent, = matches
        resolved[parent['number']] = parent
        if entry['title'] not in ancestors:
            direct.append(parent)
    return resolved, direct


def source_items(book):
    items, byno = [], {}
    for row in book['entries']:
        cmd = row['cmd']
        if cmd in TYPES:
            title = row['name']
            if title:
                title = title[:1].upper() + title[1:]
            else:
                title = re.sub(r'\(,*\)', '', row['line'].split('. ', 1)[1].rstrip('.')).strip()
            item = dict(id=row['stamp'], title=title, type=TYPES[cmd],
                        src=row['line'], rawProof='', proof=[])
            byno[row['num']] = row['stamp']
            items.append(item)
        elif cmd == 'paragraph':
            items[-1]['rawProof'] += row['line'] + '\n'
        else:
            assert cmd in ('', 'theory'), row
    # Newer sources may introduce a named formulator directly in a definition.
    for note in book.get('notes', []):
        for item in items:
            if item['type'] not in ('Formulators', 'Definition', 'Theorem-Definition'):
                continue
            tokens = re.sub(r'\(,*\)', lambda a: '[]' * (1 + a[0].count(',')), item['src'])
            if item['type'] == 'Formulators':
                matched = note['token'] in tokens.split('. ', 1)[1].rstrip('.').split(', ')
            else:
                matched = ('Let ' + note['token'] + ' be ') in tokens
            if matched:
                item.setdefault('notes', []).append(note)
                break
        else:
            raise ValueError(f'No declaration for {note}')
    return items, byno


def convert(book, releases, index, citations):
    items, byno = source_items(book)
    blocks = book['m']['blocks']
    parents, direct = dependencies(book, releases)
    pinned = {}
    for block in blocks:
        if block['kind'] != 'paragraph':
            continue
        for marker, target in zip(block['runs'], block['runs'][1:]):
            if marker.get('dest', '').startswith('ext'):
                stamp = re.search(r'\d+\.\d+', target['text'])[0]
                byno[marker['dest']] = stamp
                parent = parents[int(stamp.split('.')[0])]
                if parent['file'] in ARCHIVE:
                    # A citation to a different edition must never jump to an
                    # unrelated statement with the same number in today's book.
                    original = parent['items'][stamp]
                    pinned[stamp] = {k: original[k] for k in ('id', 'type', 'src', 'rawProof', 'title', 'body')}
                    pinned[stamp].update(file=parent['file'], version=parent['version'])

    localrefs, steps = set(), set()

    def process(runs, citing=None):
        result = []
        for run in runs:
            link = run.get('link')
            if 'tex' in run:
                tex = run['tex'].replace(r'\left((', r'\left(').replace(r')\right)', r'\right)')
                result.append([2 if run.get('block') else 1, tex])
            elif link:
                if link in byno:
                    goal = byno[link]
                    kind = 6 if goal in pinned else 3
                    if kind == 3 and citing and citing != goal and citing not in citations[goal]:
                        citations[goal].append(citing)
                else:
                    assert re.fullmatch(r'\d+\.\d+', link), run
                    goal, kind = link, 4
                    localrefs.add(goal)
                if result and isinstance(result[-1], list) and result[-1][:2] == [kind, goal]:
                    result[-1][2] += run['text']
                else:
                    result.append([kind, goal, run['text']])
            elif run.get('text'):
                if result and isinstance(result[-1], str):
                    result[-1] += run['text']
                else:
                    result.append(run['text'])
            elif '.' in run.get('dest', ''):
                steps.add(run['dest'])
                result.append([5, run['dest']])
            elif run.get('quad'):
                result.append(' ')
        if result and isinstance(result[0], str):
            result[0] = result[0].lstrip().removeprefix('We define: ')
        return result

    sections, comments = [], []
    sub, current, pos = None, None, 0
    for block in blocks[1:]:
        kind, runs = block['kind'], block['runs']
        if kind == 'chapter':
            break
        if kind == 'section':
            section = dict(title=block['bookmark'], id='s' + str(len(sections) + 1), sub=[])
            sections.append(section)
            sub = None
        elif kind == 'subsection':
            sub = dict(title=block['bookmark'], ids=[])
            section['sub'].append(sub)
        elif kind == 'comment':
            comments.append(process(runs))
        elif kind == 'paragraph' and any(x.get('heading') for x in runs):
            current = items[pos]
            pos += 1
            stamp = current['id']
            heading = ''.join(x.get('text', '') for x in runs if x.get('heading'))
            assert re.search(r'\b' + re.escape(stamp) + r'\b', heading), (stamp, heading)
            if not sub:
                sub = dict(title='', ids=[])
                section['sub'].append(sub)
            sub['ids'].append(stamp)
            current['s'] = len(sections) - 1
            current['body'] = process([x for x in runs if not x.get('heading')], stamp)
            if comments:
                current['intro'], comments = comments, []
            if book['file'] in CURRENT:
                index.append([stamp, current['title'], current['type'], current['src'],
                              section['title'], sub['title']])
        elif kind in ('proofHeading', 'proof'):
            text = process([x for x in runs if x.get('text') != 'Proof.'], current['id'])
            current['proof'].append({'heading': text} if kind == 'proofHeading' else text)
        else:
            assert kind == 'paragraph' and runs[0].get('text') == 'Inherited theories', block
    if comments:
        current['after'] = comments
    assert pos == len(items) and localrefs <= steps
    for item in items:
        assert bool(item['proof']) == ('QED.' in item['rawProof']) == (item['type'] in PROVED), item['id']
    book['items'] = {item['id']: item for item in items}
    assert len(book['items']) == len(items)
    if book['file'] in ARCHIVE:
        return
    counts = collections.Counter(x['type'] for x in items)
    info = dict(n=book['number'], title=book['title'], v=book['version'], slug=book['slug'],
                file=book['file'], author=book['header']['author'], abstract=book['header']['abstract'],
                parents=[p['number'] for p in direct], parentIds=[p['slug'] for p in direct],
                parentVersions={p['number']: p['version'] for p in direct},
                counts=counts, desc=CURRENT[book['file']], sections=sections)
    print(book['file'], len(sections), 'sections', len(items), 'entries', dict(counts),
          len(pinned), 'historical citations')
    return info, pinned


def main():
    releases = {name: load_book(name) for name in [*ARCHIVE, *CURRENT]}
    index, catalogue, citations = [], [], collections.defaultdict(list)
    outputs = {}
    for file, book in releases.items():
        if file in ARCHIVE:
            convert(book, releases, [], collections.defaultdict(list))
            continue
        info, pinned = convert(book, releases, index, citations)
        catalogue.append(info)
        assert book['number'] == len(catalogue)
        outputs[book['slug']] = 'window.BOOK=' + pack(book['items']) + ';\nwindow.PINNED=' + pack(pinned) + ';\n'
    targets = {entry[0] for entry in index}
    assert len(targets) == len(index) and set(citations) <= targets
    outputs['catalogue'] = ('window.THEORIES=' + pack(catalogue) + ';\nwindow.INDEX=' + pack(index) +
                            ';\nwindow.CITATIONS=' + pack(citations) + ';\n')
    DATA.mkdir(exist_ok=True)
    for file in CURRENT:
        src, dest = releases[file]['path'], DOWNLOADS / (file + '.ada')
        if src != dest:
            dest.write_bytes(src.read_bytes())
    for name, content in outputs.items():
        (DATA / (name + '.js')).write_text(content)
    print(len(index), 'searchable entries')


if __name__ == '__main__':
    main()
