"""Typeset Mathematical Theory Lab [ADA] releases from the pristine editor exports in src/releases.

Run python3 tools/publications.py with Tectonic, Georgia, Poppler and pypdf.
For offline compilation add --bundle /path/to/cached/tex/bundle.
"""
import argparse
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from string import Template

SITE = Path(__file__).resolve().parents[1]
TEMPLATE = SITE / "src" / "template"
from editions import EDITIONS


def export_preamble(preamble):
    # Keep the original edition-specific math, diagram and proof macros.
    preamble = preamble[preamble.index(r"\usepackage"):]
    for start, end in [(r"\newcommand{\adacoverfont}", "% A chapter in the back matter"),
                       ("% Keep short front matter", r"\makeatother")]:
        a = preamble.index(start)
        b = preamble.index(end, a)
        preamble = preamble[:a] + preamble[b:]
    preamble = preamble.replace("top=29mm,bottom=27mm", "top=31mm,bottom=25mm")
    preamble = preamble.replace("headheight=18pt", "headheight=27pt")
    preamble = preamble.replace(r"\usepackage[monochrome]{xcolor}", r"\usepackage{xcolor}")
    return preamble + (TEMPLATE / "wordlinks.tex").read_text(encoding="utf-8")


def assemble(folder, title, version):
    manuscript = (SITE / "src" / "releases" / (title.lower() + ".tex")).read_text(encoding="utf-8")
    preamble, metadata = manuscript.split(r"\title{", 1)
    metadata, body = metadata.split(r"\mainmatter", 1)
    body = r"\mainmatter" + body.split(r"\end{document}", 1)[0]
    body = body.replace("[ADA]", r"\ADA{}")
    bodyfile = title.lower() + "-body.tex"
    theory = int(re.search(r"\\setcounter\{chapter\}\{(\d+)\}", body)[1]) + 1
    if not metadata.startswith(title + "}") or r"\chapter{" + title + "}" not in body:
        raise ValueError(f"Unexpected release title for {title}")
    abstract = metadata.partition(r"\begin{abstract}")[2].partition(r"\end{abstract}")[0].strip()
    frontmatter = ""
    msc = re.search(r"^\\adamsc\{.*\}$", metadata, re.MULTILINE)
    if msc:
        frontmatter += "\n" + msc[0]
    credits = re.search(r"\\begin\{adaacknowledgements\}.*?\\end\{adaacknowledgements\}", metadata, re.DOTALL)
    intro = body.split(r"\chapter{", 1)[0].count(r"\addcontentsline{toc}{chapter}")
    contents = ""
    if intro:
        contents += r"\renewcommand{\ADAintrochapters}{" + str(intro) + "}\n"
    if body.count(r"\section{") > 14:
        contents += r"\renewcommand{\ADAcontentsleading}{15}" + "\n"
    values = dict(
        title=title, version=version, theory=theory, bodyfile=bodyfile,
        documentclass=re.search(r"\\documentclass[^\n]+", preamble)[0],
        author=re.search(r"\\author\{([^}]+)\}", metadata)[1],
        date=re.search(r"\\date\{([^}]+)\}", metadata)[1],
        affiliations=metadata.split(r"\adaaddress{")[1].split(r"\begin{document}")[0].strip()[:-1],
        contents=contents, abstract=abstract.replace("[ADA]", r"\ADA{}"),
        frontmatter=frontmatter.replace("[ADA]", r"\ADA{}"),
        acknowledgements=credits[0].replace("[ADA]", r"\ADA{}") if credits else "",
    )
    for file in ("main.tex", "README.txt"):
        text = Template((TEMPLATE / (file + ".in")).read_text(encoding="utf-8"))
        (folder / file).write_text(text.substitute(values), encoding="utf-8")
    (folder / bodyfile).write_text(body, encoding="utf-8")
    (folder / "ada-export.tex").write_text(export_preamble(preamble), encoding="utf-8")
    shutil.copyfile(TEMPLATE / "ada-library.sty", folder / "ada-library.sty")
    shutil.copyfile(SITE / "public" / "assets" / "ada-logo.png", folder / "ada-logo.png")


def verify(pdf, title, version, folder):
    from pypdf import PdfReader

    reader = PdfReader(pdf, strict=True)
    if reader.metadata.title != title or not reader.metadata.subject.endswith(f"version {version}"):
        raise ValueError(f"Invalid title or version in {pdf}")
    fonts = subprocess.check_output(["pdffonts", str(pdf)], text=True).splitlines()[2:]
    if (not any("+Georgia " in line for line in fonts)
            or any(line.split()[-5] != "yes" for line in fonts)):
        raise ValueError(f"Missing Georgia or unembedded fonts in {pdf}")

    destinations = reader.named_destinations
    if "page.ii" in destinations or reader.get_destination_page_number(destinations["page.1"]) != 1:
        raise ValueError(f"Cover must fit on one page in {pdf}")
    body = (folder / (title.lower() + "-body.tex")).read_text(encoding="utf-8")
    # Each included chapter and section links both its title and its page number.
    rows = body.count(r"\section{") + body.count(r"\chapter{") - 1
    rows += body.count(r"\addcontentsline{toc}{chapter}")
    total = 0
    for i, page in enumerate(reader.pages):
        links = []
        for annotation in page.get("/Annots", []):
            ann = annotation.get_object()
            if ann.get("/Subtype") != "/Link":
                continue
            target = ann.get("/Dest") or ann.get("/A", {}).get("/D")
            if isinstance(target, str) and target not in destinations:
                raise ValueError(f"Unresolved link {target} on page {i+1} of {pdf}")
            links.append(target)
        if links.count("page.i") != 1 or (i == 0 and len(links) != 2 * rows + 1):
            raise ValueError(f"Check contents and running links on page {i+1} of {pdf}")
        total += len(links)
    print(f"{pdf.stem} • {len(reader.pages)} pages, {total} links", flush=True)


def publication(folder, title, version, compiler, check):
    folder.mkdir()
    assemble(folder, title, version)
    sources = {f.name: f.read_bytes() for f in sorted(folder.iterdir())}
    output = SITE / "public" / "downloads" if check else folder.parent
    stem = f"{title}_v{version}"
    pdf, archive = (output / (stem + ext) for ext in (".pdf", ".zip"))
    if not check:
        with zipfile.ZipFile(archive, "w") as z:
            for name, data in sources.items():
                z.writestr(zipfile.ZipInfo(name), data, compress_type=zipfile.ZIP_DEFLATED)
        subprocess.run([*compiler, "main.tex"], cwd=folder, check=True)
        log = (folder / "main.log").read_text(encoding="utf-8", errors="replace")
        issue = re.search(r"^.*(?:Overfull|Missing character|undefined references|multiply defined).*$",
                          log, flags=re.MULTILINE)
        if issue:
            raise ValueError(f"{title} typesetting failed. {issue[0]}")
        (folder / "main.pdf").replace(pdf)

    with zipfile.ZipFile(archive) as z:
        if {name: z.read(name) for name in z.namelist()} != sources:
            raise ValueError(f"Source ZIP differs from current inputs for {title}")
    verify(pdf, title, version, folder)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify existing PDFs and ZIPs only")
    parser.add_argument("--bundle", type=Path, help="cached Tectonic bundle for offline builds")
    parser.add_argument("--tectonic", default="tectonic", help="Tectonic executable")
    args = parser.parse_args()
    compiler = [args.tectonic, "--untrusted", "--keep-logs"]
    if args.bundle:
        compiler.extend(["--bundle", str(args.bundle.resolve()), "--only-cached"])
    # Stage the whole batch so a failed compile cannot replace a working edition.
    with tempfile.TemporaryDirectory(dir=SITE) as tmp:
        staging = Path(tmp)
        for title, version in EDITIONS.items():
            publication(staging / title, title, version, compiler, args.check)
        if not args.check:
            for file in staging.iterdir():
                if file.is_file():
                    file.replace(SITE / "public" / "downloads" / file.name)


if __name__ == "__main__":
    main()
