// The proof certificate is descriptive. The checker uses only the written
// deductions. Milo's suggestions are kept separate from the observed trace.
const legacyStrategies=new Set([
 'Direct proof','Fold definition','Unfold definition','Guarded inference',
 'Backward inference','Higher-order rule matching','Forward chaining',
 'Equality substitution','Witness selection','Rule matching','General search',
 'Context-Sensitive Goal Revisiting'
]);
const revision14Strategies=new Set([...legacyStrategies,
 'Constant Predicate Instantiation','Nested rule specialisation',
 'Equivalent instance pruning','Backward chaining through derived rules'
]);
const revision15Strategies=new Set([...revision14Strategies,
 'Equational transfer','Scoped rule saturation','Parameter lifting',
 'Joint specialisation','Hypothetical closure','Guarded congruence',
 'Scoped rule chaining','Intermediate implication','Composite term discovery'
]);
const revision16Strategies=new Set([...revision15Strategies,
 'Equational paths','Joint witness matching','Linked witness search',
 'Branch-local terms and equality','Matching through equations','Aligned facts'
]);
const revision17Strategies=new Set([...revision16Strategies,
 'Collecting definitions',
 'Sequential discharge',
 'Premise completion',
 'Witness refinement',
 'Bridging equations',
 'Guarded intermediate terms',
 'Premise specialisation',
 'Output specialisation',
 'Predicate synthesis',
 'Scoped rule obligations',
 'Definition matching in both directions',
 'Nested rule discharge',
 'Independent case splits',
 'Conclusion abstraction',
 'Witness continuation',
 'Scoped term activation'
]);
const revision18Strategies=new Set([...revision17Strategies,
 'Local rule propagation',
 'Premise term discovery',
 'Scoped premise selection',
 'Matching with auxiliary terms',
 'Witness extension by definition',
 'Equation-guided term discovery',
 'Witness elimination and reconstruction',
 'Casewise witness construction',
 'Parameter recovery through definitions',
 'Conditional term propagation',
 'Open conclusion activation',
 'Witness sources',
 'Tracing a witness through a rule',
 'Matching quantified outputs',
 'Auxiliary witnesses',
 'Witness discovery under assumptions'
]);
const revision19Strategies=new Set([...revision18Strategies,
 'Guarded predicate abstraction',
 'Specializing conditional rules',
 'Constructing witnesses from predicate arguments',
 'Specializing hypotheses with fresh witnesses',
 'Conditional predicate abstraction',
 'Splitting on missing conditions',
 'Local implication activation',
 'Abstraction along a premise',
 'Activation in local cases',
 'Applying a definition as a rule',
 'Repackaging local witnesses',
 'Matching under renamed binders',
 'Auxiliary term specialization',
 'Witness-bearing implications',
 'Answering a challenge by an implication',
 'Identifying a provisional witness',
 'Matching operators in premises',
 'Nested witness propagation',
 'Equality of complete statements',
 'Nested witness sources',
 'Strengthening by retained hypotheses',
 'Partial specialization of rules',
 'Specialization after witness elimination',
 'Binding through intermediate equations',
 'Predicate abstraction for witness construction',
 'Predicate specialization under a guard',
 'Local propagation after abstraction',
 'Schematic input recovery',
 'Propagation through dependent premises',
 'Local names for compound inputs',
 'Guarded operator specialization',
 'Casewise conditional rewriting',
 'Vacuous premise specialization',
 'Chaining after predicate abstraction',
 'Nested predicate decomposition',
 'Abstraction through intermediate rules',
 'Operation inference from premises',
 'Demand-guided saturation',
 'Simultaneous operation inference',
 'Equality-guarded decomposition',
 'Chaining scoped witnesses',
 'Scoped hypothesis transport',
 'Conditional rewriting modulo equality',
 'Matching equivalent arguments',
 'Rewriting after abstraction',
 'Witnesses from equivalent terms',
 'Opening relevant witness conclusions',
 'Refining a conditional proof'
]);
const revision20Strategies=new Set([...revision19Strategies,
 "Witness joins with open inputs",
 "Scope matching with shared witnesses",
 "Operator synthesis from shared outputs",
 "Alignment through an intermediate equality",
 "Strengthening existential outputs",
 "Nested scopes with local consequences",
 "Coordinating hidden inputs",
 "Transport from a repeated argument",
 "Constructing a shared middle term",
 "Abstracting a nested condition",
 "Intermediate expressions from context",
 "Projecting a condition into successive rules",
 "Joining evidence through fresh witnesses",
 "Abstraction over a structured argument",
 "Constructing terms from guard consequences",
 "Extending a match to sibling terms",
 "Scoped case analysis with joint premises",
 "Abstraction across rule boundaries",
 "Inferring operations from scoped conditions",
 "Specialization under dependent assumptions",
 "Connecting decompositions by equality",
 "Abstraction over inputs and witnesses",
 "Chaining after schematic input recovery",
 "Implication closure under a local challenge",
 "Joining consequences of opened witnesses",
 "Reactivating a rule after a conditional subproof",
 "Terms paired by enabled conclusions",
 "Strengthening a witness by predicate abstraction",
 "Abstraction of a nested conclusion",
 "Composing conditional witnesses",
 "Exposing an output condition for matching",
 "Joining output rules through auxiliary equations",
 "Case splitting with local term activation",
 "Generalizing a dependency before case analysis",
 "Holding a witness fixed across inputs",
 "Term expansion by shared subexpressions",
 "Local equations and witnesses by cases",
 "Abstract a witness condition",
 "Complete operation templates from guard facts",
 "Intermediate terms after joint abstraction",
 "Recover compound arguments for a witness",
 "Witness matching through intermediate facts",
 "Chaining through alternative arguments",
 "Chaining with equation instances",
 "Lifting paired conclusions into larger terms",
 "Chaining under a shared abstraction",
 "Abstracting premises with a conclusion",
 "Choosing a test from related implications",
 "Conditional closure inside residual premises",
 "Intersecting witness abstractions",
 "Consequences of terms built from witnesses",
 "Witnesses from conditional decompositions",
 "Independent component scopes"
]);
const revision21Strategies=new Set([...revision20Strategies,
 "Rewriting within a predicate abstraction",
 "Local responses under predicate abstraction",
 "A common conclusion across branches",
 "Closing a scope by incompatible equations",
 "Recovering inputs by conditional rewriting",
 "Transporting conditions on shared witnesses",
 "Completing a scope by operator matching",
 "Retaining constraints in a predicate argument",
 "Pairing rewrites across shared contexts",
 "Meeting by reductions on both sides",
 "Backward matching through an intermediate equality",
 "Nested alternatives under a shared conclusion",
 "Sharing an operator across local obligations",
 "Activating a universally supplied definition",
 "Matching rules through an intermediate scope",
 "Conversion under successive binders",
 "Joining arguments modulo proved equations",
 "Case analysis on a fresh witness",
 "Strengthening by a quantified prerequisite",
 "Feeding derived equations into conditional rules",
 "Applying a rule through a definition",
 "Identifying witnesses by equality",
 "Discharging conditions of a matched rule"
]);
const revision22Strategies=new Set([...revision21Strategies,
 "Joining evidence from projected rules",
 "Completing a witness with local conditions",
 "Filling witness conditions by cases",
 "Instantiating local rules under an abstraction",
 "Splitting a guard in an abstract premise",
 "Alternatives under a definition",
 "Interchanging arguments to supply a shared input",
 "Linking fresh witnesses through a guarded rule",
 "Composing contexts on a shared argument",
 "Closing alternatives by incompatibility",
 "Reusing contexts of fresh witnesses",
 "Case analysis on an unmet premise",
 "Reusing intermediate conclusions across conjuncts",
 "Redistributing arguments across a relation",
 "Parallel rewriting in a predicate instance",
 "Recovering rule inputs from local equations",
 "Inferring witness images from conclusions",
 "Supplying inputs from a second presentation",
 "Obtaining a witness for part of an expansion",
 "Refuting a ground instance by substitution",
 "Conditional tests as predicate arguments",
 "Joining witnesses to local implications",
 "Resolving alternatives through local implications",
 "Deciding a condition on a fresh output",
 "Recasting a predicate on equivalent arguments",
 "Joining inputs across a conditional conclusion",
 "Varying contexts along shared arguments",
 "Joining facts across images of a local equality",
 "Choosing alternatives by rewriting an image",
 "Comparing certificates using fresh witnesses",
 "Choosing witnesses under an intermediate condition",
 "Opening successive witnesses after substitution",
 "Expanding an input before matching a conclusion",
 "Closing relations over active subterms",
 "Reversing a supported equation before reduction"
]);
const anna3Strategies=new Set([...revision22Strategies,'Joining premises in local scopes']);
const sharedStrategies=new Set([...anna3Strategies,
 'Specialising derived rules','Structured premises under alternatives',
 'Transport through local equations','Strengthening an induction predicate',
 'Inferring intermediate terms','Unfolding definitions during forward search',
 'Lifting predicate arguments','Inferring witnesses from shared conditions',
 'Closing relations under local assumptions',
 'Unfolding terms for schematic rules'
]);
// Iris adds one engine-specific method. The 233 shared strategy names
// stay unchanged for the other engines, historical records and Milo.
const irisLabels=new Set([...sharedStrategies,'Compressed logical expressions']);
function strategyLabelsFor(item){
 if(item.engine==='iris'&&(item.engineVersion===1||item.engineVersion===2))return irisLabels;
 // Older Anna versions predate the shared catalogue. Preserve the bounds
 // on their signed histories.
 if(item.engine==='anna'&&item.engineVersion!==4)
   return item.engineVersion===3?anna3Strategies:revision22Strategies;
 return item.version===undefined||item.version==='v22'?sharedStrategies:revision22Strategies
}
function validSearchMillis(ms){
 // Allow for scheduling delays on a long batch, including a sleeping tab.
 return Number.isFinite(ms)&&ms>=0&&ms<=86400000
}
function validContributors(count){
 return Number.isInteger(count)&&count>=2&&count<=8
}
function validMiloPicks(picks,item){
 if(!Array.isArray(picks)||picks.length<1||picks.length>3)return false;
 const labels=item.engine==='iris'?sharedStrategies:strategyLabelsFor(item);
 return picks.every(pair=>Array.isArray(pair)&&(pair.length===1||pair.length===2)&&
   pair.every(name=>labels.has(name))&&pair[0]!==pair[1])
}
// Only names from the catalogue and their nesting survive. Bound the work
// before walking or copying any optional tree from a file or a worker.
function strategyTree(events,item){
 // Historical teams may include methods newer than the finishing engine.
 const labels=validContributors(item.contributors)?irisLabels:strategyLabelsFor(item);
 let left=1024;
 function copy(nodes,depth){
   if(!Array.isArray(nodes)||nodes.length>left||depth>64)return null;
   left-=nodes.length;
   const tree=[];
   for(const node of nodes){
     if(!labels.has(node?.strategy))return null;
     const children=copy(node.children,depth+1);
     if(!children)return null;
     tree.push({strategy:node.strategy,children})
   }
   return tree
 }
 return copy(events,0)
}
function validStrategy(item){
 // Anna v1 records predate engineVersion. Keep their exact signed form.
 return item&&strategyLabelsFor(item).has(item.strategy)&&
   (item.engine===undefined?item.engineVersion===undefined:
     item.version==='v22'&&(
       item.engine==='anna'&&(item.engineVersion===undefined||item.engineVersion===2||item.engineVersion===3||item.engineVersion===4)||
       item.engine==='iris'&&(item.engineVersion===1||item.engineVersion===2)||
       (item.engine==='cole'||item.engine==='lisa'||item.engine==='jake'||item.engine==='tess')&&item.engineVersion===1))&&
   (item.version==='v22'||(item.version==='v21'&&revision21Strategies.has(item.strategy))||
    (item.version==='v20'&&revision20Strategies.has(item.strategy))||
    (item.version==='v19'&&revision19Strategies.has(item.strategy))||
    (item.version==='v18'&&revision18Strategies.has(item.strategy))||
    (item.version==='v17'&&revision17Strategies.has(item.strategy))||
    (item.version==='v16'&&revision16Strategies.has(item.strategy))||
    (item.version==='v15'&&revision15Strategies.has(item.strategy))||
    (item.version==='v14'&&revision14Strategies.has(item.strategy))||
    (item.version==='v13'&&item.tree===undefined&&legacyStrategies.has(item.strategy)))&&
   Number.isSafeInteger(item.deductions)&&item.deductions>=0&&
   Number.isSafeInteger(item.depthSum)&&item.depthSum>=item.deductions&&
   (item.searchMillis===undefined||validSearchMillis(item.searchMillis))&&
   (item.contributors===undefined||validContributors(item.contributors))&&
   (item.milo===undefined||validMiloPicks(item.milo,item))
}
function selectedStrategy(result){
 const score=result?.economy;
 if(!score||!verifiedResult(result)||result.hintRefs?.length||result.hintMode||
    result.similarMode||result.reusedProof||result.proofMode==='existing')return null;
 // Keep Leo's original checksum format when saving the shared catalogue.
 // Attribute the proof to the returned result, even if the preference changes.
 const item={version:'v22',strategy:score.strategy,deductions:score.selected_count,depthSum:score.selected_depth};
 const tree=strategyTree(score.strategy_tree,score);
 // Some search paths report one method and no subordinate operations.
 // Keep a single root in that case. Never invent events when reading old files.
 item.tree=tree?.length?tree:[{strategy:score.strategy,children:[]}];
 if(score.engine!==undefined&&score.engine!=='leo')item.engine=score.engine;
 if(score.engineVersion!==undefined)item.engineVersion=score.engineVersion;
 if(validSearchMillis(score.searchMillis))item.searchMillis=score.searchMillis;
 if(Array.isArray(score.milo)){
   const picks=score.milo.slice(0,3);
   if(validMiloPicks(picks,item))item.milo=picks.map(pair=>pair.slice())
 }
 // Count only workers whose results actually contributed to this proof.
 if(validContributors(score.contributors))item.contributors=score.contributors;
 return validStrategy(item)?item:null
}
function compactStrategy(row){
 const first=row?.steps?.[0];
 return first?.step.easy&&!first.step.rest&&row.steps.length===1?selectedStrategy(first.result):null
}
// The original verdict seal remains backwards compatible. A second checksum
// binds these optional entries to this particular document and verdict set.
function packStrategies(view,record){
 if(!view.strategies?.size)return record;
 const strategies=[];
 for(const [unit,item] of view.strategies){
   if((view.states[unit]==='confirmed'||view.generated?.has(unit))&&validStrategy(item))strategies.push({unit,...item})
 }
 if(strategies.length){
   strategies.sort((a,b)=>a.unit-b.unit);
   // Keep the file within the header limit used by the existing reader.
   // Prefer keeping proof verdicts and primary methods over oversized traces.
   function withStrategies(items){
     return {...record,strategies:items,strategySeal:proofFingerprint([record.seal,items])}
   }
   let packed=withStrategies(strategies);
   if(headerJSON(packed).length<=2000000)return packed;
   // Elide single-node trees before dropping actual nested evidence.
   const compact=strategies.map(({tree,...item},i)=>tree?.length===1&&
     tree[0].strategy===item.strategy&&!tree[0].children.length?item:strategies[i]);
   packed=withStrategies(compact);
   if(headerJSON(packed).length<=2000000)return packed;
   packed=withStrategies(strategies.map(({tree,...item})=>item));
   if(headerJSON(packed).length<=2000000)return packed;
   packed=withStrategies(strategies.map(({tree,milo,...item})=>item));
   if(headerJSON(packed).length<=2000000)return packed
 }
 return record
}
function readStrategies(view,record){
 const entries=record.strategies;
 if(!Array.isArray(entries)||entries.length>view.states.length||!entries.every(validStrategy))return;
 const map=new Map();
 for(const {unit,version,strategy,deductions,depthSum,tree,engine,engineVersion,searchMillis,milo,contributors} of entries){
   if(!Number.isInteger(unit)||unit<0||unit>=view.states.length||map.has(unit))return;
   const item={version,strategy,deductions,depthSum};
   if(tree!==undefined){
     item.tree=strategyTree(tree,{version,engine,engineVersion,contributors});
     if(!item.tree?.length)return
   }
   if(engine!==undefined)item.engine=engine;
   if(engineVersion!==undefined)item.engineVersion=engineVersion;
   if(searchMillis!==undefined)item.searchMillis=searchMillis;
   if(milo!==undefined)item.milo=milo.map(pair=>pair.slice());
   if(contributors!==undefined)item.contributors=contributors;
   map.set(unit,item)
 }
 // Recompute the seal from validated fields, including legacy v13 entries.
 const flat=Array.from(map,([unit,item])=>({unit,...item}));
 if(record.strategySeal!==proofFingerprint([record.seal,flat]))return;
 // Keep an observed search after a parent change, independent of the
 // review verdict. Older records without generated flags still require
 // confirmation. A moved or edited proof cannot inherit its neighbour's log.
 for(const unit of map.keys()){
   const generated=view.generated?.has(unit)&&record.generated?.[unit]==='1'&&
     record.keys?.length===view.states.length;
   if(view.states[unit]!=='confirmed'&&!generated)map.delete(unit)
 }
 view.strategies=map
}
function putStrategy(view,unit,item){
 if(!item||view.states[unit]!=='confirmed'&&!view.generated?.has(unit))return;
 (view.strategies??=new Map()).set(unit,item)
}
// Pair the search log with the proof whose authorship survived the edit.
function projectStrategies(base,view,matches){
 if(!base.strategies?.size)return;
 for(const [unit,prior] of matches)if(view.generated?.has(unit))putStrategy(view,unit,base.strategies.get(prior))
}
function retainStrategies(view){
 if(!proofRecord?.view.strategies?.size)return;
 const prior=currentProofView();
 if(prior?.context!==view.context||!prior.strategies?.size)return;
 const before=proofKeys(prior.layout),after=proofKeys(view.layout);
 for(const [i,item] of prior.strategies)if(before[i]===after[i])putStrategy(view,i,item)
}
function checkedStrategies(view,display,accepted){
 retainStrategies(view);retainOrigins(view);
 let generated=false;
 for(const u of view.layout.units){
   if(view.states[u.index]!=='confirmed')continue;
   const group=view.layout.meta[u.claim].proofGroup;
   let item=accepted?.get(u.claim);
   // Only whole-proof requests can describe a proof. A computed lemma
   // inside an author's argument is a different observation.
   if(!item&&group?.automatic&&group.steps.length===1)item=compactStrategy(display[group.start]);
   if(!item&&!group&&u.body.length===1){
     const row=display[u.rows.find(i=>i!==u.claim)];
     if(row?.kind==='prove'&&row.target==='@'+view.layout.meta[u.claim].n)item=selectedStrategy(row)
   }
   putStrategy(view,u.index,item);
   if(item||accepted?.has(u.claim)){
     // A compact command can acquire a proof without expanding its text.
     if(accepted?.has(u.claim)||!view.generated?.has(u.index))generated=true;
     markGenerated(view,u.index)
   }
 }
 return generated
}
function strategyNames(record){
 const names=new Set([record.strategy]);
 function collect(nodes){
   for(const node of nodes){names.add(node.strategy);collect(node.children)}
 }
 if(record.tree)collect(record.tree);
 return names
}
function strategyDetails(tree,filter,open){
 const details=el('details','strategyTrace');
 const summary=el('summary','','Strategy tree');
 details.append(summary);
 function branch(nodes){
   const list=el('ul');
   for(const {strategy,children} of nodes){
     const row=el('li');
     row.append(el('span',strategy===filter?'strategyMatch':'',strategy));
     if(children.length)row.append(branch(children));
     list.append(row)
   }
   return list
 }
 const populate=()=>{
   if(details.open&&!details.querySelector('ul'))details.append(branch(tree))
 };
 details.ontoggle=populate;
 details.open=open;
 populate();
 return details
}
function strategyEngineLabel(item){
 if(item.engine==='tess')return 'Tess v'+item.engineVersion;
 if(item.engine==='iris')return 'Iris v'+item.engineVersion;
 if(item.engine==='jake')return 'Jake v'+item.engineVersion;
 if(item.engine==='lisa')return 'Lisa v'+item.engineVersion;
 if(item.engine==='cole')return 'Cole v'+item.engineVersion;
 if(item.engine==='anna')return 'Anna v'+(item.engineVersion??1);
 return item.version==='v22'?'Leo v22':item.version
}
function openProofStrategies(){
 const view=currentProofView(),doc=editor.state.doc;
 showDialog('Proof strategies',true);
 body.append(el('style','',__STRATEGY_STYLE__));
 const intro=el('p','','Each row shows the engine, primary strategy and recorded search time when available. Expand a strategy tree to see which methods worked together. The .ada file stores these records. ');
 const guide=el('a','','Read the strategy guide ↗');
 guide.href='__STRATEGY_GUIDE__';guide.target='_blank';guide.rel='noopener';
 intro.append(guide);body.append(intro);
 const rows=view?.layout.units.filter(u=>view.states[u.index]==='confirmed'&&view.strategies?.has(u.index))||[];
 if(!rows.length){
   body.append(el('p','muted','No strategies recorded in this document. Generate a proof with a search engine to see its strategies here.'));
   return
 }
 const engines=new Map(),names=new Map(),nums=displayNumbering(view.layout.meta);
 for(const {index} of rows){
   const record=view.strategies.get(index),label=strategyEngineLabel(record);
   engines.set(label,1+(engines.get(label)||0));
   names.set(index,strategyNames(record))
 }
 const controls=el('div','strategyControls'),filter=el('select'),list=el('div','strategyResults');
 const engine=el('select');
 engine.id='strategyEngineFilter';engine.setAttribute('aria-label','Filter by proof engine');
 engine.add(new Option('All engines ('+rows.length+')',''));
 for(const [label,n] of engines)engine.add(new Option(label+' ('+n+')',label));
 if(engines.size>1)controls.append(engine);
 filter.id='strategyFilter';filter.setAttribute('aria-label','Filter by proof strategy');
 controls.append(filter,el('span','muted','Choose a proof to open it in the manuscript.'));
 body.append(controls,list);
 let matching;
 function selectEngine(){
   const previous=filter.value,counts=new Map();
   matching=rows.filter(({index})=>!engine.value||strategyEngineLabel(view.strategies.get(index))===engine.value);
   for(const {index} of matching)for(const name of names.get(index))counts.set(name,1+(counts.get(name)||0));
   filter.replaceChildren(new Option('All proofs ('+matching.length+')',''));
   for(const [name,n] of [...counts].sort(([a],[b])=>a.localeCompare(b)))filter.add(new Option(name+' ('+n+')',name));
   if(counts.has(previous))filter.value=previous;
   render()
 }
 function render(){
   list.replaceChildren();
   for(const {index,claim} of matching){
     const record=view.strategies.get(index),{strategy,deductions,depthSum,tree}=record;
     if(filter.value&&!names.get(index).has(filter.value))continue;
     const r=view.layout.meta[claim],title=nums.citation(r,resultLabel(r));
     const item=button('',null,()=>{
       closeDialog();
       if(doc!==editor.state.doc){blink('The document has changed. Reopen Proof strategies.');return}
       chooseView('source');jump(claim+1)
     },'strategyEntry');
     const name=r.name&&!title.includes(r.name)?' · '+r.name:'';
     const time=record.searchMillis===undefined?'':' · '+(record.searchMillis<1?'<1 ms':proofDuration(record.searchMillis));
     const contributors=record.contributors?' · '+record.contributors+' contributing searches':'';
     item.append(el('strong','',title+name),el('span',strategy===filter.value?'strategyMatch':'',strategy),el('small','',strategyEngineLabel(record)+time+contributors+' · '+deductions+
       (deductions===1?' deduction':' deductions')+' · depth sum '+depthSum));
     list.append(item);
     if(tree)list.append(strategyDetails(tree,filter.value,!!filter.value||matching.length===1))
   }
 }
 engine.onchange=selectEngine;filter.onchange=render;selectEngine()
}
