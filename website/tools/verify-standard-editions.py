"""Reproduce the standard-specialisation badge manifest from the checked v57 release.

Run python3 tools/verify-standard-editions.py [--compare /path/to/archived/zips]
from the Lab checkout. Only run this on the trusted offline publication bundle.
Neither the Worker nor deploy.sh runs this audit. The manifest records pairs of
source and download digests, with no author information or manuscript text.
"""
import argparse
import hashlib
import importlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

SITE = Path(__file__).resolve().parents[1]
MANIFEST = SITE / "worker" / "standard-editions.json"

# Use the publication serializer, including its closed replay grammar, to
# rebuild all the archives. Do not execute Python supplied by a downloaded ZIP.
BUILD = """
import {pythonArchive} from './worker/python.mjs';
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const [directory, cache] = process.argv.slice(1);
// Pin the exact 27 Dec 2026 release validated by standard-deploy.readBundle.
// Its proof reports retain their original checker ID across later UI updates.
const books = readdirSync(directory).filter(name => name.endsWith('.json')).sort()
  .map(name => JSON.parse(readFileSync(join(directory, name), 'utf8')));
const sha = value => createHash('sha256').update(value).digest('hex');
if (sha(JSON.stringify(books)) !== '05d3285d622d0c8868baa245d138b9f181029e0ea57df85f7a6b1a110af1c1af')
  throw Error('Unexpected historical publication bundle');
const index = new Map(books.map(b => [b.id, b]));
const checks = [];
for (const b of books) {
  const report = b.proofStats;
  if (report.sourceHash !== sha(b.raw) || report.kernel !== '57' ||
      report.complete !== true || report.confirmed !== report.theorems)
    throw Error('Incomplete v57 proof report');
  const editions = [...b.ancestors.map(id => index.get(id)), b];
  const zip = await pythonArchive(editions, b.python, false, '57');
  const name = b.title.replaceAll(' ', '_') + '.zip';
  writeFileSync(join(cache, name), Buffer.from(zip.parts.join(''), 'base64'), {flag:'wx'});
  checks.push([name, b.proofStats.sourceHash, zip.digest, zip.deductions]);
}
console.log(JSON.stringify(checks));
"""


def audit(path, deductions):
    """Check whole applications in all modules, even inside closed subarguments."""
    with zipfile.ZipFile(path) as archive:
        modules = [name[:-3] for name in archive.namelist()
                   if name.endswith(".py") and name != "ada.py"]
        kernel = json.loads((SITE / "worker/kernel-sources.json").read_text())["57"]
        if not modules or archive.testzip() or archive.read("ada.py") != kernel.encode():
            raise ValueError("Invalid v57 archive")
    sys.path.insert(0, str(path))
    import ada
    if ada.__version__ != "57" or Path(ada.__file__) != path / "ada.py":
        raise ValueError("Wrong replay kernel")
    instantiate = ada._instantiate_inference

    def classify(rule, inputs, fixed, *args, **kwargs):
        nonlocal calls, supplied
        result = instantiate(rule, inputs, fixed, *args, **kwargs)
        parameter = kwargs.get("parameter")
        tokens = [parameter] if parameter is not None else ada._inference_parameters(rule, fixed)
        if len(inputs) > len(tokens):
            raise ValueError("Unmatched application input")
        calls += 1
        for token, value in zip(tokens, inputs):
            if isinstance(value, str) and not value:  # v57 omitted pin
                continue
            scope = fixed & (set(ada.reservedTokens(rule)) |
                             set(ada.reservedTokens(ada._input_body(value))))
            if ada.specialisationKind(token, value, scope) != "standard":
                raise ValueError("Nonstandard specialisation")
            supplied += 1
        return result

    ada._instantiate_inference = classify
    for module in modules:
        calls = supplied = 0
        loaded = importlib.import_module(module)
        if Path(loaded.__file__) != path / (module + ".py"):
            raise ValueError("Unexpected replay module")
    # Each parent was also checked separately. Compare counts for the local
    # module only so the totals agree with the catalogue and do not double count.
    if calls != deductions:
        raise ValueError("Incomplete replay coverage")
    print(f"{path.stem}: {calls} applications, {supplied} standard inputs", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ready", type=Path, default=SITE.parent / "ADA_Standard_Update/ready")
    parser.add_argument("--compare", type=Path, help="Require identical previously exported ZIPs")
    options = parser.parse_args()
    manifest = {}
    with tempfile.TemporaryDirectory() as temp:
        checks = json.loads(subprocess.check_output(
            ["node", "--no-warnings", "--input-type=module", "-e", BUILD,
             options.ready.resolve(), temp], cwd=SITE))
        for name, source, digest, deductions in checks:
            path = Path(temp) / name
            data = path.read_bytes()
            if hashlib.sha256(data).hexdigest() != digest or source in manifest:
                raise ValueError("Inconsistent edition manifest")
            if options.compare and (options.compare / name).read_bytes() != data:
                raise ValueError(f"Changed archive for {name}")
            # Each edition has its own import namespace, including ada.py.
            subprocess.run([sys.executable, "-BI", Path(__file__).resolve(),
                            "--replay", path, str(deductions)], check=True)
            manifest[source] = digest
    if len(manifest) != 11:
        raise ValueError("Incomplete release")
    MANIFEST.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "--replay":
        audit(Path(sys.argv[2]), int(sys.argv[3]))
    else:
        main()
