// Build once from the command reference. Its examples belong to particular
// manuscripts. Completion inserts just the spelling or an editable slot,
// never a theorem, premise, citation or formulator from another example.
let nbStaticCompletions;
function nbCompletionCatalogue(){
 if(nbStaticCompletions)return nbStaticCompletions;
 const list=[];
 // «…» marks the first selection. Empty markers place the caret in a slot.
 const snippets=new Map(Object.entries({
   'Argument':'Argument.',
   'Theorem.':'Theorem. ',
   'Proof.':'Proof. ',
   'Proof of … by Argument …':'Proof of «» by Argument ',
   'For each …, we define …':'For each «x», we define ',
   'Axiom-Definition Let … be such that …':'Axiom-Definition Let «» be such that ',
   '(name)':'(«name») ',
   '(name):':'(«name»): ',
   '{{…}}':'{{«»}}',
   'For any …':'For any «x», ',
   'For all …':'For all «x», ',
   'If … then …':'If «» then ',
   'If we are given … then …':'If we are given «» then ',
   'There exists …':'There exists «x» such that ',
   'There does not exist …':'There does not exist «x» such that ',
   'then for some … we have …':'then for some «x» we have ',
   '⟨…, …⟩':'⟨«»,⟩',
   '(…)':'(«»)',
   '[…]':'[«»]',
   '[…]:[…]':'[«»]:[]',
   '¬(…)':'¬(«»)',
   '∀(…)(…)':'∀(«x»)()',
   '∃(…)(…)':'∃(«x»)()',
   'Let … be arbitrary':'Let «x» be arbitrary.',
   'Let … be arbitrary and assume …':'Let «x» be arbitrary and assume ',
   'Let F(x) be arbitrary':'Let «F(x)» be arbitrary.',
   'Let … be such that …':'Let «x» be such that ',
   'Let … be such that we are given …':'Let «x» be such that we are given ',
   'Let … be arbitrary and assume we are given …':'Let «x» be arbitrary and assume we are given ',
   'Now let … be arbitrary':'Now let «x» be arbitrary.',
   'Now let … be such that …':'Now let «x» be such that ',
   'We can let … be such that …':'We can let «w» be such that ',
   'We can let … and … be such that …':'We can let «x» and y be such that ',
   'We can let … be such that … by …':'We can let w be such that «» by ',
   'Prove … by using …':'Prove «» by using ',
   'Prove … by …':'Prove «» by ',
   'Conclude by … : …':'Conclude by «»: ',
   'Conclude apply […](…)':'Conclude apply [«»]()',
   'Theorem 1.2':'Theorem ',
   'with … for …':'with «» for ',
   'calling … as …':'calling «» as ',
   '(…) ↦ (…)':'(«x») ↦ ()',
   '(…) |-> (…)':'(«x») |-> ()',
   '\\left(…\\right)':'\\left(«»\\right)',
   '$…$':'$«»$',
   '$$…$$':'$$«»$$',
   '\\(…\\)':'\\(«»\\)',
   '\\[…\\]':'\\[«»\\]',
   '\\ar[ … ]':'\\ar[«r»]',
   '\\ar@{…}[ … ]':'\\ar@{«->>»}[r]',
   '\\newcommand{…}':'\\newcommand{«\\catname»}[1]{\\mathbf{#1}}',
   '\\DeclareMathOperator{…}{…}':'\\DeclareMathOperator{«\\Hom»}{Hom}',
   '\\xymatrix{…}':'\\xymatrix{«A \\ar[r]^{f} & B»}',
   '\\begin{tikzcd} … \\end{tikzcd}':'\\begin{tikzcd} «A \\arrow[r,"f"] & B» \\end{tikzcd}',
   '\\begin{tikzpicture} … \\end{tikzpicture}':'\\begin{tikzpicture} «\\node (a) at (0,0) {A};» \\end{tikzpicture}'
 }));
 // Source-only controls, descriptive labels, and sample names have no
 // literal Notebook completion. Actual names come from the scoped pins.
 const skip=new Set([
   'Argument … (inside a theory)','a','P()','R(,)','() precedes ()','() is a set',
   '(name) 1.3.','Expression preview','Tab','Tab 1.2.','// @rule …','.',
   'P(…)','R(…, …)','… precedes …','… is valid','Raw [ADA]','$','#1, #2, …','#3(x)',
   'We have shown ... (three dots)','This proves ... (three dots)','Bare assertion',
   'Bare assertion by …','title','@','Assumption …','(Assumption n)','(Conclusion n)','Step (n)','Step name','prefix.title','$prefix.name(…)',
   'with P()','with R(,c)'
 ]);
 function add(category,topic,label,description,template,match){
   const insert=template.replace(/[«»]/g,'');
   const item={category,topic,label,description,insert,match:match&&insert.startsWith(match)?match:insert.trim()};
   const from=template.indexOf('«');
   if(from>=0){item.from=from;item.to=template.indexOf('»')-1}
   list.push(item)
 }
 function group(category,topics){
   for(const {title,items} of topics)for(const [label,description,sample] of items){
     const item=(template,match)=>add(category,title,label,description,template,match);
     if(title==='Symbol shortcuts'){item(sample);continue}
     const name=label.split(/\s*·/)[0];
     if(skip.has(name))continue;
     if(name==='Step: (n).'){item('Step: («»). ','Step:');continue}
     if(name==='Step: name.'){item('Step: «name». ','Step:');continue}
     if(name==='_{…} and ^{…}'){
       item('_{«»}','_');item('^{«»}','^');continue
     }
     const env=name.match(/^\\begin\{[A-Za-z*]+\}/)?.[0];
     if(env){
       const end=name.slice(name.lastIndexOf('\\end{'));
       const body=sample.slice(env.length,-end.length).trim();
       item(snippets.get(name)||env+' «'+body+'» '+end,env);
       continue
     }
     if(snippets.has(name)){
       item(snippets.get(name),name.split('…')[0].trim()||undefined);
       continue
     }
     // Accent, letter-style and braced mathematical commands.
     const macro=name.match(/^(\\(?:[A-Za-z]+|[_^]))((?:\{…\})+)/);
     if(macro){item(macro[1]+macro[2].replace('…','«»').replaceAll('…',''),macro[1]);continue}
     const words=name.replace(/^…\s*/,'').split('…')[0].trim();
     if(!words)continue;
     const stop=/[.]$|^End |^\[\]$|^#$/.test(words);
     item(words+(stop?'':' '))
   }
 }
 group('sections',commandManuscript);
 group('expressions',[...commandMath,...mathReference()]);
 group('deductions',commandProof);
 return nbStaticCompletions=list
}
