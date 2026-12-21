'use strict';
const bridge=window.chrome.webview,nativeSend=(type,data={})=>bridge.postMessage({type,...data});
let nativeDialog=false,installed=[],catalogReady=false,pins=[],iconsRequested=new Set();
const knownIcons=new Map(),programsById=new Map();
try{const list=JSON.parse(localStorage.getItem('pp.pins.v1'));if(Array.isArray(list))pins=list.filter(id=>typeof id==='string').slice(0,6)}catch{}
const searchFooter=$('#search .caption');
searchFooter.querySelector('small').innerHTML='<button data-do="refreshApps" title="刷新程序列表" aria-label="刷新程序列表">'+icon('refresh')+'</button><button data-do="chooseApp" title="添加本地程序">'+icon('plus')+'添加程序</button>';
$('#query').insertAdjacentHTML('afterend','<button class="icon" data-do="keySettings" title="设置快捷键" aria-label="设置快捷键">'+icon('keys')+'</button>');
const pinnedApps=()=>pins.map(id=>programsById.get(id)).filter(Boolean);
function launchProgram(id){
  if(!id||!programsById.has(id))return flash(catalogReady?'请先固定常用程序':'正在读取程序列表');
  nativeSend('launchApp',{item:id});
}
function savePin(id,keep=false){
  if(pins.includes(id)){if(!keep)pins=pins.filter(x=>x!==id)}
  else if(pins.length<6)pins.push(id);
  else return flash('最多固定 6 个程序，请先取消一个');
  try{localStorage.setItem('pp.pins.v1',JSON.stringify(pins))}catch{flash('保存固定程序失败')}
  renderPrograms();renderKeys();
}
function appMark(a){
  const src=knownIcons.get(a.id);
  return '<span class="logo" data-app="'+a.id+'">'+(src?'<img alt="" src="'+src+'">':escapeHtml(a.name[0]))+'</span>';
}
const iconObserver=new IntersectionObserver(entries=>{
  const ids=[];
  for(const {target,isIntersecting} of entries){
    const id=target.dataset.app;
    if(isIntersecting&&!iconsRequested.has(id)){ids.push(id);iconsRequested.add(id)}
  }
  while(ids.length)nativeSend('icons',{items:ids.splice(0,12).join(',')});
},{root:$('#results'),rootMargin:'45px 0px'});
const tidySearch=s=>s.normalize('NFKC').toLowerCase().replace(/[\s._-]/g,'');
let lastPrograms='',catalogVersion=0;
const programCollator=new Intl.Collator('zh-CN');
const resultsBox=$('#results');
let appWindow=null;
function programRowHeight(){return parseFloat(resultsBox.style.getPropertyValue('--item-h'))||37}
function fillAppWindow(){
  const view=appWindow;
  if(!view)return;
  const {list,items,offset,row,rows,pinned}=view;
  const height=programRowHeight();
  const top=resultsBox.scrollTop-(pinned?.offsetHeight||0);
  const start=Math.max(0,Math.floor(top/height)-5);
  const limit=Math.min(items.length,Math.ceil((top+resultsBox.clientHeight)/height)+6);
  for(const [i,node] of rows){
    if(i>=start&&i<limit)continue;
    iconObserver.unobserve(node.querySelector('.logo'));node.remove();rows.delete(i);
  }
  // Keep nodes that are already visible, including a button under the pointer.
  let before=null;
  for(let i=limit-1;i>=start;i--){
    let node=rows.get(i);
    if(!node){
      const wrap=document.createElement('div');
      wrap.innerHTML=row(items[i],i+offset,false);
      node=wrap.firstElementChild;
      node.style.top='calc(var(--item-h,37px)*'+i+')';
      list.insertBefore(node,before);
      rows.set(i,node);iconObserver.observe(node.querySelector('.logo'));
    }
    before=node;
  }
}
resultsBox.addEventListener('scroll',fillAppWindow,{passive:true});
new ResizeObserver(fillAppWindow).observe(resultsBox);
const stepShortList=moveSearch;
moveSearch=dir=>{
  if(!appWindow)return stepShortList(dir);
  cursor=(cursor+dir+results.length)%results.length;
  resultsBox.querySelector('.active')?.classList.remove('active');
  const view=appWindow;
  if(cursor>=view.offset){
    const h=programRowHeight();
    const y=(view.pinned?.offsetHeight||0)+(cursor-view.offset)*h;
    if(y<resultsBox.scrollTop)resultsBox.scrollTop=y;
    else if(y+h>resultsBox.scrollTop+resultsBox.clientHeight)resultsBox.scrollTop=y+h-resultsBox.clientHeight;
    fillAppWindow();
  }
  const el=resultsBox.querySelector('[data-do="launch"][data-value="'+cursor+'"]');
  if(el){el.classList.add('active');el.scrollIntoView({block:'nearest'})}
};
function resetSearch(){
  // Invalidate even for an empty query when keyboard navigation has scrolled
  // away from the top. Rebuild the selection on next entry, off the exit path.
  const field=$('#query');
  if(field.value||cursor||resultsBox.scrollTop)lastPrograms='';
  field.value='';
}
function renderPrograms(){
  const term=tidySearch($('#query').value.trim());
  const signature=JSON.stringify([catalogVersion,pins,term,catalogReady]);
  if(signature===lastPrograms)return;
  lastPrograms=signature;
  const fixed=term?[]:pinnedApps();
  const rank=a=>a.label===term?0:a.label.startsWith(term)?1:a.label.includes(term)?2:a.keywords.includes(term)?3:4;
  const rest=installed.filter(a=>!fixed.includes(a)&&(!term||rank(a)<4));
  rest.sort((a,b)=>(term?rank(a)-rank(b):0)||programCollator.compare(a.name,b.name));
  results=[...fixed,...rest];
  cursor=0;
  $('#resultTitle').textContent=!catalogReady?'正在读取本机程序…':term?rest.length+' 个匹配程序':fixed.length?'已固定 '+fixed.length+' / 6':'本机程序 · 点击图钉固定';
  const row=(app,i,quick)=>{
    const pinned=pins.includes(app.id),name=escapeHtml(app.name),action=pinned?'取消固定':'固定到常用';
    return '<div class="program'+(quick?' fixed':'')+'"><button data-do="launch" data-value="'+i+'" title="'+name+'" class="'+(i===cursor?'active':'')+'">'+appMark(app)+'<span>'+name+'</span></button>'+
      '<button class="pinApp" data-do="pinApp" data-value="'+app.id+'" aria-pressed="'+pinned+'" title="'+action+'" aria-label="'+action+' '+name+'">'+icon('pin')+'</button></div>';
  };
  iconObserver.disconnect();
  const box=resultsBox;
  appWindow=null;
  const header=fixed.length?'<div id="pinnedApps">'+fixed.map((x,i)=>row(x,i,true)).join('')+'</div>':'';
  const windowed=rest.length>24;
  box.innerHTML=header+(windowed?'<div id="appViewport"></div>':rest.map((a,i)=>row(a,i+fixed.length,false)).join(''))||
    '<p class="empty">'+(catalogReady?'没有找到程序，可点击「添加程序」手动固定':'正在索引开始菜单…')+'</p>';
  box.scrollTop=0;box.querySelectorAll('.logo').forEach(el=>iconObserver.observe(el));
  if(windowed){
    const list=$('#appViewport');
    list.style.height='calc(var(--item-h,37px)*'+rest.length+')';
    appWindow={list,items:rest,offset:fixed.length,row,rows:new Map(),pinned:$('#pinnedApps')};
    fillAppWindow();
  }
}
function registerApp(app){
  catalogVersion++;app.label=tidySearch(app.name);app.keywords=tidySearch(app.alias);programsById.set(app.id,app);
}
bridge.addEventListener('message',e=>{
  const msg=e.data;
  switch(msg.type){
    case 'catalog':
      catalogVersion++;installed=msg.apps;programsById.clear();installed.forEach(registerApp);catalogReady=true;
      pins=pins.filter(id=>programsById.has(id));
      renderKeys();if(page==='search')renderPrograms();else (window.requestIdleCallback||setTimeout)(()=>{if(page!=='search')renderPrograms()});break;
    case 'appIcon':
      if(!msg.value)return;
      knownIcons.set(msg.item,msg.value);
      for(const el of document.querySelectorAll('[data-app="'+msg.item+'"]'))el.innerHTML='<img src="'+msg.value+'" alt="">';
      break;
    case 'chosenApp':
      if(!programsById.has(msg.app.id)){installed.push(msg.app);registerApp(msg.app)}
      $('#query').value='';openPage('search');savePin(msg.app.id,true);break;
    case 'launched':$('#query').value='';if(!sizePanel.hidden)closeSizes();rest();break;
    case 'tip':flash(msg.text);break;
    case 'dialogClosed':nativeDialog=false;break;
    default:
      if(/^slot[1-6]$/.test(msg.type))launchProgram(pins[+msg.type.at(-1)-1]);
  }
});
function desktopAction(action,val){
  switch(action){
    case 'openPlayer':nativeSend('openPlayer');break;
    case 'chooseApp':case 'pick':
      if(action==='chooseApp'&&pins.length>=6){flash('最多固定 6 个程序，请先取消一个');break}
      nativeDialog=true;pausedHover();nativeSend(action==='pick'?'pickFiles':action);break;
    case 'pinApp':savePin(val);break;
    case 'refreshApps':catalogReady=false;renderPrograms();nativeSend('refreshApps');break;
    case 'keySettings':openSizes();settingsPage('keys');break;
    case 'networkSettings':openSizes();settingsPage('network');break;
    case 'settingsPage':settingsPage(val);break;
    case 'recordKey':recordKey(val);break;
    case 'removeKey':stopRecording();nativeSend('setKey',{action:val,value:0});break;
    case 'defaultKey':stopRecording();nativeSend('setKey',{action:'search',value:288});break;
    case 'networkType':networkForm(val==='cloud');break;
    case 'forgetServer':nativeSend('forgetServer');break;
    case 'saveNetwork':saveNetwork();break;
    default:return shareAction(action,val);
  }
  return true;
}
