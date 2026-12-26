"""Run with python3 -B tests/test_notebook_server.py from ADA_Website."""
from http.client import HTTPConnection
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import notebook_server as local


class ServerTests(unittest.TestCase):
    def setUp(self):
        self.server = local.NotebookServer(b"<html><head></head><body>Editor</body></html>", [])
        self.addCleanup(self.server.server_close)
        thread = threading.Thread(target=self.server.serve_forever, args=(0.02,))
        thread.start()
        self.addCleanup(self.server.shutdown)
        status, headers, page = self.request("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn("frame-ancestors 'none'", headers["Content-Security-Policy"])
        self.assertEqual(headers["Cache-Control"], "no-store")
        token = re.search(rb'<meta name="ada-local-tex" content="([\w-]+)">', page)[1].decode()
        self.headers = {"X-ADA-TeX": token, "Origin": self.server.origin,
                        "Content-Type": "text/plain;charset=UTF-8"}

    def request(self, method, path, headers=None, body=None):
        connection = HTTPConnection(*self.server.server_address, timeout=65)
        try:
            connection.request(method, path, body, headers or {})
            response = connection.getresponse()
            self.assertIsNone(response.getheader("Access-Control-Allow-Origin"))
            return response.status, response.headers, response.read()
        finally:
            connection.close()

    @patch.object(local, "compile_pdf")
    def test_guards(self, compile_pdf):
        self.assertEqual(self.server.server_address[0], "127.0.0.1")
        self.assertEqual(self.request("GET", "/../editor.html")[0], 404)
        self.assertEqual(self.request("GET", "/", {"Host": "other.test"})[0], 403)
        self.assertEqual(self.request("OPTIONS", "/compile")[0], 501)
        for change, expected in [
            ({"Host": "other.test"}, 403),
            ({"Origin": "https://other.test"}, 403),
            ({"Sec-Fetch-Site": "cross-site"}, 403),
            ({"X-ADA-TeX": "invalid"}, 403),
            ({"Content-Type": "application/json"}, 415),
            ({"Content-Type": "text/plain;charset=latin1"}, 415),
            ({"Content-Length": str(local.MAX_SOURCE+1)}, 413),
            ({"Transfer-Encoding": "chunked"}, 400),
        ]:
            self.assertEqual(self.request("POST", "/compile", self.headers | change, b"test")[0], expected)
        for missing in ["Origin", "X-ADA-TeX"]:
            headers = self.headers.copy()
            del headers[missing]
            self.assertEqual(self.request("POST", "/compile", headers, b"test")[0], 403)
        self.assertEqual(self.request("POST", "/compile", self.headers, b"\xff")[0], 400)
        self.assertEqual(self.request("POST", "/elsewhere", self.headers, b"test")[0], 404)
        with self.server.busy:
            self.assertEqual(self.request("POST", "/compile", self.headers, b"test")[0], 429)
        compile_pdf.assert_not_called()

    @patch.object(subprocess, "run")
    def test_timeout_and_cleanup(self, run):
        run.side_effect = subprocess.TimeoutExpired("tectonic", local.TIMEOUT)
        status, _, _ = self.request("POST", "/compile", self.headers, b"test")
        self.assertEqual(status, 408)
        self.assertFalse(run.call_args.kwargs["cwd"].exists())

    def test_real_xy_when_cached(self):
        engine, folder = local.compiler_path(None), local.cached_bundle()
        if not engine or not folder or not (folder / "xy.sty").is_file():
            self.skipTest("Local Tectonic and cached Xy-pic required for the offline smoke test")
        with tempfile.TemporaryDirectory() as tmp:
            bundle = local.local_bundle(folder, Path(tmp))
            self.server.command = [engine, "--untrusted", "--only-cached", "--bundle", str(bundle)]
            src = rb"""\documentclass[11pt]{article}
\usepackage[all,cmtip]{xy}
\begin{document}
\[\xymatrix@C=3em{A\ar[r]^f\ar[d]_g & B\ar[d]^h\\C\ar[r]_k&D}\]
\end{document}"""
            status, headers, pdf = self.request("POST", "/compile", self.headers, src)
            self.assertEqual(status, 200, pdf[:500])
            self.assertEqual(headers["Content-Type"], "application/pdf")
            self.assertTrue(pdf.startswith(b"%PDF-") and b"%%EOF" in pdf[-512:])
            status, headers, error = self.request("POST", "/compile", self.headers, rb"\UNDEFINED")
            self.assertEqual(status, 422)
            self.assertEqual(headers.get_content_type(), "text/plain")
            self.assertLessEqual(len(error), 4100)


if __name__ == "__main__":
    unittest.main()
