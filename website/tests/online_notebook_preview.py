#!/usr/bin/env python3
"""Run an editor preview test against the hosted files on an isolated HTTP origin.

Usage from ADA_Website:
  /opt/anaconda3/bin/python -B tests/online_notebook_preview.py \
    tests/editor-notebook-comments.js /tmp/notebook.png [WIDTH HEIGHT]

The TIMEOUT environment variable sets the browser deadline in milliseconds.
"""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import sys
from threading import Thread

SITE = Path(__file__).resolve().parents[1]
PUBLIC = SITE / "public"
sys.path.insert(0, str(SITE / "tools"))
import preview_test as preview
from PySide6.QtCore import QCoreApplication, QEvent


class StaticFiles(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".bin": "application/octet-stream", ".wasm": "application/wasm"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC), **kwargs)

    def send_head(self):
        if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
            return self.send_error(403)
        if not Path(self.translate_path(self.path)).resolve().is_relative_to(PUBLIC):
            return self.send_error(403)
        return super().send_head()

    def list_directory(self, path):
        return self.send_error(404)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy",
                         "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'")
        super().end_headers()

    def log_message(self, *args):
        pass


class LocalOnly(preview.QWebEngineUrlRequestInterceptor):
    def __init__(self, profile, port):
        super().__init__(profile)
        self.port = port

    def interceptRequest(self, info):
        url = info.requestUrl()
        if url.scheme() in ("data", "blob", "about", "qrc"):
            return
        if url.scheme() == "http" and url.host() == "127.0.0.1" and url.port() == self.port:
            return
        info.block(True)
        preview.diagnostics("Blocked non-preview request", url.scheme(), url.host())


def run(args, port):
    # Reuse the normal preview page, async test wrapper and screenshot handling.
    preview.args = args
    # On a Mac with the display asleep, Qt can leave the offscreen compositor
    # suspended. Give browser tests a clock only if frame delivery has stopped.
    preview.body = """
    let frameDelivered=false;
    requestAnimationFrame(()=>frameDelivered=true);
    await wait(200);
    if(!frameDelivered){
      console.log('No display clock. Using offscreen frame timers.');
      window.requestAnimationFrame=fn=>setTimeout(()=>fn(performance.now()),16);
      window.cancelAnimationFrame=clearTimeout;
      // Image.decode also waits for the compositor. Wait for the real image.
      HTMLImageElement.prototype.decode=async function(){
        if(!this.complete)await new Promise((ok,fail)=>{
          this.addEventListener('load',ok,{once:true});
          this.addEventListener('error',fail,{once:true})
        });
        if(!this.naturalWidth)throw Error('Failed to load the preview image')
      };
    }
    """ + args.js.read_text(encoding="utf-8")
    args.png.parent.mkdir(parents=True, exist_ok=True)
    preview.app = app = preview.QApplication([])
    preview.view = view = preview.QWebEngineView()
    profile = preview.QWebEngineProfile(app)
    blocker = LocalOnly(profile, port)
    profile.setUrlRequestInterceptor(blocker)
    page = preview.Preview(profile, view)
    page.finished = page.started = False
    view.setPage(page)
    view.resize(args.width, args.height)
    view.show()
    view.loadFinished.connect(page.loaded)
    view.load(preview.QUrl(f"http://127.0.0.1:{port}/editor/index.html"))
    preview.QTimer.singleShot(int(os.getenv("TIMEOUT", "120000")), lambda: page.finish(3))
    status = app.exec()
    view.close()
    view.deleteLater()
    QCoreApplication.sendPostedEvents(None, QEvent.DeferredDelete)
    return status


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("js", type=Path)
    parser.add_argument("png", type=Path)
    parser.add_argument("width", type=int, nargs="?", default=1280)
    parser.add_argument("height", type=int, nargs="?", default=900)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", 0), StaticFiles) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            return run(args, server.server_port)
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    sys.exit(main())
