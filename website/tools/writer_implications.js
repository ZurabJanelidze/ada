// The occurrence of a converse elsewhere in the proof is insufficient.
// Match the entire first assumption against the theorem's antecedent,
// including declarations, quantifiers, argument order and multiplicity.
function writerImplications(s,env,edits){
 const {steps,step,claim,raw,from,body}=s;
 if(!steps?.length||!claim?.clean||!['assume','conclude'].includes(step.cmd))return;
 const arbitrary=steps[0].arbitrary,opening=steps[arbitrary?1:0];
 if(opening?.cmd!=='assume'||opening!==step&&(!s.confirmed||step.cmd!=='conclude'||!body.startsWith('Conclude by [')))return;
 const source=opening.raw;
 if(!source.includes('implies')&&!source.includes('⇒'))return;
 // The rewrites below address the two implications as independent
 // components. A grouped ∧ asserts a single result instead.
 if(env.groupedConjunction&&(source.includes('∧')||body.includes('∧')))return;
 const phrases=manuscriptWriters[env.writer].phrases;
 const start=source.match(/^(?:\[[\d.]+\]\s*)?(?:Assume |Let (.+?) be such that )/u);
 if(!start)return;
 const decl=arbitrary?steps[0].raw.match(/^Let (.+?) be arbitrary\.$/)?.[1]:start[1];
 if(arbitrary&&(!decl||start[1]))return;
 const native=new Set(Array.from(env.firstOrder||[],displayName));
 const safe=text=>!/[⇔⇒∧]/u.test(text)||Array.from(text).every(c=>!'⇔⇒∧'.includes(c)||native.has(c));
 if(!safe(source)||!safe(claim.clean))return;
 const atom=/\p{L}[₀-₉′]*\(\p{L}[₀-₉′]*\)/u.source;
 const implication=new RegExp('\\((for any (\\p{L}[₀-₉′]*), )?('+atom+') (?:implies|⇒) ('+atom+')\\)','uy');
 const directions=[];
 let at=start[0].length;
 while(at<source.length){
   implication.lastIndex=at;
   const m=implication.exec(source);
   if(!m)return;
   directions.push({from:at,to:implication.lastIndex,binder:m[1]||'',name:m[2],left:m[3],right:m[4]});
   at=implication.lastIndex;
   if(source.slice(at)==='.')break;
   const separator=source.slice(at).match(/^(?:, | and | ∧ )/);
   if(!separator)return;
   at+=separator[0].length
 }
 if(!directions.length||source.slice(at)!=='.')return;
 const statement=claim.clean.replace(/^(?:Theorem|Lemma|Proposition|Observation)\s+/i,'');
 const prefix=decl?'For any '+decl+', ':'';
 if(!statement.startsWith(prefix))return;
 const assertion=statement.slice(prefix.length);
 const shape=(d,op)=>'('+d.binder+d.left+' '+op+' '+d.right+')';
 const matches=(list,op)=>{
   const values=list.map(d=>shape(d,op));
   const joint=values.length>1?'('+values.join(' ∧ ')+')':values[0];
   if(assertion.startsWith('if '+values.join(', ')+' then '))return true;
   if(env.groupedConjunction&&values.length>1)return false;
   return assertion.startsWith('we have '+joint+' ⇒ ')||assertion.startsWith(joint+' ⇒ ')
 };
 const [a,b,c,d]=directions;
 const properPair=(x,y)=>x.binder===y.binder&&x.left===y.right&&x.right===y.left&&x.left!==x.right;
 const paired=(directions.length===2||directions.length===4)&&properPair(a,b)&&(!c||properPair(c,d));
 const equivalents=c?[a,c]:[a];
 if(paired&&(matches(equivalents,'⇔')||matches(equivalents,'iff'))){
   if(opening.mark&&active.displays?.showPartNumbers!==false&&
      steps.some(t=>t.raw.includes('['+opening.mark.num+']#')))return;
   if(step===opening){
     // Keep the first formula's templates, including higher-order names.
     // Replace only the unique connective produced by logicalNotation.
     const formulas=equivalents.map(p=>edits.find(e=>e.from===p.from&&e.to===p.to&&e.tex));
     if(formulas.some(e=>!e||e.tex.split('\\Rightarrow ').length!==2))return;
     for(const [i,e] of formulas.entries()){
       e.tex=e.tex.replace('\\Rightarrow ','\\Leftrightarrow ');
       writerReplace(edits,e.to,directions[2*i+1].to,'')
     }
     if(c)writerReplace(edits,b.to,c.from,' and ');
     return
   }
   // Parallel applications must cite the same two equivalences in the
   // correct directions, on exactly the two inputs just assumed.
   if(!c||a.binder||c.binder||!opening.mark||active.displays?.showPartNumbers!==false||
      new Set([a.left,a.right,c.left,c.right]).size!==4||!safe(body))return;
   const ref='['+opening.mark.num+']#';
   const previous=s.prev;
   if(previous?.cmd!=='assume'||previous.physical!==step.physical)return;
   for(const [i,j] of [[1,3],[2,4]]){
     const x=directions[i-1],y=directions[j-1];
     const first=ref+i,second=ref+j;
     const lead='Conclude by '+first+' and by '+second+': ';
     if(previous.raw!=='Assume '+x.left+' and '+y.left+'.'||!body.startsWith(lead))continue;
     const goal=body.slice(lead.length);
     if(![' ∧ ',' and '].some(and=>goal===x.right+and+y.right+'.'))continue;
     // The two links have the same destination. Keep the first intact.
     // A template with its own layout is safer in the original wording.
     if([x.left,y.left].some(t=>chosenSpans(t,t,env).length))return;
     const refFrom=from+body.indexOf(first),refTo=refFrom+first.length;
     const secondEnd=from+body.indexOf(second)+second.length;
     writerReplace(edits,from,refFrom,phrases.equivalence);
     writerReplace(edits,refTo,refTo+1,' to ');
     writerReplace(edits,refTo+1,secondEnd,'');
     const insert=edits.at(-1);
     delete insert.words;
     insert.tex=readerTex(x.left)+'\\textrm{ and }'+readerTex(y.left);
     writerReplace(edits,secondEnd,from+lead.length,phrases.respectively);
     return
   }
   return
 }
 // Direct two-step chain. Check both steps on both visits so a label,
 // separate scope, hidden premise or intervening line cancels the join.
 if(!s.confirmed||step.cmd!=='conclude'||directions.length!==2||a.right!==b.left||
    a.left===b.right||a.binder!==b.binder||!opening.mark||active.displays?.showPartNumbers!==false||
    !matches(directions,'implies')&&!matches(directions,'⇒'))return;
 const [input,one,two]=steps.slice(arbitrary?2:1);
 if(!two||step!==one&&step!==two||input.cmd!=='assume'||input.raw!==(a.name?'Let '+a.name+' be such that ':'Assume ')+a.left+'.')return;
 if([one,two].some(t=>t.cmd!=='conclude'||t.mark||t.hidden||t.close||t.physical!==input.physical||
    t.depth!==input.depth||t.tags?.length!==1||t.tags[0].num!==opening.mark.num))return;
 if(a.name&&active.displays?.showSpecialisations!==false)return;
 const offset=start[1]?start[1].split(', ').length:0;
 const ref='['+opening.mark.num+']#',special=a.name?' with '+a.name:'';
 const sentence=(index,value)=>'Conclude by '+ref+(offset+index)+special+': '+value+'.';
 if(one.raw!==sentence(1,a.right)||two.raw!==sentence(2,b.right))return;
 const initial=step===one;
 const refFrom=raw.indexOf(ref),refTo=refFrom+ref.length+String(offset+(initial?1:2)).length;
 writerReplace(edits,from,refFrom,initial?phrases.citation+phrases.first:phrases.chain.replace(/^,\s*/,'')+phrases.second);
 writerReplace(edits,refTo,raw.indexOf(':')+2,initial?phrases.consequence:', ');
 if(initial)writerReplace(edits,raw.length-1,raw.length,',')
}
