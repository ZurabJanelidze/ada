// Run the real entry point against a disposable SQLite database. The
// recording CLI accepts only the intended migration, statements and upload.
import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

test('one Terminal command installs badges and upgrades existing snapshots without publishing a new version',t=>{
  const folder=mkdtempSync(join(tmpdir(),'structure-test-'));
  const dbFile=join(folder,'data.sqlite');
  const db=new DatabaseSync(dbFile);
  t.after(()=>{db.close();rmSync(folder,{recursive:true,force:true})});
  db.exec(`CREATE TABLE publications(id TEXT, revision INTEGER, edition INTEGER, raw TEXT,
    proof_stats TEXT, manuscript_hash TEXT);
    CREATE TABLE drafts(id TEXT,revision INTEGER, raw TEXT);`);
  const body='Theory 1 (Local).\nFormulators 1.1. P(), a.\nAxiom 1.2. P(a).';
  const raw=body+'\n# Unpublished material';
  db.prepare("INSERT INTO publications VALUES ('p',4,7,?,'{}','hash')").run(body);
  db.prepare("INSERT INTO drafts VALUES ('d',8,?)").run(raw);
  const recorder=join(folder,'wrangler.cjs');
  writeFileSync(recorder,`#!${process.execPath}
const fs=require('node:fs'), {DatabaseSync}=require('node:sqlite');
const args=process.argv.slice(2);
const db=new DatabaseSync(process.env.TEST_DB);
const print=data=>console.log(JSON.stringify(data));
switch(args.slice(0,2).join(' ')){
 case 'deploy --dry-run':
  fs.mkdirSync(args[3]); fs.writeFileSync(args[3]+'/index.js','/* builtins */ env.ASSETS.fetch(request)'); break;
 case 'whoami --json':print({loggedIn:true,authType:'User API Token'});break;
 case 'pages project':print([{'Project Name':'ada-library','Git Provider':'No'}]);break;
 case 'd1 list':print([{name:'ada-library',uuid:'test'}]);break;
 case 'd1 migrations':{
  const dir=JSON.parse(fs.readFileSync('wrangler.jsonc')).d1_databases[0].migrations_dir;
  const files=fs.readdirSync(dir);
  if(files.join()!=='0014_structure_badges.sql')process.exit(92);
  db.exec(fs.readFileSync(dir+'/'+files[0],'utf8'));break;
 }
 case 'd1 execute':{
  if(process.env.WRANGLER_LOG!=='log'||process.env.WRANGLER_WRITE_LOGS!=='false')process.exit(96);
  const sql=args[args.indexOf('--command')+1];
  if(!args.includes('--remote')||!args.includes('--json')||sql.includes('Unpublished'))process.exit(93);
  print([{success:true,results:db.prepare(sql).all()}]);break;
 }
 case 'pages deploy':
  for(const path of ['structure.html','assets/structure-badge.js','assets/structure-badge.css'])
    if(!fs.existsSync('public/'+path))process.exit(94);
  fs.writeFileSync(process.env.WRANGLER_OUTPUT_FILE_PATH,JSON.stringify({type:'pages-deploy-detailed',
    environment:'production',pages_project:'ada-library',url:'https://example.test'}));break;
 default:process.exit(95);
}
db.close();`,{mode:0o700});
  const script=fileURLToPath(new URL('../deploy.sh',import.meta.url));
  const result=spawnSync('/bin/bash',[script,'--structure-badges'],{
    cwd:folder,encoding:'utf8',timeout:90000,env:{TEST_DB:dbFile,PATH:process.env.PATH,
      HOME:folder,TMPDIR:folder,CI:'1',ADA_WRANGLER:recorder,
      ADA_PYTHON:process.env.ADA_PYTHON||(existsSync('/opt/anaconda3/bin/python')?'/opt/anaconda3/bin/python':'python3')}});
  assert.equal(result.status,0,result.stdout+result.stderr);
  assert.doesNotMatch(result.stdout+result.stderr,/Unpublished material/);
  assert.match(result.stdout,/Structure scan complete/);
  assert.deepEqual({...db.prepare('SELECT * FROM publications').get()},
    {id:'p',revision:4,edition:7,raw:body,proof_stats:'{}',manuscript_hash:'hash',structure_lines:'S|S,S,S|v60:53:S0I0:-'});
  assert.deepEqual({...db.prepare('SELECT * FROM drafts').get()},
    {id:'d',revision:8,raw,structure_lines:'S|S,S,S,|v60:53:S0I0:-'});
});
