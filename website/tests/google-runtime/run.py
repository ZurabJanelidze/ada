"""Run the packaged Pages Worker in workerd against a local issuer and disposable SQLite database."""
from pathlib import Path
from shutil import copyfile
from subprocess import run
from tempfile import TemporaryDirectory
import os, sys, zipfile

here = Path(__file__).resolve().parent
website = here.parents[1]
if len(sys.argv) != 2:
    raise SystemExit("Usage: python3 tests/google-runtime/run.py path-to-pages.zip")

# Use a date without redirect:error support to keep older Pages projects covered.
config = """
using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (name="disk", disk=(path="db-check", writable=true)),
    (name = "issuer", worker = (compatibilityDate = "2026-05-15", modules = [(name = "fixture.js", esModule = embed "fixture.js")])),
    (name = "library-test", worker = (
      modules = [(name = "verify.js", esModule = embed "verify.js"), (name = "worker.js", esModule = embed "current.js")],
      compatibilityDate = "2026-05-15",
      globalOutbound = "issuer",
      durableObjectNamespaces = [(className = "LocalDB", uniqueKey = "ada-smoke", enableSql = true)],
      durableObjectStorage = (localDisk = "disk"),
      bindings = [(name = "DB", durableObjectNamespace = "LocalDB"),(name = "schema", text = embed "schema.sql"), (name="checker", text=embed "checker.json")]
    ))
  ]
);
"""
with TemporaryDirectory(prefix="ada-google-") as tmp, zipfile.ZipFile(sys.argv[1]) as pages:
    d = Path(tmp)
    (d / "db-check").mkdir()
    copyfile(website / "worker/checker.json", d / "checker.json")
    (d / "current.js").write_bytes(pages.read("_worker.js"))
    (d / "schema.sql").write_text("\n".join(
        f.read_text() for f in sorted((website / "migrations").glob("*.sql"))
    ))
    (d / "test.capnp").write_text(config)
    for file in ("verify.js", "fixture.js"):
        copyfile(here / file, d / file)
    run([os.environ.get("WORKERD", "workerd"), "test", "test.capnp"], cwd=tmp, check=True)
