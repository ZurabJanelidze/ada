// Notebook edits one logical manuscript line at a time. The saved file still
// uses the source editor's own comments, structural headings and commands.
// One manuscript row may contain several independently aligned lines.
// Neither of these whitespace characters splits a CodeMirror paragraph.
const nbSoftBreak='\u200a',nbLineIndent='\u2003';
// Continue only the item containing the split. Read the live buffer so
// rapid Shift+Enter presses do not depend on the next page layout.
function nbContinuedBullet(edit,at){
 const before=edit.node.textContent.slice(0,at);
 let start=before.lastIndexOf(nbSoftBreak)+1;
 const soft=start>0;
 if(!soft){
   // A numbered proof line can itself start with a list marker.
   if(edit.node.dataset.kind!=='proof'||edit.context.explicitComment||!nbSquareInput(edit.context))return '';
   start=before.match(nbOpener)?.[0].length||0
 }
 const marker=leoSoftBullet(before.slice(start))?.[0];
 if(!marker)return '';
 // Use the layout scanner at both positions. A minus sign inside a
 // formula is literal and a split within a formula stays a plain break.
 const markers=leoSoftBullets(before+nbSoftBreak+marker);
 return markers.at(-1)&&(!soft||markers.at(-2))?marker:''
}
// A third em space at a paragraph start suppresses the automatic
// indent. Keep this override out of the editable text and clipboard.
const nbFlushLeft=nbLineIndent.repeat(3);
function nbFlushOffset(raw){
 if(!raw.includes(nbFlushLeft))return -1;
 const at=raw.match(/^ *#[ \t]*/)?.[0].length||0;
 return raw.startsWith(nbFlushLeft,at)?at:-1
}
const nbLayoutClipboard='application/x-ada-notebook-lines';
// The em spaces at the start of a manual line select its alignment.
// Keep those controls in the private Notebook format only. In particular
// two tabs in plain text can turn a formula into code when pasted.
function nbClipboardLines(text){
 return text.split(/[\n\u200a]/).map(line=>{
   const prefix=line.match(/^[ \t]*(\u2003{1,3})/);
   return {indent:prefix?.[1].length||0,body:prefix?line.slice(prefix[0].length):line}
 })
}
function nbPlainLayout(text){
 return nbClipboardLines(text).map(line=>line.body).join('\n')
}
function nbCopyLayout(data,text){
 const lines=nbClipboardLines(text),plain=lines.map(line=>line.body).join('\n');
 data.setData('text/plain',plain);
 // Rich editors can preserve centering and indentation without tabs or
 // Markdown hard-break escapes. Use text nodes for all manuscript text.
 if(lines.length>1||lines[0].indent){
   const container=document.createElement('div');
   for(const {indent,body} of lines){
     const block=document.createElement('div');
     if(indent===2)block.style.textAlign='center';
     if(indent===1)block.style.textIndent='1.5em';
     if(body)block.textContent=body;
     else block.append(document.createElement('br'));
     container.append(block)
   }
   data.setData('text/html',container.innerHTML)
 }
 // Distinguish a soft break from a paragraph on paste back into Notebook.
 if(text!==plain)data.setData(nbLayoutClipboard,text)
}
function nbPasteLayout(data){
 const plain=data.getData('text/plain'),layout=data.getData(nbLayoutClipboard);
 return layout&&nbPlainLayout(layout)===plain.replace(/\r\n?/g,'\n')?layout:plain
}
const nbEmptyComment=/^ *#[ \t]*$/;
// The tab protects a literal leading hash after the margin hash is erased.
const nbLeadingHash=/^ *\t#/;
function nbMarginMark(row){
 const raw=row.line.text;
 if(row.cluster?.formal)return false;
 return !!row.cluster?.title||nbProseLine(raw)&&!nbLeadingHash.test(raw)
}
function nbWithoutMargin(row){
 const raw=row.line.text;
 if(row.cluster?.title)return notebookRead(raw);
 const body=tabComment.test(raw)?raw.replace(tabComment,''):nbCommentBody(raw);
 return body.startsWith('#')?'\t'+body:body
}
function nbCommentBody(line){
 return line.replace(/^ *#[ \t]*/,'')
}
function notebookRead(line){
 const native=nbTeXSource(line);
 if(native!==null)return native;
 const marker=clusterMarker(line);
 if(marker)return marker.closing?'End '+marker.kind+(marker.formal?'.':''):marker.kind+' '+marker.title;
 if(tabComment.test(line)){
   const text=line.replace(tabComment,'');
   return nbDisplayBody(text)??text
 }
 return nbCommentBody(line)
}

// Tab-prefixed prose in older manuscripts keeps its original storage until
// edited. Displayed formulas, reservations and proof openers have separate roles.
function nbProseLine(line){
 if(!line||reserveStart.test(line))return false;
 if(/^ *#/.test(line))return !clusterMarker(line)&&!/^ *#+\s*@(?:use|imports|displays|cover|rule|proofs)\b/i.test(line);
 if(!tabComment.test(line))return false;
 const text=line.trim();
 if(!text||nbOpener.test(text)||nbArgumentDraft(line)||nbDisplayBody(text)!==null)return false;
 return !/^(?:\$\$[\s\S]*\$\$|\$[^$]*\$|\\\[[\s\S]*\\\]|\\\([\s\S]*\\\))[.,;]?$/.test(text)
}
// Only prose can acquire quotation marks. In particular quoted Xy-pic
// node references, unfinished math and marked ADA expressions stay literal.
function nbProseQuotes(text){
 if(!text.includes('"'))return text;
 const chars=text.split('');
 for(const part of headingPieces(text)){
   if(part.latex!==undefined||part.ada!==undefined||part.literal)continue;
   for(let i=part.from;i<part.to;i++){
     if(chars[i]==='\\'){
       if(chars[i+1]==='['||chars[i+1]==='(')break;
       i++;continue
     }
     if(chars[i]==='$')break;
     if(chars[i]!=='"')continue;
     chars[i]=!i||/[\s([{—–“‘:]/.test(chars[i-1])?'“':'”'
   }
 }
 return chars.join('')
}
function nbQuoteEntry(entry){
 return entry.category==='comment'&&nbProseLine(entry.line)||entry.kind==='section'||entry.kind==='subsection'
}

function notebookHeading(text){
 const m=/^ *(?:End +)?(Section|Subsection|Supercluster|Cluster|Subcluster)(?=[:\s]|\.$|$)[:.]?/i.exec(text);
 if(!m)return null;
 const kind=headingNames[m[1].toLowerCase()]||clusterKinds.find(k=>k.toLowerCase()===m[1].toLowerCase());
 const tail=text.slice(m[0].length).trim();
 if(/^ *End /i.test(m[0]))return !tail?{kind,closing:true,prefix:m[0]}:null;
 let title=tail.replace(/(?::|(?<=\))\.)$/,'').trimEnd();
 // Strip a single optional wrapper, retaining parentheses inside the title.
 if(title.startsWith('(')&&title.endsWith(')')){
   let depth=0;
   for(let i=0;i<title.length;i++){
     if(title[i]==='(')depth++;
     if(title[i]===')'&&--depth===0){
       if(i===title.length-1)title=title.slice(1,-1).trim();
       break
     }
   }
 }
 return {kind,title,prefix:m[0]}
}

// A custom label's stop belongs to the prefix of its command. A citation
// such as “Step (7)” or “Step Identity argument” has no colon.
const nbCustomLabel=/Step\s*:\s*(?:\(\d+\)|[^\s.(][^.\n]*)\./;
const nbRegularLabel=/\[(?:\d+\.)+\d+\]|Step\s+\d+(?:\.\d+)*[.:]?|\((?:Assumption|Conclusion|Argument|Goal|Step)(?:\s+\d+)?\)/;
const nbStepPrefix=new RegExp('^\\s*(?:(?:'+nbRegularLabel.source+'|'+nbCustomLabel.source+')\\s*)?','i');
const nbPendingCustom=new RegExp('(?:^|\\.\\s+)((?:Next\\s*,\\s*)?'+nbCustomLabel.source+')\\s*$','i');
// Check a complete command word, including the editor's own compound step
// vocabulary. E.g. "The" and "Theorems" are prose, "Theorem" starts a claim.
// These lexical cues select paragraph styles only. Incomplete proof text
// remains editable without consulting the clause parser or a proof result.
// The paragraph supplies its editing style even in older documents whose
// default writer differs. The editor never needs the owner of a proof.
function nbSquareInput(context,owner=active){return !!context?.squareProof||owner?.displays?.writer==='leo'}
function notebookLead(text,proof=false){
 const heading=notebookHeading(text);
 if(heading)return {kind:heading.kind==='Subsection'?'subsection':'section',prefix:heading.prefix,heading};
 if(/^ *Reserve\s*:/i.test(text))return {kind:'statement',prefix:text.match(reserveStart)[0],cmd:'reserve'};
 if(isComment(text)||!text.trim())return null;
 const before=text.match(nbStepPrefix)[0],body=text.slice(before.length);
 if(intuition.test(body))return {kind:'comment',prefix:'',cmd:'intuition'};
 if(proof){
   const goal=leoGoalLead(body);
   if(goal)return {kind:'proof',prefix:before+goal,cmd:'goal'}
 }
 const create=body.match(/^Create\s+a\s+theorem(?=[.\s]|$)/i);
 if(create)return {kind:'statement',prefix:before+create[0],cmd:'create'};
 const equivalence=body.match(/^We\s+(?:always\s+have|define)\s*:/i);
 if(equivalence)return {kind:'proof',prefix:before+equivalence[0]};
 const phrase=body.match(goalLead)||body.match(namedProofLead)||body.match(nextLead)||body.match(completesLead)||
   body.match(/^(?:Now\s+(?:let|assume)|Let|Suppose(?:\s+that)?|Assume\s+(?:furthermore|further|moreover|we\s+are\s+given))(?=[:.\s,]|$)/i)
   ||body.match(closeLead)||body.match(choiceLead)||body.match(easyLead)||body.match(restLead);
 if(phrase)return {kind:'proof',prefix:before+phrase[0]};
 // A heading with a final stop may already have a number and/or title.
 // Keep the same distinction between titles and parenthesised operands
 // that the editor makes when parsing a manuscript.
 const labelledHead=sourceHeading(body);
 const word=labelledHead?.command||normalizeSimilarly(body.replace(/\.(?=\s|$)/,' ')).match(commandPattern)?.[0];
 if(!word){
   const cmd=proof&&leoStarter(body);
   return cmd?{kind:'proof',prefix:before+body.match(/^\S+/)[0],cmd}:null
 }
 const cmd=commandKey(word),name=labelledHead?null:unnumbered(body.replace(/\.$/,''));
 const end=labelledHead?.end||name?.to||definitionPrefix(body)?.end||word.length;
 const kind=isRoot(cmd)?'chapter':
   ['notation','theorem','proposition','lemma','corollary','axiom','definition','introduce','goal','conjecture','conclusion','inherit','extract from theory'].includes(cmd)?'statement':'proof';
 return {kind,prefix:before+body.slice(0,end),cmd,labelled:!!labelledHead}
}
function notebookKind(text){
 return notebookLead(text)?.kind||(text.trim()?'comment':'other')
}
function notebookPrefix(text){
 return notebookLead(text)?.prefix||''
}

function notebookWrite(text,originalLine=''){
 const prior=notebookRead(originalLine);
 if(text===prior)return originalLine;
 if(!text.trim())return '';
 // Users may still paste native source or explicitly force prose with #.
 if(isComment(text))return text;
 const lead=notebookLead(text),old=clusterMarker(originalLine);
 const marker=originalLine.match(/^(?: *\t| *#[ \t]*| *\/\/[ \t]*)/);
 // Editing a comment that quotes a command should not turn its example
 // into an assumption merely because its hidden marker has disappeared.
 if(marker&&!old&&(!lead||!lead.heading&&notebookLead(prior)?.kind===lead.kind))return marker[0]+text;
 if(lead?.heading){
   const {kind,closing}=lead.heading;
   let {title}=lead.heading;
   const legacy=kind==='Supercluster'||old?.kind===kind&&!old.formal;
   if(closing)return legacy?'# End '+kind:'End '+kind+'.';
   // In a printed subsection title the author may keep the visible
   // parentheses around a caption, e.g. ## Subsection ((Diagonals)):.
   if(old?.title?.startsWith('(')&&old.title.endsWith(')')){
     const visible=text.slice(lead.prefix.length).trim();
     if(visible==='('+title+')')title=visible
   }
   if(!legacy)return title?kind+' ('+title+').':text.trim();
   const hashes=originalLine.match(/^ *#+/)?.[0]||(kind==='Subsection'?'##':'#');
   return title?hashes+' '+kind+' ('+title+'):':hashes+' '+text.trim()
 }
 if(lead)return text;
 // Preserve the role of an existing bare expression or shorthand step.
 if(originalLine.trim()&&!isComment(originalLine)&&!notebookLead(prior))return text;
 return '# '+text
}

// A paragraph proof already has a printed "Proof." in the PDF. Require that
// same opener when writing in Notebook. Store only the deduction sentences so
// the source parser, citations, checker and PDF keep their ordinary meanings.
const nbOpener=/^[^\S\u200a\u2003]*Proof\.[^\S\u200a\u2003]*/i;
const nbExtraProofSpace=/^([ \t]*Proof\.)[ \t\u00a0]{2,}/i;
// Before the first deduction, the opener is stored as a tab-prefixed
// draft. A # comment quoting exactly the same words is ordinary prose.
function nbProofDraft(line){
 return tabComment.test(line)&&nbOpener.test(line)
}
// A tab keeps a draft out of numbering and proof scope, including after
// reopening the notebook. A leading # still means ordinary commentary.
function nbArgumentDraft(line){
 return tabComment.test(line)&&/^\s*Argument\b/i.test(line)
}
function nbFollowsResult(rows,i,hidden){
 for(let j=i-1;j>=0;j--){
   const row=rows[j];
   if(hidden.has(row))continue;
   if(row.cluster)return false;
   if(row.line.text.trim()&&!isComment(row.line.text))
     return proofClaim(row)||row.cmd==='conjecture'
 }
 return false
}
function nbFirstProofRow(group){
 return group?.steps.find(s=>!s.comment||s.announcement||s.sectionMarker&&!s.sectionMarker.closing)?.physical
}
function nbContext(doc,i){
 const rows=structure(doc).rows,row=rows[i],prior=rows[i-1];
 const group=row?.paragraph;
 // A goal announcement or part title can carry the first "Proof." even
 // though neither is a deduction. Later paragraphs resume without it.
 const first=nbFirstProofRow(group);
 const explicitOpener=row.steps?.[0]?.argumentMarker==='header';
 const opening=first===i&&!row.cluster&&!explicitOpener&&!!nbBodyField(rows[group.start-1]);
 let ongoing=group&&first!=null&&first<=i;
 // A trailing part heading or blank before the next theorem can still be
 // outside the parser's range while typing its first deduction.
 if(!group){
   let part=false;
   for(let j=i-1;j>=0;j--){
     const p=rows[j],line=p.line.text;
     if(p.paragraph){
       ongoing=!p.paragraph.closed&&!p.paragraph.interrupted&&p.paragraph.steps.some(s=>!s.comment||s.announcement);
       break
     }
     if(line.trim()&&!isComment(line)){ongoing=part&&proofClaim(p);break}
     const marker=clusterMarker(line,true);
     if(marker?.kind==='Supercluster'||marker?.closing&&!marker.proofPart)break;
     part||=!!marker?.proofPart&&!marker.closing
   }
 }
 // Earlier command-style blocks can have a scope without a paragraph.
 // A parsed paragraph always supplies its own boundaries.
 const commandBlock=!group&&!!(row?.depth||rows[row?.root]?.argumentHeading);
 // Keep the vocabulary for this position while its line changes. Avoid
 // rebuilding the catalogue for every character or for an ordinary heading.
 let names,macros;
 return {
   // A saved margin marker still protects the text when the line is reopened,
   // even while its entire body is deleted or replaced with a quoted command.
   flushLeft:nbFlushOffset(row.line.text)>=0,
   explicitComment:!!row.cluster?.proofPart||/^ *#/.test(row.line.text)&&nbProseLine(row.line.text),
   continuation:row.steps?.[0]?.argumentContinuation||
     !!prior&&!isComment(prior.line.text)&&/[,;:]\s*$/.test(prior.line.text),
   squareProof:!!group?.leo,commandBlock,
   afterClaim:!!prior&&proofClaim(prior),opening,explicitOpener,inside:!!(ongoing||commandBlock||prior?.cmd==='proof'&&!prior.emptyArgument),
   theory:rows[row?.root]?.sectionTheory||rows[row?.root]?.stamp,
   scoped:!!rows[row?.root]?.sectionTheory,
   get pins(){return names??=nbPins(doc,i)},
   get macros(){return macros??=nbPreviewMacros(rows)},
   parentPins:number=>nbPins(doc,i,number)
 }
}
function nbEditingText(line,context){
 return (context.opening?'Proof. ':'')+notebookRead(line)
}
// A whole-paragraph mode can deliberately turn saved prose into a command.
// Local insertion modes keep the surrounding prose and its marker intact.
function nbReclassifyProse(edit){
 if(!edit.context?.explicitComment||edit.paragraphMode==='auto'||
    !/^ *#[ \t]*[^#\s]/.test(edit.original)||clusterMarker(edit.original,true)?.proofPart)return;
 edit.context.explicitComment=false;
 edit.original=''
}
// Keep a typed marker out of the selection, just as on reopening the line.
// If a marker is already in the margin, the new hash belongs to the body.
function nbCommentInput(edit){
 const {context,node}=edit;
 if(!context||edit.composing)return;
 nbReclassifyProse(edit);
 if(edit.paragraphMode==='latex'||nbTeXSource(edit.original)!==null)return;
 const text=node.textContent;
 if(nbLeadingHash.test(edit.raw)&&text.startsWith('#'))return;
 let body;
 if(context.explicitComment){
   // The optional space after the marker is a source separator.
   if(!nbEmptyComment.test(edit.raw)||!/^[ \t]/.test(text))return;
   body=text.trimStart()
 }else{
   const opening=text.match(nbOpener);
   const source=opening?text.slice(opening[0].length):text;
   if(!/^ *#/.test(source))return;
   if(opening)context.inside=true;
   context.explicitComment=true;
   if(nbProseLine(edit.raw))return;
   body=nbCommentBody(source)
 }
 const removed=text.length-body.length;
 const [a,b]=nbSelection(node);
 node.textContent=body;
 nbSelect(node,Math.max(0,a-removed),Math.max(0,b-removed))
}
// A displayed expression is ordinary published prose with one marked ADA
// formula. Keep the punctuation outside the formula. Never infer an
// assumption, a conclusion or a proof by recognising mathematical notation.
function nbFormulaParts(text){
 const trimmed=text.trimStart(),start=text.slice(0,text.length-trimmed.length);
 const body=trimmed.trimEnd().replace(/[.,;]$/,'');
 return {start,body,stop:trimmed.slice(body.length)}
}
function nbDisplayBody(text){
 if(!text.trimStart().startsWith('{{'))return null;
 const {start,body,stop}=nbFormulaParts(text);
 const piece=headingPieces(body).next().value;
 if(!piece?.ada||piece.to!==body.length)return null;
 return start+(piece.rawAda?piece.ada:body.slice(2,-2))+stop
}
function nbDisplayLine(text,raw=false){
 // A punctuation mark can be the entire literal.
 if(raw&&Array.from(text.trim()).length===1&&!nbRawRanges(text).length)
   return '\t{{`'+text.trim()+'`}}';
 const {start,body,stop}=nbFormulaParts(text);
 // Explicit typesetting and mixed prose already carry their own markup.
 if(!body||/[$]|\{\{|\\[([]/.test(body))return '\t'+text;
 const [left,right]=nbAdaDelimiters(body,raw);
 return '\t'+start+left+body+right+stop
}
function nbPins(doc,i,parent){
 const index=visualCatalogue(doc),scope=index.at(i),pins=new Set();
 const ancestor=parent&&(index.groups.get(parent)||index.list.find(g=>!g.prefix&&index.rows[g.root]?.sectionTheory===parent));
 const g=ancestor&&ancestor.root<i?ancestor:scope;
 if(g)for(const [token,d] of referencePins(index,g)){
   // A fresh root sees imports, plus any explicitly inherited local root.
   if(parent!==undefined&&g===scope&&!d.group.prefix)continue;
   if(d.group!==g||d.i<=i)pins.add(token)
 }
 return pins
}
function nbIsExpression(text,context={}){
 const {body}=nbFormulaParts(text);
 if(!body||body.length>4096||isComment(text))return false;
 if(/[$]|\{\{|\\[([]/.test(body)){
   const item=headingPieces(body).next().value;
   return !!(item?.ada||item?.latex)&&item.to===body.length
 }
 const pins=context.pins||new Set();
 if(pins.has(body))return true;
 // Use the editor's matcher for applications including infix patterns and
 // inherited names. Only erase the fixed words. The arguments must still
 // look mathematical, so "This discussion is a set" remains prose.
 const chars=body.split('');
 for(const hit of displayApplications(body,pins,pins)){
   let at=hit.from;
   for(const arg of hit.args){
     chars.fill(' ',at,arg.from);at=arg.to
   }
   chars.fill(' ',at,hit.to)
 }
 const operands=chars.join('');
 const rest=operands
   .replace(/\bTruth\b/g,' ')
   .replace(/(?<=\s)holds(?=[\s,.)]|$)/gi,' ')
   .replace(/\b(?:for\s+(?:any|all|some)|if\s+we\s+are\s+given|there\s+(?:exists|is\s+some|does\s+not\s+exist)|such\s+that|it\s+is\s+(?:false|not\s+true)\s+that|law\s+of\s+excluded\s+middle|we\s+have|is\s+false|contradiction|true|false|if|then|and|or|iff|implies)\b/gi,' ')
   .replace(/[\p{L}_][\p{L}\p{M}\p{N}_'′]*(?=[(\[])/gu,'');
 // Avoid treating a sentence containing an isolated application or a
 // connective in ordinary English as an expression.
 for(const m of rest.matchAll(/[\p{L}\p{M}\p{N}_'′]+/gu))
   if(!/^(?:\p{L}\p{M}*[\p{N}_'′]*|[\p{N}_]+)$/u.test(m[0])&&!pins.has(m[0]))return false;
 return /[=≠≤≥∈∉⊂⊆∪∩¬∧∨⇒⇔∀∃→↦←↔⟨⟩∅⊤⊥+\-−×·⋅÷*/^<>()[\]{}]|^[\p{L}\p{N}][\p{N}_'′]*$|\b(?:iff|implies|true|false|contradiction|then|and|or|such\s+that|excluded\s+middle|for\s+(?:any|all))\b/iu.test(body)
   ||/\bTruth\b/.test(body)||operands!==body
}
function nbClassify(text,context={},original='',mode='auto'){
 return nbEntry(text,context,original,mode).category
}
function nbEntry(text,context={},original='',mode='auto',live=false){
 const entry=nbParagraphEntry(text,context,original,mode,live);
 // A blank line needs no extra stored text until a word is typed.
 // Attach the override to this paragraph only, after its comment prefix.
 if(context.flushLeft&&entry.line.trim()&&['proof','comment'].includes(entry.kind)&&
    !nbOpener.test(text)&&nbFlushOffset(entry.line)<0){
   const at=entry.line.match(/^ *#[ \t]*/)?.[0].length||0;
   entry.line=entry.line.slice(0,at)+nbFlushLeft+entry.line.slice(at)
 }
 return entry
}
function nbParagraphEntry(text,context,original,mode,live){
 if(nbLeadingHash.test(original)&&text.startsWith('#'))
   return {line:'\t'+text,kind:'comment',category:'comment',prefix:''};
 if(context.explicitComment){
   // Separate a literal leading # from the marker in the saved manuscript.
   // This also prevents a quoted command from becoming a statement on Enter.
   const line=nbProseLine(original)&&text===notebookRead(original)?original:text?'# '+text:'#';
   return {line,kind:'comment',category:'comment',prefix:''}
 }
 if(mode==='latex'&&original.trim()&&!isComment(original))mode='auto';
 if(mode==='latex'||nbTeXSource(original)!==null||mode!=='raw'&&(nbTeXBlock(text)||text.includes('\n'))){
   return {line:nbTeXLine(text),kind:'expression',category:'latex',prefix:''}
 }
 const opener=text.match(nbOpener);
 const plain=opener?text.slice(opener[0].length):text;
 const inside=!!(context.inside||opener);
 const squareProof=inside&&nbSquareInput(context);
 const first=notebookLead(plain,squareProof);
 const prior=notebookRead(original),previous=notebookLead(prior);
 const display=tabComment.test(original)&&nbDisplayBody(original.replace(tabComment,''))!=null;
 const literal=display&&original.trimStart().startsWith('{{`');
 if(mode==='auto'&&literal)mode='raw';
 const switching=display&&(mode==='raw'&&!literal||mode==='expressions'&&literal);
 const unchanged=!switching&&text===(context.opening?'Proof. ':'')+prior;
 function result(line,kind,category,prefix=''){
   return {line:unchanged?original:line,kind,category,prefix}
 }
 function prose(){
   const mark=original.match(/^ *\/\/[ \t]*/)?.[0]||'# ';
   return result(mark+text,'comment','comment')
 }
 if(!text.trim()){
   // A new line can have a visible indent or an empty continuation
   // before its first word. Preserve it across blur, save and undo.
   if(/[\u200a\u2003]/.test(text))return result(text,inside?'proof':'comment',inside?'deductions':'comment');
   return result('','comment','comment')
 }
 if(isComment(text)&&first?.cmd!=='reserve')return result(text,'comment','comment');
 const existingBare=original.trim()&&!isComment(original)&&!previous;
 const protectedLead=previous&&first&&!display&&!tabComment.test(original)&&(
   first.cmd&&previous.cmd===first.cmd||previous.prefix===first.prefix||previous.heading&&first.heading);
 // Only stage a new heading during single-line editing. A pasted block
 // and an existing argument already have their own proof boundaries.
 if(live&&first?.cmd==='argument'&&!inside&&!protectedLead)
   return result('\t'+text,'comment','sections',first.prefix);
 // A preference changed while filling a statement or a deduction must
 // never convert the surrounding command to a comment or a new assertion.
 const preference=protectedLead||first?.labelled||context.opening||first?.cmd==='qed'?'auto':mode;
 // The closing command survives a temporary loss of the first verb,
 // including an implied opening supplied by the notebook itself.
 const proofInput=squareProof&&(mode==='auto'||mode==='deductions');
 const paired=proofInput&&
   /(?<![^\s.])QED\.\s*$/.test(original)&&/(?<![^\s.])QED\.\s*$/.test(text)&&!isComment(original);
 // Replacing a middle deduction can leave just "Th" halfway through
 // "Then". Keep it in the proof without inserting a hidden comment mark.
 const unfinished=proofInput&&context.squareProof&&!first&&original.trim()&&!isComment(original);
 if(!opener&&(paired||unfinished))return result(text,'proof','deductions');
 // Include an unfinished marker while typing so Auto never wraps the
 // list or a subargument in display braces or a comment prefix.
 const proofEntry=proofInput&&
   (/^ *(?:-+|[∵∴])/.test(plain)||leoDepthCommand.test(plain.trimStart())||
    plain.trimStart().startsWith('\\')&&['\\subproof','\\qed'].some(cmd=>cmd.startsWith(plain.trimStart()))||
     !first&&(context.continuation||context.inside&&!opener&&!isComment(original)&&
       !display&&(nbIsExpression(plain,context)||/\S\s+(?:by|from|using)\s+\S/i.test(plain))));
 const stepLead=inside&&(/^\s*(?:Step(?:\.|\s*:|[ \t]+\d+(?:\.\d+)*\.)|(?:Assumption|Conclusion|Goal)\.)/i.test(plain)||
   plain.trimStart().startsWith('(')&&!!plain.match(nbStepPrefix)[0].trim());
 const bare=!first&&plain.trim()&&!isComment(plain);
 const raw=mode==='raw'&&bare;
 if(opener){
   // An imported source can contain its own “Proof.” header. Only the
   // synthetic heading supplied by the Notebook may be stripped.
   if(context.explicitOpener)return result(text,'proof','deductions',opener[0].trimEnd());
   // Keep a quoted example intact. A tab-prefixed draft may still be
   // an unfinished proof opener or first deduction.
   if(/^ *#/.test(original)&&nbOpener.test(prior))return prose();
   if(/^ *#/.test(plain))return result(plain,'comment','comment');
   if(clusterMarker('# '+plain,true)?.proofPart)return result('# '+plain,'comment','comment');
   if(display&&mode==='auto')return result(nbDisplayLine(text),'expression','expressions');
   const formal=paired||proofEntry||stepLead||first?.kind==='proof'||/^Introduce\b/i.test(plain)||
     (raw||mode==='deductions'||existingBare)&&bare;
   return result(formal?plain:'\t'+text,'proof',raw?'raw':plain.trim()?'deductions':'sections',opener[0].trimEnd())
 }
 if(proofEntry||stepLead&&!first)return result(text,'proof','deductions');
 // In Raw [ADA], keep native brackets and the exact order of the
 // components. A proof step goes directly to the ordinary checker. An
 // isolated expression cannot start a paragraph proof on its own.
 if(raw){
   const step=inside&&!isComment(original);
   return result(step?text:nbDisplayLine(text,true),step?'proof':'expression','raw')
 }
 if(preference==='expressions'||preference==='auto'&&(display||
    /^\s*(?:\$|\\[([])/.test(text)&&nbIsExpression(text,context)))
   return result(nbDisplayLine(text),'expression','expressions');
 // Retain prose that quotes a keyword. A newly typed keyword or an
 // explicit choice of Sections/Deductions may still introduce a command.
 if(preference==='auto'&&!clusterMarker(original)&&isComment(original)&&!reserveStart.test(original)&&
    (!first||previous?.kind===first.kind))return prose();
 if(first){
   const {kind,prefix,cmd}=first;
   if(cmd==='reserve')return result('\t'+text,kind,'sections',prefix);
   if(cmd==='intuition')return result(text,kind,'sections',prefix);
   // A link to an existing argument is a citation, not a new proof.
   if(cmd==='proof'&&linkStart.test(text)&&/\sby\s+Argument\s+\S/i.test(text))
     return result(text,'statement','sections',prefix);
   const closing=cmd==='qed';
   const deduction=kind==='proof'||inside&&/^(?:Introduce|Conclusion)\b/i.test(plain);
   if(deduction){
     if(!inside&&!protectedLead){
       // Explicit searches are complete commands. They add no handwritten step.
       if((cmd==='prove'||cmd==='compute')&&preference!=='sections')
         return result(text,'proof','deductions',prefix);
       if(preference==='auto'&&/^(?:Then|We have)\b/i.test(plain)&&nbIsExpression(text,context))
         return result(nbDisplayLine(text),'expression','expressions');
       return prose()
     }
     if(preference==='sections'&&!closing)return prose();
     return result(text,'proof',closing?'sections':'deductions',prefix)
   }
   return result(notebookWrite(text,preference==='auto'?original:''),kind,'sections',prefix)
 }
 // Bare assertions are meaningful only with the explicit Deductions
 // choice in a proof or argument. In Auto a formula is just a display.
 if(preference==='deductions'&&inside)return result(text,'proof','deductions');
 if(preference==='auto'){
   if(existingBare)return inside?result(text,'proof','deductions'):result(text,'expression','expressions');
   if(nbIsExpression(text,context))return result(nbDisplayLine(text),'expression','expressions')
 }
 return prose()
}
function nbPaste(text,edit,splitProof=false){
 nbReclassifyProse(edit);
 const rows=nbTeXParagraphs(text);
 // Only paste coalesces a separate heading with its body. A deliberate
 // Enter directly after the opening square creates a new proof line.
 for(let j=rows.length-2;!splitProof&&j>=0;j--)if(/^[ \t]*Proof\.[ \t]*$/i.test(rows[j])&&rows[j+1]&&!nbTeXBlock(rows[j+1]))
   rows.splice(j,2,'Proof. '+rows[j+1]);
 const out=[],theories=new Map(),scopes=[];
 let context=edit.context,number=context.theory,scoped=context.scoped;
 let pins;
 const vocabulary=()=>pins??=new Set(edit.context.pins);
 for(let i=0;i<rows.length;i++){
   let s=rows[i];
   if(!context.explicitComment&&(context.inside||nbOpener.test(s))&&!isComment(s)&&
      nbPendingCustom.test(s)&&rows[i+1]?.trim()&&!isComment(rows[i+1])&&!nbTeXBlock(rows[i+1]))
     s=s.trimEnd()+' '+rows.splice(i+1,1)[0].trimStart();
   // When Enter separates two existing deductions, keep a bare assertion
   // in the second paragraph a deduction, even in automatic writing mode.
   const entry=nbEntry(s,context,i?'':edit.original,splitProof?'deductions':edit.paragraphMode);
   out.push(nbQuoteEntry(entry)?nbProseQuotes(entry.line):entry.line);
   if(i===rows.length-1)break;
   const formal=!isComment(entry.line);
   const implicit=formal&&entry.kind==='proof'&&!/^\s*(?:Prove|Compute)\b/i.test(entry.line);
   const end=implicit&&(/(?:^|\s)QED\.\s*$/i.test(s)||easyLead.test(s.replace(nbOpener,''))||restLead.test(s));
   const root=formal&&/^\s*(?:Theory|Argument)\b/i.test(s);
   const commandBlock=!end&&(root?/^\s*Argument\b/i.test(s):context.commandBlock);
   const inside=!end&&(commandBlock||implicit||nbOpener.test(s)&&!context.explicitComment||
     context.inside&&(!formal||!entry.line.trim()));
   // Later paragraphs of a paste should see earlier declarations, but
   // only descendants of their theory should inherit those declarations.
   const marker=scoped&&clusterMarker(entry.line);
   if(root||marker&&!marker.proofPart&&marker.kind!=='Supercluster'){
     const level=root?0:marker.kind==='Section'?1:2;
     while(scopes.length&&scopes.at(-1).level>=level)pins=scopes.pop().pins;
     if(!root&&!marker.closing)scopes.push({level,pins:new Set(vocabulary())})
   }
   if(root){
     const heading=sourceHeading(s.trim());
     scoped=!!heading?.namedTheory;
     const id=scoped?heading.name:heading?.number;
     if(!id?.includes('.')){
       if(number)theories.set(number,vocabulary());
       number=id;
       pins=edit.context.parentPins?.('')||new Set()
     }
   }
   const inherit=formal&&/^\s*Inherit\s+Theory\s+(.+?)\.\s*$/i.exec(s);
   if(inherit){
     const name=inherit[1].replace(/^\((.*)\)$/,'$1');
     pins=new Set(theories.get(name)||edit.context.parentPins?.(name))
   }
   if(formal&&/^\s*(?:Formulators|Notation)\b/i.test(s)){
     const body=labelled(s.replace(/\.\s*$/,'')).text.replace(/^\s*(?:Formulators|Notation)\s*:?\s*/i,'');
     for(const {token} of renameNotation(body))vocabulary().add(token)
   }
   context={inside,commandBlock,squareProof:inside&&context.squareProof,
     continuation:implicit&&/[,;:]\s*$/.test(entry.line),get pins(){return vocabulary()}}
 }
 return out
}
