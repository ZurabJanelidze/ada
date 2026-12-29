import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../tools/'+name+'.js',import.meta.url),'utf8');

test('typing and undo grouping work with only a clock and a text sink',()=>{
 const timers=new Map();
 let id=0;
 const clock={
   setTimeout(fn){timers.set(++id,fn);return id},
   clearTimeout(key){timers.delete(key)}
 };
 const {NotebookInput,nbVisibleReading,nbTextChange}=runInNewContext(
   read('notebook_input')+'\n;({NotebookInput,nbVisibleReading,nbTextChange})',clock);
 const batch=[],input=new NotebookInput(value=>batch.push(value));
 const edit={pendingWord:{join:false}};
 input.push(edit,'A',1);
 edit.pendingWord={join:true};
 input.push(edit,'A(',2);
 edit.pendingWord={join:false};
 input.push(edit,'A( b',4);
 assert.equal(timers.size,1);
 assert.equal(batch.length,0);
 for(const fn of timers.values())fn();
 assert.equal(batch[0].visible,'A( b');
 assert.equal(batch[0].words[0].visible,'A(');
 assert.equal(input.pending,null);
 const shown=nbVisibleReading('For any F(), F(x).',[{from:0,to:13,words:''}]);
 assert.equal(shown.text,'F(x).');
 const changed=nbTextChange(shown,'F((x).',3);
 assert.equal(changed.source,'For any F(), F((x).');
 assert.equal(changed.text,'F((x).');
 assert.equal(nbTextChange(changed,'F().',2).text,'F().')
});

test('text classification works without loading the interpretation or proof engines',()=>{
 const syntax=runInNewContext(read('manuscript_syntax')+'\n;({leoStarter,leoGoalLead})');
 assert.equal(syntax.leoStarter('Assume P('),'assume');
 assert.equal(syntax.leoGoalLead('Our goal is to prove Q('),'Our goal is to prove ');
 for(const file of ['notebook_input','notebook_typing','manuscript_syntax','manuscript_authorship']){
   assert.doesNotMatch(read(file),/\b(?:Worker|leoClauseAt|leoBareBefore|leoArgumentEntries|leoExpandCompounds|leoRequest|readRequestedProofs|checkingPlan|dispatchCheck|leoPaperGroup)\b/)
 }
});

test('a delayed clause response has no editor access and is ignored if the request is obsolete',async()=>{
 const js=read('leo_requests');
 assert.doesNotMatch(js,/\b(?:editor|notebook|document|window|active)\s*(?:\.|\?\.)/);
 const worker={postMessage(message){this.sent=message},terminate(){this.stopped=true}};
 const readProofs=runInNewContext(js+'\n;leoClauseWorker=()=>worker;readRequestedProofs',{worker,performance});
 const group={unread:true,parts:[[{text:'Assume P(x).'}]]};
 let current=true;
 const pending=readProofs([], [group],()=>current);
 assert.equal(worker.sent.type,'leo-clauses');
 assert.deepEqual(Object.keys(worker.sent).sort(),['parts','type']);
 current=false;
 worker.onmessage({data:[]});
 assert.equal(await pending,false);
 assert.equal(group.unread,true);
 assert.equal(worker.stopped,true)
});
