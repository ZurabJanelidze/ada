// The editable TeX edition is separate from the proof language. Seed it
// from the same rows, heading names and formulas that the notebook prints.
let latexView=null;
function latexBase(){
 const d=active.displays;
 return proofFingerprint([editor.state.doc.toString(),active.title,copyCover(active.cover),d.writer,
   d.enabled,d.entries,d.showPartNumbers,d.showSectionNumbers,d.showSubsectionNumbers,d.showTheoryNumbers,
   d.showSpecialisations,d.logicConvention,d.omitRepeatedInputs,...(d.applyCitationSettings?[true]:[])])
}
function latexSeed(){
 const doc=editor.state.doc,native=new Map(),raw=[];
 let all=true;
 for(let i=0;i<doc.lines;i++){
   const line=doc.line(i+1).text,value=nbTeXSource(line);
   if(value!=null)native.set(i,value);
   else if(line.trim())all=false;
   raw.push(value??'')
 }
 if(all&&/^[ \t]*\\(?:documentclass\b|begin\s*\{document\})/m.test(raw.join('\n')))return raw.join('\n');
 const head=['\\documentclass[11pt]{article}','\\usepackage{amsmath,amssymb,amsthm}'];
 const body=[],open='\\begin{proof}',close='\\end{proof}';
 const escapes={'\\':'\\textbackslash{}','^':'\\textasciicircum{}','~':'\\textasciitilde{}'};
 const plain=s=>s.replace(/[\\^~#$%&_{}]/g,c=>escapes[c]||'\\'+c);
 function typeset(runs){
   if(runs.manual){
     let s='',priorDisplay=false;
     for(const line of runs.manual){
       const words=typeset(line.runs);
       if(line.indent===2){
         s+='\n\\begin{center}\n'+words+'\n\\end{center}\n'
       }else{
         if(line.index&&!priorDisplay)s+='\\\\\n';
         if(line.indent)s+=line.index?'\\quad ':'\\indent ';
         if(line.flush)s+='\\noindent ';
         s+=words
       }
       priorDisplay=line.indent===2
     }
     return s.trim()
   }
   return runs.map(r=>{
     if(r.leoStart||r.leoEnd)return '';
     if(r.leoShift)return r.leoShift==='open'?'$\\blacksquare$':'$\\square$';
     if(r.break)return '\\\\\n';
     if(r.quad)return '\\quad ';
     if(r.tex)return r.block?'\n\\[\n  '+r.tex+'\n\\]\n':'$'+r.tex+'$';
     let s=plain(r.text||'');
     if(!s.trim())return s;
     if(r.italic)s='\\textit{'+s+'}';
     if(r.bold||r.heading)s='\\textbf{'+s+'}';
     return s
   }).join('').trim()
 }
 const {rows}=structure(doc),omissions=observationOmissions(rows);
 const model=pdfModel(()=>{},{references:new Map(),caretRuns:new Map(),line:null,omissions});
 const title=active.title.trim()&&active.title!=='Untitled document';
 if(title||model.author||model.abstract.length){
   head.push('','\\title{'+typeset(model.titleRuns)+'}',
     '\\author{'+plain(model.author)+(model.address.length?' \\\\ '+typeset(model.address):'')+'}','\\date{}');
   body.push('\\maketitle');
   if(model.abstract.length)body.push('\\begin{abstract}\n'+typeset(model.abstract)+'\n\\end{abstract}')
 }
 if(model.msc.length)body.push('\\textbf{Mathematics Subject Classification.} '+typeset(model.msc));
 if(model.acknowledgements.length)body.push('\\textbf{Acknowledgements.} '+typeset(model.acknowledgements));
 let proof=false;
 function endProof(){if(proof)body.push(close);proof=false}
 function includeNative(index){
   const tex=native.get(index);
   if(/^\s*\\(?:usepackage|RequirePackage|(?:re)?new(?:command|environment|theorem)|providecommand|DeclareMathOperator)\b/.test(tex))head.push(tex);
   else body.push(tex)
 }
 const pending=native.keys();
 let index=pending.next().value;
 function flush(through){
   while(index<=through){includeNative(index);index=pending.next().value}
 }
 for(const b of model.blocks){
   if(!Number.isInteger(b.nbFrom))continue; // generated index, contents and charts
   const isProof=b.kind==='proof'||b.kind==='proofHeading';
   if(!isProof)endProof();
   flush(b.nbFrom);
   if(native.has(b.nbFrom))continue;
   const level={chapter:'section',section:'subsection',subsection:'subsubsection'}[b.kind];
   if(level){
     body.push('\\'+level+'*{'+(b.label?plain(b.label)+'  ':'')+typeset(b.runs)+'}');
     continue
   }
   let s=typeset(b.runs);
   if(isProof){
     if(!proof){body.push(open);proof=true;s=s.replace(/^\\textit\{Proof\.\}\s*/i,'')}
     const end=b.runs.some(r=>r.leoEnd)||/\sQED\.?$/i.test(s);
     if(end)s=s.replace(/\s*QED\.?$/i,'');
     if(s)body.push(s);
     if(end)endProof()
   }else if(s)body.push(s)
 }
 endProof();flush(Infinity);
 if(body.some(s=>/\\xymatrix\b/.test(s)))head.push('\\usepackage[all]{xy}');
 return head.join('\n')+'\n\n\\begin{document}\n\n'+body.join('\n\n')+'\n\n\\end{document}\n'
}

function closeLatexView(){
 const current=latexView;
 if(!current)return;
 current.flush();
 latexView=null;
 current.dispose();
 sync()
}
function openLatexView(pane){
 const owner=active,base=latexBase(),draft=owner.displays.latexDraft;
 const shortcut=$('#shortcut'),hints=Array.from(shortcut.childNodes);
 shortcut.textContent=editShortcut+' refreshes Notebook  ·  TeX edits are saved with the .ada file';
 let seed,initial=draft?.text,seedError='';
 if(!draft){
   try{initial=seed=latexSeed()}
   catch(e){
     seedError='Could not typeset the manuscript. The original lines are included as comments. '+e.message;
     initial=seed='\\documentclass{article}\n\\begin{document}\n\n'+editor.state.doc.toString().split('\n').map(line=>'% '+line).join('\n')+'\n\n\\end{document}\n'
   }
 }
 let origin=draft?.base||base,pageScale=1,pages=[],generation=0,busy=false,shown=null,failed=null;
 const here=()=>latexView?.code===code&&active===owner;
 const left=el('section','texPanel texSource'),right=el('section','texPanel texNotebook');
 const bar=el('div','texBar'),previewBar=el('div','texBar');
 const editorHost=el('div'),preview=el('div'),book=el('div','nbBook');
 editorHost.id='latexCode';preview.id='latexPreview';preview.tabIndex=0;
 preview.setAttribute('role','region');preview.setAttribute('aria-label','Notebook preview');
 const status=el('span','texState'),issue=el('div','texIssue'),notice=el('div','texNotice');
 status.id='latexStatus';status.setAttribute('role','status');
 issue.id='latexMessage';issue.setAttribute('role','alert');issue.hidden=true;
 notice.hidden=true;
 function action(text,glyph,tip,run,id){
   const node=button(text,glyph,run);
   node.type='button';node.title=tip;node.setAttribute('aria-label',tip);
   if(id)node.id=id;
   return node
 }
 const field=el('input');field.type='file';field.accept='.tex,.ltx,text/x-tex,application/x-tex,text/plain';field.hidden=true;
 function replace(text,fromNotebook){
   if(!here())return;
   if(text.length>4000000){blink('This file exceeds the four million character TeX draft limit.');return}
   if(fromNotebook){seed=text;origin=base;seedError=''}
   code.dispatch({changes:{from:0,to:code.state.doc.length,insert:text},selection:{anchor:0},scrollIntoView:true,
     annotations:isolateHistory.of('full')});
   code.focus()
 }
 function ask(text,fromNotebook){
   if(!here())return;
   const apply=()=>replace(text,fromNotebook);
   if(!code.state.doc.length||fromNotebook&&!owner.displays.latexDraft){apply();return}
   showDialog('Replace LaTeX draft?');
   const buttons=el('div','headingActions proofActions');
   buttons.append(button('Cancel',null,closeDialog),button('Replace LaTeX',null,()=>{closeDialog();apply()},'primary'));
   body.append(el('p','',fromNotebook?'Start again from the current notebook. This replaces your TeX edits.':
     'Use the selected file in place of the current LaTeX draft. The formal manuscript will stay unchanged.'),buttons)
 }
 field.onchange=async()=>{
   const file=field.files[0];field.value='';
   if(!file)return;
   try{
     if(file.size>16000000)throw Error('This file is too large.');
     ask(await file.text(),false)
   }catch(e){if(here())blink('Could not read this TeX file. '+e.message)}
 };
 const open=action('','folder-open','Open a .tex file',()=>field.click(),'latexOpen');
 const downloadTex=action('.tex','download','Download LaTeX source',()=>latexView.download(),'latexDownload');
 const reset=action('','book-open','Start again from the current notebook',()=>{
   try{ask(latexSeed(),true)}catch(e){blink('Could not prepare LaTeX. '+e.message)}
 },'latexReset');
 const refresh=action('Refresh','', 'Refresh notebook ('+editShortcut+')',render,'latexRefresh');
 const refreshIcon=icon('');
 for(const d of ['M20 11a8 8 0 1 0-2.34 6','M20 4v7h-7']){
   const path=document.createElementNS('http://www.w3.org/2000/svg','path');
   path.setAttribute('d',d);refreshIcon.append(path)
 }
 refresh.prepend(refreshIcon);
 refresh.append(el('kbd','',editShortcut));refresh.setAttribute('aria-keyshortcuts','Control+Enter Meta+Enter');
 const fileTitle=el('span','texTitle','LaTeX');fileTitle.prepend(icon('file-text'));
 fileTitle.title='A separate LaTeX draft saved in your .ada file. The formal manuscript is unchanged.';
 bar.append(fileTitle,open,reset,downloadTex,field);
 if(typeof nbOnlineTeX==='function'&&nbOnlineTeX())
   bar.append(action('PDF',null,'Review and compile this draft with XeLaTeX',()=>$('#exportNativeTex').click(),'latexPDF'));
 bar.append(el('div','grow'),refresh);
 const label=el('span','texTitle','Notebook');label.prepend(icon('book-open'));
 const scale=action('Fit',null,'Fit notebook to width',()=>zoom(1),'latexFit');
 previewBar.append(label,status,el('div','grow'),action('','minus','Zoom out',()=>zoom(pageScale-.15)),scale,action('','plus','Zoom in',()=>zoom(pageScale+.15)));
 preview.append(book);left.append(bar,notice,editorHost);right.append(previewBar,issue,preview);
 const divider=el('div','texDivider');
 divider.tabIndex=0;
 for(const [name,value] of Object.entries({role:'separator','aria-label':'Resize LaTeX and Notebook panes',
   'aria-valuemin':'25','aria-valuemax':'75','aria-valuenow':'50'}))divider.setAttribute(name,value);
 pane.setAttribute('aria-label','LaTeX and Notebook');
 pane.replaceChildren(left,divider,right);
 const stacked=()=>getComputedStyle(pane).flexDirection==='column';
 function split(value){
   const n=Math.max(25,Math.min(75,Math.round(value)));
   pane.style.setProperty('--texSplit',n+'%');divider.setAttribute('aria-valuenow',n)
 }
 divider.onpointerdown=e=>{if(e.button===0){e.preventDefault();divider.setPointerCapture(e.pointerId)}};
 divider.onpointermove=e=>{
   if(!divider.hasPointerCapture(e.pointerId))return;
   const b=pane.getBoundingClientRect();
   split(100*(stacked()?(e.clientY-b.top)/b.height:(e.clientX-b.left)/b.width))
 };
 divider.ondblclick=()=>split(50);
 divider.onkeydown=e=>{
   const step={ArrowLeft:-5,ArrowUp:-5,ArrowRight:5,ArrowDown:5,Home:-100,End:100,Enter:0}[e.key];
   if(step==null)return;
   e.preventDefault();split(step?Number(divider.getAttribute('aria-valuenow'))+step:50)
 };
 function zoom(n){
   pageScale=Math.max(.55,Math.min(2.5,n));
   scale.querySelector('span').textContent=Math.abs(pageScale-1)<.001?'Fit':Math.round(pageScale*100)+'%';
   layout()
 }
 function layout(){
   divider.setAttribute('aria-orientation',stacked()?'horizontal':'vertical');
   const w=Math.max(150,preview.clientWidth-32)*pageScale;
   for(const page of pages){
     const factor=w/parseFloat(page.element.style.width);
     page.host.style.width=w+'px';page.host.style.height=parseFloat(page.element.style.height)*factor+'px';
     page.element.style.transform='scale('+factor+')'
   }
 }
 function position(){
   const state=code.state,at=state.selection.main.head,row=state.doc.lineAt(at);
   $('#location').textContent='Line '+row.number+'  ·  Col '+(at-row.from+1);
   $('#undo').disabled=!undoDepth(state);$('#redo').disabled=!redoDepth(state)
 }
 function remember(){
   const text=code.state.doc.toString();
   if(text===seed)delete owner.displays.latexDraft;
   else owner.displays.latexDraft={text,base:origin};
   notice.hidden=origin===base;
   later()
 }
 function state(){
   const doc=code.state.doc,dirty=doc!==shown;
   status.textContent=busy?'Rendering…':doc===failed?'Check source':dirty?'Out of date':pages.length+' page'+(pages.length===1?'':'s');
   status.dataset.state=busy?'busy':doc===failed?'error':dirty?'dirty':'ready';
   preview.setAttribute('aria-busy',String(busy))
 }
 function problem(text,line,warn=false){
   issue.classList.toggle('warning',warn);issue.textContent=text;issue.hidden=!text;
   if(line&&line<=code.state.doc.lines)issue.append(button('Go to line '+line,null,()=>{
     code.dispatch({selection:{anchor:code.state.doc.line(Math.min(line,code.state.doc.lines)).from},scrollIntoView:true});code.focus()
   }))
 }
 let start=initial.indexOf('\\begin{document}');
 start=draft||start<0?0:start+'\\begin{document}'.length;
 if(start&&initial.slice(start,start+2)==='\n\n')start+=2;
 const code=new EditorView({parent:editorHost,doc:initial,selection:{anchor:start},extensions:[
   EditorView.contentAttributes.of({'aria-label':'LaTeX source',spellcheck:'false',autocorrect:'off',autocapitalize:'off',translate:'no'}),
   EditorView.lineWrapping,history(),latexHighlight(),highlightSelectionMatches(),
   EditorState.transactionFilter.of(tr=>{
     if(tr.docChanged&&tr.newDoc.length>4000000&&tr.newDoc.length>tr.startState.doc.length){
       blink('This change would exceed the four million character TeX draft limit.');return []
     }
     return tr
   }),
   keymap.of([{key:'Mod-Enter',run:()=>{render();return true}},
     {key:'Tab',run:v=>{v.dispatch(v.state.replaceSelection('  '));return true}},
     ...defaultKeymap,...historyKeymap,...searchKeymap]),
   EditorView.updateListener.of(u=>{
     if(!here())return;
     if(u.docChanged){remember();state();problem('')}
     if(u.docChanged||u.selectionSet)position()
   })
 ]});
 async function render(){
   const id=++generation,doc=code.state.doc,current=()=>here()&&id===generation;
   busy=true;refresh.disabled=true;state();
   let last=performance.now();
   async function tick(){
     if(!current())throw Error('Cancelled');
     if(performance.now()-last>12){await new Promise(resolve=>setTimeout(resolve,0));last=performance.now()}
   }
   try{
     await new Promise(resolve=>setTimeout(resolve,0));
     if(!current())return;
     const model=latexPreview(doc.toString());
     const output=await notebookPaper(model,tick);
     if(!current())return;
     const next=output.filter(p=>(model.makeTitle||p.kind!=='cover')&&(model.tableOfContents||p.kind!=='contents'));
     const fragment=document.createDocumentFragment();
     for(const [i,page] of next.entries()){
       const host=page.host=el('div','nbPageHost');
       host.setAttribute('aria-label','Page '+(i+1));host.append(page.element);fragment.append(host)
     }
     if(!next.length)fragment.append(el('div','texBlank','Write between \\begin{document} and \\end{document}, then press Refresh.'));
     const scroll=preview.scrollTop,first=shown==null;
     pages=next;shown=doc;failed=null;book.replaceChildren(fragment);layout();
     const main=first&&pages.find(p=>p.kind!=='cover'&&p.kind!=='contents');
     preview.scrollTop=main?Math.max(0,main.host.offsetTop-16):scroll;
     const skipped=model.unsupported;
     problem(seedError||(!skipped.length?'':'Simplified preview for '+skipped.slice(0,3).join(', ')+'. Use Full LaTeX for exact typesetting.'),null,true);
     seedError=''
   }catch(error){
     if(!current())return;
     failed=doc;problem(error.message||'Could not render the notebook.',error.line)
   }finally{
     if(current()){busy=false;refresh.disabled=false;state()}
   }
 }
 const observer=new ResizeObserver(layout);
 observer.observe(preview);
 function flush(){
   const o=code.observer;
   if(o?.forceFlush)o.forceFlush();else o?.flush?.()
 }
 latexView={code,position,flush,text(){flush();return code.state.doc.toString()},
   download(){download(filename()+'.tex',this.text(),'application/x-tex;charset=utf-8')},
   dispose(){
     generation++;observer.disconnect();code.destroy();pane.style.removeProperty('--texSplit');
     shortcut.replaceChildren(...hints)
   }
 };
 if(origin!==base){
   notice.hidden=false;notice.textContent='The notebook has changed. Your TeX edits are preserved.';
   notice.append(button('Reload from notebook',null,()=>reset.click()))
 }
 position();render();
 if(!dialog.open&&!output.open)code.focus()
}

