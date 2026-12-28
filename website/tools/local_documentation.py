"""Bundle searchable documentation and badge examples with the local editor."""
import json
import re
from pathlib import Path

from build_reader import once

PUBLIC = Path(__file__).resolve().parents[1] / 'public'


def read(name):
    return (PUBLIC / name).read_text(encoding='utf-8')


def manual():
    # Retain the manual and its interactive examples. Omit site navigation,
    # account controls and messaging, which have no role in the local reader.
    page = read('manual.html')
    page = page[:page.index('<link rel="stylesheet"')] + '<style>\n' + '\n'.join(
        read('assets/' + name + '.css') for name in
        ('site', 'wordmark', 'ada-theme', 'manual', 'structure-badge', 'structure-guide')
    ) + '\n</style>\n' + page[page.index('</head>'):page.index('</main>')] + '</main>\n'
    page = once(page, '<header id="header"></header>', '')
    page = once(page, 'Mathematical Theory Lab · Kernel v60', 'Local edition · Kernel v60')
    page = once(page, '<div class="manualMeta">', '''<aside class="offlineTip">
<strong>Working locally.</strong> Save an example as an .ada file, then choose
<strong>File → Open file</strong> in the editor. Keep .ada copies of your own work.
Workspace, publishing and links marked “online” require the Lab.
</aside>
<div class="manualMeta"><a href="#saturation-badges">Read a badge</a>''')

    # The manual already explains the badge grades. Bring the two interactive
    # figures into their corresponding topics so all links work in this file.
    guide = read('structure.html')
    for cls, target, link in [('slotDemo', 'slot-diagram', 'structure.html'),
                              ('mappingDemo', 'try-a-replacement', 'structure.html#try-a-replacement')]:
        start = guide.index('<figure class="' + cls + '"')
        figure = guide[start:guide.index('</figure>', start) + len('</figure>')]
        marker = 'href="' + link + '"'
        end = page.index('</p>', page.index(marker)) + len('</p>')
        page = page[:end] + figure.replace('<figure ', f'<figure id="{target}" ') + page[end:]
        page = page.replace(marker, f'href="#{target}"')

    def lab_link(match):
        return ('<a target="_blank" rel="noopener noreferrer" href="https://ada-library.pages.dev/'
                + match[1] + '">' + match[2] + ' (online)</a>')
    page = re.sub(r'<a href="(?!#)([^"]+)">(.*?)</a>', lab_link, page)
    for asset in ('reader-model', 'python-export-v60', 'structure-guide', 'manual'):
        js = read('assets/' + asset + '.js')
        if asset == 'manual':
            # Blob URLs use the same save/open workflow as a file: URL.
            js = once(js, "const local=location.protocol==='file:';", "const local=true;")
        js = re.sub(r'</script', lambda _: r'<\/script', js, flags=re.I)
        page += '<script>\n' + js + '\n</script>\n'
    return page + '</body></html>'


def install(html):
    # Supply the manual's own v60 checker with the same embedded Python/WASM
    # bytes as the editor. Keep a single Blob URL alive for all badge links.
    tag = '<script id="packed" type="application/octet-stream">'
    start = html.index(tag) + len(tag)
    packed = html[start:html.index('</script>', start)]
    parts = manual().split(packed)
    if len(parts) != 2:
        raise ValueError('The local manual and editor must use the same runtime')
    data = json.dumps(parts, ensure_ascii=False).replace('<', r'\u003c')
    html = once(html, tag, '<script id="localManual" type="application/json">' + data +
                '</script>\n' + tag)
    html = once(html, '</head>', '''<script>
const localManualURL=(()=>{
 let url;
 return ()=>{
   if(!url){
     const [before,after]=JSON.parse(document.getElementById('localManual').textContent);
     const packed=document.getElementById('packed').textContent;
     url=URL.createObjectURL(new Blob([before,packed,after],{type:'text/html;charset=utf-8'}))
   }
   return url
 }
})();
</script>
</head>''')
    html = once(html, "const page = new URL('https://ada-library.pages.dev/structure.html');",
                'const page = {get href(){return localManualURL()}};')
    return once(html, "document.getElementById('library-editions')?'../manual.html':'https://ada-library.pages.dev/manual'",
                'localManualURL()')
