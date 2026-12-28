#!/usr/bin/env python3
"""Offscreen preview of a local page in a clean Chromium profile.

Use /opt/anaconda3/bin/python -B tools/preview_test.py with a page path or
file URL, output PNG, and optional WIDTH HEIGHT JS_FILE. Quote URLs with
queries or hashes. JS_FILE contains an async function body and can call
await wait(ms), await until(predicate, timeout=15000), and return a JSON value.
The result is printed to stdout. Browser diagnostics go to stderr.
"""
import argparse
import json
import os
from pathlib import Path
import sys
from urllib.parse import unquote, urlsplit

os.environ["QT_QPA_PLATFORM"] = "offscreen"
os.environ["QT_SCALE_FACTOR"] = "1"
os.environ["QTWEBENGINE_CHROMIUM_FLAGS"] = (
    "--disable-gpu --disable-crash-reporter --single-process --no-zygote "
    "--disable-dev-shm-usage --disable-breakpad --disable-background-networking "
    "--disable-component-update --disable-sync --no-first-run --log-level=3"
)
from PySide6.QtCore import QTimer, QUrl
from PySide6.QtWidgets import QApplication
from PySide6.QtWebEngineCore import (
    QWebEnginePage, QWebEngineProfile, QWebEngineUrlRequestInterceptor,
)
from PySide6.QtWebEngineWidgets import QWebEngineView


def diagnostics(*args):
    print(*args, file=sys.stderr, flush=True)


class Offline(QWebEngineUrlRequestInterceptor):
    def interceptRequest(self, info):
        url = info.requestUrl()
        if url.scheme() not in ("data", "blob", "about", "file", "qrc"):
            diagnostics("Blocked remote resource", url.toString()[:200])
            info.block(True)


class Preview(QWebEnginePage):
    def javaScriptConsoleMessage(self, level, msg, line, source):
        if msg == "__ada_preview_ready__":
            QTimer.singleShot(180, self.read_result)
        else:
            diagnostics(f"{source[:130]}:{line}", msg[:1500])
            if "Uncaught SyntaxError" in msg:
                QTimer.singleShot(180, lambda: self.finish(1))

    def read_result(self):
        self.runJavaScript("window.__ada_preview_result__", self.done)

    def done(self, payload):
        if not isinstance(payload, str):
            self.finish(1)
            return
        result = json.loads(payload)
        print(json.dumps(result.get("error", result.get("value")), ensure_ascii=False), flush=True)
        self.finish(int("error" in result))

    def finish(self, status):
        if self.finished:
            return
        self.finished = True
        image = view.grab()
        if image.width() != args.width or image.height() != args.height:
            image = image.scaled(args.width, args.height)
        if not image.save(str(args.png), "PNG"):
            diagnostics("Could not write", args.png)
            status = 2
        app.exit(status)

    def loaded(self, ok):
        if not ok:
            diagnostics("Failed to load", self.url().toString())
            self.finish(2)
            return
        if self.started:
            # A test triggered a full-page navigation.
            self.runJavaScript(script.replace("/* BODY */", summary))
            return
        self.started = True
        self.runJavaScript(script.replace("/* BODY */", body))


summary = """
return {title:document.title,url:location.href,width:innerWidth,height:innerHeight,
        documentWidth:document.documentElement.scrollWidth,
        documentHeight:document.documentElement.scrollHeight};
"""
script = """
(async () => {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const until = async (predicate, timeout=15000) => {
    const start = Date.now();
    while (!await predicate()) {
      if (Date.now()-start > timeout) throw Error('Timed out waiting for '+predicate);
      await wait(40);
    }
  };
  try {
    await document.fonts.ready;
    await wait(180);
    const value = await (async () => {
      /* BODY */
    })();
    await document.fonts.ready;
    window.__ada_preview_result__ = JSON.stringify({value:value??null});
  } catch (e) {
    console.error(String(e),e.stack);
    window.__ada_preview_result__ = JSON.stringify({error:{message:String(e),stack:e.stack}});
  }
  console.log('__ada_preview_ready__');
})();
"""

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("page")
    parser.add_argument("png", type=Path)
    parser.add_argument("width", type=int, nargs="?", default=1440)
    parser.add_argument("height", type=int, nargs="?", default=900)
    parser.add_argument("js", type=Path, nargs="?")
    args = parser.parse_args()
    parts = urlsplit(args.page)
    if parts.scheme not in ("", "file") or parts.netloc not in ("", "localhost"):
        parser.error("This runner takes a local file path or file:// URL only.")
    path = Path(unquote(parts.path)).resolve()
    if path.is_dir():
        path = path / "index.html"
    if not path.is_file():
        parser.error(f"Missing page {path}")
    url = QUrl.fromLocalFile(str(path))
    url.setQuery(parts.query)
    url.setFragment(parts.fragment)
    body = args.js.read_text() if args.js else summary
    args.png.parent.mkdir(parents=True, exist_ok=True)
    app = QApplication([])
    view = QWebEngineView()
    profile = QWebEngineProfile(app)
    blocker = Offline(profile)
    profile.setUrlRequestInterceptor(blocker)
    page = Preview(profile, view)
    page.finished = page.started = False
    view.setPage(page)
    view.resize(args.width, args.height)
    view.show()
    view.loadFinished.connect(page.loaded)
    view.load(url)
    # Offline publication uses its own long-running, cancellable checker.
    # Other preview tests retain their ordinary wall-clock guard.
    startup_ms = os.getenv("ADA_PREVIEW_STARTUP_MS")
    if startup_ms:
        page.renderProcessTerminated.connect(lambda *_: page.finish(1))
        QTimer.singleShot(int(startup_ms), lambda: None if page.started else page.finish(3))
    else:
        QTimer.singleShot(int(os.getenv("TIMEOUT", "60000")), lambda: page.finish(3))
    status = app.exec()
    view.close()
    view.deleteLater()
    from PySide6.QtCore import QCoreApplication, QEvent
    QCoreApplication.sendPostedEvents(None, QEvent.DeferredDelete)
    sys.exit(status)
