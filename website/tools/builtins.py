"""Index the released .ada snapshots for the Worker. Never index a local draft."""
from pathlib import Path
import json
import argparse
from editions import RELEASES

root=Path(__file__).resolve().parents[1]
dest=root/'worker/builtins.json'
def build():
    js=(root/'public/data/catalogue.js').read_text(encoding='utf-8')
    records=json.JSONDecoder().raw_decode(js.split('window.THEORIES=',1)[1].lstrip())[0]
    assert [t['slug'] for t in records]==list(RELEASES)
    result=[]
    for t in records:
        result.append(dict(id=t['slug'],title=t['title'],author=t['author'],version=t['v'],
          summary=t['abstract'],parents=t['parentIds'],path='/downloads/'+t['file']+'.ada',
          builtin=True,publishedAt=None))
    for item in result:
        assert (root/'public'/item['path'][1:]).is_file(), item['path']
        assert all(i in {r['id'] for r in result} for i in item['parents'])
    return json.dumps(result,indent=2,ensure_ascii=False)+'\n'

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true')
    check=parser.parse_args().check
    out=build()
    if check:
        if dest.read_text(encoding='utf-8')!=out: raise SystemExit('Rebuild worker/builtins.json with tools/builtins.py')
    else: dest.write_text(out,encoding='utf-8')
