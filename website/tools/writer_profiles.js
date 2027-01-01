// Writer IDs are portable. Phrase keys identify grammatical situations,
// independently of the source spelling and the selected proof engine.
// Each phrase replaces only the indicated grammatical slot, including
// adjacent whitespace. In a citation the order is citation, linked source,
// consequence, mathematical assertion. Supposition, deduction and recap
// take one assertion. An absent phrase keeps the original spelling.
// Formula notation is inherited by profile. The numeric field survives
// only as a compatibility hint for older editions of the Lab.
const manuscriptWriters=Object.freeze({
 leo:{name:'Leo',proofEnd:'square',lang:'en',notation:3,help:'Leo keeps your wording and your choice of words or symbols for quantifiers and connectives. He omits repeated inputs and numbers items within each section. You can show specialisations and part numbers independently.',sample:'Suppose that P. By Lemma 2, we obtain Q.',
   implicit:{enabled:true,exceptTokens:[]},
   reading:{showSpecialisations:false,showPartNumbers:false,showTheoryNumbers:false,
     numberSections:true,numberSubsections:false,nestItemNumbers:true},
   phrases:{
     universal:'The following always holds: ',universalConclusion:'Hence the following always holds: ',
     nestedUniversal:' always holds',
     lawUniversal:'Assuming the Law of Excluded Middle, the following always holds: ',
     lawStatement:['Assuming the Law of Excluded Middle, for any ', ', we have '],
     lawOnly:'Assume the Law of Excluded Middle.',
     equivalence:'Applying the two equivalences in ',respectively:', respectively, we obtain ',
     supposition:'Suppose that ',deduction:'Thus ',citation:'By ',consequence:', we obtain ',
     contradiction:'This gives a contradiction',reverse:'Conversely, ',choice:', we may choose ',
     condition:' such that ',
     forward:'The forward implication follows from ',
     backward:' and the reverse implication from ',both:'Both directions follow from ',
     twice:'Applying ',double:' twice, we obtain ',
     either:'Separating the two conclusions of ',
     first:'the first implication in ',second:'the second implication in ',chain:', and hence by ',
     recap:'This shows that ',conclusion:'Hence ',case:'For the next case, ',
     consequenceClause:', it follows that ',consequenceAbsurd:', we obtain a contradiction.',
     usingParts:'Using the two parts of '}},
 ada:{name:'[ADA]',lang:'ada',notation:3,help:'Native expressions from the [ADA] transcript with every proof step. Commentary stays as written.',sample:'[[P]:[Q]]'},
 anna:{name:'Anna',lang:'en',notation:1,help:'Words at the outer level and symbols in nested inferences.'},
 cole:{name:'Cole',lang:'en',notation:2,help:'Nested inferences use symbols except when they bind a formulator with slots, such as P().'},
 lisa:{name:'Lisa',lang:'en',notation:3,help:'Like Cole, with the formula after an outer colon kept together, including in comments.'},
 jake:{name:'Jake',lang:'en',notation:2,help:'Brief English directions and compact deductions.',sample:'Suppose P. Using Lemma 2, deduce Q.',
   phrases:{supposition:'Suppose ',deduction:'Deduce ',citation:'Using ',consequence:', deduce ',contradiction:'Contradiction'}},
 iris:{name:'Iris',lang:'en',notation:3,help:'Symbolic inferences even at the outer level. Formulators with slots retain explicit binding words.',sample:'P ⇒ Q'},
 tess:{name:'Tess',lang:'fr',notation:3,help:'French proof phrases. Titles, citations and author commentary retain their wording.',sample:'Supposons que P. D’après Lemma 2, on obtient Q.',
   phrases:{supposition:'Supposons que ',deduction:'Donc ',citation:'D’après ',consequence:', on obtient ',contradiction:'On obtient une contradiction',recap:'On a montré que '}}
});
function manuscriptWriter(data){
 if(typeof data?.writer==='string'&&Object.hasOwn(manuscriptWriters,data.writer))return data.writer;
 return [1,2,3].includes(data?.logicConvention)?['','anna','cole','lisa'][data.logicConvention]:''
}
// Persist effective numbering for inherited citations and readers
// using the original display flags. Keep manual choices separately
// so changing writers is reversible across saves.
function applyWriterReading(result,data){
 const reading=manuscriptWriters[result.writer]?.reading;
 if(!reading)return result;
 const personal=data.manualReading??result;
 result.manualReading={};
 for(const [key,value] of Object.entries(reading)){
   if(typeof personal[key]==='boolean')result.manualReading[key]=personal[key];
   // Older Leo manuscripts without citation preferences use compact citations.
   // Read the original flags because displayData normally drops explicit true.
   const citation=key==='showSpecialisations'||key==='showPartNumbers';
   result[key]=citation && typeof data[key]==='boolean' ? data[key] : value
 }
 return result
}
function writerInputs(theory){
 const d=active.displays;
 return manuscriptWriters[d.writer]?.implicit||d.implicitPremises?.find(r=>r.theory===theory)
}
function usesInputRules(){
 const d=active.displays;
 return !!(manuscriptWriters[d.writer]?.implicit||d.implicitPremises?.length)
}
function readWriterSettings(result,data){
 // A grammar choice for unchanged, imported command paragraphs. It
 // carries no proof text or verdict. Both readers use the same verifier.
 if(Array.isArray(data.commandProofs)){
   const keys=data.commandProofs.filter(key=>typeof key==='string'&&/^[a-z0-9]{1,8}\.[a-z0-9]{1,8}$/.test(key));
   if(keys.length)result.commandProofs=[...new Set(keys)]
 }
 // This is a presentation preference. The checker never uses it.
 if(data.leoWording&&typeof data.leoWording==='object'){
   const choices=Object.entries(data.leoWording).filter(([stamp,value])=>
     /^\d+(?:\.\d+)*$/.test(stamp)&&typeof value==='string'&&/^[a-z0-9]{1,8}\.[a-z0-9]{1,8}$/.test(value));
   if(choices.length)result.leoWording=Object.fromEntries(choices)
 }
 // Spelling is a presentation choice. Never interpret saved metadata as
 // proof text, or as a way to bypass the reader or change a verdict.
 if(data.leoAuthored&&typeof data.leoAuthored==='object'){
   const entries=[];
   for(const [pos,value] of Object.entries(data.leoAuthored)){
     const key=value?.key??value;
     if(!/^(?:0|[1-9][0-9]{0,8})$/.test(pos)||typeof key!=='string'||
        !/^(?:(?:notation|writer):)?[a-z0-9]{1,8}\.[a-z0-9]{1,8}$/.test(key))continue;
     const reading=value?.reading;
     entries.push([pos,Array.isArray(reading)&&reading.length&&reading.length<=512&&
       reading.every(r=>Array.isArray(r)&&r.length===3&&r.every(Number.isSafeInteger))?{key,reading}:key])
   }
   if(entries.length)result.leoAuthored=Object.fromEntries(entries)
 }
 const id=manuscriptWriter(data);
 if(!id)return;
 result.writer=id;
 result.logicConvention=manuscriptWriters[id].notation;
 // Pre-existing Leo manuscripts used literal citations in hand-formatted
 // steps. Respect those until the author applies the citation preferences.
 if(id==='leo'&&data.applyCitationSettings===true)result.applyCitationSettings=true;
 if(data.uniqueExistence===true)result.uniqueExistence=true;
 const snapshot=data.writerProofs;
 if(snapshot&&typeof snapshot.source==='string'&&snapshot.source.length<64&&Array.isArray(snapshot.confirmed)&&
    snapshot.confirmed.every(s=>typeof s==='string'&&/^\d+(?:\.\d+)*$/.test(s))){
   result.writerProofs={source:snapshot.source,confirmed:snapshot.confirmed.slice()}
 }
}
// Display hint for read-only exports. Never used as a proof certificate.
const writerProofCache=new WeakMap();
function writerConfirmations(rows){
 const snapshot=active.displays?.writerProofs;
 const live=typeof writerLiveVerdicts==='function'?writerLiveVerdicts(rows):null;
 const prior=writerProofCache.get(rows);
 if(prior&&prior.live===live&&prior.snapshot===snapshot)return prior.values;
 const values=new Set();
 if(snapshot&&snapshot.source===depthDisplaySource(rows))for(const stamp of snapshot.confirmed)values.add(stamp);
 if(live)for(const [i,v] of live.entries()){
   if(!v||!rows[i]?.stamp)continue;
   if(v.state==='confirmed')values.add(rows[i].stamp);
   else values.delete(rows[i].stamp)
 }
 writerProofCache.set(rows,{live,snapshot,values});
 return values
}
function writerConfirmed(rows,claim){
 return !!claim?.stamp&&writerConfirmations(rows).has(claim.stamp)
}

// Each sentence retains its own wording independently of its neighbours.
// A changed proof step cannot inherit the previous occupant's preference.
function leoWordingKey(step){
 let h=2166136261,b=5381;
 for(const c of step.raw??step.line.text){
   const n=c.codePointAt(0);
   h=Math.imul(h^n,16777619);b=Math.imul(b,33)^n
 }
 return (h>>>0).toString(36)+'.'+(b>>>0).toString(36)
}
// A user can change a formula inside generated prose. In that case keep
// the author's notation without revealing the underlying proof command.
function manuscriptAuthorship(unit,entries=active.displays?.leoAuthored){
 const entry=entries?.[unit?.from??unit?.line?.from];
 const key=entry?.key??entry;
 if(!key||!unit)return;
 const fingerprint=leoWordingKey(unit);
 if(key===fingerprint)return 'words';
 if(key==='writer:'+fingerprint)return 'writer';
 if(key==='notation:'+fingerprint)return 'notation'
}
function leoKeepsWords(group,step,authorship=manuscriptAuthorship(step)){
 if(!step||active.displays?.writer!=='leo')return false;
 if(step.compound||authorship==='words'||authorship==='writer')return true;
 if(!group?.leo)return false;
 return group.manualDepth||step.argumentProse||step.argumentContinuation||
   !!step.stamp&&!!active.displays.leoWording?.[step.stamp]&&
   active.displays.leoWording[step.stamp]===leoWordingKey(step)
}
