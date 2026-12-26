// Generated from tools/milo.js and the strategy catalogue.
// Shared by the training page and the interactive worker. Only this inference
// code and the catalogue are bundled with the editor. Training stays separate.
globalThis.adaMilo=(()=>{
 'use strict';
 const labels=["Direct proof", "Fold definition", "Unfold definition", "Guarded inference", "Backward inference", "Higher-order rule matching", "Forward chaining", "Equality substitution", "Witness selection", "Rule matching", "General search", "Context-Sensitive Goal Revisiting", "Constant Predicate Instantiation", "Nested rule specialisation", "Equivalent instance pruning", "Backward chaining through derived rules", "Equational transfer", "Scoped rule saturation", "Parameter lifting", "Joint specialisation", "Hypothetical closure", "Guarded congruence", "Scoped rule chaining", "Intermediate implication", "Composite term discovery", "Equational paths", "Joint witness matching", "Linked witness search", "Branch-local terms and equality", "Matching through equations", "Aligned facts", "Collecting definitions", "Sequential discharge", "Premise completion", "Witness refinement", "Bridging equations", "Guarded intermediate terms", "Premise specialisation", "Output specialisation", "Predicate synthesis", "Scoped rule obligations", "Definition matching in both directions", "Nested rule discharge", "Independent case splits", "Conclusion abstraction", "Witness continuation", "Scoped term activation", "Local rule propagation", "Premise term discovery", "Scoped premise selection", "Matching with auxiliary terms", "Witness extension by definition", "Equation-guided term discovery", "Witness elimination and reconstruction", "Casewise witness construction", "Parameter recovery through definitions", "Conditional term propagation", "Open conclusion activation", "Witness sources", "Tracing a witness through a rule", "Matching quantified outputs", "Auxiliary witnesses", "Witness discovery under assumptions", "Guarded predicate abstraction", "Specializing conditional rules", "Constructing witnesses from predicate arguments", "Specializing hypotheses with fresh witnesses", "Conditional predicate abstraction", "Splitting on missing conditions", "Local implication activation", "Abstraction along a premise", "Activation in local cases", "Applying a definition as a rule", "Repackaging local witnesses", "Matching under renamed binders", "Auxiliary term specialization", "Witness-bearing implications", "Answering a challenge by an implication", "Identifying a provisional witness", "Matching operators in premises", "Nested witness propagation", "Equality of complete statements", "Nested witness sources", "Strengthening by retained hypotheses", "Partial specialization of rules", "Specialization after witness elimination", "Binding through intermediate equations", "Predicate abstraction for witness construction", "Predicate specialization under a guard", "Local propagation after abstraction", "Schematic input recovery", "Propagation through dependent premises", "Local names for compound inputs", "Guarded operator specialization", "Casewise conditional rewriting", "Vacuous premise specialization", "Chaining after predicate abstraction", "Nested predicate decomposition", "Abstraction through intermediate rules", "Operation inference from premises", "Demand-guided saturation", "Simultaneous operation inference", "Equality-guarded decomposition", "Chaining scoped witnesses", "Scoped hypothesis transport", "Conditional rewriting modulo equality", "Matching equivalent arguments", "Rewriting after abstraction", "Witnesses from equivalent terms", "Opening relevant witness conclusions", "Refining a conditional proof", "Witness joins with open inputs", "Scope matching with shared witnesses", "Operator synthesis from shared outputs", "Alignment through an intermediate equality", "Strengthening existential outputs", "Nested scopes with local consequences", "Coordinating hidden inputs", "Transport from a repeated argument", "Constructing a shared middle term", "Abstracting a nested condition", "Intermediate expressions from context", "Projecting a condition into successive rules", "Joining evidence through fresh witnesses", "Abstraction over a structured argument", "Constructing terms from guard consequences", "Extending a match to sibling terms", "Scoped case analysis with joint premises", "Abstraction across rule boundaries", "Inferring operations from scoped conditions", "Specialization under dependent assumptions", "Connecting decompositions by equality", "Abstraction over inputs and witnesses", "Chaining after schematic input recovery", "Implication closure under a local challenge", "Joining consequences of opened witnesses", "Reactivating a rule after a conditional subproof", "Terms paired by enabled conclusions", "Strengthening a witness by predicate abstraction", "Abstraction of a nested conclusion", "Composing conditional witnesses", "Exposing an output condition for matching", "Joining output rules through auxiliary equations", "Case splitting with local term activation", "Generalizing a dependency before case analysis", "Holding a witness fixed across inputs", "Term expansion by shared subexpressions", "Local equations and witnesses by cases", "Abstract a witness condition", "Complete operation templates from guard facts", "Intermediate terms after joint abstraction", "Recover compound arguments for a witness", "Witness matching through intermediate facts", "Chaining through alternative arguments", "Chaining with equation instances", "Lifting paired conclusions into larger terms", "Chaining under a shared abstraction", "Abstracting premises with a conclusion", "Choosing a test from related implications", "Conditional closure inside residual premises", "Intersecting witness abstractions", "Consequences of terms built from witnesses", "Witnesses from conditional decompositions", "Independent component scopes", "Rewriting within a predicate abstraction", "Local responses under predicate abstraction", "A common conclusion across branches", "Closing a scope by incompatible equations", "Recovering inputs by conditional rewriting", "Transporting conditions on shared witnesses", "Completing a scope by operator matching", "Retaining constraints in a predicate argument", "Pairing rewrites across shared contexts", "Meeting by reductions on both sides", "Backward matching through an intermediate equality", "Nested alternatives under a shared conclusion", "Sharing an operator across local obligations", "Activating a universally supplied definition", "Matching rules through an intermediate scope", "Conversion under successive binders", "Joining arguments modulo proved equations", "Case analysis on a fresh witness", "Strengthening by a quantified prerequisite", "Feeding derived equations into conditional rules", "Applying a rule through a definition", "Identifying witnesses by equality", "Discharging conditions of a matched rule", "Joining evidence from projected rules", "Completing a witness with local conditions", "Filling witness conditions by cases", "Instantiating local rules under an abstraction", "Splitting a guard in an abstract premise", "Alternatives under a definition", "Interchanging arguments to supply a shared input", "Linking fresh witnesses through a guarded rule", "Composing contexts on a shared argument", "Closing alternatives by incompatibility", "Reusing contexts of fresh witnesses", "Case analysis on an unmet premise", "Reusing intermediate conclusions across conjuncts", "Redistributing arguments across a relation", "Parallel rewriting in a predicate instance", "Recovering rule inputs from local equations", "Inferring witness images from conclusions", "Supplying inputs from a second presentation", "Obtaining a witness for part of an expansion", "Refuting a ground instance by substitution", "Conditional tests as predicate arguments", "Joining witnesses to local implications", "Resolving alternatives through local implications", "Deciding a condition on a fresh output", "Recasting a predicate on equivalent arguments", "Joining inputs across a conditional conclusion", "Varying contexts along shared arguments", "Joining facts across images of a local equality", "Choosing alternatives by rewriting an image", "Comparing certificates using fresh witnesses", "Choosing witnesses under an intermediate condition", "Opening successive witnesses after substitution", "Expanding an input before matching a conclusion", "Closing relations over active subterms", "Reversing a supported equation before reduction", "Joining premises in local scopes", "Specialising derived rules", "Structured premises under alternatives", "Transport through local equations", "Strengthening an induction predicate", "Inferring intermediate terms", "Unfolding definitions during forward search", "Lifting predicate arguments", "Inferring witnesses from shared conditions", "Closing relations under local assumptions", "Unfolding terms for schematic rules"];
 const allowed=new Set(labels),key='ada-milo-v1';
 const bins=[4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4];
 const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000;
 const limited=n=>Math.min(3,n);
 function shape(line){
   // Both entry points use ADA's normalized checking plan. Discard aliases,
   // addresses, heading names and all token spellings. Repeated names only
   // contribute counts within this one statement.
   const source=line.trim().replace(/^(?:theorem|lemma|proposition|corollary|prove|compute|conclude)\b\s*/i,'')
     .replace(/[@#][\w.]+/gu,' ').replace(/!rest\s+\d+\s*/i,'');
   const tokens=source.match(/[\p{L}\p{N}_'′]+|[(),:=\[\]]/gu)||[];
   const words=new Set(['if','then','for','any','there','exists','exist','such','that','and','or','not','iff','is','false','true','implies','contradiction']);
   const names=new Map(),before=new Set(),after=new Set();
   let depth=0,max=0,commas=0,slots=0,calls=0,eq=0,test=0,bound=0,exist=0,logic=0,neg=0,output=false,goalEq=0;
   for(let i=0;i<tokens.length;i++){
     const t=tokens[i],w=t.toLowerCase();
     if(t==='('||t==='['){max=Math.max(max,++depth);continue}
     if(t===')'||t===']'){depth=Math.max(0,depth-1);continue}
     if(t===','){if(!depth)commas++;continue}
     if(t==='='){eq++;if(output)goalEq++;continue}
     if(w==='for'&&tokens[i+1]?.toLowerCase()==='any')bound++;
     if(w==='if'||w==='implies'||t===':')test++;
     if(w==='then'||w==='implies'||t===':')output=true;
     if(w==='exists'||w==='exist')exist++;
     if(['and','or','iff'].includes(w))logic++;
     if(['not','false','contradiction'].includes(w))neg++;
     if(words.has(w)||t===':')continue;
     if(tokens[i+1]==='('||tokens[i+1]==='['){
       calls++;
       if([')',']',','].includes(tokens[i+2]))slots++
     }
     names.set(t,(names.get(t)||0)+1);
     (output?after:before).add(t)
   }
   let common=0,repeats=0;
   for(const [t,n] of names){if(after.has(t)&&before.has(t))common++;if(n>1)repeats++}
   return [bound,test,exist,logic,neg,eq,output?goalEq:eq,slots,max,commas,
     Math.floor(calls/2),Math.floor(names.size/3),common,repeats,
     Math.floor(tokens.length/16),Math.floor(after.size/2)].map(limited)
 }
 function valid(m){
   if(m?.version!==1||!Number.isFinite(Date.parse(m.trainedAt))||!count(m.proofs)||!m.proofs||
      !count(m.editions)||!m.editions||!count(m.paired)||m.paired>m.proofs||
      !count(m.failed)||!count(m.skipped)||!Array.isArray(m.rows)||!m.rows.length||
      m.rows.length!==m.strategies||m.rows.length>labels.length||
      !Array.isArray(m.pairs)||m.pairs.length>10||!m.pairs.every(p=>allowed.has(p.first)&&allowed.has(p.second)&&count(p.count)))return false;
   const v=m.validation;
   if(v!==null&&(!count(v.size)||!v.size||!count(v.hits)||!count(v.baseline)||v.hits>v.size||v.baseline>v.size))return false;
   const seen=new Set();
   let total=0;
   for(const [label,n,hist,links] of m.rows){
     if(!allowed.has(label)||seen.has(label)||!count(n)||!n||
        !Array.isArray(hist)||hist.length!==bins.length||
        !hist.every((h,i)=>Array.isArray(h)&&h.length===bins[i]&&h.every(count)&&h.reduce((a,b)=>a+b,0)===n)||
        !Array.isArray(links)||links.length>labels.length||
        !links.every(([l,k])=>allowed.has(l)&&l!==label&&count(k)&&k>0&&k<=n))return false;
     seen.add(label);total+=n
   }
   return total===m.proofs
 }
 function load(){
   try{
     const raw=localStorage.getItem(key);
     if(raw&&raw.length<=1500000){
       const model=JSON.parse(raw);
       if(valid(model))return model
     }
   }catch{}
   return null
 }
 // Categorical naive Bayes. Shrink sparse strategy counts towards the
 // corpus distribution. Temper the likelihood for correlated features.
 function predictor(rows){
   const global=bins.map(n=>Array(n).fill(1));
   let total=0;
   for(const [,n,hist] of rows){
     total+=n;
     hist.forEach((h,i)=>h.forEach((x,j)=>global[i][j]+=x))
   }
   const weights=rows.map(([label,n,hist,links])=>({
     label,prior:Math.log(n),links,
     log:hist.map((h,i)=>h.map((x,j)=>.65*Math.log((x+5*global[i][j]/(total+bins[i]))/(n+5))))
   }));
   // Each policy decides when to try a method from the shared catalogue.
   return vector=>{
     const scores=[];
     for(const {label,prior,links,log} of weights){
       if(!allowed.has(label))continue;
       let score=prior;
       for(let i=0;i<log.length;i++)score+=log[i][vector[i]];
       const pair=links.find(([name])=>allowed.has(name));
       scores.push({label,score,with:pair?.[0]})
     }
     return scores.sort((a,b)=>b.score-a.score).slice(0,5).map(s=>s.with?[s.label,s.with]:[s.label])
   }
 }
 return {key,allowed,bins,shape,predictor,load,valid,clear:()=>localStorage.removeItem(key)}
})();
