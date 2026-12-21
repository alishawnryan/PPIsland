let liveKey='',liveOffset=0,liveFallback='',liveUnavailable=true,liveEstimated=false,liveRelative=null,liveInternal=[],override=null;
const liveSong={name:'等待网易云音乐',artist:'',duration:1,cues:[]};
let commandPending=false,seekPending=false,seekAllowed=false,actualElapsed=0;
function transportState(){
  for(const button of $$('.controls [data-do=prev],.controls [data-do=next],#play')){
    button.disabled=(!liveKey&&!(desktop&&button.id==='play'))||commandPending||seekPending;
    button.setAttribute('aria-busy',String(commandPending));
  }
  seek.disabled=!seekAllowed||commandPending;
  const label=desktop&&!liveKey?'打开网易云音乐':playing?'暂停':'播放';
  if($('#play').getAttribute('aria-label')!==label){
    $('#play').innerHTML=icon(playing?'pause':'play');
    $('#play').setAttribute('aria-label',label);
    $('#play').title=label;
  }
}
async function postLocal(path,data){
  if(desktop&&path==='control')return desktopLink.control(data.action,data.key,data.ratio);
  const response=await fetch(path,{method:'POST',cache:'no-store',
    headers:{'Content-Type':'application/json','X-PP-Island':'1'},
    body:JSON.stringify(data),signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Error(String(response.status));
}
async function sendTransport(which){
  if(!liveKey&&desktop&&which==='play'){window.chrome.webview.postMessage({type:'openPlayer'});return}
  if(!liveKey||commandPending||seekPending)return;
  const key=liveKey, action=which==='play'?(playing?'pause':'play'):which;
  commandPending=true;transportState();
  try{
    await postLocal('control',{key,action});
    const limit=performance.now()+3200;
    do{
      await refreshPlayback();
      if(action==='play'?playing:action==='pause'?!playing:key!==liveKey)return;
      await new Promise(resolve=>setTimeout(resolve,95));
    }while(performance.now()<limit);
    flash('未检测到变化，请检查网易云播放队列');
  }catch(e){
    flash(e.message==='409'?'歌曲状态已变化，请再试一次':'未能控制网易云，请检查播放器窗口');
  }finally{commandPending=false;transportState()}
}
async function commitSeek(target){
  if(!liveKey||!seekAllowed||commandPending||seekPending||!Number.isFinite(target))return;
  const key=liveKey,ratio=Math.max(0,Math.min(1,target/liveSong.duration));
  seekPending=true;transportState();
  try{
    await postLocal('control',{key,action:'seek',ratio});
    const end=performance.now()+2300;
    do{
      await refreshPlayback();
      if(key!==liveKey||Math.abs(actualElapsed-target)<Math.max(.7,liveSong.duration*.002))return;
      await new Promise(resolve=>setTimeout(resolve,85));
    }while(performance.now()<end);
    flash('网易云尚未确认跳转，已恢复实际进度');
  }catch{if(liveKey===key)flash('未能跳转，请再试一次')}
  finally{
    if(liveKey===key){
      seekPending=false;transportState();
      if(!scrubbing)jumpTo(actualElapsed);
    }
  }
}
let refreshPlayback;
function renderLiveSources(){
  const custom=override!==null;
  const row=(action,title,sub,checked,glyph,style='')=>'<button data-do="'+action+'" aria-pressed="'+checked+'"><span class="providerIcon '+style+'">'+
    icon(glyph)+'</span>'+title+'<small>'+escapeHtml(sub)+'</small>'+icon('check')+'</button>';
  $('#sources').innerHTML=row('resetLrc','网易云音乐',liveInternal.length?liveInternal.length+' 行同步歌词':'跟随本机播放',!custom,'music','netease')+
    row('importLrc','载入本地 LRC',custom?'本曲已载入':'只作用于当前歌曲',custom,'upload');
}
function applyCues(){
  liveSong.cues=override||liveInternal;
  verse=-1;
  if(detail==='sources')renderLiveSources();
}
function shiftCues(by){
  liveOffset=by===0?0:Math.min(10000,Math.max(-10000,liveOffset+by));
  liveStatus();updateProgress();
}
function liveStatus(){
  const current=liveOffset!==0?('歌词'+(liveOffset>0?'提前 ':'延后 ')+(Math.abs(liveOffset)/1000).toFixed(1)+' 秒'):
    !liveKey?'等待网易云播放':liveUnavailable?(liveRelative!=null?'客户端进度':'等待播放进度'):!playing?'已暂停':liveEstimated?'后台估算中':override?'本地歌词同步中':liveInternal.length?'网易云同步中':liveFallback?'跟随客户端歌词':'正在匹配歌词';
  const label=$('.followState span');
  if(label.textContent!==current)label.textContent=current;
  const badge=$('.liveBadge');
  badge.hidden=!(liveEstimated&&playing||liveUnavailable);
  badge.textContent=liveEstimated&&playing?'后台估算':liveKey?'等待进度':'未连接';
}
function displayLive(state,cues){
  const changed=(state?.key||'')!==liveKey;
  if(changed){
    scrubbing=seekPending=false;
    dock.classList.remove('seeking');
    liveKey=state?.key||'';
    liveOffset=0;override=null;liveInternal=[];verse=-1;
    liveSong.cues=[];
    liveSong.name=state?.track.name||'等待网易云音乐';
    liveSong.artist=state?.track.artist||'';
    liveSong.duration=state?.track.duration/1000||1;
    seek.max=liveSong.duration;
    $('#song').textContent=liveSong.name;
    $('#artist').textContent=liveSong.artist;
    $('#total').textContent=state?.track.duration?clock(liveSong.duration):'--:--';
    $$('.words').forEach(el=>el.textContent='');
    $$('.lyric .outgoing').forEach(el=>el.remove());
    if(detail==='sources')renderLiveSources();
  }
  if(cues){liveInternal=cues;applyCues()}
  liveUnavailable=!Number.isFinite(state?.position);
  liveRelative=state?.relative??null;
  liveFallback=state?(state.fallback||(state.minimized&&liveUnavailable?'请先展开网易云校准进度':state.track.provider==='caption'?'请打开网易云歌词页':'')):'请在本机网易云播放歌曲';
  liveEstimated=!!state?.estimated;
  playing=!!state?.playing;
  seekAllowed=!!state?.seekable&&!liveUnavailable;
  actualElapsed=liveUnavailable?(liveRelative||0):Math.max(0,Math.min(liveSong.duration,state.position/1000));
  if(!scrubbing&&!seekPending)elapsed=actualElapsed;
  if(desktop&&!liveKey)liveFallback='点击播放按钮打开网易云音乐';
  dock.classList.toggle('paused',!playing||liveUnavailable);
  transportState();liveStatus();updateProgress();
}
function startFollow(){
  seek.disabled=true;
  seek.setAttribute('aria-label','调整网易云播放进度');
  const caption=$('#heart'), settings=$('.controls [data-do=playlist]');
  caption.dataset.do='lyrics';caption.innerHTML=icon('caption');
  caption.setAttribute('aria-label',caption.title='同步歌词');
  settings.dataset.do='sources';settings.innerHTML=icon('sliders');
  settings.setAttribute('aria-label',settings.title='歌词来源与校准');
  $('#source').textContent='网易云音乐';
  $('.byline').title='本机同步 · 歌词来源';
  $('.byline').setAttribute('aria-label','管理同步歌词');
  $('.meta button').setAttribute('aria-label','管理歌曲歌词');
  $('.brand b').textContent='PP Live';
  $('#song').textContent=liveSong.name;$('#total').textContent='--:--';
  let version=-1,last=0,displayed='';
  displayLive(null,[]);
  if(desktop){startDesktop();return}
  let request=null,timerId;
  async function poll(){
    try{
      const res=await fetch('state?v='+version,{cache:'no-store',signal:AbortSignal.timeout(3000)});
      if(!res.ok)throw Error('Disconnected');
      const data=await res.json();
      version=data.v;last=performance.now();
      const signature=JSON.stringify([data.v,data.state]);
      if(signature!==displayed){displayLive(data.state,data.cues);displayed=signature}
    }catch{
      if(performance.now()-last>3000){
        version=-1;displayed='';displayLive(null,[]);
        $('#song').textContent='同步已断开';
        $('.followState span').textContent='请重新打开联调程序';
      }
    }
  }
  refreshPlayback=()=>{
    if(request)return request;
    clearTimeout(timerId);
    request=poll().finally(()=>{
      request=null;
      timerId=setTimeout(refreshPlayback,document.hidden?850:playing?150:320);
    });
    return request;
  };
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPlayback()});
  refreshPlayback();
}
const captionFile=$('#captionFile');
let importFor='';
function chooseCaptions(){
  if(following&&!liveKey){flash('请先在网易云播放歌曲');return}
  if(following&&liveUnavailable){flash('请先在网易云确认本曲播放位置');return}
  importFor=liveKey;captionFile.click();
}
captionFile.addEventListener('change',async()=>{
  const file=captionFile.files[0];captionFile.value='';
  if(!file)return;
  if(file.size>1048576){flash('请选择小于 1 MB 的 LRC 歌词');return}
  try{
    const bytes=await file.arrayBuffer();
    let text=new TextDecoder().decode(bytes);
    if(text.includes('\ufffd'))text=new TextDecoder('gb18030').decode(bytes);
    const cues=Timeline.parseLrc(text);
    if(!cues.length){flash('没有读到带时间戳的歌词');return}
    if(following){
      if(importFor!==liveKey){flash('歌曲已切换，请重新选择');return}
      override=cues;liveOffset=0;applyCues();liveStatus();updateProgress();
    }else{
      const name=file.name.replace(/\.lrc$/i,'')||'本地歌词';
      albums[3]={...albums[0],name,artist:'LRC 预览',cues,duration:Math.ceil(cues.at(-1).at/1000)+5};
      track(3);
    }
    openPage('music');flash('已读取 '+cues.length+' 个歌词时间点');
  }catch{flash('无法读取这个歌词文件')}
});
