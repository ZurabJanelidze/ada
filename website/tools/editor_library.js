// Only fixed interface labels pass through this function. Document text,
// source displays, mathematical expressions and copied text stay untouched.
function libraryLabel(node){
 const text=node.textContent;
 if(text.includes('[ADA]')){
   const [before,after]=text.split('[ADA]');
   node.replaceChildren(before,document.querySelector('#expression .wordmark').cloneNode(true),after)
 }
 return node
}

const offlineLibrary=location.protocol==='file:';
const bundledEditions=JSON.parse($('#library-editions').textContent);
function validLibraryId(value){
 return typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(value)
}
function validPublication(p){
 return p&&validLibraryId(p.id)&&typeof p.title==='string'&&p.title.trim()&&
   (p.latestId==null||validLibraryId(p.latestId))&&
   /^v?[1-9]\d*$/i.test(String(p.version))&&typeof p.author==='string'&&
   (p.status==null||p.status==='published')&&(p.published==null||p.published===true)&&
   Array.isArray(p.parents)&&p.parents.every(validLibraryId)&&!p.parents.includes(p.id)&&
   (p.ancestors==null||Array.isArray(p.ancestors)&&p.ancestors.every(validLibraryId)&&!p.ancestors.includes(p.id))
}
async function libraryJSON(path,signal){
 const response=await fetch('/api/'+path,{credentials:'same-origin',cache:'no-store',
   redirect:'error',headers:{Accept:'application/json'},signal});
 if(response.status===401)throw Error('Sign in to the Lab to open your workspace.');
 if(!response.ok)throw Error('The Lab could not open this request. Please try again.');
 return response.json()
}
async function publishedEditions(signal,history=false){
 // A disconnected server, error page or failed request is never permission
 // to fall back to a browser draft, a file picker or an old bundled edition.
 const path=history?'publications?history=1':'publications';
 const data=offlineLibrary?Object.values(bundledEditions):(await libraryJSON(path,signal)).publications;
 if(!Array.isArray(data))throw Error('The list of publications is unavailable.');
 const seen=new Set();
 return data.filter(p=>validPublication(p)&&!seen.has(p.id)&&seen.add(p.id))
}
async function publishedEdition(id,signal){
 if(!validLibraryId(id))throw Error('Invalid publication link.');
 const entry=offlineLibrary?bundledEditions[id]:(await libraryJSON('publications/'+id,signal)).publication;
 if(!validPublication(entry)||entry.id!==id||typeof entry.raw!=='string'||!entry.raw.trim())
   throw Error('This edition is no longer available.');
 return entry
}
// Resolve badges from the exact public edition, never from an editable
// file's local flags or a more recent member of the same version history.
function appendEditionBadge(node,publication){
 // The open manuscript has its own live summary, which changes on edits.
 if(node.id==='docname')return;
 const mark=window.ADAStructure?.editionBadge(publication);
 if(mark)node.append(mark)
}
async function inheritedBadges(desk,items,catalogue){
 if(!catalogue)return;
 try{
   const editions=await catalogue;
   if(!desk.isConnected)return;
   const records=await inspectInheritance(items,editions);
   if(!desk.isConnected)return;
   desk.querySelectorAll('.inheritLine .grow strong').forEach((title,i)=>{
     const {p,problem}=records[i];
     if(problem)title.parentElement.append(el('div','importError',problem));
     else{
       title.append(' · '+editionLabel(p));
       if(items[i].boundAncestors)title.parentElement.append(el('small','muted','Uses this draft’s editions of shared prerequisites.'));
       appendEditionBadge(title,p)
     }
   })
 }catch{} // The saved copies must remain available offline.
}
// checkLineage puts each prerequisite before its users. Walking backwards
// lets every surviving branch protect its whole ancestry, even when an
// older file records just the direct parents of each theory.
function inheritedRemoval(list,item){
 const candidates=new Set([item.alias]),required=new Set(),removed=new Set();
 for(let i=list.length-1;i>=0;i--){
   const entry=list[i];
   const drop=entry.inherited&&candidates.has(entry.alias)&&!required.has(entry.alias);
   if(drop)removed.add(entry);
   const parents=drop?candidates:required;
   for(const alias of entry.parents||[])parents.add(alias)
 }
 return removed
}

function extractionOption(item,list,detail){
 if(kernelVersion!=='65'||list.at(-1)!==item||item.branch||item.python)return;
 const doc=editor.state.doc,rows=structure(doc).rows;
 const roots=rows.filter(r=>r.cmd==='theory'&&!r.depth&&!r.hidden);
 if(roots.length!==1||!roots[0].sectionTheory)return;
 const root=roots[0];
 const directive=rows.find(r=>r.cmd==='extract from theory');
 if(directive){
   if(directive.sectionCommand==='Extract from Theory '+item.alias)
     detail.append(el('small','muted','Used by extraction. Supply its local assumptions when citing a result.'));
   return
 }
 // A sole source and the new theory can both start at the empty root.
 // With a chain, the preceding edition must still be their shared parent.
 const parent=list.at(-2);
 if(rows.some(r=>r.cmd==='inherit')||
    (parent?!item.parents?.includes(parent.alias):item.parents?.length))return;
 const action=button('Use by extraction','layers',()=>{
   if(editor.state.doc!==doc||importList()!==list||!dialog.open)return;
   const from=root.line.to;
   closeDialog();
   editor.dispatch({changes:{from,insert:'\nExtract from Theory '+item.alias+'.'}});
   blink('Cite results with '+item.alias+'. Their local axioms now require evidence.')
 });
 action.title=(parent?'Keep '+parent.title+' as the parent. ':'Keep this theory independent. ')+
   'Cite '+item.title+' with its assumptions and parameters.';
 detail.append(action)
}

function openInherited(){
 if(!inheritedItems().length){pickParent();return}
 const owner=active,catalogue=offlineLibrary?null:publishedEditions(undefined,true);
 showDialog('Inherited theories',true);
 const intro=el('p','muted','Removing a theory also removes its prerequisites unless another theory in this draft needs them.');
 const foot=el('div','importFoot'),notice=el('span','grow muted');
 notice.setAttribute('role','status');
 const add=button('Inherit another theory…','file-plus',()=>{closeDialog();pickParent()});
 foot.append(add,notice,button('Done','',closeDialog,'primary'));
 let desk=el('div','inheritList');
 body.append(intro,desk,foot);
 function render(){
   const list=importList(),items=inheritedItems();
   const next=el('div','inheritList'),actions=[];
   for(const item of items){
     const line=el('div','inheritLine'),detail=el('div','grow');
     const parents=parentCopies(item).map(x=>x.title);
     detail.append(el('strong','',item.title),el('div','muted',[item.filename,
       parents.length?'Inherits '+parents.join(', '):'',item.cover?.author].filter(Boolean).join(' · ')));
     extractionOption(item,list,detail);
     const save=button('Download','download',()=>downloadParent(item));
     save.title='Download an editable copy with its dependencies';
     const update=button('Change edition','layers',()=>{closeDialog();pickParent(item.alias)});
     const removed=inheritedRemoval(list,item),index=actions.length;
     const remove=button('Remove','',()=>{
       if(!removed.size||active!==owner||importList()!==list||!dialog.open||!line.isConnected)return;
       const scroll=body.scrollTop;
       // Commit once, synchronously. changeImports also caches the new list.
       changeImports(list.filter(x=>!removed.has(x)));
       notice.textContent=removed.size===1?'Removed '+item.title+'.':'Removed '+removed.size+' theories.';
       const buttons=render();
       body.scrollTop=scroll;
       (buttons[index]||buttons.at(-1)||add).focus({preventScroll:true})
     });
     if(!removed.size){
       const users=list.filter(x=>x.parents?.includes(item.alias));
       update.disabled=remove.disabled=true;
       update.title=remove.title='Required by '+users.map(x=>x.title).join(', ')
     }else{
       actions.push(remove);
       const extra=[...removed].filter(x=>x!==item).map(x=>x.title);
       if(extra.length)detail.append(el('div','muted','Also removes '+extra.join(', ')));
       remove.setAttribute('aria-label','Remove '+[item.title,...extra].join(', '))
     }
     line.append(detail,save,update,remove);
     next.append(line)
   }
   if(!items.length)next.append(el('p','muted','This draft has no inherited theories.'));
   intro.hidden=!items.length;
   desk.replaceWith(next);desk=next;
   if(items.length)inheritedBadges(desk,items,catalogue);
   return actions
 }
 render()
}
function clearEditionBadge(){
 $('#docname .adaProofBadge')?.remove()
}
// These stamps come from the server for this exact revision. Preserve the
// editor's own attribution and keep every verdict and dependency separate.
function mergePublishedOrigins(stamps,strategies){
 if(!Array.isArray(stamps)||!stamps.length)return;
 const view=currentProofView();
 if(!view)return;
 const before=view.generated?.size||0,logs=view.strategies?.size||0;
 applyPublishedOrigins(view,stamps);
 if(strategies)for(const u of view.layout.units){
   const record=strategies[view.layout.meta[u.claim].stamp];
   if(!record||!view.generated?.has(u.index)||view.strategies?.has(u.index)||!validStrategy(record))continue;
   if(record.tree!==undefined&&!strategyTree(record.tree,record)?.length)continue;
   putStrategy(view,u.index,record)
 }
 if((view.generated?.size||0)===before&&(view.strategies?.size||0)===logs)return;
 setProofView(view);
 editor.dispatch({effects:proofVerdicts.of(savedVerdicts(view))});
 save()
}
function editionLabel(p){return 'v'+String(p.version).replace(/^v/i,'')}
// The Lab can correct a published attribution while keeping the checked
// snapshot byte-for-byte intact. Apply that credit only to the matching
// editor copy. Loading still validates each unit and its current verdict.
function restorePublishedOrigins(copy){
 const p=copy.proofs;
 if(typeof p?.generated!=='string'||!p.generated.includes('0')||
    p.originSeal!==proofFingerprint([p.seal,p.generated])||
    typeof p.codes!=='string'||p.codes!==p.generated.replace(/[01]/g,'c'))return;
 const generated=p.generated.replaceAll('0','1');
 // Existing per-unit arrays omit the corrected proof. Rebuild them on load.
 const {originKeys,originKeySeal,writtenKeys,writtenSeal,...record}=p;
 copy.proofs={...record,generated,originSeal:proofFingerprint([p.seal,generated])}
}
async function unpackEdition(p,signal,history,keepPins=false){
 const incoming=await decodeSource(p.raw);
 const first=incoming.source.split('\n').find(line=>line.trim()&&!isComment(line));
 if(!first||!/^\s*Theory(?=[:.\s(]|$)/i.test(first))throw Error('This publication has no theory heading.');
 // Preserve every pinned edition ID and alias, even when a newer numbered
 // edition exists. Only compatible updates to those same IDs are eligible.
 const ids=p.ancestors||p.parents;
 const imports=incoming.imports;
 if(ids.length!==imports.length||imports.some((x,i)=>!x.inherited||x.publicationId&&x.publicationId!==ids[i]))
   throw Error('The published dependency list does not match this edition.');
 if(p.adaGenerated===true)restorePublishedOrigins(incoming);
 const pinned=imports.map((item,i)=>({...item,publicationId:ids[i]}));
 return {...incoming,title:incoming.title||p.title,
   imports:keepPins?pinned:await refreshedInheritance(pinned,incoming.source,history,signal)}
}
function unavailableEdition(p,reload,latest,refresh,legacy){
 const ancestors=p.ancestors||p.parents;
 const current=active.adaPublication;
 const sameTheory=(a,b)=>a&&b&&(latest.get(a)||a)===(latest.get(b)||b);
 const items=inheritedItems(),changing=items.find(x=>x.alias===reload);
 if(reload&&!changing)return 'Citation changed';
 if(changing?.publicationId===p.id)return refresh===p.id?'':'Current edition';
 if(p.latestId&&p.latestId!==p.id&&!legacy?.has(p.id))return 'A newer edition is available';
 if(sameTheory(current,p.id))return 'Current theory';
 if(ancestors.some(id=>sameTheory(current,id)))return 'Depends on this theory';
 if(changing?.publicationId&&!sameTheory(changing.publicationId,p.id))return 'Different theory';
 if(changing&&items.some(x=>x.parents?.includes(reload)))return 'Required by another theory';
 for(const item of items){
   if(item===changing)continue;
   if(item.publicationId===p.id)return 'Already inherited';
   if(sameTheory(item.publicationId,p.id))return 'Another edition is inherited';
 }
 return ''
}

// Only shared publication histories may be aligned. The local copy and
// citation prefix win, regardless of the titles or order of version numbers.
function sharedEditions(p,items,latest){
 const ids=p.ancestors||p.parents;
 return ids.flatMap(id=>{
   const matches=items.filter(item=>item.inherited&&item.publicationId&&
     (latest.get(item.publicationId)||item.publicationId)===(latest.get(id)||id));
   return matches.map(item=>({id,item}))
 })
}
function bindPrerequisites(pack,shared){
 const chosen=new Map(shared.map(({id,item})=>[id,item]));
 if(chosen.size!==shared.length)throw Error('This draft uses several editions of one prerequisite. Review the inherited theories first.');
 const originals=new Map(pack.imports.map(dep=>[dep.alias,dep]));
 const aligned=new Map();
 function bind(item){
   const before=item.parents||[],parents=before.map(alias=>aligned.get(alias));
   if(parents.some(x=>!x))throw Error('A published prerequisite is missing.');
   const original=item.boundAncestors||before.map(alias=>originals.get(alias).publicationId);
   const copy={...item,parents:parents.map(dep=>dep.alias)};
   if(sameLineage(original,parents.map(dep=>dep.publicationId)))delete copy.boundAncestors;
   else copy.boundAncestors=original;
   for(const [i,alias] of before.entries()){
     const target=parents[i];
     if(target.alias!==alias||target.source!==originals.get(alias).source){
       // A literal physical address may now refer to a different statement.
       // Named rules are resolved afresh by the checker below.
       if(new RegExp('@'+alias+'\\.\\d','i').test(item.source))
         throw Error('A fixed line reference to '+alias+' in '+item.title+' needs the original edition.');
     }
   }
   return copy
 }
 for(const dep of pack.imports){
   const match=chosen.get(dep.publicationId);
   aligned.set(dep.alias,match||bind(dep))
 }
 const main=bind({...pack,parents:[...originals.keys()]});
 return {...main,imports:[...aligned.values()]}
}

// Build a candidate plan in a separate citation namespace. Restore the
// editor's maps synchronously, before yielding control to the checker.
function inheritancePlan(items){
 const previous=publicCitations,rowsBefore=new Map(importedSource);
 publicCitations=[];importedSource.clear();
 try{
   const importProofs=[];
   const imports=items.map(item=>{
     const info=importData(item),{rows,proofs,...data}=info;
     importProofs.push(proofs);
     importedSource.set(item.alias+'.',rows);
     addPublicCitations(item,info);
     return data
   });
   return {imports,importProofs}
 }finally{
   publicCitations=previous;importedSource.clear();
   for(const [key,rows] of rowsBefore)importedSource.set(key,rows)
 }
}
async function checkInheritance(items,signal,progress){
 const job={items,signal,selected:sources,version:kernelVersion,boolean:false,...inheritancePlan(items)};
 signal.throwIfAborted();
 await analyseImports(job,true,progress);
 signal.throwIfAborted();
 if(sources!==job.selected)throw Error('The proof kernel changed. Check inheritance again.');
 if(job.failure)throw Error(job.failure.importError);
 return job
}

function inheritedEdition(p,pack,reload,existing=importList()){
 const list=existing.slice();
 const current=editor.state.doc.toString().trim();
 const previous=reload?list.find(x=>x.alias===reload&&x.inherited):null;
 if(reload&&!previous)throw Error('This citation has changed. Open it again.');
 if(previous&&list.some(x=>x.parents?.includes(reload)))throw Error('Another inherited theory requires this edition.');
 for(const dep of pack.imports){
   if(dep.alias===reload||dep.publicationId===p.id)throw Error('This replacement would create a circular citation.');
   if(sameSource(dep.source.trim(),current))throw Error('This edition depends on the current theory.');
   const earlier=list.find(x=>x.alias===dep.alias);
   if(earlier){
     if(!earlier.inherited||!sameSource(earlier.source,dep.source)||earlier.branch!==dep.branch||
        earlier.publicationId&&earlier.publicationId!==dep.publicationId)
       throw Error('The edition of '+dep.title+' required here conflicts with an existing citation.');
     continue
   }
   if(list.some(x=>x.publicationId===dep.publicationId))
     throw Error(dep.title+' is already cited with a different prefix.');
   list.push(dep)
 }
 if(sameSource(pack.source.trim(),current))throw Error('A theory cannot inherit itself.');
 // An author can republish the same text under a new publication ID. A
 // deliberate change of edition should update that citation in place.
 const position=previous?list.indexOf(previous):list.length;
 if(previous)list.splice(position,1);
 if(list.some(x=>x.publicationId===p.id||sameSource(x.source.trim(),pack.source.trim())))throw Error('This theory is already loaded.');
 const item={title:p.title,source:pack.source,filename:p.file||p.title+'_'+editionLabel(p)+'.ada',
   publicationId:p.id,inherited:true,parents:pack.imports.map(x=>x.alias)};
 if(pack.boundAncestors)item.boundAncestors=pack.boundAncestors;
 item.alias=previous?.alias||aliasFor(sourceName(item),list);
 if(pack.cover)item.cover=pack.cover;
 if(pack.boolean)item.useBoolean=true;
 if(hasDisplays(pack.displays))item.displays=pack.displays;
 if(pack.proofs?.replayLines)item.replayLines=pack.proofs.replayLines;
 // Keep the original order when every prerequisite is already in place.
 const lastParent=list.reduce((end,x,i)=>item.parents.includes(x.alias)?i+1:end,0);
 list.splice(Math.max(position,lastParent),0,item);
 return checkLineage(list)
}

// Both File → Inherit theory and the inherited-citation manager come here.
// The list holds publication metadata only. Resolve a fresh authoritative
// edition on confirmation, and commit no changes until the full chain loads.
async function pickParent(reload=''){
 const owner=active;
 const items=inheritedItems(),previous=items.find(x=>x.alias===reload),pin=previous?.publicationId;
 const unlinked=previous&&!pin;
 showDialog(reload?'Change published edition':'Inherit theory');
 const intro=el('p','muted editionIntro',unlinked?
   'The saved copy of “'+previous.title+'” has no publication ID. Choose its replacement carefully. The prefix '+previous.alias+' will stay the same. Recheck the proofs before publishing.':
   reload?
   'You can keep the current edition even when a newer one is available. Changing edition preserves the citation prefix.':
   'Choose a theory from Mathematical Theory Lab [ADA]. When a shared prerequisite differs, you can check the new theory with the edition already in your draft.');
 libraryLabel(intro);
 const search=el('input','editionSearch');
 search.type='search';search.placeholder='Search by title, author or version';
 search.setAttribute('aria-label','Search published theories');
 const list=el('div','editionList');
 list.setAttribute('role','radiogroup');list.setAttribute('aria-label','Published theories');
 const state=el('div','muted','Loading published theories…');state.setAttribute('role','status');
 const warning=el('p','editionAlert');warning.setAttribute('role','alert');
 const foot=el('div','importFoot editionFoot');
 const submit=button(reload?'Change edition':'Inherit',null,inherit,'primary');
 submit.disabled=true;
 foot.append(button('Cancel',null,closeDialog),submit);
 body.append(intro,search,list,state,warning,foot);
 search.focus();
 const aborter=new AbortController();
 dialog.addEventListener('close',()=>{if(!dialog.open||!list.isConnected)aborter.abort()},{once:true});
 const present=()=>dialog.open&&list.isConnected&&owner===active&&!aborter.signal.aborted;
 let editions=[],chosen=null,busy=false,refresh,fullCatalogue;
 const invalid=new Map(),latest=new Map(),legacy=new Set(),byId=new Map();
 const labelFor=id=>{
   const p=byId.get(id);
   return p?p.title+' '+editionLabel(p):id
 };
 const differences=p=>sharedEditions(p,items,latest).filter(({id,item})=>item.publicationId!==id);
 function render(){
   chosen=null;submit.disabled=true;submit.textContent=reload?'Change edition':'Inherit';
   list.replaceChildren();
   const query=search.value.trim().toLocaleLowerCase();
   for(const p of editions){
     const version=editionLabel(p);
     if(![p.title,p.author,version].join(' ').toLocaleLowerCase().includes(query))continue;
     const reason=invalid.get(p.id)||unavailableEdition(p,reload,latest,refresh,legacy);
     const changes=reason?[]:differences(p);
     const note=changes.length?'Check with '+changes.map(({item})=>labelFor(item.publicationId)).join(', '):'';
     const row=el('div','editionChoice'),label=el('label');
     const radio=el('input');
     radio.type='radio';radio.name='libraryEdition';radio.value=p.id;
     radio.disabled=!!reason||busy;
     radio.onchange=()=>{
       if(!radio.checked||radio.disabled)return;
       chosen=p;submit.disabled=false;warning.textContent='';
       submit.textContent=changes.length?'Check and inherit':reload?'Change edition':'Inherit';
       state.textContent=changes.length?'Keep '+changes.map(({id,item})=>
         labelFor(item.publicationId)+' in place of '+labelFor(id)).join(', ')+'. Only inherit if the proofs check.':''
     };
     const text=el('span','editionText');
     text.append(el('strong','',p.title),el('small','',[p.author,reason||note].filter(Boolean).join(' · ')));
     label.append(radio,text,el('span','editionVersion',version));
     row.append(label);appendEditionBadge(row,p);list.append(row)
   }
   state.textContent=list.childElementCount?'':'No publications match this search.'
 }
 async function inherit(){
   const p=chosen;
   if(!p||busy||!present()||unavailableEdition(p,reload,latest,refresh,legacy))return;
   busy=true;search.disabled=true;submit.disabled=true;
   for(const input of list.querySelectorAll('input'))input.disabled=true;
   const rev=revision,saved=owner.imports,before=importList(),doc=editor.state.doc;
   const changes=differences(p),selected=sources;
   const guard=()=>{
     if(changes.length&&selected!==sources)throw Error('The proof kernel changed. Check inheritance again.');
     if(revision!==rev||editor.state.doc!==doc||saved!==owner.imports)
       throw Error('The draft changed. Reopen the list to try again.');
     if(changes.length&&(running||queued))throw Error('Finish the running proof before changing inherited editions.')
   };
   state.textContent='Opening '+p.title+' '+editionLabel(p)+'…';
   try{
     if(refresh===p.id){
       if(!await refreshActiveInheritance(aborter.signal))
         throw Error('Could not refresh this edition. Your saved copy is unchanged.');
       if(present()){closeDialog();blink('Refreshed inherited editions.')}
       return
     }
     const entry=await publishedEdition(p.id,aborter.signal);
     if(!present())return;
     if(entry.title!==p.title||entry.version!==p.version||unavailableEdition(entry,reload,latest,null,legacy))
       throw Error('The publication changed. Reopen the list.');
     if(!sameLineage(entry.ancestors||entry.parents,p.ancestors||p.parents))
       throw Error('The published prerequisites changed. Reopen the list.');
     let pack=await unpackEdition(entry,aborter.signal,fullCatalogue,!!changes.length);
     if(!present())return;
     const existing=changes.length?before:await refreshedInheritance(before,doc.toString(),fullCatalogue,aborter.signal);
     if(!present())return;
     guard();
     if(changes.length)pack=bindPrerequisites(pack,sharedEditions(entry,existing,latest));
     const items=inheritedEdition(entry,pack,reload,existing);
     if(changes.length){
       const message='Checking '+p.title+' with '+changes.map(({item})=>labelFor(item.publicationId)).join(', ');
       state.textContent=message+'…';
       // A selected edition can itself have acquired more prerequisites.
       // Check its full branch in draft order, excluding unrelated imports.
       const root=items.find(x=>x.publicationId===entry.id);
       const required=new Set([root.alias]);
       for(let i=items.length-1;i>=0;i--)if(required.has(items[i].alias))
         for(const alias of items[i].parents||[])required.add(alias);
       const branch=items.filter(item=>required.has(item.alias));
       const records=await inspectInheritance(branch,fullCatalogue);
       const invalid=records.find(r=>r.problem);
       if(invalid)throw Error(invalid.item.title+' — '+invalid.problem);
       if(!present())return;
       rememberPublishedImports(branch,fullCatalogue);
       const checked=await checkInheritance(branch,aborter.signal,(n,total)=>{
         state.textContent=message+' · '+n+' of '+total+' proofs checked'
       });
       if(branch.length===items.length)proposedAnalyses.set(items,checked);
       if(!present())return;
       guard()
     }
     await cacheImports(items);
     if(!present())return;
     guard();
     closeDialog();changeImports(items,pack.boolean);
     blink((reload?'Updated ':'Inherited ')+entry.title+' '+editionLabel(entry)+'.')
   }catch(error){
     if(!present())return;
     if(!changes.length)invalid.set(p.id,'Unavailable');
     warning.textContent=error.message+(changes.length?' No inherited theories were changed.':'');
     busy=false;search.disabled=false;render()
   }
 }
 try{
   // Resolve pinned IDs against the same catalogue snapshot, including
   // ancestors. Titles may change between editions or be shared by authors.
   const history=unlinked||!!owner.adaPublication||items.some(x=>x.publicationId);
   const catalogue=await publishedEditions(aborter.signal,history);
   if(!present())return;
   if(history)fullCatalogue=catalogue;
   // An unpinned snapshot may still match an older edition. Offer that
   // edition as well as the latest choices, leaving selection to the author.
   if(unlinked&&globalThis.crypto?.subtle){
     const hash=await inheritedDigest(previous.source,previous.displays);
     if(!present())return;
     for(const p of catalogue)if(inheritedVersions(p).includes(hash))legacy.add(p.id)
   }
   if(pin){
     const old=importList(),next=await refreshedInheritance(old,editor.state.doc.toString(),catalogue,aborter.signal);
     if(!present())return;
     if(next.find(x=>x.alias===reload)!==old.find(x=>x.alias===reload))refresh=pin
   }
   for(const p of catalogue){latest.set(p.id,p.latestId||p.id);byId.set(p.id,p)}
   editions=catalogue.filter(p=>pin?
     p.id===pin||p.id===latest.get(pin):p.id===latest.get(p.id)||legacy.has(p.id));
   if(!editions.length){
     state.textContent=reload?'This citation could not be linked to a published edition. Your saved copy is unchanged.':
       'There are no published theories to inherit yet.';
     const close=button('Close',null,closeDialog);
     foot.replaceChildren(close);
     body.replaceChildren(state,foot);
     close.focus();
     return
   }
   search.oninput=render;render()
 }catch{
   if(!present())return;
   state.textContent='';search.hidden=true;submit.hidden=true;
   warning.textContent='The catalogue is unavailable. Please check your connection and try again.';
   foot.append(button('Try again',null,()=>pickParent(reload),'primary'))
 }
}

// Reuse only the checker's display information. A published edition may
// predate the file header and have just a list of confirmed statements.
function libraryProofView(stats){
 const meta=structure(editor.state.doc).rows;
 const layout=localLayout(meta,checkingPlan({meta})),view=newProofView(layout);
 const byStamp=new Map(),confirmed=new Set(stats.stamps);
 for(const u of layout.units){
   const r=meta[u.claim];
   if(r.stamp)byStamp.set(r.stamp,u.index);
   if(!proofClaim(r))continue;
   view.states[u.index]=confirmed.has(r.stamp)?'confirmed':stats.verdicts?.[r.stamp]||'review'
 }
 for(const [stamp,parents] of Object.entries(stats.prerequisites||{})){
   if(!byStamp.has(stamp))continue;
   for(const parent of parents)if(byStamp.has(parent))
     view.children[byStamp.get(parent)].add(byStamp.get(stamp))
 }
 // Old reports did not contain dependency information. Treat successive
 // results as potentially linked until a new check gives exact edges.
 if(!stats.prerequisites)for(let i=1;i<layout.units.length;i++)view.children[i-1].add(i);
 return view
}

// Published covers can change independently of an author's working copy.
// Load only on demand and require an explicit action to copy any field.
async function offerPublishedCover(owner,fields,controls,preview){
 const id=owner.workspaceId;
 if(offlineLibrary||!validLibraryId(id))return;
 try{
   const {publication:p}=await libraryJSON('drafts/'+id+'/cover');
   if(!p||!validLibraryId(p.id)||active!==owner||!fields.isConnected)return;
   const note=el('div','publishedCoverLinks');
   const link=el('a','','Edit the published '+p.version+' cover without changing version ↗');
   link.href='../publication.html?id='+encodeURIComponent(p.id)+'&editCover=1';
   link.target='_blank';link.rel='noopener';
   const edition=el('span');edition.append(link);appendEditionBadge(edition,p);note.append(edition);
   const input=controls.acknowledgements;
   if(p.cover?.acknowledgements&&!input.value.trim()){
     const copy=button('Copy '+p.version+' acknowledgements into this draft','',()=>{
       if(input.value.trim())return;
       input.value=p.cover.acknowledgements;preview();copy.remove();input.focus()
     });
     copy.type='button';
     input.addEventListener('input',()=>{copy.disabled=!!input.value.trim()});
     note.append(copy)
   }
   fields.append(note)
 }catch{ /* Local cover editing remains available offline. */ }
}

// A saved draft has its own URL and private tab storage, even when the
// author started from a public edition or chose Save a separate copy.
function linkWorkspaceDraft(id){
 if(!scopedDraft||workspaceKey!==id){
   scopedDraft=true;workspaceKey=id;
   storeKey='ada-proof-editor-v1-workspace:'+id;
   historyKey=storeKey+'-revisions';
   sessionDraftKey=storeKey+'-active';
   checkpointKey=storeKey+'-pending-source';
   baseDraft=null;draftTouched=false
 }
 const url=new URL(location.href);
 for(const key of ['publication','theory','item','new'])url.searchParams.delete(key);
 url.searchParams.set('draft',id);
 linkLocalDraft('draft:'+id,url)
}

// Only use a live reading for the exact source and imports being saved.
// A proof log, title or cover may have changed since the scan.
window.adaStructureForFile=raw=>{
 const data=window.adaCurrentStructure?.();
 if(!data||!raw.endsWith(data.source))return;
 const prefix=raw.slice(0,raw.length-data.source.length);
 const current=theoryFile({...portable(active),source:data.source,cover:null,proofs:null});
 if(workspaceHeader(prefix)!==workspaceHeader(current.slice(0,current.length-data.source.length)))return;
 // Recorded deductions can change without a change to the displayed text.
 const log=prefix.match(/^\/\/ @proofs v1 (.*)$/m);
 const steps=log?JSON.parse(log[1])?.replayLines:null;
 if(JSON.stringify(steps??{})!==liveStructure()?.replay)return;
 const {structure,saturationBadge,saturationVersion,saturationKernel,adaGenerated}=data;
 const structureLines=data.structureLines.map(line=>{
   if(!line)return null;
   const {stepBadges,...stored}=line;
   return stored
 });
 return {structure,structureLines,saturationBadge,saturationVersion,saturationKernel,adaGenerated}
};

// Fill only explicit requests inside a written proof. Candidates do not
// establish a result. The independent publication worker replays each
// operation under its own assumptions with search switched off.
async function preparePublicationSteps(plan,signal,report,contexts){
 const {lines,numbers,claims,imports}=plan;
 const positions=claims.flatMap(c=>c.paragraph?.checks||[])
   .filter(k=>/^(?:Prove|Compute|Similarly)\b/i.test(lines[k]));
 if(!positions.length)return;
 // Submitted operations remain candidates until matched to an authenticated
 // proof or checked with search disabled. Preserve partial abbreviations too.
 const candidates={},base=currentBase(),prior=base?.layout.plan;
 const matching=prior&&prior.lines.length===lines.length&&
   lines.every((line,k)=>line===prior.lines[k]&&numbers[k]===prior.numbers[k]);
 for(const k of positions){
   const n=numbers[k],row=matching&&base.raw.rows[k];
   const steps=plan.replayLines?.[n]||(verifiedResult(row)&&(row.publicationSteps||row.checkedSteps));
   if(steps?.length)candidates[n]=steps
 }
 if(positions.every(k=>candidates[numbers[k]]))return candidates;
 // A missing recipe in one paragraph must not repeat every completed
 // derivation in the search worker. Use the same matching rules as publication.
 let matched;
 try{matched=await publicationMatches({...plan,replayLines:candidates},kernelVersion,signal,true)}
 catch{signal.throwIfAborted()}
 const confirmations=matched?.confirmations||[];
 for(const [,receipt] of confirmations)for(const [j,[n,line]] of receipt.commands.entries()){
   if(!/^(?:Prove|Compute|Similarly)\b/i.test(line))continue;
   const row=receipt.rows[j],steps=row.publicationSteps||row.checkedSteps;
   if(steps?.length)candidates[n]=steps;
   else if(/^Prove !choose /i.test(line))candidates[n]=[['choice']]
 }
 if(positions.every(k=>candidates[numbers[k]]))return candidates;
 const seconds=store.proofSeconds;
 if(!seconds)throw Error('This proof contains abbreviated steps. Set Proof search time above zero so ADA can fill them before checking.');
 const searchLines=[...new Set(positions.map(k=>/^Compute !rest /i.test(lines[k])?
   String(numbers[k]).split('.0.')[0]:numbers[k]))];
 const groups=new Map(plan.units.map(g=>[g.stamp,g.at]));
 const proofGroups=matched?.remaining||claims.map(({stamp,at,paragraph:p})=>[groups.get(stamp)||[at],!p||p.closed&&!p.unfinished]);
 report('Filling abbreviated proof steps before verification…');
 contexts??=await checkedPublicationContexts(plan,signal,kernelVersion);
 const scope=publicationInputs(plan,contexts);
 signal.throwIfAborted();
 return new Promise((resolve,reject)=>{
   const task=workerEngine();
   function finish(error,result){
     task.terminate();
     signal.removeEventListener('abort',cancel);
     if(error)reject(error);else resolve(result)
   }
   const cancel=()=>finish(signal.reason);
   signal.addEventListener('abort',cancel,{once:true});
   task.onerror=task.onmessageerror=()=>finish(Error('Could not prepare abbreviated proof steps. Try Recheck all before publishing.'));
   task.onmessage=({data:m})=>{
     if(signal.aborted)return;
     if(m.kind==='ready'){
       task.postMessage({id:'publication-steps',strictInsertion:true,lines,numbers,boolean:false,seconds,confirmations,
         searchEngine:selectedSearchEngine(),...searchFilters(),searchLines,proofGroups,
         replayLines:candidates,...scope});
       return
     }
     if(m.kind==='proof-progress'){
       report('Filling abbreviated steps before verification · '+(m.checked+confirmations.length)+' of '+claims.length+' proofs processed');
       return
     }
     if(m.kind==='failed'||m.importError)return finish(Error(m.importError||m.message));
     if(m.kind!=='result')return;
     const replayLines={};
     for(const k of positions){
       const row=m.rows?.[k];
       if(!verifiedResult(row))continue;
       if(row.publicationSteps?.length||row.checkedSteps?.length)replayLines[numbers[k]]=row.publicationSteps||row.checkedSteps;
       else if(/^Prove !choose /i.test(lines[k]))replayLines[numbers[k]]=[['choice']]
     }
     finish(null,replayLines)
   };
   task.postMessage({packed,sources})
 })
}

// Keep publication review tied to its original snapshot. A private save
// reads the same document again after authentication and title selection.
function workspaceAPI(resolvedParents){
 flushDraft();
 const owner=active,kernel=kernelVersion;
 function getPublicationKernel(){
   if(active!==owner||kernelVersion!==kernel||publicationKernel!==kernel)
     throw Error('The open document or proof kernel changed. Review the draft again.');
   return kernel
 }
 const snapshot=fileCopy(owner),title=owner.title.trim();
 const uploads=proofUploads.get(owner),initialProof=uploads?.pending;
 let submitted,includedProof;
 // The reader binds by position. An old file can mix pinned and unpinned
 // citations, so dropping an empty slot would redirect a later citation.
 const parents=resolvedParents??snapshot.imports.map(item=>item.publicationId||null);
 function liveCopy(){
   if(active!==owner)throw Error('The open document changed. Return to the intended draft and save again.');
   flushDraft();
   return fileCopy(owner)
 }
 return {
   createProofProgress,getPublicationKernel,preparePublicationSteps,
   captureCertificates(raw){return workspaceCertificateSave(owner,raw,true)},
   checkConfirmedPublication(model,options){
     if(options.kernel!==getPublicationKernel())throw Error('The proof kernel changed during publication.');
     return checkConfirmedPublication(model,options)
   },
   getPublicationContexts(plan,signal,version){
     if(version!==getPublicationKernel())throw Error('The proof kernel changed during publication.');
     return checkedPublicationContexts(plan,signal,version)
   },
   getSource(name=title,live=false){
     const copy=live?liveCopy():snapshot;
     includedProof=live?uploads?.pending:initialProof;
     submitted={...copy,title:name,cover:copy.cover||(name!==copy.title.trim()?{}:null)};
     return theoryFile(submitted)
   },
   latestProofQueued(){
     const item=uploads?.pending;
     return !!item&&active===owner&&item.id===owner.workspaceId&&item.title===owner.title.trim()&&
       item.raw===theoryFile(liveCopy())
   },
   hasNewerChanges(){
     if(active!==owner)return false;
     const current=liveCopy();
     return !sameDraft(current,submitted)||JSON.stringify(current.proofs)!==JSON.stringify(submitted.proofs)
   },
   recordProofs(raw,stats,maxSourceBytes){
     if(active!==owner||!submitted||!raw.endsWith(submitted.source))return null;
     flushDraft();
     if(!sameDraft(fileCopy(owner),submitted))return null;
     if(stats.kernel!==getPublicationKernel())
       throw Error('The proof report came from a different kernel. Check the draft again.');
     const view=libraryProofView(stats);
     setProofView(view);
     // Cancel any older, search-enabled pass before showing these results.
     restoreProofs();
     editor.dispatch({effects:[validate.of([]),verificationEffect.of(null)]});
     renderSourceProofs([]);save();
     const record=active.proofs;
     if(record&&stats.complete&&stats.replayLines){
       proofRecord.view.replayLines=record.replayLines=stats.replayLines;
       save()
     }
     if(supportsStandard(kernel) && liveStructure()?.replay!==JSON.stringify(record?.replayLines??{})){
       stopStructureWorker();
       editor.dispatch({effects:structureEffect.of(null)});
       scheduleStructure(0)
     }
     // Preserve the original bytes, including compression of inherited work.
     const prefix=raw.slice(0,raw.length-submitted.source.length).replace(/\/\/ @proofs v1 [^\n]*\n$/,'');
     // Bind the current log to the exact inherited snapshot just checked.
     // This optional seal never restores a proof verdict or grants credit.
     const file=data=>prefix+(data?'// @proofs v1 '+headerJSON(data)+'\n':'')+submitted.source;
     const marker='// @imports ';
     if(record?.originProofs && record.context===view.context && prefix.startsWith(marker)){
       const header=prefix.slice(marker.length,prefix.indexOf('\n'));
       const sealed=file({...record,importSeal:proofFingerprint(['ADA53.1/imports',header,record.seal])});
       if(maxSourceBytes===null||new TextEncoder().encode(sealed).length<=maxSourceBytes)return sealed
     }
     return file(record)
   },
   published(publication,id,revision){
     // Only decorate the exact snapshot that was checked. Keep the draft's
     // original publication link and all other private copies untouched.
     if(active!==owner||owner.workspaceId!==id||owner.workspaceRevision!==revision||
        !submitted||!sameDraft(fileCopy(owner),submitted))return;
     mergePublishedOrigins(publication.adaProofs,publication.adaStrategies);
     clearEditionBadge();
     appendEditionBadge($('#docname'),publication)
   },
   getTitle:()=>title,getAbstract:()=>snapshot.cover?.abstract||'',
   getWorkspaceFilename:()=>fileTargets.get(owner.id)?.handle?.name||owner.workspaceFilename||'',
   getCurrentTitle:()=>owner.title.trim(),
   searchRunning:()=>active===owner&&!!(activeSearchBatch()||running?.single||forceRequest?.single),
   hasAcknowledgements:()=>!!snapshot.cover?.acknowledgements?.trim(),
   editCover:()=>{if(active===owner)openCover()},
   getParents:()=>parents.slice(),
   getDraftTitle:()=>owner.workspaceTitle||title,
   setSavedDraft({id,revision:version,title:name}){
     if(active!==owner)return;
     if(owner.title.trim()===title&&name!==title){
       owner.title=name;owner.cover??=copyCover({});setTitle(name)
     }
     owner.workspaceId=id;owner.workspaceRevision=version;owner.workspaceTitle=name;
     linkWorkspaceDraft(id);
     uploads?.saved(includedProof);
     save()
   },
   getDraftId:()=>owner.workspaceId||null,
   getRevision:()=>owner.workspaceRevision||null,
   setRevision:n=>{if(active===owner){owner.workspaceRevision=n;save()}},
   getPublicationId:()=>owner.adaPublication||null,
   notify:message=>blink(message)
 }
}
function showInheritanceProblems(records,catalogue){
 showDialog('Check inherited theories');
 body.append(el('p','','The editor can check proofs using copies saved in this file. To publish, each copy must match a published edition and its prerequisites.'));
 const list=el('ul','');
 for(const {item,problem} of records)if(problem){
   const line=el('li','');
   line.append(el('strong','',item.title||item.alias),' — '+problem);
   list.append(line)
 }
 const foot=el('div','importFoot');
 foot.append(button('Close',null,closeDialog),el('span','grow'),
   button('Review inherited theories',null,()=>{closeDialog();openInherited()},'primary'));
 body.append(list,el('p','muted','Older published editions remain valid. Keep each theory with its own prerequisites.'));
 const repair=records.find(r=>r.repair)?.repair;
 if(repair){
   const {want,have}=repair,owner=active,rev=revision,items=importList();
   const note=el('p','muted','Replacing '+have.title+' '+editionLabel(have)+' changes this draft only. Check its proofs before publishing.');
   const restore=button('Use '+want.title+' '+editionLabel(want)+' in this draft',null,async()=>{
     restore.disabled=true;
     try{
       const next=await restorePrerequisite(records,catalogue,repair,AbortSignal.timeout(12000));
       await cacheImports(next);
       if(!dialog.open||!restore.isConnected)return;
       if(active!==owner||rev!==revision||items!==importList()||running||queued)
         throw Error('The draft changed or a proof is running. Review the draft again.');
       closeDialog();changeImports(next)
     }catch(error){note.textContent=error.message;restore.disabled=false}
   });
   body.append(note,restore)
 }
 body.append(foot)
}
async function workspaceAction(action){
 const service=window.ADACloud;
 if(offlineLibrary||typeof service?.[action]!=='function'){
   blink('Open Mathematical Theory Lab [ADA] online to use the workspace. You can still save a local .ada file.');
   return
 }
 if(!editor||$('#workspaceSave').disabled||publicationKernel)return;
 $('#workspaceSave').disabled=$('#workspacePublish').disabled=true;
 const owner=active;
 const uploads=service.autosaveProof&&proofUploadFor(owner);
 // Pin the reviewed kernel before fetching any inherited edition. This
 // reservation covers authentication, draft saves, verification and retries.
 if(action==='publish'){
   publicationKernel=kernelVersion;
   $('#proofKernel').disabled=true
 }
 try{
   // Reserve the next revision for this explicit action before taking
   // its snapshot. Never race a proof save or a publication review.
   if(uploads)await uploads.pause();
   if(owner!==active)return;
   let parents;
   if(action==='publish'&&importList().length){
     // Refresh and review against one public catalogue. A private draft
     // remains usable even when the catalogue is unavailable.
     const before=importList(),rev=revision;
     let catalogue;
     try{catalogue=await publishedEditions(AbortSignal.timeout(12000),true)}
     catch{throw Error('Could not check inherited editions with the Lab. You can still save your draft privately.')}
     if(active!==owner||rev!==revision||before!==importList())throw Error('The draft changed. Review it before publishing.');
     await refreshActiveInheritance(undefined,catalogue);
     const items=importList(),current=revision;
     const records=await inspectInheritance(items,catalogue);
     if(active!==owner||current!==revision||items!==importList())throw Error('The draft changed. Review it before publishing.');
     if(records.some(r=>r.problem)){showInheritanceProblems(records,catalogue);return}
     rememberPublishedImports(items,catalogue);
     parents=records.map(r=>r.p.id)
   }
   if(owner===active)await service[action](workspaceAPI(parents))
 }
 catch(error){
   if(action!=='publish')blink(error.message||'The workspace is temporarily unavailable.');
   else{
     showDialog('Publication review stopped');
     body.append(el('p','',error.message||'The Lab could not check this draft.'),
       button('Return to editor',null,closeDialog,'primary'))
   }
 }
 finally{
   if(action==='publish'){
     publicationKernel=null;
     $('#proofKernel').disabled=$('#searchEngine').disabled
   }
   $('#workspaceSave').disabled=$('#workspacePublish').disabled=false;
   if(uploads)uploads.resume()
 }
}
$('#workspaceSave').onclick=()=>workspaceAction('save');
$('#workspacePublish').onclick=()=>workspaceAction('publish');

// A click captures the current manuscript, including pending typing and
// inherited sources. The mapper receives no workspace ID or save handle.
function argumentMapperButton(){
 if(!/^https?:$/.test(location.protocol))return null;
 const action=button('Argument mapper ↗','dependence',()=>{
   const mapper=window.open('/arguments.html#editor','_blank');
   if(!mapper){blink('Allow the Lab to open a new tab for the argument mapper.');return}
   let packet;
   try{
     commitInput();
     const copy=fileCopy(active);
     packet={type:'ada-argument-source',text:theoryFile(copy),title:copy.title.trim(),
       publicationId:active.adaPublication||null}
   }catch{
     packet={type:'ada-argument-error',message:'Could not read the current manuscript. Finish editing the line and reopen the argument mapper.'}
   }
   // Only the tab opened by this click may request the snapshot, once.
   function release(){
     window.removeEventListener('message',ready);
     clearTimeout(timer)
   }
   function ready(event){
     if(event.source!==mapper||event.origin!==location.origin||event.data?.type!=='ada-argument-ready')return;
     release();
     mapper.postMessage(packet,location.origin)
   }
   const timer=setTimeout(release,60000);
   window.addEventListener('message',ready)
 });
 action.id='argumentMapper';
 action.title='Open a 3D map of this manuscript in a new tab';
 return action
}

function jumpToLibraryItem(stamp){
 if(!stamp)return;
 const row=structure(editor.state.doc).rows.find(r=>r.stamp===stamp);
 if(!row){blink('That entry is unavailable in this edition.');return}
 const effects=[];
 foldedRanges(editor.state).between(row.line.from,row.line.from,
   (from,to)=>effects.push(unfoldEffect.of({from,to})));
 if(effects.length)editor.dispatch({effects});
 jump(row.line.number,row.line.from)
}
function linkLocalDraft(route,url=location.href){
 // The editor's unqualified history is CodeMirror's undo extension.
 try{window.history.replaceState({...window.history.state,adaRoute:route,localId:active.id,workspaceKey},'',url)}catch{}
}
function applyStoredStructure(record,isDraft){
 if(!record)return;
 // Recompute from the selected kernel and exact proof records. Never
 // upgrade a legacy grade by interpreting its standard or free-slot flag.
 scheduleStructure(350);
 if(record.structure&&record.structure!=='?'&&record.structureLines&&
    !record.structureLines.some(r=>r?.value==='?'||r?.steps?.includes('?')))return;
 // A tab could have closed before the previous scan finished.
 if(isDraft)window.ADACloud?.rememberStructure?.({draft:{id:record.id,revision:record.revision,raw:record.raw}})
}
// The manual sends only plain manuscript text to a newly scoped tab.
// Never decode file headers or adopt any existing workspace identity.
function manualExample(key){
 if(!/^[a-f0-9-]{36}$/.test(key)||!window.BroadcastChannel)return Promise.resolve(null);
 return new Promise(resolve=>{
   const channel=new BroadcastChannel('ada-manual-'+key);
   function done(value){clearTimeout(timer);channel.close();resolve(value)}
   const timer=setTimeout(()=>done(null),6000);
   channel.onmessage=({data})=>{
     if(typeof data?.source!=='string'||typeof data.title!=='string'||
        !data.source.trim()||/^\s*\/\/\s*@/m.test(data.source))return;
     channel.postMessage('received');
     done({title:data.title,source:data.source})
   };
   channel.postMessage('ready')
 })
}
async function startLibraryEditor(){
 const draft=libraryRoute.get('draft');
 const publication=libraryRoute.get('publication')??libraryRoute.get('theory')?.toLowerCase();
 const fresh=libraryRoute.get('new')==='1';
 if(draft===null&&publication===undefined&&!fresh){load(active,true);return}
 const route=draft!==null?'draft:'+draft:fresh?'new':'publication:'+publication;
 const sameTab=window.history.state?.adaRoute===route&&window.history.state.localId===active.id&&tabDraft===active.id;
 try{
   let incoming,report,edition,origins,strategies,structureEntry;
   if(draft!==null){
     if(offlineLibrary||!validLibraryId(draft))throw Error('Open your draft in the online workspace.');
     const {draft:entry,publishedOrigins,adaProofs,adaStrategies,publishedId}=await libraryJSON('drafts/'+draft);
     structureEntry=entry;origins=adaProofs;strategies=adaStrategies;
     if(publishedId)edition={id:publishedId,adaGenerated:publishedOrigins};
     if(entry?.id!==draft||typeof entry.raw!=='string'||typeof entry.title!=='string')
       throw Error('The requested draft is unavailable.');
     if(sameTab&&active.workspaceId===draft&&active.workspaceRevision===entry.revision){
       load(active,true);
       loadWorkspaceRecords(active,entry);
       const owner=active,stored=await decodeSource(entry.raw);
       if(active===owner&&editor.state.doc.toString()===stored.source){
         if(sameDraft({...active,title:stored.title},stored))applyStoredStructure(entry,true);
         mergePublishedOrigins(origins,strategies);
         if(edition)appendEditionBadge($('#docname'),edition)
       }
       await refreshActiveInheritance().catch(()=>{});return
     }
     const copy=await decodeSource(entry.raw);
     if(publishedOrigins===true)restorePublishedOrigins(copy);
     copy.imports=await refreshedInheritance(copy.imports,copy.source);
     incoming={...copy,title:entry.title,workspaceId:draft,workspaceRevision:entry.revision,
       workspaceTitle:entry.title}
   }else if(fresh){
     if(sameTab){load(active,true);return}
     const key=libraryRoute.get('example');
     if(key)incoming=await manualExample(key);
     if(!incoming){
       incoming={title:'Untitled theory',displays:newNotebookSettings(),source:'Theory (Untitled theory).\n'};
       if(key)blink('Reopen the example from the manual or open its saved .ada file.')
     }
   }else{
     if(sameTab&&active.adaPublication===publication){
       load(active,true);
       const owner=active;
       try{
         await refreshActiveInheritance();
         const published=await publishedEdition(publication),copy=await unpackEdition(published);
         if(active===owner&&editor.state.doc.toString()===copy.source&&sameDraft(active,copy)){
           if(!refreshedImports.has(copy.imports))applyStoredStructure(published,false);
           mergePublishedOrigins(published.adaProofs,published.adaStrategies);
           appendEditionBadge($('#docname'),published)
         }
       }catch{} // A local tab can still be restored offline.
       return
     }
     const entry=await publishedEdition(publication);
     structureEntry=entry;edition=entry;report=entry.proofStats;
     incoming={...await unpackEdition(entry),adaPublication:entry.id,
       adaEdition:entry.file||entry.id+'-'+entry.version}
   }
   // Persist a recovered local draft before replacing its view.
   if(rescued){
     load(active,true);
     if(!disk){blink('Save your recovered draft before opening this item.');return}
   }
   const existing=!fresh&&store.docs.find(d=>d.adaEdition===incoming.adaEdition&&
     d.workspaceId===incoming.workspaceId&&d.workspaceRevision===incoming.workspaceRevision&&sameDraft(d,incoming));
   if(existing)load({...existing,proofs:incoming.proofs||existing.proofs},true);
   else load(incoming);
   if(draft!==null)loadWorkspaceRecords(active,structureEntry);
   // Old editions omitted the kernel. v53 and v54 share replay rules.
   const publishedKernel=edition?.kernel??report?.kernel??'53';
   if(report&&!incoming.proofs&&!refreshedImports.has(incoming.imports)&&Array.isArray(report.stamps)&&
      kernelChoices.some(([id])=>id===publishedKernel)&&replayKernel(kernelVersion)===replayKernel(publishedKernel)){
     setProofView(libraryProofView(report));showProofView(proofRecord.view,true);save()
   }
   if(editor.state.doc.toString()===incoming.source){
     if(structureEntry&&!refreshedImports.has(incoming.imports))applyStoredStructure(structureEntry,draft!==null);
     mergePublishedOrigins(edition?.adaProofs||origins,edition?.adaStrategies||strategies);
     if(edition)appendEditionBadge($('#docname'),edition)
   }
   if(fresh&&libraryRoute.has('example')){
     // Persist the transferred text before the first edit. Refreshing this
     // tab must not require the original manual tab to still be open.
     save(true);
     const url=new URL(location.href);
     url.searchParams.delete('example');
     linkLocalDraft(route,url)
   }else linkLocalDraft(route);
   if(publication)jumpToLibraryItem(libraryRoute.get('item'))
 }catch(error){
   if(draft!==null){
     // Do not reveal a previously cached private draft on a failed login.
     const fail=el('section','workspaceFailure');
     fail.append(el('h2','','Could not open this draft'),el('p','',error.message));
     const back=el('a','','Open workspace');
     back.href='../workspace.html';
     fail.append(back,button('Try again',null,()=>location.reload(),'primary'));
     document.documentElement.removeAttribute('data-editor-loading');
     document.body.replaceChildren(fail);return
   }
   if(!editor)load(active,true);
   blink('Unable to open the published theory. '+error.message)
 }
}
const openingEditor=startLibraryEditor();
document.getElementById('editorSplash')?.track(openingEditor);
openingEditor.catch(error=>{
 // A startup error must not leave the editor hidden behind the portrait.
 document.getElementById('editorSplash')?.reveal();
 throw error
});
