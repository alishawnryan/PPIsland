'use strict';
// Shared by the native WebView and the offline study. Keep palette and style
// independent, including on upgrades from profiles without a style key.
function syncMoonWheel(slot){
  if(nav.dataset.motion)navThemes.sync(slot);
  else if(body.dataset.skin==='moon')moonWheel.select(slot);
}
const moonWheel=(()=>{
  const styleKey=themeKey+'.skin';
  const choices=document.createElement('div');
  choices.id='skinChoices';choices.setAttribute('role','group');choices.setAttribute('aria-label','界面样式');
  choices.innerHTML='<button type="button" data-style-choice="classic"><i aria-hidden="true"></i>经典<small>默认</small>'+icon('check')+'</button>'+
    '<button type="button" data-style-choice="moon"><i aria-hidden="true"></i>月弧'+icon('check')+'</button>'+
    '<button type="button" data-style-choice="lens"><i aria-hidden="true"></i>冰镜'+icon('check')+'</button>'+
    '<button type="button" data-style-choice="beam"><i aria-hidden="true"></i>追光'+icon('check')+'</button>';
  const extra=desktop&&typeof trioStyles!=='undefined'?trioStyles:{};
  for(const [id,[name,description]] of Object.entries(extra)){
    const button=document.createElement('button');
    button.type='button';button.dataset.styleChoice=id;button.title=description;
    button.innerHTML='<i aria-hidden="true"></i>'+name+icon('check');
    choices.append(button);
  }
  // The standalone studies use this picker too, without the desktop materials.
  const hasLiquid=desktop&&typeof liquidGlide==='function';
  if(hasLiquid){
    const button=document.createElement('button');
    button.type='button';button.dataset.styleChoice='liquid';
    button.title='液态玻璃 · 通透光泽与流动导航';
    button.innerHTML='<i aria-hidden="true"></i>液态玻璃'+icon('check');
    choices.append(button);
  }
  const eyesKey=themeKey+'.eyes';
  let preference=null;
  try{
    const saved=localStorage.getItem(eyesKey);
    if(saved==='on'||saved==='off')preference=saved==='on';
  }catch{}
  const eyeChoice=document.createElement('button');
  eyeChoice.type='button';eyeChoice.id='followEyes';eyeChoice.setAttribute('role','switch');
  eyeChoice.innerHTML='<i aria-hidden="true"></i><strong>跟随鼠标的眼睛</strong><small>极简模式</small><b aria-hidden="true"></b>';
  themePanel.prepend(choices,eyeChoice);

  // Keep the hit areas fixed. Only the painted buttons and this single
  // highlight move, so lifting a tab never triggers a second pointerenter.
  const rail=document.createElementNS('http://www.w3.org/2000/svg','svg');
  rail.id='arcRail';rail.setAttribute('aria-hidden','true');
  rail.setAttribute('viewBox','0 -25 1000 125');rail.setAttribute('preserveAspectRatio','none');
  rail.innerHTML='<defs><linearGradient id="arcLine"><stop stop-color="currentColor" stop-opacity="0"/>'+
    '<stop offset=".18" stop-color="currentColor" stop-opacity=".39"/><stop offset=".5" stop-color="white" stop-opacity=".48"/>'+
    '<stop offset=".82" stop-color="currentColor" stop-opacity=".39"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>'+
    '<linearGradient id="arcFill" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".087"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>'+
    '<path fill="url(#arcFill)"/><path fill="none" stroke="url(#arcLine)" vector-effect="non-scaling-stroke" stroke-width=".85"/>';
  const halo=document.createElement('div');
  halo.id='arcHalo';halo.setAttribute('aria-hidden','true');
  nav.prepend(rail,halo);
  let order='',last=-1,track=null,gesture=null,swiped=false;
  function cancel(){
    if(track){track.effect.cancel();track=null}
  }
  function reset(){cancel();last=-1;order='';gesture=null;swiped=false}
  function select(slot){
    const count=visibleModules.length,ids=visibleModules.join(','),changed=order!==ids;
    if(!changed&&slot===last&&(!track||mode==='open'&&!reduce.matches))return;
    if(changed){
      order=ids;
      const apex=100*moonBend((count-1)/2,count)+9;
      const lift=count===1?0:(100*moonBend(0,count)+9-apex)*(count/(count-1))**2;
      const curve='M0 '+(apex+lift)+' Q500 '+(apex-lift)+' 1000 '+(apex+lift);
      rail.querySelector('path').setAttribute('d',curve+' V106 H0Z');
      rail.lastElementChild.setAttribute('d',curve);
      // A full label fits next to the icon only in wider slots.
      nav.classList.toggle('fewTabs',count<6);
      visibleModules.forEach((name,i)=>{
        const tab=nav.querySelector('[data-value="'+name+'"]');
        tab.style.setProperty('--bend',moonBend(i,count));
      });
    }
    halo.hidden=slot<0;
    for(const adjacent of nav.querySelectorAll('[data-neighbor]'))delete adjacent.dataset.neighbor;
    if(slot>=0)for(const offset of [-1,1]){
      const name=visibleModules[slot+offset];
      if(name)nav.querySelector('[data-value="'+name+'"]').dataset.neighbor=offset<0?'before':'after';
    }
    const move=i=>'translate3d('+(i*100).toFixed(3)+'%,'+(100*moonBend(i,count)).toFixed(3)+'%,0)';
    const prior=track?pose(track):null;
    cancel();
    if(slot>=0){
      halo.style.transform=move(slot);
      if(!changed&&last>=0&&last!==slot&&mode==='open'&&!reduce.matches){
        const path=spring(prior?.size??last,slot,clamp(prior?.speed||0,-.024,.024),.041,.022,170);
        const frames=path.points.map(p=>({offset:p.offset,transform:move(clamp(p.size,0,count-1))}));
        track=path;
        path.effect=animatePath(halo,frames,path);
        path.effect.onfinish=()=>{if(track===path)cancel()};
      }
    }
    last=slot;
  }
  const canSlide=()=>(body.dataset.skin==='moon'||nav.dataset.motion)&&mode==='open'&&!drag&&!scrubbing&&!floating&&sizePanel.hidden&&calendarPanel.hidden;
  nav.addEventListener('pointerdown',e=>{
    swiped=false;
    const tab=e.target.closest('button[data-value]');
    if(!tab||!canSlide()||!e.isPrimary||e.button!==0)return;
    clearTimeout(crossingTimer);
    gesture={id:e.pointerId,start:e.clientX,rect:nav.getBoundingClientRect()};
    tab.setPointerCapture(e.pointerId);
  });
  nav.addEventListener('pointermove',e=>{
    if(!gesture||e.pointerId!==gesture.id||!(e.buttons&1)||!canSlide())return;
    if(!swiped&&Math.abs(e.clientX-gesture.start)<3)return;
    swiped=true;
    const {left,width}=gesture.rect,n=visibleModules.length;
    const index=clamp(Math.floor((e.clientX-left)*n/width),0,n-1);
    const next=visibleModules[index];
    if(next&&next!==page)openPage(next,{hover:true});
  });
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])nav.addEventListener(ev,e=>{
    if(e.pointerId===gesture?.id)gesture=null;
  });
  nav.addEventListener('click',e=>{
    if(swiped&&e.detail){e.stopPropagation();e.preventDefault()}
    swiped=false;
  },true);

  // The native host shares a bounded direction only. In the standalone
  // preview the available pointer area is the page, including outside the pill.
  const orb=document.createElement('span');
  orb.id='moonOrb';orb.setAttribute('aria-hidden','true');
  orb.innerHTML='<i class="gaze"><i></i><i></i></i>';
  mini.append(orb);
  const eyes=orb.firstElementChild;
  let active=false,lastX=0,lastY=0,frame=0,mouseX=0,mouseY=0,centre=null;
  function look(x,y){
    if(!active||!Number.isFinite(x)||!Number.isFinite(y))return;
    x=clamp(Math.round(x),-24,24);y=clamp(Math.round(y),-24,24);
    if(x===lastX&&y===lastY)return;
    lastX=x;lastY=y;
    eyes.style.transform='translate3d('+(x*.63)+'%,'+(y*.5)+'%,0)';
  }
  function follow(){
    frame=0;
    if(!active)return;
    if(!centre){
      const r=orb.getBoundingClientRect();
      centre={x:r.left+r.width/2,y:r.top+r.height/2};
    }
    const dx=mouseX-centre.x,dy=mouseY-centre.y;
    const scale=24/Math.hypot(74,dx,dy);
    look(dx*scale,dy*scale);
  }
  if(!desktop){
    window.addEventListener('pointermove',e=>{
      mouseX=e.clientX;mouseY=e.clientY;
      if(active&&!frame)frame=requestAnimationFrame(follow);
    },{passive:true});
    window.addEventListener('resize',()=>{centre=null});
    document.addEventListener('pointerleave',()=>{if(active)look(0,0)});
  }
  function sync(){
    // Never migrate or overwrite a profile that predates this preference.
    const enabled=preference??(!!body.dataset.duo||!!body.dataset.trio||body.dataset.skin==='liquid'||body.dataset.skin==='moon'&&mini.dataset.primary==='music');
    body.toggleAttribute('data-eyes',enabled);
    eyeChoice.setAttribute('aria-checked',String(enabled));
    const show=enabled&&dock.dataset.mode==='compact'&&
      sizePanel.hidden&&!document.hidden&&!reduce.matches&&!body.classList.contains('gameHidden');
    if(show!==active){
      active=show;centre=null;
      orb.classList.toggle('watching',show);
      if(!show){
        cancelAnimationFrame(frame);frame=lastX=lastY=0;
        eyes.style.removeProperty('transform');
      }else if(!desktop&&mouseX)frame=requestAnimationFrame(follow);
    }
    if(desktop)refreshMask();
    syncMoonWheel(visibleModules.indexOf(page));
  }
  eyeChoice.addEventListener('click',()=>{
    preference=!body.hasAttribute('data-eyes');
    sync();
    try{
      localStorage.setItem(eyesKey,preference?'on':'off');
      $('#themeNote').textContent=preference?'极简模式显示黑球，切换主题后也会保留':'极简模式恢复封面和板块图标';
    }catch{$('#themeNote').textContent='已在本次使用中切换，未能保存设置'}
  });
  function setStyle(id,save){
    const moon=id==='moon';
    if(!['classic','moon','lens','beam'].includes(id)&&!Object.hasOwn(extra,id)&&!(hasLiquid&&id==='liquid'))id='classic';
    const changed=body.dataset.skin!==id;
    body.dataset.skin=id;
    if(id==='lens'||id==='beam')body.dataset.duo=id;
    else delete body.dataset.duo;
    if(desktop){
      if(Object.hasOwn(extra,id))body.dataset.trio=id;
      else delete body.dataset.trio;
    }
    if(changed){
      if(hasLiquid)finishPanelMotion();
      navThemes.useSkin();
      if(islandLooks)islandLooks.apply();
    }
    $('#themeChoices [data-theme-id=default] .themeName').firstChild.nodeValue=moon?'夜紫':themes[0].name;
    for(const button of choices.children)button.setAttribute('aria-pressed',String(button.dataset.styleChoice===body.dataset.skin));
    if(!moon)reset();
    if(save){
      try{
        localStorage.setItem(styleKey,body.dataset.skin);
        $('#themeNote').textContent=extra[id]?extra[id].slice(0,2).join(' · '):{classic:'经典 · 配色和背景已保留',moon:'月弧 · 夜紫弧形轮盘',
          lens:'冰镜 · 冰蓝玻璃与折射动效',beam:'追光 · 琥珀光束与聚光动效',liquid:'液态玻璃 · 通透光泽与流动导航'}[id];
      }catch{$('#themeNote').textContent='界面已切换，当前环境无法保存'}
      sync();
    }
  }
  choices.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(button)setStyle(button.dataset.styleChoice,true);
  });
  let style;
  try{style=localStorage.getItem(styleKey)}catch{}
  setStyle(style,false);
  const observer=new MutationObserver(sync);
  for(const [node,attr] of [[dock,'data-mode'],[mini,'data-primary'],[body,'class'],[sizePanel,'hidden']])
    observer.observe(node,{attributes:true,attributeFilter:[attr]});
  document.addEventListener('visibilitychange',sync);
  queueMicrotask(sync);
  return {select,reset,look,setStyle,watching:()=>active};
})();
