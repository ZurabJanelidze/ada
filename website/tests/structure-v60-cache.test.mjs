import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

const library=readFileSync(new URL('../tools/editor_library.js',import.meta.url),'utf8');
const restore=library.slice(library.indexOf('function applyStoredStructure('),
                            library.indexOf('function manualExample('));

function open(kernelVersion,record,isDraft){
  const calls=[];
  const api={
    kernelVersion,
    supportsStandard:()=>true,
    supportsFreeSlots:()=>true,
    scheduleStructure:()=>calls.push('scan'),
    window:{
      adaRestoreStructure:()=>{calls.push('restore');return true},
      ADACloud:{rememberStructure:()=>calls.push('finish')}
    }
  };
  runInNewContext(restore,api);
  api.applyStoredStructure(record,isDraft);
  return calls
}

test('every kernel recomputes saved grades on open without writing completed readings',()=>{
  for(const value of ['S','U','N']){
    const record={structure:value,structureLines:[{value}],standard:true,freeSlots:true};
    for(const draft of [true,false]){
      assert.deepEqual(open('60',record,draft),['scan']);
      assert.deepEqual(open('59',record,draft),['scan'])
    }
  }
});

test('drafts with unfinished readings can still complete their scans',()=>{
  for(const version of ['59','60','61','62','63','64','65']){
    for(const record of [{},{structure:'?',structureLines:[{value:'?'}]}]){
      assert.deepEqual(open(version,record,true),['scan','finish']);
      assert.deepEqual(open(version,record,false),['scan'])
    }
  }
});
