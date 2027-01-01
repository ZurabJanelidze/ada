"""Offline integration check. PySide6 renders a temporary copy with HTTP transport redirected to the Worker over stdin."""
from pathlib import Path
from base64 import b64decode
from io import BytesIO
from zipfile import BadZipFile, ZipFile
import sys, subprocess, tempfile, shutil, json, os
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'tools'))
import preview_test as qa
from PySide6.QtWebEngineCore import QWebEngineScript
from PySide6.QtCore import QBuffer, QByteArray, QTimer, QUrl
from PySide6.QtPdf import QPdfDocument

bridge = r"""
(() => {
 let seq=0, pending=new Map();
 window.respond=([id,status,body,type])=>{
   if(type.startsWith('application/zip'))body=Uint8Array.from(atob(body),c=>c.charCodeAt(0));
   pending.get(id)(new Response(body,{status,headers:{'Content-Type':type}}));
   pending.delete(id);
 };
 const localFetch = window.fetch.bind(window);
 const route = new URLSearchParams(location.search);
 const opening = route.has('draft') ? '/api/drafts/'+route.get('draft') :
                 route.has('publication') ? '/api/publications/'+route.get('publication') : null;
 window.fetch=async (url,options={})=>{
   if (!String(url).startsWith('/api/')) return localFetch(url,options);
   // Hold the first manuscript request until the driver samples the loading screen.
   if (url===opening && window.testEditor && !testEditor.resume)
     await new Promise(resolve=>{testEditor.resume=resolve});
   return new Promise(done=>{
     const id=++seq;
     pending.set(id,done);
     console.log('ADA_TEST_'+JSON.stringify({id,path:url,method:options.method||'GET',body:options.body}));
   });
 };
})();
"""
def check_publisher_layout(pdf):
    # Check the printed lettering independently of the searchable text layer.
    scale=3
    cover=pdf.render(0,(pdf.pagePointSize(0)*scale).toSize())
    for name,x,y,w,h in [('header',345,41,184,26),('imprint',120,710,255,90)]:
        area=cover.copy(x*scale,y*scale,w*scale,h*scale)
        brackets,letters=set(),set()
        # Scan left to right. Only the navy type before the first pink
        # bracket belongs to the two lines on the left.
        for col in range(area.width()):
            for row in range(area.height()):
                r,g,b,a=area.pixelColor(col,row).getRgb()
                if a>150 and g<100:
                    if r>150: brackets.add(row)
                    elif r<60 and not brackets: letters.add(row)
        assert letters and brackets, f'Missing publisher in the {name}'
        assert max(letters)-min(letters)+1-len(letters)>=scale, f'Expected two lines in the {name}'
        assert abs(min(letters)-min(brackets))<=scale and abs(max(letters)-max(brackets))<=scale, \
            f'[ADA] must span the two lines of the publisher in the {name}'

def check_pdf(encoded):
    publisher='Mathematical Theory Lab [ADA]'
    buffer=QBuffer()
    buffer.setData(QByteArray.fromBase64(encoded.encode('ascii')))
    buffer.open(QBuffer.ReadOnly)
    pdf=QPdfDocument()
    pdf.load(buffer)
    assert pdf.pageCount()>1, 'expected a cover and manuscript pages'
    check_publisher_layout(pdf)
    assert pdf.metaData(QPdfDocument.MetaDataField.Creator)==publisher, 'PDF creator'
    for i in range(pdf.pageCount()):
        text=' '.join(pdf.getAllText(i).text().split())
        if i==0:
            assert 0 <= text.find('Contents') < text.find('Basic laws') < text.find('Acknowledgements'), \
                f'Expected PDF acknowledgements after the contents entries: {text[:600]}'
            assert text.count('Acknowledgements') == 1, 'Repeated PDF acknowledgements'
        assert publisher in text, f'missing publisher on PDF page {i+1}: {text[:160]}'

def check_python_zip(encoded, version):
    main, kernel = {
        'v1': ('Order_and_equality_I_v1.py', '54'),
        'v2': ('Order_and_equality_II_v2.py', '53'),
        'v3': ('A_fresh_look_at_equality_v3.py', '61'),
    }[version]
    parent='Logic_v1.py'
    with ZipFile(BytesIO(b64decode(encoded,validate=True))) as bundle, tempfile.TemporaryDirectory() as folder:
        assert bundle.testzip() is None, 'Python ZIP integrity'
        files=bundle.namelist()
        assert len(set(files))==len(files), 'duplicate Python archive entries'
        assert {name for name in files if name.endswith('.py')}=={'ada.py',parent,main}, files
        assert main in bundle.read('README.txt').decode(), 'README must explain how to run the selected edition'
        child=bundle.read(main)
        heading=b'# Theorem (reflexivity of equality)' if version=='v2' else b'# Theorem (reflexivity)'
        assert b'.conclude(' in child and heading in child, 'named theorem and replay calls'
        assert b'from Logic_v1 import theory as imported_1' in child
        assert b'.compute(' not in child and b'.prove(' not in child, 'proof search in a replay'
        editor=(root/'public/editor/index.html').read_text(encoding='utf-8')
        tag='ada-source' if kernel=='53' else 'ada-source-v'+kernel
        runtime=editor.split(f'<script id="{tag}" type="text/plain">',1)[1].split('</script>',1)[0]
        assert bundle.read('ada.py')==runtime.encode(), 'ZIP runtime differs from the editor'
        for name in ('ada.py',parent,main):
            (Path(folder)/name).write_bytes(bundle.read(name))
        env={key:os.environ[key] for key in ('PATH','LANG','SYSTEMROOT') if key in os.environ}
        env.update(HOME=folder,TMPDIR=folder)
        run=subprocess.run([sys.executable,'-I','-B',main],cwd=folder,env=env,
                           stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,timeout=20)
        assert run.returncode==0, run.stderr.decode(errors='replace')[-1500:]

class Browser(qa.Preview):
    def javaScriptConsoleMessage(self,level,msg,line,source):
        if msg.startswith('ADA_TEST_'):
            proc.stdin.write(msg[9:]+'\n')
            proc.stdin.flush()
            reply=proc.stdout.readline()
            if not reply: raise RuntimeError("Worker pipe ended")
            self.runJavaScript('respond('+reply+')')
        else: super().javaScriptConsoleMessage(level,msg,line,source)
    def loaded(self,ok):
        if not ok:
            self.finish(2)
            return
        self.runJavaScript(qa.script.replace("/* BODY */",driver))
    def done(self,payload):
        result=json.loads(payload)
        if 'error' in result:
            print(result['error'],flush=True)
            self.runJavaScript('document.body.innerText.slice(-600)',lambda s:(print(s),self.finish(1)))
            return
        value=result['value']
        print(value['step'],flush=True)
        if value['step'] in ('republished','reading-v1','reading-v2','continued-from-another-draft'):
            try:
                if value['step'] != 'continued-from-another-draft':
                    check_pdf(value['pdf'])
                if value['step'] != 'republished':
                    check_python_zip(value['pythonZip'], 'v3' if value['step']=='continued-from-another-draft'
                                     else value['step'].split('-')[-1])
            except (AssertionError,KeyError,BadZipFile,ValueError,OSError,subprocess.TimeoutExpired) as exc:
                print(exc,flush=True)
                self.finish(1)
                return
        if value['step'] in ('reading-v1','catalogue'):
            QTimer.singleShot(10,lambda:view.resize(390,844))
        elif value['step'] in ('reading-v2','signed-in'):
            QTimer.singleShot(10,lambda:view.resize(1440,920))
        if output: view.grab().save(str(output/(value['step']+'.png')))
        if value.get('next'):
            self.load(self.url().resolved(QUrl(value['next'])))
        else:
            self.finish(0)
    def finish(self,status):
        if not self.finished:
            self.finished=True
            app.exit(status)

if __name__=='__main__':
    # A separate, short itinerary for cross-device proof confirmation.
    itinerary='browser.js'
    if sys.argv[1:2]==['--confirmations']:
        itinerary='browser-confirmations.js'
        del sys.argv[1]
    elif sys.argv[1:2]==['--split']:
        itinerary='browser-split.js'
        del sys.argv[1]
    driver=(root/'tests'/itinerary).read_text()
    output=Path(sys.argv[1]) if len(sys.argv)>1 else None
    if output: output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        site=Path(tmp)/'public'
        shutil.copytree(root/'public',site)
        for name in ['assets/app.js','assets/workspace.js','assets/cloud-editor.js','assets/contexts.js','editor/index.html']:
            file=site/name
            file.write_text(file.read_text().replace("location.protocol","'https:'"))
        # Instrument only this disposable test copy of the hosted editor.
        editor=site/'editor/index.html'
        hook = """
window.testEditor = {
  covered(){
    const splash=document.getElementById('editorSplash'), bounds=splash?.getBoundingClientRect();
    return document.documentElement.hasAttribute('data-editor-loading') && bounds?.width>=innerWidth &&
      bounds.height>=innerHeight && bounds.left===0 && bounds.top===0 &&
      getComputedStyle(splash).visibility==='visible' && getComputedStyle(splash).opacity==='1' &&
      getComputedStyle(splash).backgroundColor==='rgb(0, 0, 0)';
  },
  get view(){return editor},
  get checking(){return !!(running||queued)},
  get preparedKernel(){return inheritanceJob?.context&&inheritanceJob.version},
  get verdicts(){return editor.state.field(theoremBadges).verdicts.filter(Boolean).map(v=>v.state)},
  saveSource:()=>theoryFile(fileCopy(active)),
  exportPython,
  latex:()=>latexDocument(),
  pdf:async()=>new Blob([(await pdfBook(pdfModel(),async()=>{})).bytes],{type:'application/pdf'}),
  result:()=>running||queued?null:lastResult,
  packets:0
};
testEditor.initiallyCovered=testEditor.covered();
const onReveal=new MutationObserver(()=>{
  if(document.documentElement.hasAttribute('data-editor-loading'))return;
  onReveal.disconnect();
  testEditor.firstTitle=document.getElementById('title')?.value;
});
onReveal.observe(document.documentElement,{attributes:true,attributeFilter:['data-editor-loading']});
"""
        opening = 'const openingEditor=startLibraryEditor();'
        source = editor.read_text()
        assert source.count(opening) == 1, 'Missing hosted editor startup hook'
        editor.write_text(source.replace("return checkConfirmedPublication(model,options)", """
     if(window.testEditor?.failInherited && model.verification.imports.length)
       throw Error(window.testEditor.failInherited);
     return window.testEditor?.forceFresh?undefined:checkConfirmedPublication(model,options)""").replace(opening,hook+opening)
                          .replace(' worker=instance;',""" worker=instance;
 const post=instance.postMessage.bind(instance);
 instance.postMessage=(msg,...rest)=>{
   if(window.testEditor&&Array.isArray(msg?.lines))window.testEditor.packets++;
   return post(msg,...rest)
 };"""))
        proc=subprocess.Popen(['node',str(root/'tests/bridge.mjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
        try:
            app=qa.QApplication([])
            view=qa.QWebEngineView()
            profile=qa.QWebEngineProfile(app)
            blocker=qa.Offline(profile)
            profile.setUrlRequestInterceptor(blocker)
            page=Browser(profile,view)
            page.finished=False
            injector=QWebEngineScript()
            injector.setInjectionPoint(QWebEngineScript.DocumentCreation)
            injector.setWorldId(QWebEngineScript.MainWorld)
            injector.setSourceCode(bridge)
            page.scripts().insert(injector)
            view.setPage(page)
            view.resize(1440,920)
            view.show()
            view.loadFinished.connect(page.loaded)
            view.load(QUrl.fromLocalFile(str(site/'workspace.html')))
            # Includes separate Pyodide starts for the selected publication kernels.
            QTimer.singleShot(180000,lambda:page.finish(3))
            rc=app.exec()
            view.close()
            sys.exit(rc)
        finally:
            proc.stdin.close()
            proc.wait(timeout=3)
