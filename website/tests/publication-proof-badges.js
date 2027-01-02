// Run with tools/preview_test.py on public/publication.html, also with ?legacy=1.
// Exercise the actual reading model. No editor, network or proof search needed.
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const legacy=new URLSearchParams(location.search).has('legacy');
const raw=[
  'Theory 1 (Wiki).','Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).','Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.5. P(a).','The proof is easy.',
  'Theorem 1.6. P(a).','Proof 1.7.','Conclude 1.7.1. P(a).','QED.',
  'Theorem 1.8. Q(a).','Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.9. Q(a).','Conclude Q(a).','QED.',
  'Theorem-Definition 1.10. Test(x) = Q(x).','Introduce Test(x) = Q(x). QED.',
  'Theorem 1.11. Q(a) and P(a).','Conclude by Axiom 1.3 with a and by Axiom 1.2: Q(a) and P(a). QED.'
].join('\n');
const model=await window.adaReadingModel(raw,[]);
const blocks=JSON.stringify(model.blocks);
const stamps=model.verification.claims.map(c=>c.stamp);
assert(stamps.join()==='1.4,1.5,1.6,1.8,1.9,1.10,1.11','Unexpected fixture '+stamps);
const item={id:'wiki',raw,adaGenerated:legacy,proofStats:{
  ...model.counts,confirmed:stamps.length,stamps,provenance:'publisher'
}};
if(!legacy){
  item.adaProofs=stamps.filter(s=>s!=='1.8');
  item.adaStrategies={
    '1.4':{version:'v22',engine:'anna',engineVersion:3,strategy:'Joining premises in local scopes',
      searchMillis:1234.25,deductions:2,depthSum:3,milo:[['Rule matching','Direct proof'],['Backward inference']],
      tree:[{strategy:'Joining premises in local scopes',children:[
        {strategy:'Rule matching',children:[{strategy:'Direct proof',children:[]}]},
        {strategy:'Rule matching',children:[]}
      ]}]},
    '1.5':{version:'v22',strategy:'Direct proof',searchMillis:.125,deductions:0,depthSum:0},
    '1.6':{version:'v22',engine:'anna',strategy:'Backward inference'},
    '1.9':{version:'v14',strategy:'Forward chaining'},
    '1.10':{automatic:'naming'},
    '1.11':{version:'v22',engine:'tess',engineVersion:1,strategy:'Joint specialisation',deductions:1,depthSum:1}
  }
}
const engines={'1.4':'Anna v3','1.5':'Leo v22','1.6':'Anna v1','1.9':'[ADA] v14','1.11':'Tess v1'};
const popup=()=>document.getElementById('adaProofDetails');
document.getElementById('content').innerHTML='<div class="wrap reading published-work">'+
  '<div id="chapter-label"></div><div id="theory-contents"></div>'+
  '<div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
window.showPublication(item,model);
assert(!document.querySelector('.adaQedBadge'),'A badge escaped into the theorem statement');
for(const stamp of stamps){
  const entry=document.getElementById('item-'+stamp);
  if(stamp==='1.10'){
    assert(!entry.querySelector('[data-tool="proof"],[data-tool="fitch"],.structureBadge'),
      'Naming credit exposed a proof on a definition');
    continue
  }
  const generated=legacy||stamp!=='1.8';
  for(const kind of ['proof','fitch','code']){
    entry.querySelector('[data-tool="'+kind+'"]').click();
    const panel=entry.querySelector('.drawer');
    const badges=panel.querySelectorAll('.adaQedBadge');
    const show=generated&&kind!=='code';
    assert(badges.length===Number(show),'Wrong badge count for '+stamp+' '+kind);
    if(!show)continue;
    const badge=badges[0],end=badge.closest('.adaProofEnd');
    assert(end&&(stamp==='1.6'?end.querySelector('.formula'):end.textContent.trim()==='QED'),
      'Missing closing mark '+stamp+' '+kind);
    assert(badge.tagName==='BUTTON'&&badge.getAttribute('aria-label').includes('[ADA]')&&
      badge.dataset.saturationBadge==='A'&&!badge.matches('.adaBadgePortrait')&&badge.getBoundingClientRect().width>10,
      'Badge is invisible or unlabelled '+stamp);
    assert(!badge.closest('a,pre,code,.fitchDetail')&&
      (kind==='fitch'?badge.closest('.fitchSentence'):badge.closest('p')),'Unexpected badge location');
    badge.scrollIntoView({block:'center',behavior:'instant'});
    await wait(35);
    const step=badge.closest('.fitchStep');
    badge.click();
    assert(popup()&&popup().id===badge.getAttribute('aria-controls')&&
      badge.getAttribute('aria-expanded')==='true'&&!step?.open,'Badge did not open independently');
    const rect=popup().getBoundingClientRect();
    assert(rect.top>=0&&rect.bottom<=innerHeight&&rect.left>=0&&rect.right<=innerWidth,
      'Offscreen strategy details '+JSON.stringify(rect));
    const field=selector=>popup().querySelector(selector)?.textContent;
    assert(field('.adaCertificateTitle')==='Proof certificate'&&
      field('.adaCertificateClaim').startsWith(entry.querySelector('.tag').textContent)&&
      field('.adaCertificateCheck strong')==='Confirmed','Missing proof identification or saved check');
    if(item.adaStrategies?.[stamp]){
      assert(popup().querySelector('.adaEngineName').textContent===engines[stamp],'Wrong engine');
      const names=[...popup().querySelectorAll('li')].map(row=>row.textContent);
      const expected=[item.adaStrategies[stamp].strategy];
      if(stamp==='1.4')expected.push('Rule matching','Direct proof');
      assert(names.join()===expected.join(),'Wrong strategies for '+stamp);
      if(stamp==='1.4'){
        assert(field('.adaSearchTime')==='1.234 s'&&field('.adaDeductions')==='2'&&field('.adaDepthSum')==='3',
          'Missing recorded effort');
        assert(field('.adaMiloPair')==='Rule matching + Direct proof'&&popup().querySelectorAll('.adaMiloPair').length===2,
          'Suggestions lost or mixed with observed strategies');
        popup().querySelector('.adaStrategyTree summary').click();
        await until(()=>popup()?.querySelector('.adaTraceName'));
        const tree=[...popup().querySelectorAll('.adaTraceName')].map(n=>n.textContent);
        assert(tree.join()===expected.concat('Rule matching').join()&&
          popup().querySelector('.adaTraceGroup .adaTraceGroup .adaTraceGroup .adaTraceName').textContent==='Direct proof',
          'Certificate flattened the tree or lost repeated nodes');
        const expanded=popup().getBoundingClientRect();
        assert(expanded.top>=0&&expanded.bottom<=innerHeight&&popup().querySelector('.adaCertificateBody').clientHeight>60,
          'Tree escaped the viewport')
      }else if(stamp==='1.5'){
        assert(field('.adaSearchTime')==='0.125 ms'&&field('.adaDeductions')==='0','Lost sub-millisecond timing or zero cost')
      }else assert(field('.adaSearchTime')==='Not recorded','Invented timing for an older proof');
    }else assert(popup().querySelector('.adaStrategyMissing'),'Invented strategies for '+stamp);
    if(kind==='proof')badge.click();
    else{
      popup().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      assert(document.activeElement===badge,'Focus was not returned to the badge')
    }
    assert(!popup()&&badge.getAttribute('aria-expanded')==='false'&&!step?.open,'Closing proof details failed');
    badge.click();
    document.body.click();
    assert(!popup(),'Click outside should dismiss the open panel');
    if(stamp==='1.4'){
      const hide=document.getElementById('hide-certificates');
      badge.click();
      hide.click();
      assert(!popup()&&!badge.offsetWidth&&hide.getAttribute('aria-checked')==='true','Hide certificates failed');
      assert(end.offsetWidth>0,'Hiding a certificate also hid QED');
      hide.click();
      assert(badge.offsetWidth>0&&hide.getAttribute('aria-checked')==='false','Certificate did not reappear')
    }
  }
}
assert(JSON.stringify(model.blocks)===blocks&&raw===item.raw,'Reader modified shared source or print model');
return {legacy,generated:item.adaProofs?.length??stamps.length,confirmed:stamps.length};
