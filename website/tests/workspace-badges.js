// Use tools/preview_test.py on public/workspace.html at desktop and phone widths.
// The file preview normally opens signed out. Run the shelf with in-memory records.
const find=s=>document.querySelector(s);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const user={id:'author',username:'author'};
const common={author:user.username,revision:3,updatedAt:'2026-12-24T00:00:00Z',version:'v2'};
const records=[
  {...common,id:'first',title:'Basic Theory of Sets',structure:'S',standard:true,freeSlots:true,adaGenerated:true},
  {...common,id:'second',title:'Basic Logic',structure:'S',standard:false,freeSlots:true},
  {...common,id:'third',title:'Relations',standard:true},
  {...common,id:'fourth',title:'Numbers',structure:'U',adaGenerated:true},
  {...common,id:'fifth',title:'Arithmetic',structure:'S',saturationVersion:60,saturationBadge:'S12I2',adaGenerated:true},
  {...common,id:'sixth',title:'Functions',structure:'N',saturationVersion:60,saturationBadge:'I1'}
];
window.ADACloud={api:async path=>{
  if(path==='session')return {user};
  if(path==='drafts')return {drafts:records};
  if(path==='publications?history=1')return {publications:records};
  throw Error('Unexpected request '+path);
}};
window.ADAInbox={mount:()=>({userId:user.id})};
const workspace=await (await fetch('assets/workspace.js')).text();
new Function('location',workspace)({protocol:'https:'});
await until(()=>find('.published-document'));
for(const type of ['draft','published']){
  const rows=document.querySelectorAll('.'+type+'-document');
  assert(rows.length===records.length,'Missing '+type+' rows');
  const expected=['SA','S','','A','S12I2A','I1'];
  for(const [i,row] of rows.entries()){
    assert(!row.querySelector('.adaProofBadge,.standardBadge,.freeSlotsBadge'),'Retired badge in row '+i);
    const badges=row.querySelectorAll('a.structureBadge');
    const badge=badges[0];
    assert(badges.length===Number(!!expected[i]),type+' expected one combined badge or none in row '+i);
    assert((badge?.dataset.saturationBadge||badge?.dataset.structure||'')===expected[i],
      type+' expected '+expected[i]+' in row '+i+' found '+badge?.outerHTML);
    if(!badge)continue;
    assert(!badge.parentElement.closest('a')&&badge.title.startsWith(type==='draft'?'Draft':'Theory'),'Badge scope');
    badge.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    const box=badge.getBoundingClientRect();
    assert(badge.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)),type+' badge obscured');
  }
}
assert(document.documentElement.scrollWidth<=innerWidth,'Workspace overflows screen');
find('.draft-document').scrollIntoView({block:'start'});
return {width:innerWidth};
