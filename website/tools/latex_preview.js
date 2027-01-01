// A read-only TeX reader for the Notebook compositor. It neither executes
// TeX nor evaluates document commands. Formula runs go through the same
// bounded, untrusted KaTeX/diagram renderer as the ordinary notebook.
function latexPreview(text){
 const source=String(text).replace(/\r\n?/g,'\n').replace(/\\[^\n]|%[^\n]*/g,s=>s[0]==='%'?' '.repeat(s.length):s);
 const starts=[0];
 for(let i=0;i<source.length;i++)if(source[i]==='\n')starts.push(i+1);
 function line(at){
   let lo=0,hi=starts.length;
   while(lo+1<hi){const mid=(lo+hi)>>1;if(starts[mid]<=at)lo=mid;else hi=mid}
   return lo
 }
 function fail(at,message){
   const n=line(at)+1;
   throw Object.assign(Error('Line '+n+' — '+message),{line:n})
 }
 const blocks=[],unsupported=new Set(),stack=[],macros=new Map(),theorems=new Map(),counts=new Map();
 const model={blocks,title:'',titleRuns:[],author:'',authorRuns:[],address:[],abstract:[],msc:[],
   acknowledgements:[],generated:'',makeTitle:false,tableOfContents:false,leoSpacing:false};
 const nums=[0,0,0],lists=new Set(['itemize','enumerate','description']);
 const names=/^(theorem|lemma|corollary|proposition|observation|axiom|definition|example|remark|conjecture|claim|notation|assertion|question|exercise)$/;
 const specials={LaTeX:'LaTeX',TeX:'TeX',ldots:'…',dots:'…',textendash:'–',textemdash:'—',
   textasciitilde:'~',textasciicircum:'^',textbackslash:'\\',textbullet:'•',textbar:'|',
   lq:'‘',rq:'’',and:', ',enspace:' ',hfill:' ',smallskip:' ',medskip:' ',bigskip:' '};
 let para=[],first=-1,last=0,indent=false,expanded=0,ended=false,documentClass=false;
 const current=name=>stack.findLast(e=>e.name===name);
 const label=runs=>runs.map(r=>r.text||r.tex||' ').join('').trim();
 function finish(){
   const runs=para;para=[];
   while(runs.length&&(runs.at(-1).break||runs.at(-1).text?.trim()===''))runs.pop();
   if(first<0||!runs.length){first=-1;return}
   const proof=current('proof'),abstract=current('abstract');
   if(abstract){
     if(abstract.runs.length)abstract.runs.push({break:true});
     for(const r of runs)abstract.runs.push(r)
   }else{
     const depth=stack.filter(e=>e.name==='proof'||lists.has(e.name)||e.name==='quote'||e.name==='quotation').length;
     if(proof&&!proof.opened){runs.unshift({leoStart:true});proof.opened=true}
     if(current('center'))nbManualRuns({runs},'\u2003\u2003')
     blocks.push({kind:proof?'proof':'paragraph',nbFrom:first,nbTo:last,runs,indent:1.5*depth+(proof?proofLabelIndent:0),firstIndent:indent})
   }
   first=-1;indent=false
 }
 function scan(s,base=0,target=null,initial={},depth=0){
   if(depth>48)fail(base,'Too many nested groups.');
   const style={...initial};
   let i=0,at=0;
   function emit(run){
     const out=target||para,prev=out.at(-1);
     if(run.text!=null){
       if(!prev||prev.break||prev.text?.endsWith(' '))run.text=run.text.trimStart();
       if(!run.text)return
     }
     if(!target&&run.text?.trim()!==''){
       if(first<0)first=line(base+at);
       last=line(base+i-1)
     }
     out.push({...style,...run})
   }
   const word=text=>emit({text});
   function group(optional=false){
     let p=i;
     while(/\s/.test(s[p]||''))p++;
     if(optional&&s[p]!=='[')return null;
     if(s[p]!== (optional?'[':'{'))fail(base+at,'Expected a braced argument.');
     let g;
     try{g=diagramRead(s,p)}catch{fail(base+p,optional?'Unclosed optional argument.':'Unclosed brace.')}
     i=g.end;return {text:g.text,base:base+p+1}
   }
   function inline(g,extra={}){
     const runs=[];
     scan(g.text,g.base,runs,{...style,...extra},depth+1);
     return runs
   }
   function insert(g,extra={}){
     for(const run of inline(g,extra))emit(run)
   }
   function formula(tex,block){
     for(let j=0;j<tex.length;j++){
       if(tex[j]==='\\')j++;
       else if(tex[j]==='}')fail(base+at,'Unexpected closing brace in the formula.');
       else if(tex[j]==='{'){
         try{j=diagramRead(tex,j).end-1}catch{fail(base+at,'Unclosed brace in the formula.')}
       }
     }
     let body=nbPreviewExpand(tex.trim(),macros);
     body=body.replace(/\\label\s*\{[^{}]*\}|\\(?:qedhere|nonumber|notag)\b/g,'');
     if(!body)return;
     expanded+=body.length;
     if(expanded>Math.max(1000000,source.length*4))fail(base+at,'Macro expansion is too large for the preview.');
     emit({tex:body,block,formula:true,keepInline:!block})
   }
   function until(close){
     const begin=i;
     for(;i<s.length;i++){
       if(s.startsWith(close,i)){
         const str=s.slice(begin,i);i+=close.length;return str
       }
       if(s[i]==='\\')i++
     }
     fail(base+at,'Missing '+close+'.')
   }
   function begin(name){
     const key=name.replace(/\*$/,'');
     if(/^(?:equation|displaymath|math|align|alignat|gather|split|multline|eqnarray|flalign|aligned|gathered|[pbBvV]?matrix|cases|array)$/.test(key)){
       const env=/^(?:align|split|eqnarray|flalign)$/.test(key)?'aligned':
          /^(?:gather|multline)$/.test(key)?'gathered':key==='alignat'?'alignedat':key;
       const body=until('\\end{'+name+'}');
       formula(/^(?:equation|displaymath|math)$/.test(env)?body:'\\begin{'+env+'}'+body+'\\end{'+env+'}',key!=='math');
       return
     }
     finish();
     if(stack.length>60)fail(base+at,'Too many nested environments.');
     const frame={name,start:base+at,count:0,block:blocks.length,runs:[]};
     stack.push(frame);
     if(name==='proof'){
       const title=group(true);
       if(title){insert(title,{italic:true});word('. ')}
     }else if(theorems.has(name)||names.test(key)){
       const entry=theorems.get(name)||{title:key[0].toUpperCase()+key.slice(1),key,number:!name.endsWith('*')};
       const n=1+(counts.get(entry.key)||0),caption=group(true);
       if(entry.number)counts.set(entry.key,n);
       emit({bold:true,text:entry.title+(entry.number?' '+n:'')+(caption?' ('+caption.text+')':'')+'. '})
     }else if(!lists.has(name)&&!['document','abstract','quote','quotation','center'].includes(name))unsupported.add('\\begin{'+name+'}')
   }
   function end(name){
     const frame=stack.at(-1);
     if(frame?.name!==name)fail(base+at,frame?'Expected \\end{'+frame.name+'}.':'Unexpected \\end{'+name+'}.');
     finish();stack.pop();
     if(name==='proof'){
       if(blocks.length===frame.block)blocks.push({kind:'proof',indent:1.5+proofLabelIndent,nbFrom:line(frame.start),nbTo:line(base+i),runs:[{leoStart:true}]});
       const b=blocks.at(-1);b.runs.push({leoEnd:true});b.nbTo=line(base+i)
     }
     if(name==='abstract'){
       if(model.makeTitle)model.abstract=frame.runs;
       else blocks.push({kind:'paragraph',indent:0,nbFrom:line(frame.start),nbTo:line(base+i),runs:[{text:'Abstract. ',bold:true},...frame.runs]})
     }
     if(name==='document')ended=true
   }
   const token=/\\(?:[A-Za-z@]+\*?|[^\n])|\$\$?|[{}~]|[ \t]*\n(?:[ \t]*\n)+[ \t]*|[ \t\n]+|[^$\\{}~\s]+|./uy;
   while(i<s.length&&!ended){
     at=i;token.lastIndex=i;
     const t=token.exec(s)?.[0];
     if(!t){i++;continue}
     i=token.lastIndex;
     if(t==='}'){fail(base+at,'Unexpected closing brace.')}
     if(t==='{'){i--;insert(group());continue}
     if(t==='$'||t==='$$'||t==='\\('||t==='\\['){
       formula(until(t==='\\('? '\\)':t==='\\['?'\\]':t),t==='$$'||t==='\\[');continue
     }
     if(t==='\\)'||t==='\\]')fail(base+at,'Unexpected '+t+'.');
     if(t[0]!=='\\'){
       if(/^\s/.test(t)||t==='~'){
         if(!target&&/\n.*\n/.test(t))finish();else word(' ')
       }else word(t.replace(/---/g,'—').replace(/--/g,'–').replace(/\x60\x60/g,'“').replace(/''/g,'”'));
       continue
     }
     const cmd=t.slice(1).replace(/\*$/,'');
     if(!target&&cmd==='begin'){begin(group().text.trim());continue}
     if(!target&&cmd==='end'){end(group().text.trim());continue}
     if(!target&&/^(?:documentclass|usepackage|RequirePackage)$/.test(cmd)){
       if(cmd==='documentclass')documentClass=true;
       group(true);group();continue
     }
     if(!target&&/^(?:newcommand|renewcommand|providecommand|DeclareMathOperator)$/.test(cmd)){
       const name=group().text,arity=group(true),opt=arity&&group(true),body=group().text;
       if(opt||macros.size>=120){unsupported.add(t);continue}
       const decl='\\newcommand{'+name+'}'+(arity?'['+arity.text+']':'')+'{'+(cmd==='DeclareMathOperator'?'\\operatorname{'+body+'}':body)+'}';
       const def=nbPreviewMacros([{line:{text:nbTeXLine(decl)}}]).get(name);
       if(def)macros.set(name,def);else unsupported.add(t);
       continue
     }
     if(!target&&cmd==='newtheorem'){
       const name=group().text,key=group(true)?.text||name,title=group().text;
       group(true);theorems.set(name,{title,key,number:!t.endsWith('*')});continue
     }
     if(!target&&/^(?:title|author|date)$/.test(cmd)){
       const runs=inline(group());
       if(cmd==='date')model.generated=label(runs).replace(/[^\x20-\x7e]/g,' ');
       else{model[cmd]=label(runs);model[cmd+'Runs']=runs}
       continue
     }
     if(!target&&cmd==='maketitle'){model.makeTitle=true;continue}
     if(!target&&cmd==='tableofcontents'){model.tableOfContents=true;continue}
     const level=['section','subsection','subsubsection'].indexOf(cmd);
     if(!target&&level>=0){
       finish();group(true);const runs=inline(group());
       if(!t.endsWith('*')){
         nums[level]++;nums.fill(0,level+1);
         runs.unshift({text:nums.slice(0,level+1).join('.')+' '})
       }
       blocks.push({kind:level?'subsection':'section',indent:0,runs,noToc:t.endsWith('*'),nbFrom:line(base+at),nbTo:line(base+i)});
       continue
     }
     if(!target&&cmd==='item'){
       finish();const list=stack.findLast(f=>lists.has(f.name)),tag=group(true);
       if(!list)fail(base+at,'\\item needs a list.');
       list.count++;
       if(tag){insert(tag,{bold:true});word(' ')}else word(list.name==='enumerate'?list.count+'. ':'• ');
       continue
     }
     if(!target&&cmd==='par'){finish();continue}
     if(!target&&(cmd==='noindent'||cmd==='indent')){indent=cmd==='indent';continue}
     if(cmd==='\\'||cmd==='newline'||cmd==='linebreak'){group(true);emit({break:true});continue}
     if(cmd==='quad'||cmd==='qquad'||cmd==='hspace'){
       const dim=cmd==='hspace'?group().text:'';
       if(dim&&!/^(?:\d*(?:\.\d+)?(?:em|pt|mm|cm|ex)|\\fill)$/.test(dim))unsupported.add(t);
       if(!target&&!para.length)indent=true;else emit({quad:true});
       continue
     }
     if(/^(?:textbf|textit|emph|textrm|textnormal|texttt|textsf|textsc|mbox|underline)$/.test(cmd)){
       insert(group(),cmd==='textbf'?{bold:true}:cmd==='emph'||cmd==='textit'?{italic:true}:{});continue
     }
     if(cmd==='bfseries'||cmd==='itshape'){style[cmd==='bfseries'?'bold':'italic']=true;continue}
     if(cmd==='label'){group();continue}
     if(cmd==='today'){word(publicationDate());continue}
     if(cmd==='qedhere'||cmd==='qed'||cmd==='normalfont'||cmd==='normalsize'||cmd==='relax'||cmd==='!')continue;
     if(Object.hasOwn(specials,cmd)){word(specials[cmd]);continue}
     if(/^[,;: ]$/.test(cmd)){word(' ');continue}
     if(/^[{}$%&#_^]$/.test(cmd)){word(cmd);continue}
     if(macros.has(t)){
       const def=macros.get(t);
       for(let n=0;n<def.arity;n++)group();
       const arg=s.slice(at,i),out=nbPreviewExpand(arg,macros);
       expanded+=out.length;
       if(out!==arg&&expanded<=Math.max(1000000,source.length*4)&&!out.includes(t)){
         scan(out,base+at,target,style,depth+1);continue
       }
     }
     unsupported.add(t);word(t)
   }
 }
 scan(source);
 if(stack.length)fail(stack.at(-1).start,'Missing \\end{'+stack.at(-1).name+'}.');
 if(documentClass&&!ended)fail(0,'Missing \\begin{document}.');
 finish();
 model.unsupported=[...unsupported];
 return model
}
