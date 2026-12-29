// Run via tools/preview_test.py. A single physical sentence must keep its
// original spelling on the paper, including when its proof order differs.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
// Put each citation immediately after a separate assumption. A bare
// statement cannot inherit the preceding role, even when it comes first.
const citations=['By','From'].flatMap(lead=>[
 [lead,lead+' Axiom 1.2, we have Q(a).'],
 [lead,lead+' Axiom 1.2, Q(a).'],
 [lead.toLowerCase(),'We have Q(a) '+lead.toLowerCase()+' Axiom 1.2.'],
 [lead.toLowerCase(),'Q(a) '+lead.toLowerCase()+' Axiom 1.2.']
]);
const prose=[
 'Assuming that P(a), we get Q(a) by Axiom 1.2.',
 'We get Q(a) by assuming P(a) since Axiom 1.2.',
 '(Goal 1) Our goal is to prove Q(a) based on the assumption that P(a). Prove Goal 1.',
 'Assuming P(a), we get Q(a) by substituting a for x in Axiom 1.6.',
 ...citations.map(([,s])=>'Suppose P(a). '+s)
];
const source=[
 'Theory 1 (Reading compound sentences).',
 'Formulators 1.1. a, P(), Q().',
 'Axiom 1.2. If P(a) then Q(a).',
 ...prose.slice(0,3).flatMap((s,i)=>['Theorem 1.'+(i+3)+'. If P(a) then Q(a).','Proof. '+s+' QED.']),
 'Axiom 1.6. For any x, if P(x) then Q(x).',
 ...prose.slice(3).flatMap((s,i)=>['Theorem 1.'+(i+7)+'. If P(a) then Q(a).','Proof. '+s+' QED.'])
].join('\n');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+source],
 'Reading compounds.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>all('.nbProofStart').length===prose.length,30000);
const strip=s=>s.replace(/\s/g,'');
function original(){
 assert(view.state.doc.toString()===source,'The underlying manuscript changed '+view.state.doc.toString());
 // Match either displayed citation numbering convention (1.2 or 2).
 const plain=s=>strip(s).replace(/Axiom1\.(\d)/g,'Axiom$1');
 const paper=plain(all('.nbPaper>svg>g').map(g=>g.textContent).join(''));
 for(const sentence of prose)
   assert(paper.split(plain(sentence)).length===2,'The Notebook lost, repeated or reordered '+sentence+' in '+paper)
}
original();
const limit=q('#limit');limit.value='4';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
q('#run').click();await until(idle,30000);await wait(400);
const verdicts=all('.nbVerdict').map(n=>n.dataset.state);
assert(verdicts.length===prose.length&&verdicts.every(s=>s==='confirmed'),
 'Unexpected verdicts '+verdicts+' '+all('.nbWarning').map(n=>n.title).join(' / '));
original();

const panel='.leoFitchDialog[open] ';
const sentence=n=>n.querySelector('.fitchSentence'),words=n=>strip(sentence(n).textContent);
const status=n=>n.querySelector('.fitchLineStatus')?.dataset.state;
function colour(line,word,key){
 const want=getComputedStyle(q(panel+'.fitchLegend .leo'+key)).color;
 const root=sentence(line),walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),inks=[];
 for(let n;n=walker.nextNode();)inks.push(...Array(n.length).fill(getComputedStyle(n.parentElement).color));
 const at=root.textContent.indexOf(word);
 assert(at>=0&&inks.slice(at,at+word.length).every(c=>c===want),
   'Expected '+key+' on '+word+' in '+root.innerHTML)
}
let explicitCommand;
for(const i of prose.keys()){
 const goal=i===2,citation=citations[i-4];
 const mark=all('.nbProofStart')[i];mark.scrollIntoView({block:'center'});await wait(80);
 const rect=mark.getBoundingClientRect(),clientX=rect.left+rect.width/2,clientY=rect.top+rect.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
   {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 await until(()=>q(panel+'.fitchStep[data-origin=user]'));
 const written=all(panel+'.fitchStep[data-origin=user]').filter(n=>sentence(n)&&/[PQ]\(a\)/.test(words(n)));
 const summary=written.map(words).join(' / ');
 assert(written.length===2,'Expected two distinct clauses for '+prose[i]+' in '+summary);
 const [assumption,result]=written,first=words(assumption),second=words(result);
 assert(first.includes('P(a)')&&!first.includes('Q(a)')&&second.includes('Q(a)')&&!second.includes('P(a)'),
   'The assumption must precede the result in Fitch '+summary);
 assert(status(assumption)==='confirmed'&&status(result)===(goal?'note':'confirmed'),
   'Wrong line status '+written.map(status)+' in '+summary);
 colour(assumption,'P','Expression');colour(result,'Q','Expression');
 colour(assumption,citation?'Suppose':['Assuming','assuming','assumption','Assuming'][i],'Instruction');
 if(citation){
   colour(result,citation[0],'Instruction');
   if(citation[1].includes('have'))colour(result,'have','Instruction');
   assert(!q(panel+'.fitchStep[data-origin=search]'),'Unexpected proof search for '+summary)
 }else colour(result,goal?'goal':'get','Instruction');
 if(goal){
   assert(result.querySelector('.fitchNumber')?.textContent==='Goal 1','The label did not follow the goal '+summary);
   const request=all(panel+'.fitchStep[data-origin=user]').find(n=>words(n).includes('ProveGoal1'));
   assert(request&&status(request)==='confirmed','The request did not resolve to its goal')
 }else{
   assert(!first.includes('Axiom')&&second.includes('Axiom'),'The reason must stay with the conclusion '+summary);
   if(i===3){
     colour(result,'substituting','Instruction');
     colour(result,'x','Expression')
   }
   q(panel+'.fitchReasonToggle').click();
   assert(result.querySelector('.fitchReasonText')?.textContent.trim(),'Missing reason for '+summary)
 }
 q(panel+'button[data-language=ada]').click();
 const code=()=>all(panel+'.fitchCode').map(n=>n.textContent).join('\n');
 await until(()=>code().includes('[P[a]]')&&code().includes('[Q[a]]'),25000);
 const ada=code();
 assert(ada.indexOf('[P[a]]')<ada.indexOf('[Q[a]]')&&ada.includes('#[Q[a]]')===goal,
   'Unexpected [ADA] argument for '+prose[i]+' in '+ada);
 if(citation){
   // Only the proof-local addresses change between these theorems.
   const command=result.querySelector('.fitchCode').textContent.match(/\bConclude\s+[^\n]+/)?.[0].split('Uses')[0].trim();
   assert(/^Conclude\s+\[Q\[a\]\]\s+Apply\b/.test(command),'Expected a direct deduction for '+summary+' in '+ada);
   explicitCommand??=command;
   assert(command===explicitCommand,'Different application for '+summary+' in '+ada)
 }
 q(panel+'.leoFitchClose').click();await until(()=>!q('.leoFitchDialog[open]'));
 original()
}
return {order:true,reason:true,goal:true,ink:true,transcript:true,citations:citations.length,verdicts}
