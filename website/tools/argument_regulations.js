// Leo reads an argument in two passes. Physical fragments keep their exact
// source spans. Only the first fragment owns the statement sent for checking.
// Manual line starts and indentation occupy space in the Notebook
// buffer, but are not commands or additional proof steps.
function manuscriptCommandText(text){
 if(!/[\u200a\u2003]/.test(text))return text;
 return text.replace(/^[\u2003]+/gm,'').replace(/[ \t]*\u200a[\u2003 \t\u200a]*/g,' ').trim()
}
// Only a dash at the beginning of a deliberate continuation is a bullet.
// Keep literal dashes in grouped expressions, [ADA] terms and TeX. This
// scan is shared with layout, so it never parses a mathematical statement.
function leoSoftBullet(segment){
 return /^[ \t\u2003]*(-+)[ \t]+/.exec(segment)
}
function leoSoftBullets(text){
 const segments=text.split('\u200a'),matches=segments.map((s,i)=>i?leoSoftBullet(s):null);
 if(!matches.some(Boolean))return matches;
 const stack=[],pairs={'(':')','[':']','{':'}','⟨':'⟩'};
 let math='';
 for(const [i,part] of segments.entries()){
   if(math||stack.length)matches[i]=null;
   for(const [token] of part.matchAll(/\\[$\[\](){}]|\$\$?|[(){}\[\]⟨⟩]/g)){
     if(math){if(token===math)math='';continue}
     if(token[0]==='$')math=token;
     else if(token==='\\('||token==='\\[')math='\\'+pairs[token[1]];
     else if(pairs[token])stack.push(pairs[token]);
     else if(token===stack.at(-1))stack.pop()
   }
 }
 return matches
}
// A soft list belongs to its enclosing statement. Split it after resolving
// references, before converting manual whitespace to ordinary spaces. The
// authored row and the addresses of its proof steps remain unchanged.
function leoSoftCommand(rows,index){
 const row=rows[index];
 // A proof step can span numbered lines. Its first fragment may
 // contain just “Assume”, with the bullet continuations on the next.
 const source=row.raw?.includes('\u200a')?row.raw:row.line?.text??row.raw??'';
 if(row.hidden||!source.includes('\u200a')||!source.includes('-'))return commandAt(rows,index);
 const raw=leoSoftBullets(source);
 if(!raw.some(Boolean))return commandAt(rows,index);
 let command=resolveSquareSteps(rows,index);
 if(!command||command.startsWith('!citation-error'))return command;
 // Removing a declaration number or expanding “Then” can consume the
 // whitespace before the first bullet, even for a single-item list.
 if(command.split('\u200a').length<raw.length)
   command=command.replace(/^([^\u200a]*?)[ \t]+(?=-+[ \t])/,'$1\u200a');
 const markers=leoSoftBullets(command);
 if(!markers.some(Boolean))return manuscriptCommandText(command);
 const entries=[];
 for(const [i,line] of command.split('\u200a').entries()){
   const marker=markers[i];
   if(!i||marker)entries.push([]);
   entries.at(-1).push(line.slice(marker?.[0].length||0).trim())
 }
 const content=parts=>parts.filter(Boolean).join(' ');
 let head=content(entries[0]),items=[];
 function flush(){
   if(!items.length)return;
   const start=/^\w+(?:\s+!(?:citation|closure))?$/i.test(head)||
     /(?:\b(?:if|then|given|assume|suppose|conclude|that|we have|we are given)|[:,;])$/i.test(head);
   head=head.replace(/:$/,'')+(start?' ':', ')+items.join(', ');
   items=[]
 }
 for(const entry of entries.slice(1)){
   let value=content(entry),depth=0,split=-1;
   const mask=leoReasonMask(value);
   // A “then” closing an inner “if” belongs to this bullet. An outer
   // “then” ends the premise list, on the same or a later visual line.
   for(const word of mask.matchAll(/(?:^|[\s,])(if|then)(?=[\s,:]|$)/gi)){
     if(word[1].toLowerCase()==='if')depth++;
     else if(depth)depth--;
     else{split=word.index;break}
   }
   const tail=split<0?'':value.slice(split).replace(/^[,\s]+/,'').replace(/^(then)\s*[:,]\s*/i,'$1 ');
   if(split>=0)value=value.slice(0,split).trimEnd();
   value=value.replace(/[,;]$/,'').trimEnd();
   if(!value&&!tail)return '!citation-error Give an expression after each bullet.';
   if(value){
     // A quantifier, a nested implication or a comma list owns all of its
     // operands. Commas in F(x,y) are already protected by the reader.
     if(/,|\b(?:if|iff|implies|for\s+(?:any|all|every|some)|there\s+(?:is|exists?))\b/i.test(mask.slice(0,value.length)))
       value='('+value+')';
     items.push(value)
   }
   if(tail){flush();head+=' '+tail.trim()}
 }
 flush();
 return manuscriptCommandText(head)
}
function leoBoundaryHint(g){
 if(!g.leo||!g.closed||g.naming||g.interrupted||
    g.steps.some(s=>s.namedProof||s.malformed||s.waiting&&!s.comment))return '';
 // Mark the enclosing proof so its prose readings have identical command
 // streams. The worker excludes manual scopes from boundary recovery.
 return g.steps.some(s=>s.cmd==='assume')?'\uFE02':''
}
function leoArgumentInput(displays=active?.displays){
 return displays?.writer==='leo'
}
// A heading can be saved before its first sentence. Inspect only the next
// non-comment line to distinguish a sibling from a legacy child command.
function nextBodyLine(doc,i){
 for(;i<doc.lines;i++){
   const text=doc.line(i+1).text;
   if(text.trim()&&!isComment(text))return text.trim()
 }
 return ''
}
function manuscriptBoundary(text){
 return proofBoundary.test(text)||/^(?:Formulators|Notation)\s+(?:\([^()]+\)\s+)?\d+\.\d+\.(?:\s|$)/i.test(text)
}
function manuscriptSibling(text,prose=false){
 if(!text)return true;
 // Numbered subarguments and classic child commands have their own QED.
 if(linkStart.test(text))return true;
 if(/^(?:Argument|Proof)\b/i.test(text)){
   const number=sourceHeading(text)?.number;
   if(number)return number.split('.').length<=2;
   return prose&&/^Argument\.(?:\s|$)/i.test(text)
 }
 return manuscriptBoundary(text)
}
// A previous editor could stamp an ordinary Proof. as a declaration when
// an earlier argument was unfinished. A command heading has no sentence
// after it. Preserve named proofs, numbered child commands and proof links.
const stampedProof=/^( *)Proof( +\d+(?:\.\d+)+)\.(?=\s|$)/;
function paragraphOpener(doc,i,leo,afterClaim=true){
 const first=doc.line(i+1).text.trim();
 const stamp=first.match(stampedProof);
 if(stamp){
   if(first.length>stamp[0].length)return true
 }else{
   if(!leoProofHeading(first))return false;
   if(leo||first!=='Proof.')return true
 }
 // With an opening line of its own, an inline QED identifies a paragraph.
 // A nested stamp immediately below a claim is another sign of the same
 // damage. A genuine numbered proof with command lines retains its scope.
 for(let j=i+1;j<doc.lines;j++){
   const text=doc.line(j+1).text.trim();
   if(!text||isComment(text))continue;
   if(manuscriptBoundary(text))return !stamp&&manuscriptSibling(text,true);
   if(/^QED\b/i.test(text))return !!stamp&&afterClaim&&leo&&stamp[2].split('.').length>2;
   if(stamp&&sourceHeading(text)?.number)return false;
   if(/(?:\s|\.)QED\.\s*$/i.test(text))return true
 }
 return false
}
// Keep the original offsets until heading and citation changes can be
// applied together. The obsolete number belongs to the opening, never to
// the first deduction or to the checker.
function paragraphFragments(raw,hardBreak,leo,stamp){
 const scan=leo?leoArgumentFragments:proofSentences;
 if(!stamp)return scan(raw,hardBreak);
 const from=stamp[1].length,to=stamp[0].length;
 const parts=scan(raw.slice(to),hardBreak);
 for(const item of parts){item.from+=to;item.to+=to}
 parts.unshift({from,to,text:raw.slice(from,to),comment:false,complete:true,argumentMarker:'header'});
 return parts
}
const leoParameter=/^(?:[\p{L}_][\p{N}'′]*|[\p{L}_][\p{L}\p{N}_'′]*\([, ]*\))$/u;
// Read a theorem as a single statement. A proof executes the clauses in
// order. Here the very same spans give the two sides of one inference.
// Only the checking plan sees this text, never the editable manuscript.
function leoClaimCommand(command){
 const header=/^\s*\w+\s*:?\s+/.exec(command)?.[0];
 if(!header||command.includes('@'))return command;
 const body=command.slice(header.length);
 if(!body||body.startsWith('['))return command;
 const clauses=leoCompoundClauses(body,true);
 let statement=body;
 if(clauses){
   const result=clauses.find(c=>c.role==='conclude');
   if(!result||clauses.some(c=>c!==result&&c.role!=='assume'))return command;
   const content=c=>{
     const text=body.slice(c.bodyFrom,c.bodyTo);
     // A top-level list belongs to this side of the inference only.
     if(!text.includes(';'))return text;
     const mask=leoReasonMask(text);
     return text.replace(/;/g,(_,i)=>mask[i]===';'?',':';')
   };
   const lead=c=>body.slice(c.leadFrom,c.leadTo);
   // "We have" already denotes the explicit empty-premise inference.
   if(clauses.length>1||!/^we\s+have$/i.test(lead(result)))statement=content(result);
   const conditions=[],inputs=[];
   for(const c of clauses){
     if(c===result)continue;
     let premise=content(c);
     if(/\b(?:cannot|never|not)\s*$/i.test(premise))return command;
     if(/^let$/i.test(lead(c))){
       const binding=leoLetBinding(leoLetText('Let '+premise));
       if(binding){
         inputs.push(binding[1]);
         if(!binding[2])continue;
         premise=binding[2]
       }
     }
     // "Assume x, P(), P(x)" declares the first two inputs. Leave
     // the remaining list intact, including any grouped conjunction.
     let start=premise.length;
     for(const {raw,from} of leoReasonList(premise)){
       if(!leoParameter.test(raw)){start=from;break}
       inputs.push(raw)
     }
     if(start===premise.length)continue;
     premise=premise.slice(start);
     const nested=/^(?:if|for\s+(?:any|all|every)|there\s+(?:is|exists?))\s/i.test(premise);
     conditions.push(nested?'('+premise+')':premise)
   }
   if(conditions.length)statement='If we are given '+conditions.join(', ')+' then '+statement;
   if(inputs.length)statement='For any '+inputs.join(', ')+', '+(conditions.length?statement:'we have '+statement)
 }else if(/\b(?:by|from|using|as\s+in)\b/i.test(leoReasonMask(body)))return command;
 return leoExpressionCommand(leoClaimInputs(header+statement))
}
function leoLetText(text){
 return /^Let\s+/i.test(text)?text.replace(/\s+be\s+any$/i,' be arbitrary'):text
}
function leoLetBinding(text){
 // Keep the declarations and the independent premise in a single
 // assumption, with exactly the same component numbers as before.
 return text.match(/^(?:Now\s+)?Let\s+(.+?)\s+be\s+(?:arbitrary|(?:such\s+that|arbitrary\s+and\s+assume(?:\s+the(?=\s+Law of Excluded Middle\b))?)(?:\s+|(?=:))(.+))$/i)
}
// Leo writes "If we are given" as "If". Read a list of equational
// hypotheses in the same scope as "Suppose x=y". Otherwise each equality
// expands to its own inference and can rename its operands independently.
// Only change the checker command. Its existing scope resolver excludes
// declared names, deduplicates inputs and binds them before the conclusion.
function leoClaimInputs(command){
 const lead=/^\s*\w+\s*:?\s+if\s+/i.exec(command);
 if(!lead)return command;
 const rest=command.slice(lead[0].length);
 const premise=/^(.+?)(?:,\s*|\s+)then\s+/i.exec(rest)?.[1];
 if(!premise?.includes('=')||/[\[\]{}@]/.test(premise))return command;
 // Match ordinary names and applications only. Protect commas inside
 // arguments and leave nested propositions and explicit binders alone.
 const equation=/^[\p{L}\p{M}\p{N}_'′]+(?:\(_*\))?\s*=\s*[\p{L}\p{M}\p{N}_'′]+(?:\(_*\))?$/u;
 if(!leoReasonList(premise).every(({raw})=>equation.test(leoReasonMask(raw))))return command;
 return lead[0]+'we are given '+rest
}
function leoGoalDeclaration(text,mark){
 const lead=leoGoalLead(text);
 if(!lead&&mark?.role!=='Goal')return;
 const note=goalAnnouncement(text,[lead||'']);
 // Existing explicit Goal commands can carry a name and already have a
 // canonical command address. Keep it intact for older manuscripts.
 note.explicit=!!lead&&/^\s*Goal\s*:?\s*$/i.test(lead);
 return note
}
// A recap states a result at the current depth. Only an explicit
// depth command can discharge a subargument while Leo reads the prose.
const leoRecapLead=/^\s*((?:This\s+(?:shows|proves)|We\s+have\s+shown)(?:\s+that)?)\b/;
function leoArgumentFragments(text,hardBreak){
 // Keep the protected end marker outside the sentence scanner. While
 // editing the start of an existing sentence, an unmatched opening
 // bracket can hide even its final full stop from that scanner.
 const ending=!isComment(text)&&text.match(/(?<=\s)QED\.\s*$/);
 if(ending&&text.slice(0,ending.index).trim()){
   const prior=leoArgumentBody(text.slice(0,ending.index),false);
   prior.push({from:ending.index,to:ending.index+4,text:'QED.',comment:false,complete:true});
   return prior
 }
 return leoArgumentBody(text,hardBreak)
}
function leoArgumentBody(text,hardBreak){
 if(isComment(text)||!/[\\∵∴]|^\s*-/.test(text))return proofSentences(text,hardBreak,true);
 const parts=[];
 let start=0,depth=0,math='';
 function sentence(end,complete){
   for(const s of proofSentences(text.slice(start,end),complete,true)){
     s.from+=start;s.to+=start;
     const bullet=!parts.length&&text.match(/^(\s*)(-+) /);
     if(bullet&&!s.comment){
       s.bullet=bullet[2].length;
       s.content=s.text.slice(s.bullet+1).trimStart()
     }
     parts.push(s)
   }
 }
 for(let i=0;i<text.length;i++){
   const c=text[i];
   if(c==='$'&&(math||!depth)&&text[i-1]!=='\\'&&(math||!/\w/.test(text[i+1]||'')||text.indexOf('$',i+1)>i)){
     math=math?'':'$';continue
   }
   if(math)continue;
   if('([{⟨'.includes(c)){depth++;continue}
   if(')]}⟩'.includes(c)){depth=Math.max(0,depth-1);continue}
   if(depth)continue;
   const token=c==='\\'&&text[i-1]!=='\\'?text.slice(i).match(leoDepthCommand)?.[0]:
     c==='∵'||c==='∴'?c:'';
   if(!token)continue;
   sentence(i,true);
   const open=token==='\\+'||token==='\\subproof'||token==='∵';
   parts.push({from:i,to:i+token.length,text:token,complete:true,argumentMarker:open?'open':'close'});
   start=i+token.length;i=start-1
 }
 sentence(text.length,hardBreak);
 return parts
}
// The live line may already contain a newly inserted control, while the
// saved row may also contain later depth changes. Count only its prefix.
function leoDepthAt(rows,i,left){
 const group=rows[i]?.paragraph;
 let depth=1;
 for(let j=i-1;j>=0;j--){
   const row=rows[j];
   if(group?row.paragraph!==group:row.paragraph?.closed||!row.paragraph&&row.line.text.trim()&&!isComment(row.line.text))break;
   if(row.argumentDepths?.length){depth=row.argumentDepths.at(-1);break}
 }
 const row=rows[i];
 for(const part of leoArgumentFragments(left,true)){
   if(part.argumentMarker==='open')depth++;
   if(part.argumentMarker==='close'||part.complete&&row?.steps?.some(s=>
        s.closesMarker&&s.from===row.line.from+part.from&&s.raw===part.text))
     depth=Math.max(1,depth-1)
 }
 return depth
}
// Full stops split sentences in proofSentences (which protects reference
// numbers and nested expressions). Soft lines and list items do not consume
// a new checker number. A sublist forms one nested statement in its parent.
function leoArgumentEntries(parts){
 let pending=null;
 const bulletText=s=>(s.content??s.text).replace(/\.$/,'').trimEnd();
 function finish(){
   if(!pending)return;
   const {head,fragments}=pending;pending=null;
   if(!head.bullet&&fragments.length===1)return;
   const last=fragments.at(-1),stack=[];
   let output='',previous=0,first=true,base=0;
   function endList(){
     const level=stack.pop();
     if(level===1)output+=';';
     output+=')'
   }
   for(const item of fragments){
     const value=bulletText(item),level=item.bullet||0;
     if(!level){
       while(stack.length)endList();
       output+=(output?' ':'')+value;
       previous=0;continue
     }
     if(level>previous+1){
       head.argumentError='Start a list with “- ” and add just one hyphen for each new level.';
       break
     }
     if(!value)head.argumentError='Give an expression after each bullet.';
     if(first){
       first=false;
       output=output.trimEnd();
       if(/^(?:\[[\d.]+\]\s*|\([^()]+\)\s*)?(?:Assume|Let|Consider|Case|Suppose|Notice|Hence|So|Then|This|It|We|Therefore|Conclude|Thus)(?:\s+that)?\s*:?$/.test(output)||
          leoGoalLead(output)===output){
         output=output.replace(/:$/,'')+' '
       }else if(output)output=output.replace(/[,;:]$/,'')+'; '
     }else if(level>previous){
       output=output.slice(0,base)+'('+output.slice(base);
       stack.push(1)
     }else while(stack.length&&stack.length>=level)endList();
     if(previous){
       if(stack.length)stack[stack.length-1]++;
       output+='; '
     }
     base=output.length;
     output+=value.replace(/[,;]$/,'');
     previous=level
   }
   while(stack.length)endList();
   head.argumentText=output+(last.text.endsWith('.')?'.':'');
   head.complete=last.complete;
   head.argumentList=!first;
   for(const f of fragments.slice(1))f.argumentContinuation=true
 }
 for(const row of parts){
   if(!row.length)finish();
   for(const item of row){
     if(item.comment||item.argumentMarker||/^QED\.?$/i.test(item.text)){finish();continue}
     const text=item.content??item.text;
     if(!item.bullet&&(leoStarter(text)||commandPattern.test(text)||nextLead.test(text)||
         siblingLead.test(text)||leoGoalLead(text)||/^(?:Step\b|\[(?:\d+\.)+\d+\]|\((?:Assumption|Conclusion|Argument|Goal)\b)/.test(text)))finish();
     if(!pending)pending={head:item,fragments:[]};
     pending.fragments.push(item);
     if(item.postLabel||item.text.endsWith('.')||/^QED$/i.test(text))finish()
   }
 }
 finish()
}
// At the end of a physical line a matching role can appear after the
// stop, e.g. “Suppose P(p). (Assumption)”. Keep the stop and the label
// in the original source span. If another sentence follows the label,
// it is a prefix instead. Never absorb the proof heading or a comment.
function leoTrailingRole(text,parts){
 const j=parts.length-1-Number(parts.at(-1)?.text==='QED.');
 if(j<1)return;
 const label=parts[j],step=parts[j-1];
 const match=label.text.match(/^\((Assumption|Conclusion|Goal)(?:[ \t]+[1-9]\d*)?\)$/i);
 if(!match||step.comment||!step.text.endsWith('.')||/^(?:Proof|QED)\.$/i.test(step.text)||
    labelParts(step.text,true,true).mark)return;
 const role=match[1].toLowerCase();
 const starter=leoGoalLead(step.text)?'goal':leoStarter(step.text);
 if(starter&&starter!==({assumption:'assume',conclusion:'conclude',goal:'goal'})[role])return;
 if(!starter&&commandPattern.test(step.text)&&role!=='conclusion')return;
 step.to=label.to;
 step.text=text.slice(step.from,step.to);
 step.postLabel=true;
 parts.splice(j,1)
}
function leoArgumentRow(row,group,items){
 const from=row.line.from,depths=[],markers=[];
 let depth=group.argumentDepth||1;
 for(const [j,item] of items.entries()){
   if(item.bullet)markers.push({from:from+item.from,to:from+item.from+item.bullet+1,kind:'bullet',level:item.bullet});
   if(item.argumentMarker&&item.argumentMarker!=='header'){
     depth=Math.max(1,depth+(item.argumentMarker==='open'?1:-1));
     markers.push({from:from+item.from,to:from+item.to,kind:item.argumentMarker,level:depth});
     depths.push(depth)
   }else if(row.steps[j]?.closesMarker){
     // A verbal discharge changes the same depth as a hollow square.
     // Leave the author's sentence intact instead of inserting a glyph.
     depth=Math.max(1,depth-1);depths.push(depth)
   }else if(!depths.length&&!item.comment)depths.push(depth)
 }
 group.argumentDepth=depth;
 // The parser also groups leading comments and blanks with the later
 // proof. Only show depth once its first step or header has been reached.
 if(!items.length&&!row.line.text.trim()&&(!group.attached||group.steps.some(s=>!s.comment||s.announcement)))
   depths.push(depth);
 if(depths.length)row.argumentDepths=depths;
 if(markers.length)row.argumentMarkers=markers
}
// These commands already have precise meanings (including witness, hint,
// completion and closing syntax). Leave their readers in charge.
function leoArgumentPhrase(masked,group,item,mark,rows){
 const text=masked.trimStart();
 if(!text||item.comment||item.argumentMarker||item.argumentContinuation)return;
 if(item.compound)return leoCompoundPhrase(item,group,rows);
 const recap=masked.match(leoRecapLead);
 if(recap){
   const tail=masked.slice(recap[0].length).replace(/^\s*:?\s*/,'');
   if(!tail||/^(?:\.{1,3}|…\.?)$/.test(tail))
     return {role:'conclude',phrase:'Conclude .',error:'State the conclusion after “'+recap[1]+'”. To close a subproof, type \\qed.'};
   return {role:'conclude',phrase:'Conclude '+tail}
 }
 const goal=leoGoalDeclaration(masked,mark);
 if(goal)return {goal,error:!goal.goal?'Give a statement for the goal.':''};
 if(/^(?:QED|Introduce|Notation|Formulators|Prove|Compute|Goal|Now|We\s+(?:prove|can\s+let|have\s+shown)|This\s+(?:proves|completes))\b/i.test(text)||
    restLead.test(text)||easyLead.test(text))return;
 const role=leoStarter(text);
 const token=text.match(/^[A-Za-z]+(?=\s|[.,:;]|$)/)?.[0];
 if(!role&&token&&leoStarter(token[0].toUpperCase()+token.slice(1).toLowerCase())){
   // A repeated lower-case word is connective prose. It cannot switch
   // entries. At the beginning of an argument there is no role to carry.
   if(!group.argumentRole)return {error:'Start a proof entry with a capital letter, for example “Assume” or “Then”.'};
   return {role:group.argumentRole,continued:true,phrase:(group.argumentRole==='assume'?'Assume ':'Conclude ')+text.slice(token.length).trimStart()};
 }
 const normal=(lead,tail)=>({role,phrase:lead+' '+tail});
 if(role){
   // These are the inverse templates of the alternative readings. A
   // direct deduction stays distinct from a request to find a proof.
   const by=/^By (.+?), (?:we obtain|it follows that) (.+)$/.exec(text);
   if(by)return {...normal('Conclude by',by[1]+': '+by[2]),referenceEnd:3+by[1].length};
   const direct=/^(?:We (?:therefore )?conclude(?: that)?|Thus|It follows directly that)\b[,:]?\s*/.exec(text);
   if(direct)return normal('Conclude',text.slice(direct[0].length));
   if(/^(?:This gives a contradiction|We obtain a contradiction)\.$/.test(text))
     return normal('Conclude','contradiction.');
   if(/^Suppose\b(?! that\b| the Law\b)/.test(text))return {role};
   const assume=/^(?:Consider(?: that)?|Case(?:\s+\d+(?=\s*:))?|Suppose(?: that)?|Assume that|Assume the(?= Law of Excluded Middle))\b[,:]?\s*/.exec(text);
   if(assume){
     const tail=text.slice(assume[0].length).replace(/^the Law of Excluded Middle\b/,'Law of Excluded Middle');
     return normal('Assume',tail)
   }
   if(/^(?:Assume|Let|Conclude|Then|Therefore|Hence|So)\s*[:,]\s*/.test(text))
     return {role,phrase:text.replace(/^([A-Za-z]+)\s*[:,]\s*/,'$1 ')};
   if(/^(?:This\s+(?:yields|gives)|We\s+(?:have|obtain))\b/.test(text))return {role};
   const request=/^(?:Notice(?:\s+that)?|It\s+(?:follows|is\s+clear|is\s+evident)(?:\s+that)?|We\s+(?:see|know|find|deduce|notice|get|infer|derive|observe)(?:\s+that)?|This\s+(?:shows|implies|means)(?:\s+that)?|This|We|It)\b[,:]?\s*/.exec(text);
   if(request)return normal('Then',text.slice(request[0].length));
   return {role}
 }
 if(!token&&commandPattern.test(text))return;
 // A role on a bare expression is itself a starter. An explicit
 // “Assume”, “Then”, etc. above always retains its own meaning.
 if(mark?.role==='Assumption'||mark?.role==='Conclusion'){
   const assume=mark.role==='Assumption';
   return {role:assume?'assume':'conclude',phrase:(assume?'Assume ':'Conclude ')+text}
 }
 if(group.argumentRole){
   const lead=group.argumentRole==='assume'?'Assume ':'Conclude ';
   return {role:group.argumentRole,continued:true,phrase:lead+text}
 }
}
// Restrict the extra language pass to commands that can need it. Ordinary
// proofs retain their serialized commands and saved confirmation identities.
function leoArgumentCommand(step,text,prior,address){
 if(!step.argumentInput||!/^\s*(?:Assume|Conclude|Prove|Let|Compute|Goal)\s+/i.test(text))return text;
 if(step.choice||step.rest||step.easy)return text;
 // In “Assuming A or B, we get C by A or B”, the repeated formula
 // names the local inference. Let the kernel check its application,
 // including the evidence for each alternative. Leave reiterations alone.
 const c=step.compound;
 if(c?.justification?.kind==='citation'&&!c.prefix&&/^by\s/i.test(c.reason)&&address!=null){
   const match=/^Conclude that (.+) from (.+)$/.exec(text);
   if(match&&match[1]!==match[2]&&prior?.replace(/\uFE01$/,'')==='Assume '+match[2]&&
      /[∨⇒⇔]|\b(?:or|implies|iff)\b/i.test(match[2]))
     return 'Conclude by @'+address+': '+match[1]
 }
 // Unqualified “by Conclusion 1” can cite a rule or repeat its
 // established value. Explicit “applying” and “restating” stay strict.
 if(step.compound?.implicitConclusion||step.compound?.justification?.localApplication)return text+'\uFE01';
 return leoExpressionCommand(text)
}
function leoExpressionCommand(text){
 if(text.includes(';')||/\b(?:for every|there (?:do not )?exist|the Law of Excluded Middle|always holds|is\s+true)\b/i.test(text))return text+'\uFE01';
 // Keep plain formulator applications and known logical phrases on the
 // established path. An unknown word around a formula requests the scoped
 // word-pattern reader. Never change the citation or hint syntax itself.
 const body=text.replace(/^\s*\w+\s+/,'').replace(/\s+by\s+using\b.*$/i,'');
 if(/^(?:by|as in|from)\b/i.test(body))return text;
 if(/^\s*Assume /i.test(text)&&!/^we are given\b/i.test(body)&&
    !/^[\p{L}\p{N}_′]+(?:\([, ]*\))?\s*,/u.test(body)){
   const names=body.match(/[\p{L}_][\p{L}\p{N}_′]*/gu)||[];
   if((new Set(names).size!==names.length&&body.includes('('))||/\w\([^()]*\w\(/.test(body))return text+'\uFE01'
 }
 const words=body.replace(/(?:\[[^\[\]]*\]|\b(?:we\s+are\s+given|be\s+arbitrary|be\s+such\s+that|for\s+(?:any|all|every)|there\s+(?:exists|is\s+some)|such\s+that|we\s+have|if|then|and|or|iff|implies|is\s+false|is\s+true|truth|contradiction|false|true|holds|(?:the\s+)?law\s+of\s+excluded\s+middle)\b)/gi,' ');
 return /(?:^|[\s,])\p{L}{2,}(?=\s|,|$)/u.test(words)&&/[\s,]/.test(body)?text+'\uFE01':text
}

// A close spelling can suggest a visible title but may never create a citation.
// Permit one letter entered, omitted, substituted or typed out of order in
// one long word. Require the other words, including their order, to match.
function leoSuggestedCitation(value,options,prefix){
 const key=citationKey(value);
 if(key.length>160||!/^\p{L}+(?: \p{L}+)+$/u.test(key))return;
 const parts=key.split(' ');
 function close(a,b){
   if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1)return false;
   let l=0,r=0;
   while(l<a.length&&l<b.length&&a[l]===b[l])l++;
   while(r<Math.min(a.length,b.length)-l&&a.at(-1-r)===b.at(-1-r))r++;
   a=a.slice(l,a.length-r);b=b.slice(l,b.length-r);
   return Math.max(a.length,b.length)<=1||
     a.length===b.length&&(a.slice(1)+a[0]===b||b.slice(1)+b[0]===a)
 }
 let candidate;
 for(const o of options()){
   if(!o.plain||prefix&&prefix!==o.prefix)continue;
   const title=citationKey(o.name).split(' ');
   if(title.length!==parts.length)continue;
   const i=title.findIndex((t,i)=>t!==parts[i]);
   if(i<0||!close(parts[i],title[i])||title.some((t,j)=>j!==i&&t!==parts[j]))continue;
   if(candidate)return;
   candidate=o.name
 }
 return candidate
}
