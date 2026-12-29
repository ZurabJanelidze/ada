import assert from 'node:assert/strict';
import {createHash, webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {gzipSync} from 'node:zlib';

const loader = readFileSync(new URL('../public/assets/argument-loader.js', import.meta.url), 'utf8');
const hash = body => createHash('sha256').update(body).digest('hex');
const source = id => 'Theory 1 (' + id + ').\nAxiom 1.1. x = x.';
const row = (id, parents = [], extra = {}) => ({id, title:id, version:'v1', parents,
  manuscriptHash:hash(source(id)), ...extra});
const item = (alias, parents = [], extra = {}) => ({alias, title:alias, parents, source:source(alias),
  publicationId:alias, inherited:true, ...extra});
const ada = (items, body, gzip = false) => {
  const header = gzip ? {gzip:gzipSync(JSON.stringify(items)).toString('base64')} : items;
  return '// @imports ' + JSON.stringify(header) + '\n' + body;
};
function setup(rows = [], files = {}, extra = {}) {
  const requests = [];
  const context = {AbortController, Blob, TextEncoder, TextDecoder, DecompressionStream, atob, crypto:webcrypto,
    setTimeout, clearTimeout, fetch:async (path, options) => {
      requests.push({path, options});
      if (path === '/api/publications?history=1') return Response.json({publications:rows});
      const id = path.split('/').at(-1);
      const p = rows.find(p => p.id === id);
      if (files[id] === false) return new Response('', {status:503});
      return Response.json({publication:{...p, raw:files[id] || source(id)}});
    }, ...extra};
  runInNewContext(loader, context);
  return {api:context.ADAArgumentLoader, requests};
}

test('local gzip files preserve scopes and strip proof, display, and cover headers', async () => {
  const {api, requests} = setup();
  const imports = [item('P', [], {names:{'1.2':'first'}}), item('Q', ['P'], {publicationId:undefined})];
  const raw = '\uFEFF// @use ADA_Boolean\r\n' + ada(imports,
    '// @displays v1 {"showTheoryNumbers":false}\r\n// @cover v1 {"title":"My cover"}\r\n' +
    '// @proofs v1 {"keys":["proof-cache"]}\r\n' + source('root').replaceAll('\n','\r\n'), true);
  const {documents:[root, p, q], warnings} = structuredClone(await api.local(raw));
  assert.equal(warnings.length, 0);
  assert.equal(root.title, 'My cover');
  assert.equal(root.source, source('root'));
  assert.equal(root.displays.showTheoryNumbers, false);
  assert.equal(root.boolean, true);
  assert.deepEqual(root.imports, [p.id, q.id]);
  assert.deepEqual(root.directParents, [q.id]);
  assert.deepEqual(q.directParents, [p.id]);
  assert.deepEqual(p.directParents, []);
  assert.deepEqual(root.aliases, ['P', 'Q']);
  assert.deepEqual(q.imports, [p.id]);
  assert.deepEqual(q.importNames, [{'1.2':'first'}]);
  assert.equal(p.source, source('P'));
  assert.equal(requests.length, 0);
});

test('published maps follow pinned ancestry, including transitive users and separate aliases', async () => {
  const rows = [
    row('old', [], {latestId:'new'}), row('new', [], {version:'v2'}),
    row('oldChild', ['old'], {latestId:'child'}), row('child', ['old'], {version:'v2'}),
    row('other'), row('grandchild', ['child','other'], {ancestors:['old','other','child']}),
    row('stillPinned', ['old'], {latestId:'switched'}), row('switched', ['new'], {version:'v2'}),
    row('rebased', ['child'], {ancestors:['new','child']}), row('extension', [], {extends:['old']}),
    row('old'), row('../forbidden')
  ];
  const files = {
    child:ada([item('old')], source('child')),
    grandchild:ada([item('Older', [], {publicationId:undefined, source:source('old')}), item('other'),
      item('child', ['Older'])], source('grandchild'), true),
    stillPinned:ada([item('old')], source('stillPinned'))
  };
  const {api, requests} = setup(rows, files);
  const editions = await api.catalogue();
  assert.equal(editions.length, rows.length - 2);
  const {documents, warnings} = structuredClone(await api.published('old', editions));
  assert.deepEqual(documents.map(d => [d.id, d.role]), [['old','root'],['child','inheritor'],
    ['grandchild','inheritor'],['other','import'],['stillPinned','inheritor']]);
  const [, child, grandchild] = documents;
  assert.deepEqual(grandchild.imports, ['old','other','child']);
  assert.deepEqual(grandchild.directParents, ['other','child']);
  assert.deepEqual(child.directParents, ['old']);
  assert.deepEqual(grandchild.aliases, ['Older','other','child']);
  assert.deepEqual(child.aliases, ['old']);
  assert.deepEqual(warnings, []);
  assert.deepEqual(requests.map(r => r.path), ['?history=1','/old','/child','/grandchild','/stillPinned']
    .map(suffix => '/api/publications' + suffix));
  assert.ok(requests.every(r => !r.options.body && r.options.redirect === 'error'));
});

test('legacy parent-only chains and diamonds load once, tolerating one unavailable inheritor', async () => {
  const rows = [row('a'), row('b',['a']), row('c',['a']), row('d',['b','c']), row('e',['a'])];
  const files = {b:ada([item('a')], source('b')), c:ada([item('a')], source('c')),
    d:ada([item('a'), item('b',['a']), item('c',['a'])], source('d')), e:false};
  const {api, requests} = setup(rows, files);
  const {documents, warnings} = structuredClone(await api.published('a', rows));
  assert.deepEqual(documents.map(d => d.id), ['a','b','c','d']);
  assert.ok(documents.slice(1).every(d => d.role === 'inheritor'));
  assert.deepEqual(documents.map(d => d.directParents), [[], ['a'], ['a'], ['b','c']]);
  assert.equal(requests.length, 5);
  assert.ok(warnings.some(w => /load e.*503/.test(w)));
  await assert.rejects(api.published('e', rows), /503/);
  await assert.rejects(api.published('../outside', rows), /Invalid publication/);
  assert.equal(requests.length, 6);
});

test('only matching bodies AND ordered context resolve private files, even with an editor hint', async () => {
  const rows = [row('p'), row('q',['p']), row('r',['q'], {ancestors:['p','q']})];
  const {api, requests} = setup(rows, {r:ada([item('p'),item('q',['p'])], source('r'))});
  const options = {publicationId:'q', title:'My private filename'};
  for (const raw of [ada([item('p')], source('q') + '\n# Local edit.'),
    ada([item('p', [], {source:source('modified')})], source('q')), source('q')]) {
    const {documents} = await api.local(raw, rows, options);
    assert.equal(documents[0].title, options.title);
    assert.ok(!documents.some(d => d.role === 'inheritor'));
    assert.equal(requests.length, 0);
  }
  const raw = ada([item('p', [], {publicationId:undefined})], source('q'));
  const {documents} = structuredClone(await api.local(raw, rows, options));
  assert.deepEqual(documents.map(d => d.id), ['q','p','r']);
  assert.deepEqual(requests.map(r => r.path), ['/api/publications/r']);
  assert.equal(requests[0].options.body, undefined);
  const offline = setup(rows, {}, {crypto:undefined});
  const standalone = await offline.api.local(raw, rows);
  assert.equal(standalone.documents.length, 2);
  assert.equal(offline.requests.length, 0);
  assert.match(standalone.warnings[0], /cannot match local/);
});

test('archived sources and rebound prerequisites keep the IDs of the actual manuscript', async () => {
  const rows = [row('a', [], {latestId:'a2'}), row('a2'), row('other'), row('b',['a']),
    row('c',['b'], {ancestors:['a','b'], previousSources:[{hashes:[hash(source('earlier'))], ancestors:['a2','b']}]}),
    row('d',['c'], {ancestors:['a2','b','c']})];
  const rebound = [item('a2'), item('b',['a2'], {boundAncestors:['a']})];
  const {api, requests} = setup(rows, {d:ada([...rebound, item('c',['a2','b'])], source('d'))});
  const load = async imports => structuredClone(await api.local(ada(imports, source('earlier')), rows));
  const wrong = await load([rebound[0], {...rebound[1], boundAncestors:['other']}]);
  assert.equal(wrong.documents[0].id, 'file:root');
  assert.equal(requests.length, 0);
  const {documents, warnings} = await load(rebound);
  assert.deepEqual(warnings, []);
  assert.deepEqual(documents.map(d => d.id), ['c','a2','b','d']);
  assert.deepEqual(documents[0].imports, ['a2','b']);
  assert.deepEqual(documents[2].imports, ['a2']);
  assert.deepEqual(documents.map(d => d.directParents), [['b'], [], ['a2'], ['c']]);
  assert.equal(documents[0].source, source('earlier'));
  assert.equal(documents[3].role, 'inheritor');
});

test('only one generation is direct even when every alias is inherited through several paths', async () => {
  const {api} = setup();
  const chain = [
    item('Principles'), item('Sets',['Principles']), item('Relations',['Principles','Sets']),
    item('Functions',['Principles','Sets','Relations']), item('Ordinals',['Principles','Sets']),
    item('Arithmetic',['Ordinals']), item('Other')
  ];
  const {documents} = structuredClone(await api.local(ada(chain, source('Cardinals'), true)));
  assert.deepEqual(documents[0].imports, chain.map(d => d.alias));
  assert.deepEqual(documents.map(d => d.directParents), [
    ['Functions','Arithmetic','Other'], [], ['Principles'], ['Sets'], ['Relations'], ['Sets'], ['Ordinals'], []
  ]);
});

test('a published snapshot can rebind an intermediate without pulling in its former parent', async () => {
  const rows = [
    row('old', [], {latestId:'new'}), row('new'), row('mid',['old'], {ancestors:['old']}),
    row('other'), row('top',['mid','other'], {ancestors:['new','mid','other']})
  ];
  const imports = [item('new'),item('mid',['new'],{boundAncestors:['old']}),item('other')];
  const {api, requests} = setup(rows, {top:ada(imports,source('top'))});
  const {documents} = structuredClone(await api.published('new',rows));
  assert.deepEqual(documents.map(d => [d.id,d.role,d.directParents]), [
    ['new','root',[]], ['top','inheritor',['mid','other']], ['mid','inheritor',['new']], ['other','import',[]]
  ]);
  assert.equal(requests.length,2);
});

test('an imported theory reveals its other users from the catalogue without downloading proofs', async () => {
  const rows = [
    row('C'), row('B',['C']), row('A',['B'],{ancestors:['C','B']}), row('side'),
    row('X',['B','side'],{ancestors:['C','B','side']}), row('Z',['B']),
    row('Y',['Z','X'],{ancestors:['C','B','side','Z','X']}),
    row('extension',[],{extends:['B']}), row('broken',['missing'],{ancestors:['C','B','missing']})
  ];
  const {api, requests} = setup(rows);
  const {documents} = await api.local(ada([item('C'),item('B',['C'])],source('A')),rows);
  assert.equal(documents[0].id,'A');
  assert.ok(!documents.some(d => d.id === 'X'));
  const branch = (id, direction) => structuredClone(api.theoryBranch(documents,rows,id,direction));
  const pairs = list => list.map(d => [d.id,d.directParents]);
  const users = branch('B','inheritors');
  assert.deepEqual(pairs(users),[['B',[]],['A',['B']],['X',['B']],['Z',['B']],['Y',['Z','X']]]);
  assert.deepEqual(users[0],{id:'B',title:'B',version:'v1',directParents:[]});
  assert.deepEqual(users[2],{id:'X',title:'X',version:'v1',directParents:['B']});
  assert.deepEqual(pairs(branch('B','inherits')),[['B',['C']],['C',[]]]);
  assert.deepEqual(pairs(branch('X','inherits')),[['X',['B','side']],['B',['C']],['side',[]],['C',[]]]);
  assert.deepEqual(pairs(branch('X','inheritors')),[['X',[]],['Y',['X']]]);
  assert.equal(requests.length,0);
});

test('branches keep exact source bindings, the latest matching users and their pinned intermediates', () => {
  const rows = [
    row('old',[],{latestId:'new'}),row('new'),row('mid',['old'],{ancestors:['old']}),
    row('top',['mid'],{ancestors:['new','mid']}),row('rebased',['mid'],{ancestors:['old','mid']}),
    row('first',['new'],{latestId:'latest'}),row('second',['new'],{latestId:'latest',version:'v2'}),
    row('latest',['old'],{version:'v3'}),row('pinned',['first'],{ancestors:['new','first']}),
    row('obsolete',['new'],{latestId:'active'}),row('active',['new'],{version:'v2'})
  ];
  const {api, requests} = setup(rows);
  const docs = [{id:'top',directParents:['mid']},{id:'mid',directParents:['new']},{id:'new',directParents:[]}];
  const branch = (id, direction) => structuredClone(api.theoryBranch(docs,rows,id,direction));
  assert.deepEqual(branch('top','inherits').map(d => d.id),['top','mid','new']);
  const users = branch('new','inheritors');
  assert.deepEqual(users.map(d => d.id).sort(),['active','first','mid','new','pinned','second','top']);
  assert.deepEqual(users.find(d => d.id === 'mid').directParents,['new']);
  assert.deepEqual(users.find(d => d.id === 'pinned').directParents,['first']);
  assert.equal(requests.length,0);
});

test('unmatched files and examples use only their own reduced hierarchy in both directions', async () => {
  const rows = [row('C'),row('B',['C']),row('other',['B'])];
  const {api, requests} = setup(rows);
  const {documents} = await api.local(ada([item('C'),item('B',['C'])],source('private')),rows);
  const docs = documents.map(({id,imports}) => ({id,imports}));
  const pairs = (editions, id, direction) => structuredClone(api.theoryBranch(docs,editions,id,direction))
    .map(d => [d.id,d.directParents]);
  assert.deepEqual(pairs(rows,'B','inheritors'),[['B',[]],['file:root',['B']]]);
  assert.deepEqual(pairs(rows,'file:root','inherits'),[['file:root',['B']],['B',['C']],['C',[]]]);
  assert.deepEqual(pairs(rows,'other','inherits'),[]);
  docs[0].id = 'example';
  assert.deepEqual(pairs([],'C','inheritors'),[['C',[]],['example',['B']],['B',['C']]]);
  assert.equal(requests.length,0);
});

test('the API identifies immediate parents in older publications with incomplete nested aliases', async () => {
  const rows = [row('a'), row('b',['a']), row('c',['b'],{ancestors:['a','b']})];
  const files = {b:ada([item('a')],source('b')), c:ada([item('a'),item('b')],source('c'))};
  const {api} = setup(rows, files);
  const {documents} = structuredClone(await api.published('a',rows));
  assert.deepEqual(documents[2].imports,['a','b']);
  assert.deepEqual(documents[2].directParents,['b']);
  const top = structuredClone(await api.published('c',rows));
  assert.deepEqual(top.documents.map(d => [d.id,d.directParents]),[['c',['b']],['a',[]],['b',['a']]]);
  assert.deepEqual(top.documents[2].imports,[],'Recover hierarchy without inventing parser bindings');
});

test('a missing intermediate is recovered from an embedded copy or its disconnected branch is omitted', async () => {
  const rows = [row('a'), row('b',['a']), row('c',['b'],{ancestors:['a','b']})];
  const files = {b:false, c:ada([item('a'),item('b',['a'])],source('c'))};
  const {api} = setup(rows, files);
  const rescued = structuredClone(await api.published('a',rows));
  assert.deepEqual(rescued.documents.map(d => [d.id,d.role,d.directParents]), [
    ['a','root',[]], ['c','inheritor',['b']], ['b','inheritor',['a']]
  ]);
  assert.deepEqual(rescued.documents[1].imports,['a','b']);
  files.c = ada([item('a')],source('c'));
  const broken = structuredClone(await api.published('a',rows));
  assert.deepEqual(broken.documents.map(d => d.id),['a']);
  assert.ok(broken.warnings.some(w => w.includes('connect c to a')));
});

test('identical published bodies require an explicit disambiguating publication link', async () => {
  const rows = [row('one'), row('two', [], {manuscriptHash:hash(source('one'))}), row('child',['one'])];
  const {api, requests} = setup(rows, {child:ada([item('one')], source('child'))});
  const plain = await api.local(source('one'), rows);
  assert.equal(requests.length, 0);
  assert.match(plain.warnings[0], /Several published editions/);
  const linked = await api.local(source('one'), rows, {publicationId:'one'});
  assert.equal(linked.documents.at(-1).role, 'inheritor');
  assert.equal(requests.length, 1);
});

test('invalid files, cancellation, and unsupported extensions produce clear outcomes', async () => {
  const {api, requests} = setup();
  await assert.rejects(api.local('no source'), /Choose an ADA/);
  await assert.rejects(api.local(ada([item('dup'), item('dup')], source('root'))), /duplicate/);
  const {documents, warnings} = await api.local(ada([item('Code', [], {python:true})], source('root')));
  assert.equal(documents.length, 1);
  assert.match(warnings[0], /Python extension/);
  const controller = new AbortController();
  controller.abort();
  const options = {signal:controller.signal};
  await assert.rejects(api.local(source('root'), [], options), {name:'AbortError'});
  await assert.rejects(api.catalogue(options), {name:'AbortError'});
  await assert.rejects(api.published('root', [], options), {name:'AbortError'});
  assert.equal(requests.length, 0);
});

test('local matching distinguishes the grouped language in the manuscript and its imports', async () => {
  const header = '// @displays v1 {"groupedConjunction":true}\n';
  const displays = {writer:'leo', groupedConjunction:true};
  const editions = ['base','child'].map((id, i) => row(id, i ? ['base'] : [], {
    manuscriptHash:hash(header + source(id))
  }));
  const {api} = setup(editions);
  const local = async (config, prefix) => (await api.local(ada([item('base', [], {displays:config})],
    prefix + source('child')), editions)).documents[0].id;
  assert.equal(await local(displays, header), 'child');
  assert.equal(await local(displays, ''), 'file:root');
  assert.equal(await local({writer:'leo'}, header), 'file:root');
});
