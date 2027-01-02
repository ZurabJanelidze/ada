// Locate the justification in "Q(a) from Initial fact by Implication".
// An ordinary occurrence of "by" or "from" is not itself a citation.
function inlineProofStart(rows,i,body=citationBody(rows[i])){
 const {s,start}=body;
 if(rows[i].cmd==='introduce'||!/\s(?:from|by)\s/i.test(s)||/^(?:from|by|as\s+in)\s/i.test(s))return -1;
 const refs=referenceSites(rows,i);
 let depth=0,evidence=-1;
 for(const match of s.matchAll(/[()\[\]{}⟨⟩]|(?<!\S)(from|by)\s+/gi)){
   if(!match[1]){depth+='([{⟨'.includes(match[0])?1:-1;continue}
   if(depth||refs.some(h=>h.from<=start+match.index&&start+match.index<h.to))continue;
   const tail=match.index+match[0].length;
   const selector=s.slice(tail).match(/^(?:speciali[sz]ing\s+)?(?:(?:the\s+)?[\w-]+\s+(?:direction|part)\s+of\s+)?/i)[0];
   const at=tail+selector.length;
   // The reader resolves titles and numbered statements. Margin addresses
   // and extension rules are already in checker form, with no citation site.
   if(refs.some(h=>h.target&&h.from===start+at)||
      /^(?:@(?:[A-Za-z_]\w*\.)?\d+(?:\.\d+)*|\$[A-Za-z_]\w*(?:\.\w+)?)(?:#\d+)?(?=$|[\s,])/i.test(s.slice(at))){
     const prefix=s.slice(0,evidence<0?match.index:evidence).replace(/,?\s*$/,'');
     return prefix&&!/^that$/i.test(prefix)?prefix.length:-1;
   }
   // "from P(a) by Implication" may give its premise literally.
   if(match[1].toLowerCase()==='from')evidence=match.index;
 }
 return -1
}

// Both presentation and proof removal need the same ownership rules.
// Return physical rows and inline spans without modifying the manuscript.
function inlineProofSpans(rows,i){
 const body=citationBody(rows[i]),{s,start}=body;
 const suffix=inlineProofStart(rows,i,body);
 if(suffix>=0){
   const that=s.match(/^that\s+/i),spans=[];
   if(that)spans.push({from:start,to:start+that[0].length});
   spans.push({from:start+suffix,to:start+s.length});
   return spans
 }
 if(/\.\s+The\s+proof\s+is\s+easy\b/i.test(s)){
   const parts=proofSentences(s,true);
   if(parts.length===2&&easyLead.test(parts[1].text))
     return [{from:start+parts[0].to,to:rows[i].line.to-rows[i].line.from}]
 }
 // A citation alone cannot be omitted without losing the assertion.
 const prefix=proofPrefixLength(s);
 return prefix<0?null:prefix?[{from:start,to:start+prefix}]:[]
}
function proofExtents(rows,onlyClaims){
 const removed=new Set(),claims=new Set(),skipped=new Set(),changes=[];
 let explicit=false;
 for(const [i,r] of rows.entries()){
   if(r.hidden||r.depth||r.waiting||rows[r.root]?.cmd==='argument')continue;
   if(r.cmd==='proof'||r.cmd==='prooflink'||isSearch(r.cmd)){explicit=true;continue}
   if(!proofClaim(r)||onlyClaims&&!onlyClaims.has(i))continue;
   const g=r.proofGroup;
   if(g?.attached){
     // Leading notes belong to the statement. Keep them visible even
     // when the observation's following proof is hidden.
     const first=g.steps.find(s=>!s.comment||s.announcement||s.sectionMarker)?.physical??g.start;
     for(let j=first;j<=g.end;j++){
       // A missing QED can make the reader include the next vocabulary
       // declaration. Never erase it or assume the text after it is proof.
       if(!g.closed&&rows[j].steps[0]?.cmd==='notation')break;
       removed.add(j);
     }
     claims.add(i);
   }
   const spans=inlineProofSpans(rows,i);
   if(!spans){skipped.add(i);continue}
   for(const span of spans){
     changes.push({from:r.line.from+span.from,to:r.line.from+span.to,insert:''});
     claims.add(i)
   }
 }
 if(explicit){
   // Use the checker's ownership rules. An argument can precede its
   // theorem and be attached later by a separate "Proof of ... by ...".
   const plan=proofPlan(rows),layout=localLayout(rows,plan);
   const numbers=new Map(rows.map((r,i)=>[r.n,i]));
   for(const u of layout.units){
     // A detached search request is not a written proof. Only process
     // explicit blocks owned by one of the selected statements.
     if(onlyClaims&&!onlyClaims.has(u.claim))continue;
     const r=rows[u.claim];
     if(r.depth||r.hidden||rows[r.root]?.cmd==='argument')continue;
     if(proofClaim(r)){
       for(const j of u.rows){
         if(j===u.claim||rows[j].paragraph)continue;
         // An unfinished explicit block may run to the end of the file.
         if(rows[j].cmd==='proof'&&rows[rows[j].end]?.cmd!=='qed'){skipped.add(u.claim);break}
         removed.add(j);claims.add(u.claim);
       }
     }else if(isSearch(r.cmd)){
       // A request for a conjecture or a single component need not be
       // grouped with it for checking. Preserve a standalone Prove formula.
       const match=/^\s*(?:Prove|Compute)\s+@([\d.]+)(?:#\d+)?(?:\s+by\s+using\b|$)/i.exec(plan.lines[u.head]);
       const target=match&&numbers.get(match[1]);
       if(target!=null&&(proofClaim(rows[target])||rows[target].cmd==='conjecture')){
         removed.add(u.claim);claims.add(u.claim);
       }else skipped.add(u.claim);
     }
   }
 }
 return {removed,claims,skipped,changes}
}

// Prepare one undoable source edit. Keep the surviving statements in place
// so the editor's normal heading and reference filters can track them.
function allProofDeletions(doc,onlyClaims=null){
 const rows=structure(doc).rows;
 // Bulk removal keeps introductions. Deleting the definition in Notebook
 // explicitly selects its heading and must also remove the introduction.
 if(!onlyClaims)onlyClaims=new Set(rows.flatMap((row,i)=>row.cmd==='introduce'?[]:[i]));
 const {removed,claims,skipped,changes}=proofExtents(rows,onlyClaims);
 // Two claims can point at the same explicit argument. In a partial
 // deletion remove only the selected links while another still needs it.
 if(onlyClaims&&removed.size)for(const [i,row] of rows.entries()){
   if(row.cmd!=='prooflink'||removed.has(i))continue;
   const target=referenceSites(rows,i)[1]?.target;
   if(!target||target.prefix||!removed.has(target.index))continue;
   const argument=rows[target.index];
   if(argument.cmd==='proof')for(let j=target.index;j<=argument.end;j++)removed.delete(j)
 }
 // Paragraphs include their own headings, even before the first deduction.
 // The explicit proof layout lists only formal lines, so use its matched
 // QED to include local section markers without crossing into the theory.
 let explicitEnd=-1;
 for(const [i,r] of rows.entries()){
   const selected=removed.has(i);
   if(!selected&&i>=explicitEnd)continue;
   if(selected&&r.cmd==='proof')explicitEnd=Math.max(explicitEnd,r.end);
   const marker=clusterMarker(r.line.text,true);
   if(!marker&&(!selected||!r.line.text.trim()||isComment(r.line.text)))continue;
   // Preserve ordinary notes, but never turn a deleted heading into a note.
   const notes=!marker&&r.steps?.filter(s=>s.comment).map(s=>s.raw);
   if(notes?.length)changes.push({from:r.line.from,to:r.line.to,insert:'// '+notes.join(' ')});
   else{
     const previous=changes.at(-1);
     if(previous?.insert===''&&previous.to===r.line.from-1)previous.to=r.line.to;
     else changes.push({from:Math.max(0,r.line.from-1),to:r.line.to,insert:''});
   }
 }
 changes.sort((a,b)=>a.from-b.from);
 if(changes[0]?.from===0&&changes[0].to<doc.length)changes[0].to++;
 return {changes,claims,count:claims.size,skipped:skipped.size}
}

// In "By Axiom 1.2: P." keep P. A citation alone cannot be removed
// without also losing the assertion.
function proofPrefixLength(s){
 if(!/^(?:by\s|as\s+in\s|@)/i.test(s))return 0;
 const colon=conclusionColon(s);
 if(colon<0||!s.slice(colon+1).trim())return -1;
 return colon+1+s.slice(colon+1).match(/^\s*/)[0].length
}
