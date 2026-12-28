import '../public/assets/argument-parser.js';
import '../public/assets/argument-model.js';
import '../public/assets/split-graph.js';

const {parse,problem,publicRow,manuscript,namesOf,referencesIn,splitGraph}=globalThis.ADASplitGraph;
export {splitGraph};

// A review needs the exact same scopes for validation and renumbering.
// Keep them for the duration of this synchronous compilation only.
export function prepareSplit(book) {
  const parsed=manuscript(book);
  return {
    graph:()=>splitGraph(book,parsed),
    bodies:(plan,aliases)=>splitBodies(book,plan,aliases,parsed)
  };
}

// Replacements are based only on exact parser spans in the original text.
// Writing right-to-left avoids cascading renames (e.g. 1.8 -> 1.3 -> 1.1).
function edits(p) {
  const byLine=new Map();
  return {
    add(i,from,raw,value) {
      if(raw===value)return;
      if(!raw||from<0||p.lines[i].slice(from,from+raw.length)!==raw)
        problem(i,'Cannot locate the citation '+raw+' safely.');
      if(!byLine.has(i))byLine.set(i,[]);
      byLine.get(i).push({from,end:from+raw.length,value});
    },
    apply(i) {
      let text=p.lines[i],limit=text.length;
      for(const edit of (byLine.get(i)||[]).sort((a,b)=>b.from-a.from)) {
        if(edit.end>limit)problem(i,'Two citation edits overlap.');
        text=text.slice(0,edit.from)+edit.value+text.slice(edit.end);
        limit=edit.from;
      }
      return text;
    }
  };
}

function replaceCitation(out,site,target,alias) {
  const {i,from,raw,kind}=site;
  if(!target)problem(i,'Cannot map '+raw+' to its new declaration.');
  const prefix=alias?alias+'.':'';
  let text=raw;
  if(kind==='margin')text='@'+prefix+target.number;
  else {
    const wrapped=kind==='number'&&text.startsWith('(')&&text.endsWith(')');
    if(wrapped)text=text.slice(1,-1);
    if(site.alias&&text.startsWith(site.alias+'.'))text=text.slice(site.alias.length+1);
    if(kind==='number') {
      if(/^Step\s+/i.test(text))return;
      if(!target.stamp||!/\d+(?:\.\d+)+$/.test(text))problem(i,'Cannot renumber '+raw+'.');
      text=text.replace(/\d+(?:\.\d+)+$/,target.stamp);
    }
    text=prefix+text;
    if(wrapped)text='('+text+')';
  }
  out.add(i,from,raw,text);
}

function destination(aliases,ref,i) {
  const name=aliases?.[ref.partId];
  if(typeof name!=='string'||!/^[A-Za-z_]\w*$/.test(name))problem(i,'Missing or invalid inheritance alias.');
  return name;
}

function heading(title,stamp) {
  const safe=String(title??'').replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029()[\]]/g,' ')
    .replace(/\s+/g,' ').trim();
  return 'Theory '+stamp+(/[^, ]/.test(safe)?' ('+safe+')':'')+'.';
}

function remapSteps(p,out,addresses,aliases) {
  const stamps=new Map(),marked=new Map();
  for(const [i,r] of p.rows.entries())for(const s of r.steps||[r]) {
    const next=addresses.get(s.n);
    if(!next||!s.stamp)continue;
    stamps.set(s.stamp,next);
    if(s.mark?.num)marked.set(s.mark.num,next);
    const h=s.heading;
    if(h?.number) {
      const start=h.alternate?h.to:0;
      const at=s.line.text.slice(start,h.end).indexOf(h.number);
      if(at<0)problem(i,'Cannot renumber this heading.');
      out.add(i,s.line.from-r.line.from+start+at,h.number,next.stamp);
    }
  }
  for(const [i,r] of p.rows.entries())for(const s of r.steps||[r]) {
    if(!s.mark&&!s.tags?.length)continue;
    const source=addresses.get(s.n);
    for(const tag of [s.mark,...s.tags||[]]) {
      if(!tag?.num||tag.custom||tag.title)continue;
      const target=tag===s.mark?source:marked.get(tag.num)||stamps.get(tag.num);
      if(!target?.stamp||!source)problem(i,'Cannot renumber ['+tag.num+'].');
      const from=(s.from??s.line.from)-r.line.from+tag.from;
      const raw=p.lines[i].slice(from,from+tag.to-tag.from);
      const value=target.partId===source.partId?'['+target.stamp+']':'@'+destination(aliases,target,i)+'.'+target.number;
      out.add(i,from,raw,value);
    }
  }
}

function assignReplays(parts,addresses,replays) {
  for(const [key,ops] of Object.entries(replays||{})) {
    let prefix=key;
    while(!addresses.has(prefix)&&prefix.includes('.'))prefix=prefix.slice(0,prefix.lastIndexOf('.'));
    const ref=addresses.get(prefix);
    if(!ref)throw Error('Cannot locate the recorded proof at @'+key+'.');
    const proofs=parts[ref.partId].proofs??={replayLines:{}};
    proofs.replayLines[ref.number+key.slice(prefix.length)]=ops;
  }
}

function splitDisplays(displays) {
  if(!displays)return displays;
  const {dependence,clusterDependence,subclusterDependence,...settings}=displays;
  return settings;
}

export function splitBodies(book,plan,aliases,parsed=manuscript(book)) {
  const {p,owners,root,shared,sections,nodes}=parsed;
  const parts=Object.create(null),references=Object.create(null),addresses=new Map(),sources=new Map();
  const assignments=plan.assignments,out=edits(p),valid=new Set(plan.parts.map(part=>part.id));
  for(const n of nodes)if(n.kind==='result'&&!valid.has(assignments[n.id]))throw Error('Unassigned result '+n.id+'.');
  const displays=splitDisplays(book.displays);
  for(const part of plan.parts) {
    const partId=part.id,active=new Set(),indices=[];
    for(const n of nodes.slice().reverse()) {
      if(n.kind==='result'&&assignments[n.id]===partId)active.add(n.id);
      if(active.has(n.id))active.add(n.parent);
    }
    if(!active.size)throw Error('Each part must contain a result.');
    for(const i of p.rows.keys()) {
      if(shared.has(i)||active.has(sections.get(i)?.id)||owners[i]&&assignments[owners[i]]===partId)indices.push(i);
    }
    const title=heading(part.title,p.rows[root].stamp);
    const body=indices.map(i=>i===root?title:p.lines[i]).join('\n');
    // Re-parse the reduced manuscript to obtain both address spaces. Do
    // not estimate command numbers by counting lines or visible headings.
    const reduced=parse({body,displays},[],true);
    for(const [j,i] of indices.entries()) {
      const old=p.rows[i],row=reduced.rows[j];
      if(row?.cmd!==old.cmd||row.depth!==old.depth||row.steps?.length!==old.steps?.length||
         !!row.stamp!==!!old.stamp||i===root&&row.stamp!==old.stamp)
        problem(i,'A declaration or proof changed structure when partitioned.');
      if(!owners[i])continue;
      const ref={partId,number:row.n,stamp:row.stamp,oldStamp:old.stamp};
      addresses.set(old.n,ref);
      if(publicRow(old))references[old.n]=ref;
      for(const [k,step] of (old.steps||[]).entries()) {
        const next=row.steps[k];
        if(next.cmd!==step.cmd||!!next.stamp!==!!step.stamp)problem(i,'A proof step changed structure.');
        addresses.set(step.n,{partId,number:next.n,stamp:next.stamp,oldStamp:step.stamp});
      }
    }
    sources.set(partId,{indices,title});
  }
  remapSteps(p,out,addresses,aliases);
  referencesIn(p,site=>{
    if(site.alias) {
      // A newly local stamp could otherwise shadow an unqualified import.
      if(site.kind==='number')replaceCitation(out,site,site,site.alias);
      return;
    }
    const target=addresses.get(site.number),partId=assignments[owners[site.i]];
    if(!target)problem(site.i,'Cannot locate '+site.raw+' in the original theory.');
    replaceCitation(out,site,target,target.partId===partId?'':destination(aliases,target,site.i));
  });
  for(const [partId,{indices,title}] of sources) {
    const body=indices.map(i=>i===root?title:out.apply(i)).join('\n');
    parts[partId]={body,displays,lineMap:indices};
  }
  assignReplays(parts,addresses,book.proofs?.replayLines);
  return {parts,references};
}

export function identityReferences(book,partId='mid') {
  const refs=Object.create(null);
  for(const r of parse(book,[],true).rows)if(publicRow(r))refs[r.n]={partId,number:r.n,stamp:r.stamp,oldStamp:r.stamp};
  return refs;
}

// Imported snapshots may be older revisions of the same edition. Physical
// line addresses can have drifted between those snapshots, so join through
// the stable declaration stamp *in the snapshot the author actually used*.
function resolveImport(item,references,rows) {
  const stamps=new Map();
  for(const ref of Object.values(references))if(ref.oldStamp)stamps.set(ref.oldStamp,ref);
  let byNumber,names;
  return site=>{
    let stamp=site.stamp,number=site.number;
    if(!number) {
      names??=namesOf(rows,item.names);
      number=names.get(site.key);
    }
    if(!stamp&&stamps.size) {
      byNumber??=new Map(rows.filter(publicRow).map(r=>[r.n,r.stamp]));
      stamp=byNumber.get(number);
    }
    return stamps.size?stamps.get(stamp):references[number];
  };
}

function dependentDisplays(displays,targets) {
  if(!displays)return displays;
  const result={...displays};
  for(const key of ['entries','implicitPremises','explanations','latexUnpinned']) {
    if(!Array.isArray(displays[key]))continue;
    result[key]=displays[key].flatMap(entry=>{
      const name=typeof entry==='string'?entry:entry.theory;
      const [alias]=String(name).split('.');
      if(!targets.has(alias))return [entry];
      const aliases=Object.values(targets.get(alias).aliases);
      return aliases.map(next=>{
        const theory=next+name.slice(alias.length);
        return typeof entry==='string'?theory:{...entry,theory};
      });
    });
  }
  return result;
}

export function rewriteDependents(book,changes) {
  const p=parse(book),out=edits(p),targets=new Map();
  for(const {alias,references,aliases} of changes) {
    const item=p.imports.find(x=>x.alias===alias);
    if(!item)throw Error('The source does not inherit '+alias+'.');
    targets.set(alias,{resolve:resolveImport(item,references,p.importedSource.get(alias+'.')),aliases});
  }
  referencesIn(p,site=>{
    const change=targets.get(site.alias);
    if(!change) {
      if(site.alias&&site.kind==='number')replaceCitation(out,site,site,site.alias);
      return;
    }
    const target=change.resolve(site);
    if(!target)problem(site.i,'Cannot map the inherited citation '+site.raw+'.');
    replaceCitation(out,site,target,destination(change.aliases,target,site.i));
  });
  const result={body:p.lines.map((_,i)=>out.apply(i)).join('\n'),displays:dependentDisplays(book.displays,targets)};
  if(book.proofs?.replayLines)result.proofs={replayLines:book.proofs.replayLines};
  return result;
}

export function rewriteDependent(book,alias,references,aliases) {
  return rewriteDependents(book,[{alias,references,aliases}]);
}
