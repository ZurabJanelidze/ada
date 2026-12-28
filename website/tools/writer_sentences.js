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
 const value=step?.raw?.match(/^(?:\[[\d.]+\]\s*)?(?:Now )?(?:Let .+? be such that |(?:Assume|Suppose) (?:that )?(?:we are given )?)(.+)\.$/i);
 return value?writerProposition(value[1]):''
}
function writerBranch(steps,index,claim){
 const current=steps[index],previous=steps[index-1];
 if(current?.cmd!=='assume'||!previous?.close||!claim)return '';
 const given=writerGiven(current);
 if(!given)return '';
 const prior=steps.slice(0,index).findLast(s=>s.cmd==='assume'&&s.path?.length===current.path?.length&&
   String(s.path.slice(0,-1))===String(current.path.slice(0,-1)));
 const first=writerGiven(prior);
 if(!first)return '';
 const pair=writerEquivalence(citationBody(claim).s);
 if(pair.length===2&&first===writerProposition(pair[0])&&given===writerProposition(pair[1]))return 'reverse';
 function consequence(step){
   const at=steps.indexOf(step);
   const end=steps.slice(at+1).find(t=>t.close&&String(t.path)===String(step.path));
   const closed=end?.raw.match(/^We have shown (?:that )?if (.+?) then (.+)\.$/i);
   return closed&&writerProposition(closed[1])===writerGiven(step)?writerProposition(closed[2]):''
 }
 const goal=consequence(prior);
 return goal&&first!==given&&goal===consequence(current)?'case':''
}
function writerParagraphBreak(rows,i,step){
 const g=rows[i].paragraph;
 return step.cmd==='assume'&&g.closed&&g.attached&&writerConfirmed(rows,rows[g.claim])&&
   !!writerBranch(g.steps,g.steps.indexOf(step),rows[g.claim])
}
function writerSameClaim(a,b){
 function key(text){
   const clean=text.trim().replace(/\.$/,'').replace(/,\s*(?=if |we have )/i,' ');
   const match=clean.match(/^(.*?\bif )(.+?)(?:,?\s+then )(.+)$/i);
   if(!match)return clean.replace(/^For /,'for ');
   const conditions=writerSplit(match[2],/[()[\]]|,|\band\b/gi);
   return conditions.length?JSON.stringify([match[1].replace(/^For /,'for ').replace(/^If /,'if '),conditions,match[3]]):text
 }
 return key(a)===key(b)
}
// Implicit declarations are already resolved by premiseEdits. Retain its
// choice of visible binders and its component numbering.
function writerPrefix(s,env,edits,phrase){
 const {raw,body,from,step,claim,confirmed,steps,index}=s;
 const leo=env.writer==='leo',branch=leo&&confirmed&&writerBranch(steps,index,claim);
 for(const edit of edits){
   if(!edit.words||!edit.words.includes('we are given'))continue;
   edit.words=edit.words.replace(/ we are given/,'');
   if(s.kind==='supposition')edit.words=edit.words.replace(/^Assume$/i,phrase.supposition.trim()).replace(/and assume$/,'and suppose that')
 }
 if(step&&s.kind!=='supposition')return;
 if(!step){
   if(!leo||!['theorem','lemma','proposition','corollary'].includes(s.rows[s.i].cmd))return;
   const law=/^For any (.+?),? if Law of Excluded Middle then\s+/u.exec(body);
   if(law&&/^[\p{L}\p{N}_′]+(?:\([, ]*\))?(?:,\s*[\p{L}\p{N}_′]+(?:\([, ]*\))?)*$/u.test(law[1])&&body.slice(law[0].length).trim()){
     writerReplace(edits,from,from+law[0].length,phrase.lawStatement(law[1]))
   }
   const given=/^If we are given\s+/i.exec(body);
   if(given)writerReplace(edits,from,from+given[0].length,'If ');
   return
 }
 const now=body.match(/^Now\s+/i)?.[0].length||0,lead=from+now;
 const opening=edits.find(e=>e.from===lead&&e.to>lead&&e.words);
 const word=raw.slice(lead).match(/^(?:Assume|Suppose) (?:that |we are given )?/i);
 const law=leo&&body.match(/^Let ([\p{L}\p{N}_′]+(?:\([, ]*\))?(?:,\s*[\p{L}\p{N}_′]+(?:\([, ]*\))?)*) be such that Law of Excluded Middle\.$/u);
 if(law&&confirmed&&claim&&citationBody(claim).s.includes('if Law of Excluded Middle then ')){
   writerReplace(edits,from,raw.length,phrase.lawAssumption(law[1]));return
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
function writerArbitrary(s,edits){
 const {raw,confirmed,claim,step,prev,next}=s;
 if(!confirmed||step.mark||step.name)return;
 const match=t=>!t?.mark&&!t?.name&&t?.cmd==='assume'&&t.raw.match(/^Let (\p{L}[₀-₉′]*) be arbitrary\.$/u)?.[1];
 const variable=match(step);
 if(!variable)return;
 const statement=citationBody(claim).s;
 function pair(a,b){
   const x=match(a),y=match(b);
   if(!x||!y||x===y||a.physical!==b.physical||String(b.path.slice(0,-1))!==String(a.path))return false;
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
 for(const m of [...marks,...(s.step.tags||[])].sort((a,b)=>a.from-b.from||b.to-a.to)){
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
   edits.some(e=>e.from===result&&/^(?:if |for any |there )/i.test(e.words||'')));
 const consequence=conditional?phrase.consequenceClause:phrase.consequence;
 const contradiction=leo&&raw.slice(result)==='contradiction.';
 if(contradiction)replace(delimiter,raw.length,phrase.consequenceAbsurd);
 else replace(delimiter,result,consequence);
 if(!leo||!first)return;
 const conclusion=raw.slice(result).replace(/\.$/,'');
 const key=t=>raw.slice(t.from,t.to).replace(/#\d+$/,'');
 const pos=t=>raw.slice(t.from,t.to).match(/#(\d+)$/)?.[1];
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
   // Replace the first application's hidden detail and its separator
   // together, even when the original edit spans their shared whitespace.
   if(hide&&application(a)&&!/\bcalling\b/.test(a))replace(first.to,last.from,' and ');
   else replace(join,last.from,' and ')
 }
 if(hide)for(const [k,t] of items.entries()){
   const end=k===0&&join?join:delimiter;
   if(end<=t.to||join&&k===0||items[k+1]&&items[k+1].from<end)continue;
   if(/^(?: (?:keeping|taking) \d+(?:, *\d+)*)+$/.test(raw.slice(t.to,end)))replace(t.to,end,'')
 }
}
function writerRecap(s,env,edits,phrase){
 const {raw,from,body,step,next,prev,claim,confirmed,marks}=s;
 const prefix=body.match(/^We have shown (?:that )?/i)?.[0];
 if(!prefix)return;
 if(env.writer==='leo'&&confirmed&&next?.cmd==='qed'&&step.close&&!step.mark&&!step.name&&!step.tags?.length&&
    !step.hidden&&prev?.cmd==='conclude'&&!prev.hidden&&!prev.comment&&
    !marks.some(m=>/^citation|^ref/.test(m.cls))&&writerSameClaim(body.slice(prefix.length),citationBody(claim).s)){
   const uses=active.displays.observationUses?.steps;
   if(!uses?.some(([address])=>address===prev.n)&&
     (typeof observationOmissions!=='function'||!observationOmissions(s.rows).hidden.has(prev))){
     writerReplace(edits,0,raw.length,'');return
   }
 }
 if(env.writer==='leo'&&body.slice(prefix.length)==='contradiction.'){
   writerReplace(edits,from,raw.length,phrase.contradiction+'.');return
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
 if(!step)return;
 if(kind==='recap')writerRecap(s,env,edits,phrase);
 if(kind==='citation')writerCitations(s,env,edits,phrase);
 if(kind==='deduction'){
   if(/^Conclude contradiction\.$/i.test(body))writerReplace(edits,from,raw.length,phrase.contradiction+'.');
   else if(/^Conclude (?!as in |from |by )/i.test(body)){
     writerReplace(edits,from,from+9,phrase.deduction);
     if(env.writer==='leo'&&body.endsWith(' by citation.'))writerReplace(edits,raw.length-13,raw.length-1,'')
   }
 }
 if(env.writer==='leo'){
   if(kind==='supposition')writerArbitrary(s,edits);
   writerImplications(s,env,edits)
 }
}
