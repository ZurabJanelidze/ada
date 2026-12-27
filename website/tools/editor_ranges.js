// The display numbering object changes on edits and on renumbering. Cache
// only the addresses and their display labels, never the proof verdicts.
const subsectionRanges=new WeakMap();
function subsectionContent(nums,i){
 const {rows}=nums,head=rows[i];
 if(head?.cluster?.kind!=='Subsection'||head.depth||!head.theory)return;
 let ranges=subsectionRanges.get(nums);
 if(!ranges)subsectionRanges.set(nums,ranges=new Map());
 if(ranges.has(i))return ranges.get(i);
 const declarations=[];
 for(let j=i+1;j<=head.end;j++){
   const r=rows[j];
   if(!r.stamp||!r.theory||r.depth||r.paragraph||r.hidden||r.waiting||
      !citationLabels[r.cmd]||r.cmd==='proof'||isSearch(r.cmd))continue;
   declarations.push(j)
 }
 const first=nums.stamp(rows[declarations[0]]),last=nums.stamp(rows[declarations.at(-1)]);
 const {title}=head.cluster;
 const wrapped=!!first&&title.startsWith('(')&&title.endsWith(')');
 const separator=/[?!]$/.test(wrapped?title.slice(0,-1):title)?' ':', ';
 const range=first?separator+first+(first===last?'':'–'+last):'';
 const content={range,declarations,start:i+1,end:head.end,wrapped};
 ranges.set(i,content);
 return content
}
function subsectionRange(nums,i){return subsectionContent(nums,i)?.range||''}

// Editor widgets
// Consult the current proof view, including missing proofs. No checker
// or search is started to calculate a badge, even for folded sections.
const subsectionUnits=new WeakMap(),originRedraw=StateEffect.define();
function subsectionBadged(doc,content){
 const view=proofRecord?.doc===doc&&proofRecord.view;
 if(!view?.generated?.size)return false;
 const {layout}=view;
 let units=subsectionUnits.get(layout);
 if(!units){
   units=new Map();
   for(const u of layout.units)units.set(u.claim,u.index);
   subsectionUnits.set(layout,units)
 }
 let found=false;
 for(const line of content.declarations){
   const index=units.get(line);
   if(!view.states[index])continue;
   if(!view.generated.has(index))return false;
   found=true
 }
 return found
}
function subsectionCode(state,content){
 const generated=subsectionBadged(state.doc,content);
 const lines=liveStructure(state)?.report.structureLines;
 const values=lines?.slice(content.start,content.end+1).filter(Boolean).map(r=>r.saturationBadge);
 return qualifiedBadge(values&&window.ADAStructure.combineBadges(values),generated)
}
function subsectionBadge(code){
 const mark=editorStructureBadge(code,'Subsection');
 mark.classList.add('adaSubsectionBadge');
 return mark
}
function subsectionLabel(text){return el('span','subsectionRange',text)}
class SubsectionMark extends WidgetType{
 constructor(text,code){super();this.text=text;this.code=code}
 eq(other){return other.text===this.text&&other.code===this.code}
 toDOM(){return this.text?subsectionLabel(this.text):subsectionBadge(this.code)}
}
// A fold ends exactly on the last hidden character. CodeMirror can
// include that position at the start of the next visible line.
function visibleProofMark(state,visible,at){
 if(at<visible.from||at>visible.to)return false;
 let hidden=false;
 foldedRanges(state).between(at,at,(from,to)=>{if(from<at&&at<=to)hidden=true});
 return !hidden
}
function subsectionDecorations(state,nums,i,visible,ranges){
 const content=subsectionContent(nums,i);
 if(!content?.range)return;
 const {cluster,line}=nums.rows[i];
 function mark(at,text,code){
   if(visibleProofMark(state,visible,at))
     ranges.push(Decoration.widget({widget:new SubsectionMark(text,code),side:-1}).range(at))
 }
 mark(line.from+cluster.titleFrom+cluster.title.length-(content.wrapped?1:0),content.range);
 const code=subsectionCode(state,content);
 if(code)mark(line.to,'',code)
}
function refreshSubsectionBadges(view){
 for(const node of view.dom.querySelectorAll('.headingWords .subsectionRange')){
   const heading=node.parentElement,source=outputWords.get(heading);
   if(!source||source.prefix)continue;
   const content=subsectionContent(currentNums(),source.i);
   const badge=heading.querySelector('.adaSubsectionBadge');
   const code=content&&subsectionCode(view.state,content);
   if(badge&&badge.dataset.saturationBadge===code)continue;
   badge?.remove();
   if(code)heading.append(subsectionBadge(code))
 }
}
