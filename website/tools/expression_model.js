// Expression trees are a reversible view of the manuscript. A node owns the
// exact pieces between its children; a local edit cannot respell a sibling.
function etText(node){
 let text=node.gaps[0];
 node.children.forEach((child,i)=>{text+=etText(child)+node.gaps[i+1]});
 return text
}
function etSlot(){
 return {kind:'slot',label:'?',children:[],gaps:['□'],from:0,to:1}
}
function etPosition(node,from=0){
 let to=from+node.gaps[0].length;
 const children=node.children.map((child,i)=>{
   const part=etPosition(child,to);
   to=part.to+node.gaps[i+1].length;
   return part
 });
 return {...node,from,to,children}
}
function etForm(token){
 token=token.replace(/\(\s*(?:,\s*)*\)/g,m=>'[]'.repeat(m.split(',').length));
 const words=token.split(/((?:\[\])+)/),gaps=[words[0]],children=[];
 const name=token.replaceAll('[]','').trim().replace(/\s+/g,' '),logic=/^[¬∀∃∧∨⇒⇔]$/.test(name);
 for(let i=1;i<words.length;i+=2){
   const count=words[i].length/2,left=words[i-1],right=words[i+1];
   // F(,) and ⟨(,)⟩ have consecutive places, but the angle brackets
   // already delimit the latter. Symbolic binders use two separate groups.
   const call=i===1&&!!left&&!right&&!/\s$/.test(left)||count>1&&!(left&&right);
   if(call)gaps[gaps.length-1]+='(';
   for(let j=0;j<count;j++){
     children.push(etSlot());
     gaps.push(j<count-1?(/^[∀∃]$/.test(name)?')(':','):(call?')':'')+right)
   }
 }
 const label=!logic&&words.length===3&&words[0]&&!words[2]?
   name+'('+','.repeat(children.length-1)+')':name;
 return etPosition({token,label,kind:children.length?logic?'logic':'call':'atom',gaps,children})
}
function etInsert(root,path,node){
 // Only explicit ADA uses square brackets for every position, including
 // those in infix declarations. Leave already native expressions alone.
 function native(value){
   if(value.native||!value.token||!value.children.length)return value;
   const gaps=value.token.split('[]');
   if(gaps.length!==value.children.length+1)return value;
   return {...value,native:true,children:value.children.map(native),
     gaps:gaps.map((s,i)=>(i?']':'')+s+(i<gaps.length-1?'[':''))}
 }
 function replace(n,depth){
   if(depth===path.length){
     const part=n.native?native(node):node;
     // A list owns the brackets around each of its members. When
     // replacing it by a single member, that member needs a pair too.
     const shell=n.shell||(n.native&&n.kind==='list'&&part.kind!=='list'?['[',']']:null);
     if(!shell||part.shell)return part;
     const gaps=part.gaps.slice();
     gaps[0]=shell[0]+gaps[0];
     gaps[gaps.length-1]+=shell[1];
     return {...part,gaps,shell,native:true}
   }
   const i=path[depth],children=n.children.slice(),gaps=n.gaps.slice();
   if(!Number.isInteger(i)||!children[i])throw RangeError('Choose an existing position in the tree.');
   let part=replace(children[i],depth+1);
   if(depth+1===path.length){
     if(n.native)part=native(part);
     else if(!children[i].native){
       // Isolate compound operands without adding visible grouping nodes.
       const enclosed=/[(⟨{[]\s*$/u.test(gaps[i])&&/^\s*[)⟩}\]]/u.test(gaps[i+1]);
       const declaration=i===0&&['∀','∃','∄','Let'].includes(n.label);
       const compound=part.kind==='logic'||part.kind==='list'||part.kind==='call'&&
         part.children.length&&!/[(⟨{[]\s*$/u.test(part.gaps[0]);
       if(compound&&!enclosed&&!declaration&&n.kind!=='group'&&n.kind!=='list'){
         gaps[i]+='(';gaps[i+1]=')'+gaps[i+1]
       }
     }
   }
   children[i]=part;
   return {...n,gaps,children}
 }
 return etPosition(replace(root,0))
}

// Restore literal gaps only after parsing. This keeps every branch edit,
// swap and undo anchored to the original spelling and whitespace.
function etManuscript(node,raw){
 let at=node.from;
 const gaps=node.children.map(child=>{
   const gap=raw.slice(at,child.from);
   at=child.to;
   return gap
 });
 gaps.push(raw.slice(at,node.to));
 return {...node,gaps,children:node.children.map(child=>etManuscript(child,raw))}
}

// Keep the source offsets of every item. Use the existing comma or
// borrow a space at a soft break for an implicit one. Unlike an ordinary
// comma, this boundary encloses even an implication or a quantifier.
function etBulletReading(text){
 if(!text.includes('\u200a')||!text.includes('-'))return;
 const markers=leoSoftBullets(text);
 if(!markers.some(Boolean))return;
 const chars=text.split(''),cuts=new Set(),starts=new Set();
 let at=0;
 for(const marker of markers){
   if(marker){
     const end=at+marker[0].length;
     chars.fill(' ',at,end);
     let left=at-1;
     while(left>=0&&/\s/.test(text[left]))left--;
     const next=text.slice(end);
     const lead=text.slice(0,left+1);
     if(lead&&!/(?:\b(?:if|then|given|that|have)|:)$/i.test(lead)&&!/^then\b/i.test(next)){
       const cut=/[,;]/.test(text[left])?left:left+1;
       chars[cut]=',';
       cuts.add(cut)
     }
     starts.add(end)
   }
   at=text.indexOf('\u200a',at)+1
 }
 return {text:chars.join(''),cuts,starts}
}
// Display the same list in the tree controls and accessible labels.
// The raw gaps are retained for Apply and for the manuscript caret.
function etDisplay(text){
 const reading=etBulletReading(text);
 return reading?reading.text.replace(/\s+/g,' ').trim():text
}
function etParse(text,tokens=[],mode='ada',grouped=false){
 const source=text,bullets=mode==='ada'&&etBulletReading(text);
 if(bullets)text=bullets.text;
 const pairs=new Map(),stack=[],close={'(':')','[':']','{':'}','⟨':'⟩'};
 function make(from,to,kind,label,children=[],token){
   let start=from;
   const gaps=children.map(child=>{
     const gap=text.slice(start,child.from);
     start=child.to;
     return gap
   });
   gaps.push(text.slice(start,to));
   const node={from,to,kind,label,children,gaps};
   if(token)node.token=token;
   return node
 }
 const atom=(a,b)=>make(a,b,'atom',text.slice(a,b));
 // Literal ADA uses only square brackets for nesting. Its other symbols
 // are allowed in names and must not open a parenthesis in the prose.
 let raw=0;
 for(let i=0;i<text.length;i++){
   const c=text[i];
   if((raw||mode==='raw')&&c!=='['&&c!==']')continue;
   if(close[c]){
     if(stack.length>=80)return atom(0,text.length);
     stack.push(i);
     if(c==='[')raw++
   }else if(')]}⟩'.includes(c)){
     const left=stack.pop();
     if(close[text[left]]!==c)return atom(0,text.length);
     pairs.set(left,i);
     if(c===']')raw--
   }
 }
 if(stack.length)return atom(0,text.length);
 // Use the same ordered, overload-aware argument ranges as the writer,
 // including inherited infixes and multiword postfix forms.
 const applications=new Map();
 const visible=new Set(tokens);
 if(visible.size&&mode==='ada'){
   for(const hit of displayApplications(text,[...visible],visible)){
     if(hit.args.length)applications.set(hit.from+':'+hit.to,hit)
   }
 }
 const lex=mode==='raw'?/[\[:]/g:/(?:->|=>|↦)|[([⟨{,:∀∃¬∧∨⇒⇔=≠∈∉⊂⊆⊃⊇≤≥<>+×⋅÷]|\\[a-z]+|(?<![\p{L}\p{M}\p{N}_])(?:for\s+(?:any|all|some)|there\s+(?:exists|is\s+some|does\s+not\s+exist)|it\s+is\s+(?:false|not\s+true)\s+that|(?:be\s+)?such\s+that|be\s+arbitrary(?:\s+and\s+assume)?|we\s+have|if(?:\s+we\s+are\s+given)?|is\s+false|let|then|iff|implies|and|or|holds)(?![\p{L}\p{M}\p{N}_])/giu;
 const tex={land:'∧',wedge:'∧',lor:'∨',vee:'∨',neg:'¬',to:'⇒',rightarrow:'⇒',implies:'⇒',
   leftrightarrow:'⇔',iff:'⇔',in:'∈',notin:'∉',neq:'≠',ne:'≠',subset:'⊂',subseteq:'⊆',
   le:'≤',leq:'≤',ge:'≥',geq:'≥',times:'×',cdot:'⋅',div:'÷'};
 const rank=['iff','⇔','implies','⇒','->','=>','↦',',','or','∨','and','∧','=',
   '≠','∈','∉','⊂','⊆','⊃','⊇','≤','≥','<','>','+','×','⋅','÷'];
 const symbolic={iff:'⇔',implies:'⇒','->':'⇒','=>':'⇒',and:'∧',or:'∨'};
 const quantifier={'for any':'∀','for all':'∀','for some':'∃','there exists':'∃',
   'there is some':'∃','there does not exist':'∄'};
 const verbalNot=k=>k==='it is false that'||k==='it is not true that';
 function parts(a,b){
   const out=[];
   lex.lastIndex=a;
   for(let m;(m=lex.exec(text))&&m.index<b;){
     const from=m.index,word=m[0].toLowerCase().replace(/\s+/g,' ');
     const key=mode==='latex'&&word[0]==='\\'&&Object.hasOwn(tex,word.slice(1))?tex[word.slice(1)]:word;
     if(pairs.has(from))lex.lastIndex=pairs.get(from)+1;
     if(lex.lastIndex<=b)out.push({from,to:lex.lastIndex,key})
   }
   return out
 }
 function read(a,b,depth=0,native=false){
   while(a<b&&/\s/.test(text[a]))a++;
   while(a<b&&/\s/.test(text[b-1]))b--;
   const value=text.slice(a,b);
   if(value==='□')return {...etSlot(),from:a,to:b};
   if(!value||depth>72)return atom(a,b);
   const next=(start,end)=>read(start,end,depth+1,native);
   function split(start,end,cuts){
     const children=[];
     for(const cut of cuts){children.push(next(start,cut.from));start=cut.to}
     children.push(next(start,end));
     return children
   }
   function list(start,end,cuts){
     if(!cuts.length)return next(start,end);
     const children=split(start,end,cuts);
     return make(children[0].from,children.at(-1).to,'list',',',children)
   }
   if(pairs.get(a)===b-1&&b>a+2){
     if(text[a]==='('&&!native)return next(a+1,b-1);
     if(text[a]==='[')return {...read(a+1,b-1,depth+1,true),native:true}
   }
   const top=parts(a,b),head=top[0],tail=top.at(-1);
   const k=head?.from===a?head.key:'';
   if(bullets&&bullets.cuts.size){
     const cuts=top.filter(t=>bullets.cuts.has(t.from));
     // The outer 'If ... then ...' owns both lists. A nested 'if'
     // starting a bullet belongs only to that item.
     if(cuts.length&&(bullets.starts.has(a)||!(k==='if'||k==='if we are given'||quantifier[k])))
       return list(a,b,cuts)
   }
   const group=top.filter(t=>t.key==='[');
   if(native||group.length){
     const colon=top.find(t=>t.key===':');
     if(colon&&(native||text.slice(a,colon.from).trimEnd().endsWith(']'))){
       return {...make(a,b,'raw',':',[read(a,colon.from,depth+1,true),read(colon.to,b,depth+1,true)]),native:true}
     }
     if(group.length&&(native||top.length===group.length)){
       let at=a,token='';
       const children=[];
       for(const g of group){
         token+=text.slice(at,g.from)+'[]';at=g.to;
         children.push(read(g.from+1,g.to-1,depth+1,true))
       }
       token+=text.slice(at,b);
       const name=token.replaceAll('[]','').trim();
       const label=name?etForm(token).label:',';
       if(children.some(c=>c.to>c.from))
         return {...make(a,b,name?'call':'list',label,children,token),native:true}
     }
     if(native)return {...atom(a,b),native:true}
   }
   const first=top[0]?.from===a;
   let match=applications.get(a+':'+b);
   // A broader infix match may have consumed this application's last
   // operand. Recover its local range after splitting the connective.
   if(!match&&depth&&visible.size&&mode==='ada'&&/\s/.test(value)&&
      /[∧∨⇒⇔]/.test(text)&&!/[∧∨⇒⇔]/.test(value)){
     const local=displayApplications(value,[...visible],visible).find(h=>!h.from&&h.to===value.length&&h.args.length);
     if(local)match={...local,args:local.args.map(p=>({from:p.from+a,to:p.to+a}))}
   }
   if(mode==='latex'&&k.startsWith('\\')&&top.length>1&&top.at(-1).to===b&&
      top.slice(1).every((t,i)=>t.key==='{'&&t.from===top[i].to)){
     return make(a,b,'call',text.slice(a,head.to),top.slice(1).map(t=>next(t.from+1,t.to-1)))
   }
   // Empty argument places in a declaration are the formulator itself,
   // not a request for a new argument in an otherwise complete sentence.
   if(match&&match.args.every(t=>t.from===t.to))return atom(a,b);
   // A word-pattern application cannot consume another assertion
   // across a top-level connective. Resolve its operands individually.
   const connective=t=>/^[∧∨⇒⇔]$/.test(t.key);
   if(match&&!/^(?:[∀∃¬]|\[\]\s*[∧∨⇒⇔])/.test(match.token)&&
      !top.some(t=>connective(t)&&!match.token.includes(t.key))){
     const shape=etForm(match.token);
     return make(a,b,'call',shape.label,match.args.map(t=>next(t.from,t.to)),match.token)
   }
   const names=(start,end)=>list(start,end,top.filter(t=>t.from>start&&t.to<end&&
     (t.key===','||t.key==='and')));
   function bind(label,start,end,matrix){
     while(end>start&&/\s/.test(text[end-1]))end--;
     if(text[end-1]===',')end--;
     if(end<=start||matrix>=b)return atom(a,b);
     return make(a,b,'logic',label,[names(start,end),next(matrix,b)])
   }
   if(quantifier[k]){
     // An explicit matrix takes priority over comma shorthand. Otherwise
     // only declaration-shaped elements can extend the name list.
     let cut=null,at=head.to;
     for(const t of top.slice(1)){
       if(t.key.startsWith('if')&&t.key!=='iff'||quantifier[t.key]||verbalNot(t.key))
         return bind(quantifier[k],head.to,t.from,t.from);
       if(['we have','such that','then'].includes(t.key))
         return bind(quantifier[k],head.to,t.from,t.to);
       if(t.key===','){
         if(cut&&!text.slice(at,t.from).trim().split(/\s+and\s+/i)
            .every(v=>/^[\p{L}\p{N}′'_]+(?:\([,\s]*\))?$/u.test(v)))break;
         at=t.to;cut=t
       }
       if(t.key==='('&&!/^[\s,]*$/.test(text.slice(t.from+1,t.to-1))||
          rank.includes(t.key)&&t.key!==','&&t.key!=='and')break
     }
     if(cut&&quantifier[k]==='∀')return bind(quantifier[k],head.to,cut.from,cut.to);
     return make(a,b,'logic',quantifier[k],[names(head.to,b)])
   }
   if(k==='if'||k==='if we are given'){
     let level=0;
     for(const t of top){
       if(t.key==='if'||t.key==='if we are given')level++;
       if(t.key==='then'&&!--level){
         let end=t.from;
         while(end>head.to&&/\s/.test(text[end-1]))end--;
         if(text[end-1]===',')end--;
         return make(a,b,'logic','⇒',[next(head.to,end),next(t.to,b)])
       }
     }
   }
   if(verbalNot(k))return make(a,b,'logic','¬',[next(head.to,b)]);
   if(k==='we have')return next(head.to,b);
   const letAt=k==='let'?head.to:a;
   const such=top.find(t=>t.key==='be such that'||t.key==='be arbitrary and assume'||k==='let'&&t.key==='such that');
   if(such&&such.from>letAt)return bind('Let',letAt,such.from,such.to);
   if(tail?.key==='be arbitrary'&&tail.to===b)return make(a,b,'logic','Let',[names(letAt,tail.from)]);
   let op,score=Infinity;
   const commas=[];
   if(k===':'&&head.to<b)return next(head.to,b);
   for(const t of top){
     if(t.from<=a||t.to>=b)continue;
     if(t.key===':'||quantifier[t.key]||t.key==='if'||t.key==='if we are given'||verbalNot(t.key))break;
     if(t.key===',')commas.push(t);
     const value=rank.indexOf(t.key);
     if(value>=0&&value<score){score=value;op=t}
   }
   if(op){
     if(op.key===',')return list(a,b,commas);
     if(grouped&&!native&&(op.key==='and'||op.key==='∧')){
       // ∧ is n-ary. Only the separators in this group belong to the
       // node. Replacing a child must retain every original delimiter.
       const cuts=top.filter(t=>t.key===op.key&&a<t.from&&t.to<b);
       const parts=split(a,b,cuts);
       if(op.key==='and')return make(a,b,'list','and',parts);
       return make(a,b,'logic','∧',parts,'[]'+' ∧ []'.repeat(cuts.length))
     }
     const label=symbolic[op.key]||op.key,kind='∧∨⇒⇔'.includes(label)?'logic':'call';
     return make(a,b,kind,label,[next(a,op.from),next(op.to,b)],'[]'+text.slice(op.from,op.to)+'[]')
   }
   if(tail?.to===b&&tail.key==='is false')return make(a,b,'logic','¬',[next(a,tail.from)]);
   if(tail?.to===b&&tail.key==='holds'&&tail.from>a)return next(a,tail.from);
   if(k==='¬'&&head.to<b)return make(a,b,'logic','¬',[next(head.to,b)],'¬[]');
   const groups=top.filter(t=>t.key==='(');
   if((k==='∀'||k==='∃')&&groups.length===2&&groups[0].from===head.to&&groups[0].to===groups[1].from&&groups[1].to===b)
     return make(a,b,'logic',k,groups.map(g=>next(g.from+1,g.to-1)),k+'[][]');
   if(!first&&groups.length&&groups.at(-1).to===b&&groups.every((g,i)=>!i||groups[i-1].to===g.from)){
     const name=text.slice(a,groups[0].from);
     if(/^[^\s()[\],:]+$/u.test(name)){
       const children=groups.flatMap(g=>split(g.from+1,g.to-1,parts(g.from+1,g.to-1).filter(t=>t.key===',')));
       if(children.some(c=>c.from<c.to))
         return make(a,b,'call',name+'('+','.repeat(children.length-1)+')',children,name+'[]'.repeat(children.length))
     }
   }
   return atom(a,b)
 }
 // A bare pair of parentheses and any surrounding white space belong to
 // the selected expression, even though neither needs a separate node.
 const result=read(0,text.length,0,mode==='raw'),gaps=result.gaps.slice();
 if(result.native&&text.slice(0,result.from).includes('['))
   result.shell=[text.slice(0,result.from),text.slice(result.to)];
 gaps[0]=text.slice(0,result.from)+gaps[0];
 gaps[gaps.length-1]+=text.slice(result.to);
 const tree={...result,from:0,to:text.length,gaps};
 return bullets?etManuscript(tree,source):tree
}
