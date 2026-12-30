// LaTeX as an input method. Prose keeps real TeX for the PDF renderer.
// Checked lines receive ordinary manuscript spellings, never executable TeX.
function nbTexPins(line){
 const aliases=new Map();
 if(line<0||!active.displays?.enabled)return aliases;
 const catalogue=visualCatalogue(),group=catalogue.at(line);
 if(!group)return aliases;
 const add=(key,value)=>{
   // Two pins can deliberately have the same printed form. Never choose
   // between them by declaration order or by which theory was imported first.
   aliases.set(key,aliases.has(key)?null:value)
 };
 const pins=referencePins(catalogue,group);
 for(const [token,d] of pins){
   if(d.group===group&&d.i>=line)continue;
   const tex=catalogue.resolve(group,d)?.tex?.trim();
   if(!tex?.startsWith('$')||!tex.endsWith('$'))continue;
   const body=tex.slice(1,-1).trim();
   if(!body.includes('\\'))continue;
   const simple=/^([^()[\],\s]+)((?:\[\])*)$/u.exec(token);
   if(simple&&!simple[2]&&/^\\[A-Za-z]+(?:\{[^{}#\\]+\})?$/.test(body))
     add(body,{name:token});
   if(simple&&simple[2]==='[]'&&/^\\sqrt\s*\{\s*#1\s*\}$/.test(body))
     add('sqrt',{name:simple[1]});
   if(simple&&simple[2]==='[][]'&&/^\\[dt]?frac\s*\{\s*#1\s*\}\s*\{\s*#2\s*\}$/.test(body))
     add('frac',{name:simple[1]});
   // Match prefix applications only when every input occurs exactly once
   // and in source order. An abbreviated display may conceal arguments.
   const fn=/^(\\(?:operatorname|mathrm|mathsf|text)\{[\p{L}\p{N} ]+\})\s*\(([^()]+)\)$/u.exec(body);
   if(simple&&simple[2]&&fn&&fn[2].replace(/\s+/g,'')===
      Array.from({length:simple[2].length/2},(_,i)=>'#'+(i+1)).join(','))
     add('call '+fn[1],{name:simple[1]});
   const infix=/^(?:\(\s*)?#1\s*(\\[A-Za-z]+)\s*#2(?:\s*\))?$/.exec(body);
   if(!infix||body.startsWith('(')!==body.endsWith(')'))continue;
   const word=/^\[\]([^[\]()]+)\[\]$/.exec(token);
   const glyph=math.expand(infix[1]);
   // A native spelling of the symbol takes precedence over a different
   // operator which merely looks like it.
   if(pins.has('[] '+glyph+' []')||pins.has('[]'+glyph+'[]'))continue;
   if(word)add(infix[1],{word:word[1].trim()});
   else if(simple&&simple[2]==='[][]')add(infix[1],{binary:simple[1]})
 }
 return aliases
}

// Read a balanced argument, ignoring escaped delimiters. Returning null keeps
// the entire incomplete command editable, including any nested commands.
function nbTexGroup(s,i,left='{',right='}'){
 if(s[i]!==left)return null;
 let depth=1;
 for(let j=i+1;j<s.length;j++){
   if(s[j]==='\\'){j++;continue}
   if(s[j]===left)depth++;
   if(s[j]===right&&--depth===0)return {body:s.slice(i+1,j),end:j+1}
 }
 return null
}

function nbLatex(text,final=false,prose=false,line=-1,original='',proofCommands=false){
 if(!/[\\$^_]/.test(text)||text.length>65536)return text;
 // A loaded manuscript may use x_1 as a literal name. Typing beyond
 // that name must not silently change its spelling in a checked proof.
 let keep=0;
 while(keep<text.length&&text[keep]===original[keep])keep++;
 if(keep===text.length)return text;
 let pins;
 const pin=k=>prose?null:(pins??=nbTexPins(line)).get(k);
 const operators=/^(?:sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|exp|lim|liminf|limsup|inf|sup|max|min|det|gcd|ker|dim|arg|hom|deg|Pr)$/;
 const symbols={lvert:'|',rvert:'|',lVert:'‖',rVert:'‖',lparen:'(',rparen:')',dotsc:'…',dotsb:'⋯',cdotp:'⋅',
   colon:':',dotsm:'⋯',dotsint:'⋯',dotso:'…',
   lbrack:'[',rbrack:']',triangleq:'≜',geqq:'≧',leqq:'≦'};
 const delimiters={'\\(':'\\)','\\[':'\\]','$$':'$$','$':'$','{{':'}}'};
 const groupCommands=/^(?:[dt]?frac|sqrt|operatorname|mathrm|textrm|text|mathnormal|mathscr|boxed|overbrace|underbrace|binom|overset|underset)$/;
 function convert(s,done,level){
   if(level>20)return s;
   let out='',i=0;
   const spaces=()=>{while(s[i]===' '||s[i]==='\t')i++};
   const nested=t=>convert(t.trim(),true,level+1);
   const unchanged=end=>!level&&end<=keep;
   while(i<s.length){
     const start=i,c=s[i];
     if(c!=='\\'&&c!=='$'&&c!=='^'&&c!=='_'&&c!=='{'){out+=c;i++;continue}
     const pair=s.slice(i,i+2),open=Object.hasOwn(delimiters,pair)?pair:c==='$'?c:null;
     if(open){
       const close=delimiters[open];
       let j=s.indexOf(close,i+open.length);
       while(j>0&&s[j-1]==='\\')j=s.indexOf(close,j+close.length);
       if(j<0)return out+s.slice(i);
       const raw=s.slice(i,j+close.length),body=s.slice(i+open.length,j);
       // A dollar also introduces a named rule in the formal language.
       if(unchanged(j+close.length)||prose||open==='{{'||!body.trim()||open==='$'&&
           (/\s$/.test(body)||/\.\s/.test(body)||/^[\w.]+\(/.test(body)&&/^\w/.test(s[j+1]||'')))
         out+=raw;
       else{
         const value=nested(body);
         out+=value.includes('\\')?raw:value
       }
       i=j+close.length;continue
     }
     if(c==='{'){out+=c;i++;continue}
     const slash=c==='\\';
     if(slash)i++;
     const name=/^[A-Za-z]+|^./u.exec(s.slice(i))?.[0];
     if(!name)return out+s.slice(start);
     i+=name.length;
     const cmd='\\'+name;
     // A proof command is source, even when a TeX symbol has the same name.
     if(proofCommands&&slash&&(name==='qed'||name==='subproof')){out+=cmd;continue}
     if(name==='_'||name==='^'){
       // Bare underscores can belong to names or declaration patterns.
       // Leave multi-letter identifiers and embedded underscores intact.
       if(!slash&&(!/[\p{L}\p{N})]$/u.test(out)||name==='_'&&/[\p{L}\p{N}_]{2}$/u.test(out))){
         out+=name;continue
       }
       const group=nbTexGroup(s,i);
       if(!group&&s[i]==='{')return out+s.slice(start);
       const arg=group?.body??s[i];
       if(!arg||!group&&!slash&&/[\p{L}\p{N}_]/u.test(s[i+1]||'')){out+=s.slice(start,i);continue}
       i=group?.end??i+1;
       if(unchanged(i)){out+=s.slice(start,i);continue}
       const code=cmd+'{'+arg+'}',value=math.expand(code);
       out+=value===code?s.slice(start,i):value;
       continue
     }
     if(unchanged(i)&&!groupCommands.test(name)&&!Object.hasOwn(math.styles,name)&&!Object.hasOwn(math.accents,name)){
       out+=s.slice(start,i);continue
     }
     if(i===s.length&&!done&&/^[a-zA-Z]+$/.test(name))return out+s.slice(start);
     if(/^(?:left|right|big[lr]?|Big[lr]?|bigg[lr]?|Bigg[lr]?)$/.test(name)&&/[()[\]|.\\]/.test(s[i]||'')){
       if(s[i]==='.')i++;
       continue
     }
     if(/^(?:quad|qquad|enspace|thinspace|medspace|thickspace|[,;:!> ])$/.test(name)){
       if(name!=='!'&&!out.endsWith(' ')&&s[i]!==' ')out+=' ';
       continue
     }
     if(/^[{}%&#$|]$/.test(name)){out+=name==='|'?'‖':name;continue}
     const styled=Object.hasOwn(math.styles,name)||Object.hasOwn(math.accents,name);
     const args=[],count=/^(?:[dt]?frac|binom|overset|underset)$/.test(name)?2:1;
     let index='';
     if(styled||groupCommands.test(name)){
       const end=i;
       spaces();
       if(name==='sqrt'&&s[i]==='['){
         const root=nbTexGroup(s,i,'[',']');
         if(!root)return out+s.slice(start);
         index=root.body;i=root.end;spaces();
         if(s[i]!=='{'){out+=s.slice(start,i);continue}
       }
       if(s[i]==='{'){
         for(let n=0;n<count;n++){
           if(n)spaces();
           const g=nbTexGroup(s,i);
           if(!g)return out+s.slice(start);
           args.push(g.body);i=g.end
         }
       }else i=end
     }
     const raw=s.slice(start,i),key=cmd+args.map(a=>'{'+a+'}').join('');
     if(unchanged(i)){out+=raw;continue}
     const fn=pin('call '+key);
     if(fn&&!done&&i===s.length)return out+s.slice(start);
     const alias=s[i]==='('&&fn||pin(key);
     if(alias?.name){out+=alias.name;continue}
     if(alias?.word){
       out+=(out&&!/\s$/.test(out)?' ':'')+alias.word+(i<s.length&&!/\s/.test(s[i])?' ':'');
       continue
     }
     if(alias?.binary){
       // Only shorten a *complete* simple comparison. Never guess the
       // precedence or operands of a compound mathematical expression.
       const a=/(?:^|[\s(,])([\p{L}\p{N}₀-₉′']+)\s*$/u.exec(out);
       const b=/^\s*([\p{L}\p{N}₀-₉′']+)(?=\s|[.,)]|$)/u.exec(s.slice(i));
       const before=a&&out.trimEnd().slice(0,-a[1].length).trimEnd();
       const after=b&&s.slice(i+b[0].length).trimStart();
       const startOfTerm=a&&/(?:^$|[(,:.]|\b(?:Axiom|Theorem|Lemma|Corollary|Proposition|Conjecture|Assume|Suppose|Conclude|that|and|or|if|then|implies|iff|have))$/i.test(before);
       if(startOfTerm&&b&&(done&&!after||/^(?:[.,)]|\b(?:and|or|then|implies|iff|holds)\b)/i.test(after))){
         out=out.trimEnd().slice(0,-a[1].length)+alias.binary+'('+a[1]+','+b[1]+')';
         i+=b[0].length;continue
       }
       // Wait through the space after the right operand and a partial “holds”.
       if(a&&!done&&(/^\s*[\p{L}\p{N}₀-₉′']*$/u.test(s.slice(i))||
          startOfTerm&&b&&'holds'.startsWith(after.toLowerCase())))return out+s.slice(start)
     }
     if(args.length){
       if(args.some(a=>!a.trim())){out+=raw;continue}
       if(styled||name==='mathscr'){
         const code=(name==='mathscr'?'\\mathcal':cmd)+'{'+args[0]+'}';
         const value=math.expand(code);
         if(value!==code){out+=value;continue}
       }
       if(prose){out+='$'+raw+'$';continue}
       if(name==='sqrt'){
         const glyph=!index?'√':index==='3'?'∛':index==='4'?'∜':'';
         out+=glyph?(!index&&pin('sqrt')?.name||glyph)+'('+nested(args[0])+')':raw
       }else if(/^[dt]?frac$/.test(name)){
         const [a,b]=args.map(nested),f=pin('frac')?.name;
         out+=f?f+'('+a+','+b+')':'(('+a+') / ('+b+'))'
       }else if(/^(?:operatorname|mathrm|textrm|text|mathnormal)$/.test(name)&&/^[\p{L}\p{N} ]+$/u.test(args[0]))
         out+=args[0];
       else out+=raw;
       continue
     }
     if(Object.hasOwn(math.symbols,name)){
       if(!done&&s[i]==='{'&&i+1===s.length)return out+s.slice(start);
       out+=math.symbols[name];
       if(s.startsWith('{}',i))i+=2
     }
     else if(Object.hasOwn(symbols,name))out+=symbols[name];
     else if(operators.test(name))out+=name;
     else{
       // Unsupported commands and their braced arguments stay verbatim.
       while(s[i]==='{'){
         const g=nbTexGroup(s,i);
         if(!g)return out+s.slice(start);
         i=g.end
       }
       out+=s.slice(start,i)
     }
   }
   return out
 }
 return convert(text,final,0)
}
