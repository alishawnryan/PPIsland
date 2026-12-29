'use strict';
// Each style paints the same fixed button grid. The gallery owns a duplicate
// set of icons with no app actions, so trying a tab can't change the page.
const navThemes=(()=>{
  const choices=navigationStyles;
  const paired=()=>body.dataset.skin==='liquid'?'liquid':body.dataset.duo||body.dataset.trio;
  let current='native',storageKey;
  function useSkin(){
    // Classic and Moon keep the original preference. The full themes
    // have independent overrides, so changing a skin never clears a layout.
    const tag=paired();
    storageKey=themeKey+'.navigation.v1'+(tag?'.'+tag:'');
    current='native';
    try{
      const saved=localStorage.getItem(storageKey);
      if(choices.some(([id])=>id===saved))current=saved;
    }catch{}
    paint(false);
  }
  const entry=document.createElement('button');
  entry.id='openNavThemes';entry.type='button';
  entry.setAttribute('aria-controls','navGallery');entry.setAttribute('aria-expanded','false');
  entry.innerHTML=icon('modules')+'<strong>底部导航</strong><small>动效预览</small><span></span>'+icon('right');
  themePanel.insertBefore(entry,$('#themeChoices'));
  const gallery=document.createElement('section');
  gallery.id='navGallery';gallery.hidden=true;gallery.setAttribute('aria-label','底部导航');
  const samples=['home','music','search','mail','share'];
  gallery.innerHTML='<div class="navTitle"><button id="navBack" type="button">'+icon('right')+'主题</button>'+
    '<strong>底部导航</strong><span id="navStatus" role="status"></span></div>'+
    '<div class="navStage"><div id="navSample" role="group" aria-label="滑动试玩导航">'+
    samples.map(id=>'<button type="button" data-value="'+id+'" aria-label="预览'+toolsList[id]+'">'+icon(id)+'<span>'+toolsList[id]+'</span></button>').join('')+
    '</div><p id="navCaption"></p></div><div role="group" id="navCards" aria-label="导航动效">'+
    choices.map(([id,name,tip])=>'<button type="button" data-nav-style="'+id+'" title="'+tip+'">'+
      '<i aria-hidden="true"><i></i><i></i><i></i></i><span>'+name+'</span>'+icon('check')+'</button>').join('')+
    '</div><p class="navHelp">在上方滑动体验，点击下方样式自动保存</p>';
  themePanel.append(gallery);
  const sample=$('#navSample'),buttons=[...sample.children],cards=$('#navCards');
  const sampleCount=buttons.length;
  sample.style.setProperty('--slots',sampleCount);
  buttons.forEach((el,i)=>el.style.setProperty('--bend',moonBend(i,sampleCount)));

  const live=createNavTrack(nav),demo=createNavTrack(sample);
  let index=2;
  function sync(slot){
    live.select(slot,nav.dataset.motion||current,visibleModules.length,visibleModules.join(','),mode==='open');
  }
  function showSample(next,animate=true){
    index=clamp(next,0,sampleCount-1);
    buttons.forEach((btn,i)=>btn.setAttribute('aria-current',String(i===index)));
    const kind=current==='native'?body.dataset.skin:current;
    sample.dataset.motion=kind;
    sample.style.setProperty('--curve',kind==='moon'?moonBend(index,sampleCount):0);
    demo.select(index,kind,sampleCount,'sample',animate);
  }
  function paint(save){
    const [id,name,tip]=choices.find(([key])=>key===current);
    const effective=id==='native'?(paired()||id):id;
    entry.querySelector('span').textContent=effective===id?name:'随主题 · '+(effective==='liquid'?'液态玻璃':choices.find(([key])=>key===effective)[1]);
    $('#navCaption').textContent=tip;
    for(const card of cards.children)card.setAttribute('aria-pressed',String(card.dataset.navStyle===id));
    live.reset();demo.reset();
    if(effective==='native')delete nav.dataset.motion;
    else nav.dataset.motion=effective;
    if(save){
      moonWheel.reset();
      syncMoonWheel(visibleModules.indexOf(page));
      showSample(index,false);
      try{
        localStorage.setItem(storageKey,id);
        $('#navStatus').textContent='已保存';
        $('#themeNote').textContent='已保存底部导航 · '+name;
      }catch{
        $('#navStatus').textContent='未能保存';
        $('#themeNote').textContent='本次已切换，未能保存导航样式';
      }
    }
  }
  function toggle(open,focus){
    if(open===!gallery.hidden)return;
    gallery.hidden=!open;
    themePanel.toggleAttribute('data-gallery',open);
    entry.setAttribute('aria-expanded',String(open));
    if(open){
      $('#navStatus').textContent='';
      showSample(2,false);
      if(focus)cards.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    }else{
      demo.reset();sample.removeAttribute('data-labels');
      if(focus)entry.focus({preventScroll:true});
    }
    sizePanel.scrollTop=0;
  }
  entry.onclick=e=>toggle(true,!e.detail);
  $('#navBack').onclick=e=>toggle(false,!e.detail);
  cards.onclick=e=>{
    const choice=e.target.closest('button[data-nav-style]');
    if(!choice)return;
    current=choice.dataset.navStyle;
    paint(true);
  };
  function tryTab(e){
    const n=buttons.indexOf(e.target.closest('button'));
    if(n<0)return;
    sample.dataset.labels='pointer';
    if(n!==index)showSample(n);
  }
  for(const event of ['pointerover','click','focusin'])sample.addEventListener(event,tryTab);
  for(const event of ['pointerleave','pointercancel','focusout'])sample.addEventListener(event,()=>sample.removeAttribute('data-labels'));
  sample.addEventListener('keydown',e=>{
    const delta=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
    if(!delta)return;
    e.preventDefault();
    buttons[(index+delta+sampleCount)%sampleCount].focus();
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||sizePanel.hidden||themePanel.hidden||gallery.hidden||e.isComposing)return;
    e.preventDefault();e.stopPropagation();toggle(false,true);
  },true);
  const watch=new MutationObserver(()=>{
    if(themePanel.hidden||sizePanel.hidden)toggle(false,false);
  });
  for(const el of [sizePanel,themePanel])watch.observe(el,{attributes:true,attributeFilter:['hidden']});
  useSkin();
  return {sync,useSkin};
})();
