'use strict';
(()=>{
  const sendTheme=()=>nativeSend('pluginTheme',{liquid:body.dataset.skin==='liquid'});
  new MutationObserver(sendTheme).observe(body,{attributes:true,attributeFilter:['data-skin']});
  sendTheme();
  const browse=()=>nativeSend('storeOpen',{previous:ppPrevious});
  $('#hubBrowse').onclick=browse;
  const titles={home:'时间、天气和区块',music:'歌词来源与校准',mail:'邮箱管理',todo:'事项与提醒',search:'固定程序与快捷键',auth:'管理密钥',share:'网络和服务器',memory:'记录与收藏',translate:'语言与翻译服务'};
  const entries=document.createElement('div');entries.id='ppEntries';
  const box=document.createElement('div');box.id='ppStore';
  const launch=document.createElement('button');launch.innerHTML=icon('pluginHub')+'<strong>插件广场</strong><small>已启用 '+ppProfile.active.length+' 个</small>'+icon('right');launch.onclick=browse;
  box.append(launch,entries);modulePanel.prepend(box);
  function go(id){
    if(id==='home'){$('#layoutMode [data-layout=home]').click();return}
    if(id==='share'){settingsPage('network');return}
    if(id==='search'){settingsPage('keys');return}
    closeSizes();openPage(id,{select:true});
    if(id==='mail')mailAction('mailConfig');
    if(id==='translate'&&$('#trSettings').hidden)$('#trService').click();
    if(id==='music')$('#music .controls [data-do=sources]')?.click();
    if(id==='auth')$('#authSaved').click();
    if(id==='memory')$('#memExpand').click();
    if(id==='todo')$('#taskText').focus({preventScroll:true});
    const custom=ppCustom.get(id);if(custom?.definition.settings)custom.definition.settings(custom.panel);
  }
  for(const id of layoutData.menu.order.filter(ppHas)){
    const chip=document.createElement('button');chip.dataset.pluginConfig=id;
    chip.title=titles[id]||toolsList[id];chip.setAttribute('aria-label',toolsList[id]+' · '+chip.title);
    chip.innerHTML=icon(id);chip.append(document.createTextNode(toolsList[id]));chip.onclick=()=>go(id);entries.append(chip);
  }
  if(!ppHas('home'))for(const button of $$('#layoutMode button:not([data-layout=menu])'))button.hidden=true;
  if(!ppHas('share')){
    $('#sizeTitle [data-value=network]').hidden=true;
    if(ppHas('memory'))$('#memPaste').textContent='粘贴到记忆';
  }
  if(!ppHas('search'))$('#bindingPanel [data-do=defaultKey]').hidden=true;
  if(!ppHas('mail')&&ppHas('auth'))$('#authMail').hidden=true;
  if(!ppProfile.active.length){
    for(const el of [$('#layoutMode'),$('#moduleList'),$('.moduleFoot'),entries])el.hidden=true;
    const note=document.createElement('p');note.textContent='当前仅运行灵动岛核心。在插件广场安装后，这里会显示对应的设置。';box.append(note);
  }else entries.insertAdjacentHTML('beforebegin','<div class="ppLabel">插件设置</div>');
  for(const {definition,panel} of ppCustom.values()){
    try{definition.mount(panel)}catch{panel.textContent='插件无法初始化，请在插件广场检查更新。'}
  }
  if(ppProfile.first||ppProfile.problem)setTimeout(browse,170);
})();
