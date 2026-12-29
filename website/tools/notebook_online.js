// The public Notebook loads its own TeX installation on demand. Compilation
// and PDF drawing both run in the browser, independently of proof checking.
function nbOnlineTeX(){return /^https?:$/.test(location.protocol)}
const nbTexRoot=new URL('../assets/notebook-tex/',location.href);
const nbTeXFiles=new WeakMap();
class NbCompiler{
 stop(){
   clearTimeout(this.timer);this.worker?.terminate();this.worker=null;
   this.cancel?.();this.cancel=null
 }
 async run(tex,files,progress){
   if(!window.isSecureContext||!window.WebAssembly||!window.DecompressionStream)
     throw Error('Use a current browser over HTTPS to run LaTeX.');
   if(this.cancel||this.inputs!==files)this.stop();
   this.inputs=files;
   const worker=this.worker??=new Worker(new URL('compile.js?v=1',nbTexRoot),{type:'module',name:'Notebook LaTeX'});
   globalThis.adaLabWork?.track(worker,'tex');
   return new Promise((resolve,reject)=>{
     const finish=(error,result)=>{
       clearTimeout(this.timer);this.cancel=null;
       worker.onerror=worker.onmessage=worker.onmessageerror=null;
       if(error){this.stop();reject(error)}else resolve(result)
     };
     this.cancel=()=>reject(new DOMException('Stopped','AbortError'));
     const limit=(ms,message)=>{
       clearTimeout(this.timer);
       this.timer=setTimeout(()=>finish(Error(message)),ms)
     };
     worker.onerror=e=>finish(Error(e.message||'Could not load the LaTeX worker. Check the connection and try again.'));
     worker.onmessageerror=()=>finish(Error('Could not read the LaTeX result.'));
     worker.onmessage=({data})=>{
       if(data.state==='progress')progress(data.message);
       if(data.state==='compiling'){
         progress('Typesetting…');
         limit(60000,'LaTeX stopped after one minute. Check for a recursive macro or an unfinished command.')
       }
       if(data.state==='error')finish(Error(data.message));
       if(data.state==='ready')finish(null,data)
     };
     limit(180000,'LaTeX could not finish loading. Check the connection and try again.');
     try{worker.postMessage({tex,files:files||[]})}catch(error){finish(error)}
   })
 }
}
function nbFileControl(owner,changed){
 const field=el('input');field.type='file';field.multiple=true;field.hidden=true;
 const group=el('div','nbAttachments');
 const choose=button('Add files',null,()=>field.click());
 const clear=button('Clear',null,()=>{nbTeXFiles.delete(owner);refresh();changed()});
 function refresh(){
   const names=nbTeXFiles.get(owner)?.map(f=>f.name)||[];
   choose.querySelector('span').textContent=names.length?'Files ('+names.length+')':'Add files';
   choose.title=names.length?'Add or replace files · '+names.join(', '):'Add styles, images, fonts or bibliography files (32 MiB total). Files stay with this open draft in this tab.';
   clear.hidden=!names.length;clear.title='Remove all attached TeX files'
 }
 field.onchange=()=>{
   const files=new Map((nbTeXFiles.get(owner)||[]).map(f=>[f.name,f]));
   for(const file of field.files){
     if(file.name.length>200||file.name.toLowerCase()==='main.tex'||/[/\\\x00-\x1f]/.test(file.name)||
        !/\.(?:tex|sty|cls|clo|def|cfg|fd|ldf|bib|bst|bbl|tikz|otf|ttf|tfm|pfb|map|enc|png|jpe?g|pdf|csv|dat|txt)$/i.test(file.name)){
       field.value='';blink('Use TeX support files with simple filenames. The main document already uses main.tex.');return
     }
     files.set(file.name,file)
   }
   field.value='';
   if([...files.values()].reduce((s,f)=>s+f.size,0)>32*1024*1024){blink('Use at most 32 MiB of attached files.');return}
   nbTeXFiles.set(owner,[...files.values()]);refresh();changed()
 };
 group.append(choose,clear,field);group.refresh=refresh;refresh();
 return group
}

// Compile the reviewed, possibly amended source in Export → Full LaTeX.
function nbDialogCompiler(source,actions,save,note){
 const compiler=new NbCompiler(),owner=active,links=el('div','headingActions proofActions');
 const status=el('div','nbCompileMessage');status.id='nativeTexStatus';status.setAttribute('role','status');
 const view=el('a','','View PDF'),file=el('a','','Save PDF');
 view.id='nativeTexView';view.target='_blank';view.rel='noopener noreferrer';file.id='nativeTexFile';file.download=filename()+'.pdf';
 links.append(el('span','muted','PDF ready'),el('div','grow'),view,file);
 let url,version=0;
 const reset=()=>{
   version++;compiler.stop();links.remove();status.textContent='';
   if(url)URL.revokeObjectURL(url);url=null;
   run.querySelector('span').textContent='Compile PDF'
 };
 const run=button('Compile PDF',null,async()=>{
   if(compiler.cancel){reset();return}
   reset();
   const current=version;
   run.querySelector('span').textContent='Stop';
   status.textContent='Starting LaTeX…';
   try{
     const {pdf,warnings}=await compiler.run(source.value,nbTeXFiles.get(owner),msg=>status.textContent=msg);
     if(current!==version)return;
     url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));
     view.href=file.href=url;actions.before(links);status.textContent=warnings.join('\n')
   }catch(error){if(current===version)status.textContent=error.message}
   finally{if(current===version)run.querySelector('span').textContent='Compile PDF'}
 },'primary');
 run.id='compileNativeTex';
 note.textContent='Compile with XeLaTeX in this browser. The first run downloads the compiler and packages. Added files stay in this tab for this draft.';
 actions.firstChild.remove();actions.prepend(nbFileControl(owner,reset));
 save.classList.remove('primary');actions.append(run);actions.before(status);
 source.addEventListener('input',reset);
 dialog.addEventListener('close',reset,{once:true})
}

function nbLiveButton(){
 const b=button('Live PDF','file-text',()=>{
   if(!notebook)return;
   if(notebook.live)notebook.live.close();
   else notebook.live=new NbLivePreview(notebook,b)
 });
 b.id='nbLivePdf';b.title='Show the full LaTeX PDF beside the editable Notebook';b.setAttribute('aria-label','Live LaTeX PDF');
 b.setAttribute('aria-pressed','false');b.onmousedown=e=>e.preventDefault();
 return b
}

let nbPdfModule;
async function nbLoadPdf(){
 const base=new URL('pdfjs-6.5.438/',nbTexRoot);
 const library=await import(new URL('pdf.js',base).href);
 library.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.js',base).href;
 return library
}
class NbLivePreview{
 constructor(book,toggle){
   this.book=book;this.toggle=toggle;this.compiler=new NbCompiler();
   this.zoom=1;this.version=0;this.drawId=0;
   toggle.setAttribute('aria-pressed','true');
   const panel=this.panel=el('aside');panel.id='nbWebPreview';panel.setAttribute('aria-label','Live LaTeX PDF');
   const tools=el('div','nbPdfBar');
   const control=(label,title,fn)=>{
     const b=nbButton(label,title,fn);tools.append(b);return b
   };
   const update=control('Refresh','Recompile the full manuscript',()=>this.update(true));
   update.id='nbPdfRebuild';
   this.prev=control('‹','Previous PDF page',()=>this.go(this.page-1));
   this.number=el('span','nbPdfPage','– / –');tools.append(this.number);
   this.next=control('›','Next PDF page',()=>this.go(this.page+1));
   this.less=control('−','Zoom PDF out',()=>this.scale(-1));
   this.fit=control('Fit','Fit PDF to width',()=>this.scale(0));
   this.more=control('+','Zoom PDF in',()=>this.scale(1));
   tools.append(el('div','grow'));
   const save=this.save=el('a','','Save PDF');save.id='nbPdfSave';tools.append(save);
   control('×','Close PDF preview',()=>this.close()).id='nbPdfClose';
   this.area=el('div','nbPdfCanvas');this.area.tabIndex=0;
   this.area.addEventListener('keydown',e=>{
     if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
       e.preventDefault();this.go(this.page+(e.key==='ArrowRight'?1:-1))
     }
   });
   const foot=el('div','nbPdfFoot');
   this.status=el('span','nbPdfStatus');this.status.setAttribute('role','status');
   this.message=el('pre','nbCompileMessage');this.message.hidden=true;
   this.details=button('Log',null,()=>this.message.hidden=!this.message.hidden);
   this.stop=button('Stop',null,()=>{
     clearTimeout(this.timer);this.version++;this.compiler.stop();this.lastTex=null;
     this.loading?.destroy().catch(()=>{});this.loading=null;
     this.state('stopped','Stopped. Edit the page or refresh to compile again.')
   });
   const files=this.attachments=nbFileControl(book.owner,()=>this.update(true));
   foot.append(this.status,this.details,this.stop,files);
   panel.append(tools,this.area,this.message,foot);
   book.pane.after(panel);
   this.buttons();
   this.observer=new ResizeObserver(()=>{
     if(this.area.clientWidth===this.drawWidth)return;
     this.draw()
   });
   this.observer.observe(this.area);
   this.update(true)
 }
 close(){
   this.version++;this.drawId++;clearTimeout(this.timer);
   this.compiler.stop();this.observer.disconnect();this.renderTask?.cancel();
   this.loading?.destroy().catch(()=>{});this.viewer?.destroy().catch(()=>{});
   if(this.url)URL.revokeObjectURL(this.url);
   this.toggle.setAttribute('aria-pressed','false');
   this.panel.remove();this.book.live=null
 }
 state(mode,label,detail=''){
   this.panel.dataset.state=mode;
   this.status.textContent=label;this.status.title=label;
   this.stop.hidden=mode!=='busy';
   this.details.hidden=!detail;this.message.hidden=!detail||mode!=='error';
   this.message.textContent=detail;
   if(mode!=='ready')this.save.removeAttribute('href')
 }
 schedule(){
   if(this.book.owner!==active){this.close();return}
   clearTimeout(this.timer);
   if(this.document!==this.book.doc&&this.panel.dataset.state==='ready')this.state('pending','Updating…');
   this.timer=setTimeout(()=>this.update(),850)
 }
 async update(force=false){
   clearTimeout(this.timer);
   if(this.book.owner!==active){this.close();return}
   if(this.book.typingBatch){
     if(!force)return this.schedule();
     this.book.flushTyping()
   }
   const doc=this.book.doc,files=nbTeXFiles.get(active);
   if(files!==this.files)this.attachments.refresh();
   let tex;
   try{tex=nbNativeDocument()}
   catch(error){
     this.version++;this.compiler.stop();this.lastTex=null;
     this.state('error','Could not prepare LaTeX',error.message);return
   }
   this.document=doc;
   if(!force&&this.lastTex===tex&&this.files===files){
     this.queued=false;
     if(this.panel.dataset.state==='pending'&&this.url){
       this.save.href=this.url;this.state('ready','Up to date',this.warnings)
     }
     return
   }
   // Keep a single job running while the browser fetches the distribution.
   // Coalesce edits into one follow-up and never let an old result replace it.
   if(!force&&this.compiler.cancel&&this.files===files){
     this.queued=true;return
   }
   this.queued=false;
   this.lastTex=tex;this.files=files;
   const v=++this.version;
   const current=()=>v===this.version&&this.book.owner===active;
   this.loading?.destroy().catch(()=>{});this.loading=null;
   this.state('busy','Starting LaTeX…');
   try{
     const result=await this.compiler.run(tex,files,msg=>{if(current())this.state('busy',msg)});
     if(!current())return;
     if(this.queued||doc!==this.book.doc){this.lastTex=null;this.schedule();return}
     const blob=new Blob([result.pdf],{type:'application/pdf'});
     this.state('busy','Preparing PDF…');
     const module=await (nbPdfModule??=nbLoadPdf().catch(error=>{nbPdfModule=null;throw error}));
     if(!current())return;
     const task=this.loading=module.getDocument({data:result.pdf,isEvalSupported:false,useSystemFonts:false,
       useWorkerFetch:false,useWasm:false,disableAutoFetch:true,enableXfa:false});
     const pdf=await task.promise;
     if(!current())return; // A cancelled run already disposed its loading task.
     this.loading=null;
     if(doc!==this.book.doc){
       task.destroy().catch(()=>{});this.lastTex=null;this.schedule();return
     }
     // PDF.js owns the worker through the loading task, including after
     // resolution. Dispose only after the replacement has loaded.
     this.renderTask?.cancel();
     this.viewer?.destroy().catch(()=>{});
     this.viewer=task;this.pdf=pdf;
     if(this.url)URL.revokeObjectURL(this.url);
     this.save.download=filename()+'.pdf';this.save.href=this.url=URL.createObjectURL(blob);
     this.warnings=result.warnings.join('\n');
     this.state('ready','Up to date',this.warnings);
     this.go(this.page??(tex.includes('\\ADAmanuscript')?2:1),true)
   }catch(error){
     if(!current())return;
     if(this.queued||doc!==this.book.doc){this.lastTex=null;this.schedule();return}
     this.state('error',this.url?'Showing previous PDF':'LaTeX needs attention',error.message)
   }
 }
 buttons(){
   this.prev.disabled=!this.pdf||this.page<=1;
   this.next.disabled=!this.pdf||this.page>=this.pdf.numPages;
   this.less.disabled=this.zoom<=.5;this.more.disabled=this.zoom>=3;
   this.fit.querySelector('span').textContent=this.zoom===1?'Fit':Math.round(this.zoom*100)+'%'
 }
 scale(direction){
   this.zoom=direction?Math.max(.5,Math.min(3,this.zoom+direction*.25)):1;
   this.buttons();this.draw()
 }
 go(page,keep=false){
   if(!this.pdf)return;
   this.page=Math.max(1,Math.min(this.pdf.numPages,page));
   this.number.textContent=this.page+' / '+this.pdf.numPages;
   this.buttons();if(!keep)this.area.scrollTop=this.area.scrollLeft=0;
   this.draw()
 }
 async draw(){
   if(!this.pdf||!this.area.clientWidth)return;
   this.drawWidth=this.area.clientWidth;
   const id=++this.drawId;
   this.renderTask?.cancel();
   try{
     const page=await this.pdf.getPage(this.page);
     if(id!==this.drawId)return;
     const scale=Math.max(100,this.area.clientWidth-24)*this.zoom/page.getViewport({scale:1}).width;
     const box=page.getViewport({scale});
     const ratio=Math.min(2,Math.max(1,devicePixelRatio),4096/Math.max(box.width,box.height));
     const canvas=el('canvas');
     canvas.style.width=box.width+'px';canvas.style.height=box.height+'px';
     canvas.width=Math.ceil(box.width*ratio);canvas.height=Math.ceil(box.height*ratio);
     canvas.setAttribute('aria-label','Compiled PDF · page '+this.page);
     this.renderTask=page.render({canvas,canvasContext:canvas.getContext('2d'),viewport:page.getViewport({scale:scale*ratio})});
     await this.renderTask.promise;
     if(id===this.drawId)this.area.replaceChildren(canvas)
   }catch(error){
     if(id===this.drawId&&this.panel.isConnected){
       this.status.textContent='Save PDF to view this page';this.status.title=error.message
     }
   }
 }
}
