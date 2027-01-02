// Name the grammatical role before choosing its wording. All coordinates
// refer to the original sentence, including its local reference anchors.
function writerSituation(unit,marks,env){
 const {rows,i,step,raw}=unit;
 if(!rows||!rows[i]||!raw)return;
 const row=rows[i],r=step||row;
 if(r.comment||r.hidden||r.waiting)return;
 const group=step&&row.paragraph,claim=group?.attached?rows[group.claim]:null;
 const from=step?raw.match(/^\s*(?:\[\d+(?:\.\d+)*\]\s*)?/)[0].length:
   r.cmd?citationBody(r).start:0;
 const body=raw.slice(from);
 if(env.writer==='ada'){
   const words=nativeWriterValue(rows,r);
   if(!words)return;
   const to=raw.replace(/\s*(?:\[\d+(?:\.\d+)*\])?\s*\.?\s*$/,'').length;
   return to>from?{native:{from,to,words,writer:true}}:null
 }
 if(!manuscriptWriters[env.writer]?.phrases)return;
 const confirmed=!!group?.closed&&writerConfirmed(rows,claim);
 const steps=group?.steps||[],index=steps.indexOf(step),prev=steps[index-1],next=steps[index+1];
 const kind=!step?'statement':step.cmd==='assume'?'supposition':
   /^We have shown\b/i.test(body)?'recap':step.cmd==='conclude'?
   /^Conclude (?:by|as in) /i.test(body)?'citation':'deduction':'literal';
 return {raw,rows,i,step,claim,steps,index,prev,next,confirmed,marks,from,body,kind}
}
function writerReplace(edits,from,to,words){
 if(from>to)return;
 for(let k=edits.length-1;k>=0;k--){
   const e=edits[k];
   if((e.from<to&&e.to>from)||(from<=e.from&&e.from<to&&e.from===e.to))edits.splice(k,1)
 }
 edits.push({from,to,words,writer:true})
}
// Split only at the current expression level. Unbalanced groups, raw
// expressions and TeX fragments defeat the more specific phrasing.
function writerSplit(text,pattern){
 if(/[$\\{}\x60"]/.test(text))return [];
 const out=[],stack=[];
 let start=0;
 for(const m of text.matchAll(pattern)){
   const c=m[0];
   if('(['.includes(c))stack.push(c);
   else if(')]'.includes(c)){if(stack.pop()!==(c===')'?'(': '['))return []}
   else if(!stack.length){out.push(text.slice(start,m.index).trim());start=m.index+c.length}
 }
 if(stack.length)return [];
 out.push(text.slice(start).trim());
 return out
}
function writerUnwrap(text){
 text=text.trim();
 while(text[0]==='('&&text.endsWith(')')){
   if(!writerSplit(text.slice(1,-1),/[()[\]]/g).length)break;
   text=text.slice(1,-1).trim()
 }
 return text
}
function writerProposition(text){
 return writerUnwrap(text.replace(/\.\s*$/,'')).replace(/\s+/g,' ')
   .replace(/^(for any \p{L}[₀-₉′]*, )if ([^,]+) then ([^,]+)$/iu,
     (whole,prefix,a,b)=>/\b(?:if|then|iff|and|or|implies)\b/i.test(a+' '+b)?whole:prefix+a+' implies '+b)
}
function writerMatrix(text){
 return text.replace(/^for (?:any|all) (?:[\p{L}\p{N}′_]+(?:\([, ]*\))?\s*,\s*)+(?=\S)/iu,'')
   .replace(/^we have\s+/i,'')
}
function writerEquivalence(text){
 return writerSplit(writerUnwrap(writerMatrix(text)),/[()[\]]|\biff\b|⇔/gi)
}
function writerGiven(step){
 const value=step?.raw?.match(/^(?:\[[\d.]+\]\s*)?(?:Now )?(?:Let .+? be (?:such that|arbitrary and assume) |(?:Assume|Suppose) (?:that )?(?:we are given )?)(.+)\.$/i);
 return value?writerProposition(value[1]):''
}
// Split a single outer implication only. An extra top-level connective
// makes the grouping ambiguous, so keep the original wording in that case.
function writerConditional(text){
 const value=writerUnwrap(text.replace(/\.$/,''));
 const pair=writerSplit(value,/[()[\]]|\bthen\b/gi);
 if(pair.length===2&&/^if /i.test(pair[0]))return [pair[0].slice(3),pair[1]];
 if(/^if /i.test(value))return;
 const arrow=writerSplit(value,/[()[\]]|\b(?:iff|implies)\b|[⇒⇔]/gi);
 if(arrow.length===2&&/^(?:implies|⇒)/i.test(value.slice(arrow[0].length).trimStart()))return arrow
}
// A closing line often changes only the spelling of a connective or the
// name of a bound variable. Never equate different free names or treat a
// user-defined ⇔ as the logical connective.
function writerSameAssertion(left,right,env){
 const key=text=>{
   const s=writerProposition(text);
   return env?.firstOrder?.has('[] ⇔ []')&&!/[\[\]{}$\x60"\\]/.test(s)?
     s.replace(/\s*⇔\s*/g,' iff '):s
 };
 const a=key(left),b=key(right);
 if(!a||!b)return false;
 if(a===b)return true;
 return /^for (?:any|all) /i.test(a)&&/^for (?:any|all) /i.test(b)&&
   writerBoundSpelling(a,b,new Set(env?.pins))===a
}

function writerBranch(steps,index,claim,env){
 const current=steps[index],previous=steps[index-1];
 if(current?.cmd!=='assume'||!previous?.close||!claim)return '';
 const given=writerGiven(current);
 if(!given)return '';
 const prior=steps.slice(0,index).findLast(s=>s.cmd==='assume'&&s.path?.length===current.path?.length&&
   String(s.path.slice(0,-1))===String(current.path.slice(0,-1)));
 const first=writerGiven(prior);
 if(!first)return '';
 const pair=writerEquivalence(citationBody(claim).s);
 if(pair.length===2&&writerSameAssertion(first,pair[0],env)&&writerSameAssertion(given,pair[1],env))return 'reverse';
 function consequence(step){
   const at=steps.indexOf(step);
   const end=steps.slice(at+1).find(t=>t.close&&String(t.path)===String(step.path));
   const closed=end?.raw.match(/^We have shown (?:that )?(.+)\.$/i);
   const pair=closed&&writerConditional(closed[1]);
   return pair&&writerProposition(pair[0])===writerGiven(step)?writerProposition(pair[1]):''
 }
 const goal=consequence(prior);
 return goal&&first!==given&&goal===consequence(current)?'case':''
}
function writerConditions(value){
 const items=writerSplit(value,/[()[\]]|,|\band\b/gi);
 return items.length?items.map(writerUnwrap):[value]
}
function writerSameClaim(a,b){
 function key(text){
   const clean=text.trim().replace(/\.$/,'').replace(/,\s*(?=if |we have )/i,' ');
   const match=clean.match(/^(.*?\bif )(.+?)(?:,?\s+then )(.+)$/i);
   if(!match)return clean.replace(/^For /,'for ');
   return JSON.stringify([match[1].replace(/^For /,'for ').replace(/^If /,'if '),
     writerConditions(match[2]),writerConditions(match[3])])
 }
 return key(a)===key(b)
}
// The omitted binders must all have free uses. When a local binder
// repeats an outer name, prefer explicit scopes to a shorter sentence.
function writerUniversalFormula(formula,declared){
 if(!formula||/[$\\{}\x60"]/.test(formula)||!writerSplit(formula,/[()[\]]/g).length)return false;
 if(renameBinders(formula).some(b=>declared.has(b.token)))return false;
 // Symbolic binders can list several names, including P() and R(,).
 // A comma inside a formulator is part of its arity.
 for(const match of formula.matchAll(/[∀∃]/gu)){
   const names=formula.slice(match.index+1).match(/^\s*\(((?:[^()]|\([,\s]*\))*)\)/u)?.[1];
   if(!names)return false;
   const bound=[];
   renameList(names,0,names.length,d=>bound.push(d.token));
   if(!bound.length||bound.some(t=>declared.has(t)))return false
 }
 return true
}
// Keep the original variable list as a mathematical span. It has its
// own source positions even when the surrounding prose changes order.
function writerFrame(edits,from,to,start,names,frame){
 writerReplace(edits,from,start,frame[0]);
 writerReplace(edits,start+names.length,to,frame[1])
}
// Leo treats this name as a proposition in a spoken clause, and as
// a noun after a standalone "Suppose", "Assume" or "Assuming".
function writerLawClause(unit,{from,to},role,edits){
 const {raw,step,rows,i}=unit;
 const row=rows?.[i],r=step||row;
 if(!r||r.comment||r.hidden||r.waiting)return;
 if(step){
   if(!['assume','conclude'].includes(step.cmd))return;
   if(step.cmd==='assume'&&/^(?:\[[\d.]+\]\s*)?(?:Now )?(?:Assume|Suppose) (?:that |we are given )?$/i.test(raw.slice(0,from))&&
      /^\.\s*$/.test(raw.slice(to)))return;
 }else if(!['theorem','lemma','proposition','corollary','conjecture','axiom'].includes(row.cmd))return;
 const leading=!step&&from===citationBody(row).start&&role!=='premise';
 const article=leading?'The ':'the ';
 edits.push({from,to,words:article+'Law of Excluded Middle holds',writer:true,law:true})
}
// A declaration can be read from the hypotheses immediately surrounding
// it. Use the parser's next step and scope, irrespective of line breaks,
// the name of the hypothesis, or whether the proof has been confirmed.
function writerRecoverable(step,group,declared,used,env){
 if(env?.writer!=='leo'||!env.implicit||step?.cmd!=='assume'||!group||
    step.hidden||step.waiting||step.malformed||step.comment)return false;
 const at=step.index-group.start;
 if(group.steps[at-1]!==step)return false;
 let previous=step,next;
 for(let i=at;;i++){
   next=group.steps[i];
   if(next?.cmd!=='assume'||next.hidden||next.comment||next.waiting||next.malformed||
      String(next.open?next.path.slice(0,-1):next.path)!==String(previous.visibleIn))return false;
   // Leo groups consecutive declarations in one paragraph. They have
   // no assertion of their own, so test the combined list together.
   if(!step.arbitrary||next.physical!==step.physical||!next.arbitrary||
      next.mark||next.name||next.tags?.length)break;
   const extra=writerDeclarationTokens(next);
   if(!extra?.length||extra.some(t=>declared.has(t)))return false;
   if(previous===step)declared=new Set(declared);
   for(const t of extra)declared.add(t);
   previous=next
 }
 const raw=next.raw.replace(/^\[[\d.]+\]\s*/,'');
 const local=raw.match(/^Let (.+?) be (?:such that|arbitrary and assume) /i);
 if(local){
   const names=writerSplit(local[1],/[()[\]]|,|\band\b/gi);
   if(!names.length||names.some(n=>!renameHead(renameToken(n))||declared.has(renameToken(n))))return false
 }else if(!/^(?:Assume|Suppose) /i.test(raw))return false;
 const given=writerGiven(next).replace(/^(?:furthermore|further|moreover),?\s+/i,'');
 if(!writerUniversalFormula(given,declared))return false;
 // A declaration in the next list is not an application of the old name.
 const facts=writerSplit(given,/[()[\]]|,|\band\b/gi);
 if(facts.some(f=>declared.has(renameToken(writerUnwrap(f)))))return false;
 const seen=new Set(used);
 for(const hit of displayApplications(given,[...env.pins,...declared],declared))seen.add(hit.token);
 for(const t of declared)if(!seen.has(t)||env.pins.has(t)||!shortInput(env.implicit,t))return false;
 return true
}

// Test the complete list of assumptions, including those after a comma.
// A local binder in a premise can re-use a name from the declaration.
function leoIndependentPremise(text,env){
 const m=/^(\s*(?:\[[\d.]+\]\s*)?(?:Now\s+)?Let\s+)(.+?)(\s+be\s+such\s+that\s+)(.+?)\.\s*$/i.exec(text);
 if(!m)return;
 const names=writerSplit(m[2],/[()[\]]|,|\band\b/gi).map(renameToken);
 if(!names.length||names.some(n=>!renameHead(n)))return;
 const declarations=new Set(names),facts=m[4],local=renameBinders(facts);
 const uses=displayApplications(facts,[...env.pins,...declarations],declarations);
 if(uses.some(h=>!local.some(b=>b.token===h.token&&b.lead<=h.from&&h.from<b.limit)))return;
 const from=m[1].length+m[2].length;
 const article=/^Law of Excluded Middle\b/.test(facts)?'the ':'';
 return {from,to:from+m[3].length,words:' be arbitrary and assume '+article,writer:true}
}

function writerPrefix(s,env,edits,phrase){
 const {raw,body,from,step,claim,confirmed,steps,index}=s;
 const leo=env.writer==='leo',branch=leo&&confirmed&&writerBranch(steps,index,claim,env);
 for(const edit of edits){
   if(!edit.words||!edit.words.includes('we are given'))continue;
   edit.words=edit.words.replace(/ we are given/,'');
   if(s.kind==='supposition'){
     edit.words=edit.words.replace(/^Assume$/i,phrase.supposition.trim());
     if(!leo)edit.words=edit.words.replace(/and assume$/,'and suppose that')
   }
 }
 if(step&&s.kind!=='supposition')return;
 if(!step){
   if(!leo||!['theorem','lemma','proposition','corollary'].includes(s.rows[s.i].cmd))return;
   if(edits.some(e=>e.from===from&&e.words===phrase.lawUniversal))return;
   const law=/^For any (.+?),? if Law of Excluded Middle then\s+/u.exec(body);
   if(law&&/^[\p{L}\p{N}_′]+(?:\([, ]*\))?(?:,\s*[\p{L}\p{N}_′]+(?:\([, ]*\))?)*$/u.test(law[1])&&body.slice(law[0].length).trim()){
     writerFrame(edits,from,from+law[0].length,from+'For any '.length,law[1],phrase.lawStatement)
   }
   const given=/^If we are given\s+/i.exec(body);
   if(given)writerReplace(edits,from,from+given[0].length,'If ');
   return
 }
 const now=body.match(/^Now\s+/i)?.[0].length||0,lead=from+now;
 const opening=edits.find(e=>e.from===lead&&e.to>lead&&e.words);
 const word=raw.slice(lead).match(/^(?:Assume|Suppose) (?:that |we are given )?/i);
 const law=leo&&body.match(/^Let ([\p{L}\p{N}_′]+(?:\([, ]*\))?(?:,\s*[\p{L}\p{N}_′]+(?:\([, ]*\))?)*) be such that Law of Excluded Middle\.$/u);
 if(law&&opening?.words.trim()===phrase.supposition.trim()){
   writerReplace(edits,from,raw.length,phrase.lawOnly);
   return
 }
 if(leo&&!opening){
   const independent=leoIndependentPremise(raw,env);
   if(independent){
     // Keep each declaration in its own math span and preserve any
     // reference to a premise. Only the words joining them change.
     writerReplace(edits,independent.from,independent.to,independent.words);
     for(let i=edits.length-1;i>=0;i--)if(edits[i].law&&edits[i].from===independent.to)edits.splice(i,1);
     return
   }
 }
 const lower=w=>w[0].toLowerCase()+w.slice(1);
 if(opening||word){
   let words=opening?.words||phrase.supposition;
   if(leo&&/^Suppose that$/i.test(words.trim())&&/^Law of Excluded Middle\.$/.test(raw.slice(opening?.to??lead+word[0].length).trim())){
     words=words.replace(/that/,'the')
   }
   if(branch||now)words=lower(words);
   if(branch)words=phrase[branch]+words;
   writerReplace(edits,branch?from:lead,opening?.to??lead+word[0].length,words)
 }else if(branch&&/^let /i.test(raw.slice(lead)))writerReplace(edits,from,lead+4,phrase[branch]+'let ')
}
// A proof can also start by repeating the entire
// outer list the reader already inferred in the attached statement.
// Use the same free-occurrence and pin checks on the closing assertion,
// which can spell out equivalences as pairs of implications.
function writerProofInputs(claim,steps,env){
 const first=steps[0];
 if(!claim||!env?.implicit||env.writer!=='leo'||first?.cmd!=='assume'||
    first.mark||first.name||first.tags?.length||first.hidden||first.waiting)return;
 const list=first.raw.match(/^Let (.+?) be arbitrary\.$/i)?.[1];
 if(!list)return;
 const statement=citationBody(claim).s+'.';
 const head=statement.match(/^For (?:any|all) (.+?),\s*(?:we have|if)\s+/i);
 if(!head||head[1]!==list)return;
 const implicit=premiseEdits(statement,[],{...env,universalFrom:0}).find(e=>e.from===0);
 if(implicit&&implicit.to>=head[0].trimEnd().length&&
    steps.some(t=>t.cmd==='conclude'&&!t.close&&!t.hidden&&!t.waiting&&!t.comment))return list
}
function writerDeclarationTokens(step){
 const list=step.raw.match(/^Let (.+?) be arbitrary\.$/i)?.[1];
 if(!list)return;
 const tokens=writerSplit(list,/[()[\]]|,|\band\b/gi).map(renameToken);
 if(tokens.length&&tokens.every(renameHead)&&new Set(tokens).size===tokens.length)return tokens
}
// Elide an entire standalone declaration only if no label or citation
// needs that line. The heading and paragraph layout use this same test.
function writerOmitDeclaration(rows,step,env){
 if(env?.writer!=='leo'||!env.implicit||step.cmd!=='assume'||step.mark||step.name||
    step.tags?.length||step.hidden||step.waiting||step.malformed)return false;
 const tokens=writerDeclarationTokens(step);
 const group=rows[step.physical]?.paragraph;
 if(!tokens||!group)return false;
 const {steps}=group;
 if(!(step===steps[0]&&group.closed&&writerProofInputs(rows[group.claim],steps,env))&&
    !writerRecoverable(step,group,new Set(tokens),new Set(),env))return false;
 return !writerCitedStep({steps,step,rows,i:step.physical,next:steps[step.index-group.start]})
}
function writerClosingInputs(s,env){
 if(s?.kind!=='recap'||env.writer!=='leo'||!s.step.close||s.next?.cmd!=='qed'||
    s.step.mark||s.step.name||s.step.tags?.length||!s.claim)return;
 const head=s.raw.match(/^We have shown (?:that )?(?=for (?:any|all) )/i);
 if(!head)return;
 const start=head[0].length,tail=s.raw.slice(start);
 const list=tail.match(/^for (?:any|all) (.+?),\s*we have\s+/i)?.[1];
 if(list&&list===writerProofInputs(s.claim,s.steps,env))return start
}
function writerArbitrary(s,edits,env){
 const {raw,confirmed,claim,step,prev,next}=s;
 if(!confirmed||step.mark||step.name)return;
 const match=t=>!t?.mark&&!t?.name&&t?.cmd==='assume'&&t.raw.match(/^Let (\p{L}[₀-₉′]*) be arbitrary\.$/u)?.[1];
 const variable=match(step);
 if(!variable)return;
 const statement=citationBody(claim).s;
 function pair(a,b){
   const x=match(a),y=match(b);
   if(!x||!y||x===y||a.physical!==b.physical||String(b.path.slice(0,-1))!==String(a.path))return false;
   if(writerOmitDeclaration(s.rows,a,env)||writerOmitDeclaration(s.rows,b,env))return false;
   return statement.includes('∀('+x+')(∀('+y+')(')||statement.includes('for any '+x+', '+y+',')||statement.startsWith('For any '+x+', '+y+',')
 }
 if(pair(prev,step))writerReplace(edits,0,4,'');
 if(pair(step,next))writerReplace(edits,raw.length-' be arbitrary.'.length,raw.length,',')
}
// Separate the citation header from the result. Neither the colon in an
// ADA substitution nor a word in the matched title is a delimiter.
function writerHeader(s){
 const {raw,from,marks}=s;
 const start=from+s.body.match(/^Conclude (?:by|as in) /i)[0].length,refs=[];
 for(const m of [...marks,...(s.step?.tags||[])].sort((a,b)=>a.from-b.from||b.to-a.to)){
   if(m.from<start||m.from<refs.at(-1)?.to||(!m.num&&!/^(citation|ref|label)\b/.test(m.cls||'')))continue;
   const suffix=raw.slice(m.to).match(/^#\d+/)?.[0]||'';
   refs.push({from:m.from,to:m.to+suffix.length})
 }
 const items=[];
 let depth=0,delimiter=-1;
 for(let i=start;i<raw.length;i++){
   const ref=refs[items.length];
   if(ref&&i===ref.from){items.push(ref);i=ref.to-1;continue}
   if('([{'.includes(raw[i]))depth++;
   else if(')]}'.includes(raw[i]))depth--;
   if(depth<0)return;
   if(!depth&&raw[i]===':'&&/\s/.test(raw[i+1])){delimiter=i;break}
 }
 if(delimiter===-1||!raw.slice(delimiter+1).trim())return;
 const result=delimiter+1+raw.slice(delimiter+1).match(/^\s*/)[0].length;
 return {start,items,delimiter,result}
}
function writerImplicationName(s,ref,phrase){
 const tag=s.step.tags?.find(t=>t.from===ref.from);
 if(!tag)return '';
 const target=s.steps.find(t=>t.stamp===tag.num&&t.cmd==='assume');
 const part=s.raw.slice(tag.to,ref.to);
 if(!target||!/^#\d+$/.test(part))return '';
 const number=displayedPart(target,part);
 const given=writerGiven(target);
 const clauses=writerSplit(given,/[()[\]]|,|\band\b|∧/gi);
 if(clauses.length!==2||!clauses.every(c=>{
   const text=writerMatrix(writerUnwrap(c));
   return writerSplit(text,/[()[\]]|\bimplies\b|⇒/gi).length===2||/^if .+ then .+$/i.test(text)
 }))return '';
 if(/^Let /i.test(target.raw.replace(/^\[[\d.]+\]\s*/,''))&&number===part&&!/we are given/i.test(target.raw))return '';
 return number==='#1'?phrase.first:number==='#2'?phrase.second:''
}
// A checked equivalence alone does not tell us which reference proves
// which direction. Require simple, simultaneous parameter substitutions
// and match both sides of each cited implication, in order.
function writerDirection(s,ref,detail,input,output,env){
 const id=s.raw.slice(ref.from,ref.to).match(/^Theorem (\d+(?:\.\d+)*)$/i)?.[1];
 const spec=detail.match(/^ with (.+) keeping (\d+(?:, *\d+)*)$/);
 if(!id||!spec)return false;
 const row=s.rows.find(r=>!r.depth&&r.stamp===id&&r.cmd==='theorem');
 const parts=row&&citationBody(row).s.match(/^For any (.+?),? if (.+) then (.+)$/i);
 if(!parts)return false;
 const names=parts[1].split(/,\s*/),args=spec[1].split(/,\s*/);
 const simple=/^\p{L}[₀-₉′]*(?:\(\))?$/u;
 if(names.length!==args.length||names.some((n,i)=>!simple.test(n)||!simple.test(args[i])||
   n.endsWith('()')!==args[i].endsWith('()')))return false;
 const map=new Map(names.map((n,i)=>[n.replace('()',''),args[i].replace('()','')]));
 if(map.size!==names.length||new Set(map.values()).size!==map.size)return false;
 const instantiate=a=>a.replace(/[\p{L}\p{N}_′]+/gu,x=>map.get(x)??x);
 const native=new Set(Array.from(env.firstOrder||[],displayName));
 const texts=[parts[2],parts[3],input,output];
 if(texts.some(a=>Array.from(a).some(c=>'∧∨⇒⇔¬'.includes(c)&&!native.has(c))))return false;
 if(texts.some(a=>/[∀∃]|\b(?:for|there)\b/.test(a))&&names.some((n,i)=>n!==args[i]))return false;
 const held=spec[2].split(/,\s*/).map(Number);
 const inputs=writerSplit(parts[2],/[()[\]]|,/g);
 if(!inputs.length||inputs.length!==held.length||held.some((n,i)=>n!==names.length+1+i))return false;
 function tree(raw,d=0){
   if(d>25)return;
   const value=writerUnwrap(raw);
   if(!value)return;
   for(const [op,pattern] of [['⇒',/[()[\]]|\bimplies\b|⇒/gi],['∨',/[()[\]]|\bor\b|∨/gi],['∧',/[()[\]]|,|\band\b|∧/gi]]){
     const list=writerSplit(value,pattern);
     if(!list.length)return;
     if(list.length>1){
       const children=list.map(x=>tree(x,d+1));
       if(children.every(Boolean))return [op,...children];
       return
     }
   }
   const negative=value.match(/^¬\((.*)\)$/)||value.match(/^(.+) is false$/i);
   if(negative){
     const sub=tree(negative[1],d+1);
     if(sub)return ['¬',sub];
     return
   }
   return value
 }
 const same=(a,b)=>{const x=tree(instantiate(a)),y=tree(b);return x&&y&&JSON.stringify(x)===JSON.stringify(y)};
 return same(parts[2],input)&&same(parts[3],output)
}
// In a simultaneous rewrite, hiding the inputs can leave several identical
// citations. Keep the original range (and link) of the first occurrence.
// Never treat an input, a witness name or a second visible part as a repeat.
function writerCitationList(s,{start,items,delimiter},withoutParts){
 if(items.length<2||items[0].from!==start)return;
 const shown=[],seen=new Set();
 for(const [i,item] of items.entries()){
   const next=items[i+1],gap=s.raw.slice(item.to,next?.from??delimiter);
   const join=next&&/\s+and by\s+$/i.exec(gap);
   if(next&&!join)return;
   const detail=next?gap.slice(0,join.index):gap;
   if(detail&&(!/^ (?:with|keeping|taking) /i.test(detail)||/\b(?:calling|and by)\b/i.test(detail)))return;
   const text=s.raw.slice(item.from,item.to);
   const label=withoutParts?text.replace(/#\d+$/,''):text;
   const target=s.marks.find(m=>m.from===item.from&&m.ref)?.ref||
     s.step?.tags?.find(t=>t.from===item.from)?.num;
   const key=label+'\n'+(target||'');
   if(!seen.has(key))shown.push(item);
   seen.add(key)
 }
 return shown
}
function writerJoinCitations(shown,delimiter,edits){
 for(let i=1;i<shown.length;i++)
   writerReplace(edits,shown[i-1].to,shown[i].from,i===shown.length-1?' and ':', ');
 if(shown.at(-1).to<delimiter)writerReplace(edits,shown.at(-1).to,delimiter,'')
}
function writerCitations(s,env,edits,phrase){
 const {raw,from,confirmed,claim,step}=s,header=writerHeader(s);
 if(!header)return;
 const {start,items,delimiter,result}=header;
 const leo=env.writer==='leo',hide=active.displays.showSpecialisations===false;
 const withoutParts=active.displays.showPartNumbers===false;
 const replace=(a,b,value)=>writerReplace(edits,a,b,value);
 const [first,last]=items;
 let lead=phrase.citation;
 if(leo&&items.length===1&&first.from===start&&withoutParts)lead+=writerImplicationName(s,first,phrase);
 replace(from,start,lead);
 const name=raw.slice(start,delimiter).match(/, calling the witness ([\p{L}\p{N}_′]+)((?: (?:keeping|taking) \d+(?:, *\d+)*)*)$/u);
 if(leo&&name&&(!name[2]||hide)&&raw.startsWith(name[1]+' and ',result)&&raw.slice(result+name[1].length+5).match(/[\p{L}\p{N}_′]+/gu)?.includes(name[1])){
   replace(start+name.index,result,phrase.choice);
   replace(result+name[1].length,result+name[1].length+5,phrase.condition);
   return
 }
 const conditional=leo&&(/^(?:if |for (?:any|all) |there |\bwe have )/i.test(raw.slice(result))||
   edits.some(e=>e.from===result&&e.law)||
   edits.some(e=>e.from===result&&/^(?:if |for (?:any|all|every) |there |it is false that )/i.test(e.words||'')));
 const consequence=conditional?phrase.consequenceClause:phrase.consequence;
 const contradiction=leo&&raw.slice(result)==='contradiction.';
 if(contradiction)replace(delimiter,raw.length,phrase.consequenceAbsurd);
 else replace(delimiter,result,consequence);
 if(!leo||!first)return;
 const conclusion=raw.slice(result).replace(/\.$/,'');
 const key=t=>raw.slice(t.from,t.to).replace(/#\d+$/,'');
 const pos=t=>raw.slice(t.from,t.to).match(/#(\d+)$/)?.[1];
 const shown=hide&&writerCitationList(s,header,withoutParts);
 let join;
 if(items.length===2&&first.from===start){
   const connector=raw.slice(first.to,last.from).match(/\s+and by\s+$/i);
   if(!connector)return;
   join=first.to+connector.index;
   const a=raw.slice(first.to,join),b=raw.slice(last.to,delimiter);
   const same=key(first)===key(last)&&/^(?:\[[\d.]+\]|(?:Theorem|Proposition|Lemma|Observation|Corollary|Axiom) (?:\w+\.)?\d+(?:\.\d+)*)$/.test(key(first));
   const remove=hide&&withoutParts&&confirmed&&!contradiction;
   const pair=writerEquivalence(conclusion);
   const final=pair.length===2&&!step.mark&&s.next?.cmd==='qed'&&claim&&
     writerMatrix(citationBody(claim).s)===conclusion;
   const application=x=>!x||/^ (?:with |keeping |taking )/.test(x);
   if(remove&&application(a)&&application(b)){
     if(same&&a===' keeping 1 taking 1'&&b===' keeping 1 taking 2'&&
        /^\[[\d.]+\]$/.test(key(first))&&s.steps.some(t=>t.cmd==='assume'&&'['+t.stamp+']'===key(first))){
       replace(from,start,phrase.either);replace(first.to,result,phrase.consequence);return
     }
     if(same&&final&&pos(first)==='1'&&pos(last)==='2'&&a===b){
       replace(from,start,phrase.both);replace(first.to,raw.length,'.');return
     }
     if(same&&a===b&&pos(first)&&pos(last)&&pos(first)!==pos(last)){
       replace(from,start,phrase.usingParts);replace(first.to,result,consequence);return
     }
     if(same&&a!==b&&/^ with /.test(a)&&/^ with /.test(b)&&pos(first)===pos(last)){
       replace(from,start,phrase.twice);replace(first.to,result,phrase.double);return
     }
     if(!same&&final&&writerDirection(s,first,a,pair[0],pair[1],env)&&writerDirection(s,last,b,pair[1],pair[0],env)){
       replace(from,start,phrase.forward);replace(first.to,last.from,phrase.backward);replace(last.to,raw.length,'.');return
     }
   }
   if(!shown){
     if(hide&&application(a)&&!/\bcalling\b/.test(a))replace(first.to,last.from,' and ');
     else replace(join,last.from,' and ')
   }
 }
 if(shown){
   writerJoinCitations(shown,delimiter,edits);
   return
 }
 if(hide)for(const [k,t] of items.entries()){
   const end=k===0&&join?join:delimiter;
   if(end<=t.to||join&&k===0||items[k+1]&&items[k+1].from<end)continue;
   if(/^(?: (?:keeping|taking) \d+(?:, *\d+)*)+$/.test(raw.slice(t.to,end)))replace(t.to,end,'')
 }
}
// Keep the destination of a cited closing step even if it has no label.
// Cache only within the parsed paragraph, whose step identities change
// with the manuscript. A bare @address may bypass the citation parser.
const writerCitedSteps=new WeakMap();
function writerCitedStep(s){
 if(s.next?.cmd==='qed')return false;
 const {steps,step,rows,i}=s;
 let cited=writerCitedSteps.get(steps);
 if(!cited){
   cited=new Set();
   let scope;
   for(const t of steps){
     for(const tag of t.tags||[])cited.add(tag.num);
     for(const [ref] of t.raw.matchAll(/@\d+(?:\.\d+)*/g))cited.add(ref);
     if(t.comment||t.waiting||t.malformed)continue;
     const hits=resolvedSites.get(t)||referenceSites(scope??=stepContext(rows,rows[i].paragraph),t.index);
     for(const h of hits)if(h.target)cited.add(h.target.ref)
   }
   writerCitedSteps.set(steps,cited)
 }
 return cited.has(step.stamp)||cited.has('@'+step.n)
}
// Compare the explicit conclusion, never a citation title, search hint
// or implicit "as in" result. Use the parser's top-level colon.
function writerStatedResult(step){
 if(step?.cmd!=='conclude'||step.malformed||step.waiting||step.hidden||step.comment)return;
 const text=step.raw.replace(/^\[[\d.]+\]\s*/,'');
 if(step.close)return text.match(/^We have shown (?:that )?(.+)\.$/i)?.[1];
 const body=text.match(/^Conclude (.+)\.$/i)?.[1];
 if(!body||/^(?:as in|from) /i.test(body))return;
 if(!/^by /i.test(body))return body;
 const colon=conclusionColon(body);
 if(colon>=0)return body.slice(colon+1).trim()
}
// The reader has already seen the introduction and the deduction. Suppress
// only the one scope being discharged. A previous closing can supply the
// result of that scope, so nested discharges are checked one at a time.
function writerRepeatedClosing(s,value,visible,env){
 const {steps,index,step,prev,next,claim}=s;
 if(!step.path?.length||prev.physical!==step.physical||step.exits||
    String(prev.visibleIn)!==String(step.path)||
    String(step.visibleIn)!==String(step.path.slice(0,-1)))return false;
 const start=step.path.at(-1)-1,opening=steps[start],earlier=writerStatedResult(prev);
 if(!earlier||opening?.cmd!=='assume'||!visible(opening)||opening.malformed||opening.waiting)return false;
 const same=(a,b)=>writerSameAssertion(a,b,env);
 let closing=writerProposition(value);
 const declared=opening.raw.match(/^(?:\[[\d.]+\]\s*)?Let (.+?) be (?:arbitrary\.|such that )/i)?.[1];
 if(declared){
   // Match the full list, including arities and order. Do not strip a
   // universal that was never introduced in this precise scope.
   const names=closing.match(/^for (?:any|all) /i);
   if(!names||!closing.slice(names[0].length).startsWith(declared))return false;
   const tail=closing.slice(names[0].length+declared.length);
   const lead=tail.match(/^(?:,\s*(?:we have\s+)?|\s+we have\s+)/i);
   if(!lead)return false;
   closing=writerUnwrap(tail.slice(lead[0].length))
 }else if(opening.arbitrary)return false;
 const pair=writerConditional(closing);
 // At a transition the reader must still be able to see where the
 // assumption stops. A synthesis can join the two directions of an iff.
 if(!next?.close&&next?.cmd!=='qed'&&!writerBranch(steps,index+1,claim,env)&&
    writerBranch(steps,start,claim,env)!=='case'){
   const result=writerStatedResult(next);
   if(!pair||!result||result.includes('⇔')&&!env.firstOrder?.has('[] ⇔ []'))return false;
   const sides=writerSplit(writerUnwrap(result),/[()[\]]|\biff\b|⇔/gi);
   if(sides.length!==2||!same(sides[0],pair[1])||!same(sides[1],pair[0]))return false
 }
 if(!opening.arbitrary){
   if(!pair)return false;
   const assumption=writerGiven(opening);
   if(!assumption||!same(assumption,pair[0])&&
      JSON.stringify(writerConditions(pair[0]))!==JSON.stringify(writerConditions(assumption)))return false;
   closing=pair[1]
 }
 if(same(earlier,closing))return true;
 const left=writerConditional(earlier),right=writerConditional(closing);
 return !!left&&!!right&&left.every((x,i)=>same(x,right[i]))
}

function writerRecap(s,env,edits,phrase){
 const {raw,from,body,step,next,prev,claim,confirmed,marks}=s;
 const prefix=body.match(/^We have shown (?:that )?/i)?.[0];
 if(!prefix)return;
 if(env.writer==='leo'&&confirmed&&step.close&&!step.mark&&!step.name&&!step.tags?.length&&
    !step.hidden&&prev?.cmd==='conclude'&&!marks.some(m=>/^citation|^ref/.test(m.cls))){
   const value=body.slice(prefix.length);
   const visible=t=>!t.hidden&&!t.comment&&
     (typeof observationOmissions!=='function'||!observationOmissions(s.rows).hidden.has(t));
   if(visible(prev)&&(next?.cmd==='qed'&&writerSameClaim(value,citationBody(claim).s)||
      writerRepeatedClosing(s,value,visible,env))&&!writerCitedStep(s)){
     writerReplace(edits,0,raw.length,'');return
   }
 }
 if(env.writer==='leo'&&body.slice(prefix.length)==='contradiction.'){
   writerReplace(edits,from,raw.length,phrase.contradiction+'.');return
 }
 if(env.writer==='leo'&&confirmed&&prev&&step.close&&
    (prev.close||/\bcontradiction\.$/.test(prev.raw))){
   writerReplace(edits,from,from+prefix.length,phrase.conclusion);return
 }
 if(phrase.recap)writerReplace(edits,from,from+prefix.length,phrase.recap)
}
function writerClosing(s,env){
 if(env?.writer!=='leo'||!s?.confirmed||s.kind!=='recap'||!s.claim||!s.step.close||s.step.tags?.length)return;
 const earlier=citationBody(s.claim).s;
 const protect=new Set(env.pins||[]);
 for(const t of s.steps.slice(0,s.index)){
   if(t.path?.some((id,j)=>id!==s.step.path?.[j]))continue;
   const names=t.raw.match(/(?:\bLet (.+?) be (?:arbitrary|such that)|calling the witness ([\p{L}\p{N}_′]+))/iu);
   if(names)for(const name of (names[1]||names[2]).split(/,\s*/))protect.add(name)
 }
 const opening=s.raw.match(/^(?:\[[\d.]+\]\s*)?We have shown (?:that )?/i)?.[0];
 if(!opening||!s.raw.endsWith('.'))return;
 const aligned=opening+writerBoundSpelling(earlier,s.raw.slice(opening.length,-1),protect)+'.';
 // Preserve every source position, including labels and hidden details.
 if(aligned!==s.raw&&aligned.length===s.raw.length)return aligned
}
function writeSituation(s,env,edits){
 const {from,body,raw,kind,step}=s,phrase=manuscriptWriters[env.writer]?.phrases;
 if(!phrase||!kind)return;
 writerPrefix(s,env,edits,phrase);
 for(const edit of edits)if(edit.law){
   // A universal opening can already have replaced "we have" with
   // "The following always holds". Only a surviving verb takes "that".
   const have=/\bwe have\s+$/i.exec(raw.slice(0,edit.from));
   if(have&&!edits.some(e=>e.from<edit.from&&e.to>have.index))edit.words='that '+edit.words
 }
 if(!step)return;
 if(kind==='supposition'&&writerOmitDeclaration(s.rows,step,env)){
   writerReplace(edits,0,raw.length,'');return
 }
 if(kind==='recap'){
   writerRecap(s,env,edits,phrase);
   const intro=env.universalFrom!=null&&edits.find(e=>e.from===env.universalFrom&&e.words===phrase.universal);
   if(intro){
     writerReplace(edits,0,intro.to,phrase.universalConclusion);
     edits.at(-1).assertionEnd=intro.assertionEnd
   }
 }
 if(kind==='citation')writerCitations(s,env,edits,phrase);
 if(kind==='deduction'){
   if(/^Conclude contradiction\.$/i.test(body))writerReplace(edits,from,raw.length,phrase.contradiction+'.');
   else if(/^Conclude (?!as in |from |by )/i.test(body)){
     writerReplace(edits,from,from+9,phrase.deduction);
     if(env.writer==='leo'&&body.endsWith(' by citation.'))writerReplace(edits,raw.length-13,raw.length-1,'')
   }
 }
 if(env.writer==='leo'){
   if(kind==='supposition')writerArbitrary(s,edits,env);
   writerImplications(s,env,edits)
 }
}
