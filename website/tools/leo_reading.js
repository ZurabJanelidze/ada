// Work in the coordinates of the original proof sentence, before either
// view removes labels, projects references or typesets the mathematics.
function leoStepReading(rows,step){
 const i=step.physical;
 if(lastResult?.meta[i]?.paragraph===rows[i]?.paragraph){
   const entry=lastResult?.rows[i]?.steps?.find(e=>e.step===step);
   if(entry?.result?.ignoredProse||entry?.result?.value)return entry.result
 }
 // Inspecting a saved proof can supply the reading without rechecking it.
 const cache=languageCache;
 if(cache?.doc===editor.state.doc&&cache.owner===active&&cache.imports===importSet&&
    cache.selected===sources&&cache.report===lastResult){
   const part=cache.plan.map[i]?.steps?.find(p=>p.step===step&&!p.fragment);
   if(part)return cache.m.rows[part.at]
 }
}

// The reader records the original and the retained spelling of each
// changed piece. Internal omissions also carry the kept source ranges.
// Intervening prose either separates statement blocks or decorates an
// actual connective. Only the former needs a virtual comma in the tree.
function leoTraceGaps(body,trace){
 const gaps=[];
 let at=0;
 for(const [piece,retained,parts] of trace){
   const pos=body.indexOf(piece,at);
   if(pos<0)return;
   at=pos+piece.length;
   if(!retained){gaps.push({from:pos,to:at});continue}
   const start=piece.indexOf(retained);
   if(!parts&&start<0)return;
   let right=0,offset=0;
   for(const [a,b] of parts||[[start,start+retained.length]]){
     const word=piece.slice(a,b),k=retained.indexOf(word,offset);
     if(k<0)return;
     if(a>right)gaps.push({from:pos+right,to:pos+a,split:retained.slice(offset,k).includes(',')});
     right=b;offset=k+word.length
   }
   if(right<piece.length)gaps.push({from:pos+right,to:at})
 }
 return gaps
}

// Preview an unchecked sentence synchronously. Use the Notebook's scoped
// pins (including imports), never its catalogue of guessed local names.
// Explicit expressions and applications are opaque at this layer.
function leoReadingWords(body){
 const words=[];
 let start=0,depth=0,math=false;
 for(let i=0;i<=body.length;i++){
   const ch=body[i];
   if(ch==='$'&&body[i-1]!=='\\'&&(math||body.indexOf('$',i+1)>i))math=!math;
   if(!math&&i<body.length){
     if('([{⟨'.includes(ch))depth++;
     else if(')]}⟩'.includes(ch)&&depth)depth--
   }
   if(i<body.length&&(math||depth||!/[\s,;]/u.test(ch)))continue;
   if(start<i)words.push({from:start,to:i,text:body.slice(start,i)});
   if(ch===','||ch===';')words.push({from:i,to:i,text:'',cut:true});
   start=i+1
 }
 return words
}

function leoProtectPins(body,words,pins,aliases){
 // Protect only the matching occurrence, including the reader's optional
 // articles. A pin for “() is red” cannot protect “is” in “y is blue”.
 const names=new Map();
 for(const token of pins){
   const pieces=token.split('[]');
   for(const [k,piece] of pieces.entries()){
     const literal=piece.trim();
     if(!literal)continue;
     const pattern=pieces.length===1?literal:literal.replace(/(?<!\S)(?:an?|the)\s+(?=\p{L})/giu,'');
     const parts=pattern.split(/\s+/),head=parts[0];
     if(!body.includes(head))continue;
     if(!names.has(head))names.set(head,[]);
     names.get(head).push({parts,token,literal,before:k>0,after:k+1<pieces.length})
   }
 }
 for(const [i,w] of words.entries()){
   for(const {parts,token,literal,before,after} of names.get(w.text)||[]){
     if(before&&!words[i-1]?.text)continue;
     let j=i+1;
     if(!parts.slice(1).every(word=>{
       if((before||after)&&words[j]?.text!==word&&/^(?:an?|the)$/i.test(words[j]?.text))j++;
       return words[j++]?.text===word
     })||after&&!words[j]?.text)continue;
     for(let k=i-Number(before);k<j+Number(after);k++)words[k].keep=true;
     if(aliases&&(before||after)){
       const actual=body.slice(w.from,words[j-1].to);
       if(actual!==literal)aliases.add(token.replace(literal,()=>actual))
     }
   }
 }
}

function leoDraftGaps(body,pins){
 const words=leoReadingWords(body);
 if(words.length<2||pins.has(body))return [];
 const phrase=/\b(?:it\s+is\s+(?:false|not\s+true)\s+that|there\s+(?:is\s+some|(?:do(?:es)?\s+not\s+)?exists?)|(?:the\s+)?law\s+of\s+excluded\s+middle|(?:the\s+following\s+)?always\s+holds|we\s+(?:are\s+given|have)|(?:be\s+)?such\s+that|be\s+arbitrary|is\s+(?:true|false)|for\s+(?:any|every|all|some)|and|or|if|then|iff|implies|holds|true|false|truth|contradiction|(?:goal|assumption|conclusion|argument|step)\s+\d+(?:\.\d+)*)\b/gi;
 let n=0;
 for(const m of body.matchAll(phrase)){
   while(n<words.length&&words[n].from<m.index)n++;
   const end=m.index+m[0].length;
   while(n<words.length&&words[n].to<=end)words[n++].keep=true
 }
 leoProtectPins(body,words,pins);
 const joins=/^(?:and|or|if|then|iff|implies|[⇒⇔∧∨=≠∈∉⊂⊆⊃⊇≤≥<>+×⋅÷]\uFE00?)$/i;
 const gaps=[];
 for(let i=0;i<words.length;i++){
   const w=words[i];
   const article=w.text==='a'&&/^(?:is|as|not)$/i.test(words[i-1]?.text)&&/^\p{L}{2,}$/u.test(words[i+1]?.text||'');
   if(w.keep||w.cut||!article&&!/^\p{L}{2,}$/u.test(w.text))continue;
   const last=gaps.at(-1);
   if(last&&last.to===words[i-1]?.to&&!words[i-1].cut)last.to=w.to;
   else gaps.push({from:w.from,to:w.to,left:words[i-1]});
   const gap=gaps.at(-1),right=words[i+1];
   gap.split=!!(gap.left?.text&&right?.text&&!joins.test(gap.left.text)&&!joins.test(right.text)&&!/^(?:is|holds)$/i.test(right.text))
 }
 return gaps
}

function leoProofGaps(rows,step,result,range){
 if(!step?.argumentInput||step.argumentMarker||step.comment||step.namedProof||step.choice||
    step.easy||step.rest||step.completes||step.cmd==='qed')return [];
 range??=etSentenceRange(rows,step.physical,step);
 if(range.readOnly||range.from>=range.to)return [];
 const origin=range.from-step.from;
 const body=step.raw.slice(origin,range.to-step.from).trimEnd();
 if(!/\p{L}{2,}/u.test(body))return [];
 result??=leoStepReading(rows,step);
 const trace=result?.ignoredProse;
 if(!trace&&result?.value&&!step.argumentContinuation)return [];
 const gaps=trace&&leoTraceGaps(body,trace)||leoDraftGaps(body,nbPins(editor.state.doc,step.physical));
 return gaps.map(({from,to,split})=>({from:origin+from,to:origin+to,split}))
}
