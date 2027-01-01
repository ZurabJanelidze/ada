// Cache only the declarations in a subsection. Read their current proof
// verdicts each time the editor refreshes the badge.
const subsectionCache=new WeakMap();
function subsectionContent(rows,i){
 const head=rows[i];
 if(head?.cluster?.kind!=='Subsection'||head.depth||!head.theory)return;
 let ranges=subsectionCache.get(rows);
 if(!ranges)subsectionCache.set(rows,ranges=new Map());
 if(ranges.has(i))return ranges.get(i);
 const declarations=[];
 for(let j=i+1;j<=head.end;j++){
   const r=rows[j];
   if(!r.stamp||!r.theory||r.depth||r.paragraph||r.hidden||r.waiting||
      !citationLabels[r.cmd]||r.cmd==='proof'||isSearch(r.cmd))continue;
   declarations.push(j)
 }
 const content={declarations,start:i+1,end:head.end};
 ranges.set(i,content);
 return content
}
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
function subsectionCode(state,rows,i){
 const content=subsectionContent(rows,i);
 if(!content?.declarations.length)return;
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
class SubsectionMark extends WidgetType{
 constructor(code){super();this.code=code}
 eq(other){return other.code===this.code}
 toDOM(){return subsectionBadge(this.code)}
}
// A fold ends exactly on the last hidden character. CodeMirror can
// include that position at the start of the next visible line.
function visibleProofMark(state,visible,at){
 if(at<visible.from||at>visible.to)return false;
 let hidden=false;
 foldedRanges(state).between(at,at,(from,to)=>{if(from<at&&at<=to)hidden=true});
 return !hidden
}
function subsectionDecorations(state,rows,i,visible,ranges){
 const at=rows[i].line.to;
 if(!visibleProofMark(state,visible,at))return;
 const code=subsectionCode(state,rows,i);
 if(code)ranges.push(Decoration.widget({widget:new SubsectionMark(code),side:-1}).range(at))
}
function refreshSubsectionBadges(view){
 for(const heading of view.dom.querySelectorAll('.headingWords')){
   const source=outputWords.get(heading);
   if(!source||source.prefix)continue;
   const badge=heading.querySelector('.adaSubsectionBadge');
   const code=subsectionCode(view.state,currentNums().rows,source.i);
   if(badge&&badge.dataset.saturationBadge===code)continue;
   badge?.remove();
   if(code)heading.append(subsectionBadge(code))
 }
}
