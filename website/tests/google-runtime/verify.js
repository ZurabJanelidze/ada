import worker from './worker.js';
export class LocalDB {
 constructor(state,env) {
  this.version=JSON.parse(env.checker).version;
  this.sql = state.storage.sql;
  this.sql.exec(env.schema);
 }
 async fetch() {
  const sql = this.sql;
  const prepare = (query,...args) => ({
    bind: (...values) => prepare(query, ...values),
    first: () => sql.exec(query, ...args).toArray()[0] ?? null,
    all: () => ({results:sql.exec(query, ...args).toArray()}),
    run: () => sql.exec(query, ...args).toArray()
  });
  const env = {DB: {prepare,batch: queries => queries.map(q=>q.all())},GOOGLE_CLIENT_ID:'test.apps.googleusercontent.com'};
  let cookie = '';
  const call = async (path,body) => {
    const req = new Request('https://library.example/api/'+path,{method:body?'POST':'GET',headers:{
      'Origin':'https://library.example','Content-Type':'application/json',Cookie:cookie
    },body:body?JSON.stringify(body):null});
    const res = await worker.fetch(req,env);
    if (!res.ok) throw Error('Failure '+path+' '+res.status+' '+await res.text());
    cookie = res.headers.get('set-cookie')?.split(';')[0] || cookie;
    return await res.json();
  };
  const issue = async ()=>(await fetch('https://fixture.invalid/issue',{method:'POST',body:JSON.stringify(await call('google/config'))})).text();
  const credential=await issue();
  if (!(await call('google',{credential})).needsUsername) throw Error('Missing username prompt');
  const initial=await call('google',{credential,username:'mathematician'});
  if ((await call('session')).user.username!=='mathematician') throw Error('Missing session');
  await call('logout',{});
  const next=await call('google',{credential:await issue()});
  if (!initial.user.id || next.user.id!==initial.user.id) throw Error('Incorrect returning account');
  const raw="Theory 1 (Logic).\n";
  const {draft}=await call('drafts',{raw,title:'Logic'});
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
  const sourceHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  const proofStats={sourceHash,version:this.version,complete:true,axioms:0,theorems:0,confirmed:0,stamps:[]};
  const python={boolean:false,bodies:["# Theory\ntheory = ada.argument(theme='theory', auto_declare=True)\ntheories = (theory,)"]};
  const {publication}=await call('publications',{draftId:draft.id,revision:draft.revision,proofStats,python});
  const url='https://library.example/api/publications/'+publication.id+'/python.zip';
  const file=await worker.fetch(new Request(url),env);
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(!file.ok||bytes.length<10000||bytes[0]!==80||bytes[1]!==75)throw Error('Python ZIP unavailable');
  return new Response('Google sign-in, publication and stored Python ZIP download OK');
 }
}
export default {async test(ctrl,env){
 const res=await env.DB.get(env.DB.idFromName('test')).fetch('https://test.example');
 if (!res.ok) throw Error('Runtime smoke failed');
 console.log(await res.text());
}};
