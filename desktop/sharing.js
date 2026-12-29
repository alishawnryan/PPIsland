'use strict';
let deadline=0,codeUrl='',incomingFiles=[],savedFiles=new Set(),stopConfirm=0;
const networkBadge=$('#share header .minor');
networkBadge.outerHTML='<button id="snipButton" data-do="screenshot" title="框选截图" aria-label="框选截图">'+icon('screenshot')+'</button>'+
  '<button id="shotSwitch" data-do="shots" aria-label="最近截图" title="切换最近截图与文件列表" hidden>'+icon('album')+'</button>'+
  '<button id="networkBadge" data-do="networkSettings" title="互传设置"></button>';
const qrZoom=document.createElement('button');
qrZoom.id='qrZoom';qrZoom.hidden=true;qrZoom.dataset.do='enlarge';qrZoom.setAttribute('aria-label','收起二维码');
document.body.append(qrZoom);
const fileSize=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';

let screenshots=[],showShots=false,deleteUntil=0,deleting='',pressPicture=null;
const thumbnails=new Map();
const shotStrip=$('#shotStrip');
function thumbButton(f,label){
  const image=thumbnails.get(f.id);
  const body=image?'<img alt="" draggable="false" src="'+image+'">':icon('file');
  return '<button data-picture="'+escapeHtml(f.id)+'" aria-label="'+escapeHtml(label)+'" title="'+escapeHtml(f.name)+' · 单击放大，拖出使用">'+body+'</button>';
}
function drawGallery(){
  const active=showShots&&screenshots.length>0;
  $('#shotStage').hidden=!active;
  $('#shotSwitch').hidden=!screenshots.length;
  $('#shotSwitch').setAttribute('aria-pressed',String(!!active));
  for(const s of ['pick','check','busy','code'])$('#'+s+'Stage').hidden=active||fileMode!==s;
  if(!active)return;
  const pick=fileMode==='pick',locked=['busy','code'].includes(fileMode);
  $('#shotStage [data-do=make]').hidden=!pick;
  $('#shotStage [data-do=pick]').hidden=locked;
  $('#backToShare').hidden=pick;
  $('#backToShare').textContent=locked?'返回分享':'待分享 · '+picks.length;
  const scroll=shotStrip.scrollLeft;
  shotStrip.innerHTML=screenshots.map(f=>{
    const value=escapeHtml(f.id),queued=picks.some(p=>p.id===f.id||p.name===f.name);
    const time=f.name.match(/-(\d{2})(\d{2})(\d{2})-/);
    return '<div class="shot">'+thumbButton(f,'放大截图')+
      '<time>'+(time?time.slice(1).join(':'):'截图')+'</time>'+
      (queued?'<span class="shotQueued">'+icon('check')+'</span>':
      '<button class="shotDelete" data-do="deleteScreenshot" data-value="'+value+'" aria-label="删除本地截图" title="删除本地截图">'+icon('close')+'</button>'+
      (locked?'':'<button class="shotAdd" data-do="addScreenshot" data-value="'+value+'" aria-label="加入分享" title="加入待分享列表">'+icon('plus')+'</button>'))+
      '</div>';
  }).join('');
  shotStrip.scrollLeft=scroll;
}
let pictureExpiry,pictureVisible='';
function updatePictureVisibility(){
  const preview=mode==='compact'&&visibleModules[0]==='share'&&!!screenshots.length&&!picks.length;
  if(page==='share'&&mode==='open'||preview){
    clearTimeout(pictureExpiry);pictureExpiry=0;
    const kind=preview?'preview':'gallery';
    if(pictureVisible===kind)return;
    pictureVisible=kind;
    if(preview){
      for(const id of thumbnails.keys())if(id!==screenshots[0].id)thumbnails.delete(id);
      shotStrip.replaceChildren();
    }else drawGallery();
    nativeSend('pictureVisibility',{active:true,preview});
    return;
  }
  if(pictureVisible&&!pictureExpiry)pictureExpiry=setTimeout(()=>{
    pictureExpiry=0;pictureVisible='';nativeSend('pictureVisibility',{active:false});thumbnails.clear();
    renderShare();shotStrip.replaceChildren();
  },20000);
}
new MutationObserver(updatePictureVisibility).observe(dock,{attributes:true,attributeFilter:['data-page','data-mode']});
function pictureReady(m){
  if(!m.src?.startsWith('data:image/png;base64,')||![...picks,...screenshots].some(f=>f.id===m.id))return;
  thumbnails.set(m.id,m.src);
  for(const el of document.querySelectorAll('[data-picture]')){
    if(el.dataset.picture!==m.id)continue;
    const img=new Image();img.alt='';img.draggable=false;img.src=m.src;el.replaceChildren(img);
  }
  for(const f of picks){
    if(f.id!==m.id)continue;
    const row=[...$('#items').children].find(x=>x.querySelector('[data-do=removeFile]').dataset.value===m.id);
    if(row?.firstElementChild?.tagName.toLowerCase()==='svg')row.firstElementChild.outerHTML=thumbButton(f,'放大图片');
  }
}
shotStrip.addEventListener('wheel',e=>{
  if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&shotStrip.scrollWidth>shotStrip.clientWidth){
    e.preventDefault();shotStrip.scrollLeft+=e.deltaY;
  }
},{passive:false});
const fileBody=$('#fileBody');
fileBody.addEventListener('dragstart',e=>e.preventDefault());
fileBody.addEventListener('pointerdown',e=>{
  const el=e.target.closest('[data-picture]');
  if(!el||e.button!==0||!e.isPrimary)return;
  el.setPointerCapture(e.pointerId);
  pressPicture={id:e.pointerId,el,x:e.clientX,y:e.clientY};
});
fileBody.addEventListener('pointermove',e=>{
  const p=pressPicture;
  if(!p||p.id!==e.pointerId||!(e.buttons&1)||Math.hypot(e.clientX-p.x,e.clientY-p.y)<5)return;
  pressPicture=null;nativeDialog=true;pausedHover();
  nativeSend('dragPicture',{item:p.el.dataset.picture});
});
function openPicture(el){
  nativeDialog=true;pausedHover();nativeSend('viewPicture',{item:el.dataset.picture});
}
fileBody.addEventListener('pointerup',e=>{
  const p=pressPicture;pressPicture=null;
  if(p&&p.id===e.pointerId&&e.button===0&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<5)openPicture(p.el);
});
fileBody.addEventListener('lostpointercapture',()=>pressPicture=null);
fileBody.addEventListener('click',e=>{
  const el=e.target.closest('[data-picture]');
  if(el&&!e.detail)openPicture(el);
});
function renderShare(){
  dock.dataset.file=fileMode;
  const {cloud}=sharingSettings;
  $('#networkBadge').innerHTML=icon(cloud?'cloud':'wifi')+(cloud?'自有服务器':'同一 Wi-Fi')+icon('right');
  $('#networkBadge').setAttribute('aria-label',cloud?'自有服务器':'同一 Wi-Fi');
  $('#networkBadge').disabled=['code','busy'].includes(fileMode);
  for(const id of thumbnails.keys())if(![...picks,...screenshots].some(f=>f.id===id))thumbnails.delete(id);
  drawGallery();
  $('#items').innerHTML=picks.map(f=>'<div class="file">'+(thumbnails.has(f.id)?thumbButton(f,'放大图片'):icon(f.kind==='text'?'copy':'file'))+'<span title="'+escapeHtml(f.name)+'">'+escapeHtml(f.name)+'</span><small>'+(f.kind==='text'?'扫码复制':fileSize(f.size))+'</small>'+
    '<button data-do="removeFile" class="icon" aria-label="移除文件" data-value="'+f.id+'">'+icon('close')+'</button></div>').join('');
  $('#checkStage [data-do=make] span').textContent=cloud?'上传并生成码':'生成二维码';
  $('#fileDesc').textContent=picks.length>1?picks.length+' 项 · '+fileSize(picks.reduce((n,f)=>n+f.size,0)):picks[0]?.kind==='text'?'扫码后直接复制文字':picks[0]?.name||'等待手机发送文件';
  $('#scanTitle').textContent=cloud?'扫码访问':'同一 Wi-Fi 扫码';
  indicators();
}
function stageFiles(list){
  picks=list;showShots=!list.length&&!!screenshots.length;fileMode=list.length?'check':'pick';openPage('share');
  $('#items').scrollTop=$('#items').scrollHeight;
}
function closeZoom(){
  if(!qrZoom.hidden){qrZoom.hidden=true;qrZoom.replaceChildren()}
  delete qrZoom.dataset.owner;
}
function shareAction(action,item){
  switch(action){
    case 'screenshot':nativeDialog=true;pausedHover();nativeSend('screenshot');break;
    case 'shots':showShots=!showShots;drawGallery();break;
    case 'pictureFolder':case 'addScreenshot':nativeSend(action,{item});break;
    case 'deleteScreenshot':
      if(deleting===item&&Date.now()<deleteUntil){
        deleting='';nativeSend(action,{item});
      }else{
        deleting=item;deleteUntil=Date.now()+3500;flash('再次点击 × 删除本地截图');
      }
      break;
    case 'make':
      showShots=false;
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
    case 'picture':pictureReady(m);break;
    case 'screenshots':{
      const first=m.items[0]?.id!==screenshots[0]?.id;
      screenshots=m.items;
      if(!screenshots.length)showShots=false;
      else if(fileMode==='pick'||m.added&&fileMode==='check')showShots=true;
      renderShare();
      updatePictureVisibility();
      if(first)shotStrip.scrollLeft=0;
      if(m.added&&!maxed)flash(['code','busy'].includes(fileMode)?'已存入最近截图，当前分享保持不变':'已复制截图并存入互传');
      break;
    }
    case 'pictureDone':
      nativeDialog=false;pressPicture=null;
      if(m.action==='dragPicture'&&!dock.matches(':hover'))leaveIsland();
      break;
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
      picks=m.items;showShots=!!screenshots.length&&!picks.length;fileMode=picks.length?'check':'pick';renderShare();break;
  }
});
window.addEventListener('keydown',e=>{
  if(!qrZoom.hidden&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeZoom()}
},true);
qrZoom.addEventListener('pointerdown',e=>e.stopPropagation());
document.addEventListener('keydown',e=>{
  if(e.ctrlKey&&!e.altKey&&e.code==='KeyV'&&mode==='open'&&sizePanel.hidden&&qrZoom.hidden&&!recording&&!nativeDialog&&!e.target.closest('input,textarea,[contenteditable]')){
    e.preventDefault();if(!e.repeat)nativeSend('pasteFiles');
  }
});
new MutationObserver(()=>{
  if(page!==(qrZoom.dataset.owner||'share')||mode!=='open')closeZoom();
}).observe(dock,{attributes:true,attributeFilter:['data-page','data-mode']});
