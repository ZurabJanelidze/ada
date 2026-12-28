// Run tools/preview_test.py on 'public/libraries.html?id=collection' at phone
// and desktop widths. The fixture supplies only the two catalogue responses.
const find=selector=>document.querySelector(selector);
const all=selector=>[...document.querySelectorAll(selector)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const visible=selector=>!!find(selector)?.getClientRects().length;
const fits=()=>assert(document.documentElement.scrollWidth<=innerWidth,'Page overflows the viewport');
const refresh=()=>hosted.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
const book=(id,title,ancestors=[],extensions=[])=>({
  id,title,version:'v2',author:'writer',parents:ancestors.slice(-1),ancestors,extends:extensions,
  proofStats:{formulators:2,theoremFormulators:1,axioms:0,theorems:6,confirmed:6,provenance:'library'}
});
const publications=[
  book('logic','Logic'),
  book('sets','Sets',['logic']),
  book('relations','Relations',['logic','sets']),
  {...book('functions','Functions',['logic','sets','old']),parents:['old','logic']},
  book('algebra','Algebra',[],['old']),
  book('analysis','Analysis',['logic','sets','old','functions']),
  book('independent','Independent work')
];
const library={id:'collection',name:'Private collection',owner:'curator',mine:true,isPublic:false,
  revision:1,description:'Collected papers',publicationIds:['old','functions','algebra','independent']};
let state={user:{id:'owner',username:'curator'},libraries:[library]};
const requests=[];
const localFetch=window.fetch.bind(window);
window.fetch=async (path,options)=>{
  if(!String(path).startsWith('/api/'))return localFetch(path,options);
  requests.push(path);
  assert((options?.method||'GET')==='GET','A map must not write to the library');
  if(path==='/api/libraries')return Response.json(state);
  if(path==='/api/publications?map=1')return Response.json({publications,aliases:{old:'relations'}});
  throw Error('Unexpected request '+path);
};
// The file preview's original cloud client refuses all requests. Load the
// same client and library controls with a hosted protocol and offline fetch.
const source=async file=>(await localFetch('assets/'+file+'.js')).text();
new Function('location',await source('cloud-editor'))({protocol:'https:'});
// Dispatch pageshow only to the hosted instance, not to the file preview.
const hosted=Object.assign(new EventTarget(),{ADACloud:window.ADACloud,adaEditionStats:window.adaEditionStats});
new Function('window',await source('libraries'))(hosted);
await until(()=>find('#libraryMap'));
const panel='#libraryMapPanel';
const pagePath=location.pathname;
function view(map){
  assert(find('#libraryMap').getAttribute('aria-pressed')===String(map) &&
    find('#libraryCards').getAttribute('aria-pressed')===String(!map),'Incorrect view selection');
  assert(visible(panel)===map && visible('#cards')!==map,'Cards and map should alternate in the same page');
  const params=new URLSearchParams(location.search);
  assert(location.pathname===pagePath && params.get('id')==='collection' &&
    (params.get('view')==='map')===map,'The library URL does not match its view');
  assert(visible('#libraryTitle')&&visible('#editLibrary'),'The library heading or actions disappeared');
  fits();
}
const membership=selector=>all(selector).map(a=>new URL(a.href).searchParams.get('id')).sort().join();
const core='algebra,functions,independent,relations';
const nodeIds=()=>membership(panel+' .mapnode');
const edge=(from,to,kind='inherit')=>find(panel+' .mapEdge[data-kind="'+kind+'"][data-from="'+from+'"][data-to="'+to+'"]');
function focus(id){
  const control=find('#scope');
  control.value=id;
  control.dispatchEvent(new Event('change'));
}
if(new URLSearchParams(location.search).get('view')==='map'){
  view(true);
  assert(nodeIds()===core,'The directory shortcut should open this library’s map');
  find('#libraryCards').click();
}
view(false);
assert(membership('#cards .card')===core,'Cards did not resolve the current editions');
const search=find('#librarySearch');
search.value='Functions';
search.dispatchEvent(new Event('input'));
assert(membership('#cards .card')==='functions','Search did not filter the cards');
find('#libraryMap').click();
await until(()=>find(panel+' .mapnode'));
view(true);
assert(nodeIds()===core,'The map should start with just this library');
assert(edge('relations','functions')&&edge('algebra','relations','extends')&&all('.mapEdge').length===2,
  'Inheritance and extension arrows must use the current theory IDs');
assert(!find('#includePrerequisites').checked && !find('#scope option[value="sets"]'),'External theories shown by default');
focus('functions');
assert(nodeIds()==='functions,relations'&&find('.mapnode.chosen[href$="id=functions"]'),'Focus escaped its library');
view(true);
focus('');
find('#includePrerequisites').click();
assert(nodeIds()==='algebra,functions,independent,logic,relations,sets'&&edge('logic','sets')&&edge('sets','relations'),
  'Include the whole prerequisite chain without importing outside descendants');
assert(edge('relations','functions')&&!edge('logic','functions'),'Including prerequisites added a shortcut');
assert(membership(panel+' .mapOutside')==='logic,sets','Outside prerequisites must be marked');
fits();
focus('sets');
const direction=find('#scopeDirection');
direction.value='inheritors';direction.dispatchEvent(new Event('change'));
assert(nodeIds()==='functions,relations,sets'&&edge('sets','relations')&&edge('relations','functions'),
  'Focused inheritors must stay inside the library and omit extensions');
direction.value='inherits';direction.dispatchEvent(new Event('change'));
assert(nodeIds()==='logic,sets'&&edge('logic','sets'),'Only included prerequisites of an outside focus');
fits();
find('#includePrerequisites').click();
assert(!find('#scope').value&&nodeIds()===core,'Removing outside focus should restore the library');
find('#tableView').click();
assert(membership(panel+' .mapTitle')===core&&!/Unavailable edition|Analysis/.test(find(panel).textContent),
  'List view leaked external theories or displayed broken references');
fits();
find('#spaceView').click();
await until(()=>find('.spTheory[data-key="functions"]')?.style.transform);
assert(all(panel+' .spTheory').map(n=>n.dataset.key).sort().join()===core,'3D membership differs from 2D');
assert(find('.spaceArcs [data-from="relations"][data-to="functions"]'),'Missing 3D inheritance');
fits();
find('#libraryCards').click();
view(false);
assert(membership('#cards .card')==='functions'&&find('#librarySearch').value==='Functions',
  'Returning to cards should preserve the search');
find('.libraryPage .clear').click();
assert(membership('#cards .card')===core,'Inspecting prerequisites changed library membership');
find('#libraryMap').click();
await until(()=>visible(panel));
const initial=find('#libraryTitle'),stage=find('.spaceStage');
const previous=requests.length;
refresh();
await until(()=>requests.length>previous);
await wait(100);
assert(stage?.isConnected,'An unchanged refresh reset 3D exploration');
state.libraries[0]={...library,revision:2,description:'Updated papers'};
refresh();
await until(()=>!initial.isConnected && visible(panel));
assert(find('.libraryDescription').textContent==='Updated papers','Map ignored library updates');
view(true);
assert(requests.every(path=>path==='/api/libraries'||path==='/api/publications?map=1'),
  'Opening the overview should not download manuscripts');

// Sign-out in another tab must also clear an enlarged, private 3D view.
find('#spaceView').click();
await until(()=>find('.spaceStage'));
find('[data-action="expand"]').click();
assert(document.body.classList.contains('spaceEnlarged'),'3D enlargement failed');
state={user:null,libraries:[]};
const channel=new BroadcastChannel('ada-library-session');
channel.postMessage('signed-out');
channel.close();
await until(()=>find('#libraryLogin'));
assert(!find(panel)&&!find('.spaceStage')&&!document.body.classList.contains('spaceEnlarged')&&
  !document.title.includes(library.name)&&!find('#content').textContent.includes(library.name),
  'Private map or library metadata survived sign-out');
state={user:null,libraries:[{...library,mine:false,isPublic:true,name:'Empty collection',publicationIds:[]}]};
refresh();
await until(()=>find('#libraryTitle')?.textContent==='Empty collection');
assert(!find('.mapnode,.spTheory,.mapTitle,#editLibrary')&&/no theories|0 theories/i.test(find('#content').innerText),
  'An empty library must never open the full Lab map');
fits();
state.libraries[0]={...state.libraries[0],name:'Public collection',publicationIds:['functions']};
refresh();
await until(()=>find('#libraryTitle')?.textContent==='Public collection');
if(!visible(panel))find('#libraryMap').click();
await until(()=>visible('#diagramView'));
find('#diagramView').click();
assert(nodeIds()==='functions'&&!find('#editLibrary')&&visible('#copyLibrary'),
  'A guest should see a single-theory map without owner actions');
assert(!find('#mapDescription').textContent.includes('has no dependencies'),
  'Hidden prerequisites do not make the sole member independent');
state.libraries[0]={...state.libraries[0],revision:2,name:'Chain endpoints',publicationIds:['logic','functions']};
refresh();
await until(()=>find('#libraryTitle')?.textContent==='Chain endpoints');
if(!visible(panel))find('#libraryMap').click();
await until(()=>visible('#diagramView'));
find('#diagramView').click();
assert(nodeIds()==='functions,logic'&&!edge('logic','functions'),
  'Hiding the intermediate theories should not create a direct inheritance link');
fits();
return {width:innerWidth,library:4,withPrerequisites:6};
