'use strict';
const displayPanel=document.createElement('section');
displayPanel.id='displayPanel';displayPanel.hidden=true;
displayPanel.innerHTML=
  '<button type="button" id="loginStartup" role="switch" aria-label="开机自启" aria-describedby="startupNote" aria-checked="false" disabled>'+
  '<span>开机自启<small id="startupNote" role="status">正在读取启动项…</small></span><i aria-hidden="true"></i></button>'+
  '<div class="screenModes" role="group" aria-label="灵动岛位置">'+
  '<button type="button" id="followCursor">'+icon('pointer')+'跟随鼠标</button>'+
  '<button type="button" id="pinScreen">'+icon('pin')+'固定屏幕</button></div>'+
  '<div id="screenList" role="group" aria-label="点击固定到指定屏幕"></div>'+
  '<p id="screenNote" role="status"></p>'+
  '<button type="button" id="autoShrink" role="switch" aria-checked="true">'+
  '<span>浏览器在前台时也收起<small>浏览器普通窗口和最大化时收成横线</small></span><i aria-hidden="true"></i></button>'+
  '<button type="button" id="hideGame" role="switch" aria-checked="false"><span>全屏游戏隐藏横线<small>非浏览器应用全屏时隐藏，退出后恢复</small></span><i aria-hidden="true"></i></button>';
sizePanel.append(displayPanel);
const startupSwitch=$('#loginStartup');
startupSwitch.onclick=()=>{
  startupSwitch.disabled=true;
  nativeSend('setStartup',{enabled:startupSwitch.getAttribute('aria-checked')!=='true'});
};
bridge.addEventListener('message',({data})=>{
  if(data?.type!=='startupState')return;
  startupSwitch.setAttribute('aria-checked',String(!!data.enabled));
  startupSwitch.disabled=!!data.locked;
  $('#startupNote').textContent=data.note||'登录当前 Windows 账户后自动打开灵动岛';
});
let screenState=null;
function renderScreens(data){
  screenState=data;
  const list=$('#screenList'),screens=data.screens;
  const pinned=screens.find(s=>s.id===data.pinned);
  const current=screens.find(s=>s.id===data.current)||screens[0];
  const follow=!data.pinned;
  $('#followCursor').setAttribute('aria-pressed',String(follow));
  $('#pinScreen').setAttribute('aria-pressed',String(!follow));
  $('#pinScreen').disabled=!current;
  $('#hideGame').setAttribute('aria-checked',String(!!data.hideGame));
  $('#autoShrink').setAttribute('aria-checked',String(!!data.autoEdge));
  // Keep focus and the scroll position when only the selection changes.
  const key=JSON.stringify(screens);
  if(list.dataset.layout!==key){
    list.dataset.layout=key;
    list.replaceChildren();
    for(const d of screens){
      const b=document.createElement('button');
      b.type='button';b.className='monitorChoice';b.dataset.screen=d.id;
      b.setAttribute('aria-label','固定到屏幕 '+d.number+(d.primary?'，主屏':'')+'，'+d.width+' × '+d.height);
      b.innerHTML='<span class="monitorShape" aria-hidden="true"></span><span class="monitorName"></span><small></small>';
      b.firstChild.textContent=String(d.number);
      b.querySelector('.monitorName').textContent='屏幕 '+d.number+(d.primary?' · 主屏':'');
      b.querySelector('small').textContent=d.width+' × '+d.height;
      b.classList.toggle('portrait',d.height>d.width);
      b.onclick=()=>nativeSend('setDisplay',{pinned:d.id});
      list.append(b);
    }
  }
  for(const b of list.children){
    b.setAttribute('aria-pressed',String(b.dataset.screen===data.pinned));
    b.classList.toggle('here',b.dataset.screen===data.current);
  }
  $('#screenNote').textContent=data.note||(follow?'鼠标跨屏时自动跟随，点击上方屏幕即可固定。':
    pinned?'已固定在屏幕 '+pinned.number+'，切换应用或重启后保持。':
      '固定屏幕已断开，暂用主屏，重新连接后自动恢复。');
}
$('#followCursor').onclick=()=>nativeSend('setDisplay',{pinned:''});
$('#pinScreen').onclick=()=>{
  if(!screenState)return;
  const current=screenState.screens.find(d=>d.id===screenState.current)||screenState.screens[0];
  if(current)nativeSend('setDisplay',{pinned:current.id});
};
$('#hideGame').onclick=()=>{if(screenState)nativeSend('setDisplay',{hideGame:!screenState.hideGame})};
$('#autoShrink').onclick=()=>{if(screenState)nativeSend('setDisplay',{autoEdge:!screenState.autoEdge})};
bridge.addEventListener('message',e=>{if(e.data?.type==='displaySettings')renderScreens(e.data)});
