// Upload prepared data only. Keep this import graph independent of the
// manuscript reader, Python, proof checker, ZIP tools and release scanner.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {author,primeId,primeBody,programme,reviewedRH} from './rh-editions.mjs';
import {rhSQL,standaloneRHSQL} from './rh-sql.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const folder=new URL('prepared/',programme);
const bundle=file=>new URL(file+'.json',folder);
const backwardsI={
  file:'RH_Backwards_I.ada',
  digest:'98a528d7445695efc663dd1580bfe689b28a186dba40ed766e0819ed233e116d',
  preparedHash:'f5e09c23f9e3effbfcc4622d27378b844aed6e693fcca790004d74f5a842dbfe'
};

function prepared(spec){
  let bytes;
  const hint=spec===backwardsI?' Restore the prepared Backwards I packet.':' Run --check-rh separately.';
  try{bytes=readFileSync(bundle(spec.file))}
  catch{throw Error('Missing prepared edition for '+spec.file+'.'+hint)}
  assert(hash(bytes)===spec.preparedHash,'Prepared data changed for '+spec.file+'.'+hint);
  return JSON.parse(bytes);
}

function pending(spec){
  const digest=hash(readFileSync(new URL(spec.file,programme)));
  assert(digest===spec.digest||digest===spec.linkedDigest,'Source changed after preparation for '+spec.file+'.');
  const b=prepared(spec);
  // The immutable content blocks are ready. Allocate a fresh save ID only
  // when producing an insert, as the editor does for each new draft.
  const parts=b.source.parts||[];
  const stored=parts.length?'@ada-source:'+randomUUID()+':'+parts.length+':'+b.sourceHash:b.source.stored;
  return {...b,source:{parts,stored}};
}

export async function uploadRHBackwards({apply,log=console.log}){
  const item=pending(backwardsI);
  await apply(standaloneRHSQL(item));
  log('Published '+item.title+' · https://ada-library.pages.dev/publication.html?id='+item.id);
}

export async function uploadRH({select,apply,log=console.log}){
  const editions=reviewedRH();
  const known=[{id:primeId,bodyHash:primeBody},...editions];
  const ids=known.map(b=>"'"+b.id+"'").join(',');
  // Read only the IDs and identities of these specific publications. No
  // manuscripts, proof reports or archive contents travel back from D1.
  const [rows]=await select("SELECT p.id,p.manuscript_hash AS hash FROM publications p "+
    "JOIN drafts d ON d.id=p.draft_id JOIN accounts u ON u.id=d.owner "+
    "WHERE p.id IN ("+ids+") AND p.edition=1 AND p.use_boolean=0 "+
    "AND p.author='"+author+"' AND u.username=p.author");
  const existing=new Map(rows.map(row=>[row.id,row.hash]));
  assert(existing.has(primeId),'The original Prime Sums edition is required.');
  for(const spec of known.slice(0,existing.size)){
    assert(existing.get(spec.id)===spec.bodyHash,'Conflicting RH predecessor or edition. Check '+spec.id+'.');
  }
  const items=known.slice(existing.size).map(pending);
  if(!items.length){log('All prepared RH editions are already present.');return}
  const [prime,...prior]=known.slice(0,existing.size).map(b=>({id:b.id,hash:b.bodyHash}));
  log('Uploading '+items.length+' prepared RH edition(s) …');
  await apply(rhSQL({prime,existing:prior,items}));
  for(const b of items)log('Published '+b.title+' · https://ada-library.pages.dev/publication.html?id='+b.id);
}
