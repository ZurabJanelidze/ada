// The editor parser distinguishes manuscript addresses (@13.2), statement
// stamps (Theorem 2.7) and display numbers. Only the first two occur in
// stored citations. Always resolve them in the pre-split scope.
import '../public/assets/argument-parser.js';
import '../public/assets/argument-model.js';

function parse(book, imports=book.imports||[]) {
  const body=String(book.body??book.source??'').replace(/\r\n?/g,'\n');
  const source=body.replace(/^( *#+[ \t]+(?:Subsection|Section))[ \t]*:[ \t]*(.+)$/gim,'$1 ($2):');
  return {...globalThis.ADAArgumentParser(source,imports,book.displays||{}),lines:body.split('\n'),imports};
}

function problem(i,message) {
  throw Error('Line '+(i+1)+': '+message);
}

const sectionId=i=>'s'+(i+1);
const sectionOf=r=>r.cmd==='proof'?r.cursor?.top?.up?.clusters:r.cursor?.top?.clusters;
const publicRow=r=>!r.depth&&r.stamp&&r.cmd!=='theory'&&!r.waiting;
const ruleName=/^\s*(?:#|\/\/)\s*@rule\s+([A-Za-z_]\w*)\s*$/i;

// Keep line ownership separate from the graph. A declaration, its attached
// proof and its private subarguments move together, even in mixed prose.
function manuscript(book) {
  const p=parse(book),{rows,lines}=p,owners=[],nodes=[],sections=new Map(),shared=new Set();
  let root=-1;
  function result(i,id,label) {
    const path=sectionOf(rows[i]);
    nodes.push({id,parent:path?sectionId(path.index):null,kind:'result',label,text:lines[i]});
    owners[i]=id;
  }
  for(const [i,r] of rows.entries()) {
    if(r.paragraph) {
      const g=r.paragraph;
      if(!g.attached&&i===g.start)result(i,g.stamp,'Argument '+g.stamp);
      owners[i]=owners[g.attached?g.claim:g.start];
      if(!owners[i])problem(i,'The proof has no declaration.');
    } else if(r.depth) {
      owners[i]=owners[r.owner];
      if(!owners[i])problem(i,'The argument has no declaration.');
    } else if(r.cmd==='theory') {
      if(root!==-1||r.waiting)problem(i,'Select one complete theory to split.');
      root=i;
      shared.add(i);
    } else if(r.cmd==='argument'||r.cmd==='inherit'||r.waiting) {
      problem(i,'Select one complete theory without local inheritance.');
    } else if(r.cluster) {
      const parent=sectionOf(r)?.parent,id=sectionId(i);
      const node={id,parent:parent?sectionId(parent.index):null,
        kind:r.cluster.kind==='Subsection'?'subsection':'section',label:r.cluster.title,text:lines[i]};
      nodes.push(node);
      sections.set(i,node);
      if(/^ *#+\s+End\s+(?:Supercluster|Section|Subsection|Cluster|Subcluster)[.:]?\s*$/i.test(lines[r.end]))
        sections.set(r.end,node);
    } else if(r.reservation||r.cmd==='qed') {
      shared.add(i);
    } else if(r.cmd==='prooflink') {
      const claim=p.referenceSites(rows,i)[0]?.target;
      if(!claim||claim.prefix||!owners[claim.index])problem(i,'Cannot identify the claim of this proof.');
      owners[i]=owners[claim.index];
    } else if(publicRow(r)) {
      if(root<0||r.root!==root)problem(i,'There is a declaration outside the theory.');
      if(r.cmd==='proof'&&/^\s*Proof\b/i.test(lines[i])&&
         ['theorem','lemma','proposition','corollary','introduce'].includes(rows[i-1]?.cmd)) {
        owners[i]=owners[i-1];
      } else {
        const kind=p.citationLabels[p.resultKind(r)]||r.cmd;
        result(i,r.stamp,kind+' '+(p.numbers.stamp(r)||r.stamp)+(r.name?' · '+r.name:''));
      }
    } else if(r.cmd)problem(i,'Cannot move this command independently.');
  }
  if(root===-1)throw Error('A theory heading is required to split a manuscript.');

  // A comment before a result (including @rule) belongs to that result.
  // At the end of a section prefer the previous result in that section.
  let next,prior;
  for(let i=rows.length-1;i>=0;i--) {
    if(owners[i])next=i;
    else if(!shared.has(i)&&!sections.has(i)) {
      const path=sectionOf(rows[i]);
      if(!path||next<=rows[path.index].end)owners[i]=owners[next];
    }
  }
  for(const i of rows.keys()) {
    if(owners[i])prior=owners[i];
    else if(!shared.has(i)&&!sections.has(i))owners[i]=prior||owners[next];
  }
  const active=new Set(nodes.filter(n=>n.kind==='result').map(n=>n.id));
  for(const n of nodes.slice().reverse())if(active.has(n.id))active.add(n.parent);
  return {p,owners,root,shared,sections,nodes:nodes.filter(n=>active.has(n.id))};
}

function contexts(p,visit) {
  const {rows}=p;
  let paragraph,scope;
  for(const [i,row] of rows.entries()) {
    if(row.paragraph&&paragraph!==row.paragraph) {
      paragraph=row.paragraph;
      scope=p.stepContext(rows,paragraph);
    }
    for(const s of row.steps||[row]) {
      if((s.cmd&&!s.comment)||s.announcement)
        visit(i,row,s,row.paragraph?scope:rows,row.paragraph?s.index:i);
    }
  }
}

// Raw references have no referenceSites entry. Only read them in commands,
// outside literal bracket expressions, comments and declaration titles.
const rawPattern=/[\[\]]|(?<![\p{L}\p{N}_@\\])(?:@([A-Za-z_]\w*\.)?(\d+(?:\.\d+)*)(?![\p{L}\p{N}_]|\.[\p{L}\p{N}_])|\$([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?))/gu;

function namesOf(rows,extra={}) {
  const names=new Map(Object.entries(extra).map(([key,n])=>[key,String(n)]));
  for(const [i,r] of rows.entries())if(publicRow(r)) {
    const name=rows[i-1]?.line.text.match(ruleName)?.[1]||r.name?.trim().replace(/\s+/g,'_');
    if(name&&!names.has(name))names.set(name,r.n);
  }
  return names;
}

function referencesIn(p,visit) {
  let names,importedNames;
  contexts(p,(i,row,s,scope,k)=>{
    if(s.cmd==='theory'||s.cmd==='notation'||s.cmd==='proof')return;
    const offset=s.line.from-row.line.from;
    const hits=p.referenceSites(scope,k);
    for(const hit of hits) {
      if(!hit.target&&s.tags?.some(tag=>hit.raw==='['+tag.num+']'))continue;
      if(!hit.target)problem(i,hit.error||'Unresolved citation.');
      if(hit.kind==='margin'||hit.kind==='mark')continue;
      const {prefix='',ref,stamp}=hit.target;
      visit({i,from:offset+hit.from,raw:hit.raw,kind:hit.kind,alias:prefix.slice(0,-1),
        number:ref.slice(1+prefix.length),stamp});
    }
    // Abbreviated proofs synthesize "Then @claim" in s.line. Ignore
    // that address but keep real hints supplied after "by using".
    const start=s.heading?.end||0;
    const text=(s.easy||s.rest?s.raw:s.line.text).slice(start);
    if(!/[@$]/.test(text))return;
    const base=s.easy||s.rest?s.from-row.line.from:offset;
    let depth=0;
    for(const m of text.matchAll(rawPattern)) {
      const [raw,prefix,num,key]=m;
      if(raw==='['){depth++;continue;}
      if(raw===']'){depth--;continue;}
      const from=base+start+m.index;
      if(depth||hits.some(h=>h.kind!=='margin'&&offset+h.from<=from&&offset+h.to>from))continue;
      let alias=prefix?.slice(0,-1)||'',number=num;
      if(key) {
        names??=namesOf(p.rows);
        if(key.includes('.'))alias=key.split('.')[0];
        else if(names.has(key))number=names.get(key);
        else {
          importedNames??=p.imports.map(item=>({alias:item.alias,names:namesOf(p.importedSource.get(item.alias+'.'),item.names)}));
          const matches=importedNames.filter(item=>item.names.has(key));
          if(matches.length!==1)problem(i,'Cannot locate '+raw+'.');
          alias=matches[0].alias;
        }
      }
      visit({i,from,raw,kind:'margin',alias,number,key:key?.split('.').at(-1)});
    }
  });
}

export function splitGraph(book) {
  const {p,owners,nodes}=manuscript(book);
  const edges=[],seen=new Set();
  function edge(from,to) {
    if(!from||!to||from===to||seen.has(from+'>'+to))return;
    seen.add(from+'>'+to);
    edges.push({from,to});
  }
  const local=new Map();
  for(const [i,r] of p.rows.entries())if(owners[i]) {
    local.set(r.n,owners[i]);
    for(const s of r.steps||[])local.set(s.n,owners[i]);
  }
  referencesIn(p,site=>{
    if(!site.alias)edge(local.get(site.number),owners[site.i]);
  });
  // The mapper already understands binders, shadowing, witness outputs,
  // scoped formulator introductions and selections of individual parts.
  const ids=p.imports.map(x=>x.alias),id=':split';
  const docs=[{id,source:book.body,parsed:p,imports:ids,aliases:ids,importNames:p.imports.map(x=>x.names)},
    ...p.imports.map(x=>({...x,id:x.alias,imports:x.parents,aliases:x.parents,declarationsOnly:true,
      parsed:{...p,rows:p.importedSource.get(x.alias+'.')}}))];
  const model=globalThis.ADAArgumentModel.build(docs,false);
  const owner=new Map(model.nodes.filter(n=>n.docId===id&&n.line).map(n=>[n.id,owners[n.line-1]]));
  for(const e of model.edges)edge(owner.get(e.to),owner.get(e.from));
  return {nodes,edges};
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

export function splitBodies(book,plan,aliases) {
  const {p,owners,root,shared,sections,nodes}=manuscript(book);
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
    const reduced=parse({body,displays});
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
  for(const r of parse(book,[]).rows)if(publicRow(r))refs[r.n]={partId,number:r.n,stamp:r.stamp,oldStamp:r.stamp};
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
