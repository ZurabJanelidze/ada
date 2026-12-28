import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const browser = {};
runInNewContext(readFileSync(new URL('../public/assets/map-routes.js', import.meta.url), 'utf8'), {window:browser});
const book = (slug,...parentIds) => ({slug,parentIds});
const books = [book('a'),book('b','a'),book('c','b')];
test('only immediate inheritance survives alias resolution and library filtering',()=>{
  const aliases=new Map([['prior','b']]);
  const all=[book('a'),book('b','a'),book('c','b'),book('side'),
    {...book('d','a','prior','c','side'),ancestorIds:['a','prior','c','side'],extends:['a']}];
  const project=(members=null,include=false)=>structuredClone(browser.adaMapProjection(all,aliases,members,include));
  const top=project().books.at(-1);
  assert.deepEqual(top.parentIds,['c','side']);
  assert.deepEqual(top.ancestorIds,['a','prior','c','side']);
  assert.deepEqual(top.extends,['a']);
  assert.deepEqual(project(['a','d']).books.at(-1).parentIds,[]);
  assert.deepEqual(project(['a','d'],true).books.at(-1).parentIds,['c','side']);
  assert.deepEqual(all.at(-1).parentIds,['a','prior','c','side']);
});

test('library maps project current editions and preserve the exact editions for section expansion', () => {
  const aliases=new Map([['old-b','b']]);
  const all=[book('a'), book('b','a'), {...book('c','old-b','b'),ancestorIds:['a','old-b']},
    {...book('d'),extends:['old-b','x']},book('x'),book('e','c')];
  const project=include=>structuredClone(browser.adaMapProjection(all,aliases,['old-b','c','d'],include));
  const scoped=project(false);
  assert.equal(scoped.outside,1);
  assert.equal(scoped.hasPins,true);
  assert.deepEqual(scoped.books.map(t=>[t.slug,t.parentIds,t.extends]),
    [['b',[],[]],['c',['b'],[]],['d',[],['b']]]);
  assert.deepEqual(scoped.books[1].ancestorIds,['a','old-b']);
  const expanded=project(true);
  assert.deepEqual(expanded.books.map(t=>t.slug),['a','b','c','d']);
  assert.deepEqual(expanded.books.filter(t=>t.outsideLibrary).map(t=>t.slug),['a']);
  assert.deepEqual(expanded.books[1].parentIds,['a']);
  assert.deepEqual(all[2].parentIds,['old-b','b']);
  assert.equal(browser.adaMapProjection(all,aliases).books.length,all.length);
});

test('empty libraries stay empty and prerequisite traversal terminates even across edition cycles', () => {
  const aliases=new Map([['old-a','a']]);
  const all=[book('a','b'),book('b','old-a'),book('c','a'),book('unrelated')];
  assert.equal(browser.adaMapProjection(all,aliases,[],true).books.length,0);
  const {books:visible,outside}=browser.adaMapProjection(all,aliases,['c'],true);
  assert.equal(outside,2);
  assert.deepEqual(Array.from(visible,t=>t.slug),['a','b','c']);
  assert.equal(browser.adaMapLayers(visible),null);
});

const edge = (from,to,kind,via) => via ? {from,to,kind,via} : {from,to,kind};
function index(owners, local = [], external = []) {
  const sections = [...new Set(Object.values(owners))].map(id => ({id}));
  return {
    sections, owners:new Map(Object.entries(owners)),
    local:local.map(([a,b]) => ({from:owners[a],to:owners[b]})),
    localUses:local.map(([fromStamp,toStamp]) => ({fromStamp,toStamp})),
    external:external.map(([fromEdition,fromStamp,toStamp]) =>
      ({fromEdition,fromStamp,toStamp,to:owners[toStamp]}))
  };
}
function example() {
  return new Map([
    ['a', index({'1.1':'left','1.2':'right'})],
    ['b', index({'2.1':'shared','2.2':'shared','2.3':'result'},
      [['2.1','2.3']], [['a','1.1','2.1'],['a','1.2','2.2']])],
    ['c', index({'3.1':'end','3.2':'other'}, [], [['b','2.3','3.1'],['b','2.2','3.2']])]
  ]);
}
function graph(expanded, indexes = example(), catalogue = books, aliases) {
  const edges = structuredClone(browser.adaMapRoutes(catalogue, new Set(expanded), indexes, aliases));
  return edges.sort((a,b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

test('theory edges stay visible while loading and respect the focus filter', () => {
  assert.deepEqual(graph([], new Map()), [edge('a','b','inherit'),edge('b','c','inherit')]);
  assert.deepEqual(graph(['a','b'], new Map(), books.slice(1)), [edge('b','c','inherit')]);
  assert.deepEqual(graph(['a','b'], example(), books.slice(1)), [
    edge('b:result','c','cross'),edge('b:shared','b:result','local'),edge('b:shared','c','cross')
  ]);
});

test('one expansion shows incoming, internal, and outgoing dependencies once each', () => {
  assert.deepEqual(graph(['b']), [
    edge('a','b:shared','cross'), edge('b:result','c','cross'),
    edge('b:shared','b:result','local'), edge('b:shared','c','cross')
  ]);
});

test('adjacent expansions connect their sections directly', () => {
  const links = graph(['a','b']).filter(e => e.from.startsWith('a:'));
  assert.deepEqual(links, [
    edge('a:left','b:shared','cross'),edge('a:right','b:shared','cross')
  ]);
});

test('indirect links require an item chain, even for items in the same intermediate section', () => {
  const paths = graph(['c','a']).filter(e => e.kind === 'route');
  assert.deepEqual(paths, [
    edge('a:left','c:end','route',['b']),edge('a:right','c:other','route',['b'])
  ]);
});

test('a direct citation overrides an indirect path, and longer paths preserve their edition order', () => {
  const idx = example();
  idx.set('c',index({'3.1':'end'},[],[['a','1.1','3.1'],['b','2.3','3.1']]));
  assert.deepEqual(graph(['c','a'],idx).filter(e => e.to==='c:end' && e.from==='a:left'),
    [edge('a:left','c:end','cross')]);
  idx.set('d',index({'4.1':'last'},[],[['c','3.2','4.1']]));
  idx.set('c',example().get('c'));
  assert.deepEqual(graph(['d','a'],idx,[...books, book('d','c')]).filter(e => e.kind==='route'),
    [edge('a:right','d:last','route',['b','c'])]);
});

test('pinned citations identify a collapsed series but never substitute a newer section', () => {
  const idx = example(), aliases = new Map([['old','a']]);
  idx.set('b',index({'2.3':'only'},[],[['old','1.1','2.3']]));
  idx.set('old',index({'1.1':'different'}));
  assert.ok(graph(['b'],idx,books,aliases).some(e => e.from==='a' && e.to==='b:only'));
  assert.equal(graph(['a','b'],idx,books,aliases).some(e => e.from.startsWith('a:')),false);
  assert.equal(graph(['a','c'],idx,books,aliases).some(e => e.kind==='route'),false);
});

test('a route can pass through an indexed earlier edition, never its replacement', () => {
  const idx = example(), aliases = new Map([['old','b']]);
  idx.set('c',index({'3.1':'only'},[],[['old','2.3','3.1']]));
  assert.equal(graph(['a','c'],idx,books,aliases).some(e => e.kind==='route'),false);
  idx.set('old',index({'2.3':'result'},[],[['a','1.2','2.3']]));
  assert.deepEqual(graph(['a','c'],idx,books,aliases).filter(e => e.kind==='route'),
    [edge('a:right','c:only','route',['old'])]);
});

test('an explicitly displayed pinned edition maps its own sections, with or without aliases', () => {
  const editions = [book('old'),book('b','old'),book('c','b')], idx = example();
  idx.set('old',index({'1.1':'former'}));
  idx.set('b',index({'2.3':'result'},[],[['old','1.1','2.3']]));
  for (const aliases of [new Map(),new Map([['old','a']])]) {
    assert.deepEqual(graph(['old','c'],idx,editions,aliases).filter(e => e.kind==='route'),
      [edge('old:former','c:end','route',['b'])]);
  }
});

test('cyclic or missing references do not generate additional paths', () => {
  const idx = example();
  idx.set('b',index({'2.1':'first','2.3':'second'},[['2.1','2.3'],['2.3','2.1']],
    [['a','missing','2.1'],['hidden','1.2','2.3']]));
  assert.equal(graph(['a','c'],idx).some(e => e.kind==='route'),false);
});

test('inheritance alone leaves a structural arrow without fabricating section links', () => {
  const idx = example();
  idx.set('b',index({'2.1':'selfContained'}));
  assert.deepEqual(graph(['a','b'],idx,books.slice(0,2)),[edge('a','b','inherit')]);
});

test('extensions run back to the earlier theory, even with sections open', () => {
  const catalogue = [book('a'), {...book('b'),extends:['old','a','hidden','b']}];
  const idx = new Map([['a',index({'1.1':'first'})], ['b',index({'1.1':'second'})]]);
  const aliases = new Map([['old','a']]);
  for (const expanded of [[], ['a'], ['b'], ['a','b']]) {
    assert.deepEqual(graph(expanded,idx,catalogue,aliases), [edge('b','a','extends')]);
  }
  assert.deepEqual(graph([],idx,catalogue.slice(1),aliases), []);
});

test('extensions and inheritance can coexist without creating citation paths', () => {
  const catalogue = [book('a'), {...book('b','a'),extends:['a']}, {...book('c'),extends:['b']}];
  const idx = new Map(catalogue.map(t => [t.slug,index({'1.1':'own'})]));
  const expected = [edge('a','b','inherit'),edge('b','a','extends'),edge('c','b','extends')];
  assert.deepEqual(graph([],idx,catalogue),expected);
  assert.deepEqual(graph(['a','c'],idx,catalogue),expected);
});

test('extension order is a layout preference only, independent of ancestry', () => {
  const catalogue = [{...book('c'),extends:['b']},{...book('b'),extends:['a']},book('a')];
  const rows = options => structuredClone(browser.adaMapLayers(catalogue,options)?.map(row=>row.map(t=>t.slug)));
  assert.deepEqual(rows(),[['a'],['b'],['c']]);
  assert.deepEqual(rows({extensions:false}),[['c','b','a']]);
  assert.ok(catalogue.every(t=>!t.parentIds.length));
  catalogue[2].parentIds=['c'];
  const conflict=rows().flat();
  assert.ok(conflict.indexOf('c')<conflict.indexOf('a'));
  catalogue[0].parentIds=['a'];
  assert.equal(browser.adaMapLayers(catalogue),null);
});
