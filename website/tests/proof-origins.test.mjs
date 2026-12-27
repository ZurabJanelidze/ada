import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import checker from '../worker/checker.json' with {type:'json'};
import {publicationProofKeys,proofFingerprint,localOriginKeys} from '../worker/declarations.mjs';
import {generatedSourceHash} from '../worker/index.mjs';
import {generatedField, portableOrigins, generatedProofStamps, entirelyGenerated, matchingDraftProofStamps} from '../worker/proof-origins.mjs';
import {refreshOrigins} from '../tools/proof-origins.mjs';
import {encodeSource} from '../worker/workspace-source.mjs';
import {publicationSource} from '../tools/release-checks.mjs';
import {backfillStructure} from '../tools/structure-backfill.mjs';
import {gzipSync} from 'node:zlib';

const hash=text=>createHash('sha256').update(text).digest('hex');
const body='Theory 1 (A).\nTheorem 1.1. For any x, if P(x) then P(x).\nLet x be such that P(x). Conclude P(x). QED.';
const stats=raw=>({version:checker.version,provenance:'library',sourceHash:hash(raw),
  complete:true,axioms:0,theorems:1,confirmed:1,stamps:['1.1']});

const migrations=new URL('../migrations/',import.meta.url);
const sql=name=>readFileSync(new URL(name,migrations),'utf8');
function originsDatabase(t) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  for(const name of readdirSync(migrations).sort())if(name<'0013_'&&name.endsWith('.sql'))db.exec(sql(name));
  return db;
}

test('Sets v7 attribution repair requires both reviewed snapshots and changes only the credit',t=>{
  const db=originsDatabase(t);
  db.exec(`INSERT INTO accounts VALUES ('a','author','s','v',1,'today');
    INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES ('d','a','Sets','private',7,'today')`);
  const insert=db.prepare(`INSERT INTO publications
    (id,draft_id,revision,edition,author,title,raw,manuscript_hash,use_boolean,parents,ancestors,summary,published_at,proof_stats,ada_source_hash)
    VALUES (?,'d',?,?,'author','Sets',?,?,0,'[]',?,'','today',?,?)`);
  const bodyHash='b55e0b954365698a4a634e4528c5ace01adb3a74c9b47e77cb822c554c5787bd';
  const stamps=Array.from({length:167},(_,i)=>'2.'+(i+1));
  for(const [id,n,sourceHash] of [
    ['3bc3ad6b-dd0f-46c3-b623-94e7a6f2117d',6,'d320f5fdd7c907424edb98dd731632b663ec7ef32bf0e23712da0697b6d34c0e'],
    ['98c839ec-ed6c-4d4a-b8fd-f0ba4e525af5',7,'1f54b3e2c2509de98e38b749e659f0a11f7c969025fa4bbbd872ccfe70107c31']
  ]){
    const proof_stats={...stats(''),sourceHash,theorems:167,confirmed:167,stamps};
    insert.run(id,n,n,'saved '+n,bodyHash,JSON.stringify(['parent-'+n]),JSON.stringify(proof_stats),n===6?sourceHash:'');
  }
  const repair=()=>db.exec(sql('0013_sets_origin.sql'));
  const rows=()=>db.prepare('SELECT raw,proof_stats,ada_source_hash FROM publications ORDER BY edition').all();
  const badges=()=>db.prepare(`SELECT ${generatedField} FROM publications p ORDER BY p.edition`).all().map(p=>p.adaGenerated);
  const original=rows();
  assert.equal(original[1].ada_source_hash,'');
  assert.deepEqual(badges(),[1,1],'identical local proofs qualify before the stored credit is repaired');
  db.prepare('UPDATE publications SET manuscript_hash=? WHERE edition=7').run(hash('changed'));
  repair();
  assert.deepEqual(rows(),original);
  assert.deepEqual(badges(),[1,0]);
  db.prepare('UPDATE publications SET manuscript_hash=? WHERE edition=7').run(bodyHash);
  repair();repair();
  original[1].ada_source_hash=JSON.parse(original[1].proof_stats).sourceHash;
  assert.deepEqual(rows(),original);
  assert.deepEqual(badges(),[1,1]);
});

test('an earlier credit applies only to identical checked local text in the same series with changed inheritance',t=>{
  const db=originsDatabase(t);
  db.exec("INSERT INTO accounts VALUES ('a','author','s','v',1,'today')");
  for(const id of ['original','copy','other']) db.prepare(`INSERT INTO drafts
    (id,owner,title,raw,revision,updated_at) VALUES (?,'a','Sets','private',6,'today')`).run(id);
  const insert=db.prepare(`INSERT INTO publications
    (id,draft_id,series_id,revision,edition,author,title,raw,manuscript_hash,use_boolean,parents,ancestors,summary,published_at,proof_stats,ada_source_hash)
    VALUES (?,?,?,?,?,'author','Sets',?,?,0,?,?,'','today',?,?)`);
  function add(id,n,draft,series,parent,source=body,overrides={}) {
    const lineage=JSON.stringify([parent]),raw='// @imports '+lineage+'\n'+source;
    insert.run(id,draft,series,n,n,raw,hash(source),lineage,lineage,
      JSON.stringify({...stats(raw),...overrides}),id==='credited'?hash(raw):'');
  }
  add('older',1,'original',null,'first');
  add('credited',2,'original',null,'second');
  add('match',3,'copy','original','third');
  add('unchanged-parent',4,'copy','original','second');
  add('edited',5,'copy','original','third',body.replace('Conclude P(x)','Conclude Q(x)'));
  add('renumbered',6,'copy','original','third',body,{stamps:['1.2']});
  add('unrelated',3,'other',null,'third');
  const credited=()=>db.prepare(`SELECT p.id,${generatedField} FROM publications p ORDER BY p.edition`)
    .all().filter(row=>row.adaGenerated).map(row=>row.id);
  assert.deepEqual(credited(),['credited','match']);
  assert.equal(db.prepare("SELECT ada_source_hash FROM publications WHERE id='match'").get().ada_source_hash,'');
  db.exec("UPDATE publications SET ada_source_hash='' WHERE id='credited'");
  assert.deepEqual(credited(),[]);
});
function saved(item={},overrides={}) {
  const {context,keys}=publicationProofKeys(body),codes='-c',edges=[];
  const seal=proofFingerprint([context,keys,codes,edges]);
  const strategies=[{unit:1,version:'v14',strategy:'Direct proof',deductions:1,depthSum:2,...item}];
  const strategySeal=proofFingerprint([seal,strategies]);
  return '// @proofs v1 '+JSON.stringify({context,keys,codes,edges,seal,strategies,strategySeal,...overrides})+'\n'+body;
}

test('maintenance checks the original multipart source and stops on missing or damaged parts',async t=>{
  const db=new DatabaseSync(':memory:');
  const tmp=mkdtempSync(join(tmpdir(),'ada-source-test-'));
  t.after(()=>{db.close();rmSync(tmp,{recursive:true,force:true})});
  for(const name of readdirSync(migrations).sort())if(name.endsWith('.sql'))db.exec(sql(name));
  const raw='\uFEFF'+saved({},{notes:'𝒜λ'.repeat(730000)});
  const {stored,parts}=await encodeSource(raw);
  assert.ok(parts.length>4);
  const select=sql=>db.prepare(sql).all();
  db.exec("INSERT INTO accounts VALUES('a','author','s','v',1,'today')");
  db.prepare("INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES ('d','a','Book',?,1,'today')").run(stored);
  db.prepare(`INSERT INTO publications
    (id,draft_id,revision,edition,author,title,raw,manuscript_hash,use_boolean,parents,ancestors,summary,published_at,proof_stats)
    VALUES('p','d',1,1,'author','Book',?,?,0,'[]','[]','','today',?)`)
    .run(stored,hash(body),JSON.stringify(stats(raw)));
  const put=db.prepare('INSERT INTO workspace_source_parts(source,part,data) VALUES(?,?,?)');
  parts.forEach((data,i)=>put.run(stored,i,data));
  const read=()=>publicationSource(select,{id:'p',publishedAt:'today'}).raw;
  assert.equal(hash(read()),hash(raw));
  let scans=0;
  const count=await backfillStructure({execute:select,log(){},inspect:async text=>{
    scans++;
    assert.equal(hash(text),hash(raw));
    return {structure:'S',structureLines:[{value:'S'},{value:'S'},{value:'S'}]};
  }});
  assert.equal(scans,1);
  assert.equal(count.publications.S+count.drafts.S,2);
  const credit=()=>refreshOrigins({tmp,select,log(){},apply:path=>db.exec(readFileSync(path,'utf8'))});
  await credit();
  assert.equal(select('SELECT ada_source_hash FROM publications')[0].ada_source_hash,hash(raw));
  db.exec('UPDATE publications SET ada_source_hash=NULL; DELETE FROM workspace_source_parts WHERE part=1');
  assert.throws(read,/source parts/);
  put.run(stored,1,gzipSync('changed').toString('base64'));
  await assert.rejects(credit,/checksum/);
  assert.equal(select('SELECT ada_source_hash FROM publications')[0].ada_source_hash,null);
});

test('legacy strategy attribution requires a complete, valid record and cannot override explicit origins',async()=>{
  const valid=saved(),{seal}=JSON.parse(valid.split('\n')[0].slice('// @proofs v1 '.length));
  assert.equal(await generatedSourceHash(valid,stats(valid)),hash(valid));
  const latest=saved({version:'v17',strategy:'Collecting definitions'});
  assert.equal(await generatedSourceHash(latest,stats(latest)),hash(latest));
  for(const bad of [
    saved({version:'v16',strategy:'Collecting definitions'}),
    saved({unit:0}),saved({version:'v999'}),saved({strategy:'Equational paths'}),saved({depthSum:0}),
    saved({tree:[{strategy:'Direct proof',children:[{}]}]}),saved({},{strategySeal:'incorrect'}),
    saved({},{originSeal:'invalid'}),saved({},{generated:'-1'}),
    saved({},{generated:'-0',originSeal:proofFingerprint([seal,'-0'])})
  ]) assert.equal(await generatedSourceHash(bad,stats(bad)),'');
});

test('migration inspects only pending historical records once and ties credit to the original check',async t=>{
  const tmp=mkdtempSync(join(tmpdir(),'ada-origin-test-')),db=new DatabaseSync(':memory:');
  t.after(()=>{db.close();rmSync(tmp,{recursive:true,force:true})});
  const migrations=new URL('../migrations/',import.meta.url);
  const migrate=name=>db.exec(readFileSync(new URL(name,migrations),'utf8'));
  for(const name of readdirSync(migrations).sort()) if(name<'0011_' && name.endsWith('.sql')) migrate(name);
  db.exec(`INSERT INTO accounts VALUES('a','author','s','v',1,'today');
    INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES ('d','a','Book','private',4,'today')`);
  const insert=db.prepare(`INSERT INTO publications
    (id,draft_id,revision,edition,author,title,raw,manuscript_hash,use_boolean,parents,ancestors,summary,published_at,proof_stats)
    VALUES(?,'d',?,?,'author','title',?,?,0,'[]','[]','','today',?)`);
  const valid=saved(),stale=saved().replace('Conclude P(x)','Conclude Q(x)');
  const prior={...stats(valid),version:'old'};
  for(const [id,n,raw,record] of [['a',1,valid,stats(valid)],['b',2,stale,stats(stale)],['c',3,body,stats(body)],['d',4,valid,prior]])
    insert.run(id,n,n,raw,hash(raw),JSON.stringify(record));
  migrate('0011_publication_origins.sql');
  const flags=()=>db.prepare(`SELECT ${generatedField} FROM publications p ORDER BY p.id`).all().map(p=>p.adaGenerated);
  let reads=0,writes=0;
  const backfill=()=>refreshOrigins({tmp,log:()=>{},select:sql=>{
    if (sql.includes('p.raw')) reads++;
    return db.prepare(sql).all();
  },apply:path=>{writes++;db.exec(readFileSync(path,'utf8'))}});
  assert.deepEqual(flags(),[0,0,0,0]);
  await backfill();
  assert.deepEqual(flags(),[1,0,0,0]);
  await backfill();
  assert.equal(reads,2);
  assert.equal(writes,1);
  const update=db.prepare('UPDATE publications SET proof_stats=? WHERE id=?');
  update.run(JSON.stringify(stats(valid)),'d');
  await backfill();
  assert.equal(reads,3);
  assert.deepEqual(flags(),[1,0,0,1]);
  for(const change of [{complete:false},{version:'old'},{sourceHash:hash(body)},{provenance:'unknown'},{confirmed:0}]) {
    update.run(JSON.stringify({...stats(valid),...change}),'a');
    assert.equal(flags()[0],0);
    update.run(JSON.stringify(stats(valid)),'a');
    await backfill();
    assert.equal(flags()[0],1);
  }
  update.run(JSON.stringify({...stats(valid),stamps:['1.2']}),'a');
  assert.equal(flags()[0],0);
  db.prepare("UPDATE publications SET raw=? WHERE id='d'").run(stale);
  assert.deepEqual(flags(),[0,0,0,0]);
  await backfill();
  assert.deepEqual(flags(),[0,0,0,0]);
});


const pair=[
  'Theory 1 (Attribution).','Formulators 1.1. P(), a.',
  'Axiom 1.2. P(a).','Axiom 1.3. P(a).',
  'Theorem 1.4 (First). P(a).','Conclude by Axiom 1.2: P(a). QED.',
  'Theorem 1.5 (Second). P(a).','Conclude as in Theorem 1.4. QED.'
].join('\n');
const two={...stats(pair),theorems:2,confirmed:2,stamps:['1.4','1.5']};
function attributed(body, flags, imports=[], code='c') {
  const {context,keys,claims,identities,claimKeys}=publicationProofKeys(body,imports,{},true);
  const states=keys.map(()=>'-');
  const originProofs=[];
  claims.forEach(({unit},i)=>{
    states[unit]=flags[i];
    if (flags[i]==='1') originProofs.push([unit,identities[unit],claimKeys[unit]]);
  });
  const generated=states.join(''),codes=generated.replace(/[01]/g,code),edges=[];
  const seal=proofFingerprint([context,keys,codes,edges]);
  const originSeal=proofFingerprint([seal,generated]);
  const originProofSeal=proofFingerprint([originSeal,originProofs]);
  return {body,imports,proofs:{context,keys,codes,edges,seal,generated,originSeal,originProofs,originProofSeal}};
}

test('an explicit record with no generated proofs skips attribution parsing on publish and save',()=>{
  const manual=attributed(pair,'00');
  let reads=0;
  const source={...manual,get body(){reads++;return pair}};
  assert.deepEqual(generatedProofStamps(source,two),[]);
  assert.deepEqual(generatedProofStamps(source,two,[{manuscript:source,stamps:[]}]),[]);
  assert.deepEqual(matchingDraftProofStamps({body:pair},two,source),[]);
  assert.equal(reads,0);
});

test('empty origin flags still allow verified credit from history or a matching draft',()=>{
  const manual=attributed(pair,'00'),credited=attributed(pair,'11');
  const history=[{manuscript:manual,stamps:[]},{manuscript:credited,stamps:two.stamps}];
  assert.deepEqual(generatedProofStamps(manual,two,history),two.stamps);
  assert.deepEqual(generatedProofStamps(manual,{...two,complete:false},history),[]);
  assert.deepEqual(generatedProofStamps(attributed(pair.replace('1.2:','1.3:'),'00'),two,history),['1.5']);
  assert.deepEqual(matchingDraftProofStamps(manual,two,credited),two.stamps);
});

test('per-proof origins distinguish mixed, historical, incomplete and damaged records',()=>{
  const manual=attributed(pair,'00'),mixed=attributed(pair,'10'),all=attributed(pair,'11');
  assert.deepEqual(generatedProofStamps(manual,two),[]);
  assert.deepEqual(generatedProofStamps(mixed,two),['1.4']);
  assert.equal(entirelyGenerated(mixed,two),false);
  assert.equal(entirelyGenerated(all,two),true);
  assert.deepEqual(generatedProofStamps(all,{...two,complete:false}),[]);
  assert.deepEqual(generatedProofStamps(all,{...two,stamps:['1.5','1.4']}),[]);
  assert.deepEqual(generatedProofStamps({...all,proofs:{...all.proofs,generated:'----01'}},two),[]);
  const {context,keys,codes,edges,seal}=mixed.proofs;
  const strategies=[{unit:5,version:'v14',strategy:'Direct proof',deductions:1,depthSum:2}];
  const strategySeal=proofFingerprint([seal,strategies]);
  const old={context,keys,codes,edges,seal,strategies,strategySeal};
  assert.deepEqual(generatedProofStamps({body:pair,proofs:old},two),['1.5']);
  assert.deepEqual(matchingDraftProofStamps(manual,two,{body:pair,proofs:old}),['1.5']);
  assert.deepEqual(generatedProofStamps({body:pair,proofs:{...old,...mixed.proofs}},two),['1.4']);
});

test('only a changed proof loses credit when an existing edition is updated',()=>{
  const original=attributed(pair,'11');
  const previous={manuscript:original,stamps:two.stamps};
  const reflowed=pair.replace(' P(a). QED.', ' P(a).\n# comment inside the proof\nQED.');
  assert.deepEqual(generatedProofStamps({...original,body:reflowed},two),two.stamps);
  assert.deepEqual(generatedProofStamps({body:reflowed,displays:{enabled:true,entries:[]}},two,previous),two.stamps);
  const changed=reflowed.replace('1.2:','1.3:');
  assert.deepEqual(generatedProofStamps({...original,body:changed},two),['1.5']);
  assert.deepEqual(generatedProofStamps({body:changed},two,previous),['1.5']);
  const longer=changed+'\nLemma 1.6. P(a).\nConclude as in Theorem 1.4. QED.';
  const three={...two,theorems:3,confirmed:3,stamps:[...two.stamps,'1.6']};
  assert.deepEqual(generatedProofStamps({body:longer},three,previous),['1.5']);
  assert.deepEqual(generatedProofStamps(attributed(longer,'001'),three,previous),['1.5','1.6']);
  assert.equal(entirelyGenerated(attributed(longer,'101'),three,previous),true);
});

test('a private save can credit matching public proofs without disclosing new or modified claims',()=>{
  const published={body:pair};
  const extra='\nTheorem 1.6. P(a).\nConclude as in Theorem 1.4. QED.';
  const changed=attributed(pair.replace('1.2:','1.3:')+extra,'111');
  assert.deepEqual(matchingDraftProofStamps(published,two,changed),['1.5']);
  assert.deepEqual(matchingDraftProofStamps(published,two,attributed(pair,'11',[],'u')),two.stamps);
  assert.deepEqual(matchingDraftProofStamps(published,two,{...changed,body:pair+extra}),['1.5']);
  changed.proofs.originSeal='bad';
  assert.deepEqual(matchingDraftProofStamps(published,two,changed),[]);
  const renamed=pair.replace('(Second). P(a).','(Second). R(a).');
  assert.deepEqual(matchingDraftProofStamps(published,two,attributed(renamed,'11')),['1.4']);
});

test('an inherited proof changing length does not change the local citation or transfer its badge',()=>{
  const parent=source=>({alias:'Parent',title:'Parent',source,filename:'Parent.ada',inherited:true});
  const child='Theory 2 (Child).\nTheorem 2.1. P(a).\nConclude as in Parent.Theorem 1.5. QED.';
  const old=attributed(child,'1',[parent(pair)]);
  const report={...stats(child),stamps:['2.1']};
  const next=attributed(child,'0',[parent(pair.replace('Conclude by','Conclude P(a).\nConclude by'))]);
  assert.notDeepEqual(old.proofs.context,next.proofs.context);
  assert.deepEqual(generatedProofStamps(next,report),[]);
  const previous={manuscript:old,stamps:['2.1']};
  assert.deepEqual(generatedProofStamps(next,report,previous),['2.1']);
  assert.deepEqual(generatedProofStamps({...next,body:child.replace('1.5','1.4')},report,previous),[]);
});

test('a named parent result can move in both line and number while its local proof stays unchanged',()=>{
  const parent=source=>({alias:'Parent',title:'Parent',source,filename:'Parent.ada',inherited:true});
  const start='Theory 1 (Parent).\nFormulators 1.1. P(), a.\nAxiom 1.2 (first). P(a).\n';
  const old=parent(start+'Axiom 1.3. P(a).\nAxiom 1.4 (target). P(a).');
  const current=parent(start+'Axiom 1.3 (target). P(a).\nAxiom 1.4 (replacement). P(a).');
  const body='Theory 2 (Child).\nTheorem 2.1. P(a).\nConclude as in Parent.target. QED.';
  const report={...stats(body),stamps:['2.1']};
  const before=attributed(body,'1',[old]),after=attributed(body,'0',[current]);
  const previous={manuscript:before,stamps:report.stamps};
  const a=publicationProofKeys(body,[old],{},true),b=publicationProofKeys(body,[current],{},true);
  assert.notEqual(a.identities[1],b.identities[1]);
  assert.equal(a.written[1],b.written[1]);
  assert.deepEqual(generatedProofStamps(after,report,previous),report.stamps);
  assert.deepEqual(matchingDraftProofStamps(after,report,before),report.stamps);
  for (const edited of [body.replace('Parent.target','Parent.first'),body.replace('Parent.target','Parent.replacement'),
                        body.replace(' QED.',' Conclude P(a). QED.'),
                        body.replace('2.1. P(a).','2.1. Q(a).')]) {
    const changed=attributed(edited,'0',[current]);
    assert.deepEqual(generatedProofStamps(changed,report,previous),[]);
    assert.deepEqual(matchingDraftProofStamps(changed,report,before),[]);
  }
});

test('a sealed draft awaiting review can credit identical checked public proofs only',()=>{
  const draft=attributed(pair,'11',[],'r');
  assert.deepEqual(generatedProofStamps(draft,two),[]);
  assert.deepEqual(matchingDraftProofStamps({body:pair},two,draft),two.stamps);
  assert.deepEqual(matchingDraftProofStamps({body:pair},{...two,complete:false},draft),[]);
  assert.deepEqual(matchingDraftProofStamps({body:pair},two,{...draft,body:pair.replace('1.2:','1.3:')}),['1.5']);
  assert.deepEqual(matchingDraftProofStamps({body:pair},two,attributed(pair,'11',[],'i')),[]);
  draft.proofs.originSeal='invalid';
  assert.deepEqual(matchingDraftProofStamps({body:pair},two,draft),[]);
});

test('portable publication logs require every local proof, the exact imports and an intact strategy',()=>{
  const imports=[{alias:'Parent',title:'Parent',source:pair,inherited:true}];
  const child='Theory 2 (Child).\nTheorem 2.1. P(a).\nConclude as in Parent.Theorem 1.5. QED.';
  const report={...stats(child),stamps:['2.1']}, header=JSON.stringify(imports);
  const input=attributed(child,'1',imports);
  const record=input.proofs;
  const strategies=[{unit:1,version:'v22',strategy:'Direct proof',deductions:1,depthSum:1}];
  record.strategies=strategies;
  record.strategySeal=proofFingerprint([record.seal,strategies]);
  record.importSeal=proofFingerprint(['ADA53.1/imports',header,record.seal]);
  const full=publicationProofKeys(child,imports,{},true);
  assert.deepEqual(localOriginKeys(child,imports,{}),{...full,context:null});
  const methods={};
  assert.deepEqual(generatedProofStamps(input,report,null,null,methods),report.stamps);
  assert.equal(methods['2.1'].strategy,'Direct proof');
  assert.deepEqual(portableOrigins(input,report,header),methods);
  assert.equal(portableOrigins(input,report,header+' '),undefined);
  assert.equal(portableOrigins(input,{...report,stamps:['2.2']},header),undefined);
  assert.equal(portableOrigins({...input,body:child.replace('1.5','1.4')},report,header),undefined);
  for (const key of ['importSeal','originProofSeal','originSeal','strategySeal','seal','context','generated']) {
    assert.equal(portableOrigins({...input,proofs:{...record,[key]:'bad'}},report,header),undefined,key);
  }
  const originProofs=[[1,'stale',record.originProofs[0][2]]];
  const originProofSeal=proofFingerprint([record.originSeal,originProofs]);
  assert.equal(portableOrigins({...input,proofs:{...record,originProofs,originProofSeal}},report,header),undefined);
});
