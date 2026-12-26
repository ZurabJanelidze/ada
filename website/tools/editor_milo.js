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
function showMiloAdvice(m){
 if(m.id!==running?.id||running.revision!==revision||running.importSet!==importSet||!m.picks.length)return;
 const output=$('#miloOutput'),list=output.querySelector('ol');
 const index=running.single?.i??running.batch?.targets[running.batch.index]?.claim;
 const number=running.meta?.[index]?.n??m.line;
 const where=running.discovery?'a proposed theorem':'line '+number;
 const title='Milo suggests '+m.picks[0][0]+' for '+where;
 output.querySelector('summary').textContent=title;
 list.replaceChildren(...m.picks.map(pair=>el('li','',pair.join(' with '))));
 output.hidden=false
}
