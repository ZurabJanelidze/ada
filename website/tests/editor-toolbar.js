// tools/preview_test.py with both desktop and phone widths.
const id=name=>document.getElementById(name);
const assert=(value,msg)=>{if(!value)throw Error(msg)};
const box=b=>b.getBoundingClientRect();
const accessible=b=>box(b).width>0&&box(b).height>0&&box(b).left>=0&&box(b).right<=innerWidth+1;
const press=(b,key)=>b.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const open=name=>{
  const trigger=id(name),panel=id(trigger.getAttribute('aria-controls'));
  assert(accessible(trigger),'Hidden trigger '+name);
  trigger.click();
  assert(accessible(panel)&&trigger.getAttribute('aria-expanded')==='true','Failed to open '+name);
  return panel
};
await until(()=>id('showSymbols')&&id('stopCompute').disabled);
const source=document.querySelector('.cm-content');
const editor=source.cmView?.view||source.cmView?.rootView?.view||source.cmTile?.root?.view;
const doc=editor.state.doc;
const rows=[id('editorHeader'),id('computeBar'),document.querySelector('#source .toolbar')];
const menus=Array.from(rows[0].querySelectorAll('.documentMenus>button'),b=>b.id);
assert(menus.join()==='file,theoryMenu,proofOptions,viewMenu,helpMenu','Incorrect main menu order');
assert(id('proofOptions').getAttribute('aria-label')==='Proof'&&id('proofOptions').title==='Proof'&&
  id('proofOptionsPanel').getAttribute('aria-label')==='Proof'&&!rows[1].querySelector('#proofOptions'),
  'Proof must be a labelled main menu');
function menuAppearance(name){
  const button=id(name),label=button.querySelector('span');
  const glyph=button.querySelector('svg:first-child'),chevron=button.querySelector('svg:last-child');
  button.getAnimations().forEach(animation=>animation.finish());
  const style=getComputedStyle(button);
  return JSON.stringify([style.font,style.color,style.backgroundColor,style.border,style.borderRadius,
    style.height,style.padding,style.gap,accessible(label),!!glyph&&accessible(glyph),box(chevron).width])
}
function checkClosedMenu(){
  const b=id('proofOptions'),compact=innerWidth<=550;
  assert(b.getAttribute('aria-expanded')==='false','Expected Proof closed');
  assert(compact?b.querySelector('svg:first-child')?.childElementCount&&accessible(b.firstElementChild):
    b.innerText.trim()==='Proof','Missing Proof menu icon or label');
  for(const name of ['theoryMenu','viewMenu'])
    assert(menuAppearance('proofOptions')===menuAppearance(name),'Proof style differs from '+name)
}
checkClosedMenu();
let openAppearance;
const filterJumps={unbadged:'nextUnbadged',unsaturated:'nextUnsaturatedProof'};
function layout(scope='unbadged'){
  for(const row of rows)assert(row.scrollWidth<=row.clientWidth+1,'Toolbar overflow '+row.id+' '+row.scrollWidth);
  for(const [key,name] of Object.entries(filterJumps))
    assert(!!id(name).getClientRects().length===(key===scope),'Wrong visible proof count for '+scope);
  if(box(id('openOutput')).width>100)
    assert(accessible(id('checkStatus')),'Proof status hidden despite available space');
  for(const name of ['searchEngine','limit','duration','computeAllProofs','run','stopCompute','openOutput',
      'prevUnproved','nextUnproved','proofFilterMenu',filterJumps[scope],...menus,'showSymbols','formulators','tokens','expression',
      'renderAll','undo','redo','fold','unfold','display']){
    const b=id(name);
    assert(accessible(b),'Control unavailable '+name);
    const r=box(b),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    assert(b.contains(hit)||hit===b,'Overlapping '+name+' with '+hit?.id+' '+hit?.className);
  }
}
layout();
assert(id('renderAll').innerText.trim()||accessible(id('renderAll').lastElementChild),'Invisible LaTeX switch');
const top=box(rows[2]).bottom;
assert(top<=(innerWidth<=780?185:150),'Crowded header '+top);
const filter=id('proofFilterMenu'),choices=id('proofFilterMenuPanel');
assert(filter.innerText.includes('No A')&&choices.hidden,'Expected No A as the default filter');
press(filter,'ArrowDown');
assert(choices.contains(document.activeElement),'Keyboard did not enter the proof filter');
press(document.activeElement,'End');
assert(document.activeElement.dataset.scope==='unsaturated','Could not reach No S from keyboard');
press(document.activeElement,'Escape');
assert(choices.hidden&&document.activeElement===filter&&filter.innerText.includes('No A'),
  'Escape should preserve the filter and restore focus');
for(const [scope,label] of [['unsaturated','No S'],['unbadged','No A']]){
  const panel=open('proofFilterMenu'),items=Array.from(panel.querySelectorAll('button[data-scope]'));
  assert(panel===choices&&items.length===2&&panel.scrollWidth<=panel.clientWidth+1&&
    box(panel).top>=box(filter).bottom&&box(panel).bottom<=innerHeight,'Clipped proof filter menu');
  for(const item of items){
    const r=box(item);
    assert(accessible(item)&&accessible(item.querySelector('.badgeCount'))&&
      item.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),'Hidden proof choice '+item.dataset.scope)
  }
  const choice=items.find(b=>b.dataset.scope===scope);
  choice.click();
  assert(panel.hidden&&filter.innerText.includes(label)&&choice.getAttribute('aria-pressed')==='true'&&
    items.filter(b=>b.getAttribute('aria-pressed')==='true').length===1,'Filter change failed for '+label);
  layout(scope);
  assert(box(rows[2]).bottom===top,'Selecting '+label+' wrapped the toolbar')
}
const hosted=!!id('library-editions')&&/^https?:$/.test(location.protocol);
assert(!!id('argumentMapper')===hosted,'Only the Lab editor can open the argument mapper');
for(const [menu,items] of Object.entries({
  theoryMenu:['editCover','theoryComplexity','importFolder',...(hosted?['argumentMapper']:[]),'depGraph'],viewMenu:['displaySettings','headings','axiomsFirst'],
  helpMenu:['guide','examples'],exportMenu:['exportPDF','exportLatex'],
  proofOptions:['proofKernel','improveProof','badgeSaturated','assignBadges','checkAfterSearch','autoRecheck','insertSteps','showInferredInputs','deleteProofs']
})){
  const panel=open(menu);
  if(menu==='theoryMenu')openAppearance=menuAppearance(menu);
  if(menu==='viewMenu'||menu==='proofOptions')
    assert(menuAppearance(menu)===openAppearance,'Open menu style differs from Theory for '+menu);
  assert(box(panel).top>=box(id(menu)).bottom&&box(panel).bottom<=innerHeight,'Menu covers trigger or exceeds screen '+menu);
  for(const name of items){
    const b=id(name);
    b.scrollIntoView({block:'nearest'});
    const r=box(b);
    assert(panel.contains(b)&&accessible(b)&&b.innerText.trim(),'Missing menu item '+name);
    assert(b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),'Menu clipped '+name);
  }
  if(menu==='proofOptions'){
    assert(panel.textContent.includes('Proof strategies'),'No strategy viewer');
    assert(id('assignBadges').innerText.trim()==='Assign badges'&&id('deleteProofs').innerText.trim()==='Delete proofs…',
      'Missing badge actions');
    assert(!panel.querySelector('#uniformSearch,#saturatedSearch,#standardSearch,#checkUniformity,#deleteUnbadgedProofs,#deleteAllProofs,#deleteUnsaturatedProofs,#deleteNonstandardProofs'),
      'Obsolete proof controls still in menu');
    const requirement=id('badgeSearchControl'),injection=id('badgeInjection');
    assert(panel.contains(requirement)&&!requirement.querySelector('select')&&
      requirement.contains(id('badgeSaturated'))&&id('badgeSaturated').getAttribute('role')==='switch'&&
      requirement.contains(injection)&&injection.type==='range'&&injection.min==='0'&&injection.max==='3'&&
      ['I0','I1','I2','Off'].every(t=>requirement.innerText.includes(t)),'Expected S and an I slider');
    injection.focus();
    for(const key of ['ArrowUp','ArrowDown','Home','End'])
      assert(press(injection,key)&&document.activeElement===injection,'Menu intercepted I slider '+key);
    if(id('workspacePublish')){
      const advice=id('miloAdvice'),training=id('miloTraining');
      assert(panel.contains(advice)&&advice.getAttribute('role')==='switch'&&
        advice.getAttribute('aria-checked')==='false'&&advice.disabled,'Untrained Milo should stay off');
      assert(panel.contains(training)&&accessible(training)&&training.getAttribute('href')==='/milo'&&
        training.target==='_blank'&&training.relList.contains('noopener'),'Missing separate training link');
      const team=id('proofTeam');
      assert(panel.contains(team)&&accessible(team)&&team.getAttribute('href')==='../team.html'&&
        team.target==='_blank'&&team.relList.contains('noopener'),'Missing team profiles')
    }else assert(!id('miloAdvice')&&!id('miloTraining')&&!id('proofTeam'),'Offline editor exposes hosted pages');
    const slider=id('parallelSearches'),label=id('parallelSearchValue');
    assert(panel.contains(slider)&&accessible(slider)&&slider.type==='range'&&
      slider.min==='1'&&slider.max==='8'&&slider.step==='1'&&!slider.disabled,'Invalid parallel search slider');
    assert(slider.labels[0]?.textContent==='Parallel searches'&&
      id(slider.getAttribute('aria-describedby'))?.innerText.includes('batch time limit'),'Missing parallel search description');
    assert(panel.scrollWidth<=panel.clientWidth+1,'Parallel search controls overflow');
    const same=id('sameProofSearches'),reading=id('sameProofSearchValue');
    const sameKey='ada-proof-editor-same-proof-searches',old=localStorage.getItem(sameKey);
    assert(!id('batchTogether')&&slider.parentNode.contains(same)&&accessible(same)&&
      same.type==='range'&&same.min==='1'&&same.max===slider.value&&same.step==='1'&&
      same.labels[0]?.textContent==='On the same proof','Missing nested slot control');
    const key='ada-proof-editor-parallel-searches',saved=localStorage.getItem(key);
    const enginesKey='ada-proof-editor-stream-engines',previous=localStorage.getItem(enginesKey);
    const assignments=id('streamEngines'),one=id('streamEngine1'),two=id('streamEngine2');
    const choose=(picker,value)=>{
      picker.value=value;
      picker.dispatchEvent(new Event('change',{bubbles:true}));
    };
    assert(id('searchEngine').querySelector('option[value=cole]')?.text==='Cole v1','Missing Cole engine');
    assert(id('searchEngine').querySelector('option[value=lisa]')?.text==='Lisa v1','Missing Lisa engine');
    assert(id('searchEngine').querySelector('option[value=jake]')?.text==='Jake v1','Missing Jake engine');
    assert(id('searchEngine').querySelector('option[value=iris]')?.text==='Iris v2','Missing Iris engine');
    assert(id('searchEngine').querySelector('option[value=tess]')?.text==='Tess v1','Missing Tess engine');
    assert(assignments&&one&&two&&one.value===''&&two.value==='','Streams should follow the default');
    assert(slider.value===(saved||'1')&&slider.value===label.value,'Wrong initial parallel count');
    id('insertSteps').focus();
    press(document.activeElement,'ArrowDown');
    assert(document.activeElement===id('showInferredInputs'),'Cannot reach inferred inputs from the keyboard');
    press(document.activeElement,'ArrowDown');
    assert(document.activeElement===slider,'Cannot reach the slider from the keyboard');
    for(const key of ['ArrowUp','ArrowDown','Home','End'])
      assert(press(slider,key)&&document.activeElement===slider,'Menu intercepted '+key);
    for(const n of ['8','2','1']){
      slider.value=n;
      slider.dispatchEvent(new Event('input',{bubbles:true}));
      assert(label.value===n&&!panel.hidden,'Slider feedback did not update');
      assert(localStorage.getItem(key)===n,'Parallel count was not saved during input');
      if(n==='8'){
        assert(assignments.querySelectorAll('label:not([hidden]) select').length===8&&
          assignments.getAttribute('aria-labelledby')===id('streamEngineTitle').id,'Missing stream engines');
        assert(panel.scrollWidth<=panel.clientWidth+1&&box(panel).bottom<=innerHeight,
          'Engine assignments overran the menu');
        for(const picker of [one,two,id('streamEngine8')]){
          assert(accessible(picker)&&!picker.disabled,'Picker unavailable '+picker.id);
          assert(Array.from(picker.options,o=>o.value).join()===',leo,anna,cole,lisa,jake,iris,tess','Missing picker option');
          picker.focus();
          for(const k of ['ArrowUp','ArrowDown','Home','End'])
            assert(press(picker,k)&&document.activeElement===picker,'Menu intercepted '+k);
        }
        choose(one,'anna');choose(two,'cole');choose(id('streamEngine8'),'lisa');
        assert(one.value==='anna'&&two.value==='cole'&&!panel.hidden&&
          id('searchEngine').value==='leo','Lane assignments changed the default');
        assert(JSON.parse(localStorage.getItem(enginesKey)).join()==='anna,cole,,,,,,lisa','Assignments not saved');
        press(document.activeElement,'Escape');
        checkClosedMenu();
        open('proofOptions');
        assert(menuAppearance('proofOptions')===openAppearance,'Stream assignments restyled the menu');
        same.focus();
        for(const k of ['ArrowUp','ArrowDown','Home','End'])
          assert(press(same,k)&&document.activeElement===same,'Menu intercepted '+k);
        same.value='5';same.dispatchEvent(new Event('input',{bubbles:true}));
        assert(id('searchAllocation').textContent.includes('3 ahead'),'Incorrect look-ahead count')
      }
      if(n==='2')assert(!two.parentElement.hidden&&two.value==='cole'&&id('streamEngine3').parentElement.hidden,
        'Shrinking the pool lost active lanes');
      if(n==='1'){
        assert(!assignments.hidden&&!one.parentElement.hidden&&one.value==='anna'&&two.parentElement.hidden,
          'A single-stream override should stay visible');
        slider.value='8';slider.dispatchEvent(new Event('input',{bubbles:true}));
        assert(two.value==='cole'&&id('streamEngine8').value==='lisa','Lost stream engines on resize');
        choose(two,'');choose(id('streamEngine8'),'');choose(one,'');
        slider.value='1';slider.dispatchEvent(new Event('input',{bubbles:true}));
        assert(assignments.hidden&&one.value===''&&two.value==='',
          'Resetting all engines left a stream override');
      }
      const k=n==='8'?'5':n;
      assert(same.disabled===(n==='1')&&same.max===n&&same.value===k&&reading.value===k&&
        id('lensSameProof').value===k&&id('lensSameProofValue').value===k&&
        id('lensSameProof').max===n&&localStorage.getItem(sameKey)===k,'Allocation diverged');
      slider.dispatchEvent(new Event('change',{bubbles:true}))
    }
    if(previous===null)localStorage.removeItem(enginesKey);else localStorage.setItem(enginesKey,previous);
    if(saved===null)localStorage.removeItem(key);
    else{slider.value=saved;slider.dispatchEvent(new Event('change',{bubbles:true}))}
    if(old===null)localStorage.removeItem(sameKey);else localStorage.setItem(sameKey,old);
    const b=id('checkAfterSearch'),was=b.getAttribute('aria-checked');
    b.click();
    assert(b.getAttribute('aria-checked')!==was,'Check after search did not toggle');
    b.click();
  }
  press(document.activeElement,'Escape');
  assert(panel.hidden&&document.activeElement===id(menu),'Escape on '+menu);
}
press(id('proofOptions'),'ArrowDown');
assert(document.activeElement===id('proofKernel')&&id('proofOptionsPanel').scrollTop===0,
  'Proof kernel must be at the top when opening Proof');
press(document.activeElement,'Escape');
press(id('theoryMenu'),'ArrowDown');
assert(document.activeElement===id('editCover'),'No keyboard focus');
press(document.activeElement,'ArrowUp');
assert(document.activeElement===id('depGraph'),'Arrow keys did not wrap');
press(document.activeElement,'Escape');
id('showSymbols').click();
await wait(80);
assert(accessible(id('category'))&&accessible(id('more'))&&id('symbols').children.length,'Missing math palette');
id('showSymbols').click();
assert(id('symbolBar').hidden,'Palette did not close');
id('file').click();
assert(!id('pop').hidden&&id('pop').innerText.includes('Save'),'File commands missing');
if(id('workspacePublish'))assert(id('pop').innerText.includes('Review publication')&&id('pop').innerText.toLowerCase().includes('workspace'),'Cloud actions missing');
press(document.activeElement,'Escape');
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
assert(accessible(id('checkEdit')),'No manual check');
layout();
assert(editor.state.doc===doc,'Toolbar edited the manuscript');
return {width:innerWidth,top,menus:5};
