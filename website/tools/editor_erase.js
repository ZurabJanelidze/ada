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
function proofExtents(rows,onlyClaims){
 const removed=new Set(),claims=new Set(),skipped=new Set(),changes=[];
 let explicit=false;
 for(const [i,r] of rows.entries()){
   if(r.hidden||r.depth||r.waiting||rows[r.root]?.cmd==='argument')continue;
   if(r.cmd==='proof'||r.cmd==='prooflink'||isSearch(r.cmd)){explicit=true;continue}
   if(!proofClaim(r)||onlyClaims&&!onlyClaims.has(i))continue;
   const g=r.proofGroup;
   if(g?.attached){
     for(let j=g.start;j<=g.end;j++){
       // A missing QED can make the reader include the next vocabulary
       // declaration. Never erase it or assume the text after it is proof.
       if(!g.closed&&rows[j].steps[0]?.cmd==='notation')break;
       removed.add(j);
     }
     claims.add(i);
   }
   // A one-line derivation may spell out its result after a colon. If
   // only the citation is present, erasing it would lose the statement.
   const body=citationBody(r),{s,start}=body;
   const suffix=inlineProofStart(rows,i,body);
   if(suffix>=0){
     const from=r.line.from+start,that=s.match(/^that\s+/i);
     if(that)changes.push({from,to:from+that[0].length,insert:''});
     changes.push({from:from+suffix,to:from+s.length,insert:''});
     claims.add(i);continue
   }
   if(/\.\s+The\s+proof\s+is\s+easy\b/i.test(s)){
     const parts=proofSentences(s,true);
     if(parts.length===2&&easyLead.test(parts[1].text)){
       changes.push({from:r.line.from+start+parts[0].to,to:r.line.to,insert:''});
       claims.add(i);
     }
   }
   const prefix=proofPrefixLength(s);
   if(prefix<0)skipped.add(i);
   if(prefix>0){
     const from=r.line.from+start;
     changes.push({from,to:from+prefix,insert:''});
     claims.add(i);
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
 const {removed,claims,skipped,changes}=proofExtents(rows,onlyClaims);
 // Paragraphs include their own headings, even before the first deduction.
 // The explicit proof layout lists only formal lines, so use its matched
 // QED to include local section markers without crossing into the theory.
 let explicitEnd=-1;
 for(const [i,r] of rows.entries()){
   const selected=removed.has(i);
   if(!selected&&i>=explicitEnd)continue;
   if(selected&&r.cmd==='proof')explicitEnd=Math.max(explicitEnd,r.end);
   const marker=clusterMarker(r.line.text);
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
