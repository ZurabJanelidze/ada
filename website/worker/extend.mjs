// Shared by the editor and the catalogue. All mathematical content is ordinary
// editable ADA. A source tag confers no proof status and installs no imports.
export const ADAExtend=(()=>{
 const fail=message=>{throw Error(message)};
 const lower=s=>s.replace(/^(For any|If |There exists|We have)/,v=>v.toLowerCase());
 const upper=s=>s.replace(/^(for any|if |there exists|we have)/,v=>v[0].toUpperCase()+v.slice(1));
 const namePart=/^([\p{L}_][\p{L}\p{M}\p{N}_′']*)(?:\((,*)\))?$/u;
 const words=/[\p{L}_][\p{L}\p{M}\p{N}_′']*/gu;
 const heading=/^(Formulators?|Notation|Axiom-Definition|Theorem-Definition|Definition|Axiom|Theorem|Proposition|Lemma|Corollary|Conjecture)\s+(\d+\.\d+)(?:\s+\((.*)\))?\.\s+(.+)\.$/i;
 function parametersOf(text){
   const parts=text.replace(/\s+/g,'').split(/,(?!,*\))/);
   for(const p of parts)if(!namePart.test(p))fail('Use simple prefix formulators such as P(), f(,) or a. Cannot abstract '+p+'.');
   return parts
 }
 function read(source){
   const parameters=[],conditions=[],units=[],seen=new Set(),ids=new Set();
   let unit,started=false;
   function parameter(p){
     const key=namePart.exec(p)[1];
     if(seen.has(key))fail('This version requires distinct formulator names. Check '+key+'.');
     seen.add(key);parameters.push(p)
   }
   for(const raw of source.split(/\r?\n/)){
     const line=raw.trim();
     if(!line||/^ *\t|^\s*(?:#|\/\/)/.test(raw))continue;
     if(/^Theory\b/i.test(line)){
       if(started)fail('Choose a single self-contained theory.');
       started=true;continue
     }
     if(!started)fail('Begin the source with a Theory heading.');
     const match=heading.exec(line);
     if(!match){
       if(!unit||unit.closed)fail('Use numbered declarations and explicit proofs. Check “'+line.slice(0,48)+'”.');
       const prose=line.replace(/^Proof\.\s*/i,'');
       if(prose)unit.proof.push(prose);
       unit.closed=/\bQED\.?$/i.test(prose);
       continue
     }
     if(unit&&!unit.closed)fail('Finish the explicit proof of '+unit.number+' first.');
     const [,kind,number,title='',text]=match;
     if(ids.has(number))fail('Duplicate declaration '+number+'.');
     ids.add(number);
     if(/^Conjecture$/i.test(kind))fail('A conjecture cannot supply a proved result.');
     unit=null;
     if(/^(Formulators?|Notation)$/i.test(kind)){
       parametersOf(text).forEach(parameter);continue
     }
     if(/Definition$/i.test(kind)){
       const d=/^([\p{L}_][\p{L}\p{M}\p{N}_′']*)(?:\(([^()]*)\))?\s*=\s*(.+)$/u.exec(text);
       if(!d)fail('Use an explicit prefix equality for definition '+number+'.');
       const args=d[2]?d[2].split(',').map(x=>x.trim()):[];
       if(args.some(x=>!namePart.test(x)||x.includes('(')))fail('Check the formal arguments of '+number+'.');
       parameter(d[1]+(args.length?'('+','.repeat(args.length-1)+')':''));
       conditions.push({kind,number,title,text:args.length?'for any '+args.join(', ')+', we have '+text:text});
       if(/^Theorem-/i.test(kind))unit={number,proof:[]};
       continue
     }
     if(/^Axiom$/i.test(kind)){conditions.push({kind,number,title,text:lower(text)});continue}
     unit={kind,number,title,text:lower(text),proof:[],p:parameters.length,c:conditions.length};
     units.push(unit)
   }
   if(unit&&!unit.closed)fail('Finish the explicit proof of '+unit.number+' first.');
   if(!units.length)fail('Choose a theory with at least one explicitly proved result.');
   return {parameters,conditions,units}
 }
 function inspect(source){
   const {parameters,units,conditions}=read(source);
   return {parameters,targets:units.map(({number,title})=>({number,title})),assumptions:conditions.length}
 }
 function compile({source,title='',publicationId='',version='',target,number,name}){
   if(!/^\d+\.\d+$/.test(number))fail('Choose a theorem number in the receiving theory.');
   const data=read(source);
   const all=target==='all',end=all||!target?data.units.at(-1):data.units.find(u=>u.number===target);
   if(!end)fail('Choose an existing conclusion.');
   const units=data.units.slice(0,data.units.indexOf(end)+1);
   const parameters=data.parameters.slice(0,end.p),conditions=data.conditions.slice(0,end.c);
   // A generated theorem can itself occur in a later extension. Keep the
   // new binders distinct from every spelling already used in B.
   const used=new Set(source.match(words));
   const heads=parameters.map(p=>namePart.exec(p)[1]);
   let suffix='Var';
   while(heads.some(n=>used.has(n+suffix)))suffix+='Var';
   const keys=new Map(heads.map(n=>[n,n+suffix]));
   const rename=text=>text.replace(words,key=>keys.get(key)||key);
   const args=parameters.map(rename).join(', '),assumptions=conditions.length;
   const premises=conditions.map(c=>'('+rename(c.text)+')').join(', ');
   const result=(all?units:[end]).map(u=>'('+rename(u.text)+')').join(' and ');
   const statement=(args?'for any '+args+', ':'')+(premises?'if '+premises+' then ':args?'we have ':'')+result;
   const label=String(name||'Extension of '+(title||'the source theory')).replace(/[()\r\n\t\u2028\u2029]/g,' ').replace(/\s+/g,' ').trim().slice(0,160);
   const header='Theorem '+number+(label?' ('+label+')':'')+'. '+upper(statement)+'.';
   const ref=n=>'['+number+'.'+n+']',refs=new Map(),proof=[];
   function bind(row,ref){
     refs.set(row.number,ref);
     if(row.title)refs.set(row.title,ref)
   }
   const local=args||premises;
   if(local)proof.push(ref(1)+' '+(args?'Let '+args+(premises?' be such that '+premises:' be arbitrary'):'Assume '+premises)+'.');
   conditions.forEach((c,i)=>bind(c,ref(1)+'#'+(parameters.length+i+1)));
   let count=proof.length;
   for(const row of units){
     const steps=row.proof.join(' ').replace(/\s*QED\.?$/i,'').split(/\.\s+/).map(s=>s.trim().replace(/\.$/,'')).filter(Boolean);
     if(!steps.length)fail('Supply the explicit proof of '+row.number+'.');
     const offset=count;
     const part=steps.map((step,i)=>{
       const last=i===steps.length-1;
       let v=step.replace(/^\[\d+\.\d+\.\d+\]\s*/,'');
       v=v.replace(/\[(\d+\.\d+)\.(\d+)\]/g,(_,id,k)=>{
         if(id!==row.number||+k<1||+k>i)fail('Check the step reference '+_+' in '+row.number+'.');
         return ref(offset+Number(k))
       });
       v=v.replace(/\b(by|as in)\s+([^:]+?)(?=\s+with\s+|\s*:|$)/gi,(whole,mode,cite)=>{
         if(/^\[/.test(cite))return whole;
         const key=cite.trim().replace(/^(?:Theorem|Axiom|Theorem-Definition|Axiom-Definition|Definition|Proposition|Lemma|Corollary)\s+(?=\d+\.\d+$)/i,'');
         if(!refs.has(key))fail('Cannot resolve “'+cite+'” in '+row.number+'. Use an earlier local theorem or an explicit step.');
         return mode+' '+refs.get(key)
       });
       count++;
       return ((last||/^\[/.test(step))?ref(count)+' ':'')+rename(v)+'.'
     });
     proof.push(part.join(' '));bind(row,ref(count))
   }
   if(all&&units.length>1)proof.push('Conclude '+result+'.');
   if(local)proof.push('We have shown that '+statement+'.');
   proof.push('QED.');
   const src=String(title||'local theory').replace(/\s+/g,' ').trim().slice(0,145);
   if(publicationId&&!/^[\w-]{1,128}$/.test(publicationId))fail('Invalid publication identifier.');
   const stamp=all?'all':end.number;
   const tag=publicationId?'# Extends ['+publicationId+'] '+stamp+' · ':'# Local extension · ';
   const info=tag+src+(/^v?\d+$/.test(version)?' v'+String(version).replace(/^v/,''):'');
   return {text:[info,header,...proof].join('\n'),statement,parameters,assumptions,target:stamp}
 }
 return {compile,inspect}
})();
