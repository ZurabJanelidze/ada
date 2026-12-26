"""Extend the shared Xy-pic parser and its SVG/PDF layout in the editor build.

Leave the native TeX untouched. This code runs inside the editor's existing
bounded diagram scanner and trusted-label restrictions, including in the
publication renderer extracted from the built editor.
"""


def apply_xy(html, once):
    start = html.index("function xyDiagram(s){")
    end = html.index("function tikzDiagram(s){", start)
    xy = html[start:end]

    xy = once(xy, r"([RCM]?)", r"[udrl]+|([RCMWHL]?)")
    xy = once(xy, "   if(m[2]!=null){", r"""   if(/^[udrl]+$/.test(m[1])){
     const {x,y}=direction(m[1]);
     if(!x&&!y)throw Error('Give the Xy-pic grid a direction, e.g. @dr.');
     diagram.rotation=Math.atan2(y,x);
     continue
   }
   if(m[2]!=null){
     if(!m[2])diagram.equalGrid=true;
     if(m[1].endsWith('0')){
       if(m[2]!=='R')diagram.fixedCols=true;
       if(m[2]!=='C')diagram.fixedRows=true
     }""")
    xy = once(xy, "   if(axis==='M')margin=adjusted(margin);", """   if(axis==='M')margin=adjusted(margin);
   if(axis==='W')diagram.width=Math.max(0,adjusted(diagram.width??0));
   if(axis==='H')diagram.height=Math.max(0,adjusted(diagram.height??0));
   if(axis==='L')diagram.labelMargin=Math.max(0,adjusted(diagram.labelMargin??.16));""")
    xy = once(xy, r"   node.tex=node.tex.replace(/\\txt(?=\s*\{)/g,'\\text');", """   node.tex=object(node,node.tex);""")
    xy = once(xy, " function direction(hop){", r""" // Parse *object modifiers separately from ordinary TeX. Pass the contents
 // through the normal math renderer, including line breaks in Xy text boxes.
 function object(item,tex){
   const prefix=/^\*\s*((?:[+-](?:=|<[^<>]*>)?\s*|\[(?:o|F(?:--|[.=-])?)\]\s*)*)(?=\{|\\txt\b)/.exec(tex);
   if(prefix){
     tex=tex.slice(prefix[0].length);
     for(const [modifier] of prefix[1].matchAll(/[+-](?:=|<[^<>]*>)?|\[[^\]]+\]/g)){
       if(modifier==='[o]')item.round=true;
       else if(modifier[0]==='[')item.frame=modifier.slice(1,-1);
       else if(modifier[1]==='=')item.square=modifier[0];
       else{
         const size=modifier[1]==='<'?diagramSize(modifier.slice(2,-1)):.2;
         item.pad=(item.pad||0)+(modifier[0]==='+'?size:-size)
       }
     }
   }
   if(!tex.includes('\\txt'))return tex;
   let out='',at=0;
   const command=/\\txt\s*(?=\{)/g;
   for(let m;m=command.exec(tex);){
     const group=diagramRead(tex,command.lastIndex);
     const rows=diagramSplit(group.text,'\\\\').map(t=>'\\text{'+t+'}');
     out+=tex.slice(at,m.index)+(rows.length>1?'\\begin{gathered}'+rows.join('\\\\')+'\\end{gathered}':rows[0]);
     at=command.lastIndex=group.end
   }
   return out+tex.slice(at)
 }
 function direction(hop){""")
    xy = once(xy, "       const name=group();referenced.add(name);", r"""       const name=group(),absolute=/^\s*(\d+)\s*,\s*(\d+)\s*$/.exec(name);
       if(absolute){
         const dest=cells.get((Number(absolute[2])-1)+','+(Number(absolute[1])-1));
         if(!dest)throw Error('Absolute arrow target "'+name.slice(0,20)+'" lies outside the matrix.');
         return dest
       }
       referenced.add(name);""")
    xy = once(xy, r"const hop=group().replace(/\s+/g,''),delta=direction(hop);", r"""const hop=group().replace(/\s+/g,''),offset=/^([+-]?\d+),([+-]?\d+)$/.exec(hop);
     const delta=offset?{x:Number(offset[2]),y:Number(offset[1])}:direction(hop);""")
    xy = once(xy, """     if(cmd[i]==='*'&&cmd[i+1]==='{')i++;
     if(cmd[i]==='{')item.tex=group();""", r"""     if(cmd[i]==='*'){
       const start=i++,open=cmd.indexOf('{',i);
       if(open<0)throw Error('Give the Xy-pic label a group, e.g. *+[F]{f}.');
       i=open;group();item.tex=cmd.slice(start,i)
     }else if(cmd[i]==='{')item.tex=group();""")
    xy = once(xy, r"if(item.tex==='\\txt'&&cmd[i]==='{')item.tex='\\text{'+group()+'}'", r"if(item.tex==='\\txt'&&cmd[i]==='{')item.tex+='{' + group() + '}'")
    xy = once(xy, r"item.tex=item.tex.replace(/\\txt(?=\s*\{)/g,'\\text');", r"item.tex=object(item,item.tex);")

    # Work on the shared layout only, keeping all additions opt-in for TikZ.
    draw_start = html.index("function drawDiagram(model,typeset){", end)
    draw_end = html.index("const diagramCommand=", draw_start)
    draw = html[draw_start:draw_end]
    draw = once(draw, """     b.w=rect.width/32;b.h=rect.height/32""", """     const pad=2*(b.pad||0);
     b.w=Math.max(0,rect.width/32+pad);b.h=Math.max(0,rect.height/32+pad);
     if(b.square)b.w=b.h=(b.square==='+'?Math.max:Math.min)(b.w,b.h)""")
    draw = once(draw, "   const widths=keys.map(k=>Math.max(0,", """   const fixed=axis==='x'?model.fixedCols:model.fixedRows;
   const minSize=(axis==='x'?model.width:model.height)??0;
   const widths=keys.map(k=>fixed?0:Math.max(minSize,""")
    draw = once(draw, """   const gaps=keys.map(()=>Math.max(.65,gap));
   for(const e of edges){""", """   const gaps=keys.map(()=>Math.max(edges.length ? .65 : 0,gap));
   for(const e of edges){
     if(fixed)break;""")
    draw = once(draw, """   const centres=[0];""", """   if(equal)gaps.fill(Math.max(...gaps));
   const centres=[0];""")
    draw = once(draw, """ layout('y','h',model.rowGap??2.3,model.equalRows);""", """ layout('y','h',model.rowGap??2.3,model.equalRows);
 // Equal grid spacing is measured centre-to-centre. Rotate positions
 // only, so arrow clipping and labeling still use upright text boxes.
 if(model.equalGrid){
   const maxStep=axis=>{
     const coords=[...new Set(nodes.map(n=>n[axis]))].sort((a,b)=>a-b);
     return coords[1]||0
   };
   const x=maxStep('x'),y=maxStep('y'),step=Math.max(x,y);
   for(const n of nodes){if(x)n.x*=step/x;if(y)n.y*=step/y}
 }
 if(model.rotation){
   const c=Math.cos(model.rotation),s=Math.sin(model.rotation);
   for(const n of nodes){
     const {x,y}=n;n.x=c*x-s*y;n.y=s*x+c*y
   }
 }""")
    draw = once(draw, "const gap=side*(.16+", "const gap=side*((model.labelMargin??.16)+")
    draw = once(draw, " for(const b of items)if(b.dom)bounds(b,b.w/2,b.h/2);", """ for(const b of items)if(b.dom){
   bounds(b,b.w/2,b.h/2);
   if(!b.frame)continue;
   // Use SVG paths for the frames as well as the arrows. The PDF canvas
   // and notebook both paint this layer with the same font measurements.
   const {x,y}=b;
   for(const inset of b.frame==='F='?[0,.1]:[0]){
     const w=b.w/2-inset,h=b.h/2-inset;
     if(w<=0||h<=0)continue;
     const d=b.round?'M'+(x-w)+' '+y+'a'+w+' '+h+' 0 1 0 '+2*w+' 0a'+w+' '+h+' 0 1 0 '+(-2*w)+' 0Z':
       'M'+(x-w)+' '+(y-h)+'h'+2*w+'v'+2*h+'h'+(-2*w)+'Z';
     const dash=b.frame==='F--'?'.23 .16':b.frame==='F.'?'.012 .15':'none';
     layer.append(svg('path',{d,fill:'none',stroke:'currentColor','stroke-width':.045,'stroke-linecap':'round','stroke-dasharray':dash}))
   }
 }""")
    return html[:start] + xy + html[end:draw_start] + draw + html[draw_end:]
