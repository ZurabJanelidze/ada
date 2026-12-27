// Read outside the proof worker. A batch keeps the snapshot it started with.
let miloModel=null,miloLoadId=0,miloState='loading';
function miloReady(){return !!miloModel}
function currentMilo(){return miloEnabled()?miloModel:null}
async function reloadMilo(){
 const id=++miloLoadId;
 miloModel=null;
 miloState='loading';
 if(id>1)refreshMiloPicker();
 try{
   const state=await adaMiloStorage.load();
   if(id!==miloLoadId)return;
   miloModel=state.model;
   miloState=state.owner?'account':'browser'
 }catch{
   if(id!==miloLoadId)return;
   miloState='unavailable'
 }
 refreshMiloPicker()
}
adaMiloStorage.subscribe(reloadMilo);
window.addEventListener('pageshow',event=>{if(event.persisted)reloadMilo()});
window.addEventListener('online',()=>{if(miloState==='unavailable')reloadMilo()});
reloadMilo();
function miloCitation(ref){
 const rows=running.meta||[];
 const i=rows.findIndex(r=>String(r.n)===ref&&!r.depth&&!r.paragraph);
 const c=i>=0?citationRecord(rows[i],i):publicCitations.find(r=>r.ref==='@'+ref);
 if(!c)return el('li','','@'+ref);
 const label=currentNums(c.prefix).citation(c,c.label);
 const item=el('li','',(c.origin?c.origin+' · ':'')+label+(c.name?' ('+c.name+')':''));
 item.title=c.text;
 return item
}
function showMiloAdvice(m){
 if(m.id!==running?.id||running.revision!==revision||running.importSet!==importSet)return;
 const {picks=[],theorems=[]}=m;
 if(!picks.length&&!theorems.length)return;
 const output=$('#miloOutput'),body=output.querySelector('div');
 const index=running.single?.i??running.batch?.targets[running.batch.index]?.claim;
 const target=running.meta?.[index]??running.meta?.find(r=>String(r.n)===String(m.line));
 const where=running.discovery?'a proposed theorem':target?.stamp&&!target.depth&&citationLabels[target.cmd]?
   currentNums().citation(target,resultLabel(target)):'line '+m.line;
 output.querySelector('summary').textContent='Milo’s suggestions for '+where;
 body.replaceChildren();
 function group(title,items){
   if(!items.length)return;
   const list=el('ol');
   list.append(...items);
   body.append(el('h4','',title),list)
 }
 group('Earlier theorems',theorems.map(miloCitation));
 group('Strategies',picks.map(pair=>el('li','',pair.join(' with '))));
 output.hidden=false
}
