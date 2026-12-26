import test from 'node:test';
import assert from 'node:assert/strict';

const {adaMapSections} = await (async () => {
  globalThis.window = {};
  try {
    await import('../public/assets/map-sections.js');
    return window;
  } finally {
    delete globalThis.window;
  }
})();

// A compact reading model. The numbers shown in the reader, paragraph
// addresses and permanent theorem stamps deliberately disagree.
function readingModel() {
  return {
    rows:[
      {num:'1',cmd:'theory',stamp:'4',line:'Theory 4.'},
      {num:'2',cluster:'Section',line:'# Section (A):'},
      {num:'3',cmd:'theorem',stamp:'4.1',visible:'1.1'},
      {num:'4',cmd:'paragraph',depth:1,cluster:'Section',line:'# Section (Proof step):'},
      {num:'5',cluster:'Subsection',line:'## Subsection (More):'},
      {num:'6',cmd:'theorem',stamp:'4.2',visible:'1.2'},
      {num:'7',cluster:'Section',line:'# Section (A):'},
      {num:'8',cmd:'theorem',stamp:'4.3',visible:'2.1'},
      {num:'9',cmd:'theorem',stamp:'4.4',visible:'2.2'}
    ],
    verification:{
      numbers:['1','3','4.1','6','6.1','8','8.1','9','9.1'],
      units:[
        {stamp:'4',at:[0],refs:[]},
        {stamp:'4.1',at:[1,2],refs:['3']},
        {stamp:'4.2',at:[3,4],refs:['3']},
        {stamp:'4.3',at:[5,6],refs:['6','8.1']},
        {stamp:'4.4',at:[7,8],refs:['6']}
      ],
      imports:[{publicationId:'pinned'}]
    },
    external:{inh1:{id:'pinned',stamp:''},ext0:{id:'pinned',stamp:'3.5'}},
    blocks:[
      {kind:'paragraph',runs:[{link:'inh1'}]},
      {kind:'proofHeading',runs:[{link:'ext0'}]},
      {kind:'proof',runs:[{dest:'8.1'},{link:'ext0'},{link:'ext0'},{link:'6'}]},
      {kind:'proof',runs:[{dest:'9.1'},{link:'ext0'}]},
      {kind:'entry',runs:[{dest:'3'},{link:'ext0'}]}
    ]
  };
}

test('sections have separate identities, ignore proof headings and preserve exact paths', () => {
  const index = adaMapSections(readingModel());
  assert.deepEqual(index.sections,[
    {id:'s1',title:'A',stamp:'4.1'},
    {id:'s2',title:'A',stamp:'4.3'}
  ]);
  assert.deepEqual([...index.owners],[['4.1','s1'],['4.2','s1'],['4.3','s2'],['4.4','s2']]);
  assert.deepEqual(index.local,[{from:'s1',to:'s2'}]);
  assert.deepEqual(index.localUses,[
    {fromStamp:'4.1',toStamp:'4.2'},
    {fromStamp:'4.2',toStamp:'4.3'},
    {fromStamp:'4.2',toStamp:'4.4'}
  ]);
});

test('citation labels and item numbers may repeat without losing either target', () => {
  for (const ancestors of [[],['authoritative']]) {
    const index = adaMapSections(readingModel(),ancestors);
    const fromEdition = ancestors[0] || 'pinned';
    assert.deepEqual(index.external,[
      {fromEdition,fromStamp:'3.5',to:'s2',toStamp:'4.3'},
      {fromEdition,fromStamp:'3.5',to:'s2',toStamp:'4.4'}
    ]);
  }
});

test('a theory with no headings has a usable overview and no section self-links', () => {
  const model = readingModel();
  model.rows = model.rows.filter(row => !row.cluster);
  const index = adaMapSections(model);
  assert.deepEqual(index.sections,[{id:'s1',title:'Overview',stamp:'4.1'}]);
  assert.deepEqual(index.local,[]);
  assert.equal(index.localUses.length,3);
});
