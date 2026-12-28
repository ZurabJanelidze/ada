"""Permanent document URLs. Each page has only local, relative dependencies."""
from pathlib import Path
from wordmark import MARK
base=Path(__file__).resolve().parents[1]/'public'
from editions import RELEASES
for page in ['index','map','libraries','about',*RELEASES]:
 detail=page in RELEASES
 name={'map':'Theory map','about':'About'}.get(page,page.title())
 title='Mathematical Theory Lab [ADA]' if page=='index' else name+' · Mathematical Theory Lab [ADA]'
 parent='../' if detail else ''
 revision=30
 styles=['assets/site.css?v=15','assets/wordmark.css',f'assets/ada-theme.css?v={revision}']
 scripts=['data/catalogue.js','assets/app.js?v=45']
 if page in ('index','map','libraries') or detail:
  styles.append('assets/proof-badge.css')
  scripts.insert(1,'assets/edition-stats.js?v=23')
 if page in ('index','map','libraries'):
  styles.extend(['assets/structure-badge.css?v=4','assets/catalogue-badges.css?v=5'])
  scripts.insert(-1,'assets/structure-badge.js?v=5')
 if page in ('libraries','index'):
  styles.append('assets/libraries.css?v=2')
 if page in ('map','libraries'):
  styles.append('assets/map-space.css?v=8')
  scripts[-1]='assets/app.js?v=49'
  scripts[-1:-1]=['assets/map-sections.js?v=1','assets/map-routes.js?v=4','assets/map-space.js?v=11']
 if page=='libraries':
  styles.insert(-2,'assets/cloud.css?v=20')
  scripts.extend(['assets/cloud-editor.js?v=53','assets/libraries.js?v=2'])
 if page=='index':
  scripts.extend('assets/ada-'+part+'.js' for part in ('streams','face','hands','gem','motion'))
 if detail:
  styles.insert(0,'assets/katex.css')
  scripts=['assets/katex.js','assets/formulas.js','data/'+page+'.js']+scripts+['assets/reader.js?v=16']
 html='''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#fff8fb">
<title>'''+title+'''</title>
'''+''.join(f'<link rel="stylesheet" href="{parent}{css}">\n' for css in styles)+'''<link rel="stylesheet" href="'''+parent+'''assets/ada-help/chat.css?v=3">
<script defer src="'''+parent+'''assets/ada-help/voice.js?v=1"></script>
<script defer src="'''+parent+'''assets/ada-help/chat.js?v=11"></script>
</head>
<body data-page="'''+page+'''">
<a href="#content" class="skip">Skip to content</a>
<header id="header"></header>
<main id="content" tabindex="-1"></main>
<footer id="footer"></footer>
<noscript>
  <p>Mathematical Theory Lab '''+MARK+''' lets you read, check and publish formal mathematics. Enable JavaScript to browse the Lab.</p>
  <a href="'''+parent+'''privacy.html">Privacy</a> · <a href="'''+parent+'''terms.html">Terms of Service</a>
</noscript>
'''+''.join(f'<script src="{parent}{js}"></script>\n' for js in scripts)+'''</body>
</html>
'''
 (base/('theories' if detail else '')/(page+'.html')).write_text(html)

