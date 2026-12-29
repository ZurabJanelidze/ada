import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const script=readFileSync(new URL('../tools/performance_work.js',import.meta.url),'utf8');
function fixture(longTasks=false){
 let now=0,deliver;
 const records=[];
 class Observer{
   static supportedEntryTypes=['longtask'];
   constructor(fn){deliver=()=>fn({getEntries:()=>this.takeRecords()})}
   observe({type}){assert.equal(type,'longtask')}
   takeRecords(){return records.splice(0)}
 }
 const ctx={performance:{now:()=>now},navigator:{hardwareConcurrency:8},PerformanceObserver:longTasks?Observer:undefined};
 ctx.window=ctx;
 runInNewContext(script,ctx);
 const {snapshot,track}=ctx.adaLabWork;
 function worker(type='proof'){
   const w=Object.assign(new EventTarget(),{
     terminate(){this.stopped=true},
     postMessage(fail){if(fail)throw Error('Cannot send')},
     reply(data){this.dispatchEvent(Object.assign(new Event('message'),{data}))}
   });
   track(w,type);
   return w
 }
 return {tick:t=>now+=t,worker,snapshot,track,records,deliver}
}

test('counts each occupied worker once across progress, queues, termination and idle time',()=>{
 const {worker,tick,snapshot}=fixture();
 const a=worker(),b=worker();
 tick(40);a.postMessage();tick(100);a.reply({kind:'checking'});a.postMessage();
 b.postMessage();tick(200);b.reply({kind:'proof-found'});a.reply({kind:'result'});
 assert.equal(snapshot().active,2);
 assert.equal(snapshot().busyMs,500);
 tick(50);a.reply({kind:'wording'});tick(50);b.terminate();b.terminate();b.reply({kind:'result'});
 tick(1000);
 assert.deepEqual({...snapshot()},{active:0,cores:8,busyMs:650,mainMs:0,mainSupported:false});
 assert.throws(()=>a.postMessage(true));
 assert.equal(snapshot().active,0)
});

test('reused chart and TeX workers settle exactly once on completion, errors or termination',()=>{
 const {worker,tick,snapshot,track}=fixture();
 const tex=worker('tex'),chart=worker('chart');
 track(tex,'tex');
 tex.postMessage();chart.postMessage();
 chart.reply({done:3});tex.reply({state:'progress'});tick(20);
 chart.reply({result:{}});tex.reply({state:'ready'});
 assert.equal(snapshot().active,0);
 tex.postMessage();chart.postMessage();tick(10);
 chart.reply({error:'aborted'});tex.reply({state:'error'});
 for(const type of ['messageerror','error']){
   tex.postMessage();
   tick(5);tex.dispatchEvent(new Event(type));tex.terminate()
 }
 assert.equal(snapshot().busyMs,70);
 assert.equal(snapshot().active,0)
});

test('main thread durations are drained once and stay separate from worker time',()=>{
 const {snapshot,deliver,records}=fixture(true);
 records.push({duration:90},{duration:50});deliver();records.push({duration:70});
 assert.equal(snapshot().mainSupported,true);
 assert.equal(snapshot().mainMs,210);
 deliver();
 assert.equal(snapshot().mainMs,210);
 assert.equal(snapshot().busyMs,0)
});

test('history splits overlapping jobs, expires old bins and never replays an earlier second after reset',()=>{
 let t=10;
 const window={};
 const js=readFileSync(new URL('../tools/performance_history.js',import.meta.url),'utf8');
 runInNewContext(js,{window,performance:{now:()=>t}});
 const {series,work,bytes}=window.adaLabHistory;
 work('busy',300,1700,2);
 work('main',900,1200);
 bytes('sent',450);t=1001;bytes('received',800);
 assert.deepEqual(series(2000,0).map(x=>x.cpu).join(),'150,160');
 assert.equal(series(2000,1000)[0].received,800);
 assert.equal(series(2000,1000)[0].sent,0);
 assert.equal(series(2000,1900).length,0);
 work('busy',10000,610000,1);
 const recent=series(610000,0);
 assert.equal(recent.length,300);
 assert.ok(recent.every(s=>s.cpu===100&&s.sent===0&&s.received===0))
});
