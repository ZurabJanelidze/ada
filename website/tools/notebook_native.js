// Generate a separate TeX document for Live PDF and the Full LaTeX dialog.
// Keep user TeX out of HTML, script, the proof checker and ordinary exports.
function nbNativeDocument(){
 const blocks=new Map(),preamble=[],parts=[];
 const doc=editor.state.doc;
 let allTeX=true;
 for(let i=0;i<doc.lines;i++){
   const line=doc.line(i+1).text;
   let source=nbTeXSource(line);
   if(source==null&&tabComment.test(line)){
     const text=line.replace(tabComment,'');
     if(/^\s*(?:\$|\\(?:[[(]|(?:xymatrix|begin|end|documentclass|newcommand|renewcommand|providecommand|usepackage|DeclareMathOperator|newtheorem|newenvironment)\b))/.test(text))source=text
   }
   if(source!=null){blocks.set(i,source);parts.push(source)}
   else if(!line.trim())parts.push('');
   else allTeX=false
 }
 // A complete document owns its class, packages, layout and bibliography.
 const raw=parts.join('\n');
 if(allTeX&&/^[ \t]*\\documentclass\b/m.test(raw)&&/\\begin\s*\{document\}/.test(raw)&&/\\end\s*\{document\}/.test(raw))
   return raw;

 // Collect leading declarations even in a pasted block with a body. A
 // multiline macro definition can include balanced groups and TeX comments.
 function split(source){
   const lines=source.split('\n');
   let boundary=0,depth=0;
   for(let i=0;i<lines.length;i++){
     const line=lines[i];
     if(!depth&&/^\s*(?:%|$)/.test(line))continue;
     if(!depth&&!/^\s*\\(?:usepackage|RequirePackage|PassOptionsToPackage|(?:re)?new(?:command|environment|theorem)|providecommand|Declare(?:MathOperator|RobustCommand|PairedDelimiter|UnicodeCharacter)|(?:New|Renew|Provide)Document(?:Command|Environment)|def|let|definecolor|usetikzlibrary|xyoption|theoremstyle|numberwithin|setmathfont|setmainfont|graphicspath|bibliographystyle|addbibresource)\b/.test(line))break;
     for(const m of line.matchAll(/\\.|[%{}]/g)){
       if(m[0]==='%')break;
       if(m[0]==='{')depth++;
       if(m[0]==='}')depth--
     }
     boundary=i+1;
   }
   if(boundary)preamble.push(lines.slice(0,boundary).join('\n'));
   const text=lines.slice(boundary).join('\n');
   const mathSymbol=text.trim().match(/^\\([A-Za-z]+)$/)?.[1];
   if(mathSymbol&&Object.hasOwn(math.symbols,mathSymbol)||
      /^\s*\\(?:d?frac|tfrac|sqrt|binom|mathbb|mathcal|mathbf|mathfrak|mathsf|overline|underbrace|overset|underset)\s*[\[{]/.test(text)||
      /^\s*\\(?:xymatrix\b|begin\s*\{(?:[pbBvV]?matrix|smallmatrix|array|aligned|alignedat|gathered|cases|split)\})/.test(text))
     return '\\[\n'+text+'\n\\]';
   return text
 }

 // Delay substitution until every ADA-specific transformation has run.
 // Control characters cannot collide with escaped manuscript text.
 const body=new Map();
 const standard=latexDocument(()=>{},false,false,(i,lines)=>{
   if(!blocks.has(i))return false;
   const text=split(blocks.get(i));
   if(text){
     body.set(i,text);
     lines.push('\x01tex'+i+'\x02')
   }
   return true
 });
 const supplied=standard+'\n'+preamble.join('\n');
 const packages=new Set();
 for(const m of supplied.matchAll(/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{([^}]+)\}/g))
   for(const name of m[1].split(','))packages.add(name.trim());
 const extras=[];
 if(/\\xymatrix\b/.test(raw)&&!packages.has('xy'))extras.push('\\usepackage[all,cmtip]{xy}');
 if(/\\begin\s*\{tikzcd\}/.test(raw)&&!packages.has('tikz-cd'))extras.push('\\usepackage{tikz-cd}');
 if(/\\begin\s*\{tikzpicture\}/.test(raw)&&!packages.has('tikz'))extras.push('\\usepackage{tikz}');
 const out=standard.replace(/\x01tex(\d+)\x02/g,(_,i)=>body.get(Number(i)));
 return out.replace('\\begin{document}',m=>[...extras,...preamble,m].join('\n'))
}
function nbNativeExportButton(){
 const open=button('Full LaTeX','file-text',()=>{
   let tex;
   try{tex=nbNativeDocument()}
   catch(error){blink('Could not prepare LaTeX. '+error.message);return}
   showDialog('Full LaTeX',true);
   const note=el('p','','Review the source before saving. Compile only material you trust. This export includes native LaTeX commands and packages that the browser cannot run.');
   const source=el('textarea');
   source.id='nativeTexSource';source.setAttribute('aria-label','Editable LaTeX source');
   source.value=tex;source.spellcheck=false;source.wrap='off';
   source.style.cssText='width:100%;height:43vh;min-height:120px;resize:vertical;font:13px/1.5 var(--mono);white-space:pre;overflow:auto;padding:12px;border:1px solid var(--line);border-radius:8px;display:block;background:var(--bg);color:var(--ink)';
   const actions=el('div','headingActions proofActions');
   const save=button('Download .tex','download',()=>{
     download(filename()+'.tex',source.value,'application/x-tex;charset=utf-8')
   },'primary');
   save.id='downloadNativeTex';
   actions.append(el('span','muted','Edits here apply only to this export.'),el('div','grow'),button('Close',null,closeDialog),save);
   body.append(note,source,actions);
   nbNativeCompiler(source,actions,save,note)
 });
 open.id='exportNativeTex';open.title='Review and download the full native LaTeX source';
 return open
}

// A local copy launched by notebook_server.py can compile a reviewed source
// with Tectonic. The hosted editor never probes the local network.
function nbNativeCompiler(source,actions,save,note){
 if(typeof nbOnlineTeX==='function'&&nbOnlineTeX())return nbDialogCompiler(source,actions,save,note);
 const key=document.head.querySelector('meta[name="ada-local-tex"]')?.content;
 if(!key||location.hostname!=='127.0.0.1'||location.protocol!=='http:')return;
 const status=el('div','muted'),output=el('div','headingActions proofActions');
 const progress=el('span','muted','');
 const view=el('a','','View PDF'),file=el('a','','Save PDF');
 let url=null,controller=null;
 note.textContent='Review the source before compiling. Tectonic runs on this computer. Compile only material you trust.';
 status.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:10em;overflow:auto';
 status.setAttribute('role','status');status.id='nativeTexStatus';
 view.id='nativeTexView';file.id='nativeTexFile';
 view.target='_blank';view.rel='noopener noreferrer';
 file.download=filename()+'.pdf';
 function reset(){
   if(url)URL.revokeObjectURL(url);
   url=null;view.removeAttribute('href');file.removeAttribute('href');
   output.remove();status.textContent='';
   controller?.abort();controller=null;run.disabled=false
 }
 const run=button('Compile PDF',null,async()=>{
   if(!confirm('Compile this LaTeX source on this computer? Only proceed if you trust the document and its commands.'))return;
   reset();
   const task=controller=new AbortController();
   run.disabled=true;status.textContent='Compiling with Tectonic…';
   try{
     const response=await fetch('/compile',{method:'POST',mode:'same-origin',credentials:'omit',redirect:'error',
       headers:{'Content-Type':'text/plain;charset=UTF-8','X-ADA-TeX':key},body:source.value,signal:task.signal});
     if(!response.ok)throw Error((await response.text()).slice(-5000)||'Could not compile this source.');
     const pdf=await response.blob();
     if(pdf.type!=='application/pdf'||await pdf.slice(0,5).text()!=='%PDF-')throw Error('Tectonic did not return a PDF.');
     if(controller!==task)return;
     url=URL.createObjectURL(pdf);view.href=file.href=url;
     progress.textContent='Compiled on this computer.';
     status.textContent='';actions.before(output)
   }catch(error){
     if(controller===task)status.textContent='LaTeX compilation failed.\n'+error.message
   }finally{
     if(controller===task){controller=null;run.disabled=false}
   }
 });
 run.id='compileNativeTex';
 source.addEventListener('input',reset);
 dialog.addEventListener('close',reset,{once:true});
 output.append(progress,el('div','grow'),view,file);
 actions.before(status);save.before(run)
}

function nbEditTeXBlock(book,i){
 const doc=book.doc,line=doc.line(i+1);
 const tex=nbTeXSource(line.text);
 if(tex===null)return;
 book.finish();
 showDialog('LaTeX · line '+(i+1),true);
 const field=el('textarea');field.id='nativeTexBlock';field.value=tex;
 field.setAttribute('aria-label','LaTeX block');field.spellcheck=false;
 field.style.cssText='width:100%;height:35vh;resize:vertical;padding:12px;font:14px/1.6 var(--mono);border:1px solid var(--line);border-radius:8px';
 const buttons=el('div','headingActions proofActions');
 const save=button('Apply',null,()=>{
   if(book!==notebook||book.doc!==doc){blink('The manuscript changed. Reopen this line to edit it.');return}
   const insert=nbTeXLine(field.value);
   book.change(line.from,line.to,insert,line.from+insert.length);
   closeDialog();book.refresh()
 },'primary');
 save.id='applyTexBlock';
 buttons.append(el('span','muted','This block adds no proof steps.'),el('div','grow'),button('Cancel',null,closeDialog),save);
 body.append(field,buttons);field.focus()
}
