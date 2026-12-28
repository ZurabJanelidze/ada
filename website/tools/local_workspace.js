// Use the same .ada decoder and inheritance checks for drafts and files.
function inheritLocalDraft(d){
 // readFolder replaces this same dialog. A delayed close would cancel its import.
 const file=new File([theoryFile(d)],sourceName(d),{type:'text/plain'});
 readFolder([file],true).catch(error=>blink(error.message))
}
function newLocalDocument(){
 load({});editor.focus();
 if(store.hints!==false)startCompletion(editor)
}
function localTools(){
 const saves=$('#editorHeader .documentActions');
 const drafts=button('Local drafts','history',openDrafts);
 drafts.id='localDrafts';drafts.title='Open a draft or an earlier version';
 drafts.setAttribute('aria-label','Local drafts');drafts.setAttribute('aria-haspopup','dialog');
 const open=button('Open .ada','folder-open',chooseTheoryFile);
 open.id='localOpen';open.title='Open a theory from this device';
 open.setAttribute('aria-label','Open .ada');
 const fresh=button('New','file-plus',newLocalDocument);
 fresh.id='localNew';fresh.title='Start a new document';
 fresh.setAttribute('aria-label','New document');
 saves.prepend(drafts,fresh,open);
 const mode=el('small','localMode','Local');
 mode.title='Drafts stay in this browser. Save .ada keeps a separate file.';
 $('#editorHeader .brand').append(mode);
 // Leave normal text drops to CodeMirror. A dropped file has no
 // attached writable handle, so Save will offer a new destination.
 const drop=e=>{
   if(!Array.from(e.dataTransfer?.types||[]).includes('Files'))return;
   e.stopPropagation();e.preventDefault();
   if(e.type==='dragover'){e.dataTransfer.dropEffect='copy';return}
   if(document.querySelector('dialog[open]')){blink('Close the dialog before opening a file.');return}
   const files=e.dataTransfer.files;
   if(files.length!==1||!/[.](ada|txt)$/i.test(files[0].name)){
     blink('Drop one .ada or text file to open it.');return
   }
   openTheoryFile(files[0])
 };
 document.addEventListener('dragover',drop,true);
 document.addEventListener('drop',drop,true);
 document.addEventListener('keydown',e=>{
   if((e.metaKey||e.ctrlKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='o'&&
      !document.querySelector('dialog[open]')){
     e.preventDefault();chooseTheoryFile()
   }
 });
}
queueMicrotask(localTools);

// Ordinary .ada files in a ZIP can be recovered with Finder and any editor.
// Reuse the Lab's archive records, with UTF-8 for authors' filenames.
async function downloadAllDrafts(list,action){
 const encoder=new TextEncoder();
 function check(ok){if(!ok)throw Error('The archive exceeds the ZIP format limits.')}
 /* ZIP_RECORDS */
 const used=new Set(),local=[],directory=[];
 let offset=0,length=0;
 action.disabled=true;
 const label=action.querySelector('span'),caption=label.textContent;
 try{
   check(list.length>0&&list.length<65535);
   const copies=list.map(fileCopy);
   for(const [index,d] of copies.entries()){
     label.textContent='Preparing '+(index+1)+' of '+list.length;
     const stem=sourceName(d).slice(0,-4).replace(/^[. ]+/,'').trim()||'Theory';
     let name=stem+'.ada',n=1;
     while(used.has(name.normalize().toLowerCase()))name=stem+' ('+(++n)+').ada';
     used.add(name.normalize().toLowerCase());
     await cacheImports(d.imports);
     const bytes=encoder.encode(fileWithAnalysis(d,theoryFile(d)));
     const entry=await compress({name:encoder.encode(name),bytes});
     const record=header(entry),central=header(entry,offset);
     local.push(record,entry.compressed);directory.push(central);
     offset+=record.length+entry.compressed.length;length+=central.length;
     check(offset+length+22<0xffffffff)
   }
   const file='ADA Drafts '+new Date().toISOString().slice(0,10)+'.zip';
   download(file,new Blob([...local,...directory,footer(copies.length,offset,length)]),'application/zip')
 }catch(error){
   const message=el('p','importError','Could not create the backup. Download individual .ada files. '+error.message);
   message.setAttribute('role','alert');action.parentElement?.after(message)
 }finally{label.textContent=caption;action.disabled=false}
}
