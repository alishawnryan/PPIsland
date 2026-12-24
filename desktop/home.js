'use strict';
const homePage=$('#home'),regionKey=moduleKey+'.location';
homePage.innerHTML='<header><h2>主界面</h2><button class="plain" id="editHome">'+icon('sliders')+'编辑区块</button></header>'+
  '<div id="homeGrid" aria-label="主界面区块"></div>';
const homeGrid=$('#homeGrid');
$('#locationOptions').innerHTML='<div class="whereRow"><button id="locateNow">'+icon('pointer')+'使用当前位置</button>'+
  '<input id="homeCity" type="text" placeholder="或输入城市" aria-label="天气城市" maxlength="50"><button id="findCity">查询</button><button id="clearCity">清除</button></div>'+
  '<small>天气由 Open-Meteo 提供，查询时发送城市名或粗略坐标。</small><div id="cityNote" role="status"></div>';
let place=null,forecast=null,lastWeather=0,weatherTicket=0,loadingWeather=false,weatherError='';
try{
  const old=JSON.parse(localStorage.getItem(regionKey));
  if(old&&(old.auto===true||typeof old.city==='string'&&old.city.length<=50))place=old;
}catch{}
function cityNote(text){
  $('#cityNote').textContent=text||(place?.auto?'跟随 Windows 定位':place?.city?'已选择 '+place.city:'时间、日期跟随系统，尚未启用天气');
}
cityNote('');
function homeSettings(){
  layoutMode='home';drawModuleList();
  if(sizePanel.hidden)openSizes();
  settingsPage('modules');openPage('home');
}
$('#editHome').onclick=homeSettings;
function requestWeather(next,explicit){
  if(!next||!explicit&&(loadingWeather||Date.now()-lastWeather<1200000))return;
  lastWeather=Date.now();loadingWeather=true;weatherError='';
  const request=++weatherTicket;
  cityNote('正在查询天气…');
  nativeSend('homeWeather',{request,auto:!!next.auto,city:next.city||'',explicit:!!explicit});
  renderHome(true);
}
$('#findCity').onclick=()=>{
  const city=$('#homeCity').value.trim();
  if(city)requestWeather({city},true);else cityNote('请输入城市名，例如上海');
};
$('#homeCity').addEventListener('keydown',e=>{
  if(!e.isComposing&&e.key==='Enter'){e.preventDefault();e.stopPropagation();$('#findCity').click()}
});
$('#locateNow').onclick=()=>requestWeather({auto:true},true);
$('#clearCity').onclick=()=>{
  nativeSend('clearWeather');weatherTicket++;place=forecast=null;loadingWeather=false;weatherError='';
  try{localStorage.removeItem(regionKey)}catch{}
  $('#homeCity').value='';cityNote('');renderHome(true);
};
bridge.addEventListener('message',e=>{
  const m=e.data;
  if(m.type!=='weatherResult'||m.request!==weatherTicket)return;
  loadingWeather=false;
  if(m.error){weatherError=m.error;cityNote(m.error)}
  else{
    place=m.auto?{auto:true}:{city:m.query};
    forecast={...m,stamp:Date.now()};weatherError='';
    cityNote((m.label||'本地')+' · '+m.condition+' '+Math.round(m.celsius)+'°C');
    try{localStorage.setItem(regionKey,JSON.stringify(place))}catch{cityNote('天气已更新，本次设置未保存')}
  }
  renderHome(true);
});
let dateFormat,formatZone;
const worldClock=createWorldClock();
function localParts(now){
  const options={hour:'2-digit',minute:'2-digit',hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',weekday:'long'};
  if(forecast?.zone)options.timeZone=forecast.zone;
  if(!dateFormat||formatZone!==options.timeZone){
    formatZone=options.timeZone;
    try{dateFormat=new Intl.DateTimeFormat('zh-CN',options)}
    catch{delete options.timeZone;dateFormat=new Intl.DateTimeFormat('zh-CN',options)}
  }
  const parts=dateFormat.formatToParts(now);
  const fields=Object.fromEntries(parts.map(x=>[x.type,x.value]));
  return {ordinal:WorldTime.ordinal(fields),time:fields.hour+':'+fields.minute,day:fields.month+'月'+fields.day+'日',week:fields.weekday};
}
let homeLast='',homeValues,homeMinute=-1;
function homeActive(){return mode==='open'&&page==='home'||mode==='compact'&&visibleModules[0]==='home'}
function renderHome(force=false){
  if(!force&&!homeActive())return;
  const {enabled}=layoutData.home;
  if(!force&&layoutData[mode==='compact'?'summary':'home'].enabled.includes('weatherTile')&&visibleModules.includes('home'))requestWeather(place,false);
  const instant=new Date();
  const minute=Math.floor(instant.getTime()/60000);
  if(!force&&homeMinute===minute)return;
  homeMinute=minute;
  const base=localParts(instant),{time,day,week}=base;
  let next,count=0;
  for(const task of tasks)if(!task.done){count++;if(!next||task.at<next.at)next=task}
  const old=forecast&&Date.now()-forecast.stamp>1800000;
  const data={
    clockTile:['时间',time,forecast?.zone?forecast.zone.split('/').pop().replaceAll('_',' '):'本地时间'],
    dateTile:['日期',day,week],
    weatherTile:[forecast?.label||'天气',loadingWeather?'查询中':forecast?Math.round(forecast.celsius)+'°':weatherError?'重试':'设置地区',
      loadingWeather?'天气':forecast?forecast.condition+(weatherError||old?' · 上次更新':''):weatherError?'点此检查地区':'查看当地天气'],
    agendaTile:['事项提醒'+(count?' · '+count:''),next?.name||'暂无待办',next?when(next):'点此添加事项']
  };
  homeValues=data;
  if(force&&typeof refreshSummary==='function')refreshSummary();
  if(homeGrid.classList.contains('sorting')){homeMinute=-1;return}
  const clocks=worldClock.render(instant,base,enabled);
  const key=JSON.stringify([enabled,data,clocks]);
  if(key===homeLast)return;
  homeLast=key;homeGrid.dataset.count=enabled.length;
  homeGrid.innerHTML=enabled.map(id=>{
    if(id==='clockTile'&&clocks)return clocks;
    const [label,value,detail]=data[id];
    const add=id==='clockTile'?'<i class="manageZones" aria-label="添加时区">'+icon('plus')+'</i>':'';
    return '<button class="homeTile'+(id==='weatherTile'&&forecast?' hasWeather':'')+'" data-widget="'+id+'" title="'+escapeHtml(id==='clockTile'?'点击添加时区，最多 5 个城市':value+' · '+detail)+'">'+
      '<span>'+icon(id)+escapeHtml(label)+'</span><strong>'+escapeHtml(value)+'</strong><small>'+escapeHtml(detail)+'</small>'+add+'</button>';
  }).join('');
}
sortable(homeGrid,'widget',()=>'home');
homeGrid.onclick=e=>{
  const id=e.target.closest('[data-widget]')?.dataset.widget;
  if(id==='clockTile'){worldClock.open();return}
  if(id==='agendaTile'){if(!sizePanel.hidden)closeSizes();openPage('todo');return}
  if(id==='weatherTile'&&place&&weatherError){requestWeather(place,true);return}
  if(id)homeSettings();
};
new MutationObserver(()=>renderHome()).observe(dock,{attributes:true,attributeFilter:['data-mode','data-page']});
function minuteTick(){
  setTimeout(()=>{
    if(homeActive())renderHome();
    if(mode==='compact')refreshSummary();
    minuteTick();
  },60050-Date.now()%60000);
}
minuteTick();
renderHome(true);
