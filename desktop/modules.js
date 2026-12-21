'use strict';
const moduleKey=sizeStorage.replace('.sizes.','.modules.');
const widgetNames={clockTile:'时间',dateTile:'日期',weatherTile:'天气',agendaTile:'事项提醒'};
const modulePanel=document.createElement('section');
modulePanel.id='modulePanel';modulePanel.hidden=true;
modulePanel.innerHTML='<div class="modeSelect" id="layoutMode"><button data-layout="menu">板块菜单</button><button data-layout="home">主界面区块</button></div>'+
  '<div id="moduleList"></div><div id="locationOptions" hidden></div><div class="moduleFoot"><span id="moduleNote" role="status"></span><button id="restoreModules">全部显示</button></div>';
sizePanel.append(modulePanel);
let layoutMode='menu',layoutData;
const validOrder=(order,ids)=>[...new Set([...(Array.isArray(order)?order:[]).filter(k=>ids.includes(k)),...ids])];
const normalizeLayout=(value,names)=>{
  const ids=Object.keys(names),order=validOrder(value?.order,ids);
  const enabled=order.filter(k=>Array.isArray(value?.enabled)&&value.enabled.includes(k));
  return {order,enabled:enabled.length?enabled:order.slice()};
};
function loadLayout(){
  let data;
  try{data=JSON.parse(localStorage.getItem(moduleKey))}catch{}
  // 0.4 stored a plain list of enabled tabs. Keep their first tab and order.
  if(Array.isArray(data))data={menu:{order:data,enabled:[...data,'home']}};
  return {menu:normalizeLayout(data?.menu,toolsList),home:normalizeLayout(data?.home,widgetNames)};
}
function drawModuleList(){
  const {order,enabled}=layoutData[layoutMode],home=layoutMode==='home';
  for(const el of $('#layoutMode').children)el.setAttribute('aria-pressed',String(el.dataset.layout===layoutMode));
  $('#locationOptions').hidden=!home;
  $('#moduleList').innerHTML=order.map(id=>'<button role="switch" data-module="'+id+'" aria-checked="'+enabled.includes(id)+'" title="拖动排序，也可按 Alt + 方向键">'+
    '<b aria-hidden="true"></b>'+icon(id)+'<span>'+(home?widgetNames:toolsList)[id]+'</span><i></i></button>').join('');
  $('#moduleNote').textContent=home?'拖动区块排序，开关控制显示。':'拖动排序，首个开启的板块优先展开。';
}
function applyModules(next,write=false){
  if(write){
    try{localStorage.setItem(moduleKey,JSON.stringify(next))}
    catch{drawModuleList();$('#moduleNote').textContent='保存失败，已保留原设置';return}
  }
  layoutData=next;
  visibleModules=next.menu.enabled;
  finishPanelMotion();
  nav.style.setProperty('--slots',visibleModules.length);
  for(const id of next.menu.order){
    const tab=nav.querySelector('[data-value="'+id+'"]');
    tab.hidden=!visibleModules.includes(id);
    nav.append(tab);
  }
  drawModuleList();
  if(write){
    if(mode==='open'&&!visibleModules.includes(page))openPage(visibleModules[0]);
    else draw();
    renderHome(true);
  }
}
function rearrange(group,key,target){
  if(!key||!target||key===target)return;
  const model=layoutData[group],order=model.order.slice();
  const i=order.indexOf(key),j=order.indexOf(target);
  if(i<0||j<0)return;
  order.splice(i,1);order.splice(j,0,key);
  applyModules({...layoutData,[group]:{order,enabled:order.filter(k=>model.enabled.includes(k))}},true);
}
function sortable(box,attr,group){
  let down,block=false;
  const row=e=>e.target.closest('[data-'+attr+']');
  const reset=()=>{
    down?.el.classList.remove('lifting');down?.target?.classList.remove('landing');
    if(down?.el)down.el.style.translate='';
    down=null;box.classList.remove('sorting');
  };
  box.addEventListener('pointerdown',e=>{
    const el=row(e);block=false;
    if(!el||e.button!==0||!e.isPrimary)return;
    down={x:e.clientX,y:e.clientY,id:e.pointerId,el,group:group()};
    el.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove',e=>{
    if(!down||e.pointerId!==down.id||!(e.buttons&1))return;
    const x=e.clientX-down.x,y=e.clientY-down.y;
    if(!block&&Math.hypot(x,y)<5)return;
    block=true;
    box.classList.add('sorting');
    const el=down.el;el.classList.add('lifting');el.style.translate=x+'px '+y+'px';
    const hit=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n!==el&&n.hasAttribute('data-'+attr)&&box.contains(n));
    if(hit===down.target)return;
    down.target?.classList.remove('landing');down.target=hit;hit?.classList.add('landing');
  });
  box.addEventListener('pointerup',e=>{
    if(!down||e.pointerId!==down.id)return;
    const {el,target,group}=down;reset();
    if(block)rearrange(group,el.dataset[attr],target?.dataset[attr]);
  });
  box.addEventListener('lostpointercapture',reset);
  box.addEventListener('pointercancel',reset);
  box.addEventListener('click',e=>{if(block&&e.detail){e.preventDefault();e.stopImmediatePropagation()}block=false},true);
  box.addEventListener('keydown',e=>{
    const el=row(e);
    if(!el||!e.altKey||!e.key.startsWith('Arrow'))return;
    e.preventDefault();
    const list=[...box.children],delta=/Left|Up/.test(e.key)?-1:1;
    const key=el.dataset[attr];
    rearrange(group(),key,list[list.indexOf(el)+delta]?.dataset[attr]);
    box.querySelector('[data-'+attr+'="'+key+'"]')?.focus();
  });
}
sortable($('#moduleList'),'module',()=>layoutMode);
$('#layoutMode').onclick=e=>{
  const type=e.target.closest('button')?.dataset.layout;
  if(type){layoutMode=type;drawModuleList();if(type==='home')openPage('home')}
};
$('#moduleList').onclick=e=>{
  const id=e.target.closest('button')?.dataset.module;
  if(!id)return;
  const {order,enabled}=layoutData[layoutMode];
  if(enabled.length===1&&enabled.includes(id)){
    $('#moduleNote').textContent='请至少保留一项。';return;
  }
  const active=order.filter(k=>k===id?!enabled.includes(k):enabled.includes(k));
  applyModules({...layoutData,[layoutMode]:{order,enabled:active}},true);
};
$('#restoreModules').onclick=()=>{
  const order=layoutData[layoutMode].order;
  applyModules({...layoutData,[layoutMode]:{order,enabled:order.slice()}},true);
};
applyModules(loadLayout());
