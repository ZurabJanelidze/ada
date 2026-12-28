// This module handles the quotient graph and publication histories. The
// parser owns the physical addresses and the text of the resulting books.
export function partition(graph,request,validateCover) {
  const {parts,assignments}=request||{};
  const results=graph.nodes.filter(node=>node.kind==='result');
  if(!Array.isArray(parts)||parts.length<2||parts.length>results.length||
     !assignments||typeof assignments!=='object'||Array.isArray(assignments)||
     Object.keys(assignments).length!==results.length)
    throw Error('Assign every result to one of at least two nonempty parts.');
  const groups=new Map(),titles=new Set();
  for(const part of parts){
    if(typeof part?.id!=='string'||!/^p[1-9]\d{0,8}$/.test(part.id)||groups.has(part.id))
      throw Error('The parts must have distinct identifiers.');
    const item={id:part.id};
    for(const key of ['title','abstract','msc']){
      const value=part[key];
      if(typeof value!=='string'||!value.trim())
        throw Error('Enter a title, abstract and Mathematics Subject Classification for every part.');
      item[key]=value.replace(/\r\n?/g,'\n').trim();
    }
    const {title,abstract,msc}=item;
    validateCover({title,abstract,msc});
    const name=title.normalize('NFC').toLowerCase().replace(/\s+/g,' ');
    if(titles.has(name))throw Error('Give each part a distinct title.');
    titles.add(name);
    groups.set(item.id,{...item,count:0,parents:new Set()});
  }
  const byResult=new Map();
  for(const {id} of results){
    const group=Object.hasOwn(assignments,id)&&groups.get(assignments[id]);
    if(!group)throw Error('Assign every result to a part before continuing.');
    byResult.set(id,group);
    group.count++;
  }
  for(const group of groups.values())if(!group.count)throw Error(group.title+' is empty.');
  for(const edge of graph.edges){
    const a=byResult.get(edge.from),b=byResult.get(edge.to);
    if(!a||!b)throw Error('There is an unresolved dependency. Reload the graph.');
    if(a!==b)b.parents.add(a.id);
  }
  // Test the underlying undirected tree, retaining the orientation of
  // every dependency. A pair of opposite arrows also closes a cycle.
  const components=new Map();
  function root(key){
    let at=key;
    while(components.has(at))at=components.get(at);
    return at;
  }
  for(const group of groups.values())for(const parent of group.parents){
    const a=root(parent),b=root(group.id);
    if(a===b)throw Error('The dependencies between parts form a cycle. Rearrange the results to make a tree.');
    components.set(b,a);
  }
  if(components.size!==groups.size-1)throw Error('The parts are disconnected. Join them into one dependency tree.');
  const ordered=[],seen=new Set();
  function emit(id){
    if(seen.has(id))return;
    const group=groups.get(id);
    group.parents.forEach(emit);
    seen.add(id);
    ordered.push({...group,parents:[...group.parents]});
  }
  for(const id of groups.keys())emit(id);
  return {ordered,plan:{
    parts:[...groups.values()].map(({id,title,abstract,msc})=>({id,title,abstract,msc})),
    assignments:Object.fromEntries([...byResult].map(([id,g])=>[id,g.id]))
  }};
}

// Take the transitive closure in both directions. A current descendant may
// pin an earlier edition of an intermediate theory. Reissue those pins in
// version order, before that theory's current edition so it stays current.
export function revisionOrder(rows,sourceId){
  const byId=new Map(rows.map(r=>[r.id,r])),needed=new Set();
  function include(row){
    if(!row||row.id===sourceId||needed.has(row))return;
    needed.add(row);
    for(const id of row.ancestors)include(byId.get(id));
  }
  for(const row of rows)if(row.latest===row.id)include(row);
  const ordered=[],pending=new Set(needed);
  const next=new Map();
  while(pending.size){
    const before=pending.size;
    for(const row of pending){
      const current=byId.get(row.latest);
      if(!current||current.id===sourceId)
        throw Error(row.title+' v'+row.edition+' is pinned through an older branch. Update that inheritance before splitting.');
      if(row.ancestors.some(id=>pending.has(byId.get(id)))||
         [...pending].some(r=>r.latest===row.latest&&r.edition<row.edition))continue;
      const edition=next.get(row.latest)??current.next;
      next.set(row.latest,edition+1);
      ordered.push({oldId:row.id,title:row.title,author:row.author,kernel:row.kernel,
        version:'v'+edition,previousVersion:'v'+row.edition});
      pending.delete(row);
    }
    if(pending.size===before)throw Error('Cannot order the dependent editions without a cycle.');
  }
  return ordered;
}

export function partAliases(parts,imports){
  const used=new Set(imports.map(item=>item.alias.toLowerCase()));
  return Object.fromEntries(parts.map(({id,title})=>{
    let stem=title.slice(0,100).replace(/\W+/g,'_').replace(/^(\d)/,'_$1');
    if(!stem||/^_+$/.test(stem))stem='Theory';
    let name=stem,n=2;
    while(used.has(name.toLowerCase())||['constructor','prototype','__proto__'].includes(name))name=stem+'_'+n++;
    used.add(name.toLowerCase());
    return [id,name];
  }));
}

const header=value=>JSON.stringify(value).replace(/[\u0085\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
// A flattened library may be much larger than the theory being split.
// Preserve the inline header for small libraries, then feed gzip one
// snapshot at a time without a second complete JSON string and byte array.
export async function importHeader(imports,title){
  if(!imports.length)return '';
  if(imports.length>30)throw Error('After splitting, '+title+' would exceed the publication limit of 30 inherited editions.');
  let i=0,prefix='[';
  const next=()=>(i?',':'')+header(imports[i++]);
  while(i<imports.length&&prefix.length<31999)prefix+=next();
  if(prefix.length<31999)return '// @imports '+prefix+']\n';

  const encoder=new TextEncoder();
  let size=0;
  const stream=new ReadableStream({
    pull(controller){
      const end=!prefix&&i===imports.length;
      const bytes=encoder.encode(prefix||(end?']':next()));
      prefix='';
      size+=bytes.byteLength;
      if(size>12*1024*1024)throw Error('The revised inheritance of '+title+' exceeds the 12 MB unpacked import limit.');
      controller.enqueue(bytes);
      if(end)controller.close();
    }
  }).pipeThrough(new CompressionStream('gzip'));
  const packed=new Uint8Array(await new Response(stream).arrayBuffer());
  let binary='';
  for(let i=0;i<packed.length;i+=12000)binary+=String.fromCharCode(...packed.subarray(i,i+12000));
  return '// @imports '+header({gzip:btoa(binary)})+'\n';
}

export async function serializeBook({body,imports,cover,displays,proofs}){
  let raw=await importHeader(imports,cover.title);
  if(displays)raw+='// @displays v1 '+header(displays)+'\n';
  raw+='// @cover v1 '+header(cover)+'\n';
  // A changed import plan invalidates old verdicts. Only portable candidate
  // operations remain available for the strict replay.
  if(proofs?.replayLines)raw+='// @proofs v1 '+header({replayLines:proofs.replayLines})+'\n';
  return raw+body;
}

export function ancestry(imports){
  const aliases=new Set(),indirect=new Set(),ids=new Set();
  for(const item of imports){
    for(const parent of item.parents||[]){
      if(!aliases.has(parent))throw Error('Missing prerequisite '+parent+' for '+item.title+'.');
      indirect.add(parent);
    }
    if(aliases.has(item.alias)||ids.has(item.publicationId)||!item.publicationId)
      throw Error('Conflicting inherited prefix '+item.alias+'. Give the new parts different titles.');
    aliases.add(item.alias);
    ids.add(item.publicationId);
  }
  return {ancestors:[...ids],parents:imports.filter(x=>!indirect.has(x.alias)).map(x=>x.publicationId)};
}

export function asImport(output,book,alias,parents){
  const {title,id,version}=output;
  const item={title,source:book.body,filename:title+'_'+version+'.ada',publicationId:id,
    inherited:true,alias,parents,cover:book.cover};
  if(book.displays)item.displays=book.displays;
  if(book.proofs?.replayLines)item.replayLines=book.proofs.replayLines;
  return item;
}
