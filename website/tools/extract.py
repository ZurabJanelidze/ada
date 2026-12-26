"""Rebuild web publication data with the bundled editor. Run with PySide6/QtWebEngine."""
import json,sys,os,tempfile
from pathlib import Path
os.environ.setdefault('QT_QPA_PLATFORM','offscreen')
os.environ.setdefault('QTWEBENGINE_CHROMIUM_FLAGS','--disable-gpu --disable-crash-reporter --single-process --no-zygote --disable-dev-shm-usage --disable-breakpad --disable-background-networking --log-level=3')
from PySide6.QtCore import QTimer,QUrl
from PySide6.QtWidgets import QApplication
from PySide6.QtWebEngineCore import QWebEnginePage,QWebEngineProfile
from PySide6.QtWebEngineWidgets import QWebEngineView
base=Path(__file__).resolve().parents[1]
src=base/'src'
public=base/'public'
out=base/'src'/'books'
out.mkdir(parents=True,exist_ok=True)
from editions import SOURCES as sources
editor=(src/'editor'/'ADA_Editor_v133.html').read_text()
mark='\nload(active,true);\n}</script>'
assert editor.count(mark)==1
app=QApplication([]);view=QWebEngineView()
tmp=tempfile.TemporaryDirectory()
file=Path(tmp.name)/'data.html'
file.write_text(editor.replace(mark,"""
load(active,true);
window.makeBook = async raw=>{
  try{
    store.auto=false;store.seconds=0;
    const doc=await decodeSource(raw);load(doc,true);
    await new Promise(res=>setTimeout(res,105));
    const notices=[], m=pdfModel(msg=>notices.push(msg));
    const rows=structure(editor.state.doc).rows;
    const entries=rows.map((r,i)=>({num:r.n,stamp:r.stamp,name:r.name,cmd:r.cmd,line:r.line.text,depth:r.depth}));
    const header=doc.cover;
    window.bookResult=JSON.stringify({m,entries,header,notes:doc.displays.explanations||[],notices});
    console.log('BOOK-READY')
  }catch(err){console.log('BOOK-ERROR '+String(err)+err.stack)}
}
}</script>"""))
queue=sys.argv[1:] or list(sources)
for edition in queue:
 if edition not in sources:sys.exit('Unknown edition '+edition)
 if not sources[edition].is_file():sys.exit('Missing '+str(sources[edition]))
def advance():
 if not queue:return app.exit(0)
 raw=sources[queue[0]].read_text()
 page.runJavaScript('void makeBook('+json.dumps(raw)+')')
def save(s):
 name=queue.pop(0);data=json.loads(s)
 print(name,len(data['m']['blocks']),len(s),data['notices'],flush=True)
 if data['notices'] or not data['entries'][0]['line'].startswith('Theory '):return app.exit(1)
 (out/(name+'.json')).write_text(s)
 QTimer.singleShot(100,advance)
class Page(QWebEnginePage):
 def javaScriptConsoleMessage(self,l,s,n,u):
  if s=='BOOK-READY':QTimer.singleShot(60,lambda:page.runJavaScript('window.bookResult',save))
  if s.startswith('BOOK-ERROR') or 'Uncaught' in s:print(s[:420],flush=True);app.exit(1)
profile=QWebEngineProfile(view);page=Page(profile,view);view.setPage(page);view.resize(1350,930);view.show()
page.loadFinished.connect(lambda ok:QTimer.singleShot(1050,advance))
view.load(QUrl.fromLocalFile(str(file)))
QTimer.singleShot(150000,lambda:app.exit(2))
code=app.exec();view.close();del page,view,profile;tmp.cleanup();sys.exit(code)
