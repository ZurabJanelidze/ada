// One browser preference for the editor and its parallel workers. Documents
// cannot select a kernel or supply any part of the Python implementation.
const kernelPreference='ada-proof-editor-kernel';
const kernelChoices=[
 ['60','v60 · Simultaneous rewriting','ada.py v60 can rewrite several selections in one deduction. Introduction by equality remains a separate rule.'],
 ['59','v59 · Inferences as arguments','ada.py v59 treats inferences as arguments. The initial ! before the assumptions is implicit.'],
 ['58','v58 · Free-slot badge','ada.py v58 checks free-slot specialisations separately and keeps named abstractions available.'],
 ['57','v57 · Free slots','ada.py v57 counts free slots and allows a replacement to drop trailing arguments.'],
 ['55','v55 · Short in proofs','ada.py v55 uses shorter names for local formulators in proofs.'],
 ['54','v54 · Short in [ADA]','ada.py v54 shortens names in the [ADA] view.'],
 ['53','v53 · Original','ada.py v53 uses the original naming rules.']
];
let kernelVersion=kernelChoices[0][0],publicationKernel=null;
try{
 const saved=localStorage.getItem(kernelPreference);
 if(kernelChoices.some(([version])=>version===saved))kernelVersion=saved
}catch{}
function kernelSource(){
 return $(kernelVersion==='53'?'#ada-source':'#ada-source-v'+kernelVersion).textContent
}
// v54 only changes presentation. Later versions have distinct replay rules.
function replayKernel(version){
 return version==='54'?'53':version
}
// Preserve the v53/v54 file format and v55 seals.
function proofCheckContext(seal,version=kernelVersion){
 return replayKernel(version)==='53'?undefined:proofFingerprint(['ADA'+version+(version==='57'?'.3':'.1'),seal])
}
// Keep local imports separate for each kernel. Entries expire with the
// import objects and are still checked against each worker's plan hash.
function localContexts(){
 const checkedImports=new WeakMap();
 return {
   resolve(items,boolean){
     const entry=checkedImports.get(items.at(-1));
     if(!entry||entry.boolean!==boolean||items.length!==entry.items.length||
        items.some((item,i)=>item!==entry.items[i]))return [];
     return [entry.context]
   },
   remember(items,boolean,context){
     if(items.length)checkedImports.set(items.at(-1),{
       items:items.slice(),boolean,context:{...context,length:items.length}
     })
   }
 }
}
const replayCaches=Object.fromEntries(kernelChoices
 .filter(([version])=>replayKernel(version)!=='53')
 .map(([version])=>[version,localContexts()]));
function editorContexts(){
 return replayKernel(kernelVersion)==='53'?window.adaContexts:replayCaches[kernelVersion]
}
function kernelControl(){
 const row=el('div','kernelControl'),label=el('label','','Proof kernel'),picker=el('select');
 picker.id=label.htmlFor='proofKernel';
 picker.autocomplete='off';
 for(const [version,title] of kernelChoices)picker.add(new Option(title,version));
 picker.disabled=$('#searchEngine').disabled||!!publicationKernel;
 row.append(label,picker);
 function reflect(){
   picker.value=kernelVersion;
   picker.title=kernelChoices.find(([version])=>version===kernelVersion)[2];
   const about=$('#about'),caption='Editor 133 · ADA '+kernelVersion;
   about.title='ADA '+caption;
   about.firstChild.textContent=caption+' '
 }
 picker.onchange=()=>{
   const version=picker.value;
   if(!editor||publicationKernel||picker.disabled||running||queued||!kernelChoices.some(([key])=>key===version)||version===kernelVersion){
     reflect();return
   }
   currentProofView();
   kernelVersion=version;
   refreshKernelEngines();
   refreshSearchFilters();
   sources={...sources,'ada.py':kernelSource()};
   try{localStorage.setItem(kernelPreference,version)}catch{}
   reflect();
   // Keep the manuscript, selection, undo history and saved certificates.
   // No worker handles, checked rows or translated text cross versions.
   stopStructureWorker();
   languageJob?.terminate();languageJob=null;languageCache=null;
   vocabulary=null;libraryEntries=[];libraryOrigins={};
   renderSourceProofs([]);
   restoreProofs();
   editor.dispatch({effects:[validate.of([]),verificationEffect.of(null),structureEffect.of(null)]});
   if(!liveStructure())scheduleStructure();
   if(languageMode==='ada'||languageMode==='python')setLanguage(languageMode,true);
   blink('Using ada.py v'+version+'. Recheck all to refresh proof output.')
 };
 reflect();
 return row
}
