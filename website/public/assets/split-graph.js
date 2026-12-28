// The editor parser distinguishes manuscript addresses (@13.2), statement
// stamps (Theorem 2.7) and display numbers. Only the first two occur in
// stored citations. Always resolve them in the pre-split scope.
// Shared between the browser's read-only preview and the server's
// independent validation of the submitted partition.
(() => {
'use strict';
function parse(book, imports=book.imports||[], addressesOnly=false) {
  const body=String(book.body??book.source??'').replace(/\r\n?/g,'\n');
  const source=body.replace(/^( *#+[ \t]+(?:Subsection|Section))[ \t]*:[ \t]*(.+)$/gim,'$1 ($2):');
  const parsed=globalThis.ADAArgumentParser(source,imports,book.displays||{},addressesOnly);
  return addressesOnly?parsed:{...parsed,lines:body.split('\n'),imports};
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

function splitGraph(book,parsed=manuscript(book)) {
  const {p,owners,nodes}=parsed;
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
  // Project links straight to result owners. A large proof can have
  // thousands of internal links which all disappear in this projection.
  globalThis.ADAArgumentModel.build(docs,false,(a,b)=>{
    if(a.docId===id&&b.docId===id)edge(owners[b.line-1],owners[a.line-1]);
  });
  return {nodes,edges};
}

globalThis.ADASplitGraph={parse,problem,publicRow,manuscript,namesOf,referencesIn,splitGraph};
})();
