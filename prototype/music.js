const albums=[
  {name:'月光航线',artist:'林屿',album:'潮汐来信',duration:234,hue:0,accent:'#bcb4ff',bleed:'#8470f650',
   lyrics:['傍晚的风沿着海岸','在旧码头拐了个弯','一艘船慢慢靠岸','把落日分成两半','你听远处灯塔的回响','是海浪写给夜的信','让所有钟表都慢一点','等一朵云翻过山巅','风把晚霞吹向了海面','我们坐在日落的边缘','听潮水一遍一遍','把今天轻轻地翻篇','晚风停在你的发间','城市亮起第一盏灯','我把星光装进口袋','等到下一次再相见']},
  {name:'蓝色时差',artist:'叶舟',album:'凌晨来电',duration:209,hue:310,accent:'#93d2fb',bleed:'#408ede42',
   lyrics:['窗外的雨静了下来','慢车穿过蓝色的雾','你寄来的那张照片','背面还留着一行字','一座城醒来的时候','另一座城刚刚睡去','我把天光折成信封','从车窗递给了你']},
  {name:'越过山丘的云',artist:'沈青',album:'山间手记',duration:255,hue:272,accent:'#b6deac',bleed:'#7dcf8440',
   lyrics:['走到松林的尽头','云朵掠过青草地','一声鸟鸣落进山谷','又悄悄回到我身边','溪流分开一片树影','日光溜进透明的水里','抬起头就能看见','你说的那一座山']}
];
const following=body.hasAttribute('data-follow');
for(const song of albums){
  const count=song.lyrics.length*3;
  song.cues=Array.from({length:count},(_,i)=>({at:Math.round(i*song.duration*1000/count),text:song.lyrics[i%song.lyrics.length]}));
}
let idx=0,playing=true,elapsed=26.3,lastTick=performance.now(),scrubbing=false,verse=-1,loop=null;
const sessions=[
  {name:'网易云音乐',className:'netease',index:0,position:26.3,running:true},
  {name:'QQ 音乐',className:'qq',index:1,position:50,running:false}
];
let controlled=0, automatic=true, recent=0;
function rememberPlayer(){
  Object.assign(sessions[controlled],{index:idx,position:elapsed,running:playing});
  if(playing){
    recent=controlled;
    sessions[1-controlled].running=false;
  }
}
function renderSources(){
  if(following){renderLiveSources();return}
  rememberPlayer();
  const option=(value,name,desc,checked,style='')=>
    '<button data-do="source" data-value="'+value+'" aria-pressed="'+checked+'"><span class="providerIcon '+style+'">'+
    icon(value==='auto'?'share':'music')+'</span>'+name+'<small>'+desc+'</small>'+icon('check')+'</button>';
  $('#sources').innerHTML=option('auto','自动跟随','最近播放的客户端',automatic)+sessions.map((s,n)=>
    option(n,s.name,(s.running?'播放中':'已暂停')+' · '+escapeHtml(albums[s.index].name),!automatic&&controlled===n,s.className)).join('');
}
function switchSource(value){
  rememberPlayer();
  automatic=value==='auto';
  controlled=automatic?recent:Number(value);
  const session=sessions[controlled];
  playing=session.running;
  elapsed=session.position;
  idx=session.index;
  lastTick=performance.now();verse=-1;detail='';
  syncPlayer();draw();
  flash(automatic?'自动跟随 · '+session.name:'已选择 '+session.name);
}
const fav=new Set();
const currentSong=()=>following?liveSong:albums[idx];
const seek=$('#seek');
function syncPlayer(){
  const song=currentSong();
  $('#song').textContent=song.name;
  $('#artist').textContent=song.artist;
  $('#source').textContent=sessions[controlled].name;
  $('.byline').title=(automatic?'自动跟随':'固定播放器')+' · '+sessions[controlled].name;
  rememberPlayer();
  if(detail==='sources')renderSources();
  $('#total').textContent=clock(song.duration);
  $('#miniArt svg').style.filter=$('#art svg').style.filter='hue-rotate('+song.hue+'deg)';
  dock.style.setProperty('--accent',song.accent);
  dock.style.setProperty('--bleed',song.bleed);
  dock.classList.toggle('paused',!playing);
  $('#play').innerHTML=icon(playing?'pause':'play');
  $('#play').setAttribute('aria-label',playing?'暂停':'播放');
  $('#heart').setAttribute('aria-pressed',String(fav.has(idx)));
  $('#heart').setAttribute('aria-label',fav.has(idx)?'取消收藏':'收藏歌曲');
  $('#playlist').innerHTML=albums.map((s,i)=>`<button data-do="track" data-value="${i}" class="${idx===i?'active':''}"><span class="trackName">${escapeHtml(s.name)}</span><small>${escapeHtml(s.artist)}</small><small>${clock(s.duration)}</small></button>`).join('')+'<button data-do="importLrc">'+icon('upload')+'载入本地 LRC</button>';
  seek.max=song.duration;
  updateProgress();
}
function showLine(el,text){
  if(el.textContent===text)return;
  if(!reduce.matches&&el.textContent&&el.closest('.lyric').offsetParent&&el.parentNode.getClientRects().length){
    const old=el.cloneNode(true);
    old.className='outgoing';
    old.setAttribute('aria-hidden','true');
    old.style.cssText='position:absolute;white-space:nowrap;pointer-events:none;animation:lineOut .19s both ease-out';
    el.after(old);
    old.addEventListener('animationend',()=>old.remove(),{once:true});
    el.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'translateY(0)'}],{duration:260,easing:'cubic-bezier(.22,.75,.27,1)'});
  }
  el.textContent=text;
}
function updateProgress(){
  const song=currentSong();
  const cues=song.cues, ms=elapsed*1000+(following?liveOffset:0);
  const unknown=following&&liveUnavailable;
  const number=Timeline.lineAt(cues,unknown?null:ms);
  const text=cues[number]?.text||(following&&liveFallback)||(unknown?'等待播放进度':!cues.length?'暂无同步歌词':number<0?'前奏':'间奏');
  const next=cues[number+1];
  const token=number+'|'+text+'|'+(next?.text||'');
  if(verse!==token){
    verse=token;
    $('#nextLine').textContent=unknown?'':next?.text||'';
    $$('.words').forEach(el=>showLine(el,text));
    $('#verses').innerHTML=[-2,-1,0,1,2].map(k=>{
      const pos=number+k, cue=cues[pos];
      if(!cue&&k!==0)return '<button disabled></button>';
      return '<button data-do="verse" data-value="'+pos+'" class="'+(k===0?'active':'')+'" '+(!following&&!cue?'disabled':'')+'>'+escapeHtml(k===0?text:cue.text)+'</button>';
    }).join('');
    if(detail==='lyrics'&&!reduce.matches)$('#verses').animate([{transform:'translateY(7px)'},{transform:'none'}],{duration:245,easing:'ease-out'});
  }
  const time=unknown?(liveRelative==null?'--:--':Math.round(liveRelative*100)+'%'):clock(elapsed);
  if($('#now').textContent!==time) $('#now').textContent=time;
  if(!scrubbing)seek.value=elapsed;
  dock.style.setProperty('--progress',(elapsed/song.duration*100).toFixed(2)+'%');
  const start=cues[number]?.at, end=next?.at??song.duration*1000;
  const fraction=start==null||end<=start?1:(ms-start)/(end-start);
  player.style.setProperty('--sung',Math.max(0,Math.min(100,fraction*115)).toFixed(1)+'%');
}
function jumpTo(t){
  elapsed=t;lastTick=performance.now();updateProgress();
}
function track(n){
  idx=(n+albums.length)%albums.length;verse=-1;elapsed=0;lastTick=performance.now();playing=true;scene='music';syncPlayer();
}
function changeDetail(next){
  if(mode!=='open')openPage('music');
  detail=detail===next?'':next;draw();
}
function togglePlaying(on=!playing){
  if(following){sendTransport('play');return}
  if(on)scene='music';
  playing=on;lastTick=performance.now();syncPlayer();
}
function tick(){
  if(following)return;
  const now=performance.now();
  const other=sessions[1-controlled];
  if(other.running){
    other.position+=(now-lastTick)/1000;
    if(other.position>=albums[other.index].duration){other.index=(other.index+1)%albums.length;other.position=0}
  }
  if(playing&&!scrubbing){
    elapsed+=(now-lastTick)/1000;
    if(elapsed>=currentSong().duration)track(idx+1);
    if((mode==='open'&&page==='music')||mode==='peek'||mode==='compact')updateProgress();
  }
  lastTick=now;
  loop=setTimeout(tick,document.hidden?1000:playing&&['compact','peek','open'].includes(mode)&&page==='music'?80:450);
}
let seekOrigin=0;
seek.addEventListener('pointerdown',e=>{
  if(e.button!==0||seek.disabled||following&&seekPending){e.preventDefault();return}
  seekOrigin=elapsed;scrubbing=true;pausedHover();dock.classList.add('seeking');
  if(e.pointerId!==undefined)seek.setPointerCapture(e.pointerId);
});
function releaseScrub(e){
  if(!scrubbing)return;
  scrubbing=false;
  dock.classList.remove('seeking');
  if(following){
    if(e?.type==='pointercancel')jumpTo(actualElapsed);
    else if(Math.abs(seekOrigin-elapsed)>.01)commitSeek(elapsed);
  }
  if(!dock.matches(':hover')&&mode==='open')leaveIsland();
}
window.addEventListener('pointerup',releaseScrub);
window.addEventListener('pointercancel',releaseScrub);
seek.addEventListener('input',()=>{
  if(following&&seekPending){seek.value=elapsed;return}
  jumpTo(Number(seek.value));
});
seek.addEventListener('change',()=>{if(following&&!scrubbing&&!seekPending&&Math.abs(elapsed-actualElapsed)>.01)commitSeek(elapsed)});
document.addEventListener('visibilitychange',()=>{clearTimeout(loop);tick()});
