import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {copyFileSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {checkerVersion} from '../worker/checker-versions.mjs';
import {installStandards,readEdition} from '../tools/standard-deploy.mjs';

const from='3aa00fd3-5745-4237-8eeb-5d389631db88';
const to='ecd1ba48-5cc1-45e8-adf8-9828c0c1cda9';
const sha=s=>createHash('sha256').update(s).digest('hex');
const author='zurabjanelidze';
const title='Principles';
const header='Theory 1 (Principles).\nTheorem 1.1. For any x, x = x.\n';
const body=header+'Let x be arbitrary. Conclude x = x. QED.';
const raw=header+"# Repeated symbols "+("‘x’🙂 ∈ Ω'; ".repeat(19000))+'\nLet y be arbitrary. Conclude y = y. QED.';
const report=source=>({kernel:'57',version:checkerVersion('57'),sourceHash:sha(source),theorems:1,confirmed:1,
  complete:true,axioms:0,stamps:['1.1']});
const book={id:to,author,title,version:'v8',ancestors:[],parents:[],raw,proofStats:report(raw),
  expectedSourceHash:sha(body),expectedManuscriptHash:sha(body),expectedCoverRevision:0,structureLines:'S|S,S,,SSSS',
  python:{kernel:'57',boolean:false,bodies:["# Theory\ntheory = ada.argument(theme='theory', auto_declare=True)\ntheories = (theory,)\n"]}};

function setup(t){
  const tmp=mkdtempSync(join(tmpdir(),'ada-maintenance-'));
  const db=new DatabaseSync(':memory:');
  t.after(()=>{db.close();rmSync(tmp,{recursive:true,force:true})});
  db.exec('PRAGMA foreign_keys=ON');
  const dir=new URL('../migrations/',import.meta.url);
  for(const name of readdirSync(dir).filter(n=>n.endsWith('.sql')).sort())db.exec(readFileSync(new URL(name,dir),'utf8'));
  db.exec("INSERT INTO accounts(id,username,salt,verifier,iterations,created_at) VALUES('a','zurabjanelidze','s','v',1,'now');"+
    "INSERT INTO drafts(id,owner,title,raw,revision,updated_at) VALUES('d','a','Private','Untouched',9,'now')");
  for(const [id,edition] of [[from,7],[to,8]])db.prepare("INSERT INTO publications "+
    "(id,draft_id,revision,edition,author,title,raw,manuscript_hash,use_boolean,parents,ancestors,summary,published_at,proof_stats) "+
    "VALUES(?,'d',?,?,?,?,?,?,0,'[]','[]','Summary','now',?)").run(id,edition,edition,author,title,body,sha(body),JSON.stringify(report(body)));
  db.prepare("INSERT INTO publication_python VALUES(?,8,'[]','old','old',2,'publisher',?,1,0)").run(to,sha('abc'));
  db.prepare("INSERT INTO publication_python_parts VALUES(?,0,'YWJj')").run(to);
  db.prepare("INSERT INTO publication_contexts VALUES(?,'old','old','[]','a','b',0,1,'data')").run(to);
  const select=sql=>sql.split(';').filter(Boolean).map(s=>db.prepare(s).all());
  const apply=sql=>{
    assert.ok(sql.split('\n').every(s=>Buffer.byteLength(s)<96000));
    assert.doesNotMatch(sql,/\b(?:accounts|drafts)\b/);
    db.exec('BEGIN');
    try{db.exec(sql);db.exec('COMMIT')}catch(error){db.exec('ROLLBACK');throw error}
  };
  return {db,books:[book],log:()=>{},folder:tmp,tmp,select,apply};
}
test('a bounded maintenance import preserves historical editions and drafts and skips a second install',async t=>{
  const options=setup(t),{db,select}=options;
  const history=db.prepare('SELECT * FROM publications WHERE edition=7').get();
  await installStandards(options);
  const row=readEdition(select,to);
  assert.equal(row.raw,raw);
  assert.equal(row.contexts.length,0);
  assert.equal(row.structure_lines,book.structureLines);
  assert.deepEqual(JSON.parse(row.proof_stats).editionState.previousSources,[{ancestors:[],hashes:[sha(body)]}]);
  assert.deepEqual(db.prepare('SELECT * FROM publications WHERE edition=7').get(),history);
  assert.equal(db.prepare('SELECT raw FROM drafts').get().raw,'Untouched');
  const backup=readdirSync(options.tmp).find(n=>n.startsWith('before-'));
  assert.equal(JSON.parse(readFileSync(join(options.tmp,backup,to+'.json'))).contexts.length,1);
  await installStandards({...options,apply:()=>assert.fail('did not skip')});
});
test('a racing edit aborts the import before the publication or ZIP is replaced',async t=>{
  const options=setup(t);
  await assert.rejects(installStandards({...options,apply:sql=>{
    options.db.prepare('UPDATE publications SET raw=? WHERE id=?').run('concurrent change',to);
    options.apply(sql);
  }}),/CHECK constraint/);
  const row=readEdition(options.select,to);
  assert.equal(row.raw,'concurrent change');
  assert.equal(row.parts[0].data,'YWJj');
  assert.equal(row.contexts.length,1);
});
test('declaration changes and malformed line coverage cannot be installed',async t=>{
  const options=setup(t);
  const changed=raw.replace('x = x','x = y');
  for(const copy of [{...book,raw:changed,proofStats:report(changed)},{...book,structureLines:'S|S'}])
    await assert.rejects(installStandards({...options,books:[copy],apply:()=>assert.fail('unexpected write')}),/declaration|changed|coverage/);
});

test('the explicit Terminal command accepts the Wrangler import receipt and cannot publish a website',t=>{
  const dir=mkdtempSync(join(tmpdir(),'ada-standard-cli-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const site=join(dir,'site');
  for(const folder of ['src','tools','worker'])mkdirSync(join(site,folder),{recursive:true});
  for(const file of ['deploy.sh','wrangler.jsonc','tools/deploy.mjs','tools/release-checks.mjs',
    'tools/cloudflare-access.mjs','tools/d1-receipt.mjs','tools/workspace-source.mjs','worker/workspace-source.mjs'])
    copyFileSync(new URL('../'+file,import.meta.url),join(site,file));
  writeFileSync(join(site,'src/editions.json'),'[]');
  // Exercise the Terminal adapter independently of the database fixtures.
  writeFileSync(join(site,'tools/standard-deploy.mjs'),`
    import assert from 'node:assert/strict';
    export function readBundle(path){
      assert.ok(path.endsWith('/ADA_Standard_Update/ready'));
      return ['checked'];
    }
    export async function installStandards({books,select,apply}){
      assert.deepEqual(books,['checked']);
      assert.deepEqual(select('SELECT 1;SELECT 2'),[[{value:1}],[{value:2}]]);
      apply('SELECT 3;');
    }`);
  symlinkSync(process.execPath,join(dir,'node'));
  symlinkSync('/usr/bin/dirname',join(dir,'dirname'));
  writeFileSync(join(dir,'offline.cjs'),'globalThis.fetch=()=>process.exit(90)');
  writeFileSync(join(dir,'wrangler'),`#!/bin/bash
case "$*" in
  "whoami --json") echo '{"loggedIn":true,"authType":"User API Token"}' ;;
  "pages project list --json") echo '[{"Project Name":"ada-library","Git Provider":"No"}]' ;;
  "d1 list --json") echo '[{"name":"ada-library","uuid":"stub"}]' ;;
  "d1 execute DB --remote --command SELECT 1;SELECT 2 --json")
    echo '[{"success":true,"results":[{"value":1}]},{"success":true,"results":[{"value":2}]}]' ;;
  "d1 execute DB --remote --file "*/standard.sql" --yes --json")
    [[ "$(<"$6")" == "SELECT 3;" ]] || exit 91
    echo '├ Checking if file needs uploading'
    echo '│ 🌀 Uploading complete.'
    echo '[{"success":true,"results":[{"Total queries executed":1}],"meta":{},"finalBookmark":"mock"}]'
    echo "done" > "$HOME/receipt" ;;
  *) exit 92 ;;
esac
`,{mode:0o700});
  const run=spawnSync('/bin/bash',[join(site,'deploy.sh'),'--standard-specialisations'],{
    cwd:dir,encoding:'utf8',timeout:15000,
    env:{HOME:dir,PATH:dir,TMPDIR:dir,CI:'1',ADA_WRANGLER:join(dir,'wrangler'),
      NODE_OPTIONS:'--require="'+join(dir,'offline.cjs')+'"'}
  });
  assert.ifError(run.error);
  assert.equal(run.status,0,run.stderr);
  assert.equal(readFileSync(join(dir,'receipt'),'utf8').trim(),'done');
});
