'use strict';
const dock=$('#dock'), player=$('#music'), area=$('#island'), body=document.body;
const desktop=body.hasAttribute('data-desktop');
const reduce={matches:false};
const escapeHtml = text=>String(text).replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const pad=x=>String(x).padStart(2,'0');
const hhmm=d=>pad(d.getHours())+':'+pad(d.getMinutes());
const clock=v=>pad(Math.floor(v/60))+':'+pad(Math.floor(v%60));
const scenes={
  idle:'将鼠标移到灵动岛上，即可展开菜单',
  compact:'触碰灵动岛展开   ·   滑过底部图标切换',
  edge:'窗口已最大化，将鼠标移到顶部短线即可唤醒',
  notice:'点击查看详情，稍后自动回到原来的状态',
  drag:'松开放入岛内，移到岛外松开即可取消',
  music:'滑过底部图标切换   ·   音乐为时间轴演示',
  mail:'点击邮件查看详情，也可以按邮箱筛选',
  search:'试试输入 wx，再点下方的「提醒」查看输入是否保留',
  todo:'输入事项并选择时间，按回车添加到本次预览',
  share:'文件仅在本机预览，试试把下方的「传文件」拖到岛上'
};
let scene='music', page='music', mode='open', detail='', maxed=false, clean=false, drag=false;
let hoverOut, flashTimer, hoverBlock=false, hovered=false, viaHover=false, editing=false;
let banner=null, timer, held=false, taskPinned=false;
const nav=$('#nav'), sizePanel=$('#sizePanel');
const menuRows=[nav,$('#triggers')];
const hideNames=()=>menuRows.forEach(row=>row.removeAttribute('data-labels'));
for(const row of menuRows){
  row.addEventListener('pointerenter',e=>{
    if(e.pointerType!=='touch')row.setAttribute('data-labels','pointer');
  });
  for(const ev of ['pointerleave','pointercancel'])row.addEventListener(ev,()=>row.removeAttribute('data-labels'));
  row.addEventListener('focusin',()=>{if(body.classList.contains('keys'))row.setAttribute('data-labels','keys')});
  row.addEventListener('focusout',e=>{if(!row.contains(e.relatedTarget)&&row.dataset.labels==='keys')row.removeAttribute('data-labels')});
}
window.addEventListener('blur',hideNames);
function setTaskPin(on){
  taskPinned=on;
  const btn=$('#pinTasks');
  btn.setAttribute('aria-pressed',String(on));
  btn.setAttribute('aria-label',btn.title=on?'取消固定待办':'固定待办');
  if(on)pausedHover();
}
// Use each menu slot as its own hinge. Only opacity and transform animate.
// Cancel a prior transition on rapid crossings so older panels never pile up.
const panelEffects=new Map();
const panels=$$('.page');
for(const [i,name] of Object.keys(toolsList).entries()){
  $('#'+name).style.setProperty('--anchor',String((i+.5)/5));
}
function selectPanel(prev,dest,show){
  // A quick reversal should continue from the current rendered size.
  function inFlight(el){
    if(!panelEffects.has(el))return null;
    const {transform,opacity}=getComputedStyle(el);
    return {transform,opacity};
  }
  const outgoing=inFlight(prev), incoming=inFlight(dest);
  for(const effect of panelEffects.values())effect.cancel();
  panelEffects.clear();
  prev?.classList.remove('active');
  dest.classList.add('active');
  if(!prev||!show||reduce.matches)return;
  function animatePanel(el,keyframes,duration){
    const effect=el.animate(keyframes,{duration,fill:'none'});
    panelEffects.set(el,effect);
    effect.onfinish=()=>{if(panelEffects.get(el)===effect)panelEffects.delete(el)};
  }
  animatePanel(prev,[
    {transform:'scale(1)',opacity:1,...outgoing,visibility:'visible',easing:'cubic-bezier(.4,0,.6,1)'},
    {transform:'scale(.63)',opacity:0,visibility:'visible'}
  ],132);
  animatePanel(dest,[
    {transform:'scale(.18)',opacity:0,...incoming,easing:'cubic-bezier(.13,.75,.25,1)'},
    {transform:'scale(1.012)',opacity:1,offset:.78,easing:'ease-out'},
    {transform:'scale(1)',opacity:1}
  ],310);
}
const pausedHover=()=>{clearTimeout(hoverOut);dock.classList.remove('departing')};
const trigger=name=>document.querySelector('#demo [data-do="'+name+'"]');
function flash(msg) {
  const box=$('#feedback');
  clearTimeout(flashTimer);
  box.textContent=msg;
  box.classList.add('visible');
  flashTimer=setTimeout(()=>box.classList.remove('visible'),1900);
}
function indicators(){
  const waiting = {mail:mails.some(x=>!x.read),todo:tasks.some(x=>x.alert&&!x.done),share:fileMode!=='pick'};
  $$('#nav button').forEach(el=>{
    const label=el.dataset.value;
    el.setAttribute('aria-current',mode==='open'&&page===label?'true':'false');
    el.querySelector('b').hidden=!waiting[label]||page===label&&mode==='open';
  });
  $('#dot').hidden=!['idle','compact'].includes(mode)||!Object.values(waiting).some(Boolean);
}
function draw() {
  const effective=drag&&!desktop?'drag':mode;
  dock.dataset.mode=effective;
  dock.dataset.page=page;
  dock.dataset.scene=scene;
  dock.dataset.detail=detail;
  dock.classList.toggle('due',banner?.type==='todo');
  const slot=Object.keys(toolsList).indexOf(page);
  dock.style.setProperty('--slot',slot);
  const prev=$('#dock .page.active'), dest=$('#'+page);
  if(prev!==dest)selectPanel(prev,dest,effective==='open');
  if(effective!=='open'){
    nav.removeAttribute('data-labels');
    for(const effect of panelEffects.values())effect.cancel();
    panelEffects.clear();
  }
  for(const el of panels) el.inert=!(effective==='open'&&el.id===page);
  $('#art').inert=!(effective==='compact'||effective==='open'&&page==='music');
  $('#art').setAttribute('aria-label',effective==='open'?(following?'管理歌词':'切换歌曲列表'):'展开音乐面板');
  nav.inert=effective!=='open';
  $('.liveRow').hidden=!(following&&detail==='sources');
  $('#collapse').inert=effective!=='open';
  $('#line').hidden=!!detail;
  $('#verses').hidden=detail!=='lyrics';
  $('#playlist').hidden=detail!=='list';
  $('#sources').hidden=detail!=='sources';
  $('.byline').setAttribute('aria-expanded',String(detail==='sources'));
  if(detail==='sources')renderSources();
  $('#windowBar').hidden=!maxed;
  $('#demo').hidden=clean;
  $('#showDemo').hidden=!clean;
  body.classList.toggle('clean',clean);
  trigger('max').setAttribute('aria-pressed',String(maxed));
  trigger('max').setAttribute('aria-label',trigger('max').title=maxed?'还原窗口':'模拟窗口最大化');
  if(trigger('max').dataset.state!==String(maxed)){trigger('max').dataset.state=String(maxed);trigger('max').innerHTML=icon(maxed?'restore':'max')}
  const active=effective==='edge'||effective==='idle'?'idle':effective==='compact'?'songDemo':
    effective==='open'?({music:'songDemo',search:'searchDemo',share:'fileDemo',todo:'reminder',mail:'mailDemo'})[page]:
    effective==='notice'?(banner?.type==='todo'?'reminder':'mailDemo'):'';
  $$('#triggers button').forEach(el=>el.setAttribute('aria-pressed',String(active===el.dataset.do)));
  const tips=following&&effective==='open'&&page==='music'?(detail==='sources'?'切歌后自动切回对应歌曲的歌词':'点击左侧歌词图标展开歌词   ·   右侧可调时间差'):
    effective!=='open'?scenes[effective]:page==='music'&&detail==='sources'?'离线演示   ·   在播放列表中可载入本地 LRC':
    page==='music'&&detail?'点击歌名或按 Esc 返回播放界面':
    page==='share'&&fileMode==='code'?'试试此时触发「来信」，二维码会保留在原位':scenes[page];
  if($('#hint').textContent!==tips) $('#hint').textContent=tips;
  indicators();
}
function clearNotice(){
  clearTimeout(timer);banner=null;held=false;
  $('#sideSlot').classList.remove('visible');
  $('#sideSlot').inert=true;
  $('#noticeSlot').inert=true;
}
function rest(lock=true){
  closeSchedule();
  pausedHover(); clearNotice();setTaskPin(false);
  hoverBlock=lock&&dock.matches(':hover');
  viaHover=false;hovered=false;editing=false;detail='';page='music';mode=maxed?'edge':scene==='music'?'compact':'idle';
  if(dock.contains(document.activeElement)) document.activeElement.blur();
  draw();
}
function openPage(name,options={}){
  pausedHover();clearNotice();hoverBlock=false;viaHover=!!options.hover;
  if(name!==page)editing=false;
  if(name!=='todo'){closeSchedule();setTaskPin(false)}
  if(options.notice)setTaskPin(true);
  detail='';page=name;mode='open';
  if(name==='mail'){mailId=options.mailId??null;renderInbox()}
  if(name==='todo'){
    if(!manualTime&&!taskText.value.trim())resetReminder();else displayReminder();
    renderTasks();
    if(options.notice){
      const row=$('#tasks [data-value="'+options.notice+'"]');
      if(row)$('#tasks').scrollTop=row.offsetTop;
    }
  }
  if(name==='share') renderFiles();
  if(name==='search') renderResults();
  if(name==='music')updateProgress();
  draw();
  if(name==='search'&&!options.hover){
    const query=$('#query'), start=document.activeElement;
    const focusSearch=()=>{
      if(mode!=='open'||page!=='search'||drag||document.activeElement===query)return;
      if(document.activeElement!==start&&document.activeElement!==body&&!document.activeElement.matches('button[data-value=search],button[data-do=searchDemo]'))return;
      query.focus({preventScroll:true});
      if(options.select)query.select();
    };
    focusSearch();
    if(document.activeElement!==query){requestAnimationFrame(focusSearch);setTimeout(focusSearch,75)}
  }
}
function enterIsland(event){
  if(event.pointerType==='touch'||drag||floating)return;
  hovered=true;pausedHover();
  if(mode==='notice'){held=true;clearTimeout(timer);return}
  if(hoverBlock||mode==='open')return;
  openPage('music',{hover:true});
}
function leaveIsland(){
  hoverBlock=false;hovered=false;pausedHover();
  if(mode==='notice'&&held){held=false;scheduleNotice(1650);return}
  if(!calendarPanel.hidden||desktop&&nativeDialog)return;
  if(mode!=='open'||drag||scrubbing||editing||floating||taskPinned||!sizePanel.hidden||banner?.type==='todo')return;
  if(page==='share'&&['code','busy','check'].includes(fileMode))return;
  dock.classList.add('departing');
  hoverOut=setTimeout(()=>{
    if(!hovered&&!editing&&!drag&&!scrubbing&&!taskPinned&&sizePanel.hidden&&mode==='open')rest(false);
  },reduce.matches?40:240);
}
dock.addEventListener('pointerenter',enterIsland);
dock.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')leaveIsland()});
// The reminder sits below the menu. Allow the pointer to cross one slot
// on the way between the notification and the task, in either direction.
let crossingReminder=false, crossingTimer;
nav.addEventListener('pointerenter',()=>{
  crossingReminder=taskPinned||banner?.type==='todo'||page==='share'&&fileMode==='check';
});
nav.addEventListener('pointerleave',()=>clearTimeout(crossingTimer));
for(const tab of $$('#nav button')){
  tab.addEventListener('pointerleave',()=>clearTimeout(crossingTimer));
  tab.addEventListener('pointerenter',e=>{
    if(!calendarPanel.hidden||mode!=='open'||e.pointerType==='touch'||drag||scrubbing||e.buttons||floating||!sizePanel.hidden)return;
    pausedHover();
    const name=tab.dataset.value;
    if(crossingReminder){
      crossingReminder=false;
      const startPage=page;
      crossingTimer=setTimeout(()=>{
        if(mode==='open'&&page===startPage&&page!==name&&tab.matches(':hover')&&
           !drag&&!scrubbing&&!floating&&sizePanel.hidden)openPage(name,{hover:true});
      },360);
    }else if(page!==name)openPage(name,{hover:true});
  });
}
dock.addEventListener('focusin',e=>{
  if(e.target.matches('#taskText,#taskTime,#query')){editing=true;pausedHover()}
});
dock.addEventListener('focusout',e=>{
  if(e.target.matches('#taskText,#taskTime,#query'))editing=false;
});
function scheduleNotice(ms){
  clearTimeout(timer);timer=setTimeout(()=>{
    if(!banner||held)return;
    if(mode==='notice') rest();else {
      const pending=banner?.type==='todo';
      clearNotice();
      if(pending&&!dock.matches(':hover')&&mode==='open')leaveIsland();
    }
  },ms);
}
function notify(type,obj) {
  indicators();
  if(banner?.type==='todo'&&type==='mail'){flash('新邮件已放入收件箱');return}
  if(drag)return;
  if(mode!=='open'||type==='todo')pausedHover();
  clearNotice();
  banner={type,id:obj.id};
  const due=type==='todo';
  const subject=escapeHtml(due?obj.name:obj.title);
  const lead=due?'待办提醒':obj.service+' · '+obj.from;
  const glyph=icon(due?'bell':'mail');
  if(['open','edge'].includes(mode)){
    if(mode==='edge'){
      const label=$('#sideSlot');
      label.innerHTML=`<button data-do="viewNotice">${glyph}<span>${due?'待办提醒':'收到一封新邮件'}</span>${icon('right')}</button>`;
    }else{
      $('#sideSlot').innerHTML=`<button data-do="viewNotice">${glyph}<span>${due?'到时间了 · '+subject:'收到来自'+obj.from+'的邮件'}</span>${icon('right')}</button>`;
    }
    $('#sideSlot').inert=false;$('#sideSlot').classList.add('visible');
    scheduleNotice(due?5200:3250);
    return;
  }
  mode='notice';
  $('#noticeSlot').inert=false;
  $('#noticeSlot').innerHTML=`<div class="notice"><span class="sender">${glyph}</span>
    <span class="copy"><small>${lead}</small><button data-do="viewNotice">${subject}</button>
    ${due?'<span class="dues"><button data-do="doneNotice" class="plain accent">完成</button><button data-do="snooze" class="plain">10 分钟后提醒</button></span>':''}</span>
    <button data-do="collapse" aria-label="忽略通知" class="icon">${icon('close')}</button></div>`;
  draw();
  held=dock.matches(':hover');
  if(!held) scheduleNotice(due?6400:3700);
}
