"""Apply a complete, consistent notation change to the exported catalogue."""
import argparse,base64,gzip,json,re,uuid,hashlib
from pathlib import Path
from notation import rewrite_line,rewrite_replay,vocabulary,aliases,symbols,relabel
ORDER='Principles Sets Relations Functions Posets Ordinals Ordinal_Arithmetic Cardinals Peano_Arithmetic Abstract_Ordinals Arguments_in_Saturated_ADA'.split()
def encode(data):
    return json.dumps(data,ensure_ascii=False,separators=(',',':'))
def load(path):
    raw=path.read_text()
    head=re.match(r'^(?:// @.+\n)+',raw)[0]
    fields={}
    for line in head.splitlines():
        key,value=line.split(' {',1)
        data=json.loads('{'+value)
        if 'gzip'in data:data=json.loads(gzip.decompress(base64.b64decode(data['gzip'])))
        fields[key.split()[1][1:]]=data
    return fields,raw[len(head):]
def compose(fields,body):
    result=[]
    for key,value in fields.items():
        if key=='imports':
            value={'gzip':base64.b64encode(gzip.compress(encode(value).encode(),mtime=0)).decode()}
        result.append('// @'+key+(' ' if key=='imports'else ' v1 ')+encode(value))
    return '\n'.join(result)+'\n'+body
def displays(data,mapping,title):
    file=Path(__file__).with_name('templates.json')
    templates=json.loads(file.read_text()) if file.is_file()else {}
    templates.update(templates.get('#'+title,{}))
    for entry in data.get('entries',[])+data.get('explanations',[]):
        old=entry['token']
        entry['token']=mapping.get(old,old)
        if 'tex' in entry and old in templates:
            entry['tex']='$'+templates[old]+'$'
        if entry.get('text'):entry['text']=rewrite_line('# '+entry['text'],mapping)[2:]
def plan(root):
    db=json.loads((root/'catalogue.json').read_text())
    for name,item in db.items():
        item['newId']=str(uuid.uuid5(uuid.NAMESPACE_URL,'https://ada-library.pages.dev/editions/notation-v60/'+item['oldSourceHash']))
    byId={b['id']:n for n,b in db.items()}
    for n,b in db.items():
        b['ancestors']=[db[byId[i]]['newId'] for i in b['ancestors']]
        b['parents']=[db[byId[i]]['newId'] for i in b['parents']]
    return db
def omit(fields,body,stamps):
    # Each omitted criterion in this catalogue has its own heading and
    # a one-paragraph proof. Do not cut across a comment, label or QED.
    if not stamps:return body
    rows=body.split('\n')
    skip=set()
    for stamp in stamps:
        hits=[i for i,l in enumerate(rows) if l.startswith('Theorem ') and
            re.match(r'^Theorem (?:\([^)]*\) )?'+re.escape(stamp)+r'(?=\.| )',l)]
        if len(hits)!=1:raise ValueError('No unique heading for '+stamp)
        i=hits[0]
        if 'iff' not in rows[i] or not rows[i+1].endswith('QED.'):
            raise ValueError('Check removal of '+stamp)
        skip.update([i+1,i+2])
    proofs=fields['proofs']
    if proofs.get('replayLines'):
        replay={}
        for number,recipe in proofs['replayLines'].items():
            base,dot,tail=number.partition('.')
            if int(base) in skip:continue
            replay[str(int(base)-sum(i<int(base) for i in skip))+dot+tail]=recipe
        if replay:proofs['replayLines']=replay
        else:proofs.pop('replayLines')
    return '\n'.join(relabel(l,stamps) for i,l in enumerate(rows,1) if i not in skip)

def prepare(root,folder,inputs=None,names=ORDER):
    db=plan(root)
    maps=vocabulary()
    folder.mkdir(parents=True,exist_ok=True)
    (root/'map').mkdir(exist_ok=True)
    (root/'target.json').write_text(encode(db))
    for title in names:
        fn=title+'.ada'
        src=inputs/fn if inputs and (inputs/fn).is_file() else root/'original'/fn
        fields,body=load(src)
        excluded=root/'removed'/(title+'.json')
        if excluded.is_file():body=omit(fields,body,json.loads(excluded.read_text()))
        mapping={}
        for item in fields.get('imports',[]):
            name=item['title'].replace(' ','_')
            parent=db[name]
            mapping.update(maps[name])
            other,source=load(folder/(name+'.ada'))
            item.update(alias=name,source=source,displays=other['displays'],publicationId=parent['newId'],
                parents=list(map(aliases,item.get('parents',[]))),filename=name+'_v'+str(int(parent['version'][1:])+1)+'.ada')
            if item.get('cover') is not None:
                item['cover']={k:v for k,v in other['cover'].items() if k!='title'}
            lines=other['proofs'].get('replayLines')
            if lines:item['replayLines']=lines
            else:item.pop('replayLines',None)
        mapping.update(maps[title])
        symbols(tuple(mapping.items()))
        assert len(set(mapping.values()))==len(mapping),title
        (root/'map'/(title+'.json')).write_text(encode(mapping))
        if 'replayLines' in fields['proofs']:
            fields['proofs']['replayLines']=rewrite_replay(fields['proofs']['replayLines'],mapping)
        displays(fields['displays'],mapping,title)
        body='\n'.join(rewrite_line(line,mapping)for line in body.split('\n'))
        revised=compose(fields,body)
        (folder/fn).write_text(revised)
        print(title,len(mapping),len(revised.encode()),flush=True)
if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('root',type=Path)
    a.add_argument('--inputs',type=Path)
    a.add_argument('--out',default='revised')
    a.add_argument('names',nargs='*')
    ns=a.parse_args()
    prepare(ns.root,ns.root/ns.out,ns.inputs,ns.names or ORDER)
