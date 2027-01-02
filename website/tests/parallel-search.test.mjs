import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const checks=readFileSync(new URL('../tools/editor_checks.js',import.meta.url),'utf8');
const source=checks+'\n'+readFileSync(new URL('../tools/editor_parallel.js',import.meta.url),'utf8');
const teamwork=readFileSync(new URL('../tools/editor_cooperate.js',import.meta.url),'utf8');

test('searching ahead proves earlier definitions privately and only borrows theorem gaps',()=>{
 const commands=['Introduce !claim M(x) = R(x)','Theorem M(c)','Introduce !claim H(t) = M(t)',
   'Theorem H(c)','Proof !checking @4','Prove @4','QED','Proof of @4 by @5'];
 const meta=commands.slice(0,4).map((line,i)=>({root:0,n:String(i+1),
   cmd:line.startsWith('Introduce')?'introduce':'theorem'}));
 meta[3].proofGroup={start:4,end:7,closed:true};
 const targets=meta.map((r,original)=>({original,naming:r.cmd==='introduce',compact:true}));
 const env={theoremWords:new Set(['theorem']),checkingPlan:()=>({lines:commands.slice(),numbers:['1','2','3','4','5','5.1','5.2','5.0'],
   blocks:[],map:[{at:0},{at:1},{at:2},{at:3},{steps:[{at:5}]}]})};
 vm.runInNewContext(source,env);
 const layout={meta,plan:env.checkingPlan(),units:meta.map((_,i)=>({claim:i,index:i}))};
 const run=()=>env.probePlan({snapshot:{meta,layout,states:[]},targets},{target:targets[3],index:3});
 const result=run();
 assert.deepEqual(result.plan.lines,['Introduce M(x) = R(x)',commands[1],'Introduce H(t) = M(t)',...commands.slice(3)]);
 assert.deepEqual(Array.from(result.packet.provisionalLines),['2']);
 assert.equal(result.at,5);
 assert.equal(commands[0],'Introduce !claim M(x) = R(x)');
 commands[2]='!citation-error Unknown reference';
 assert.equal(run(),null);
});

// Exercise the full 1–8 range without launching eight Python runtimes.
// editor-parallel.js exercises actual deductions and replay in Chromium.
function fixture(size){
 const workers=[],found=[],samples=[];
 const targets=Array.from({length:size},(_,claim)=>({claim,searchesLeft:size-claim}));
 const batch={started:0,focus:1,index:0,label:'0',targets,meta:targets};
 const env={
   packed:{},sources:{},importPayload:[],count:1,running:{batch},batchCurrent:()=>true,
   workerEngine(){
     const worker={
       postMessage(packet){this.packet=packet},
       emit(kind,fields={}){this.onmessage({data:{kind,id:this.packet.id,...fields}})},
       terminate(){this.stopped=true}
     };
     workers.push(worker);return worker
   },
   parallelSearchCount:()=>env.count,batchRemaining:()=>60000,
   streamEngine:(lane,fallback)=>env.assignments?.[lane]||fallback,
   currentNums:()=>({stamp:t=>String(t.claim)}),
   proofLens:{activity:(job,phase)=>{job.phase=phase},
     search:(job,m)=>{job.phase=m.seconds?'Searching for a proof':'Finishing search'},lanes:lanes=>{
     env.lanes=Array.from(lanes,item=>item.label);
     env.engines=Array.from(lanes,item=>item.engine);
     env.ids=Array.from(lanes,item=>item.id)
   },
     progress:()=>{},sample:(s,id)=>samples.push([s,id]),found:id=>found.push(id)},
   blink:()=>{},queueMicrotask
 };
 vm.runInNewContext(source,env);
 env.probePlan=(_b,job)=>({at:0,plan:{lines:['Prove'],numbers:[String(job.index)]},provisionalLines:[]});
 const set=(n,k=1)=>{env.count=n;env.changeParallelSearchCount(n,k)};
 return {env,workers,batch,found,samples,set}
}

test('a busy helper keeps its engine when moved and takes the new assignment on its next goal',()=>{
 const {env,workers,batch,set}=fixture(8);
 batch.searchEngine='anna';
 env.assignments={1:'leo',2:'cole',4:'leo'};
 set(4,2);
 for(const worker of workers)worker.emit('ready');
 assert.deepEqual(workers.map(w=>w.packet.searchEngine),['anna','leo']);
 set(4,1);
 assert.deepEqual(env.engines,['leo','anna','leo','leo']);
 workers[0].emit('result',{recipe:[['restate','p']],economy:{engine:'anna'}});
 assert.equal(batch.targets[1].candidate.economy.engine,'anna');
 assert.equal(batch.targets[1].candidate.engine,'anna');
 assert.equal(workers[0].packet.searchEngine,'cole');
 assert.deepEqual(env.engines,['leo','cole','leo','leo']);
 env.closeParallelSearch(batch)
});

function sameProof(count,assignments){
 const f=fixture(1),{env,workers}=f;
 const plan={numbers:['1','2'],lines:['Theorem','Prove @1'],blocks:[]};
 const task={id:9,revision:1,importSet:1,single:{find:true,i:0},layout:{plan,units:[]}};
 Object.assign(env,{currentProofView:()=>null,count,assignments,running:task,revision:1,importSet:1,active:{},inPage:false,
   setTimeout:()=>1,clearTimeout:()=>{},performance:{now:()=>env.now},now:100,
   worker:{postMessage:p=>{env.replay=p}},searchEvent:()=>{},sent:{plan},verifiedResult:()=>true});
 vm.runInNewContext(teamwork,env);
 env.submitProofSearch(task,{searchEngine:'anna',searchLines:['2'],seconds:8});
 for(const w of workers)w.emit('ready');
 return {...f,task}
}

test('one stream can override the default and a uniform team keeps its cooperative start',()=>{
 const solo=sameProof(1,{1:'cole'});
 assert.equal(solo.env.replay.searchEngine,'cole');
 assert.equal(solo.workers.length,0);
 const team=sameProof(2,{1:'leo',2:'leo'});
 assert.ok(team.workers.every(w=>!w.packet.cooperate.whole&&w.packet.searchEngine==='leo'));
 team.env.closeTeam(team.task)
});

test('mixed engines try the same goal and credit the winning engine after strict replay',()=>{
 const {env,workers,task}=sameProof(3,{1:'leo',3:'cole'});
 assert.deepEqual(env.engines,['leo','anna','cole']);
 assert.deepEqual(workers.map(w=>w.packet.searchEngine),env.engines);
 assert.ok(workers.every(w=>w.packet.cooperate.whole&&w.packet.seconds<=1.6&&
   w.packet.probeAt===1&&w.packet.searchLines[0]==='2'));
 workers[0].emit('search',{seconds:1.6});
 env.now+=600;
 const recipe=[['restate','p']];
 workers[2].emit('result',{recipe,economy:{engine:'cole',engineVersion:1}});
 assert.equal(env.replay.replayLines['2'],recipe);
 assert.equal(env.replay.searchEngine,'cole');
 assert.equal(env.replay.seconds,7.4);
 assert.ok(workers.every(w=>w.stopped));
 const rows=[{}, {checkedSteps:recipe}];
 env.teamEconomy(task,rows);
 assert.equal(rows[1].economy.engine,'cole');
 assert.equal(rows[1].economy.searchMillis,600);
 // A retry after failed replay keeps the fresh search's certificate.
 task.searched=true;
 rows[1].economy={engine:'leo'};
 env.teamEconomy(task,rows);
 assert.equal(rows[1].economy.engine,'leo')
});

test('a parallel timeout leaves only replay enabled and retains its cause',()=>{
 const {env,workers,task}=sameProof(2,{1:'leo',2:'cole'});
 workers[0].emit('search',{seconds:1.6});
 env.now+=8001;
 workers[0].emit('result');
 assert.equal(task.teamTimedOut,true);
 assert.equal(env.replay.seconds,0);
 assert.equal(env.replay.searchLines.length,0);
 assert.ok(workers.every(w=>w.stopped))
});

test('a mixed replay follows the winning lane even without a search record',()=>{
 for(const [first,second] of [['jake','lisa'],['leo','jake'],['iris','leo'],['jake','iris']]){
   const {env,workers,task}=sameProof(2,{1:first,2:second});
   workers[1].emit('result',{recipe:[['restate','p']]});
   assert.equal(env.replay.searchEngine,second);
   assert.equal(task.laneEngine,second)
 }
});

test('look-ahead replay preserves the actual helper engine',()=>{
 for(const [first,helper] of [['jake','anna'],['leo','jake'],['iris','jake'],['anna','iris'],['leo','tess'],['tess','leo']]){
   const {env,batch,task}=sameProof(1,{1:first});
   env.submitProofSearch({batch,probeEngine:helper,layout:task.layout},
     {searchEngine:'leo',searchLines:['2'],seconds:8,replayLines:{'2':[['restate','p']]}});
   assert.equal(env.replay.searchEngine,helper)
 }
});

test('after the initial mixed search, engines still share subproofs on the original clock',()=>{
 const {env,workers,task}=sameProof(2,{2:'cole'});
 const first=workers.map(w=>w.packet.id);
 workers[0].emit('search',{seconds:1.6});
 env.now+=1600;
 for(const w of workers)w.emit('result');
 assert.ok(workers.every((w,i)=>!w.packet.cooperate.whole&&!w.packet.cooperate.finish&&
   w.packet.id!==first[i]&&w.packet.previous===first[i]));
 const contribution={goal:'p',recipe:[['restate','p']]};
 workers[0].emit('result',{contribution});
 workers[1].emit('result');
 assert.equal(workers[1].packet.cooperate.shared[0],contribution);
 assert.equal(workers[1].packet.searchEngine,'cole');
 for(const w of workers)w.emit('result');
 assert.ok(workers.every(w=>w.packet.cooperate.finish&&w.packet.seconds<=6.4));
 env.closeTeam(task)
});

for (const [engine,engineVersion] of [['iris',2],['tess',1]]) {
test('a mixed team keeps '+engine+' independent while the other lanes exchange deductions',()=>{
 const {env,workers,task}=sameProof(3,{1:engine,2:'anna',3:'jake'});
 for(const w of workers)w.emit('result');
 const contribution={goal:'p',recipe:[['restate','p']]};
 workers[2].emit('result',{contribution});
 workers[0].emit('result');
 workers[1].emit('result');
 assert.equal(workers[0].packet.searchEngine,engine);
 assert.equal(workers[0].packet.cooperate.shared.length,0);
 assert.equal(workers[1].packet.cooperate.shared[0],contribution);
 workers[0].emit('result',{recipe:[['restate','q']],economy:{engine,engineVersion}});
 assert.equal(env.replay.searchEngine,engine);
 assert.equal(task.teamResult.economy.engineVersion,engineVersion);
 assert.equal(task.teamResult.economy.contributors,undefined)
});
}

test('resize a live batch, keep the lead and requeue cancelled work',()=>{
 const {env,workers,batch,found,samples,set}=fixture(12);
 const lead=env.running;
 set(8);
 assert.deepEqual(env.lanes,['0','1','2','3','4','5','6','7']);
 assert.equal(workers.length,7);
 for(const w of workers)w.emit('ready');
 const keep=workers[0].packet;
 workers[1].emit('result',{recipe:[['restate','p']]});
 assert.deepEqual(found,[3]);
 assert.deepEqual(env.lanes,['0','1','8','3','4','5','6','7']);
 set(2);
 assert.deepEqual(env.lanes,['0','1']);
 assert.ok(workers.slice(1).every(w=>w.stopped));
 for(const w of workers.slice(1)){
   w.emit('search-sample',{expression:'late'});
   w.emit('result',{recipe:[['restate','stale']]})
 }
 assert.deepEqual(samples,[]);
 assert.deepEqual(found,[3]);
 set(8);
 assert.deepEqual(env.lanes,['0','1','3','4','5','6','7','8']);
 assert.equal(workers[0].packet,keep);
 assert.deepEqual(batch.targets[2].candidate.recipe,[['restate','p']]);
 set(1);
 assert.deepEqual(env.lanes,['0']);
 assert.ok(workers.every(w=>w.stopped));
 assert.equal(env.running,lead);
 env.closeParallelSearch(batch);
 assert.deepEqual(env.lanes,[])
});

test('only allocate workers for available goals and ignore a late result on Stop',()=>{
 const {env,workers,batch,found,set}=fixture(4);
 batch.targets[1].naming=true;
 set(8);
 assert.deepEqual(env.lanes,['0','2','3']);
 assert.equal(workers.length,2);
 batch.index=2;batch.label='2';set(8);
 workers.forEach(w=>w.emit('ready'));
 assert.deepEqual(env.lanes,['2','3']);
 env.closeParallelSearch(batch);
 workers[1].emit('result',{recipe:[['restate','late']]});
 assert.ok(workers.every(w=>w.stopped));
 assert.deepEqual(found,[]);
 assert.equal(batch.targets[3].candidate,undefined)
});

test('all slider positions keep exactly the requested number when work is available',()=>{
 const {env,workers,batch,set}=fixture(16);
 for(const n of [1,2,3,4,5,6,7,8,7,6,5,4,3,2,1]){
   set(n);
   assert.equal(workers.filter(w=>!w.stopped).length,n-1);
   assert.deepEqual(env.lanes,Array.from({length:n},(_,i)=>String(i)))
 }
 env.closeParallelSearch(batch)
});

test('a failed helper cannot stop the main search or dismiss a surviving worker',()=>{
 const {env,workers,batch,found,set}=fixture(6);
 set(3);
 workers[0].emit('failed');
 assert.equal(env.running.batch,batch);
 assert.ok(workers[0].stopped);
 assert.deepEqual(env.lanes,['0','2']);
 workers[1].emit('ready');
 workers[1].emit('result',{recipe:[['restate','valid']]});
 assert.deepEqual(found,[3]);
 assert.equal(batch.targets[1].candidate,undefined);
 env.closeParallelSearch(batch)
});

test('every split reserves the requested team size and assigns distinct later goals',()=>{
 const {env,workers,batch,set}=fixture(12);
 const team=env.running.team={pool:[]};
 env.resizeTeam=(t,n)=>{
   assert.equal(t,team);
   t.pool=Array.from({length:n},(_,index)=>({index}))
 };
 for(const total of [8,7,6,5,4,3,2,1,2,3,4,5,6,7,8]){
   for(let same=1;same<=total;same++){
     set(total,same);
     assert.equal(workers.filter(w=>!w.stopped).length,total-same);
     assert.deepEqual(env.ids,Array.from({length:total},(_,i)=>i+1));
     assert.deepEqual(env.lanes.slice(same),Array.from({length:total-same},(_,i)=>String(i+1)));
     assert.equal(batch.targets.filter(t=>t.claimed).length,total-same)
   }
 }
 env.closeParallelSearch(batch)
});

test('the lead catches a busy probe and frees its slot for the next goal',()=>{
 const {env,workers,batch,found,samples,set}=fixture(6);
 set(4,2);
 workers.forEach(w=>w.emit('ready'));
 const survivor=workers[1].packet;
 batch.index=1;batch.label='1';
 env.syncParallelSearch(batch);
 assert.ok(workers[0].stopped);
 assert.equal(workers[1].packet,survivor);
 assert.deepEqual(env.lanes,['1','3','2']);
 workers[0].emit('result',{recipe:[['restate','late']]});
 assert.deepEqual(found,[]);
 assert.equal(batch.targets[1].candidate,undefined);
 workers[1].emit('search-sample',{expression:'current'});
 assert.deepEqual(samples,[['current',4]]);
 workers[2].emit('ready');
 assert.equal(workers[2].packet.numbers[0],'3');
 env.closeParallelSearch(batch)
});

test('raising the same-proof allocation uses an idle slot before stopping a busy helper',()=>{
 const {workers,batch,env,found,set}=fixture(3);
 set(3,1);
 for(const w of workers)w.emit('ready');
 workers[0].emit('result',{recipe:[['restate','first']]});
 const active=workers[1].packet;
 set(3,2);
 assert.ok(workers[0].stopped&&!workers[1].stopped);
 assert.equal(workers[1].packet,active);
 workers[1].emit('result',{recipe:[['restate','second']]});
 assert.deepEqual(found,[2,3]);
 assert.deepEqual(batch.targets[2].candidate.recipe,[['restate','second']]);
 env.closeParallelSearch(batch)
});

test('changing one engine retains deductions and ignores the old worker on the same round',()=>{
 const {env,workers,task}=sameProof(2,{});
 const team=task.team,old=team.pool[1];
 workers[0].emit('search',{seconds:2});
 env.now+=800;
 const contribution={goal:'q',recipe:[['restate','q']]};
 workers[0].emit('result',{contribution});
 assert.equal(team.pool[0].phase,'Waiting for team');
 env.changeTeamChannel(team,old,'cole');
 assert.ok(!workers[0].stopped&&workers[1].stopped);
 assert.equal(team.pool[1].phase,'Starting engine');
 workers[1].emit('result',{recipe:[['restate','late']]});
 assert.equal(env.replay,undefined);
 workers[2].emit('ready');
 assert.equal(workers[2].packet.searchEngine,'cole');
 assert.equal(workers[2].packet.cooperate.shared[0],contribution);
 workers[2].emit('result',{recipe:[['restate','accepted']],economy:{engine:'cole'}});
 assert.equal(env.replay.seconds,7.2);
 assert.equal(env.replay.replayLines['2'][0][1],'accepted');
 assert.equal(task.teamResult.economy.engine,'cole')
});

test('a skipped channel stays out of the current goal after resize, and skipping the last ends it',()=>{
 const {env,workers,task}=sameProof(2,{});
 const team=task.team;
 let skipped;
 env.skipLeadSearch=t=>{skipped=t;env.closeTeam(t)};
 env.changeTeamChannel(team,team.pool[1],null);
 assert.equal(team.pool[1].phase,'Skipped');
 assert.ok(workers[1].stopped&&!workers[0].stopped);
 env.resizeTeam(team,1);
 env.resizeTeam(team,2);
 assert.equal(workers.length,2);
 assert.ok(team.pool[1].skipped);
 workers[0].emit('result');
 assert.equal(workers[0].packet.cooperate.round,1);
 env.changeTeamChannel(team,team.pool[0],null);
 assert.equal(skipped,task);
 assert.ok(workers.every(w=>w.stopped));
 assert.equal(env.replay,undefined)
});
