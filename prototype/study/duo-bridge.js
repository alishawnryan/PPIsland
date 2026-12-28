'use strict';
const duoHost=location.origin==='https://preview.pp.local'&&window.chrome?.webview;
const duoFollow=!!duoHost&&sessionStorage.getItem('duoLive')==='1';
let duoPinned=true,desktopLink;
document.body.toggleAttribute('data-follow',duoFollow);
function startFollow(){
  const playlist=$('.controls [data-do=playlist]');
  playlist.dataset.do='sources';playlist.innerHTML=icon('sliders');
  playlist.setAttribute('aria-label',playlist.title='歌词来源与校准');
  $('#source').textContent='网易云音乐';$('#song').textContent=liveSong.name;
  $('#artist').textContent='';$('#total').textContent='--:--';
  $('#art').title=$('.byline').title='管理同步歌词';
  seek.setAttribute('aria-label','调整网易云播放进度');
  refreshPlayback=async()=>{};
  displayLive(null,[]);
  let prev=null;
  desktopLink=new DesktopLink(m=>duoHost.postMessage(m),(state,cues)=>{
    displayLive(state,cues===prev?null:cues);prev=cues;
    songHeart.sync(state);
    const label=state?'已连接网易云':'等待网易云播放';
    if($('#duoStatus').textContent!==label)$('#duoStatus').textContent=label;
  });
  duoHost.addEventListener('message',e=>desktopLink.receive(e.data));
  const check=setInterval(()=>desktopLink.check(),950);
  window.addEventListener('pagehide',()=>{clearInterval(check);desktopLink.close()});
  duoHost.postMessage({type:'connect'});
}
