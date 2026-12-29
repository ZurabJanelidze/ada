"""Keep the existing proof marker tracker stable during incremental edits."""


def step_renumber(html, once):
    # A bare “(Goal) P(p).” keeps its literal marker because the marker
    # gives the sentence its role. Track it like a private bracket label
    # so earlier insertions move its existing references with the goal.
    html = once(html, "t.mark.title==null&&!t.mark.auto&&t.stamp)",
                "t.mark.title==null&&(!t.mark.auto||t.cmd==='goal')&&t.stamp)")
    # A new sentence typed immediately before a label can temporarily join
    # it to the preceding word. The marker is still there, even though the
    # incomplete sentence does not parse as a labelled step at this instant.
    html = once(html, '''   if(now&&now.end===b)moved.set(stamp,now.step.stamp);
   else moved.set(stamp,null)''', '''   if(now&&now.end===b)moved.set(stamp,now.step.stamp);
   else if(b-a===item.end-item.at&&tr.newDoc.sliceString(a,b)==='['+item.num+']'&&
           !isComment(tr.newDoc.lineAt(a).text)&&!intuition.test(tr.newDoc.lineAt(a).text))
     moved.set(stamp,stamp);
   else moved.set(stamp,null)''')
    # A newly typed [] may acquire the same number as the temporarily
    # masked label. Once the original label reappears, distinguish that
    # surviving span from a fresh paste, or a citation changed into a label.
    html = once(html, '''   if(tag.num)pasted.set(tag.num,stamp);''', '''   if(tr&&tag.num&&tag.num!==stamp&&moved.get(tag.num)===tag.num&&
      tag.num.slice(0,tag.num.lastIndexOf('.'))===stamp.slice(0,stamp.lastIndexOf('.'))){
     const back=tr.changes.invertedDesc;
     const a=back.mapPos(tag.at,1),b=back.mapPos(tag.end,-1);
     if(b-a===tag.end-tag.at&&tr.startState.doc.sliceString(a,b)==='['+tag.num+']'&&
        !isComment(tr.startState.doc.lineAt(a).text)&&!intuition.test(tr.startState.doc.lineAt(a).text)&&
        !surviving.has(tag.at)&&!old.labels.some(item=>item.at===a))
       moved.set(tag.num,stamp)
   }''')
    # Only the nearest preceding copy in the receiving proof can supply
    # a pasted reference. Existing references still follow marker positions.
    return once(html, ''' for(const ref of uses){
   const same=surviving.get(ref.at)===ref.num;
   const next=same&&moved.has(ref.num)?moved.get(ref.num):pasted.get(ref.num);''',
                ''' let i=0;
 const scopeKey=tag=>tag.step.physical==null?tag.num:tag.step.owner+':'+tag.num;
 for(const ref of uses){
   while(i<labels.length&&labels[i].at<ref.at){
     const tag=labels[i++];
     if(tag.num)pasted.set(scopeKey(tag),tag.step.stamp)
   }
   const same=surviving.get(ref.at)===ref.num;
   const next=same&&moved.has(ref.num)?moved.get(ref.num):
     pasted.get(scopeKey(ref))??pasted.get(ref.num);''')
