import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../tools/structure-lines.js',import.meta.url),'utf8');
const {structureLayout,structureReport}=runInNewContext(source+'\n({structureLayout,structureReport})');
const row=(replacementGrade,extra={})=>({kind:'deduce',status:'ok',replacementGrade,...extra});
const report=(rows,kernel='60')=>structureReport({
  count:rows.length,content:true,incomplete:false,lines:rows.map((_,at)=>({at}))
},rows,kernel);

test('domain size and restriction can attain their maxima on different lines',()=>{
  const rows=[row([0,0]),row([12,0]),row([3,1]),row([2,2])];
  const result=report(rows);
  assert.equal(result.saturationVersion,60);
  assert.deepEqual(result.structureLines.map(line=>line.saturationBadge),['S0I0','S12I0','S3I1','S2I2']);
  assert.equal(result.saturationBadge,'S12I2');
  assert.equal(report(rows.reverse()).saturationBadge,'S12I2');
});

test('checked v65 scope commands have no replacements and preserve the manuscript grade',()=>{
  const headers=['extract from theory','section','subsection','end subsection','end section'];
  const rows=headers.map(kind=>({kind,status:'ok'}));
  assert.equal(report([...rows,row([2,1])],'65').saturationBadge,'S2I1');
  assert.equal(report([...rows,row([2,1]),{kind:'section',status:'error'}],'65').saturationBadge,null);
  const layout=structureLayout(headers.map(cmd=>({cmd,line:{text:cmd}})),
    {lines:headers,map:headers.map((_,at)=>({at}))});
  assert.equal(layout.content,false);
});

test('I qualifiers survive an unsaturated expression or replacement',()=>{
  for(const extra of [{expressionStructure:{saturated:false}},{saturation:['empty slot']},
                      {expressionStructure:{uniform:false,saturated:false}}]){
    for(const i of [0,1,2]){
      const result=report([row([3,0]),row([2,i],extra)]);
      assert.equal(result.structureLines[1].saturationBadge,'I'+i);
      assert.equal(result.saturationBadge,'I'+i);
    }
  }
});

test('a checked repetition differs from an unavailable inspection',()=>{
  const repeat=row([2,3]);
  assert.equal(report([repeat]).saturationBadge,'S2');
  assert.equal(report([{...repeat,saturation:['empty slot']}]).saturationBadge,'');
  for(const incomplete of [row(),row([-1,0]),row([1,4]),row([1,0],{restored:true}),
                           row([1,0],{status:'miss'}),row([1,0],{pending:true})]){
    const result=report([repeat,incomplete]);
    assert.equal(result.saturationBadge,null);
    assert.equal(result.structureLines[0].saturationBadge,'S2');
    assert.equal(result.structureLines[1].saturationBadge,null);
  }
});

test('paragraph steps include the closing QED and ignore the implicit header and link',()=>{
  const rows=[
    {kind:'proof',status:'ok',expressionStructure:{saturated:false}},
    row([4,0]),{kind:'comment',status:'idle'},row([3,1]),
    row([2,2],{kind:'qed'}),{kind:'prooflink',status:'ok'}
  ];
  const block={begin:0,link:5,g:{start:0,end:0,closed:true}};
  const steps=[{step:{},at:1},{step:{comment:true},at:2},{step:{},at:3}];
  const layout=structureLayout([{}],{lines:rows,map:[{block,steps}]});
  const result=structureReport(layout,rows,'60');
  assert.deepEqual(result.structureLines[0].stepBadges,['S4I0',null,'S3I2']);
  assert.equal(result.structureLines[0].saturationBadge,'S4I2');
  assert.equal(result.saturationBadge,'S4I2');
  rows[4].saturation=['unsaturated conclusion'];
  const changed=structureReport(layout,rows,'60');
  assert.deepEqual(changed.structureLines[0].stepBadges,['S4I0',null,'I2']);
  assert.equal(changed.saturationBadge,'I2');
});

test('an empty manuscript cannot earn a badge from a proof header alone',()=>{
  const rows=[{kind:'proof',status:'ok'}];
  const layout={lines:[{at:0}],count:1,incomplete:false,content:false};
  assert.equal(structureReport(layout,rows,'60').saturationBadge,null);
});

test('new readings are independent of kernel version and legacy fields remain readable',()=>{
  const rows=[row([2,3],{standard:false,freeSlots:true})];
  const current=report(rows);
  assert.equal(current.saturationBadge,'S2');
  assert.equal(current.standard,undefined);
  assert.equal(current.freeSlots,undefined);
  for(const kernel of ['53','54','55','57','58','59','60','61','62','63','64','65']){
    const latest=structureReport({lines:[{at:0}],content:true,count:1},rows,kernel,true);
    assert.equal(latest.saturationBadge,'S2');
    assert.equal(latest.saturationKernel,kernel);
    assert.equal(latest.freeSlots,undefined);
    assert.equal(latest.standard,undefined)
  }
  for(const kernel of ['58','59']){
    const prior=report(rows,kernel);
    assert.equal(prior.standard,false);
    assert.equal(prior.freeSlots,true);
    assert.equal(prior.saturationBadge,undefined);
    assert.equal(prior.structureLines[0].saturationBadge,undefined);
  }
});
