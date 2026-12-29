'use strict';
function setTrioCover(){
  const name=document.body.dataset.trio;
  const key=name+'-'+idx;
  if($('#art').dataset.cover===key)return;
  const src=trioArt[name].cover[idx%3];
  const svg='<svg viewBox="0 0 480 480" aria-hidden="true"><image width="480" height="480" href="'+src+'"/></svg>';
  $('#art').dataset.cover=key;
  $('#art').innerHTML=$('#miniArt').innerHTML=svg;
  if(coverArt)coverArt.innerHTML=svg;
}
(()=>{
  installTrioMaterials();
  const themeSwitch=$('.lookSwitch').cloneNode(true);
  themePanel.prepend(themeSwitch);
  for(const item of $$('[data-bg]')){
    const key=item.dataset.bg;
    item.style.backgroundImage='url("'+trioArt[key].stage+'")';
  }
  const switcher=$('#showEyes'),sample=switcher.firstElementChild.firstElementChild;
  const forms=$$('#tryShape button'),hint=$('#reviewHint');
  let pupilFrame=0,targetX=0,targetY=0,origin=null;
  const reflect=()=>{
    const form=['compact','edge'].includes(mode)?mode:'open';
    const enabled=body.hasAttribute('data-eyes');
    switcher.setAttribute('aria-checked',String(enabled));
    if(!enabled)sample.style.removeProperty('transform');
    if(form!=='open')trioPinned=false;
    for(const b of forms)b.setAttribute('aria-pressed',String(b.dataset.form===form));
    const msg=form==='edge'?'移到横线上，停留两秒展开':form==='compact'?
      (enabled?'移动鼠标试试眼睛跟随，移入岛内展开':'移入岛内展开，移出后自动收起'):
      '滑过底部图标切换板块，按住也可以横拖';
    if(hint.textContent!==msg)hint.textContent=msg;
  };
  for(const [node,keys] of [[dock,['data-mode','data-page']],[body,['data-eyes']]]){
    new MutationObserver(reflect).observe(node,{attributes:true,attributeFilter:keys});
  }
  switcher.onclick=()=>{$('#followEyes').click();reflect()};
  const gaze=()=>{
    pupilFrame=0;
    if(!body.hasAttribute('data-eyes')||reduce.matches||!sizePanel.hidden||document.hidden)return;
    if(!origin){
      const b=switcher.firstElementChild.getBoundingClientRect();
      origin={x:b.left+b.width/2,y:b.top+b.height/2};
    }
    const x=targetX-origin.x,y=targetY-origin.y,r=4.1/Math.hypot(115,x,y);
    sample.style.transform='translate3d('+(r*x).toFixed(2)+'px,'+(r*y*.81).toFixed(2)+'px,0)';
  };
  window.addEventListener('resize',()=>origin=null);
  window.addEventListener('pointermove',e=>{
    if(!body.hasAttribute('data-eyes')||reduce.matches)return;
    targetX=e.clientX;targetY=e.clientY;
    if(!pupilFrame)pupilFrame=requestAnimationFrame(gaze);
  },{passive:true});
  document.addEventListener('pointerleave',()=>{cancelAnimationFrame(pupilFrame);pupilFrame=0;sample.style.removeProperty('transform')});
  let switching;
  function apply(id,save=true){
    if(!Object.hasOwn(trioStyles,id))id='lagoon';
    if(save&&body.dataset.trio===id)return;
    const [name,sub]=trioStyles[id];
    if(panelEffects.size)finishPanelMotion();
    if(trioWake)trioWake.cancel();
    body.dataset.trio=id;
    paintTrioPalette(id);
    for(const b of $$('[data-look]'))b.setAttribute('aria-pressed',String(b.dataset.look===id));
    document.querySelector('[data-nav-style="'+id+'"]').click();
    $('#themeNote').textContent=name+' · '+sub;
    setTrioCover();repaintTrioGlyphs();
    if(save){
      try{localStorage.setItem('pp.trio.look',id)}catch{}
      if(!reduce.matches&&mode==='open'){
        switching?.cancel();
        switching=area.animate([{opacity:.86,scale:.986},{opacity:1,scale:1}],{duration:260,easing:softOut});
      }
    }
    reflect();
  }
  for(const b of $$('[data-look]'))b.onclick=()=>apply(b.dataset.look);
  function setForm(shape){
    if(!sizePanel.hidden)closeSizes();
    if(!calendarPanel.hidden)closeSchedule();
    pausedHover();cancelPeek();clearNotice();hoverBlock=false;detail='';scene='music';
    trioPinned=shape==='open';maxed=shape==='edge';
    if(trioPinned)openPage(visibleModules.includes(page)?page:visibleModules[0]);
    else{if(page==='auth')lockAuth();mode=shape;page=visibleModules[0];draw()}
    reflect();
  }
  for(const b of forms)b.onclick=()=>setForm(b.dataset.form);
  let saved='lagoon';
  try{saved=localStorage.getItem('pp.trio.look')||'lagoon'}catch{}
  if(!localStorageHasLayout){
    sizes.current=draft=Dimensions.pick({...draft,width:620,height:298,radius:36,
      compact:{...draft.compact,width:304,height:50,radius:25}});
    applyDimensions(draft);
  }
  apply(saved,false);
  openPage(visibleModules.includes('music')?'music':visibleModules[0]);reflect();
})();
