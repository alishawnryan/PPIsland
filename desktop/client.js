'use strict';
let desktopLink;
function startDesktop(){
  dock.style.setProperty('--accent','#ffac82');
  dock.style.setProperty('--bleed','#ea834f');
  $('#heart').innerHTML=icon('captions');
  $('#art').title='歌词来源与校准';
  const openPlayer=$('.byline');
  openPlayer.dataset.do='openPlayer';openPlayer.title='打开网易云音乐';
  openPlayer.setAttribute('aria-label',openPlayer.title);
  // Replace the disclosure chevron permanently, including on theme changes.
  openPlayer.querySelector('svg').removeAttribute('data-symbol');
  openPlayer.querySelector('svg').setAttribute('fill','none');
  openPlayer.querySelector('svg').setAttribute('stroke','currentColor');
  openPlayer.querySelector('svg').innerHTML='<path d="M6 18 18 6M7 6h11v11"/>';
  openPlayer.querySelector('svg').style.transform='none';
  const channel=window.chrome.webview;
  const send=message=>channel.postMessage(message);
  let previousCues=null,lastState='',lastSize='',checked=false;
  refreshPlayback=async()=>{};
  desktopLink=new DesktopLink(send,(state,cues)=>{
    const signature=JSON.stringify(state);
    if(lastState===signature&&cues===previousCues)return;
    lastState=signature;
    displayLive(state,cues===previousCues?null:cues);
    songHeart.sync(state);
    previousCues=cues;
  });
  const watch=setInterval(()=>desktopLink.check(),1000);
  window.addEventListener('pagehide',()=>{clearInterval(watch);desktopLink.close()});
  function fitHost(){
    const layouts=[draft,...Object.values(draft.sections)];
    const width=Math.max(480,...layouts.map(b=>b.width+32));
    const height=Math.max(500,...layouts.map(b=>b.height+b.top+(sizePanel.hidden?78:448)));
    const key=width+'x'+height;
    if(lastSize===key)return;
    lastSize=key;send({type:'bounds',width,height});
  }
  const layout=new MutationObserver(fitHost);
  layout.observe(sizePanel,{attributes:true,attributeFilter:['hidden']});
  layout.observe(document.documentElement,{attributes:true,attributeFilter:['style']});
  function openSettings(){
    if(sizePanel.hidden)openSizes();
    else closeSizes();
  }
  window.addEventListener('contextmenu',e=>{
    if(e.target.closest('input,textarea'))return;
    e.preventDefault();
    const hit=el=>{
      const r=el.getBoundingClientRect();
      return e.clientX>=r.left&&e.clientX<r.right&&e.clientY>=r.top&&e.clientY<r.bottom;
    };
    if(body.classList.contains('gameHidden')||!qrZoom.hidden)return;
    if(!sizePanel.hidden&&hit(sizePanel))return;
    if(!hit(dock)||!e.target.closest('#dock'))return;
    const fold=foldingBounds();
    if(fold&&(e.clientY<fold.top||e.clientY>=fold.top+fold.height||Math.abs(e.clientX-innerWidth/2)>fold.width/2))return;
    openSettings();
  });
  window.addEventListener('blur',()=>{
    if(!sizePanel.hidden&&document.activeElement?.matches('input[type=file]'))return;
    if(editing&&!dock.matches(':hover')&&!taskPinned){
      editing=false;leaveIsland();
    }
  });
  channel.addEventListener('message',e=>{
    const msg=e.data;
    switch(msg?.type){
      case 'gaze':moonWheel.look(msg.x,msg.y);break;
      case 'dragEnter':
        clearTimeout(dragTimer);pausedHover();
        if(!sizePanel.hidden)closeSizes();
        drag=true;dock.classList.add('receiving');
        if(page!=='share'||mode!=='open')openPage('share');
        break;
      case 'dragLeave':
        clearTimeout(dragTimer);
        dragTimer=setTimeout(()=>{
          drag=false;dock.classList.remove('receiving');
          leaveIsland();
        },180);
        break;
      case 'dropped':
        clearTimeout(dragTimer);drag=false;pausedHover();
        dock.classList.remove('receiving');
        stageFiles(msg.items);
        break;
      case 'sample':case 'reply':
        desktopLink.receive(msg);
        if(msg.raw?.validateOnly===true&&liveKey&&!checked){
          checked=true;
          (async()=>{
            const valid=[];
            for(const action of ['play','pause','prev','next','seek']){
              try{await desktopLink.control(action,liveKey,action==='seek' ? 0.5 : undefined);valid.push(action)}catch{}
            }
            send({type:'validated',actions:valid});
          })();
        }
        break;
      case 'settings':openSettings();break;
      case 'search':case 'openSearch':
        if(msg.type==='search'&&sizePanel.hidden)toggleSearch();
        else{
          if(!sizePanel.hidden)closeSizes();
          openPage('search',{select:true});
        }
        break;
      case 'todo':case 'share':
        if(!sizePanel.hidden)closeSizes();
        openPage(msg.type,{select:true});
        if(msg.type==='todo')taskText.focus({preventScroll:true});
        break;
      case 'music':case 'expand':
        if(!sizePanel.hidden)closeSizes();
        openPage(msg.type==='expand'?visibleModules[0]:'music');break;
      case 'playerError':flash('未找到网易云音乐，请先打开客户端');break;
      case 'collapse':if(!sizePanel.hidden)closeSizes();rest(false);break;
      case 'motion':
        reduce.matches=!msg.enabled;
        if(reduce.matches){finishPanelMotion();stopShell();darken()}
        paintTrack(currentSong().duration);
        body.classList.toggle('reduced',reduce.matches);
        break;
      case 'fullscreen':setFullscreen(msg.enabled,msg.reenter,msg.hide);syncAreas();break;
      case 'leave':
        darken();hideNames();
        leaveIsland();
        break;
      case 'enter':
        if(sizePanel.hidden)enterIsland({pointerType:'mouse'});
        break;
      case 'probe':{
        const rect=dock.getBoundingClientRect(),bar=nav.getBoundingClientRect();
        send({type:'probe',mode,page,edgeTop:Math.round(rect.top*devicePixelRatio),width:Math.round(rect.width),height:Math.round(rect.height),
          menu:Math.round(bar.height),controls:$$('.controls button').length,
          linked:!!liveKey,lines:liveSong.cues.length,playing,seconds:Math.floor(elapsed),maxed,
          settings:!sizePanel.hidden,ready:!!desktopLink,files:picks.length,apps:installed.length,qr:fileMode==='code'&&!!$('#qrButton svg path')});
        break;
      }
    }
  });
  bindMail();fitHost();
  // Expansion accepts the destination immediately. While folding, keep the
  // still-visible edges interactive, then return all free pixels to Windows.
  let sentAreas='',frame=0;
  const side=$('#sideSlot'),zoom=$('#qrZoom'),feedback=$('#feedback');
  function hitAreas(){
    frame=0;
    const rects=[];
    function add(el,bridge=0){
      // Ignore temporary scale/translation during unfold and settings entry.
      const r=el===side||el===feedback?el.getBoundingClientRect():
        {x:(innerWidth-el.offsetWidth)/2,y:el.offsetTop,width:el.offsetWidth,height:el.offsetHeight,bottom:el.offsetTop+el.offsetHeight};
      if(r.width<2||r.height<2)return;
      const top=Math.max(0,r.y-bridge);
      rects.push([r.x,top,r.width,r.bottom-top].map(Math.round));
    }
    const fold=foldingBounds();
    if(body.classList.contains('gameHidden')){
      if(sentAreas!=='[]'){sentAreas='[]';send({type:'hitAreas',rects:[]})}
      return;
    }
    if(fold){
      const y=fold.top,top=Math.max(0,y-hoverBridge());
      rects.push([(innerWidth-fold.width)/2,top,fold.width,fold.height+y-top].map(Math.round));
      syncAreas();
    }else{
      add(dock,maxed?2:0);
      if(!maxed&&mode==='open'&&hoverBridge()>0){
        const from=draft.display==='edge'?draft.edge:draft.compact;
        rects.push([Math.round((innerWidth-from.width)/2),from.top,from.width,hoverBridge()]);
      }
    }
    if(!sizePanel.hidden)add(sizePanel);
    if(side.classList.contains('visible'))add(side,10);
    if(!zoom.hidden)add(zoom);
    if(feedback.classList.contains('visible'))add(feedback,5);
    const glow=body.dataset.skin==='moon'&&!fold&&(mode==='open'||mode==='compact');
    const gaze=!fold&&mode==='compact'&&moonWheel.watching();
    const key=(fold?'fold':'')+(gaze?'eyes':'')+(glow?'glow':'')+JSON.stringify(rects);
    if(key!==sentAreas&&rects.length){sentAreas=key;send({type:'hitAreas',rects,folding:!!fold,glow,gaze})}
  }
  function syncAreas(){if(!frame)frame=requestAnimationFrame(hitAreas)}
  refreshMask=syncAreas;
  let resting=false;
  function syncRest(){
    const idle=sizePanel.hidden&&['compact','idle','edge'].includes(dock.dataset.mode);
    if(idle===resting)return;
    resting=idle;
    send({type:'resting',idle});
  }
  const activity=new MutationObserver(syncRest);
  activity.observe(dock,{attributes:true,attributeFilter:['data-mode']});
  activity.observe(sizePanel,{attributes:true,attributeFilter:['hidden']});
  const resizeAreas=new ResizeObserver(syncAreas),changedAreas=new MutationObserver(syncAreas);
  for(const element of [dock,sizePanel,side,zoom,feedback])resizeAreas.observe(element);
  changedAreas.observe(feedback,{attributes:true,attributeFilter:['class']});
  changedAreas.observe(dock,{attributes:true,attributeFilter:['data-mode']});
  changedAreas.observe(side,{attributes:true,attributeFilter:['class']});
  changedAreas.observe(document.documentElement,{attributes:true,attributeFilter:['style']});
  for(const el of [sizePanel,zoom]){
    changedAreas.observe(el,{attributes:true,attributeFilter:['hidden']});
    el.addEventListener('transitionend',e=>{if(e.target===el)syncAreas()});
    el.addEventListener('animationend',e=>{if(e.target===el)syncAreas()});
  }
  window.addEventListener('resize',syncAreas);
  syncAreas();
  send({type:'ready'});syncRest();
}
