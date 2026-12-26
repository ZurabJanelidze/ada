"""Build a standalone copy of the introductory tutorial or masterclass."""
import argparse
import base64
from pathlib import Path
import re

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
LAB = 'https://ada-library.pages.dev/'


def bundle(masterclass=False):
    def read(relative):
        path = (PUBLIC / relative.split('?')[0]).resolve()
        path.relative_to(PUBLIC)
        return path.read_text(encoding='utf-8')

    def include(match):
        path = match.group(1)
        body = read(path)
        if '.css' in path:
            return '<style>\n' + body + '\n</style>'
        if path.startswith('assets/app.js'):
            logo = base64.b64encode((PUBLIC / 'assets/ada-logo.png').read_bytes()).decode('ascii')
            marker = '${base}assets/ada-logo.png'
            if marker not in body:
                raise ValueError('Update the tutorial portrait reference')
            body = body.replace(marker, 'data:image/png;base64,' + logo)
        # Escape end tags inside the generated reader and worker strings.
        body = re.sub(r'</script', lambda m: r'<\/script', body, flags=re.I)
        return '<script>\n' + body + '\n</script>'

    course = 'masterclass' if masterclass else 'tutorial'
    page = read(course + '.html').replace('<body ', '<body data-lab="' + LAB + '" ')
    page = re.sub(r'<link rel="stylesheet" href="([^"]+)">', include, page)
    page = re.sub(r'<script (?:defer )?src="([^"]+)"></script>', include, page)
    # Keep chapter and exercise navigation in this file. Only explicit Lab
    # navigation opens a remote page. No fetches are needed for practice.
    links = """<script>
for(const a of document.querySelectorAll('a[href]')){
  const path=a.getAttribute('href');
  if(path.startsWith('#'))continue;
  if(path===document.body.dataset.page+'.html'){
    a.href='#'+window.adaTutorialChapters[0].lessons[0].id;
    continue;
  }
  a.href=new URL(path,'""" + LAB + """').href;
  a.target='_blank';
  a.rel='noopener noreferrer';
}
</script>
"""
    return page.replace('\n</body>\n</html>', '\n' + links + '</body>\n</html>')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--masterclass', action='store_true')
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    args.output.write_text(bundle(args.masterclass), encoding='utf-8')
    print('Wrote', args.output, args.output.stat().st_size, 'bytes')
