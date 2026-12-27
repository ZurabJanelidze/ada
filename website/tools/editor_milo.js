// Take one immutable snapshot per batch, including its parallel probes.
let miloModel=adaMilo.load();
function miloReady(){return !!miloModel}
function currentMilo(){return miloEnabled()?miloModel:null}
function reloadMilo(){
 miloModel=adaMilo.load();
 refreshMiloPicker()
}
window.addEventListener('storage',event=>{
 if(!event.key||event.key===adaMilo.key)reloadMilo()
});
window.addEventListener('pageshow',event=>{if(event.persisted)reloadMilo()});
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
