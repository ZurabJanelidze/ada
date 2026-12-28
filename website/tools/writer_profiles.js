// Writer IDs are portable. Phrase keys identify grammatical situations,
// independently of the source spelling and the selected proof engine.
// Each phrase replaces only the indicated grammatical slot, including
// adjacent whitespace. In a citation the order is citation, linked source,
// consequence, mathematical assertion. Supposition, deduction and recap
// take one assertion. An absent phrase keeps the original spelling.
// Formula notation is inherited by profile. The numeric field survives
// only as a compatibility hint for older editions of the Lab.
const manuscriptWriters=Object.freeze({
 leo:{name:'Leo',lang:'en',notation:3,help:'English mathematical prose, explicit witnesses and symbolic subformulas.',sample:'Suppose that P. By Lemma 2, we obtain Q.',
   phrases:{
     lawStatement:vars=>'Assuming the Law of Excluded Middle, for any '+vars+', we have ',
     lawAssumption:vars=>'Assume the Law of Excluded Middle and let '+vars+' be arbitrary.',
     equivalence:'Applying the two equivalences in ',respectively:', respectively, we obtain ',
     supposition:'Suppose that ',deduction:'Thus ',citation:'By ',consequence:', we obtain ',
     contradiction:'This gives a contradiction',reverse:'Conversely, ',choice:', we may choose ',
     condition:' such that ',
     forward:'The forward implication follows from ',
     backward:' and the reverse implication from ',both:'Both directions follow from ',
     twice:'Applying ',double:' twice, we obtain ',
     either:'Separating the two conclusions of ',
     first:'the first implication in ',second:'the second implication in ',chain:', and hence by ',
     recap:'This shows that ',case:'For the next case, ',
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
function readWriterSettings(result,data){
 const id=manuscriptWriter(data);
 if(!id)return;
 result.writer=id;
 result.logicConvention=manuscriptWriters[id].notation;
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
