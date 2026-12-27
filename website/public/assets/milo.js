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
 // Keep a structural identity for the cited rule. Replace every ordinary
 // name by its first-occurrence index, including repeated parameters. The
 // model stores only a compact key. A collision can affect ordering only.
 const logical=new Set('if then for any there exists exist is some such that and or not iff implies we have false true contradiction'.split(' '));
 const lex=line=>line.replace(/^\s*(?:theorem|lemma|proposition|corollary|conclusion|conclude|prove|compute)\b\s*/i,'')
   .replace(/[@#][\w.]+/gu,' ').match(/[\p{L}\p{M}\p{N}_'′]+|[^\s]/gu)||[];
 function theoremKey(line){
   const names=new Map();
   let a=2166136261,b=5381;
   for(let t of lex(line)){
     const word=t.toLowerCase();
     if(logical.has(word))t=word;
     else if(!/^[(),:=\[\]∃∀∧∨⇒⇔¬↦%]$/u.test(t)){
       if(!names.has(t))names.set(t,names.size);
       t=String(names.get(t))
     }
     for(let i=0;i<=t.length;i++){
       const x=i===t.length?0:t.charCodeAt(i);
       a=Math.imul(a^x,16777619);
       b=Math.imul(b,33)^x
     }
   }
   return [a,b].map(n=>(n>>>0).toString(16).padStart(8,'0')).join('')
 }
 // The strategy model combines several connectives in one count. Distinguish
 // them when predicting which earlier statements a proof might use.
 const signs=[/\biff\b|⇔/gi,/\band\b|∧/gi,/\bor\b|∨/gi,/\bimplies\b|⇒/gi,/\bthere is some\b|∃/gi,/\bfor any\b|∀/gi];
 const theoremWidth=bins.length+signs.length;
 function theoremFeatures(line){
   return shape(line).concat(signs.map(re=>limited(line.match(re)?.length||0)))
 }
 // Inspect the same notation in both statements while they are in memory.
 // Persist only how many operators the two statements have in common and
 // how many other operators the proposed theorem introduces.
 function theoremOperators(line){
   const ts=lex(line);
   return new Set(ts.filter((t,i)=>(ts[i+1]==='('||ts[i+1]==='[')&&!logical.has(t.toLowerCase())))
 }
 const overlapBins=17;
 function theoremOverlap(goal,other){
   if(!goal.size||!other.size)return 0;
   let shared=0;
   for(const t of other)if(goal.has(t))shared++;
   return 1+4*limited(shared)+3-limited(other.size-shared)
 }
 function validTest(v,max){
   return v===null||!!v&&count(v.size)&&v.size>0&&v.size<=max&&count(v.hits)&&v.hits<=v.size&&
     count(v.baseline)&&v.baseline<=v.size
 }
 function validGraph(g){
   if(!g||!count(g.editions)||!g.editions||!count(g.proofs)||g.proofs<g.editions||
      !count(g.edges)||g.edges<g.proofs||!Array.isArray(g.rows)||g.rows.length>g.edges||
      !validTest(g.validation,g.proofs))return false;
   const seen=new Set();
   let total=0;
   for(const row of g.rows){
     if(!Array.isArray(row)||row.length!==3)return false;
     const [id,n,h]=row;
     if(typeof id!=='string'||!/^[a-f0-9]{16}$/.test(id)||seen.has(id)||!count(n)||!n||n>g.proofs||
        !Array.isArray(h)||h.length!==theoremWidth||
        !h.every(v=>Array.isArray(v)&&v.length===4&&v.every(count)&&v.reduce((a,b)=>a+b,0)===n))return false;
     seen.add(id);
     total+=n
   }
   if(g.overlap!==undefined&&(!Array.isArray(g.overlap)||g.overlap.length!==overlapBins||
      !g.overlap.every(pair=>Array.isArray(pair)&&pair.length===2&&count(pair[0])&&
        Number.isSafeInteger(pair[1])&&pair[1]>=pair[0]&&pair[1]<=g.proofs*1000000)||
      g.overlap.reduce((n,p)=>n+p[0],0)!==g.edges))return false;
   return total===g.edges
 }
 // Compare direct citation frequencies conditioned on the features of the
 // goal. Shrink small samples towards the corpus. Closely related features
 // (e.g. quantifier count and statement length) share part of their weight.
 function theoremRanker(rows,overlap){
   const base=Array.from({length:theoremWidth},()=>[1,1,1,1]);
   let total=4;
   for(const [,n,h] of rows){
     total+=n;
     h.forEach((bins,i)=>bins.forEach((v,k)=>base[i][k]+=v))
   }
   const weights=new Map(rows.map(([id,n,h])=>[id,{
     prior:Math.log(n),
     gain:h.map((bins,i)=>bins.map((v,k)=>.55*Math.log((v*total/base[i][k]+6)/(n+6))))
   }]));
   // Compare the citation rate in each overlap class with the rate across
   // all available patterns. A rare class gets a prior of one typical hit.
   const rate=overlap?(total-4)/overlap.reduce((n,p)=>n+p[1],0):1;
   const lift=overlap?.map(([hits,seen])=>Math.log((hits+1)/(seen*rate+1)));
   return (features,available,limit=5,context)=>{
     const top=[];
     let index=0;
     for(const id of available){
       const item=weights.get(id),bin=context?.[index++];
       const bonus=lift?.[bin]||0;
       // A novel statement can be relevant if the kind of operator overlap
       // it exhibits was informative in previous proofs.
       if(!item&&!(bin>=5&&bonus>0))continue;
       let score=(item?.prior??0)+bonus;
       if(item)for(let i=0;i<features.length;i++)score+=item.gain[i][features[i]];
       if(top.length===limit&&score<=top.at(-1).score)continue;
       let at=top.length;
       while(at&&score>top[at-1].score)at--;
       top.splice(at,0,{id,score});
       if(top.length>limit)top.pop()
     }
     return top.map(r=>r.id)
   }
 }
 // Only the current scope supplies references. When several available
 // theorems have the same pattern, prefer one sharing operators with the
 // goal. These transient spellings never enter the saved model.
 function theoremPredictor(graph){
   const rank=theoremRanker(graph.rows,graph.overlap);
   const recent=new Map();
   return (goal,candidates)=>{
     const representatives=new Map(),shared=theoremOperators(goal);
     for(const [ref,line] of candidates){
       let entry=recent.get(line);
       if(!entry){
         entry={id:theoremKey(line),ops:theoremOperators(line)};
         if(recent.size>=4096)recent.delete(recent.keys().next().value);
         recent.set(line,entry)
       }
       const overlap=theoremOverlap(shared,entry.ops);
       const previous=representatives.get(entry.id);
       if(!previous||overlap>previous.overlap)representatives.set(entry.id,{ref,overlap})
     }
     const context=Array.from(representatives.values(),r=>r.overlap);
     return rank(theoremFeatures(goal),representatives.keys(),5,context).map(id=>representatives.get(id).ref)
   }
 }
 function valid(m){
   if(m?.version!==1||!Number.isFinite(Date.parse(m.trainedAt))||!count(m.proofs)||
      (m.theorems!==undefined&&(!validGraph(m.theorems)||m.theorems.editions>m.editions))||
      (!m.proofs&&!m.theorems)||
      !count(m.editions)||!m.editions||!count(m.paired)||m.paired>m.proofs||
      !count(m.failed)||!count(m.skipped)||!Array.isArray(m.rows)||!!m.rows.length!==!!m.proofs||
      m.rows.length!==m.strategies||m.rows.length>labels.length||
      !Array.isArray(m.pairs)||m.pairs.length>10||!m.pairs.every(p=>allowed.has(p.first)&&allowed.has(p.second)&&count(p.count)))return false;
   if(!validTest(m.validation,m.proofs))return false;
   const seen=new Set();
   let total=0;
   for(const row of m.rows){
     if(!Array.isArray(row)||row.length!==4)return false;
     const [label,n,hist,links]=row;
     if(!allowed.has(label)||seen.has(label)||!count(n)||!n||
        !Array.isArray(hist)||hist.length!==bins.length||
        !hist.every((h,i)=>Array.isArray(h)&&h.length===bins[i]&&h.every(count)&&h.reduce((a,b)=>a+b,0)===n)||
        !Array.isArray(links)||links.length>labels.length||
        !links.every(pair=>Array.isArray(pair)&&pair.length===2&&allowed.has(pair[0])&&pair[0]!==label&&count(pair[1])&&pair[1]>0&&pair[1]<=n))return false;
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
 return {key,allowed,bins,shape,predictor,theoremKey,theoremFeatures,theoremOperators,theoremOverlap,overlapBins,theoremRanker,theoremPredictor,load,valid,clear:()=>localStorage.removeItem(key)}
})();
