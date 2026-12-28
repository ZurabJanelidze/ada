import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../public/assets/argument-graph.js';
import '../public/assets/argument-space.js';
import '../public/assets/argument-parser.js';
import '../public/assets/argument-model.js';
import '../public/assets/argument-loader.js';

const {ArgumentGraph,layout}=globalThis.ADAArgumentGraph;
const {basis}=globalThis.ADAArgumentSpace;

function tree(){
  const nodes=[
    ['root',null],['a','root'],['b','root'],['c','root'],['a1','a'],['a2','a'],
    ['a11','a1'],['a12','a1'],['b1','b'],['b2','b'],['b11','b1'],['b111','b11']
  ].map(([id,parent])=>({id,parent,label:id,kind:parent?'theorem':'root'}));
  const edges=[
    ['a11','b111'],['a11','b2','formulator'],['a2','b1'],
    ['a11','a12'],['b2','a1'],['c','a'],['a1','b2','formulator']
  ].map(([from,to,kind='citation'])=>({from,to,kind}));
  return new ArgumentGraph({nodes,edges}).project();
}
const pairs=g=>g.links.map(e=>e.from+'>'+e.to).sort();

test('the frontier points from a cited branch to its users and merges each ordered pair once',()=>{
  const g=tree();
  assert.deepEqual(pairs(g),['a>b','a>c','b>a']);
  assert.deepEqual(g.links[0],{from:'b',to:'a',direct:false,citations:2,formulators:2});
  assert.equal(g.trace('b','a').length,4);
  assert.deepEqual(g.trace('b','a',false),[g.edges[0],g.edges[2]]);
  assert.deepEqual(g.trace('a','b'),[g.edges[4]]);
  g.project({formulators:false});
  assert.equal(g.links[0].formulators,0);
  g.toggle('a');g.project();
  assert.deepEqual(pairs(g),['a1>b','b>a1','b>a2']);
  assert.ok(g.links.every(p=>!g.open.has(p.from)&&!g.open.has(p.to)));
  g.toggle('a1');g.project();
  assert.deepEqual(pairs(g),['a12>a11','b>a11','b>a2']);
  g.toggle('a');g.project();
  assert.deepEqual(pairs(g),['a>b','a>c','b>a']);
});

test('direct arrows point from the cited result or formulator to its user without changing raw citations',()=>{
  const g=tree();
  g.project({direct:true,dependence:false});
  assert.deepEqual(pairs(g),['a>c']);
  assert.deepEqual(g.trace('a','c'),[{from:'c',to:'a',kind:'citation'}]);
  g.reveal('a11','b111');g.project({direct:true});
  assert.deepEqual(pairs(g),g.edges.map(e=>e.to+'>'+e.from).sort());
  assert.ok(g.links.every(p=>p.direct));
  assert.deepEqual(g.trace('b2','a11'),[{from:'a11',to:'b2',kind:'formulator'}]);
  assert.deepEqual(g.trace('b2','a11',false),[]);
  assert.deepEqual(g.trace('a11','b2'),[]);
  g.project({direct:false,dependence:false});
  assert.deepEqual(g.links,[]);
});

test('traces contain only the sources counted on each displayed arrow',()=>{
  const g=tree();
  const exact={from:'a',to:'b',kind:'citation'};
  g.edges.push(exact);
  g.project({direct:true,dependence:false});
  assert.deepEqual(g.trace('b','a'),[exact]);
  g.project({direct:true});
  assert.equal(g.trace('b','a').length,5);
  g.project({direct:true,formulators:false});
  assert.deepEqual(g.trace('b','a'),[g.edges[0],g.edges[2],exact]);
  g.toggle('a');g.project({direct:true});
  assert.deepEqual(g.trace('b','a'),[exact]);
  for(const p of g.allLinks)assert.equal(g.trace(p.from,p.to).length,p.citations+p.formulators);
});

test('direction filters use the projected ends, independently for each layer',()=>{
  const g=tree().project({direct:true}),shown=g.shown;
  const directions={hierarchy:'incoming',dependence:'incoming',direct:'outgoing'};
  g.filterArrows(directions);
  assert.deepEqual(g.tree,[]);
  assert.deepEqual(g.links,[]);
  g.filterArrows(directions,'a');
  assert.deepEqual(g.tree.map(e=>e.from+'>'+e.to),['root>a']);
  assert.deepEqual(pairs(g),['a>c','b>a']);
  assert.equal(g.links.find(p=>!p.direct).formulators,2);
  g.selected.add('a');
  g.filterArrows({hierarchy:'outgoing',dependence:'outgoing',direct:'incoming'},'c');
  assert.deepEqual(g.tree,[]);
  assert.deepEqual(pairs(g),['a>b']);
  g.selected.add('c');
  g.filterArrows({dependence:'outgoing',direct:'incoming'});
  assert.deepEqual(pairs(g),['a>b','a>c']);
  assert.equal(g.tree.length,3);
  g.filterArrows();
  assert.deepEqual(pairs(g),['a>b','a>c','b>a']);
  assert.equal(g.shown,shown);
  g.toggle('a');g.project({direct:true}).filterArrows({hierarchy:'outgoing'});
  assert.deepEqual(g.tree.map(e=>e.to),['a1','a2']);
  g.project({hierarchy:false}).filterArrows({hierarchy:'incoming'});
  assert.deepEqual(g.tree,[]);
});

test('one level operates on the frontier once, even with overlapping selections',()=>{
  const g=tree();
  g.selected=new Set(['a','b']);
  g.fold(true,false);g.project();
  assert.deepEqual([...g.open],['root','a','b']);
  g.selected.add('a1');g.fold(true,false);g.project();
  assert.deepEqual([...g.open],['root','a','b','a1','b1']);
  g.fold(true,true);g.project();
  assert.equal(g.shown.length,g.nodes.size);
  g.fold(false,false);g.project();
  assert.deepEqual([...g.open],['root','a','b','b1']);
  g.fold(false,true);g.project();
  assert.deepEqual([...g.open],['root']);
  assert.deepEqual([...g.selected],['a','b']);
  g.selected.clear();g.fold(false,true);g.project();
  assert.deepEqual(g.shown.map(n=>n.id),['root']);
  assert.equal(g.links.length,0);
  g.fold(true,false);g.project();
  assert.equal(g.shown.length,4);
});

test('an inheriting proof cites the selected theory across every level, including formulator declarations',()=>{
  const source='Theory 1.\n# Section (A):\nFormulators 1.1. P(), a.\nAxiom 1.2. P(a).';
  const child='Theory 2.\n# Section (B):\nTheorem 2.1. P(a).\nConclude by Axiom 1.2: P(a). QED.';
  const model=globalThis.ADAArgumentModel.build([
    {id:'main',role:'root',title:'Base',source},
    {id:'child',role:'inheritor',title:'Consumer',source:child,imports:['main'],aliases:['Base']}
  ]);
  const g=new ArgumentGraph(model);
  g.fold(false,true);g.fold(true,false);g.project();
  const [link]=g.links;
  assert.equal(g.links.length,1);
  assert.equal(g.nodes.get(link.from).label,'A');
  assert.equal(g.nodes.get(link.to).kind,'inheritor');
  assert.equal(link.citations,1);
  assert.ok(link.formulators>=2);
  const edge=g.trace(link.from,link.to,false)[0];
  assert.equal(g.nodes.get(edge.from).label,'Conclusion 1');
  assert.equal(g.nodes.get(edge.to).stamp,'1.2');
});

test('the graph resolves role citations across a named subargument without resetting conclusions',()=>{
  const source=[
    'Theory 1.','Formulators 1.1. a, P().','Theorem 1.2. If P(a) then P(a).',
    '(Argument 1) We prove Identity. (Assumption 1) Assume P(a). Conclude as in Assumption 1 (Conclusion 1).',
    'Next, Conclude as in Argument 1. Conclude as in Conclusion 2. QED.'
  ].join('\n');
  // Both the old three-counter text and today's two-counter text must
  // link to the same result, including the citation after the subproof.
  const current=source.replace('Conclusion 2','Conclusion 3').replace('Conclusion 1','Conclusion 2')
    .replaceAll('Argument 1','Conclusion 1');
  for(const text of [source,current]){
    const model=globalThis.ADAArgumentModel.build([{id:'main',title:'Logic',source:text}]);
    assert.deepEqual(model.warnings,[]);
    const g=new ArgumentGraph(model);
    assert.deepEqual(g.edges.filter(e=>e.kind==='citation').map(e=>[g.nodes.get(e.from).label,g.nodes.get(e.to).label]),
      [['Conclusion 2','Assumption 1'],['Step 2','Identity'],['Step 3','Step 2']]);
  }
});

const theoryArrows=g=>g.tree.flatMap(({from,to})=>{
  const a=g.nodes.get(from),b=g.nodes.get(to);
  const theory=n=>['root','import','inheritor'].includes(n.kind);
  return theory(a)&&theory(b)?[a.label+'>'+b.label]:[];
}).sort();

test('theory-only expansion reverses at any edition and keeps shared branches and arrows intact',()=>{
  const documents=[
    {id:'A',title:'A',directParents:['B','C']},
    {id:'B',title:'B',directParents:['D']},
    {id:'C',title:'C',directParents:['D']},
    {id:'D',title:'D',directParents:[]}
  ];
  const editions=[{id:'X',title:'X',parents:['B'],ancestors:['D','B']}];
  const branch=(focus,direction)=>{
    const docs=globalThis.ADAArgumentLoader.theoryBranch(documents,editions,focus,direction);
    return ArgumentGraph.theoryBranch(docs,focus,direction).project();
  };
  for(const [focus,direction,direct,all] of [
    ['A','inherits',['B>A','C>A'],['B>A','C>A','D>B','D>C']],
    ['D','inheritors',['D>B','D>C'],['B>A','B>X','C>A','D>B','D>C']]
  ]){
    const g=branch(focus,direction);
    assert.equal(g.root,focus);
    assert.deepEqual(theoryArrows(g),direct);
    g.fold(true,true);g.project();
    assert.deepEqual(theoryArrows(g),all);
    assert.equal(g.shown.length,g.nodes.size);
    const positions=layout(g);
    for(const {from,to} of g.tree)assert(positions.get(from).y>positions.get(to).y);
    g.toggle('B');g.project();
    assert.deepEqual(theoryArrows(g),direction==='inherits'?['B>A','C>A','D>C']:['C>A','D>B','D>C']);
  }
  assert.deepEqual(theoryArrows(branch('B','inherits')),['D>B']);
  assert.deepEqual(theoryArrows(branch('B','inheritors')),['B>A','B>X']);
  assert.deepEqual(theoryArrows(branch('X','inherits')),['B>X']);
  assert.deepEqual(branch('X','inheritors').shown.map(n=>n.id),['X']);
});

test('opening A shows B → A, expanding B adds C → B, and a proof in A still cites C',async()=>{
  const items=[
    {alias:'C',parents:[],source:'Theory 1 (C).\nFormulators 1.1. P(), a.\nAxiom 1.2 (identity). P(a).'},
    {alias:'B',parents:['C'],source:'Theory 2 (B).\nAxiom 2.1. P(a).'}
  ];
  const raw='// @imports '+JSON.stringify(items)+'\nTheory 3 (A).\nTheorem 3.1. P(a).\nConclude by C.identity: P(a). QED.';
  const {documents}=await globalThis.ADAArgumentLoader.local(raw);
  const model=globalThis.ADAArgumentModel.build(documents);
  const g=new ArgumentGraph(model).project();
  const b=g.order.find(n=>n.label==='B').id;
  assert.deepEqual(theoryArrows(g),['B>A']);
  g.toggle(b);g.project();
  assert.deepEqual(theoryArrows(g),['B>A','C>B']);
  const positions=layout(g);
  for(const {from,to} of g.tree)assert(positions.get(from).y>positions.get(to).y);
  g.filterArrows({hierarchy:'incoming'},b);
  assert.deepEqual(theoryArrows(g),['C>B']);
  g.filterArrows({hierarchy:'outgoing'},b);
  assert.deepEqual(theoryArrows(g),['B>A']);
  g.project({hierarchy:false});
  assert.deepEqual(layout(g),positions);
  g.fold(true,true);g.project({direct:true,dependence:false});
  assert.deepEqual(theoryArrows(g),['B>A','C>B']);
  assert(g.links.some(e=>e.direct&&e.citations&&g.nodes.get(e.from).stamp==='1.2'&&
    g.nodes.get(e.to).stamp==='3.1.1'));
  g.toggle(b);g.project();
  assert.deepEqual(theoryArrows(g),['B>A']);
});

test('opening any point of an inheritance chain keeps the same arrows, including with redundant parents',()=>{
  for(const [focus,...rest] of [['A','D','B','C'],['B','C','A','D'],['D','A','B','C']]){
    const imports={A:['D','B'],B:['C'],C:['D'],D:[]};
    const docs=[focus,...rest].map(id=>({id,title:id,source:'Theory 1.\nAxiom 1.1. P.',
      role:id===focus?'root':id<focus?'inheritor':'import',imports:imports[id],directParents:imports[id]}));
    const g=new ArgumentGraph(globalThis.ADAArgumentModel.build(docs));
    g.fold(true,true);g.project();
    assert.deepEqual(theoryArrows(g),['B>A','C>B','D>C']);
  }
});

test('a shared prerequisite is linked to both direct users including after one is folded',()=>{
  const docs=[['A','D','B','C'],['B','D'],['C','D'],['D']].map(([id,...imports],i)=>({
    id,title:id,role:i?'import':'root',imports,source:'Theory 1.\nAxiom 1.1. P.'
  }));
  const g=new ArgumentGraph(globalThis.ADAArgumentModel.build(docs)).project();
  assert.deepEqual(theoryArrows(g),['B>A','C>A']);
  g.fold(true,true);g.project();
  const id=label=>g.order.find(n=>n.label===label).id;
  assert.deepEqual(theoryArrows(g),['B>A','C>A','D>B','D>C']);
  g.filterArrows({hierarchy:'outgoing'},id('D'));
  assert.deepEqual(theoryArrows(g),['D>B','D>C']);
  g.toggle(id('B'));g.project();
  assert.deepEqual(theoryArrows(g),['B>A','C>A','D>C']);
  assert.equal(g.shown.filter(n=>n.label==='D').length,1);
});

function inheritance(){
  // As in a published manuscript, the ordered imports include indirect
  // prerequisites. The catalogue need not put parents before children.
  const docs=[
    ['Principles'],['Cardinals','Principles','Sets','Relations','Functions','Ordinals'],
    ['Functions','Principles','Sets','Relations'],['Ordinals','Principles','Sets'],
    ['Peano','Principles'],['Sets','Principles'],['Relations','Principles','Sets']
  ].map(([id,...imports],i)=>({id,title:id,role:i?'inheritor':'root',imports,
    source:'Theory 1.\n# Section (First):\nAxiom 1.1. P.'}));
  const g=new ArgumentGraph(globalThis.ADAArgumentModel.build(docs)).project();
  const id=title=>g.order.find(n=>n.label===title).id;
  const green=()=>g.shown.filter(n=>n.kind==='inheritor').map(n=>n.label).sort();
  function toggle(title){g.toggle(id(title));g.project()}
  return {g,id,green,toggle};
}

test('the overview and each expansion show just the immediate inheritors',()=>{
  const {g,id,green,toggle}=inheritance();
  assert.deepEqual(green(),['Peano','Sets']);
  toggle('Sets');
  assert.deepEqual(green(),['Ordinals','Peano','Relations','Sets']);
  toggle('Relations');
  assert.deepEqual(green(),['Functions','Ordinals','Peano','Relations','Sets']);
  toggle('Sets');
  assert.deepEqual(green(),['Peano','Sets']);
  g.reveal(id('Cardinals'));g.project();
  assert.deepEqual(green(),['Cardinals','Ordinals','Peano','Relations','Sets']);
  g.overview();g.project();
  assert.deepEqual(green(),['Peano','Sets']);
  g.fold(true,true);g.project();
  assert.equal(g.shown.length,g.nodes.size);
  assert.equal(g.canExpand(),false);
});

test('a shared theory has one subtree and an upward link from each open direct parent',()=>{
  const {g,id,green,toggle}=inheritance();
  for(const name of ['Sets','Relations','Functions','Cardinals'])toggle(name);
  const join=id('Cardinals');
  assert.equal(g.nodes.get(join).parent,id('Functions'));
  assert.deepEqual(g.extraLinks,[]);
  toggle('Ordinals');
  assert.deepEqual(g.extraLinks,[{id:join,parent:id('Ordinals')}]);
  g.filterArrows({hierarchy:'incoming'},join);
  assert.deepEqual(g.tree.map(e=>e.from).sort(),[id('Functions'),id('Ordinals')].sort());
  g.filterArrows({hierarchy:'outgoing'},id('Ordinals'));
  assert.ok(g.tree.every(e=>e.from===id('Ordinals'))&&g.tree.some(e=>e.to===join));
  g.filterArrows();
  assert.equal(green().filter(t=>t==='Cardinals').length,1);
  const positions=layout(g);
  for(const {id,parent} of g.shown.concat(g.extraLinks))if(parent)
    assert.ok(positions.get(id).y<positions.get(parent).y);
  toggle('Functions');
  assert.equal(g.nodes.get(join).parent,id('Ordinals'));
  assert.deepEqual(g.extraLinks,[]);
  assert.ok(g.open.has(join));
  assert.ok(g.shown.some(n=>n.parent===join));
  toggle('Ordinals');
  assert.ok(!g.open.has(join)&&!green().includes('Cardinals'));
});

test('layout is deterministic, bottom-up, finite and three dimensional at both scales',()=>{
  const g=tree();
  for(const n of [12,2000]){
    if(n>12){
      const large=new ArgumentGraph({nodes:Array.from({length:n},(_,id)=>({
        id:'n'+id,parent:id?'n0':null,kind:id?'conclusion':'root'})),edges:[]});
      Object.assign(g,large.project());
    }else{g.fold(true,true);g.project()}
    const coords=layout(g);
    assert.equal(coords.size,n);
    assert.deepEqual(coords,layout(g));
    assert.ok([...coords.values()].every(v=>Object.values(v).every(Number.isFinite)));
    assert.ok(new Set([...coords.values()].map(p=>p.z)).size>5);
    for(const node of g.shown)if(node.parent)
      assert.ok(coords.get(node.id).y<coords.get(node.parent).y);
  }
  const view=basis(.79,-.4);
  const world=view.inverse(43,-21,7),camera=view.rotate(world);
  assert.ok(Math.hypot(camera.x-43,camera.y+21,camera.z-7)<1e-8);
});

test('only numbered assumptions and conclusions advance their respective counters',()=>{
  for(const [second,third] of [[2,3],[3,4]]){
    const source=[
      'Theory 1.', 'Theorem 1.1. x.',
      '(Assumption 1) Assume a. Assume b. (Assumption '+second+') Assume c. (Assumption '+third+') Assume d.',
      '(Conclusion 1) Conclude a. Conclude b. (Conclusion '+second+') Conclude as in Assumption '+second+'.',
      '(Conclusion '+third+') Conclude as in Conclusion '+second+'. QED.'
    ].join('\n');
    const p=globalThis.ADAArgumentParser(source),group=p.rows.at(-1).paragraph;
    const scope=p.stepContext(p.rows,group),steps=group.steps;
    assert.deepEqual(steps.filter(s=>s.mark).map(s=>p.stepDisplay(p.rows,s)),
      ['Assumption 1','Assumption 2','Assumption 3','Conclusion 1','Conclusion 2','Conclusion 3']);
    for(const [line,target] of [[6,2],[7,6]]){
      const sites=p.referenceSites(scope,steps[line].index);
      assert.equal(sites[0]?.target?.stamp,steps[target].stamp);
    }
  }
});
