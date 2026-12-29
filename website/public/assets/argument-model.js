// Read-only map of the written manuscript. The publication parser supplies
// addresses and proof scopes. No proof is searched for or rechecked here.
(() => {
  'use strict';

  // Only direct components of a statement make a cluster. The premises and
  // conclusions of an inference, application arguments and grouped lists
  // have their own scope and cannot be selected by the outer #n.
  function surface(text) {
    let depth=0;
    return text.replace(/[\s\S]/g,c=>{
      if ('([{⟨'.includes(c)) depth++;
      else if (')]}⟩'.includes(c)) { depth=Math.max(0,depth-1); return ' '; }
      return depth?' ':c;
    });
  }
  function splitAt(text, pattern) {
    const parts=[];
    let start=0;
    for (const m of surface(text).matchAll(pattern)) {
      const part=text.slice(start,m.index).trim();
      if (part) parts.push(part);
      start=m.index+m[0].length;
    }
    const last=text.slice(start).trim();
    if (last) parts.push(last);
    return parts;
  }
  function rawItems(text) {
    if (!text.startsWith('[')) return;
    const parts=[];
    let depth=0,start;
    for (let i=0;i<text.length;i++) {
      if (text[i]==='[') { if (!depth++) start=i+1; }
      else if (text[i]===']') {
        if (!depth) return;
        if (!--depth) parts.push(text.slice(start,i));
      } else if (!depth&&!/\s/.test(text[i])) return;
    }
    if (!depth) return parts;
  }
  function binders(p,text) {
    const locals=p.renameBinders(text);
    // First-order quantifiers and replacement bind their parameters only
    // through the following parenthesised predicate.
    function predicate(m,names){
      let limit=m.index+m[0].length,depth=1;
      for(;limit<text.length&&depth;limit++){
        if(text[limit]==='(')depth++;
        else if(text[limit]===')')depth--;
      }
      for(const name of names)
        locals.push({token:p.renameToken(name.trim()),lead:m.index,limit});
    }
    for(const m of text.matchAll(/[∀∃]\s*\(([^()]+)\)\s*\(/gu))
      predicate(m,m[1].split(','));
    for(const m of text.matchAll(/\bof\s+\(([^()]+)\)\s+into\s+\(([^()]+)\)\s+satisfying\s*\(/giu))
      predicate(m,[m[1],m[2]]);
    for(const m of text.matchAll(/\{\s*\(?([\p{L}\p{N}_′']+)\)?\s*∈/gu)){
      let limit=m.index+1,depth=1,bar=false;
      for(;limit<text.length&&depth;limit++){
        if(text[limit]==='{')depth++;
        else if(text[limit]==='}')depth--;
        else if(depth===1&&text[limit]==='|')bar=true;
      }
      if(bar)locals.push({token:m[1],lead:m.index,limit});
    }
    return locals;
  }
  function assertions(text,p) {
    const raw=rawItems(text);
    if (raw) return raw.map(text=>({text}));
    const outer=surface(text);
    // "iff" at statement level contributes two selectable directions.
    const quantified=/^(?:if|for (?:any|all|each|some)|there (?:is|exists|does)|we have|it is (?:not true|false) that)\b/i.test(text);
    // A symbolic connective following an English quantifier is in its
    // consequent. A top-level English iff instead gives two rules.
    const iff=(quantified?/\biff\b/i:/\biff\b|⇔/i).exec(outer);
    // Symbolic equivalences can be individual items in a list. In
    // “P iff there is some a, b such that …” the comma binds names.
    if(iff&&!quantified&&(iff[0]==='⇔'?outer:outer.slice(0,iff.index)).includes(','))
      return splitAt(text,/,/g).flatMap(part=>assertions(part,p));
    if (iff&&!/\b(?:then|implies|such that)\b/i.test(outer.slice(0,iff.index))) {
      const left=text.slice(0,iff.index).trim(),right=text.slice(iff.index+iff[0].length).trim();
      const binders=p.renameBinders(text).filter(b=>b.lead===0);
      const prefix=binders.length?left.slice(0,binders.at(-1).to)+', ':'';
      const first=left.slice(binders.at(-1)?.to||0).replace(/^\s*,?\s*(?:we have\s+)?/i,'');
      return [{text:prefix+first+' implies '+right,direction:'Forward'},
        {text:prefix+right+' implies '+first,direction:'Reverse'}];
    }
    if (quantified||/\bimplies\b|->|=>/i.test(outer)) return [{text}];
    return splitAt(text,/,/g).flatMap(part=>{
      const shape=surface(part);
      if (/\bor\b|∨|⇒/i.test(shape)) return [{text:part}];
      if(!shape.trim()&&part.startsWith('(')&&part.endsWith(')')&&/\biff\b|⇔|∧/i.test(surface(part.slice(1,-1))))
        return assertions(part.slice(1,-1).trim(),p);
      const conjuncts=splitAt(part,/\band\b|∧/gi);
      return conjuncts.length>1?conjuncts.flatMap(x=>assertions(x,p)):[{text:part}];
    });
  }

  function statement(p,r,body,env) {
    const form=text=>({text,token:p.renameToken(text)});
    if (r.cmd==='notation') return splitAt(body,/,|\band\b/gi).map(form);
    if (r.cmd==='introduce') {
      const head=p.introductionHead(body,r.reserved);
      if (head) return [{text:p.spelling(head.token),token:head.token},
        {text:body,bindings:head.bindings}];
    }
    // The paragraph parser normalises “Let … be such that …” to a
    // comma-separated assumption. Keep the original boundary so that an
    // unparenthesised inference following it is still one statement.
    const written=r.cmd==='assume'&&r.raw?.match(/\blet\s+(.+?)\s+be\s+such\s+that\s+(.+?)\.?$/i);
    const letForm=written||/^(?:let\s+)?(.+?)\s+be\s+such\s+that\s+(.+)$/i.exec(body);
    if (letForm && (r.choice||['assume','axiom','definition'].includes(r.cmd)))
      return [...splitAt(letForm[1],/,|\band\b/gi).map(form),...assertions(letForm[2],p)];
    const given=body.match(/^(?:(.+?)(?:,|\s+be arbitrary and assume)\s+)?we are given\s+(.+)$/i);
    const parts=given?splitAt(given[1]||'',/,|\band\b/gi).map(form):[];
    const facts=assertions(given?given[2]:body,p);
    for (const fact of facts) {
      // Bare ordinary declarations on a line are themselves components.
      // A phrase such as "a is a set" must still be read as an application.
      const token=p.renameToken(fact.text);
      if (token&&!env.has(token)&&(!/[\s=]/.test(token)||token.includes('[]'))&&
          !/^(?:true|false|contradiction|…)$/i.test(token)) {
        const names=new Set(env.keys());
        if (!p.readFormulatorPatterns(fact.text,names,names).length) fact.token=token;
      }
    }
    // A written application can supply fresh vocabulary in assumptions.
    // Exclude inputs local to an inference and explicitly listed names.
    if (given||(['axiom','definition','assume'].includes(r.cmd)&&!body.includes('['))) {
      const visible=new Set([...env.keys(),...parts.concat(facts).map(x=>x.token).filter(Boolean)]);
      const text=given?given[2]:body,locals=binders(p,text),extra=[];
      p.readFormulatorPatterns(text,visible,visible,{discover(token,at) {
        if (!/^[\p{L}\p{N}\p{M}_'′]+(?:\[\])*$/u.test(token)||visible.has(token)||locals.some(b=>b.token===token&&b.lead<=at&&at<b.limit)) return;
        visible.add(token);
        extra.push({token,at,text:p.spelling(token)});
      }});
      if (!r.combinedLet) extra.sort((a,b)=>a.at-b.at);
      parts.push(...extra);
    }
    return parts.concat(facts);
  }

  // Keep the order of a simultaneous application and its selectors. Bracketed
  // literal ADA syntax and search suggestions do not constitute citations.
  function references(text) {
    const result=[];
    let depth=0;
    for (const m of text.matchAll(/[\[\]]|(?<![\p{L}\p{N}_@\\])(?:@([a-z_]\w*\.)?(\d+(?:\.\d+)*)|\$([a-z_]\w*(?:\.[a-z_]\w*)?)|(Step\s+\d+(?:\.\d+)*|(?:Assumption|Conclusion|Argument)\s+\d+))(?![\p{L}\p{N}_]|\.[\p{L}\p{N}_])(?:#(\d+))?/giu)) {
      if (m[0]==='[') depth++;
      else if (m[0]===']') depth=Math.max(0,depth-1);
      else if (!depth) {
        const dir=text.slice(0,m.index).match(/\b(forward|first|reverse|second|backward|\d+)(?:st|nd|rd|th)?\s+(?:part|direction)\s+of\s+$/i)?.[1];
        const part=m[5]|| (dir&&(/^(?:forward|first)$/i.test(dir)?1:/^(?:reverse|backward|second)$/i.test(dir)?2:dir));
        result.push({prefix:m[1],num:m[2],name:m[3],step:m[4],part:Number(part)});
      }
    }
    return result;
  }
  function namedKey(name) { return name.trim().replace(/\s+/g,'_'); }
  function putName(map,key,node) {
    if (key) map.set(key,map.has(key)&&map.get(key)!==node?null:node);
  }
  function mergeVocabulary(target,source) {
    for (const [name,node] of source)
      if (!target.has(name)) target.set(name,node);
  }

  function build(documents,measure=true,visitEdge=null) {
    if (!Array.isArray(documents)||!documents.length) throw Error('Choose a theory to map.');
    const nodes=[],edges=[],warnings=[],seen=new Set(),components=new Map();
    const books=new Map(),plans=[];
    // The splitter consumes each link immediately and groups it by result.
    // Keep the same scopes and references without building a second graph
    // containing every proof sentence, component and citation.
    let serial=0;
    const add=(parent,kind,label,text,metadata={})=>{
      // Only the physical owner (and any token pinned below) matters to
      // an edge consumer. No labels, statement text or metric fields.
      if (visitEdge&&metadata.line) return {docId:metadata.docId,line:metadata.line};
      const node={id:'d'+serial++,parent:parent?.id??null,kind,label,text,...metadata};
      if (!visitEdge||!parent) nodes.push(node);
      return node;
    };
    const link=(a,b,kind='citation')=>{
      if (!a||!b||a===b) return;
      if (visitEdge) return visitEdge(a,b,kind);
      const key=a.id+'>'+b.id+kind;
      if (!seen.has(key)) {
        seen.add(key);
        edges.push({from:a.id,to:b.id,kind});
      }
    };
    for (const [i,doc] of documents.entries()) {
      if (books.has(doc.id)) throw Error('Duplicate theory in argument map.');
      const label=(doc.title||'Untitled theory')+(doc.version?' · v'+String(doc.version).replace(/^v/i,''):'');
      const root=add(nodes[0],i?(doc.role==='inheritor'?'inheritor':'import'):'root',label,label,{docId:doc.id});
      const {limits,metric='depthUnits'}=doc.displays?.depthClasses||{};
      if(Array.isArray(limits)&&limits.length===3&&limits.every(x=>typeof x==='string'&&/^[1-9]\d{0,8191}$/.test(x))&&
         BigInt(limits[0])<BigInt(limits[1])&&BigInt(limits[1])<BigInt(limits[2])&&
         ['depthUnits','proofUnits','substantialityUnits'].includes(metric)){
        root.depthLimits=limits;
        root.classMetric=metric;
      }
      books.set(doc.id,{doc,root,addresses:new Map(),names:new Map(),pins:new Map()});
    }

    // Reduce inheritance before orienting the display outwards from the
    // chosen theory. Keep the complete import order for proof references.
    const focus=documents[0],hierarchy=new Map(documents.map(d=>[d.id,new Set()]));
    const prerequisites=doc=>doc?.directParents??doc?.imports??[];
    for(const {doc,root} of books.values()){
      const ids=prerequisites(doc);
      const indirect=new Set();
      if(ids.length>1){
        // Legacy snapshots can mix direct and flattened lists.
        for(const id of ids)for(const p of prerequisites(books.get(id)?.doc))indirect.add(p);
        for(const id of indirect)for(const p of prerequisites(books.get(id)?.doc))indirect.add(p);
      }
      for(const id of ids){
        const base=books.get(id);
        if(!base||indirect.has(id))continue;
        if(base.root.kind==='import')hierarchy.get(id).add(root.id);
        else if(doc.role==='inheritor')hierarchy.get(doc.id).add(base.root.id);
      }
    }
    for(const {doc,root} of books.values()){
      if(doc===focus)continue;
      const parents=[...hierarchy.get(doc.id)];
      if(parents.length)root.parent=parents[0];
      if(parents.length>1)root.parents=parents;
    }

    function read(book) {
      if (book.started) return;
      book.started=true;
      const {doc,root,addresses,names,pins}=book;
      const imports=[],aliases=new Map(),imported=new Map(),inheritedNames=new Map();
      for (const [i,id] of (doc.imports||[]).entries()) {
        const parent=books.get(id);
        if (!parent||parent===book) continue;
        read(parent);
        const alias=doc.aliases?.[i]||namedKey(parent.doc.title||'Theory');
        aliases.set(alias+'.',parent);
        imports.push({source:parent.doc.source,alias,title:parent.doc.title,displays:parent.doc.displays,
          names:doc.importNames?.[i],branch:parent.doc.branch});
        mergeVocabulary(imported,parent.pins);
        const register=(name,node)=>{
          putName(inheritedNames,alias+'.'+name,node);
          putName(inheritedNames,name,node);
        };
        for (const [key,node] of parent.names) register(key,node);
        for (const [key,n] of Object.entries(doc.importNames?.[i]||{})) register(key,parent.addresses.get(String(n)));
      }
      const source=(doc.source||'').replace(/^( *#+[ \t]+(?:Subsection|Section))[ \t]*:[ \t]*(.+)$/gim,'$1 ($2):');
      // A split needs inherited vocabulary, but no edges inside imported
      // proofs. Their declarations still run through the same scoped model.
      const p=doc.parsed||globalThis.ADAArgumentParser(source,imports,doc.displays);
      const {rows,numbers}=p;
      // Keep the compiler's actual command numbers. Several proof sentences
      // and nested arguments can all share one physical manuscript line.
      if(measure)try{
        const {lines,numbers:addresses,map,blocks}=p.proofPlan(rows);
        for(const {g,begin} of blocks)if(g.attached&&lines[begin]==='Proof')
          lines[begin]='Proof !checking @'+rows[g.claim].n;
        const declarations={lines:[],numbers:[],theorems:[]};
        for(const [i,r] of rows.entries()){
          if(r.paragraph||r.depth||['proof','prooflink'].includes(r.cmd))continue;
          declarations.lines.push(lines[map[i].at].replace(/^Introduce !claim /,'Introduce '));
          declarations.numbers.push(r.n);
          if(['theorem','lemma','corollary','proposition','conclusion','conclude','introduce'].includes(r.cmd))
            declarations.theorems.push(String(r.n));
        }
        book.declarations=declarations;
        const context=(doc.imports||[]).map((id,i)=>{
          const origin=books.get(id);
          if(!origin?.declarations)throw Error('Missing source');
          return {...origin.declarations,id,alias:doc.aliases?.[i]||namedKey(origin.doc.title),
            title:origin.doc.title,names:doc.importNames?.[i]||{},branch:origin.doc.branch};
        });
        plans.push({id:doc.id,lines,numbers:addresses,imports:context,replayLines:doc.replayLines,
          boolean:doc.boolean,branch:doc.branch});
      }catch{
        warnings.push('Could not prepare complexity for '+doc.title+'.');
      }
      const branch=doc.branch&&rows.findIndex(r=>r.cmd==='theory'&&r.stamp===doc.branch);
      const include=doc.branch?new Set([branch,...(rows[rows[branch]?.end]?.bases||[])]):null;
      const many=rows.filter(r=>!r.depth&&['argument','theory'].includes(r.cmd)&&(!include||include.has(r.root))).length>1;
      const heads=new Map(),contexts=new Map(),roots=new Map(),local=new Map();
      // The editor gives a completed paragraph its own private argument
      // address. Preserve that distinction when a later step cites the
      // proof itself, whose parameters may differ from the theorem's.
      const proofNumbers=new Set(Array.from(source.matchAll(/@(\d+)(?!\d|\.\d)/g),m=>m[1]));
      const completed=new Map();
      const scope=(parent,env)=>({parent,env:new Map(env)});
      let chapter=scope(root,imported),proof,unresolved=0;
      const meta=(r,line)=>({docId:doc.id,stamp:r.stamp||'',line,address:r.n});
      const outer=(r)=>contexts.get(r.owner)||chapter;
      function heading(r,path,fallback) {
        const marker=r.cluster;
        if (marker) {
          const parent=heads.get(path?.parent?.index)||fallback;
          const title=marker.title;
          const n=add(parent,marker.kind==='Subsection'?'subsection':'section',title,r.line.text,meta(r,r.line.number));
          heads.set(r.line.number-1,n);
        }
        return heads.get(path?.index)||fallback;
      }
      function proofParent(path,frame) {
        for (let part=path;part;part=part.parent) {
          const head=proof.heads.get(part.index);
          if (head?.frame===frame) return head.node;
        }
        return frame.parent;
      }
      function cite(node,command,data,k) {
        for (const ref of references(command)) {
          let target;
          if (ref.step) {
            const step=p.stepByLabel(rows,data[k],ref.step);
            if (step&&p.citationOptions(data,k).some(e=>!e.prefix&&data[e.index]?.n===step.n))
              target=local.get(step.n);
          }
          else if (ref.name) target=names.get(ref.name)||inheritedNames.get(ref.name);
          else if (ref.prefix) target=aliases.get(ref.prefix)?.addresses.get(ref.num);
          else if (completed.has(ref.num)) {
            const prior=completed.get(ref.num);
            if (prior.root===data[k].beforeRoot||data[k].bases?.includes(prior.root)) target=prior.node;
          }
          else if (!data[k].clean.includes('@')||p.citationOptions(data,k,'@'+ref.num,true).length)
            target=local.get(ref.num);
          if (!target) { unresolved++;continue; }
          link(node,components.get(target)?.[ref.part-1]||target);
        }
      }
      // Each proof scope starts with its inherited vocabulary and only
      // gains names as statements are read. Reuse the set while unchanged.
      const vocabularies=new WeakMap();
      function uses(node,text,env,bindings=[]) {
        if (doc.declarationsOnly||!text||!env.size) return;
        let names=vocabularies.get(env);
        if(!names||names.size!==env.size)vocabularies.set(env,names=new Set(env.keys()));
        const locals=bindings.concat(binders(p,text));
        for (const m of p.readFormulatorPatterns(text,names,names)) {
          if (locals.some(b=>b.token===m.token&&b.lead<=m.from&&m.from<b.limit)) continue;
          link(node,env.get(m.token),'formulator');
        }
      }
      function lineNode(r,data,k,parent,env,line,display) {
        const role=p.resultKind(r);
        const kind=role==='notation'||role==='definition'||role==='axiom'?'axiom':
          role==='assume'?'assumption':r.depth||r.physical!=null||role==='conclude'||role==='conclusion'&&!r.theory?'conclusion':'theorem';
        const caption=role==='introduce'&&!r.depth&&r.physical==null?'Definition':p.citationLabels[role]||r.cmd;
        const title=display||(caption+' '+(numbers.stamp(r)||r.stamp));
        const node=add(parent,kind,title+(r.name?' · '+r.name:''),r.raw||r.line.text,meta(r,line));
        if (!visitEdge&&!r.depth&&r.physical==null&&p.citationLabels[r.cmd]&&r.cmd!=='proof'){
          node.declaration=true;
          if(root.depthLimits&&r.theory&&['theorem','lemma','proposition','corollary','conclusion'].includes(role))
            node.classifiable=true;
          node.statementText=(r.clean||'').replace(/^[\w-]+\s*:?\s*/,'');
          node.statementUnits=node.proofUnits=node.complexityUnits=null;
        }
        if (r.waiting||r.malformed) return node;
        let command=p.commandAt(data,k).trim();
        // Some saved, shortened paragraphs still carry the author's former
        // dotted labels. Only recover a uniquely marked, visible earlier
        // sentence, and never change the source or its checker addresses.
        if (command.startsWith('!citation-error [')&&r.tags?.length) {
          const visible=p.citationOptions(data,k,'mark');
          const tags=r.tags.map(tag=>{
            const hits=visible.filter(e=>!e.prefix&&data[e.index].mark?.num===tag.num);
            return hits.length===1?{...tag,num:hits[0].stamp}:tag;
          });
          const copy=data.slice(0,k);
          copy.push({...r,tags});
          command=p.commandAt(copy,k).trim();
        }
        if (r.open&&r.path?.length===1&&r.claim>=0&&/we are given/i.test(command))
          command=p.orderedProofPremise(command,p.commandAt(rows,r.claim));
        if (command.startsWith('!')) { unresolved++;command=r.clean; }
        // Search hints are prospective. Count references in written proof
        // applications, never a request to search for a proof of the claim.
        if (r.easy||r.rest) return node;
        const body=command.replace(/^[\w-]+\s*:?\s*/,'').replace(/^!choose\s+/,'').split(/\s+by\s+using\s+/i)[0];
        if(!doc.declarationsOnly)cite(node,body,data,k);
        const colon=p.conclusionColon(body);
        const at=body.search(/\s+(?:by|from)\s+(?=[@$]|(?:Step|Assumption|Conclusion|Argument)\s+\d)/i);
        const application=/^(?:by|as in|from)\s+|^[@$]/i.test(body);
        const result=colon>=0?body.slice(colon+1).trim():application?'':at>=0?body.slice(0,at):body;
        const inputs=colon>=0?body.slice(0,colon):application?body:at>=0?body.slice(at):'';
        if (inputs) uses(node,inputs.replace(/\b(?:taking|keeping|in order)\s+[\d, ]+/gi,',')
          .replace(/\bfor\s+(?!any\b|all\b|some\b)[^, ]+/gi,','),env);
        if(!result){
          // An abbreviated application can export witnesses without
          // spelling out the resulting facts. Later uses cite this line.
          const outputs=inputs.match(/\s+as\s+([\p{L}\p{N}_′']+(?:\s*,\s*[\p{L}\p{N}_′']+)*)\s*$/iu);
          if(outputs)for(const name of outputs[1].split(/\s*,\s*/))
            if(!env.has(name))env.set(name,node);
          return node;
        }
        const parts=statement(p,r,result,env);
        const assumption=kind==='axiom'||kind==='assumption';
        let children=[node];
        if (parts.length>1) {
          node.cluster=true;
          children=parts.map(({token,text,direction},i)=>add(node,token?
            (assumption?'axiomFormulator':'theoremFormulator'):(assumption?'assumption':'conclusion'),
            '#'+(i+1)+' · '+(direction||text),text,{...meta(r,line),component:true,part:i+1}));
          components.set(node,children);
        }
        // All declarations in a statement are simultaneous, including a new
        // symbol introduced by an equation or a named witness.
        for (const [i,part] of parts.entries()) if (part.token) {
          const target=children[i];
          target.token=part.token;
          if (!env.has(part.token)) {
            env.set(part.token,target);
            if (!r.depth&&r.physical==null) pins.set(part.token,target);
          } else link(target,env.get(part.token),'formulator');
        }
        for (const [i,part] of parts.entries()) if (!part.token)
          uses(children[i],part.text,env,part.bindings);
        return node;
      }

      for (const [i,r] of rows.entries()) {
        if (r.hidden||include&&!include.has(r.root)) continue;
        if (doc.declarationsOnly&&(r.depth||r.paragraph||r.cmd==='prooflink')) continue;
        const line=i+1;
        if (r.cmd==='argument'||r.cmd==='theory') {
          const title=r.name||r.clean.replace(/^(?:argument|theory)\s*:?\s*/i,'').trim()||r.cmd+' '+r.stamp;
          const node=many?add(root,'subargument',title,r.line.text,meta(r,line)):root;
          chapter=scope(node,imported);
          roots.set(i,chapter);
          continue;
        }
        if (r.cmd==='inherit') {
          const base=roots.get(r.inherit);
          if (base) mergeVocabulary(chapter.env,base.env);
          continue;
        }
        if (r.cmd==='prooflink') {
          const [claim,target]=p.referenceSites(rows,i);
          const address=e=>e?.prefix?aliases.get(e.prefix)?.addresses.get(e.ref.slice(1+e.prefix.length)):local.get(rows[e?.index]?.n);
          link(address(claim?.target),address(target?.target));
          continue;
        }
        const context=outer(r);
        if (r.paragraph) {
          const g=r.paragraph;
          if (i===g.start) {
            const base=local.get(rows[g.claim]?.n)||heads.get(r.cursor?.top?.clusters?.index)||chapter.parent;
            const separate=!g.attached||g.closed&&proofNumbers.has(g.number);
            const parent=separate?add(base,'subargument','Argument '+g.stamp,r.line.text,meta(r,line)):base;
            proof={data:p.stepContext(rows,g),scopes:new Map(),heads:new Map(),base:scope(parent,chapter.env)};
            // Outputs are available after the proof. Its own Introduce or
            // witness step must introduce the local name independently.
            if (g.attached) for (const output of components.get(base)||[])
              if (output.token&&proof.base.env.get(output.token)===output) proof.base.env.delete(output.token);
          }
          if (r.cluster) {
            const frame=proof.scopes.get(r.steps[0]?.path.at(-1))||proof.base;
            const parent=proofParent(r.proofClusters?.parent,frame);
            const kind=r.cluster.kind==='Subsection'?'subsection':'section';
            const node=add(parent,kind,r.cluster.title,r.line.text,meta(r,line));
            proof.heads.set(i,{frame,node});
          }
          for (const step of r.steps) {
            if (step.comment||step.argumentContinuation||step.argumentMarker==='header'||step.cmd==='qed'||!step.cmd) continue;
            const k=step.index;
            const display=visitEdge?'':p.stepDisplay(rows,step);
            const path=step.path;
            let frame=proof.scopes.get(path.at(step.open?-2:-1))||proof.base;
            // A proof part may start before a subargument or inside it.
            // Respect both ranges while they coincide, and keep the proof
            // scope authoritative if one of them ends before the other.
            const part=proofParent(r.proofClusters,frame);
            let node;
            if (step.open) {
              const name=step.namedProof||'Subargument '+display.replace(/^(?:Step|Assumption) /,'');
              const child=add(part,'subargument',name,step.raw,{docId:doc.id,line,address:step.namedProof||step.argumentMarker?step.n:step.n+'.0'});
              frame=scope(child,frame.env);
              proof.scopes.set(path.at(-1),frame);
              if (step.namedProof||step.argumentMarker==='open') { node=child;node.stamp=step.stamp; }
            }
            if (!node) node=lineNode(step,proof.data,k,step.open?frame.parent:part,frame.env,line,display);
            local.set(step.n,node);
          }
          if (i===g.end) {
            if (g.closed&&proofNumbers.has(g.number))
              completed.set(g.number,{root:r.root,node:proof.base.parent});
            proof=null;
          }
          continue;
        }
        const path=r.cmd==='proof'?r.cursor?.top?.up?.clusters:r.cursor?.top?.clusters;
        const parent=heading(r,path,context.parent);
        if (r.cluster||!r.cmd||r.cmd==='qed'||r.comment) continue;
        let node;
        if (r.cmd==='proof') {
          const claim=rows[i-1];
          const owner=claim&&['theorem','lemma','proposition','corollary','introduce'].includes(claim.cmd)&&
            /^\s*Proof\b/i.test(r.line.text)?local.get(claim.n):null;
          node=add(owner||parent,'subargument',r.name||!visitEdge&&p.stepDisplay(rows,r)||'Argument '+r.stamp,r.line.text,meta(r,line));
          contexts.set(i,scope(node,context.env));
        } else node=lineNode(r,rows,i,parent,context.env,line,visitEdge?'':p.stepDisplay(rows,r));
        local.set(r.n,node);
        if (!r.depth) {
          addresses.set(r.n,node);
          if (r.name) putName(names,namedKey(r.name),node);
        }
      }
      mergeVocabulary(pins,imported);
      if (unresolved) warnings.push(doc.title+' · '+unresolved+' unresolved citation'+(unresolved===1?'':'s'));
    }
    for (const book of books.values()) read(book);
    return {nodes,edges,warnings,plans};
  }
  globalThis.ADAArgumentModel={build};
})();
