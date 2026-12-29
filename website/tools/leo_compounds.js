// A sentence has a manuscript order and a proof order. Keep the actual
// spans in both. No expression is ever copied into a second assumption.
function leoSourceSteps(row){
 const steps=row.steps;
 return steps?.some((s,i)=>i&&s.from<steps[i-1].from)?steps.slice().sort((a,b)=>a.from-b.from):steps
}

// A paired cue is required. In particular, “if”, “then” and “for any”
// inside a statement must stay in the statement reader.
function leoLeadPattern(...variants){
 return new RegExp('^(?:'+variants.map(v=>v.source).join('|')+')\\b','i')
}
// A modal or sequencing word has no proof role by itself. Read it only
// together with a verb. The second verb may share the first one's subject,
// as in “We first suppose ... and then conclude ...”.
function leoClauseVerb(verb,conditional=false){
 const sequence=/(?:(?:first(?:ly)?|initially|next|then|now|finally|lastly|subsequently|afterwards?|thus|therefore|hence|so|consequently|accordingly|as\s+a\s+result|in\s+particular|to\s+begin\s+with)[,:]?\s+)?/;
 const subject=/(?:(?:we|i|one|let\s+us|let['’]s)\s+)?/;
 const modifiers=/(?:(?:can|could|may|might|must|shall|should|will|would|are\s+able\s+to|have\s+to|first(?:ly)?|next|then|now|finally|also|further|moreover|initially|subsequently|therefore|thus|hence|consequently|immediately|directly|clearly|necessarily|simply|temporarily|freely|safely|in\s+turn)\s+){0,5}/;
 return new RegExp((conditional?/(?:if\s+(?=we\s|i\s|one\s))?/.source:'')+
   sequence.source+subject.source+modifiers.source+verb.source)
}
const leoClauseLeads=[
 ['assume',leoLeadPattern(
   /(?:(?:by|on|upon|while|after|when|also)\s+)?(?:(?:first|initially|temporarily|simply)\s+)?(?:assuming|supposing|presuming)(?:\s+(?:also|further|now|that))?(?:\s+that)?/,
   leoClauseVerb(/(?:assume|suppose|presume|consider|take\s+as\s+given)(?:\s+(?:first|now|also|further|moreover))?(?:\s+that)?/,true),
   /(?:granted|provided)(?:\s+that)?/,
   /(?:working\s+)?(?:under|with|on|from|given|based\s+on|starting\s+from|subject\s+to|making|using|taking)\s+(?:(?:an?|the|our|this|additional|further)\s+)*(?:assumption|hypothesis|premise|supposition|condition)(?!\s+\d+\b)(?:\s+(?:that|of))?/,
   /(?:by\s+)?taking\s+(?:it\s+)?as\s+given(?:\s+that)?/,
   /(?:by\s+)?taking(?=\s+\S[^,;]*?\s+as\s+(?:given|an?\s+(?:assumption|hypothesis|premise))\b)/,
   /(?:given|(?:if\s+)?we\s+are\s+given)(?:\s+that)?/,/let(?!\s+us\b|['’]s\b)/,/case(?:\s+\d+(?=:))?/
 )],
 ['goal',leoLeadPattern(
   /(?:(?:then|now|next|finally)[,:]?\s+)?(?:(?:our|my|the|a|this)\s+)?(?:(?:next|new|current|remaining)\s+)?(?:goal|aim|objective)\s+(?:here\s+)?(?:is|will\s+be)(?:\s+now)?(?:\s+to)?(?:\s+(?:show|prove|establish|obtain|derive|demonstrate|verify|deduce|conclude|check))?(?:\s+that)?/,
   leoClauseVerb(/(?:want|wish|aim|try|would\s+like|need|seek|intend|hope)(?:\s+to)?(?:\s+(?:show|prove|establish|obtain|derive|demonstrate|verify|deduce|conclude|check))?(?:\s+that)?/),
   /(?:(?:it\s+)?remains\s+|in\s+order\s+)?to\s+(?:show|prove|establish)(?:\s+that)?/
 )],
 ['conclude',leoLeadPattern(
   leoClauseVerb(/(?:get|obtain|deduce|infer|derive|find|see|conclude|know|notice|observe|establish|arrive\s+at|show|prove|demonstrate|verify)(?:\s+that)?/),
   /(?:(?:then|thus|therefore|hence|so|consequently|accordingly|as\s+a\s+result|in\s+particular|now|finally)[,:]?\s+)?(?:we|i)\s+(?:(?:can|may|now|also|then|thus|immediately|therefore|hence|directly|clearly|must|necessarily)\s+)*have(?:\s+that)?/,
   /(?:then\s+|thus\s+|hence\s+|therefore\s+|so\s+)?it\s+(?:(?:now|then|therefore|immediately|clearly)\s+)*(?:follows(?:\s+directly)?|is\s+(?:clear|evident|immediate))(?:\s+that)?/,
   /(?:this|that|which)\s+(?:(?:then|now|also|immediately)\s+)?(?:gives(?:\s+us)?|yields|implies|entails|means|establishes|leads\s+to)(?:\s+that)?/,
   /the\s+(?:conclusion|result|consequence)\s+is(?:\s+that)?/,
   /(?:then|thus|hence|therefore|consequently|so)(?:\s+that)?/
 )],
 ['reason',leoLeadPattern(
   /by|using|via|from|since|because|through|as\s+(?:a\s+(?:result|consequence)\s+of|in)/,
   /(?:according|due|owing|thanks)\s+to|(?:based|relying)\s+on|(?:as\s+)?(?:it\s+)?follows\s+from/,
   /in\s+(?:view|light|consequence)\s+of|on\s+(?:account|the\s+basis)\s+of|with\s+the\s+(?:help|aid)\s+of/,
   /applying|invoking|appealing\s+to|substituting|replacing|instantiating|speciali[sz]ing|citing|restating/
 )]
];
const leoClauseLabel=/^(?:\((?:Assumption|Conclusion|Goal)(?:\s+\d+)?\)|\[[\d.]*\])\s*/;
function leoClauseAt(source,mask,start){
 let from=start;
 const label=source.slice(from).match(leoClauseLabel);
 if(label)from+=label[0].length;
 const tail=mask.slice(from);
 for(const [role,pattern] of leoClauseLeads){
   const m=pattern.exec(tail);
   if(!m||!/^([\s,:]|$)/.test(tail.slice(m[0].length)))continue;
   let leadTo=from+m[0].length;
   if(role==='assume'||role==='conclude'){
     // Keep the precise span of the whole instruction. In particular,
     // “suppose we have ...” introduces no separate conclusion.
     const presentation=/^\s+(?:(?:we|i)\s+have|we\s+are\s+given|i\s+am\s+given|one\s+(?:has|is\s+given))(?:\s+that)?(?=\s+)/i.exec(mask.slice(leadTo));
     if(presentation)leadTo+=presentation[0].length;
     if(role==='assume'){
       const arbitrary=/^\s+(?:any|(?:an\s+)?arbitrary)(?=\s+\S)/i.exec(mask.slice(leadTo));
       if(arbitrary)leadTo+=arbitrary[0].length
     }
   }
   const bodyFrom=leadTo+(mask.slice(leadTo).match(/^\s*[:,]?\s*/)[0].length);
   return {start,role,leadFrom:from,leadTo,bodyFrom}
 }
}
// When several citations move relative to the conclusion, a single
// shift cannot describe both of them (e.g. "Since A, we get B by C").
function leoCitationOffset(step,hit,offset){
 const c=step.compound,refs=c?.justification?.references;
 if(!refs||refs.length<2)return offset;
 const ref=refs.find(r=>r.commandFrom+c.padding<=hit.from&&hit.from<r.commandTo+c.padding);
 return ref?c.padding+ref.commandFrom-(c.reasonFrom+ref.from):offset
}
// "From P we can conclude Q" may introduce a hypothetical premise. A
// reference or a named rule remains evidence, as does "From P, by ...".
function leoHypotheticalPair(source,clauses){
 if(clauses.length!==2)return false;
 const [first,last]=clauses;
 if(first.role!=='reason'||last.role!=='conclude'||
    !/^from$/i.test(source.slice(first.leadFrom,first.leadTo))||
    !/\b(?:can|may|could)\s+(?:(?:also|now|then|directly)\s+)*(?:conclude|infer|deduce|derive|obtain|establish|show)\b/i.test(source.slice(last.leadFrom,last.leadTo)))return false;
 const premise=source.slice(first.bodyFrom,first.stop).replace(/[,;]\s*$/,'').trim();
 if(/^(?:@|\[|(?:[A-Za-z_]\w*\.)?(?:assumption|conclusion|step|goal|argument|observation|lemma|theorem|proposition|corollary|axiom|definition|rule|the)\s)/i.test(premise))return false;
 return /[=∈∉⊆≠<>→↔∧∨⇒⇔¬$]|\p{L}\w*\(|^\p{L}[\p{N}′']*$|^\{\{/u.test(premise)
}
const leoSequentialConclusion=/\bthen\b.*\bconclude\b/i;
function leoCompoundClauses(source){
 const first=source.match(/^\s*/)[0].length;
 if(!/^[A-Z]/.test(source.slice(first).replace(leoClauseLabel,'')))return;
 const start=source.slice(first).replace(leoClauseLabel,'');
 // Preserve the inverse of Leo's own direct deduction template. In
 // particular "By Assumption 1, we obtain ..." can apply an inference.
 const directTemplate=/^By (?:Assumption|Conclusion|Step) \d+(?:#\d+)?, (?:we obtain|it follows that) /.test(start);
 if(/^(?:We have shown|Prove)\b/i.test(start))return;
 const mask=leoReasonMask(source);
 const head=leoClauseAt(source,mask,first);
 if(!head)return;
 const clauses=[head];
 // Scan only top-level word starts. In a reason, e.g. "by replacing x
 // by y in Axiom 1", the second "by" belongs to the same justification.
 for(const gap of mask.matchAll(/(?:\s+|[,;]\s*)(?:and\s+)?/gi)){
   const start=gap.index+gap[0].length,prev=clauses.at(-1);
   if(start<=prev.bodyFrom||start>=mask.length)continue;
   const next=leoClauseAt(source,mask,start);
   if(!next||next.role===prev.role)continue;
   const lead=mask.slice(next.leadFrom,next.leadTo);
   const before=mask.slice(prev.bodyFrom,gap.index).trimEnd();
   if(!before||!before.replace(/[,;]+$/,'').trim())continue;
   const boundary=/[,;]\s*$/.test(mask.slice(Math.max(0,gap.index-1),start))||/[,;]/.test(gap[0]);
   const and=/\band\s+$/i.exec(gap[0]);
   if(next.role==='conclude'){
     // Preserve language-level conditionals and quantifier bodies.
     if(/^then\b/i.test(lead)&&(/\bif\b/i.test(before)&&!(and&&/\bthen\b/i.test(before))||
        !boundary&&!and&&prev.role!=='assume'))continue;
     if(/\bif\b.*\bthen$/i.test(before))continue;
     if(/^we\s+have\b/i.test(lead)&&/\bfor\s+(?:any|all|every|each)\b/i.test(before))continue;
     if(!boundary&&!and&&/^(?:so|thus|which|that|hence|therefore|consequently|notice|observe|infer|derive|show|prove|see|know|find|get|obtain|demonstrate|verify)\b/i.test(lead))continue
   }
   if(next.role==='goal'&&/^(?:in\s+order\s+)?to\s+/i.test(lead)&&!boundary)continue;
   if(next.role==='assume'&&/^(?:given|granted|provided|consider|let|case)\b/i.test(lead)&&!boundary)continue;
   if(next.role==='reason'&&prev.role==='assume'&&!boundary&&
      !clauses.some(c=>c.role==='conclude'||c.role==='goal'))continue;
   if(prev.role==='reason'&&next.role==='assume'&&/^given\b/i.test(lead))continue;
   // Never reinterpret explicit checker syntax as prose.
   if(prev===head&&/^Conclude\b/.test(mask.slice(head.leadFrom))&&
      /^(?:by|as in|from)\b/i.test(before))return;
   // Keep “and then ...” together on the corresponding Fitch line.
   // A label still has to be at the start of its own source slice.
   if(and&&next.role!=='reason'&&next.start===next.leadFrom)
     next.start=next.leadFrom=gap.index+and.index;
   prev.stop=gap.index;
   clauses.push(next)
 }
 if(directTemplate&&clauses.length===2)return;
 if(clauses.length<2){
   // A writer may stop after the first clause or put its conclusion in
   // the next sentence. The same opening must still mean an assumption.
   // Leave plain Assume, Let and the other native instructions untouched.
   const lead=source.slice(head.leadFrom,head.leadTo);
   const observation=head.role==='conclude'&&/^(?:we|i)\s+.+\s+have(?:\s+that)?$/i.test(lead);
   const sequential=head.role==='conclude'&&leoSequentialConclusion.test(lead);
   if(!observation&&!sequential&&(head.role!=='assume'||!/\b(?:assume|suppose|presume|consider)\b/i.test(lead)||
      /^(?:assume|suppose|consider)(?:\s+that)?$/i.test(lead)))return
 }
 if(leoHypotheticalPair(source,clauses))clauses[0].role='assume';
 const roles=clauses.map(c=>c.role);
 const n=role=>roles.filter(v=>v===role).length;
 const pair=roles.join(' ')==='reason conclude reason';
 if(n('reason')>1&&!pair||n('goal')>1||n('conclude')>1||clauses.length>1&&!n('goal')&&!n('conclude'))return;
 // Leave simple goal announcements with search hints and explicit
 // search/deduction commands to their established readers.
 if(clauses.length===2&&roles[1]==='reason'){
   const lead=source.slice(head.leadFrom,head.leadTo);
   const why=source.slice(clauses[1].start).trimEnd();
   if(roles[0]==='goal'||/^Conclude(?:\s+that)?$/i.test(lead)&&/^(?:as in|from)\b/i.test(why)||
      /^by\s+(?:using\b|(?:citation|application of inference|closure of argument|introduction via equality)\.?\s*$)/i.test(why))return
 }
 for(const [j,c] of clauses.entries()){
   c.end=source.slice(0,clauses[j+1]?.start??source.length).trimEnd().length;
   let piece=source.slice(c.bodyFrom,c.stop??c.end).trimEnd().replace(/[.,;]$/,'').trimEnd()
     .replace(/\s*\((?:Goal|Assumption|Conclusion)(?:\s+\d+)?\)$/,'').trimEnd().replace(/\.$/,'');
   if(c.role==='assume'&&/\btaking$/i.test(source.slice(c.leadFrom,c.leadTo)))
     piece=piece.replace(/\s+as\s+(?:given|an?\s+(?:assumption|hypothesis|premise))$/i,'');
   if(!piece)return;
   c.bodyTo=c.bodyFrom+piece.length
 }
 return clauses
}
function leoExpandCompounds(parts){
 for(const row of parts){
   for(let i=row.length-1;i>=0;i--){
     const item=row[i];
     if(item.comment||item.argumentMarker||item.argumentContinuation||item.argumentList||item.argumentText||item.bullet)continue;
     const source=item.text,clauses=leoCompoundClauses(source);
     if(!clauses)continue;
     const reasons=clauses.filter(c=>c.role==='reason'),why=reasons.at(-1);
     const prefix=reasons.length===2&&reasons[0];
     const target=clauses.find(c=>c.role==='conclude')||clauses.find(c=>c.role==='goal');
     const ordered=clauses.filter(c=>c.role!=='reason').sort((a,b)=>(b.role==='assume')-(a.role==='assume'));
     const entries=ordered.map(c=>{
       let {start,end}=c;
       const reason=c===target&&why;
       const detached=reason&&Math.abs(clauses.indexOf(c)-clauses.indexOf(reason))>1;
       if(reason&&!detached){start=Math.min(start,reason.start);end=Math.max(end,reason.end)}
       if(prefix)start=prefix.start;
       const compound={role:c.role,leadFrom:c.leadFrom-start,leadTo:c.leadTo-start,
         bodyFrom:c.bodyFrom-start,bodyTo:c.bodyTo-start};
       if(prefix)Object.assign(compound,{prefix:source.slice(prefix.leadFrom,prefix.bodyTo),
         prefixFrom:prefix.leadFrom-start,prefixTo:prefix.bodyTo-start});
       if(reason)Object.assign(compound,{reason:source.slice(reason.leadFrom,reason.bodyTo),
         reasonFrom:reason.leadFrom-start,reasonTo:reason.bodyTo-start,detached});
       return {...item,text:source.slice(start,end),from:item.from+start,to:item.from+end,compound}
     });
     row.splice(i,1,...entries)
   }
 }
}
function leoCompoundPhrase(item,group,rows){
 const c=item.compound,role=c.role;
 const body=item.text.slice(c.bodyFrom,c.bodyTo),lead=item.text.slice(c.leadFrom,c.leadTo);
 if(role==='assume'&&/^let$/i.test(lead))return {role,phrase:'Let '+body};
 if(role==='assume')return {role,phrase:'Assume '+body.replace(/^the Law of Excluded Middle\b/,'Law of Excluded Middle')};
 if(role==='goal'){
   const goal={goal:body,explicit:false};
   if(c.reason){
     goal.hint=c.reason.replace(/^(?:by\s+(?:using\s+)?|using\s+|from\s+)/i,'');
     goal.from=c.reasonTo-goal.hint.length
   }
   return {goal,phrase:'Goal '+body}
 }
 if(c.reason){
   if(!c.prefix&&/^(?:by|using|via)\s+(?:the\s+)?substitution$/i.test(c.reason)){
     // An equality can be a conclusion or one component of a premise.
     // The worker checks actual available evidence in this scope.
     if(group.steps.some(s=>/^(?:assume|conclude|prove|compute)$/.test(s.cmd)&&s.line.text.includes('='))){
       c.justification={kind:'substitution',references:[],inputs:[]};
       return {role,phrase:'Conclude that '+body+' by substitution'}
     }
   }
   // “Since P(a), we obtain Q(a) by Rule” contains both evidence
   // and an inference. Keep the two source ranges distinct.
   const reason=leoReasonCommand(c.prefix?c.prefix+' '+c.reason:c.reason,body,group,rows);
   if(c.prefix){
     const shift=c.prefix.length+1;
     for(const ref of [...reason.references||[],...reason.terms||[]]){
       const delta=ref.from<shift?c.reasonFrom-c.prefixFrom:shift;
       ref.from-=delta;ref.to-=delta
     }
     for(const arg of reason.inputs||[]){
       for(const key of ['from','to','parameterFrom','parameterTo'])if(key in arg)arg[key]-=shift
     }
   }
   c.justification=reason;
   return {role,phrase:reason.phrase||'Conclude '+body,error:reason.error}
 }
 // A sequence can leave the derivation implicit. Keep explicit direct
 // commands and the strict inverse of Leo's own "We conclude" wording.
 const direct=/\b(?:thus|directly)\b/i.test(lead)||
   /\bconclude\b/i.test(lead)&&!leoSequentialConclusion.test(lead);
 return {role,phrase:(direct?'Conclude ':'Then ')+body}
}
