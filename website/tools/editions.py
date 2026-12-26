"""One ordered list of the Library's bundled publications, shared by every build."""
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]
BOOKS = json.loads((ROOT / "src/editions.json").read_text(encoding="utf-8"))
SOURCES, DESCRIPTIONS, EDITIONS, RELEASES, ANCESTORS = {}, {}, {}, {}, {}
for entry in BOOKS:
    slug, title, version = (entry[k] for k in ("id","title","version"))
    parents = entry["parents"]
    if slug != title.lower() or slug in RELEASES or any(p not in RELEASES for p in parents):
        raise ValueError(f"Check edition name, ordering and dependencies for {slug}")
    stem = f"{title}_v{version}"
    source = ROOT / "src/releases" / (slug + ".ada")
    SOURCES[stem] = source
    DESCRIPTIONS[stem] = entry["description"]
    EDITIONS[title] = version
    RELEASES[slug] = (source, version, parents)
    ANCESTORS[slug] = list(dict.fromkeys(a for p in parents for a in [*ANCESTORS[p],p]))
