#!/usr/bin/env python3
"""Run one standalone ADA editor with an opt-in, loopback-only Tectonic service.

Only compile documents you trust. A temporary working directory and Tectonic's
--untrusted mode limit what the engine does but do not provide an OS sandbox.
"""
import argparse
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import tempfile
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


HERE = Path(__file__).resolve().parent
EDITOR = HERE / "ADA_Editor_Notebook_Suggestions.html"
if not EDITOR.is_file():
    EDITOR = HERE.parent.parent / EDITOR.name
MAX_SOURCE = 4 * 1024 * 1024
MAX_PDF = 32 * 1024 * 1024
TIMEOUT = 60


def compiler_path(name):
    if name:
        return shutil.which(os.path.expanduser(name))
    bundled = Path.home() / ".cache/codex-runtimes/codex-primary-runtime/dependencies/native/tectonic/tectonic"
    return shutil.which("tectonic") or shutil.which(str(bundled))


def cached_bundle():
    """Find Tectonic's unpacked package cache, preferring one with Xy-pic."""
    roots = [Path.home() / "Library/Caches", Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache"))]
    choices = []
    for root in roots:
        for cache in ("TectonicProject.Tectonic", "tectonic"):
            for folder in (root / cache / "bundles/data").glob("*"):
                if re.fullmatch("[0-9a-f]{64}", folder.name) and (folder / "latex.ltx").is_file():
                    choices.append(folder)
    return max(choices, key=lambda p: ((p / "xy.sty").is_file(), p.stat().st_mtime), default=None)


def local_bundle(folder, staging):
    folder = folder.expanduser().resolve(strict=True)
    if not folder.is_dir():
        raise ValueError("--bundle requires a directory of Tectonic packages.")
    if (folder / "SHA256SUM").is_file():
        return folder
    # Tectonic indexes cached files under the digest of the full bundle.
    # Supply the missing descriptor in a private directory, leaving the
    # user's package cache untouched even when it is read-only.
    if not re.fullmatch("[0-9a-f]{64}", folder.name):
        raise ValueError("The bundle needs a SHA256SUM file or its original cache directory name.")
    for item in folder.iterdir():
        if item.is_file():
            (staging / item.name).symlink_to(item)
    (staging / "SHA256SUM").write_text(folder.name + "\n", encoding="ascii")
    return staging


def compile_pdf(command, source):
    with tempfile.TemporaryDirectory(prefix="ada-tex-") as tmp:
        work = Path(tmp)
        (work / "manuscript.tex").write_bytes(source)
        with tempfile.TemporaryFile() as log:
            try:
                run = subprocess.run([*command, "manuscript.tex"], cwd=work, stdin=subprocess.DEVNULL,
                                     stdout=log, stderr=subprocess.STDOUT, timeout=TIMEOUT)
            except subprocess.TimeoutExpired:
                return 408, f"Tectonic exceeded the {TIMEOUT}-second compilation limit."
            pdf = work / "manuscript.pdf"
            if run.returncode or not pdf.is_file() or pdf.is_symlink():
                log.seek(max(0, log.tell() - 4096))
                detail = log.read(4096).decode("utf-8", "replace").strip()
                return 422, detail or "Tectonic could not produce a PDF."
            if pdf.stat().st_size > MAX_PDF:
                return 413, "The compiled PDF exceeds 32 MiB."
            data = pdf.read_bytes()
            if not data.startswith(b"%PDF-"):
                return 422, "Tectonic did not produce a valid PDF."
            return 200, data


class NotebookServer(ThreadingHTTPServer):
    daemon_threads = False  # Finish active requests before cleaning up the package directory.

    def __init__(self, editor, command):
        self.token = secrets.token_urlsafe(32)
        tag = '<meta name="ada-local-tex" content="' + self.token + '">'
        self.page, count = re.subn(rb"(?i)<head\b[^>]*>", lambda m: m[0] + tag.encode(), editor, count=1)
        if not count:
            raise ValueError("The standalone editor is missing its HTML head.")
        self.command = command
        self.busy = threading.Lock()
        super().__init__(("127.0.0.1", 0), Handler)
        self.host = "127.0.0.1:" + str(self.server_port)
        self.origin = "http://" + self.host


class Handler(BaseHTTPRequestHandler):
    timeout = 10

    def log_message(self, *args):
        pass  # Do not log manuscript text, headers or URLs.

    def reply(self, status, data, mime="text/plain; charset=utf-8"):
        if isinstance(data, str):
            data = data.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'none'")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def permitted(self, post=False):
        if self.headers.get_all("Host") != [self.server.host]:
            return False
        if self.headers.get("Sec-Fetch-Site", "none") not in ("same-origin", "none"):
            return False
        if post or "Origin" in self.headers:
            if self.headers.get_all("Origin") != [self.server.origin]:
                return False
        if post:
            tokens = self.headers.get_all("X-ADA-TeX", [])
            return len(tokens) == 1 and secrets.compare_digest(tokens[0].encode(), self.server.token.encode())
        return True

    def do_GET(self):
        if not self.permitted():
            return self.reply(403, "Local requests only.")
        if self.path != "/":
            return self.reply(404, "Not found.")
        self.reply(200, self.server.page, "text/html; charset=utf-8")

    def do_POST(self):
        if not self.permitted(post=True):
            return self.reply(403, "Open the local editor in this browser and try again.")
        if self.path != "/compile":
            return self.reply(404, "Not found.")
        if (len(self.headers.get_all("Content-Type", [])) != 1 or
                self.headers.get_content_type() != "text/plain" or
                self.headers.get_content_charset("utf-8") != "utf-8"):
            return self.reply(415, "Send plain UTF-8 LaTeX.")
        sizes = self.headers.get_all("Content-Length", [])
        if ("Transfer-Encoding" in self.headers or len(sizes) != 1 or
                not re.fullmatch("[0-9]{1,10}", sizes[0])):
            return self.reply(400, "Expected a single Content-Length.")
        size = int(sizes[0])
        if size > MAX_SOURCE:
            return self.reply(413, "LaTeX source exceeds 4 MiB.")
        if not self.server.busy.acquire(blocking=False):
            return self.reply(429, "A document is already compiling. Try again shortly.")
        try:
            source = self.rfile.read(size)
            if len(source) != size or not source.decode("utf-8").strip():
                return self.reply(400, "Empty or incomplete LaTeX source.")
            status, data = compile_pdf(self.server.command, source)
        except UnicodeDecodeError:
            return self.reply(400, "Expected UTF-8 LaTeX.")
        except OSError as exc:
            return self.reply(500, "Local compilation failed. " + str(exc))
        finally:
            self.server.busy.release()
        self.reply(status, data, "application/pdf" if status == 200 else "text/plain; charset=utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--editor", type=Path, default=EDITOR, help="Standalone editor HTML file")
    parser.add_argument("--tectonic", help="Path to the Tectonic executable")
    parser.add_argument("--no-open", action="store_true", help="Print the local URL without opening a browser")
    packages = parser.add_mutually_exclusive_group()
    packages.add_argument("--bundle", type=Path, help="Directory of local Tectonic package files")
    packages.add_argument("--fetch-packages", action="store_true", help="Allow Tectonic to download missing packages")
    args = parser.parse_args()
    engine = compiler_path(args.tectonic)
    if not engine:
        parser.error("Tectonic was not found. Install it or specify --tectonic PATH.")
    try:
        editor = args.editor.expanduser().read_bytes()
        with tempfile.TemporaryDirectory(prefix="ada-bundle-") as tmp:
            command = [engine, "--untrusted", "--color", "never"]
            if not args.fetch_packages:
                command.append("--only-cached")
                folder = args.bundle or cached_bundle()
                if folder:
                    command.extend(["--bundle", str(local_bundle(folder, Path(tmp)))])
            if os.name == "posix":
                # Inherited by Tectonic. Also bound compiler logs and intermediate files.
                import resource
                _, hard = resource.getrlimit(resource.RLIMIT_FSIZE)
                cap = MAX_PDF if hard == resource.RLIM_INFINITY else min(MAX_PDF, hard)
                resource.setrlimit(resource.RLIMIT_FSIZE, (cap, hard))
            try:
                server = NotebookServer(editor, command)
            except OSError as exc:
                parser.error("Could not open a local port on 127.0.0.1. " + str(exc))
            with server:
                url = server.origin + "/"
                print("Open " + url + "\nCompile only trusted documents. Press Ctrl+C to stop.", flush=True)
                if not args.no_open:
                    webbrowser.open(url)
                server.serve_forever()
    except KeyboardInterrupt:
        return
    except (ValueError, OSError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
