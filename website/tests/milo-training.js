// Offline check of the real Train Milo page and reader, with two public
// catalogue entries supplied by the test instead of network requests.
const id=name=>document.getElementById('milo'+name);
function assert(value,msg){if(!value)throw Error(msg+' '+id('Notice').textContent)}
await until(()=>window.adaMiloTrain&&!id('Train').disabled);
const editions=['Alpha','Beta'].map((title,index)=>{
 const raw=['Theory 1 ('+title+').','Formulators 1.1. P(), a.','Axiom 1.2. P(a).',
   'Theorem 1.3 (early). P(a).','Conclude by Axiom 1.2: P(a). QED.',
   'Theorem 1.4 (later). P(a).','Conclude by early: P(a). QED.'].join('\n');
 return {id:title,latestId:title,title,raw,ancestors:[],
   proofStats:{kernel:'60',version:adaCheckerVersions['60'],provenance:'library',complete:true,
     theorems:2,confirmed:2,stamps:['1.3','1.4']},
   ...(index?{adaProofs:['1.4'],adaStrategies:{'1.4':{strategy:'Rule matching'}}}:{})}
});
window.fetch=async url=>{
 if(url==='/api/milo')return Response.json({owner:null,revision:null,model:null});
 assert(url.startsWith('/api/publications'),'Unexpected request');
 const entry=editions.find(p=>url.endsWith('/'+p.id));
 return Response.json(entry?{publication:entry}:{publications:editions})
};
id('Train').click();
await until(()=>!id('Train').hidden);
const model=(await adaMiloStorage.load()).model;
assert(model?.theorems?.edges===2&&model.theorems.validation.hits===2,'Training failed');
assert(!id('TheoremScores').hidden&&id('Scores').hidden&&id('Proofs').textContent==='1','Wrong score display');
assert(id('Citations').textContent==='2'&&id('Upgrade').hidden,'Missing graph');
id('Report').scrollIntoView();
return {graph:model.theorems.validation,summary:id('Theorems').textContent,notice:id('Notice').textContent}
