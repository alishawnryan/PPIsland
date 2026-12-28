'use strict';
(()=>{
  function illustration(id){
    const layer=$(id==='lens'?'#iceBend':'#lightBend');
    if(!layer.firstChild)layer.append(duoLandscape(id==='lens'));
  }
  function applyLook(id){
    illustration(id);
    moonWheel.setStyle(id,true);
    for(const b of $$('[data-look]'))b.setAttribute('aria-pressed',String(b.dataset.look===id));
    try{localStorage.setItem('pp.duo.look',id)}catch{}
  }
  const settings=$('.duoSwitch').cloneNode(true);
  themePanel.prepend(settings);
  for(const b of $$('[data-look]'))b.onclick=()=>applyLook(b.dataset.look);
  const connect=$('#duoConnect');
  if(duoHost){
    connect.hidden=false;
    connect.textContent=following?'返回演示':'连接网易云';
    connect.title=following?'断开本机播放器，回到示例歌曲':'连接后，播放和红心操作将直接作用于本机网易云';
    connect.onclick=()=>{
      sessionStorage.setItem('duoLive',following?'0':'1');
      location.reload();
    };
  }
  if(following)$('#duoStatus').textContent='等待网易云播放';
  const hints={
    edge:'移到横线上，停留两秒展开',
    compact:'移入极简岛展开，移出后自动收起',
    open:following?'本机模式下，红心会直接操作网易云':'滑过图标切换板块，点击红心体验喜欢'
  };
  const buttons=$$('#duoShapes button');
  function reflect(){
    const shape=['edge','compact'].includes(mode)?mode:'open';
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.form===shape));
    if(shape!=='open')duoPinned=false;
    $('#duoHint').textContent=shape==='open'&&page!=='music'?'滑过底部图标切换板块，点击顶部主题对比样式':hints[shape];
  }
  new MutationObserver(reflect).observe(dock,{attributes:true,attributeFilter:['data-mode','data-page']});
  function form(shape){
    if(!sizePanel.hidden)closeSizes();
    if(!calendarPanel.hidden)closeSchedule();
    pausedHover();cancelPeek();clearNotice();hoverBlock=false;detail='';scene='music';
    duoPinned=shape==='open';maxed=shape==='edge';
    if(duoPinned)openPage(visibleModules.includes(page)?page:visibleModules[0]);
    else{mode=shape;page=visibleModules[0];draw()}
    reflect();
  }
  for(const b of buttons)b.onclick=()=>form(b.dataset.form);
  let look='lens';
  try{if(localStorage.getItem('pp.duo.look')==='beam')look='beam'}catch{}
  if(!localStorageHasLayout){
    sizes.current=draft=Dimensions.pick({...draft,width:620,height:298,radius:38,
      compact:{...draft.compact,width:304,height:50,radius:25}});
    applyDimensions(draft);
  }
  applyLook(look);
  openPage(visibleModules.includes('music')?'music':visibleModules[0]);reflect();
  if(duoHost)duoHost.postMessage({type:'ready',live:following,look});
  if(window.requestIdleCallback)requestIdleCallback(()=>illustration(look==='lens'?'beam':'lens'));
})();
