'use strict';
let deadline=0,codeUrl='',incomingFiles=[],savedFiles=new Set(),stopConfirm=0;
const networkBadge=$('#share header .minor');
networkBadge.outerHTML='<button id="networkBadge" data-do="networkSettings" title="互传设置"></button>';
const qrZoom=document.createElement('button');
qrZoom.id='qrZoom';qrZoom.hidden=true;qrZoom.dataset.do='enlarge';qrZoom.setAttribute('aria-label','收起二维码');
document.body.append(qrZoom);
const fileSize=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
function renderShare(){
  dock.dataset.file=fileMode;
  const {cloud}=sharingSettings;
  $('#networkBadge').innerHTML=icon(cloud?'cloud':'wifi')+(cloud?'自有服务器':'同一 Wi-Fi')+icon('right');
  $('#networkBadge').disabled=['code','busy'].includes(fileMode);
  for(const s of ['pick','check','busy','code'])$('#'+s+'Stage').hidden=fileMode!==s;
  $('#items').innerHTML=picks.map(f=>'<div class="file">'+icon(f.kind==='text'?'copy':'file')+'<span title="'+escapeHtml(f.name)+'">'+escapeHtml(f.name)+'</span><small>'+(f.kind==='text'?'扫码复制':fileSize(f.size))+'</small>'+
    '<button data-do="removeFile" class="icon" aria-label="移除文件" data-value="'+f.id+'">'+icon('close')+'</button></div>').join('');
  $('#checkStage [data-do=make] span').textContent=cloud?'上传并生成码':'生成二维码';
  $('#fileDesc').textContent=picks.length>1?picks.length+' 项 · '+fileSize(picks.reduce((n,f)=>n+f.size,0)):picks[0]?.kind==='text'?'扫码后直接复制文字':picks[0]?.name||'等待手机发送文件';
  $('#scanTitle').textContent=cloud?'扫码访问':'同一 Wi-Fi 扫码';
  indicators();
}
function stageFiles(list){
  picks=list;fileMode=list.length?'check':'pick';openPage('share');
  $('#items').scrollTop=$('#items').scrollHeight;
}
function closeZoom(){qrZoom.hidden=true;qrZoom.replaceChildren()}
function shareAction(action,item){
  switch(action){
    case 'make':
      fileMode='busy';$('#busyStage strong').textContent=sharingSettings.cloud?'正在连接服务器':'正在生成二维码';
      renderShare();nativeSend('share');break;
    case 'finish':
      if(incomingFiles.some(f=>!savedFiles.has(f.id))&&Date.now()>stopConfirm){
        stopConfirm=Date.now()+4500;flash('还有文件未保存，再次点击将结束分享');return true;
      }
      nativeSend('endShare',{clear:true});break;
    case 'resetFile':case 'cancelFile':nativeSend('endShare',{clear:action==='resetFile'});break;
    case 'copyLink':case 'removeFile':case 'saveFile':nativeSend(action,{item});break;
    case 'incoming':$('#incoming').hidden=!$('#incoming').hidden;break;
    case 'enlarge':
      if(!qrZoom.hidden){closeZoom();break}
      if(codeUrl){qrZoom.innerHTML=$('#qrButton').innerHTML+'<span>点击收起</span>';qrZoom.hidden=false}
      break;
    default:return false;
  }
  return true;
}
function renderInboxFiles(){
  $('#receiveCount').hidden=!incomingFiles.length;
  $('#receiveCount').textContent='接收 '+incomingFiles.length;
  $('#receivedFiles').innerHTML=incomingFiles.map(f=>'<div class="file">'+icon('file')+'<span>'+escapeHtml(f.name)+'</span><small>'+fileSize(f.size)+'</small>'+
    '<button data-do="saveFile" class="softKey" data-value="'+f.id+'">'+icon(savedFiles.has(f.id)?'check':'download')+(savedFiles.has(f.id)?'已保存':'保存')+'</button></div>').join('');
}
function updateExpiry(){
  const n=Math.max(0,Math.floor((deadline-Date.now())/1000));
  $('#expiry').textContent=n?clock(n)+' 后失效':'分享已过期';
}
setInterval(()=>{if(fileMode==='code')updateExpiry()},1000);
bridge.addEventListener('message',e=>{
  const m=e.data;
  switch(m.type){
    case 'shared':{
      deadline=Date.now()+m.seconds*1000;codeUrl=m.link;fileMode='code';
      const qr=qrcode(0,'M');qr.addData(codeUrl);qr.make();
      $('#qrButton').innerHTML=qr.createSvgTag({cellSize:4,margin:16,scalable:true});
      $('#qrButton svg').setAttribute('shape-rendering','crispEdges');
      $('#incoming').hidden=true;incomingFiles=[];savedFiles.clear();stopConfirm=0;
      renderInboxFiles();updateExpiry();renderShare();break;
    }
    case 'sending':$('#busyStage strong').textContent='正在上传 '+m.index+' / '+m.total;break;
    case 'inbox':incomingFiles=m.items;renderInboxFiles();flash('已收到手机文件，点击「接收」保存');break;
    case 'savedFile':savedFiles.add(m.id);renderInboxFiles();flash('文件已保存');break;
    case 'network':flash(m.online?'服务器已重新连接':'服务器连接中断，正在重试');break;
    case 'transferError':flash(m.text);picks.length?fileMode='check':fileMode='pick';renderShare();break;
    case 'ended':
      deadline=0;codeUrl='';incomingFiles=[];closeZoom();$('#qrButton').replaceChildren();
      $('#incoming').hidden=true;$('#receivedFiles').replaceChildren();
      picks=m.items;fileMode=picks.length?'check':'pick';renderShare();break;
  }
});
window.addEventListener('keydown',e=>{
  if(!qrZoom.hidden&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeZoom()}
},true);
qrZoom.addEventListener('pointerdown',e=>e.stopPropagation());
document.addEventListener('keydown',e=>{
  if(e.ctrlKey&&!e.altKey&&e.code==='KeyV'&&page==='share'&&mode==='open'&&sizePanel.hidden&&!e.target.closest('input,textarea,[contenteditable]')){
    e.preventDefault();if(!e.repeat)nativeSend('pasteFiles');
  }
});
new MutationObserver(()=>{if(page!=='share'||mode!=='open')closeZoom()}).observe(dock,{attributes:true,attributeFilter:['data-page','data-mode']});
