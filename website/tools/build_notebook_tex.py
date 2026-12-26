"""Build the static notebook TeX distribution using only pinned upstream archives.

Run python3 tools/build_notebook_tex.py --archives /tmp/ada-tex-sources --fetch
to populate a cache and rebuild. Omit --fetch for a completely offline rebuild.
Use --check to verify a checkout without fetching anything. TeX Live's current
mirror rotates releases. If a checksum changes, use the matching cached release
or review the new release and update the pin before rebuilding.
"""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import tarfile
from urllib.request import urlopen
import zipfile


DEST = Path(__file__).resolve().parents[1] / "public/assets/notebook-tex/v1"
VERSION = "0.1.7"
ENGINE = f"glyphtex-engine-{VERSION}.tgz"
TEXLIVE = "https://mirrors.ctan.org/systems/texlive/tlnet/archive/"
URLS = {
    ENGINE: f"https://registry.npmjs.org/glyphtex-engine/-/{ENGINE}",
    "LPPL.txt": "https://www.latex-project.org/lppl/lppl-1-3c.txt",
    "tectonic-license.txt": "https://raw.githubusercontent.com/tectonic-typesetting/tectonic/master/LICENSE",
    "fontawesome-free-5.15.4.tgz": "https://registry.npmjs.org/@fortawesome/fontawesome-free/-/fontawesome-free-5.15.4.tgz",
}
PINS = {
    ENGINE: "4d98112612148d0614e60b0727cd3296692befaadc2441b8b2ed615d568b3f1d",
    "xypic.tar.xz": "65091532c1a60d8acc97b00b6215c3e7c01993e9ba741f467f64b24dcc528cad",
    "xypic.doc.tar.xz": "d283723e1af2f4754417529a726f9f2ffb36bc0d7fb167e5b3569895ef624927",
    "tikz-cd.tar.xz": "e225b02dcc2a334508529e27a7d7b3f283939b57507019ab6bcf99ff453ac2cb",
    "tikz-cd.doc.tar.xz": "b723efcdb7a584f5056c93f851f47eddb89bfb5001c81c3273e63ed8036bbe73",
    "iftex.tar.xz": "9923f392cf56be9619a9291c93da128caa6f509f74a3f4b44d8eaf69463c4ffe",
    "LPPL.txt": "c1ae6e179a6d28bbd5c483fbacc744acc75e922d598281dc3390aab26126e163",
    "tectonic-license.txt": "814a258f76e420b25cb3c07172eb2b3956f34cefbf0a650413b78e65c425f306",
    "fontawesome-free-5.15.4.tgz": "6d890608585d48f50f6434a90ed3f581e76d360edb26800dba2f782ef3e77e11",
    "lm.doc.tar.xz": "23a71d500b3d8e1fc8bb9b2a6ffc2c8c48a66dfd99fffe18a42616afc6ee175b",
    "amsfonts.doc.tar.xz": "951d028c383fc255043727ff2571410959642dbefbc3fa4a61c42bd2af604cea",
}
MODULES = ("index.js", "engine.js", "imports.js", "tar.js", "packs.js")
REQUIRED = {"latex.fmt", "article.cls", "book.cls", "fontspec.sty", "lmroman10-regular.otf",
            "xy.sty", "xy.tex", "xymatrix.tex", "xyatip10.tfm", "xyatip10.pfb", "ifpdf.sty",
            "tikz.sty", "tikz-cd.sty", "tikzlibrarycd.code.tex"}
NOTICE = """[ADA] online notebook typesetting

The JavaScript bindings and Tectonic WebAssembly binary come from
glyphtex-engine 0.1.7 (MIT license below). The modules omit source map links.
https://github.com/kanakkholwal/glyphtex
https://github.com/tectonic-typesetting/tectonic

The core bundle and 19 extra packs contain TeX packages and fonts, each
under its own license. Their embedded notices are preserved. See also
https://tug.org/texlive/copying.html and the package lists in sources.zip.

Additional packages from TeX Live
* Xy-pic, copyright 1991-2011 Kristoffer H. Rose and contributors.
  GNU GPL version 2 or later. See GPL-2.0.txt and FONTCOPYING.txt.
  Xy-pic and its fonts are supplied WITHOUT WARRANTY OF ANY KIND.
* tikz-cd, copyright 2011-2021 Augusto Stoffel, LPPL 1.3 or later.
* ifpdf.sty, LaTeX3 Project (iftex), LPPL 1.3c or later. See LPPL.txt.

The adjacent sources.zip includes Xy-pic source, font source, installation
instructions, tikz-cd source and the unmodified extra TeX Live packages.

"""


def read_sources(directory, fetch):
    archives = {}
    for name, digest in PINS.items():
        path = directory / name
        if fetch and not path.exists():
            with urlopen(URLS.get(name, TEXLIVE + name), timeout=120) as response:
                data = response.read()
        else:
            data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f"Incorrect SHA-256 for {name}")
        if not path.exists():
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(data)
        archives[name] = data
    return archives


def unpack(data):
    with tarfile.open(fileobj=io.BytesIO(data)) as archive:
        return {item.name: archive.extractfile(item).read() for item in archive if item.isfile()}


def compressed(data):
    stream = io.BytesIO()
    with gzip.GzipFile(fileobj=stream, mode="wb", mtime=0) as gz:
        gz.write(data)
    return stream.getvalue()


def packages_tar(files):
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode="w", format=tarfile.USTAR_FORMAT) as archive:
        for name, data in sorted(files.items()):
            item = tarfile.TarInfo(name)
            item.size = len(data)
            archive.addfile(item, io.BytesIO(data))
    return compressed(stream.getvalue())


def build(archives):
    npm = unpack(archives[ENGINE])
    assets = {name: npm["package/dist/" + name].split(b"//# sourceMappingURL=")[0]
              for name in MODULES}
    assets["compiler.bin"] = compressed(npm["package/wasm/tectonic_wasm.wasm"])
    assets["core.bin"] = npm["package/wasm/tectonic-bundle.tar.gz"]
    core = unpack(assets["core.bin"])
    extra = {}
    packs = json.loads(npm["package/wasm/packs/packs-index.json"])["packs"]
    if len(packs) != 19:
        raise ValueError("Unexpected GlyphTeX pack count")
    inputs = [npm[f"package/wasm/packs/pack-{item['id']}.tar.gz"] for item in packs]
    inputs.extend(archives[name + ".tar.xz"] for name in ("xypic", "tikz-cd", "iftex"))
    for data in inputs:
        for path, contents in unpack(data).items():
            name = Path(path).name
            if path.startswith("tlpkg/") or ("/iftex/" in path and name != "ifpdf.sty"):
                continue
            if name in core or name in extra:
                raise ValueError(f"Duplicate TeX file {name}")
            extra[name] = contents
    missing = REQUIRED - core.keys() - extra.keys()
    if missing:
        raise ValueError(f"Missing TeX files {sorted(missing)}")
    assets["packages.bin"] = packages_tar(extra)
    xy = unpack(archives["xypic.doc.tar.xz"])
    assets["GPL-2.0.txt"] = xy["doc/generic/xypic/COPYING"]
    assets["FONTCOPYING.txt"] = xy["doc/generic/xypic/FONTCOPYING"]
    assets["LPPL.txt"] = archives["LPPL.txt"]
    assets["NOTICE.txt"] = b"\n\n".join((
        NOTICE.encode() + npm["package/LICENSE"],
        archives["tectonic-license.txt"],
        b"Latin Modern, copyright 2003-2021 B. Jackowski and J.M. Nowacki.",
        unpack(archives["lm.doc.tar.xz"])["doc/fonts/lm/GUST-FONT-LICENSE.TXT"],
        unpack(archives["fontawesome-free-5.15.4.tgz"])["package/LICENSE.txt"],
        unpack(archives["amsfonts.doc.tar.xz"])["doc/fonts/amsfonts/OFL.txt"],
    ))
    sources = {path: data for path, data in xy.items() if not path.endswith((".pdf", ".png"))}
    for name in ("xypic.tar.xz", "iftex.tar.xz", "tikz-cd.tar.xz", "tikz-cd.doc.tar.xz", "LPPL.txt"):
        sources[name] = archives[name]
    for name in ("bundle-manifest.json", "packs.config.json", "wasm/packs/packs-index.json"):
        sources[name] = npm["package/" + name]
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, mode="w") as archive:
        for path, data in sorted(sources.items()):
            archive.writestr(zipfile.ZipInfo(path), data)
    assets["sources.zip"] = stream.getvalue()
    return assets


def manifest(assets):
    files = {name: {"size": len(data), "sha256": hashlib.sha256(data).hexdigest()}
             for name, data in assets.items()}
    return json.dumps({"version": VERSION, "files": files}, indent=2, sort_keys=True) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DEST)
    parser.add_argument("--archives", type=Path)
    parser.add_argument("--fetch", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    index = args.output / "manifest.json"
    if args.check:
        names = (*MODULES, "compiler.bin", "core.bin", "packages.bin", "NOTICE.txt",
                 "GPL-2.0.txt", "FONTCOPYING.txt", "LPPL.txt", "sources.zip")
        assets = {name: (args.output / name).read_bytes() for name in names}
        if manifest(assets) != index.read_text():
            raise ValueError("Notebook TeX assets do not match manifest.json")
    else:
        if args.archives is None:
            parser.error("Supply --archives DIRECTORY or use --check")
        assets = build(read_sources(args.archives, args.fetch))
        args.output.mkdir(exist_ok=True, parents=True)
        for name, data in assets.items():
            (args.output / name).write_bytes(data)
        index.write_text(manifest(assets))
    print(f"Verified {len(assets)} assets in {args.output}")


if __name__ == "__main__":
    main()
