import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeEnv} from './backend-env.mjs';

const migration=readFileSync(new URL('../migrations/0006_publication_acknowledgements.sql',import.meta.url),'utf8');
const ids=[
  '1bdd1eac-3276-460c-a512-fa5bb0642955',
  '9901f3d6-9eef-497c-96f9-431750f4e968',
  '3f1d361f-d5e7-4ba6-9a26-e1cf6c3690c5',
  '0707e020-acef-4688-bf01-d7b3b2942666',
  '45596dfb-ce56-4929-b13f-dad1c3649c15'
];
const author='zurabjanelidze';
function setup(t) {
  const {DB}=makeEnv();
  t.after(()=>DB.close());
  const run=(sql,...args)=>DB.prepare(sql).bind(...args).run();
  const list=sql=>DB.prepare(sql).all().results;
  const notes=()=>new Map(list('SELECT publication_id,cover FROM publication_covers')
    .map(row=>[row.publication_id,JSON.parse(row.cover)]));
  function publish(id,series=id,edition=1,name=author,cover={}) {
    run("INSERT OR IGNORE INTO accounts(id,username,salt,verifier,iterations,created_at) VALUES(?,?,'','',1,'2026-01-01')",name,name);
    run("INSERT OR IGNORE INTO drafts(id,owner,title,raw,revision,updated_at) VALUES(?,?,'Working title','New work',3,'2026-12-10')",series,name);
    run(`INSERT INTO publications(id,draft_id,revision,edition,author,title,raw,manuscript_hash,use_boolean,parents,ancestors,summary,published_at)
      VALUES(?,?,?,?,?, ?,?,'fingerprint',0,'[]','[]','Published abstract','2026-12-10')`,id,series,edition,edition,name,
      'Changed title '+edition,'// @cover v1 '+JSON.stringify({title:'Title',...cover})+'\nTheory 1 (Test).\n');
  }
  return {publish,run,list,notes};
}
test('Acknowledgements follow the five selected series and leave checked manuscripts and work in progress untouched',t=>{
  const {publish,run,list,notes}=setup(t);
  for(const id of ids)publish(id);
  publish('revised-ordinals',ids[4],2);
  publish('other-publication');
  const before=['publications','drafts'].map(name=>list('SELECT * FROM '+name));
  run(migration);
  const covers=notes();
  assert.equal(covers.size,5);
  const targets=[...ids.slice(0,4),'revised-ordinals'];
  for(const [i,word] of ['Gentzen','Halmos','Enderton','Tarski','ordinal arithmetic'].entries()){
    const value=covers.get(targets[i]);
    assert.deepEqual(Object.keys(value),['acknowledgements']);
    assert.ok(value.acknowledgements.includes(word));
    assert.match(value.acknowledgements,/\n\nOpenAI’s ChatGPT assisted/);
  }
  run(migration);
  assert.deepEqual(notes(),covers);
  assert.deepEqual(['publications','drafts'].map(name=>list('SELECT * FROM '+name)),before);
});
test('Credits preserve author-supplied text and previously edited covers, and exclude a different publisher',t=>{
  const {publish,run,notes}=setup(t);
  publish(ids[0],ids[0],1,'anotherauthor');
  publish(ids[1],ids[1],1,author,{acknowledgements:'Existing credit'});
  publish(ids[2]);
  run('INSERT INTO publication_covers(publication_id,cover) VALUES(?,?)',ids[2],JSON.stringify({acknowledgements:'Edited credit'}));
  run(migration);
  assert.deepEqual([...notes()],[[ids[2],{acknowledgements:'Edited credit'}]]);
});
