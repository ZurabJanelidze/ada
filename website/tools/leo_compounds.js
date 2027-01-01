// A sentence has a manuscript order and a proof order. Keep the actual
// spans in both. No expression is ever copied into a second assumption.
function leoSourceSteps(row){
 const steps=row.steps;
 return steps?.some((s,i)=>i&&s.from<steps[i-1].from)?steps.slice().sort((a,b)=>a.from-b.from):steps
}

function leoClauseAt(source,mask,start){
 let from=start;
 const label=source.slice(from).match(leoClauseLabel);
 if(label)from+=label[0].length;
 const tail=mask.slice(from);
 for(const [role,pattern] of leoClauseLeads){
   const m=role==='conclude'&&leoRecapLead.exec(tail)||pattern.exec(tail);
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
 // "By R, we obtain P" becomes "Conclude by R: P". The leading
 // citation and the claim have different offsets in that command.
 if(step.referenceEnd){
   const shift='Conclude by '.length-'By '.length;
   if(hit.from-shift<step.referenceEnd)return shift
 }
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
// A zero-width verb keeps the claim and all its citations at their
// actual locations. A label names the step, never an extra premise.
function leoBareClaim(start,bodyFrom=start){
 return {role:'conclude',start,leadFrom:bodyFrom,leadTo:bodyFrom,bodyFrom}
}
const leoReferenceStart=/^(?:@|\[[\d.]+\]|(?:[A-Za-z_]\w*\.)?(?:theorem|lemma|proposition|corollary|observation|axiom|definition|step|assumption|conclusion|argument|goal)\s+(?:[A-Z]+\d*\.)?\d)/i;
function leoBareAfter(source,mask,reason){
 if(!leoCitationLead.test(source.slice(reason.leadFrom,reason.leadTo)))return;
 const comma=mask.indexOf(',',reason.bodyFrom);
 if(comma<=reason.bodyFrom)return;
 const left=mask.slice(reason.bodyFrom,comma).trim();
 // Leave lists of references, specialisation inputs and witnesses intact.
 if(!left||/\b(?:where|calling|substituting|replacing|setting)\b/i.test(left)||
    /\bwith\s+(?:[^ ]+|.*(?:=|↦|\bfor\b).*)$/i.test(left))return;
 const start=comma+1+mask.slice(comma+1).match(/^\s*/)[0].length;
 const tail=source.slice(start);
 if(leoClauseAt(source,mask,start)?.role==='reason')return;
 if(!tail||/^(?:[,;.]|(?:we|i|one)\s+(?:can|may|shall|will|choose|let)\b|(?:with|where|calling|using|substituting|replacing|setting)\s)/i.test(tail)||
    leoReferenceStart.test(tail.replace(/^and\s+/i,'')))return;
 reason.stop=comma;
 const label=tail.match(leoClauseLabel)?.[0]||'';
 if(label&&!/^\(Conclusion\b/i.test(label))return;
 return leoBareClaim(start,start+label.length)
}
// Protect parentheses, quoted math and native terms before looking for
// a final reason. In particular “from” inside F(x from y) is not a cue.
function leoBareBefore(source,mask,first=0){
 if(!leoCitationTail.test(source))return;
 const text=source.slice(first),bare=text.replace(leoClauseLabel,'');
 if(/^\((?:Assumption|Goal)\b/i.test(text)||/\((?:Assumption|Goal)(?:\s+\d+)?\)\.?\s*$/i.test(text)||
    leoStarter(bare)||commandPattern.test(bare)||leoRecapLead.test(bare)||leoGoalLead(bare))return;
 mask??=leoReasonMask(source);
 const at=source.length-bare.length;
 const match=leoCitationTail.exec(mask.slice(at));
 if(match){
   const prefix=bare.slice(0,match.index).trimEnd().replace(/[,;]$/,'');
   const tail=bare.slice(match.index+match[0].length);
   if(!prefix||/^(?:assuming|supposing|presuming)\b/i.test(tail))return;
   // “A map from X to Y” on its own is not an instruction.
   if(!leoReferenceStart.test(tail)&&!/[=∈∉⊆≠<>→↔∧∨⇒⇔¬$({\[]|^\p{L}[\p{N}′']*$|\b(?:is|are|iff|implies|true|false|contradiction)\b/u.test(prefix))return;
   return leoBareClaim(first,at)
 }
}
const leoSequentialConclusion=/\bthen\b.*\bconclude\b/i;
function leoCompoundClauses(source,claim=false){
 const first=source.match(/^\s*/)[0].length;
 const start=source.slice(first).replace(leoClauseLabel,'');
 // The heading already identifies the start of a theorem sentence.
 const capital=claim||/^[A-Z]/.test(start);
 if(!capital&&!leoCitationTail.test(start))return;
 // Preserve the inverse of Leo's own direct deduction template. In
 // particular "By Assumption 1, we obtain ..." can apply an inference.
 const directTemplate=/^By (?:Assumption|Conclusion|Step) \d+(?:#\d+)?, (?:we obtain|it follows that) /.test(start);
 if(/^Prove\b/i.test(start)||!claim&&/^We have shown\b/i.test(start))return;
 const mask=leoReasonMask(source);
 const initial=leoClauseAt(source,mask,first);
 const head=initial?(capital&&initial):leoBareBefore(source,mask,first);
 if(!head)return;
 const clauses=[head];
 // Scan only top-level word starts. In a reason, e.g. "by replacing x
 // by y in Axiom 1", the second "by" belongs to the same justification.
 for(const gap of mask.matchAll(/(?:\s+|[,;]\s*)(?:and\s+)?/gi)){
   const start=gap.index+gap[0].length,prev=clauses.at(-1);
   if(start<=prev.bodyFrom||start>=mask.length)continue;
   const next=leoClauseAt(source,mask,start);
   if(!next||next.role===prev.role)continue;
   // A reason cannot own a label. Leave a preceding label on the claim
   // and pick up the reason at the keyword itself on the next iteration.
   if(next.role==='reason'&&next.start!==next.leadFrom)continue;
   const lead=mask.slice(next.leadFrom,next.leadTo);
   if(prev.leadFrom===prev.leadTo&&(next.role!=='reason'||!leoCitationLead.test(lead)))continue;
   const before=mask.slice(prev.bodyFrom,gap.index).trimEnd();
   if(!before||!before.replace(/[,;]+$/,'').trim())continue;
   const boundary=/[,;]\s*$/.test(mask.slice(Math.max(0,gap.index-1),start))||/[,;]/.test(gap[0]);
   const and=/\band\s+$/i.exec(gap[0]);
   if(next.role==='conclude'){
     // “To obtain” introduces a result only after a method.
     if(leoMethodResult.test(lead)&&prev.role!=='reason')continue;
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
 // Explicit verbs always win, including ones that follow a list of inputs.
 if(clauses.at(-1).role==='reason'&&clauses.slice(0,-1).every(c=>c.role==='assume')){
   const bare=leoBareAfter(source,mask,clauses.at(-1));
   if(bare)clauses.push(bare)
 }
 if(clauses.length<2&&!claim&&!leoStandaloneClause(head.role,source.slice(head.leadFrom,head.leadTo),start))return;
 if(leoHypotheticalPair(source,clauses))clauses[0].role='assume';
 const roles=clauses.map(c=>c.role);
 // The catalogue fixes which clause orders have an unambiguous owner
 // for each reason. A run of assumptions occupies one assumption slot.
 const order=roles.join(' ').replace(/assume(?: assume)+/g,'assume');
 if(roles.length>1&&!Object.hasOwn(leoSentenceTemplates,order))return;
 // Leave simple goal announcements with search hints and explicit
 // search/deduction commands to their established readers.
 if(clauses.length===2&&roles[1]==='reason'){
   const lead=source.slice(head.leadFrom,head.leadTo);
   const why=source.slice(clauses[1].start).trimEnd();
   if(roles[0]==='goal'||/^Conclude(?:\s+that)?$/i.test(lead)&&/^(?:as in|from)\b/i.test(why)||
      !leoExplicitRules()&&/^by\s+citation\.?\s*$/i.test(why)||
      /^by\s+(?:using\b|(?:application of inference|closure of argument|introduction via equality)\.?\s*$)/i.test(why))return
 }
 for(const [j,c] of clauses.entries()){
   c.end=source.slice(0,clauses[j+1]?.start??source.length).trimEnd().length;
   let piece=source.slice(c.bodyFrom,c.stop??c.end).trimEnd().replace(/[.,;]$/,'').trimEnd()
     .replace(leoEndLabel,'').trimEnd().replace(/\.$/,'');
   if(c.role==='assume'&&/\btaking$/i.test(source.slice(c.leadFrom,c.leadTo)))
     piece=piece.replace(/\s+as\s+(?:given|an?\s+(?:assumption|hypothesis|premise))$/i,'');
   if(!piece)return;
   c.bodyTo=c.bodyFrom+piece.length
 }
 return clauses
}
// A local theorem-definition names a checked expression in this argument.
// Keep both written sides and any label in the user's coordinate system.
function leoLocalDefinition(source){
 if(!/\b(?:Let|Define|Consider)\s/.test(source))return;
 const start=source.match(leoClauseLabel)?.[0].length||0;
 const text=source.slice(start).trimEnd().replace(/\.$/,'').trimEnd().replace(leoEndLabel,'').trimEnd();
 const form=/^(Let|Define|Consider)\s+([\p{L}_][\p{L}\p{N}_′']*)\(([^()]*)\)\s*(be\b|=)\s*(.+)$/u.exec(text);
 if(!form||(form[1]==='Let')!==(form[4]==='be'))return;
 const [,verb,name,inputs,join,rhs]=form;
 if(verb==='Let'&&/^(?:arbitrary|any|given|such\s+that)\b/i.test(rhs))return;
 // "Consider F(a)=b" can still be an ordinary hypothesis. Require
 // the grouped definiens when Consider introduces a local formulator.
 const grouped=rhs.startsWith('(')&&rhs.endsWith(')')&&leoReasonMask(rhs).indexOf(')')===rhs.length-1;
 if(verb==='Consider'&&!grouped)return;
 const bodyTo=start+text.length,bodyFrom=bodyTo-rhs.length;
 const separator=source.lastIndexOf(join,bodyFrom-1);
 const c={role:'conclude',leadFrom:start,leadTo:start+verb.length,bodyFrom,bodyTo,
   definition:{separator,end:separator+join.length}};
 const fail=error=>Object.assign(c,{error});
 // A single enclosing pair groups the definiens. Parentheses inside it
 // still carry their ordinary meanings (application or a formal slot).
 let value=grouped&&rhs.slice(1,-1).trim()?rhs.slice(1,-1).trim():rhs;
 const params=inputs.split(',').map(p=>p.trim());
 if(params.every(p=>!p)){
   const names=new Set(text.match(/[\p{L}_][\p{L}\p{N}_′']*/gu)||[]);
   let n=0,index=0;
   // Choose distinct formal inputs without capturing any name in the body.
   for(let i=0;i<params.length;i++){
     let next;
     do{next=n<3?'uvw'[n]:'u'+n;n++}while(names.has(next));
     params[i]=next
   }
   value=value.replace(/\(\s*\)/g,(_,at)=>{
     const param=params[index++]||'';
     return at&&/[\p{L}\p{N}_′']/u.test(value[at-1])?'('+param+')':param
   });
   if(index!==params.length)return fail('Give one empty slot per input, or name the inputs explicitly, as in “Define F(t) = (x=t)”.')
 }else if(params.some(p=>!/^[\p{L}_][\p{L}\p{N}_′']*$/u.test(p))||new Set(params).size!==params.length)
   return fail('Give distinct parameter names on the left or leave all input slots empty.');
 if(!value)return fail('Give the expression to define on the right.');
 c.definition.command='Introduce '+name+'('+params.join(',')+') = '+value;
 return c
}

// This claims a particular conversion, not merely the truth of the
// right side. Send both sides to the kernel and retain the written spans.
function leoDefinitionRestatement(source){
 if(!/is\s+the\s+same\s+as/i.test(source))return;
 const start=source.match(leoClauseLabel)?.[0].length||0;
 const text=source.slice(start).trimEnd().replace(/\.$/,'').trimEnd().replace(leoEndLabel,'').trimEnd();
 const mask=leoReasonMask(text),link=/\s+is\s+the\s+same\s+as\s+/i.exec(mask);
 if(!link)return;
 const lead=/^(?:But|Now|Here|And|So|Then|Thus|Hence|Therefore|We have)\b,?\s+/.exec(mask)?.[0]||'';
 const left=text.slice(lead.length,link.index),right=text.slice(link.index+link[0].length);
 if(!left||!right||!/[\p{L}_][\p{L}\p{N}_′']*\(/u.test(left+' '+right))return;
 const bodyFrom=start+text.length-right.length,bodyTo=start+text.length;
 return {role:'conclude',leadFrom:start,leadTo:start+lead.length,bodyFrom,bodyTo,
   conversion:{left,from:start+link.index,to:bodyFrom}}
}

function leoExpandCompounds(parts){
 for(const row of parts){
   for(let i=row.length-1;i>=0;i--){
     const item=row[i];
     if(item.comment||item.argumentMarker||item.argumentContinuation||item.argumentList||item.argumentText||item.bullet)continue;
     const source=item.text,definition=leoLocalDefinition(source)||leoDefinitionRestatement(source);
     if(definition){item.compound=definition;continue}
     const clauses=leoCompoundClauses(source);
     if(!clauses)continue;
     // Keep a single manuscript step and checker address. Its result is
     // produced by executing the reason, with no authored target span.
     const reasons=clauses.filter(c=>c.role==='reason'),why=reasons.at(-1);
     const prefix=reasons.length===2&&reasons[0];
     const target=clauses.find(c=>c.role==='conclude')||clauses.find(c=>c.role==='goal');
     const ordered=clauses.filter(c=>c.role!=='reason'||!target).sort((a,b)=>(b.role==='assume')-(a.role==='assume'));
     const entries=ordered.map(c=>{
       let {start,end}=c;
       if(c.role==='reason'){
         const leadFrom=c.leadFrom-start,bodyTo=c.bodyTo-start;
         const compound={role:'conclude',implicitConclusion:true,reason:source.slice(c.leadFrom,c.bodyTo),
           reasonFrom:leadFrom,reasonTo:bodyTo,leadFrom,leadTo:leadFrom,bodyFrom:bodyTo,bodyTo};
         return {...item,text:source.slice(start,end),from:item.from+start,to:item.from+end,compound}
       }
       const reason=c===target&&why;
       const detached=reason&&Math.abs(clauses.indexOf(c)-clauses.indexOf(reason))>1;
       if(reason&&!detached){start=Math.min(start,reason.start);end=Math.max(end,reason.end)}
       if(prefix)start=prefix.start;
       const compound={role:c.role,leadFrom:c.leadFrom-start,leadTo:c.leadTo-start,
         bodyFrom:c.bodyFrom-start,bodyTo:c.bodyTo-start};
       // A label may sit directly beside its statement, inside the
       // merged Fitch line “By R, (Conclusion 1) C” or “C (Conclusion 1) by R”.
       if(reason&&(start<c.start||c.end<end)&&source.includes('(')){
         const fragment=source.slice(c.start,c.end).replace(/[,;]$/,' ');
         const label=fragment.match(roleMarker);
         if(label){
           const name=label[1]||label[3],from=c.start-start+label.index+label[0].length-name.length;
           compound.label={from,to:from+name.length,auto:true,role:leoRoleNames[c.role]}
         }
       }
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
function leoCompoundLabels(group,body,c){
 const parsed=customStepParts(group,body),label=c.label;
 if(!label||parsed.mark?.from===label.from)return parsed;
 if(parsed.mark)return {...parsed,error:'Use only one label on a proof step.'};
 const {from,to}=label;
 parsed.mark={...label,num:group.stamp+'.'+(group.seq+1)};
 parsed.masked=parsed.masked.slice(0,from)+' '.repeat(to-from)+parsed.masked.slice(to);
 return parsed
}
function leoCompoundPhrase(item,group,rows){
 const c=item.compound,role=c.role;
 if(c.definition)return {role,phrase:c.definition.command||'Introduce',error:c.error};
 const body=item.text.slice(c.bodyFrom,c.bodyTo),lead=item.text.slice(c.leadFrom,c.leadTo);
 if(c.conversion)return {role,phrase:'Conclude that '+body+' from '+c.conversion.left+' by definition'};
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
   const reason=leoReasonCommand(c.prefix?c.prefix+' '+c.reason:c.reason,body,group,rows,c.implicitConclusion);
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
