// Keep author-supplied TeX as data in one non-logical manuscript line, even
// when it contains physical line breaks, repeated slashes or proof words.
function nbTeXSource(line){
 const head='// @latex ';
 if(!line.startsWith(head))return null;
 try{
   const value=JSON.parse(line.slice(head.length));
   return typeof value==='string'?value:null
 }catch{return null}
}
function nbTeXLine(text){return text?'// @latex '+JSON.stringify(text):''}
function nbTeXBlock(text){
 return /^\s*(?:%[^\n]*\n\s*)*\\(?:xymatrix|tikz(?:cd)?|begin|end|documentclass|usepackage|RequirePackage|(?:re)?new(?:command|environment|theorem)|providecommand|DeclareMathOperator|def|title|author|maketitle)\b/.test(text)
}
// Track unfinished displays incrementally when a large block is pasted.
function nbTeXPending(first){
 const block=nbTeXBlock(first),doc=/^\s*(?:%[^\n]*\n\s*)*\\documentclass\b/.test(first);
 let env=0,braces=0,display=0,math=0,closed=false;
 return line=>{
   const clean=line.replace(/(^|[^\\])%.*/gm,'$1').replace(/\\\\/g,'');
   const count=re=>(clean.match(re)||[]).length;
   env+=count(/\\begin\s*\{/g)-count(/\\end\s*\{/g);
   braces+=count(/(?<!\\)\{/g)-count(/(?<!\\)\}/g);
   math+=count(/(?<!\\)\$\$/g);
   display+=count(/\\\[/g)-count(/\\\]/g);
   closed||=/\\end\s*\{document\}/.test(clean);
   return env>0||doc&&!closed||math%2===1||display>0||block&&braces>0
 }
}
function nbTeXOpen(text){return nbTeXPending(text)(text)}
function nbTeXParagraphs(text){
 const rows=[],pending=[];
 let open;
 for(const line of text.split('\n')){
   if(!open&&(nbTeXBlock(line)||/^\s*(?:\\\[|\$\$)/.test(line)))open=nbTeXPending(line);
   if(!open){rows.push(line);continue}
   pending.push(line);
   if(open(line))continue;
   rows.push(pending.join('\n'));pending.length=0;open=null
 }
 if(pending.length)rows.push(pending.join('\n'));
 return rows
}
// A conservative visual expansion of simple author macros. The result
// still passes the same math checks as a normal display. Expansion never
// executes TeX and never changes the original text sent to Full LaTeX.
function nbPreviewMacros(rows){
 const macros=new Map();
 for(const row of rows){
   const raw=nbTeXSource(row.line.text);
   if(!raw||raw.length>16384)continue;
   const re=/\\(?:newcommand|renewcommand|providecommand)\*?\s*\{(\\[A-Za-z]+)\}\s*(?:\[([1-9])\]\s*)?(?=\{)/g;
   for(let m;macros.size<120&&(m=re.exec(raw));){
     try{
       const g=diagramRead(raw,re.lastIndex);
       if(g.text.length<=2048)macros.set(m[1],{arity:Number(m[2]||0),body:g.text.replace(/(?<!\\)%[^\n]*/g,'')});
       re.lastIndex=g.end
     }catch{break}
   }
 }
 return macros
}
function nbPreviewExpand(text,macros){
 if(!macros.size||text.length>16384)return text;
 const original=text;
 let budget=140;
 for(let pass=0;pass<8;pass++){
   const re=/\\[A-Za-z]+/g;
   let prev=0,out='';
   for(let m;m=re.exec(text);){
     const def=macros.get(m[0]);if(!def)continue;
     if(--budget<0)return original;
     const args=[];
     let i=re.lastIndex;
     while(args.length<def.arity){
       while(/\s/.test(text[i]||''))i++;
       if(text[i]!=='{')break;
       try{const g=diagramRead(text,i);args.push(g.text);i=g.end}catch{break}
     }
     if(args.length!==def.arity)continue;
     const body=def.body.replace(/#([1-9])/g,(_,n)=>args[n-1]??'');
     out+=text.slice(prev,m.index)+'{'+body+'}';
     if(out.length>16384)return original;
     prev=re.lastIndex=i
   }
   if(!prev)return text;
   text=out+text.slice(prev)
 }
 return text
}
function nbTeXPreview(source,macros){
 let text=source.trim();
 // Full documents keep their original preamble in the native download.
 if(/\\begin\s*\{document\}/.test(text))text=text.replace(/^[\s\S]*?\\begin\s*\{document\}/,'').replace(/\\end\s*\{document\}[\s\S]*$/,'').trim();
 else if(/^\\(?:usepackage|RequirePackage|(?:re)?new(?:command|environment|theorem)|providecommand|DeclareMathOperator|def|documentclass)\b/.test(text))return '';
 text=nbPreviewExpand(text,macros).replace(/(?<!\\)%[^\n]*/g,'').replace(/[\r\n]+/g,' ').trim();
 if(!text)return '';
 text=text.replace(/\\(begin|end)\s*\{(align|gather|split|equation|multline)\*?\}/g,(_,end,name)=>{
   if(name==='equation')return end==='begin'?'\\[':'\\]';
   return '\\'+end+'{'+(name==='align'||name==='split'?'aligned':'gathered')+'}'
 });
 // Keep complete fragments separate from mixed prose. Delimiters and
 // matrix row separators are never routed through symbol completion.
 if(/^\s*(?:\$|\\[[(])/.test(text))return text;
 if(/^\\(?:begin|xymatrix|tikz(?:cd)?)\b/.test(text))return '$$'+text+'$$';
 if(!text.includes('$')&&!text.includes('\\(')&&!text.includes('\\[')&&!/[^\s\\]\s+[A-Za-z]{3,}\s/.test(text))
   return '$$'+text+'$$';
 return text
}
