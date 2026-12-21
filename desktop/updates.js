'use strict';
$('.sizeNote').prepend(readout);
const updatePanel=document.createElement('section');
updatePanel.id='updatePanel';updatePanel.hidden=true;
updatePanel.innerHTML='<div class="updateHead"><div class="updateMark">'+icon('refresh')+'</div><div><strong>PP 灵动岛</strong>'+
  '<span id="updateCurrent">正在读取版本…</span></div><button id="updateSite">GitHub '+icon('right')+'</button></div>'+
  '<div id="updateState" role="status"><b id="updateLine"></b><p id="updateText" class="scroller"></p>'+
  '<progress id="updateMeter" max="100" value="0" hidden></progress></div>'+
  '<div class="updateFoot"><button id="updateCancel" hidden>取消</button><button id="updatePrimary" class="pillAction">检查更新</button></div>';
sizePanel.append(updatePanel);
const updatePrimary=$('#updatePrimary'),updateCancel=$('#updateCancel'),updateMeter=$('#updateMeter');
const updateActions={idle:'updateCheck',latest:'updateCheck',available:'updateDownload',ready:'updateInstall',error:'updateCheck'};
let updatePhase='idle';
function showUpdate(data){
  const {state,current,version,length,percent,message,notes}=data;
  updatePhase=state;
  const downloading=state==='downloading',latest=state==='latest';
  updatePanel.dataset.state=state;
  $('#updateCurrent').textContent='当前版本 '+current+'   ·   Windows x64';
  const size=length?'  ·  '+(length/1048576).toFixed(1)+' MB':'';
  const label={
    idle:'检查新版本',checking:'正在检查 GitHub Releases…',latest:'已是最新版本',error:'暂时无法更新',
    available:'发现新版本 '+version+size,downloading:'正在下载 '+version+'  ·  '+percent+'%',
    ready:'版本 '+version+' 已通过校验',installing:'正在启动安装器…'
  };
  const detail={
    idle:'手动检查正式版。更新时会保留邮箱、待办、快捷键和个人设置。',
    latest:'当前已使用最新正式版。',checking:'仅获取公开的版本信息。',available:notes||'下载后将校验更新签名和安装包。',
    downloading:'下载完成后，请确认是否退出并安装。',ready:'请先结束文件互传并保存正在编辑的内容。安装后将自动重新打开灵动岛。',
    installing:'如 Windows 显示确认窗口，请按提示继续。'
  };
  $('#updateLine').textContent=label[state]||'检查更新';
  $('#updateText').textContent=message||detail[state]||'请稍后重试。';
  updateMeter.hidden=!(downloading||state==='checking');
  if(downloading)updateMeter.value=percent;else updateMeter.removeAttribute('value');
  updateCancel.hidden=!(downloading||state==='checking');
  updatePrimary.textContent=({latest:'重新检查',error:'重试',available:'下载更新',ready:'退出并安装',checking:'检查中…',downloading:'下载中…',installing:'安装中…'})[state]||'检查更新';
  updatePrimary.disabled=!updateActions[state];
}
updatePrimary.onclick=()=>{
  const action=updateActions[updatePhase];
  if(!action||updatePrimary.disabled)return;
  updatePrimary.disabled=true;
  nativeSend(action);
};
updateCancel.onclick=()=>nativeSend('updateCancel');
$('#updateSite').onclick=()=>nativeSend('updateWebsite');
bridge.addEventListener('message',e=>{if(e.data?.type==='updateState')showUpdate(e.data)});
