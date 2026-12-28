// Prepare each imported proof once, in the citation namespace already
// resolved by refreshImports. Only its public declarations enter other plans.
function editorDepthPlans(declarations){
 const byAlias=new Map(declarations.map(d=>[d.alias,d]));
 const contexts=new Map(),plans=new Map();
 for(const item of importList()){
   const {alias:id,branch,replayLines}=item;
   // checkLineage puts prerequisites first. Older snapshots may list only
   // direct parents. Local file imports without a lineage see earlier files.
   const parents=item.parents??(item.inherited?[]:contexts.keys());
   const context=new Set();
   for(const alias of parents){
     for(const entry of contexts.get(alias)||[])context.add(entry);
     if(byAlias.has(alias))context.add(byAlias.get(alias))
   }
   const imports=[...context];
   contexts.set(id,imports);
   if(item.python||item.useBoolean)continue;
   plans.set(id,{id,imports,branch,replayLines})
 }
 return plans
}
