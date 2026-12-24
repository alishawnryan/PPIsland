'use strict';
// Shared by the native WebView and the offline study. Keep palette and style
// independent, including on upgrades from profiles without a style key.
function syncMoonWheel(slot){
  if(body.dataset.skin==='moon')moonWheel.select(slot);
}
const moonWheel=(()=>{
  const styleKey=themeKey+'.skin';
  const choices=document.createElement('div');
  choices.id='skinChoices';choices.setAttribute('role','group');choices.setAttribute('aria-label','界面样式');
  choices.innerHTML='<button type="button" data-style-choice="classic"><i aria-hidden="true"></i>经典<small>默认</small>'+icon('check')+'</button>'+
    '<button type="button" data-style-choice="moon"><i aria-hidden="true"></i>月弧<small>新版体验</small>'+icon('check')+'</button>';
  themePanel.prepend(choices);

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
  const canSlide=()=>body.dataset.skin==='moon'&&mode==='open'&&!drag&&!scrubbing&&!floating&&sizePanel.hidden&&calendarPanel.hidden;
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

  // One locally rendered WebP atlas. No decoding, intervals or animation
  // frames on the default style. Pause the cat when another surface is shown.
  const canvas=document.createElement('canvas');
  canvas.id='moonPet';canvas.width=canvas.height=112;canvas.setAttribute('aria-hidden','true');
  mini.append(canvas);
  const clips=[[26,38],[39,72],[73,120],[2,25]];
  let sheet=null,timer=0,request=0,active=false,resting=false,previous=-1,previousPeek=false;
  function paint(frame){
    if(!sheet?.naturalWidth||canvas.dataset.frame===String(frame))return;
    const ctx=canvas.getContext('2d'),i=frame-1;
    ctx.clearRect(0,0,112,112);
    ctx.drawImage(sheet,(i%12)*112,Math.floor(i/12)*112,112,112,0,0,112,112);
    canvas.dataset.frame=String(frame);
  }
  function play(clip){
    previous=clip;
    const [first,end]=clips[clip],start=performance.now();
    // A second peek starts by ducking back into the island.
    const duck=clip===3&&previousPeek?9:0;
    if(clip===3)previousPeek=true;
    function step(now){
      if(!active||resting)return;
      const elapsed=Math.floor(Math.max(0,now-start)*.03);
      const frame=elapsed<duck?first+duck-elapsed:first+elapsed-duck;
      if(frame<=end){
        paint(frame);
        request=requestAnimationFrame(step);
      }else{
        paint(1);
        timer=setTimeout(()=>play((previous+1+Math.floor(Math.random()*3))%4),2700+Math.random()*4700);
      }
    }
    request=requestAnimationFrame(step);
  }
  function updatePet(){
    const enabled=body.dataset.skin==='moon'&&mini.dataset.primary==='music';
    const show=enabled&&dock.dataset.mode==='compact'&&!document.hidden;
    if(!enabled&&sheet){
      sheet.onload=null;sheet=null;delete canvas.dataset.frame;
      canvas.width=112;
    }
    if(active===show&&resting===reduce.matches)return;
    clearTimeout(timer);cancelAnimationFrame(request);
    active=show;resting=reduce.matches;
    if(!show)return;
    if(!sheet){
      sheet=new Image();
      sheet.onload=()=>{
        if(!active)return;
        paint(1);
        if(!resting)play(3);
      };
      sheet.src='data:image/webp;base64,%%MOONCAT%%';
    }else if(sheet.naturalWidth){
      paint(1);
      if(!resting)timer=setTimeout(()=>play(Math.floor(Math.random()*3)),1200+Math.random()*2800);
    }
  }
  function sync(){
    updatePet();
    syncMoonWheel(visibleModules.indexOf(page));
  }
  function setStyle(id,save){
    const moon=id==='moon';
    body.dataset.skin=moon?'moon':'classic';
    for(const button of choices.children)button.setAttribute('aria-pressed',String(button.dataset.styleChoice===body.dataset.skin));
    if(!moon){cancel();last=-1;order='';gesture=null;swiped=false}
    if(save){
      try{
        localStorage.setItem(styleKey,body.dataset.skin);
        $('#themeNote').textContent=moon?'已切换至月弧 · 将音乐排在首位即可看到小猫':'已恢复经典界面 · 配色和背景已保留';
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
  for(const [node,attr] of [[dock,'data-mode'],[mini,'data-primary'],[body,'class']])
    observer.observe(node,{attributes:true,attributeFilter:[attr]});
  document.addEventListener('visibilitychange',updatePet);
  queueMicrotask(sync);
  return {select};
})();
