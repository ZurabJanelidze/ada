"""Proof-local labels in read-only editor panels and computed previews."""
from pathlib import Path


def apply_step_ui(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    anchor = 'function fitchText(scope,step){'
    change(anchor, Path(__file__).with_suffix('.js').read_text(encoding='utf-8') + anchor)

    # The implicit commands in an expanded proof have no manuscript number.
    # A reference to a checked sentence uses its original command as a key.
    change('text:row.line.text,label:row.stamp,name:row.name,cmd:row.cmd',
           'text:proofStepText(meta,row),label:stepDisplay(meta,row)||row.stamp,name:row.name,cmd:row.cmd')
    change("i,at:step.from,text:step.raw,label:k===at&&step.stamp?'['+step.stamp+']':''",
           "i,at:step.from,text:proofStepText(meta,step),label:k===at?stepDisplay(meta,step):'',synthetic:k!==at||!step.stamp")
    change("const address=place?.label||'@'+numbers[k];",
           "const address=place?.label||(place?.synthetic?'↳':'@'+numbers[k]);")

    # Keep the original text for typesetting implicit premises and suffixes.
    # Apply only these marked replacements at the last painting stage.
    change("for(const t of step.tags)marks.push({from:t.from,to:t.to,cls:'stepNumber'});",
           "marks.push(...proofStepWords(scope,step));")
    change("const spans=readerSpans(text,marks,env,marks.some(m=>/^kw\\s+notation/.test(m.cls)));",
           """const spans=readerSpans(text,marks,env,marks.some(m=>/^kw\\s+notation/.test(m.cls)));
 const labels=marks.filter(m=>m.stepWord&&!spans.some(s=>s.from<m.to&&m.from<s.to));
 if(labels.length){spans.push(...labels);spans.sort((a,b)=>a.from-b.from)}""")
    change("""   for(const {from,to,tex,stop,words} of spans){
     if(words!==undefined){
       literal(from);step.append(premiseLabel(words,to-from));at=to;continue""",
           """   for(const {from,to,tex,stop,words,stepWord} of spans){
     if(words!==undefined){
       literal(from);step.append(stepWord?el('span',proseClass('stepNumber',words),words):premiseLabel(words,to-from));at=to;continue""")

    change("const num=t=>'['+t.stamp+']';", "const num=t=>stepLabel(group,t.stamp);")
    change("r.message||'ADA could not check this step.'",
           "proofStepMessage(scope,r.message)||'ADA could not check this step.'")
    change("const outcome=invalid?verdict.message:",
           "const outcome=invalid?proofStepMessage(scope,verdict.message):")
    # Preserve the # suffix when formatting a citation outside a paragraph,
    # too. Its visible number may differ from the kernel's part number.
    diagnostic = r"r.message.replace(/@(?:[A-Za-z_]\w*\.)?\d+(?:\.\d+)*/g,ref=>displayReference(docRows,ref))"
    html = html.replace(diagnostic, "proofStepMessage(docRows,r.message)")
    # An error must still identify the wrong # even if the reader has
    # hidden part numbers in the exposition.
    change("}else if(active.displays.showPartNumbers===false)shown=text.replace(",
           "}else if(active.displays.showPartNumbers===false&&!node.classList.contains('diagnostic'))shown=text.replace(")
    change("return '['+t.num+']'+(suffix?displayedPart(list.find(s=>s.stamp===t.num),suffix):'')",
           "return (stepLabel(group,t.num)||'['+t.num+']')+(suffix?displayedPart(list.find(s=>s.stamp===t.num),suffix):'')")
    change("""   const number=step.stamp||(step.cmd==='qed'?group.stamp+'.'+(group.seq+1):'');
   const label=el('span','fitchNumber',number?'['+nums.number(number)+']':'Note');""",
           """   const label=el('span','fitchNumber',step.comment?'Note':stepDisplay(meta,step));""")

    # Proof-output labels are text only. Links and the checker keep using
    # their original line ids, even after a nested proof is renumbered.
    # Stop can keep the checked paragraphs after withdrawing lastResult.
    # Number their sentences against the same manuscript as proofStep.
    change("num.textContent=step.mark?'['+step.stamp+']':step.n;",
           "num.textContent=stepDisplay(lastResult?.meta??structure(editor.state.doc).rows,step)||(step.comment?'Note':'QED');")
    change("const [ref,part]=raw.split('#'),r=rows.find(row=>'@'+row.n===ref);",
           """const [ref,part]=raw.split('#');
 let r=rows.find(row=>'@'+row.n===ref);
 // A checker message can address a sentence inside a physical line.
 if(!r&&ref.includes('.')){
   const parent=ref.slice(1,ref.lastIndexOf('.'));
   const group=rows.find(row=>row.paragraph?.number===parent)?.paragraph;
   r=group?.steps.find(step=>'@'+step.n===ref)
 }""")
    change("const label=r?resultLabel(r):publicCitations.find(c=>c.ref===ref)?.qualified;",
           "const label=r?(!r.mark&&r.namedProof)||stepDisplay(rows,r)||resultLabel(r):publicCitations.find(c=>c.ref===ref)?.qualified;")
    # An edit can withdraw the previous result while a proof link still
    # needs its interim label in the output pane.
    change("const ref=button(line.n,'',()=>jump(i+1),'refnum');ref.title='Go to source line '+line.n;",
           """const localLabel=stepDisplay(lastResult?.meta??structure(editor.state.doc).rows,line);
  const ref=button(localLabel||line.n,'',()=>jump(i+1),'refnum');ref.title='Go to source line '+(i+1);""")
    change("if(isProofStep(line.cmd))heading=resultLabel(line);",
           """if(localLabel)heading=names[r.kind]||citationLabels[resultKind(line)]||heading;
  else if(isProofStep(line.cmd))heading=resultLabel(line);""")
    change("line.easy&&docRows[line.claim]?resultLabel(docRows[line.claim]):resultLabel(line);",
           "line.easy&&docRows[line.claim]?resultLabel(docRows[line.claim]):localLabel||resultLabel(line);")
    change("(step.mark?'['+step.stamp+']  ':'')+step.raw,result.message",
           "proofStepText(lastResult.meta,step),proofStepMessage(lastResult.meta,result.message)")
    change("line.n+'  '+line.line.text,r.kind!=='proof'",
           "(stepDisplay(lastResult.meta,line)||line.n)+'  '+proofStepText(lastResult.meta,line),r.kind!=='proof'")

    change("if(!book)return assemble(parts,header);",
           """const labels=previewStepWords(parts);
 if(!book)return assemble(parts.map(p=>({...p,text:apply(p.text,labels.get(p)||[])})),header);""")
    change("const marks=[],refs=[];\n   readingMarks(rows,at,",
           "const marks=[],refs=labels.get(part)||[];\n   readingMarks(rows,at,")
    change("function appendWrittenSteps(box,parts,fitch,physical){\n for(const [i,part] of parts.entries()){",
           """function appendWrittenSteps(box,parts,fitch,physical){
 const labels=previewStepWords(parts);
 for(const [i,part] of parts.entries()){""")
    change("const p=el('span','writtenStep'),marks=[];",
           "const p=el('span','writtenStep'),marks=labels.get(part)||[];")
    change("['stepNumber','Proof labels','#2a648f','bold','[1.13.2]']",
           "['stepNumber','Proof labels','#2a648f','bold','(Assumption 1)']")
    change("const number=previewItemNumber(),step='['+number+'.1]';",
           "const number=previewItemNumber(),step='Assumption 1';")
    change("proof.append(styledWord('stepNumber',step),' ',styledWord('let')",
           "proof.append(styledWord('stepNumber','('+step+')'),' ',styledWord('let')")
    return html
