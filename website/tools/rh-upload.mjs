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
  id:'24db6163-58fe-45c7-ad4c-1aebf2aa52cb',
  hash:'98d75b4a92a76ff8e9ac37157b404c3516685cbd483dba13339ae9d49d1c0a77',
  digest:'98a528d7445695efc663dd1580bfe689b28a186dba40ed766e0819ed233e116d',
  preparedHash:'f5e09c23f9e3effbfcc4622d27378b844aed6e693fcca790004d74f5a842dbfe'
};
const backwardsII={
  file:'RH_Backwards_II.ada',
  id:'6a7c7f1d-6073-4da7-afe4-3139d2983589',
  hash:'afb5dceb83e8ab96b5e45aca7b1cca92c0d7b58bed2ce22a2d65878866a82c9d',
  digest:'85adc81a6800f9fdd05a873cc9d44fae615f273964376073b831036810ab77d3',
  preparedHash:'1ff43420cba585c1f58378c82919eab186b89faedf471e326e830462a5305598',
  extension:backwardsI
};
const backwardsIII={
  file:'RH_Backwards_III.ada',
  id:'1ac5c59a-b2b1-4664-b590-19ceb5880028',
  hash:'07cae032de58ec3a3e2abb92bf4fb93e134cf0c80a7e3d02b53de3542f1c05af',
  digest:'9bee948ba164ffa8556df27cbb408094210462cae926b032774f0fdef7515e19',
  preparedHash:'95c64137dc83d2531cf556ce527080151bd039e10472d01f9475d432d4926b34',
  extension:backwardsII
};
const backwardsIV={
  file:'RH_Backwards_IV.ada',
  id:'5c422233-02a0-45a6-b48a-a8eee86cf2bc',
  hash:'d48351ce28331fc68e8db2eae9b76314b5784c0444fd1b3fd8b41ad038d7720e',
  digest:'709a9c68267977d598b511e186f01989f54dd612b54982be02f276d80e9203ee',
  preparedHash:'7bdc34f45f063c6f5819cd92cfed511a1853d8e1101168927e795d9bfac09a9c',
  extension:backwardsIII
};
const volumes=new Map([['I',backwardsI],['II',backwardsII],['III',backwardsIII],['IV',backwardsIV]]);

function prepared(spec){
  let bytes;
  const hint=[...volumes.values()].includes(spec)?' Restore the prepared '+spec.file+'.json.':' Run --check-rh separately.';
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

export async function uploadRHBackwards({apply,log=console.log},volume='I'){
  const spec=volumes.get(volume);
  assert(spec,'Unknown RH volume.');
  const item=pending(spec);
  await apply(standaloneRHSQL(item,spec.extension));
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
