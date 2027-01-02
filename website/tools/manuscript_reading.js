// Keep notes surrounding a naming argument, and ordinary introductions
// inside other proofs. Only the definition's own derivation is omitted.
function definitionProofRow(row){
 return row?.paragraph?.naming && row.steps?.some(step=>!step.comment)
}

// In an axiom-definition the opening list declares the symbols used by
// the law. Keep quantifiers in the law itself. Offsets still refer to
// the complete, editable manuscript.
function definitionLead(row,text){
 if(row?.cmd!=='definition'||row.depth||row.waiting)return;
 const from=citationBody(row).start;
 const prefix=/^Let\s+.+?\s+be\s+such\s+that\s+(?=\S)/iu.exec(text.slice(from));
 if(!prefix)return;
 return {from,to:from+prefix[0].length,words:'',writer:true}
}

// Every surface asks the same question before it typesets a sentence.
// Authored statements have fixed wording. A formula edit in a generated
// proof can retain its surrounding "Suppose that" or "Thus".
function readerSpans(text,marks,env,declaration=false,unit){
 const lead=!unit?.step&&definitionLead(unit?.rows?.[unit.i],text);
 if(!lead)return manuscriptSpans(text,marks,env,declaration,unit);
 const reading=manuscriptSpans(text,marks,env&&{...env,implicit:null},declaration,unit);
 // A native transcript already replaces the entire statement.
 if(env?.writer==='ada'&&reading.length)return reading;
 const spans=reading.filter(s=>s.to<=lead.from||s.from>=lead.to);
 // Uppercase a sentence opener, never a variable or a symbol.
 if(/^(?:for (?:any|all|each)|if|we have|there (?:is|exists))\b/.test(text.slice(lead.to))&&
    !spans.some(s=>s.from===lead.to)){
   lead.words=text[lead.to].toUpperCase();lead.to++
 }
 return spans.concat(lead).sort((a,b)=>a.from-b.from)
}
function manuscriptSpans(text,marks,env,declaration,unit){
 if(declaration)return env?.all?typesetVisible(text,expressionMask(text,marks),[],marks):[];
 const row=unit?.rows?.[unit.i],subject=unit?.step||row;
 const owner=manuscriptAuthorship(subject);
 if(env?.writer==='ada'&&unit){
   const native=writerSituation(unit,marks,env)?.native;
   return native?[native]:[]
 }
 if(!env)return proofDetailEdits(text,marks);
 if(owner||unit?.softList)env=literalNotation(env);
 if(env.writer==='leo'&&subject){
   // Bullets already separate the items. Projecting a generated "and"
   // onto a comma here would make it editable at the next line break.
   if(!unit.step&&owner&&!unit.softList){
     // Use only unchanged parts of the opening the author actually saw.
     // Re-inferring hidden inputs here would change an unfinished theorem.
     const edits=unit.nbPending?.spans??retainedWording(subject,text);
     return typesetReading(text,marks,env,edits)
   }
   if(unit.softList||leoKeepsWords(row.paragraph,subject,owner)){
     if(!unit.step)return leoLiteralSpans(text,marks,env);
     const parts=unit.step.unread?leoPaperMarks(text,marks,env):marks;
     // Manually indented proofs bypass the prefix writer.
     const independent=unit.step.cmd==='assume'&&leoIndependentPremise(text,env);
     if(independent)return typesetReading(text,parts,env,[independent]);
     return leoWrittenSpans(text,parts,env)
   }
 }
 return writerReading(text,marks,env,unit,owner)
}

// Preserve handwritten grouping between operands. The native unary signs
// still use the same argument delimiters as they do in proof steps.
const literalEnvironments=new WeakMap();
function literalNotation(env){
 if(!env?.chosen?.size)return env;
 if(literalEnvironments.has(env))return literalEnvironments.get(env);
 const chosen=new Set(env.chosen);
 for(const token of chosen){
   if(token==='¬[]'&&env.firstOrder?.has(token))continue;
   if(/^(?:\[\]\s*[≠∧∨⇒⇔]\s*\[\]|¬\s*\[\])$/.test(token))chosen.delete(token)
 }
 const literal={...env,chosen,preserveGrouping:true};
 literalEnvironments.set(env,literal);
 return literal
}

function writerReading(text,marks,env,unit,owner){
 const situation=unit&&env.writer?writerSituation(unit,marks,env):null;
 if(situation?.kind==='statement'&&manuscriptWriters[env.writer]?.phrases?.universal&&
    ['theorem','lemma','proposition','corollary','conjecture','axiom'].includes(situation.rows[situation.i].cmd))
   env={...env,universalFrom:situation.from};
 const recap=writerClosingInputs(situation,env);
 if(recap!=null)env={...env,universalFrom:recap};
 text=writerClosing(situation,env)||text;
 const details=proofDetailEdits(text,marks);
 const premises=premiseEdits(text,marks,env,null,unit?.step,unit?.rows?.[unit.i]?.paragraph);
 let edits=premises.filter(e=>!details.some(d=>d.from<e.to&&e.from<d.to)).concat(details);
 if(!owner&&[1,2,3].includes(env.convention)){
   const logic=logicalNotation(text,expressionMask(text,marks),marks,env,unit);
   if(logic.length){
     // Symbolic subformulas retain their binders. Other proof
     // abbreviations take priority over the writer's substitutions.
     edits=edits.filter(e=>!logic.some(p=>p.tex&&p.from<=e.from&&e.to<=p.to||
       p.logicProseEnd&&p.from<=e.from&&e.to<=p.logicProseEnd));
     edits=edits.concat(logic.filter(p=>!edits.some(e=>e.from<p.to&&p.from<e.to)))
   }
 }
 if(situation)writeSituation(situation,env,edits);
 if(unit?.nbPending)nbLeoKeepWords(unit,unit.nbPending,edits);
 return typesetReading(text,marks,env,edits)
}

// At this point wording is final. Only place math, spacing and punctuation.
function typesetReading(text,marks,env,edits){
 let masked=expressionMask(text,marks);
 if(edits.length){
   const chars=masked.split('');
   for(const e of edits){chars.fill(' ',e.from,e.to);if(e.words&&e.from<e.to)chars[e.from]=','}
   masked=chars.join('')
 }
 const spans=visualSpans(text,masked,env,marks);
 for(const span of spans)if(displayBlock(span.tex,true)&&/[.,;:]/.test(text[span.to]||'')){
   span.stop=text[span.to++]
 }
 if(!edits.length)return spans;
 return spans.filter(s=>!edits.some(e=>e.from<s.to&&e.to>s.from)).concat(edits).sort((a,b)=>a.from-b.from||a.to-b.to)
}

// A saved projection is a list of [start, end, spelling index]. Never
// accept display text from a file. Validate each index against its source
// again on reading, after the owning sentence fingerprint was checked.
// These indexes are part of the file format. Append new choices at the end.
const retainedSpellings=[
 'If','if','The following always holds: ',
 'Assuming the Law of Excluded Middle, the following always holds: ',
 ' and ', ', ', ' or ', ' implies ', ' iff ', 'if ', 'If ', ', then ', ' then ',
 'and','or','iff','implies','then','', ' ', 'For any ', 'for any ', ', then'
];
function allowedSpelling(source,word){
 const raw=source.trim(),value=word.trim();
 if(!raw)return ['','if',',',', then','then'].includes(value.toLowerCase());
 if(/^(?:[(\s]+|[)\s]+)$/.test(raw))return !value;
 if(/^(?:,|and|∧)$/i.test(raw))return value===','||value==='and';
 if(/^(?:∨|or)$/i.test(raw))return value==='or';
 if(/^(?:⇔|iff)$/i.test(raw))return value==='iff';
 if(/^(?:⇒|implies|then)$/i.test(raw))return /^(?:implies|,?\s*then)$/.test(value);
 if(/^if(?: we are given)?$/i.test(raw))return /^if$/i.test(value);
 // An implicit opening may abbreviate a declaration list, never a formula.
 const lead=/^for (?:any|all)\s+(.+?)(?:,?\s+(if(?: we are given)?|we have|if Law of Excluded Middle then))?$/i.exec(raw);
 if(!lead||!/^([\p{L}\p{N}_′']+(?:\([, ]*\))?)(?:(?:,\s*| and )[\p{L}\p{N}_′']+(?:\([, ]*\))?)*,?$/u.test(lead[1]))return false;
 const ending=lead[2]?.toLowerCase();
 if(ending==='if law of excluded middle then')return word===retainedSpellings[3];
 if(ending?.startsWith('if'))return /^if$/i.test(value);
 return word===retainedSpellings[2]
}
function retainWording(text,spans){
 const reading=[];
 for(const {from,to,words} of spans){
   const code=retainedSpellings.indexOf(words);
   if(code>=0&&allowedSpelling(text.slice(from,to),words))reading.push([from,to,code])
 }
 return reading
}
function retainedWording(subject,text){
 const reading=active.displays.leoAuthored?.[subject.line.from]?.reading;
 const edits=[];
 let end=0;
 for(const [from,to,index] of reading||[]){
   const words=retainedSpellings[index];
   if(words===undefined||from<end||to<from||to>text.length||!allowedSpelling(text.slice(from,to),words))return [];
   edits.push({from,to,words});end=to
 }
 return edits
}
