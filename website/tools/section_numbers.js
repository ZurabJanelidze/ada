// Named theories have a public address space of their own. Numeric stamps
// and @ addresses still identify the checked rows and private proof steps.
function sectionLetter(index){
 let text='';
 while(index>0){
   index--;
   text=String.fromCharCode(65+index%26)+text;
   index=Math.floor(index/26)
 }
 return text
}
function publicNumber(row){return row.sectionNumber??row.stamp}
// These are manuscript commands. A leading tab is still a literal note.
// Captions can contain parentheses and embedded mathematical expressions.
function sectionMarker(text){
 const open=/^ *(Section|Subsection)[ \t]+\((.+)\)[ \t]*\.[ \t]*$/i.exec(text);
 const end=!open&&/^ *End[ \t]+(Section|Subsection)[ \t]*\.[ \t]*$/i.exec(text);
 if(!end&&!open?.[2].trim())return null;
 const kind=/^sub/i.test((open||end)[1])?'Subsection':'Section';
 if(end)return {kind,formal:true,closing:true};
 const title=open[2].trim();
 return {kind,formal:true,level:kind==='Section'?1:3,title,titleFrom:text.indexOf(title,text.indexOf('(')+1)}
}
function sectionContains(origin,target){
 return !origin||origin===target||!!target&&origin===target.replace(/\d+$/,'')
}
function sectionExport(kind){
 return ['theorem','lemma','corollary','proposition','conclusion','conclude','proof','introduce','prove','compute'].includes(kind)
}
// A local declaration is a premise, not something to offer as an
// established result across a boundary. The checker handles extraction.
function sectionVisible(r,here){
 return !r.sectionPath||r.root===here.beforeRoot&&sectionContains(r.sectionPath,here.sectionPath)||sectionExport(r.cmd)
}
function sectionPins(group,path){
 if(!path||!group?.sectionDeclarations)return group;
 const byPath=group.views??=new Map();
 if(!byPath.has(path)){
   const view={...group,own:new Map(group.own),all:new Map(group.all),env:null};
   for(const [area,pins] of group.sectionDeclarations){
     if(!sectionContains(area,path))continue;
     for(const [name,pin] of pins){
       const scoped={...pin,group:view};
       view.own.set(name,scoped);
       view.all.set(name,scoped)
     }
   }
   byPath.set(path,view)
 }
 return byPath.get(path)
}
function sectionBaseOps(frame){
 let scope=frame.sectionLabels;
 while(scope?.parent?.level)scope=scope.parent;
 return scope?.ops??frame.ops
}
function sectionAlias(text){
 const requested=text.replace(/^Extract\s+from\s+Theory\s+/i,'').trim();
 if(importedSource.has(requested+'.'))return requested;
 const aliases=[];
 for(const [prefix,rows] of importedSource){
   if(rows.some(row=>row.cmd==='theory'&&row.sectionTheory===requested))aliases.push(prefix.slice(0,-1))
 }
 return aliases.length===1?aliases[0]:requested
}
function namedTheory(text){
 const m=/^(\s*Theory)\s+(?:\((.+)\)|([^\s\d(:][^.]*))\.\s*$/i.exec(text);
 if(!m)return;
 const name=(m[2]||m[3]).trim();
 if(!name)return;
 const from=m[1].length+text.slice(m[1].length).search(/\S/);
 return {command:m[1],name,number:'',namedTheory:true,section:true,
   from,to:text.trimEnd().length-1,end:text.trimEnd().length}
}
// Each cursor holds an immutable counter snapshot. Inserting a sentence
// in one subsection never advances the counter for a sibling.
function sectionRow(frame,row,marker,root){
 const boundary=marker&&!marker.proofPart&&['Section','Subsection'].includes(marker.kind);
 if(boundary&&(marker.formal||root?.sectionTheory&&!row.depth)){
   row.sectionBoundary=true;
   row.cmd=((marker.closing?'End ':'')+marker.kind).toLowerCase();
   // Legacy numbered manuscripts have outline headings, with no scope.
   row.sectionCommand=''
 }
 if(row.depth)return;
 if(isRoot(row.cmd)&&!row.waiting){
   frame.sectionLabels=null;
   if(row.cmd==='theory'&&row.heading?.namedTheory){
     row.sectionCommand='Theory !named '+row.name;
     row.sectionNumber='';
     row.sectionTheory=row.name;
     frame.sectionLabels={level:0,number:'',count:0,children:0}
   }
   return
 }
 if(!frame.sectionLabels||!root?.sectionTheory)return;
 row.sectionTheory=root.sectionTheory;
 if(row.cmd==='extract from theory'&&!row.waiting)
   row.sectionCommand='Extract from Theory '+sectionAlias(row.clean);
 if(row.cmd==='qed'){frame.sectionLabels=null;return}
 let scope=frame.sectionLabels;
 if(boundary){
   const level=marker.kind==='Section'?1:2;
   while(scope.level>=level){
     frame.ops=scope.ops;
     frame.reserved=scope.reserved;
     scope=scope.parent
   }
   if(marker.closing){
     row.sectionCommand='End '+marker.kind
   }else{
     row.sectionCommand=marker.kind+' '+marker.title;
     scope={...scope,children:scope.children+1};
     const number=level===1?sectionLetter(scope.children):
       scope.level===1?scope.number+scope.children:'A'+scope.children;
     row.sectionLabel=number;
     scope={parent:scope,level,number,children:0,count:0,ops:frame.ops,reserved:frame.reserved}
   }
 }else if(row.stamp){
   scope={...scope,count:scope.count+1};
   row.sectionNumber=(scope.number?scope.number+'.':'')+scope.count
 }
 row.sectionPath=scope.number;
 frame.sectionLabels=scope
}
// Qualified references can be written as Source.Theorem A1.3,
// Theorem Source.A1.3 or Source.A1.3. An alias on an imported edition
// remains its actual wire address. Never resolve by a bare row index.
const sectionReferencePattern=/^(?:([A-Za-z_]\w*)\.(?!\d))?(?:(Theorem|Lemma|Proposition|Corollary|Axiom|(?:Theorem|Axiom)-Definition|Definition|Introduce|Conclusion|Conclude|Assume|Assumption|Argument|Proof|Prove|Compute|Goal|Conjecture)\s+)?(?:([A-Za-z_]\w*)\.(?!\d))?([A-Z]+\d*\.[1-9]\d*|[1-9]\d*)(?![\w]|\.\d)/i;
function sectionReference(text){
 const m=sectionReferencePattern.exec(text);
 if(!m)return;
 const [,prefix,label,qualifier,address]=m;
 if(!label&&!address.includes('.')||prefix&&qualifier)return;
 if(!label&&!prefix&&!qualifier&&!/^[A-Z]+\d*\./.test(address))return;
 return {raw:m[0],label,number:address.toUpperCase(),theory:prefix||qualifier}
}
function sectionMatches(site,entries){
 let matches=entries.filter(o=>o.sectionNumber===site.number&&(!site.label||labelMatches(o,site.label)));
 if(site.theory){
   const exact=matches.filter(o=>o.prefix===site.theory+'.');
   return exact.length?exact:matches.filter(o=>o.sectionTheory===site.theory||
     o.sectionTheory?.replace(/\s+/g,'_')===site.theory)
 }
 // The local edition wins over ancestors, ancestors over imports.
 const local=matches.filter(o=>!o.prefix&&!o.otherTheory&&!o.ancestor);
 if(local.length)return local;
 const inherited=matches.filter(o=>o.ancestor);
 return inherited.length?inherited:matches.filter(o=>!o.otherTheory)
}
function sectionHit(site,entries){
 const matches=sectionMatches(site,entries),target=matches.length===1?matches[0]:null;
 return {target,kind:'number',raw:site.raw,error:target?'':matches.length?
   '“'+site.raw+'” is ambiguous. Qualify it with the theory name.':
   'No earlier result called “'+site.raw+'” is visible here.'}
}
