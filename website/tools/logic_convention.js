// All conventions work on one user-language sentence. Every span
// addresses the original text. Never change a proof step, citation or token.

// Comparison for a single, non-shadowed variable. Preserve identifier
// boundaries (x, x₁ and xy are distinct). Do not infer binding inside
// substitutions, other binders, quoted text or raw ADA.
function writerScopeKey(body,name,slots=false){
 if(!body||/[\0∀∃↦\[\]{}$\\]|["'\x60]|\b(?:for|there|let|calling|given)\s/iu.test(body))return;
 let seen=false,unsafe=false;
 const key=body.replace(/[\p{L}\p{M}\p{N}_′]+/gu,(word,i)=>{
   if(word!==name)return word;
   if((body[i+word.length]==='(')!==slots)unsafe=true;
   seen=true;return '\0'
 });
 if(seen&&!unsafe)return key.trim().replace(/\s+/g,' ')
}

// Use an earlier spelling only for an isolated binder with exactly the
// same body. A name in the proof context, a second candidate or any risk
// of capture leaves the author's closing formula intact.
function writerBoundSpelling(earlier,closing,protectedNames=new Set()){
 if(!earlier||!closing||earlier===closing)return closing;
 function scopes(source){
   const stack=[],end=new Map(),out=[];
   for(let i=0;i<source.length;i++){
     if(source[i]==='(')stack.push(i);
     if(source[i]===')'){
       if(!stack.length)return [];
       end.set(stack.pop(),i)
     }
   }
   if(stack.length)return [];
   const bind=/([∀∃])\s*\(\s*(\p{L}[₀-₉′]*)\s*\)\s*\(|\b(for any|for all|there exists|there is some)\s+(\p{L}[₀-₉′]*)(\([, ]*\))?(?:,\s*|\s+such that\s+)/giu;
   for(const m of source.matchAll(bind)){
     const from=m.index+m[0].length;
     let to=end.get(from-1);
     if(!m[1]){
       if(!/(?:^|\()\s*$/u.test(source.slice(0,m.index)))continue;
       to=source.length;
       for(let i=from;i<to;i++){
         if(source[i]==='(')i=end.get(i);
         else if(source[i]===')'){to=i;break}
         else if(source[i]===','){to=from;break}
       }
     }
     const name=m[2]||m[4],slots=m[5]?.replace(/ /g,'')||'';
     // "if A then B" and "A implies B" are equivalent for a single
     // conditional. Never move an inner condition across a connective.
     const body=source.slice(from,to).replace(/^we have\s+/i,'');
     const simple=!/\b(?:iff|implies|and|or)\b|[⇔⇒∨∧]|\bif\b.*\bif\b/i.test(body);
     const key=writerScopeKey(simple?body.replace(/^if (.+) then (.+)$/i,'$1 implies $2'):body,name,!!slots);
     if(!key)continue;
     const kind=m[1]||(/^for/i.test(m[3])?'∀':'∃');
     out.push({name,kind,slots,key,from:m.index,to})
   }
   return out
 }
 const originals=scopes(earlier);
 if(!originals.length)return closing;
 let result=closing;
 for(const s of scopes(closing).reverse()){
   const matches=originals.filter(p=>p.kind===s.kind&&p.slots===s.slots&&p.key===s.key);
   const name=matches[0]?.name;
   if(!name||name===s.name||matches.some(p=>p.name!==name))continue;
   if([name,s.name].some(n=>protectedNames.has(n)||protectedNames.has(n+s.slots)||
     s.slots&&protectedNames.has(n+'[]'.repeat(s.slots.length-1))))continue;
   const words=/[\p{L}\p{M}\p{N}_′]+/gu;
   if(result.match(words)?.includes(name))continue;
   const span=result.slice(s.from,s.to).replace(words,w=>w===s.name?name:w);
   result=result.slice(0,s.from)+span+result.slice(s.to)
 }
 return result
}

// Use the same word boundaries for notation edits and writer output.
// matchAll gives each scan its own cursor, including during a preview.
const manuscriptLogicTokens=/[\x01()[\]{}⟨⟩:;,.∀∃¬∧∨⇒⇔⊤⊥]|(?<![\p{L}\p{M}\p{N}_])(?:it\s+is\s+(?:false|not\s+true)\s+that|for\s+(?:any|all|some)|there\s+(?:is\s+some|exists|does\s+not\s+exist)|we\s+have|such\s+that|is\s+false|if|then|iff|implies|and|or|truth|true|false|contradiction)(?![\p{L}\p{M}\p{N}_])/giu;

// A single symbol, a predicate call or an existing pair of parentheses
// delimits its scope. R(f(x),y) qualifies but P(x) = Q(y) does not.
function delimitedNegationOperand(raw){
 if(/^(?:\p{L}[\p{M}\p{N}_′']*|[⊤⊥]|Truth|true|false|contradiction)$/u.test(raw))return true;
 const call=/^(?:\p{L}[\p{L}\p{M}\p{N}_′']*)?\(/u.exec(raw);
 if(!call)return false;
 let depth=1;
 for(let i=call[0].length;i<raw.length;i++){
   if(raw[i]==='(')depth++;
   if(raw[i]===')'&&!--depth)return i===raw.length-1
 }
 return false
}

// Explicit proof steps use the application tree. Only a child covering
// the entire slot may supply its scope, even if it contains connectives.
function manuscriptLogicTemplate(m,text,builtIn,template){
 function whole(parent,index){
   const {from,to}=parent.args[index];
   const child=parent.children.find(c=>c.from>=from&&c.to<=to);
   if(!child||!builtIn(child))return;
   const before=text.slice(from,child.from).replace(/\s/g,'');
   const after=text.slice(child.to,to).replace(/\s/g,'');
   if(before.length===after.length&&/^\(*$/.test(before)&&/^\)*$/.test(after))return child
 }
 const quantifier=c=>c?.token==='∀[][]'||c?.token==='∃[][]';
 const unary=c=>quantifier(c)||c?.token==='¬[]';
 if(m.token==='¬[]'){
   const child=whole(m,0),{from,to}=m.args[0];
   if(child?unary(child):delimitedNegationOperand(text.slice(from,to).trim()))return '$\\neg #1$'
 }else if(quantifier(m)&&unary(whole(m,1))){
   return template.replace('(#2)','#2')
 }else if(m.token==='[] ⇒ []'||m.token==='[] ⇔ []'){
   const left=whole(m,0);
   if(left?.token==='¬[]'&&quantifier(whole(left,0)))return template.replace('#1','(#1)')
 }
 return template
}

function logicalNotation(text,masked,marks,env,unit){
 const leo=env.writer==='leo',iris=env.writer==='iris';
 const grouped=env.groupedConjunction===true;
 const law=leo&&unit&&masked.includes('Law of Excluded Middle');
 if(!law&&!(leo&&/,|(?:^|\s)\(/.test(masked))&&!/[∀∃¬∧∨⇒⇔⊤⊥]|\b(?:for|if|iff|implies|and|or|there|false|truth|true|contradiction|we)\b/i.test(masked))return [];
 const edits=[],groups=[],clauses=[];
 const spelling={forall:'For any',exists:'There is some',not:'It is false that'};
 // In grouped theories ∧ constructs one assertion. The word "and" still
 // separates components, even inside an otherwise symbolic expression.
 const symbolic={'∧':grouped?'conjunction':'and','∨':'or','⇒':'implies','⇔':'iff','¬':'not','∀':'forall','∃':'exists','⊤':'true','⊥':'false'};
 const named={'for any':'forall','for all':'forall','for some':'exists','there exists':'exists',
   'there is some':'exists','there does not exist':'nexists','it is false that':'not',
   'it is not true that':'not','is false':'negative','we have':'have','such that':'such'};
 const binary={conjunction:'\\land ',and:grouped?'\\textrm{ and }':'\\land ',or:'\\lor ',implies:'\\Rightarrow ',iff:'\\Leftrightarrow '};
 const chars=masked.split('');
 // A name like “and” in a title, a proof command and a cited rule's
 // printed label are not part of the assertion.
 const keywords=new Set();
 for(const m of marks){
   if(/^inferenceWord\b/.test(m.cls)){
     keywords.add(m.from);
     if((leo||iris)&&/^we\s+are\s+given$/i.test(text.slice(m.from,m.to)))chars.fill(' ',m.from,m.to)
   }
   else if(/^(?:proofWord|citation|ref|stepNumber|lineName|label|headingText|kw)\b/.test(m.cls)){
     chars.fill(' ',Math.max(0,m.from),m.to);
     if(m.from>=0&&m.from<chars.length)chars[m.from]='\x01'
   }
 }
 const clean=chars.join('');
 // Explicitly declared operators, such as a lattice meet, keep their
 // meaning. Only native logical symbols may be exchanged for words.
 const native=new Set();
 for(const token of env.firstOrder||[])native.add(displayName(token));
 for(const token of ['⊤','⊥'])if(!env.tokens.includes(token))native.add(token);
 const close={'(':')','[':']','{':'}','⟨':'⟩'};
 let list=[],start=0,opaque=0;
 function literal(stop){
   let from=start,to=stop;
   while(from<to&&/\s/.test(clean[from]))from++;
   while(from<to&&/\s/.test(clean[to-1]))to--;
   if(from<to)list.push({kind:'atom',from,to})
 }
 function finish(at){
   literal(at);
   if(list.length)clauses.push(list);
   list=[]
 }
 for(const m of clean.matchAll(manuscriptLogicTokens)){
   const raw=m[0],from=m.index,to=from+raw.length;
   if(raw==='['){opaque++;continue}
   if(opaque){if(raw===']')opaque--;continue}
   if(close[raw]){
     if(groups.length>=64)return [];
     literal(from);groups.push({raw,from,list});list=[]
   }else if(')}⟩'.includes(raw)){
     const g=groups.pop();
     if(!g||close[g.raw]!==raw)return [];
     literal(from);
     const children=list;
     list=g.list;
     list.push({kind:'group',from:g.from,to,children,bracket:g.raw})
   }else if(raw===','||raw===';'||raw===':'||raw==='.'||raw==='\x01'){
     if(!groups.length&&raw!==',')finish(from);
     else if(raw===','){literal(from);list.push({kind:',',from,to})}
     else if(raw==='\x01')return [];
     else continue
   }else{
     const symbol=symbolic[raw];
     if(symbol?!native.has(raw):!keywords.has(from))continue;
     const key=raw.toLowerCase().replace(/\s+/g,' ');
     if(key==='truth'&&(raw!=='Truth'||env.tokens.includes(raw)))continue;
     literal(from);list.push({kind:symbol||named[key]||key,from,to,symbol:!!symbol})
   }
   start=to
 }
 if(groups.length||opaque)return [];
 finish(text.length);

 const first=a=>a[0].from,end=a=>a.at(-1).to;
 const take=a=>text.slice(first(a),end(a));
 const isBinder=k=>k==='forall'||k==='exists'||k==='nexists';
 const hasLogic=a=>a.some(t=>t.kind==='group'?hasLogic(t.children):t.kind!==','&&t.kind!=='atom');
 const hasBinary=a=>a.some(t=>binary[t.kind]||t.kind==='if'||t.kind==='group'&&hasBinary(t.children));
 const group=t=>t?.kind==='group'&&t.bracket==='(';
 // Check just the declared names, never the applications in the assertion.
 // The editor recognises P(), R(,), [] and underscore slots, including
 // slots in infix patterns, and skips commas inside them.
 function bindsSlots(b){
   if(!b||env.convention===1&&!iris)return false;
   let found=false;
   renameList(text,first(b.names),end(b.names),({token})=>{
     if(displayArgs(token))found=true
   },true);
   return found
 }
 function namesOnly(a){
   if(env.convention===1&&!iris)return !!a.length&&!!renameToken(take(a));
   let from=0;
   for(let i=0;i<=a.length;i++)if(i===a.length||a[i].kind==='and'){
     if(i===from||!renameToken(take(a.slice(from,i))))return false;
     from=i+1
   }
   return true
 }
 // A comma in a function application, a list of bound names or a raw
 // argument is never the conjunction of two assertions.
 function binder(a){
   const head=a[0];
   if(head.symbol){
     if(!group(a[1])||!group(a[2])||!a[1].children.length||!a[2].children.length)return;
     return {names:a[1].children,body:a[2].children}
   }
   let cut=0,skip=0;
   for(let i=1;i<a.length;i++){
     const k=a[i].kind;
     if(k==='if'||k==='have'||k==='such'||k==='then'){
       if(cut&&i>cut&&!namesOnly(a.slice(cut,i)))break;
       cut=i;skip=k==='if'||k==='have'&&head.kind==='forall'?0:1;break
     }
     if(k===','){
       // Past the first declaration, a filled application begins the matrix.
       if(cut&&!namesOnly(a.slice(cut,i)))break;
       cut=i+1;continue
     }
     if(k==='atom'||k==='group'||k==='and')continue;
     break
   }
   let stop=cut;
   if(a[stop-1]?.kind===',')stop--;
   if(stop<=1||cut+skip>=a.length)return;
   return {names:a.slice(1,stop),body:a.slice(cut+skip)}
 }
 function consequent(a){
   let depth=0;
   for(let i=0;i<a.length;i++){
     if(a[i].kind==='if')depth++;
     if(a[i].kind==='then'&&!--depth)return i
   }
   return -1
 }
 function connective(a){
   // The weakest operator separates the two sides. A leading English
   // quantifier to the right of a connective owns the remaining clause.
   let index=-1,best=Infinity;
   for(let i=1;i<a.length-1;i++){
     const k=a[i].kind;
     if(!a[i].symbol&&(isBinder(k)||k==='if'||k==='not'))break;
     const rank=['iff','implies',',','or','and','conjunction'].indexOf(k);
     if(rank>=0&&rank<best){best=rank;index=i}
   }
   return index
 }
 function unwrap(a){
   while(a.length===1&&group(a[0]))a=a[0].children;
   return a
 }
 function directlyNegated(a){
   const head=a[0];
   return head?.kind==='not'&&!head.symbol||
     (head?.kind==='not'||a.at(-1)?.kind==='negative')&&head.kind!=='if'&&!isBinder(head.kind)&&connective(a)<0
 }
 function quantified(a){
   return isBinder(a[0]?.kind)&&(!a[0].symbol||a.length===3)
 }
 function negatedQuantifier(a){
   if(a[0]?.kind==='nexists')return true;
   if(!directlyNegated(a))return false;
   return quantified(unwrap(a[0].kind==='not'?a.slice(1):a.slice(0,-1)))
 }
 // Only abbreviate ∃x(P(x) ∧ ∀y(P(y) ⇒ y=x)). In particular a second
 // hypothesis about pairwise equality is never part of this pattern.
 function uniquePredicate(b){
   if(!leo||env.uniqueExistence!==true||env.tokens.some(t=>t.includes('=')||t.includes('∃!')))return;
   const matrix=unwrap(b.body),and=connective(matrix);
   if(matrix[and]?.kind!=='and')return;
   const predicate=matrix.slice(0,and),all=unwrap(matrix.slice(and+1));
   if(all[0]?.kind!=='forall'||all[0].symbol&&all.length!==3)return;
   const u=binder(all);
   if(!u)return;
   const x=take(b.names),y=take(u.names),simple=/^\p{L}[₀-₉′]*$/u;
   if(!simple.test(x)||!simple.test(y)||x===y)return;
   const body=unwrap(u.body[0]?.kind==='have'?u.body.slice(1):u.body);
   const conditional=body[0]?.kind==='if',split=conditional?consequent(body):connective(body);
   if(split<1||!conditional&&body[split].kind!=='implies')return;
   const lhs=unwrap(body.slice(conditional?1:0,split)),rhs=unwrap(body.slice(split+1));
   if(!lhs.length||!rhs.length||take(rhs).replace(/\s/g,'')!==y+'='+x)return;
   const key=writerScopeKey(take(unwrap(predicate)),x);
   if(key&&writerScopeKey(take(lhs),y)===key)return predicate
 }
 // Compose untouched operands through the normal template engine. No
 // authored TeX, user prose or quoted formula is interpreted as logic.
 function atom(a,slots=[]){
   if(!a.length)return '';
   const raw=take(a);
   let spans;
   if(!slots.length)spans=chosenSpans(raw,raw,env);
   else{
     // Let the existing formulator tree consume complete logical arguments.
     // This preserves hidden, repeated and reordered template parameters.
     // A quantifier's comma belongs to the argument. Hide its contents
     // while matching the surrounding call, preserving all offsets.
     const surface=raw.split('');
     for(const s of slots)surface.fill('x',s.from,s.to);
     const matches=displayApplications(surface.join(''),env.tokens,env.chosen)
       .filter(m=>!slots.some(s=>s.from<=m.from&&m.to<=s.to));
     spans=templateSpans(raw,env,matches.concat(slots).sort((a,b)=>a.from-b.from||b.to-a.to))
   }
   let out='',at=0;
   for(const p of spans){
     out+=readerTex(raw.slice(at,p.from))+groupedDisplay(p.tex);at=p.to
   }
   return out+readerTex(raw.slice(at))
 }
 function parens(value){return '('+value+')'}
 // A qualifying inference nested inside a larger expression needs its
 // own scope. Keep both operands in math, with the outer connective spoken.
 function scopedUniversal(a,b){
   if(!leo||!env.implicit||a[0]?.kind!=='forall'||a[0].symbol)return false;
   if(b.body[0]?.kind!=='have')return false;
   const matrix=b.body.slice(1),content=unwrap(matrix);
   if(!content.length||matrix.length!==1||!group(matrix[0]))return false;
   const split=connective(content);
   if(split<1||!['iff','and','or','conjunction'].includes(content[split].kind))return false;
   // Reuse the normal free-use and shadowing checks on this local binder.
   const from=first(a),start=first(matrix),stop=end(a);
   const universal=premiseEdits(take(a)+'.',[],{...env,universalFrom:0})
     .some(e=>e.from===0&&e.to===start-from&&e.words===manuscriptWriters.leo.phrases.universal);
   if(!universal)return false;
   const op=content[split],left=content.slice(0,split),right=content.slice(split+1);
   if(!left.length||!right.length||embeddedBinder(content))return false;
   const lhs=formula(left),rhs=formula(right);
   if(!lhs||!rhs||lhs.length+rhs.length>16000)return false;
   const matrixEdits=op.kind==='conjunction'?
     [{from:start,to:stop,tex:parens(lhs+binary.conjunction+rhs)}]:
     [{from:start,to:end(left),tex:'('+lhs},
     {from:end(left),to:first(right),words:' '+op.kind+' ',writer:true},
     {from:first(right),to:stop,tex:rhs+')'}];
   return [{from,to:start,words:'',logicProseEnd:stop,writer:true},...matrixEdits,
     {from:stop,to:stop,words:manuscriptWriters.leo.phrases.nestedUniversal,writer:true}]
 }
 function embeddedBinder(a){
   return a.some(t=>isBinder(t.kind)||t.kind==='if'||group(t)&&embeddedBinder(t.children))
 }
 function spoken({clause:a,changes}){
   if(changes)return edits.push(...changes);
   // Keep the introductory words separate even with "LaTeX for
   // expressions" on. The print model may otherwise join them back
   // into a single unbreakable formula with their symbolic parent.
   const start=edits.length,head=a[0];
   if(!head.symbol)edits.push({from:head.from,to:head.to,words:text.slice(head.from,head.to)});
   outer(a,false);
   edits[start].logicProseEnd=end(a)
 }
 // Inside a formulator template the argument may be moved, repeated or
 // hidden. Keep it self-contained, including the prose of any local binder.
 function embeddedProse(a){
   const start=edits.length;
   outer(a,false);
   const changes=edits.splice(start).sort((x,y)=>x.from-y.from||x.to-y.to);
   let from=first(a),tex='';
   for(const change of changes){
     if(change.from>from)tex+=atom([{from,to:change.from}]);
     tex+=change.tex||readerTex(change.words);
     from=change.to
   }
   return tex+(from<end(a)?atom([{from,to:end(a)}]):'')
 }
 // Braces and angle brackets are part of the formulator, not grouping
 // around its entire value. Find its parenthesized logical arguments
 // without handing their binder commas to the application matcher.
 function* logicalArguments(tokens){
   for(const [i,t] of tokens.entries()){
     if(t.kind!=='group'||!hasLogic(t.children))continue;
     if(group(t))yield [t.children,i>0&&tokens[i-1].to===t.from];
     else yield* logicalArguments(t.children)
   }
 }
 function formula(a,depth=0,prose=null){
   if(!a.length||depth>64)throw Error('Unfinished logical expression');
   const sub=b=>formula(b,depth+1,prose),head=a[0],k=head.kind;
   if(!hasLogic(a)&&!a.some(t=>t.kind===','))return atom(a);
   if(k==='have')return sub(a.slice(1));
   function negate(arg){
     // Consume only groups around the whole operand. Keep delimiters in
     // calls such as R(f(x),y), where the comma separates arguments.
     arg=unwrap(arg);
     const value=sub(arg);
     const compact=quantified(arg)||directlyNegated(arg)||delimitedNegationOperand(take(arg));
     return '\\neg '+(compact?value:parens(value))
   }
   // English prefix negation extends to the end of the assertion.
   // The symbol ¬ takes only its argument, before a following binary sign.
   if(k==='not'&&!head.symbol)return negate(a.slice(1));
   function side(b,op,left=false){
     if(left&&(op==='implies'||op==='iff')&&negatedQuantifier(unwrap(b)))return parens(sub(unwrap(b)));
     if(leo&&directlyNegated(unwrap(b)))return sub(unwrap(b));
     const value=sub(b),split=connective(b);
     if(isBinder(b[0].kind)&&!b[0].symbol)return parens(value);
     const child=b[0].kind==='if'?'implies':b[split]?.kind;
     if(child==='iff'||child==='implies'||op===','&&child==='or'||op==='iff'&&child==='conjunction')return parens(value);
     return value
   }
   if(k==='if'){
     const then=consequent(a);
     if(then<2)throw Error('Missing consequent');
     const stop=then-(a[then-1].kind===','?1:0);
     return side(a.slice(1,stop),'implies',true)+binary.implies+side(a.slice(then+1),'implies')
   }
   if(quantified(a)){
     const b=binder(a);
     if(!b)throw Error('Missing quantifier body');
     const predicate=k==='exists'&&uniquePredicate(b);
     if(predicate)return '\\exists! '+atom(b.names)+'\\,'+parens(sub(predicate));
     if(bindsSlots(b)){
       // Leo quantifies formulators just like variables. Only an
       // independently eligible "always holds" replaces a written binder.
       const changes=leo&&prose&&scopedUniversal(a,b);
       if(!leo||changes){
         if(!prose)return embeddedProse(a);
         prose.push({clause:a,changes});
         return '\0'
       }
     }
     const op=k==='forall'?'\\forall ':k==='exists'?'\\exists ':'\\neg\\exists ';
     const body=b.body[0]?.kind==='have'?b.body.slice(1):b.body;
     const matrix=sub(body);
     const compact=quantified(body)||directlyNegated(body)||body.length===1&&group(body[0]);
     return op+atom(b.names)+'\\,'+(compact?matrix:parens(matrix))
   }
   const i=connective(a);
   if(i>0){
     const op=a[i].kind;
     return side(a.slice(0,i),op,true)+(binary[op]||(grouped?', ':binary.and))+side(a.slice(i+1),op)
   }
   if(k==='not')return negate(a.slice(1));
   if(a.at(-1).kind==='negative')return negate(a.slice(0,-1));
   if(a.length===1&&k==='truth')return '\\mathrm{Truth}';
   if(a.length===1&&['true','false','contradiction'].includes(k))return k==='true'?'\\top ':'\\bot ';
   // Parenthesized operands keep their exact scopes. A nested application
   // can itself have a parameter that is an inference.
   if(a.length===1&&group(head))return parens(sub(head.children));
   const slots=[];
   for(const [args,attached] of logicalArguments(a)){
     let at=0;
     // Commas separating actual arguments of F(x, (if ... then ...))
     // are part of the call, unlike the condition list in an inference.
     if(attached&&!isBinder(args[0]?.kind)&&args[0]?.kind!=='if'){
       for(const [i,v] of args.entries())if(v.kind===','){
         put(args.slice(at,i));at=i+1
       }
     }
     put(args.slice(at));
     function put(arg){
       if(hasLogic(arg))slots.push({token:'',args:[],from:first(arg)-first(a),to:end(arg)-first(a),logicTex:formula(arg,depth+1)})
     }
   }
   return atom(a,slots)
 }
 function nested(a,wrap=false){
   // Prose delimits the whole assertion. Consume its grouping in the
   // source range, but leave groups *inside* the formula to formula().
   let body=a;
   while(body.length){
     if(body.length===1&&group(body[0]))body=body[0].children;
     else if(body[0].kind==='have')body=body.slice(1);
     else break
   }
   // Give each spoken inference its own text span. The enclosing
   // formula stays symbolic on both sides and child inferences start fresh.
   const prose=[];
   const render=pieces=>wrap?parens(formula(body,0,pieces)):formula(body,0,pieces);
   let tex=render(prose);
   if(!tex||tex.length>16384)throw Error('Unsupported display');
   if(prose.length){
     if(tex==='\0')return spoken(prose[0]);
     const pieces=tex.split('\0');
     if(pieces.length!==prose.length+1)throw Error('Unsupported display');
     const spans=pieces.map((part,i)=>({
       from:i?end(prose[i-1].clause):first(a),to:i<prose.length?first(prose[i].clause):end(a),tex:part
     }));
     // A generated delimiter might have no corresponding source character.
     // In that case keep the whole formula in one typeset span.
     if(spans.every(s=>s.from<s.to&&s.tex)){
       edits.push(...spans);
       for(const phrase of prose)spoken(phrase);
       return
     }
     tex=render(null)
   }
   const span={from:first(a),to:end(a),tex};
   if(!wrap&&body!==a&&body.length&&first(body)>span.from&&end(body)<span.to&&
      /^[(\s]+$/.test(text.slice(span.from,first(body)))&&/^[)\s]+$/.test(text.slice(end(body),span.to)))
     span.operand={from:first(body),to:end(body)};
   edits.push(span)
 }
 function words(from,to,value){
   if(text.slice(from,to)!==value)edits.push({from,to,words:value})
 }
 function between(t,value){
   words(t.from,t.to,(/\s/.test(text[t.from-1])?'':' ')+value+(/\s/.test(text[t.to])?'':' '))
 }
 // Parentheses that delimit an assertion have done their job once the
 // surrounding words mark its boundaries. Leave tuples, raw input and
 // custom notation alone. This runs only at a prose boundary, never on
 // the operands of a symbolic expression.
 function assertion(a){
   const body=unwrap(a);
   if(body===a||!body.length)return a;
   const head=body[0];
   if(!isBinder(head.kind)&&head.kind!=='if'&&body.some(t=>t.kind===','))return a;
   if(!hasLogic(body)){
     const clause=take(body);
     // A single assertion in words, such as “Dan is a cat”, can
     // already be read unambiguously between “If” and “then”.
     const prose=body.length===1&&head.kind==='atom'&&
       /^\p{L}[\p{L}\p{M}\p{N}′]*(?: +\p{L}[\p{L}\p{M}\p{N}′]*)+$/u.test(clause);
     if(!prose&&!/[=≠≤≥<>]|\p{L}[\p{L}\p{N}′_]*\(/u.test(clause)||
        /[\[\]{}$\\]/.test(clause)||env.tokens.some(t=>t.startsWith('(')&&t.endsWith(')')))return a
   }
   return body
 }
 // Walk only operators whose scope is the entire remaining assertion.
 // Retain the source ranges of the names and matrix so that the Notebook
 // can edit them individually, even through several pairs of parentheses.
 function quantifiedOpening(a,capital){
   let body=assertion(a),negations=0,negative=false;
   const prefix=[];
   while(body.length&&prefix.length+negations<64){
     const head=body[0],kind=head.kind;
     if(isBinder(kind)&&(!head.symbol||body.length===3)){
       const b=binder(body);
       if(!b||kind==='exists'&&uniquePredicate(b))return false;
       const universal=kind==='forall';
       if(kind==='nexists')negations++;
       const plural=b.names.some(t=>t.kind===','||t.kind==='and');
       const negated=!universal&&negations>0;
       const phrase=universal?(plural?'for all':'for every'):
         negated?(plural?'there do not exist':'there does not exist'):
         plural?'there exist':'there exists';
       prefix.push({names:b.names,universal,phrase:
         'it is false that '.repeat(negations-Number(negated))+phrase});
       negative||=negations>0;
       negations=0;
       body=assertion(universal&&b.body[0].kind==='have'?b.body.slice(1):b.body);
       continue
     }
     // An English prefix negates the whole clause. A symbolic sign in
     // ¬P(x) ⇒ Q(x), or a postfix in P(x) iff Q(x) is false, does not.
     if(kind==='not'&&(!head.symbol||connective(body)<0&&body.at(-1).kind!=='negative')){
       negations++;body=assertion(body.slice(1));continue
     }
     if(body.at(-1).kind==='negative'&&kind!=='if'&&!isBinder(kind)&&connective(body)<0){
       negations++;body=assertion(body.slice(0,-1));continue
     }
     break
   }
   if(!body.length||!prefix.length||prefix.length+negations>=64)return false;
   if(!negative&&!negations&&prefix.every(t=>t.universal===prefix[0].universal))return false;
   let cursor=first(a),join='';
   for(const {names,universal,phrase} of prefix){
     const start=cursor===first(a);
     const label=start&&capital?phrase[0].toUpperCase()+phrase.slice(1):phrase;
     // A visible quantifier prefix takes priority over implicit inputs
     // (in particular, "The following always holds").
     edits.push({from:cursor,to:first(names),words:join+label+' ',writer:true,
       logicProseEnd:start?end(a):undefined});
     cursor=end(names);
     join=universal?', ':' such that '
   }
   words(cursor,first(body),join+'it is false that '.repeat(negations));
   words(end(body),end(a),'');
   outer(body,false);
   return true
 }
 // Join a flat list of premises, leaving declarations, argument lists,
 // mixed connectives and witness/output lists alone.
 function joinPremises(a){
   if(!a.length||a.some(t=>binary[t.kind]||!t.symbol&&(isBinder(t.kind)||t.kind==='if'||t.kind==='not')))return;
   const commas=a.filter(t=>t.kind===',');
   if(!commas.length)return;
   const i=a.indexOf(commas.at(-1));
   if(!i||!a[i+1]||a[i-1].kind===',')return;
   if(/^\s*,\s*$/.test(text.slice(a[i-1].to,a[i+1].from)))
     words(a[i-1].to,a[i+1].from,commas.length===1?' and ':', and ')
 }
 // One outer ADA inference can have inputs, conditions, witnesses and
 // multiple outputs. Its logical operands can in turn be whole inferences.
 function outer(a,capital,role='root',depth=0){
   // Only an entire spoken operand can be a clause. In particular, a
   // name in an application, a binder or a symbolic formula stays literal.
   if(law&&a.length===1&&a[0].kind==='atom'&&take(a)==='Law of Excluded Middle')
     return writerLawClause(unit,a[0],role,edits);
   const premiseList=leo&&role==='premise'&&a.some(t=>t.kind===',');
   if(!a.length||depth>64)return;
   const logical=hasLogic(a);
   const next=(b,r,cap=false)=>outer(b,cap,r,depth+1);
   const head=a[0],k=head.kind,lead=word=>capital?word:word.toLowerCase();
   if(leo&&a.length===1&&group(head)&&(role==='root'||!logical)){
     const body=assertion(a);
     if(body!==a){
       words(first(a),first(body),'');
       words(end(body),end(a),'');
       return next(body,role,capital)
     }
   }
   if(!premiseList&&!logical)return;
   if(a.length===1&&group(head)&&role==='root')return next(head.children,'root',capital);
   if(k==='have'){
     const body=a.slice(1),split=connective(body);
     if((role==='matrix'||role==='root')&&(body[split]?.kind==='implies'||body[0]?.kind==='if')){
       words(head.from,first(body),'');next(body,role,capital)
     }else next(body,role);
     return
   }
   if(k==='not'&&!head.symbol){
     if(leo)return nested(a);
     const body=a.slice(1);
     if(hasLogic(body))nested(body);
     return
   }
   if(k==='if'&&['root','matrix'].includes(role)){
     const then=consequent(a);
     if(then<2)return;
     const prev=a[then-1];
     if(leo&&prev.kind!==','&&/^\s+$/.test(text.slice(prev.to,a[then].from)))
       words(prev.to,a[then].from,', ');
     next(a.slice(1,leo&&prev.kind===','?then-1:then),'premise');next(a.slice(then+1),'conclusion');return
   }
   if(isBinder(k)&&(!head.symbol||a.length===3)){
     const eligible=role==='root'||k==='exists'&&!head.symbol&&['matrix','conclusion'].includes(role);
     if(!eligible)return nested(a);
     const b=binder(a);
     if(!b)return;
     if(k==='exists'&&uniquePredicate(b))return nested(a);
     if(head.symbol){
       words(head.from,first(b.names),lead(spelling[k])+' ');
       words(end(b.names),first(b.body),k==='forall'?', ':' such that ');
       words(end(b.body),end(a),'')
     }
     let matrix=b.body;
     const verbal=!leo&&bindsSlots(b);
     if(verbal){
       // Grouping around the whole matrix does not introduce another
       // binder. "For any P(), we have (P(x) ⇔ P(y))" uses a verbal iff.
       const content=matrix[0].kind==='have'?matrix.slice(1):matrix;
       let inner=content;
       while(inner.length===1&&group(inner[0]))inner=inner[0].children;
       const split=connective(inner),conditional=inner[0]?.kind==='if'||inner[split]?.kind==='implies';
       if(inner!==content&&!isBinder(inner[0]?.kind)&&(conditional||binary[inner[split]?.kind])){
         // The opening parenthesis belongs to the matrix, not "we have".
         if(matrix!==content&&conditional)words(first(matrix),first(content),'');
         matrix=inner
       }
     }
     next(matrix,k==='forall'||verbal?'matrix':'witness');return
   }
   if(k==='if')return nested(a);
   // A long list of hypotheses is one clause, regardless of its length.
   // Keep commas in the outer list and visit each assertion independently.
   if(role==='premise'||role==='conclusion'){
     if(premiseList)joinPremises(a);
     let at=0;
     for(const [j,t] of a.entries()){
       if(!t.symbol&&(isBinder(t.kind)||t.kind==='if'||t.kind==='not'))break;
       if(t.kind===','){next(a.slice(at,j),role);at=j+1}
     }
     if(at)return next(a.slice(at),role)
   }
   const i=connective(a);
   if(i>0){
     const t=a[i],op=t.kind,left=a.slice(0,i),right=a.slice(i+1);
     if(op==='conjunction')return nested(a);
     if((op==='implies'||op==='iff')&&!['root','matrix'].includes(role)){
       return nested(a)
     }
     if(op==='implies'){
       words(first(a),first(a),lead('If')+' ');
       if(leo&&/^\s*$/.test(text.slice(end(left),t.from)))
         words(end(left),t.to,', then'+(/\s/.test(text[t.to])?'':' '));
       else between(t,'then');
       next(left,'premise');next(right,'conclusion');return
     }
     // Retain the exact outer operands for layout. Only the renderer
     // knows whether each will end up as one symbolic expression.
     if(op==='iff'&&unit&&left.length&&right.length)
       (unit.equivalences??=[]).push([first(left),end(left),first(right),end(right)]);
     if(t.symbol)between(t,op);
     if(grouped){
       for(const side of [left,right]){
         const body=unwrap(side);
         const child=body[connective(body)]?.kind;
         // Group both conjunctions around “iff” as we do around ⇔.
         // Preserve actual sublists of components, not the declaration
         // comma in “for any w, …” or an inner quantified condition.
         const clause=isBinder(body[0]?.kind)||body[0]?.kind==='if'||directlyNegated(body);
         const list=body!==side&&(child==='and'||child===',')&&(!leo||!clause);
         if(list||child==='conjunction'&&(op==='iff'||!leo&&body!==side))nested(side,true);
         else next(side,'operand')
       }
       return
     }
     next(left,'operand');next(right,'operand');return
   }
   if(leo&&directlyNegated(a))return nested(a);
   if(k==='not'&&head.symbol){
     if(role==='operand')return nested(a);
     words(head.from,head.to,lead(spelling.not)+' ');
     next(a.slice(1),'operand');return
   }
   // When the outer negation stays verbal, keep the scope of “is false”
   // visible around a compound operand as well.
   if(a.length===2&&group(head)&&a[1].kind==='negative'&&hasBinary(head.children))
     return nested(head.children);
   if(head.symbol&&(k==='true'||k==='false'))words(head.from,head.to,lead(k==='true'?'True':'False'));
   // A bound variable in a comprehension is local to the condition.
   // Typeset the complete application before Leo elides implicit inputs.
   if(a.some(t=>t.kind==='group'&&!group(t)&&hasLogic(t.children)))return nested(a);
   const groups=a.filter(t=>group(t)&&hasLogic(t.children));
   // Retain the call around its arguments so formula() can distinguish
   // an argument separator from a comma between hypotheses.
   if(groups.some(t=>t.from>first(a)&&/[\p{L}\p{N}_′')]/u.test(text[t.from-1])))return nested(a);
   // A relation between formulas still needs its operands grouped.
   if(groups.length&&a.some(t=>t.kind==='atom'&&/^[\p{Sm}]+$/u.test(text.slice(t.from,t.to))))return nested(a);
   if(groups.length&&a.length>1&&env.chosen.size){
     const matches=displayApplications(take(a),env.tokens,env.chosen);
     if(matches.some(m=>groups.some(t=>m.from+first(a)<t.from&&m.to+first(a)>=t.to)))
       return nested(a)
   }
   for(const t of groups)nested([t])
 }
 for(const a of clauses){
   const before=text.slice(0,first(a)).trimEnd();
   const capital=!before||before.endsWith('.')||marks.some(m=>m.cls==='headingText'&&m.to>=before.length);
   const saved=edits.length;
   const premise=/\b(?:be\s+such\s+that|we\s+are\s+given)\s*$/i.test(before)||
     law&&unit.step?.cmd==='assume'&&a[0]?.kind==='atom'&&a.some(t=>t.kind===',')&&
     /\b(?:Assume|Suppose)(?:\s+that)?$/i.test(before);
   try{
     if(leo&&!premise&&quantifiedOpening(a,capital))continue;
     // A parenthesized formula introduced by a colon or "let" is already
     // the object of the preceding prose. A conditional here should read
     // “Now let P ⇒ Q” without a second verbal lead.
     const introduced=leo&&a.length===1&&group(a[0])&&/(?:\blet|:)$/i.test(before);
     if((iris||introduced)&&!premise&&hasLogic(a))nested(a);
     else outer(a,capital,premise?'premise':'root')
   }catch{edits.length=saved}
 }
 return edits
}
