let fileMode='pick',picks=[],sendTimer,dragTimer;
const dropSample=()=>[{name:'湖畔日落.jpg',summary:'示例图片 · 2.4 MB'}];
function renderFiles(){
  if(desktop)return renderShare();
  dock.dataset.file=fileMode;
  dock.style.setProperty('--fileRows',Math.min(3,Math.max(1,picks.length)));
  for(const s of ['pick','check','busy','code'])$('#'+s+'Stage').hidden=fileMode!==s;
  $('#items').innerHTML=picks.map(f=>`<div class="file">${icon('file')}<span>${escapeHtml(f.name)}</span><small>${escapeHtml(f.summary)}</small></div>`).join('');
  $('#fileDesc').textContent=picks.length>1?picks.length+' 个项目':picks[0]?.name||'';
  indicators();
}
function receive(pending){
  if(!pending.length)return;
  if(['code','busy'].includes(fileMode)){
    openPage('share');flash('请先结束当前互传演示');return;
  }
  picks.push(...pending);fileMode='check';openPage('share');
}
function fileMeta(files){
  return Array.from(files,f=>({name:f.name,summary:f.size>1048576?(f.size/1048576).toFixed(1)+' MB':Math.ceil(f.size/1024)+' KB'}))
}
function byTransfer(data){
  if(!data)return [];
  if(data.files?.length)return fileMeta(data.files);
  const text=data.getData('text/plain').trim();
  return text?[{name:'文字片段',summary:[...text].length+' 个字符'}]:[];
}
function generate(){
  if(!picks.length)return;
  fileMode='busy';renderFiles();
  clearTimeout(sendTimer);
  sendTimer=setTimeout(()=>{
    fileMode='code';renderFiles();
    if(page==='share'&&mode==='open')draw();else flash('演示码已就绪，点击互传查看');
  },1250);
}
function clearFile(next='pick'){
  clearTimeout(sendTimer);
  if(next==='pick')picks=[];
  fileMode=next;renderFiles();draw();
}
$('#files').addEventListener('change',e=>{receive(fileMeta(e.target.files));e.target.value=''});
document.addEventListener('paste',e=>{
  if(page!=='share'||mode!=='open'||e.target.matches('input'))return;
  e.preventDefault();if(desktop){nativeSend('pasteFiles');return}receive(byTransfer(e.clipboardData));
});
const sampleButton=trigger('fileDemo');
let press=null,floating=null,swallowClick=false;
sampleButton.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return;
  press={x:e.clientX,y:e.clientY,id:e.pointerId};
  sampleButton.setPointerCapture(e.pointerId);
});
sampleButton.addEventListener('pointermove',e=>{
  if(!press||e.pointerId!==press.id)return;
  if(!floating&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<6)return;
  if(!floating){
    floating=document.createElement('span');floating.className='floatingFile';
    floating.innerHTML=icon('image')+'湖畔日落.jpg';
    document.body.append(floating);
  }
  const near=hitIsland(e);
  floating.style.translate=(e.clientX+10)+'px '+(e.clientY-20)+'px';
  floating.classList.toggle('near',near);
  if(near!==drag){pausedHover();drag=near;draw()}
});
function releaseSample(e){
  if(!press)return;
  const accepted=e?.type==='pointerup'&&floating&&hitIsland(e);
  press=null;
  if(!floating)return;
  floating.remove();floating=null;
  swallowClick=true;setTimeout(()=>{swallowClick=false},0);
  endDrag();
  if(accepted)receive(dropSample());
}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])sampleButton.addEventListener(ev,releaseSample);
sampleButton.addEventListener('click',e=>{if(swallowClick){e.preventDefault();e.stopPropagation()}});
window.addEventListener('blur',releaseSample);
function endDrag(){
  clearTimeout(dragTimer);
  if(drag){drag=false;draw()}
}
function hitIsland(e){
  const rect=dock.getBoundingClientRect();
  return e.clientY>=0&&e.clientY<=Math.max(106,rect.bottom+16)&&Math.abs(e.clientX-window.innerWidth/2)<=Math.max(175,rect.width/2+12);
}
document.addEventListener('dragover',e=>{
  if(desktop)return;
  if(e.target.matches('input[type=search],#taskText')&&!e.dataTransfer.files?.length&&!e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  const near=hitIsland(e);
  e.dataTransfer.dropEffect=near?'copy':'none';
  if(!near){endDrag();return}
  if(!drag){pausedHover();drag=true;draw()}
  clearTimeout(dragTimer);dragTimer=setTimeout(endDrag,550);
});
document.addEventListener('drop',e=>{
  if(desktop)return;
  if(e.target.matches('input[type=search],#taskText')&&!e.dataTransfer.files?.length)return;
  e.preventDefault();
  const onIsland=hitIsland(e),data=onIsland?byTransfer(e.dataTransfer):[];
  endDrag();
  if(onIsland){if(data.length)receive(data);else flash('请拖入文件、图片或文字')}
});
document.addEventListener('dragend',endDrag);
