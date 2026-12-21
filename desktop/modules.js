'use strict';
const moduleKey=sizeStorage.replace('.sizes.','.modules.');
const modulePanel=document.createElement('section');
modulePanel.id='modulePanel';modulePanel.hidden=true;
modulePanel.innerHTML='<div id="moduleList"></div><div class="moduleFoot"><span id="moduleNote" role="status"></span><button id="restoreModules">全部显示</button></div>';
sizePanel.append(modulePanel);
function applyModules(keys,write=false){
  const list=Object.keys(toolsList);
  let enabled=list.filter(id=>keys?.includes(id));
  if(!enabled.length)enabled=list;
  if(write){
    try{localStorage.setItem(moduleKey,JSON.stringify(enabled))}
    catch{$('#moduleNote').textContent='保存失败，已保留原设置';return}
  }
  visibleModules=enabled;
  finishPanelMotion();
  nav.style.setProperty('--slots',enabled.length);
  for(const tab of nav.children)tab.hidden=!enabled.includes(tab.dataset.value);
  $('#moduleList').innerHTML=list.map(id=>'<button role="switch" data-module="'+id+'" aria-checked="'+enabled.includes(id)+'">'+icon(id)+'<span>'+toolsList[id]+'</span><i></i></button>').join('');
  $('#moduleNote').textContent='仅调整菜单显示，隐藏不会删除数据。';
  if(write&&mode==='open'&&!enabled.includes(page))openPage(enabled[0]);
  else if(write)draw();
}
$('#moduleList').onclick=e=>{
  const id=e.target.closest('button')?.dataset.module;
  if(!id)return;
  if(visibleModules.length===1&&visibleModules.includes(id)){
    $('#moduleNote').textContent='请至少保留一个板块。';return;
  }
  applyModules(visibleModules.includes(id)?visibleModules.filter(x=>x!==id):[...visibleModules,id],true);
};
$('#restoreModules').onclick=()=>applyModules(Object.keys(toolsList),true);
let priorModules;
try{priorModules=JSON.parse(localStorage.getItem(moduleKey))}catch{}
applyModules(Array.isArray(priorModules)?priorModules:null);
