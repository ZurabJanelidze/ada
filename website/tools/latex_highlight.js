// This editor is independent of the ADA source parser. Keep TeX as ordinary
// selectable text and decorate only the current CodeMirror viewport.
function latexHighlight(){
 const marks={};
 for(const name of ['command','brace','environment','comment','math','delimiter',
                    'number','operator','parameter','reference','literal'])
   marks[name]=Decoration.mark({class:'latex-'+name});

 const controls=/\\(?:[A-Za-z@]+\*?|.)?|%|\$\$?/gu;
 const atoms=/[{}()[\]]|#[1-9]|\d+(?:\.\d+)?(?:pt|bp|in|cm|mm|em|ex|mu|sp|pc)?|[_^&#~]|[=<>+*/-]/g;
 const argument=/[ \t]*\{([^{}\n%]+)\}/y;
 const mathEnv=/^(?:math|displaymath|equation|align|alignat|flalign|multline|gather|eqnarray|split|aligned|alignedat|gathered|cases|[pbBvV]?matrix)\*?$/;
 const literalEnv=/^(?:verbatim|Verbatim|lstlisting|minted|comment)\*?$/;
 const reference=/^\\(?:label|[a-zA-Z]*ref|cite[a-zA-Z]*|url|input|include|bibliography|usepackage|documentclass)\*?$/;
 // Scope records the outer math delimiter or environment, or a literal
 // block. Commands consume escaped dollars and percents before either
 // can open a new scope. Skipped rows need no decoration allocations.
 function scan(text,scope,paint){
   function prose(from,to){
     if(from===to)return;
     const base=from,span=text.slice(from,to);
     atoms.lastIndex=0;
     let m;
     while((m=atoms.exec(span))){
       const s=m[0];
       let kind;
       if(/[()[\]{}]/.test(s))kind='brace';
       else if(s[0]==='#')kind='parameter';
       else if(/\d/.test(s))kind='number';
       else if(scope||/[_^&~]/.test(s))kind='operator';
       else continue;
       const at=base+m.index;
       if(scope&&from<at)paint(from,at,'math');
       from=base+atoms.lastIndex;
       paint(at,from,kind)
     }
     if(scope&&from<to)paint(from,to,'math')
   }
   let i=0;
   while(i<text.length){
     if(literalEnv.test(scope)){
       const end=text.indexOf('\\end{'+scope+'}',i);
       paint?.(i,end<0?text.length:end,scope==='comment'?'comment':'literal');
       if(end<0)break;
       i=end;scope=''
     }
     controls.lastIndex=i;
     const token=controls.exec(text);
     if(paint)prose(i,token?.index??text.length);
     if(!token)break;
     const s=token[0],start=token.index;
     i=controls.lastIndex;
     if(s==='%'){paint?.(start,text.length,'comment');break}
     if(s[0]==='$'||/^\\[()[\]]$/.test(s)){
       paint?.(start,i,'delimiter');
       if(scope===s)scope='';
       else if(!scope)scope=s==='\\('? '\\)':s==='\\['?'\\]':s[0]==='$'?s:'';
       continue
     }
     paint?.(start,i,'command');
     if((s==='\\verb'||s==='\\verb*')&&i<text.length){
       const end=text.indexOf(text[i],i+1),to=end<0?text.length:end+1;
       paint?.(i,to,'literal');i=to;continue
     }
     const env=s==='\\begin'||s==='\\end';
     if(!env&&!reference.test(s))continue;
     argument.lastIndex=i;
     const group=argument.exec(text);
     if(!group)continue;
     const name=group[1],end=argument.lastIndex,open=end-name.length-2;
     paint?.(open,open+1,'brace');
     paint?.(open+1,end-1,env?'environment':'reference');
     paint?.(end-1,end,'brace');
     if(env){
       if(s==='\\end'&&scope===name)scope='';
       else if(s==='\\begin'&&!scope&&(mathEnv.test(name)||literalEnv.test(name)))scope=name
     }
     i=end
   }
   return scope
 }

 // Remember only the scope at each visited line. Scrolling into the
 // middle of a display or verbatim block does not change its colors.
 function index(doc,starts=['']){
   return {
     line(n,paint){
       while(starts.length<n){
         const k=starts.length;
         starts.push(scan(doc.line(k).text,starts[k-1]))
       }
       const line=doc.line(n);
       starts[n]=scan(line.text,starts[n-1],(a,b,name)=>paint(line.from+a,line.from+b,name))
     },
     changed(tr){
       let first=doc.length;
       tr.changes.iterChangedRanges(from=>{first=Math.min(first,from)});
       return index(tr.newDoc,starts.slice(0,doc.lineAt(first).number))
     }
   }
 }
 const scopes=StateField.define({
   create:state=>index(state.doc),
   update:(prev,tr)=>tr.docChanged?prev.changed(tr):prev
 });
 let cache;
 function visible(view){
   const doc=view.state.doc,ranges=view.visibleRanges;
   if(cache?.doc===doc&&cache.ranges.length===ranges.length&&
      ranges.every(({from,to},i)=>from===cache.ranges[i].from&&to===cache.ranges[i].to))return cache.set;
   const rows=view.state.field(scopes),result=[];
   for(const {from,to} of ranges){
     const last=doc.lineAt(to).number;
     const paint=(a,b,name)=>{
       a=Math.max(a,from);b=Math.min(b,to);
       if(a<b)result.push(marks[name].range(a,b))
     };
     for(let n=doc.lineAt(from).number;n<=last;n++)rows.line(n,paint)
   }
   cache={doc,ranges,set:Decoration.set(result)};
   return cache.set
 }

 class LineNumber extends GutterMarker{
   constructor(n){super();this.n=n}
   eq(other){return this.n===other.n}
   toDOM(){return document.createTextNode(String(this.n))}
 }
 const spacer=state=>new LineNumber('9'.repeat(String(state.doc.lines).length));
 const numbers=gutter({
   class:'cm-latexNumbers',
   lineMarker:(view,line)=>new LineNumber(view.state.doc.lineAt(line.from).number),
   lineMarkerChange:update=>update.docChanged,
   initialSpacer:view=>spacer(view.state),
   updateSpacer:(old,update)=>old.n.length===String(update.state.doc.lines).length?old:spacer(update.state)
 });
 return [scopes,EditorView.decorations.of(visible),numbers,highlightActiveLine(),
   highlightActiveLineGutter(),bracketMatching(),drawSelection()]
}
