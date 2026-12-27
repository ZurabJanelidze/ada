"""Build the navigable manual and, optionally, a self-contained practice copy."""
import argparse
import base64
import html
from pathlib import Path
import re

if __package__:
    from .build_tutorial import embed_offline_chat
else:
    from build_tutorial import embed_offline_chat

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src'
PUBLIC = ROOT / 'public'
LAB = 'https://ada-library.pages.dev/'
PARTS = ('start', 'views', 'core', 'lab', 'practice')
GROUPS = {'start':'Getting started','syntax':'Foundations','editor':'Using the Lab','python':'Replay and practice'}


def build():
    text = '\n'.join((SRC / f'manual_{part}.html').read_text(encoding='utf-8') for part in PARTS)
    headings = re.findall(r'<section id="([\w-]+)">\s*<h2>(.*?)</h2>', text)
    assert len(set(k for k, _ in headings)) == len(headings) == text.count('<section ')
    contents = []
    for n,(key,title) in enumerate(headings,1):
        if key in GROUPS:
            contents.append('<p>' + GROUPS[key] + '</p>')
        contents.append(f'<a href="#{key}"><span>{n:02d}</span>{title}</a>')
        text = text.replace(f'<h2>{title}</h2>',f'<h2><span class="chapterNo">{n:02d}</span>{title}</h2>')
    ids = set(k for k,_ in headings)
    def subtitle(m):
        label=m[1]
        slug=re.sub('[^a-z0-9]+','-',html.unescape(label).lower()).strip('-')
        assert slug and slug not in ids,slug
        ids.add(slug)
        return f'<h3 id="{slug}">{label}</h3>'
    text = re.sub(r'<h3>(.*?)</h3>',subtitle,text)
    page = (SRC / 'manual.html').read_text(encoding='utf-8')
    page = page.replace('<!-- contents -->','\n'.join(contents)).replace('<!-- chapters -->',text)
    page = page.replace('<!-- example-count -->',str(text.count('<pre data-example>')))
    for key in re.findall(r'href="#([^"]+)"', page):
        assert key in ids,key
    (PUBLIC / 'manual.html').write_text(page,encoding='utf-8')
    print(len(headings),'chapters,',text.count('<h3 '),'topics,',text.count('data-example'),'practice manuscripts')
    return page


def offline(page):
    # Bundle the very same reader and strict proof checker as the website.
    def include(m):
        path = m[1].split('?')[0]
        source = (PUBLIC / path).read_text(encoding='utf-8')
        if path.endswith('.css'):
            return '<style>\n'+source+'\n</style>'
        if path=='assets/app.js':
            image=base64.b64encode((PUBLIC / 'assets/ada-logo.png').read_bytes()).decode('ascii')
            source=source.replace('${base}assets/ada-logo.png','data:image/png;base64,'+image)
        return '<script>\n'+re.sub(r'</script',lambda m:r'<\/script',source,flags=re.I)+'\n</script>'
    page=embed_offline_chat(page)
    page=page.replace('<body data-page="manual">',f'<body data-page="manual" data-lab="{LAB}">')
    page=page.replace('<script src="assets/manual.js', '<script src="assets/reader-model.js"></script>\n<script src="assets/python-export-v60.js"></script>\n<script src="assets/manual.js')
    page=re.sub(r'<link rel="stylesheet" href="([^"]+)">', include, page)
    return re.sub(r'<script (?:defer )?src="([^"]+)"></script>', include, page)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline',type=Path)
    args=parser.parse_args()
    page=build()
    if args.offline:
        args.offline.write_text(offline(page),encoding='utf-8')
