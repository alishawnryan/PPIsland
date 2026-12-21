'use strict';
// Only the rasterized local copy is persisted. Paths and image metadata never
// go through the WebView bridge or the file transfer service.
const wallName=themeKey+'.wallpaper',wall=document.createElement('img');
wall.id='userBackdrop';wall.hidden=true;wall.alt='';wall.draggable=false;area.prepend(wall);
themePanel.insertAdjacentHTML('beforeend',
  '<section id="wallEditor"><header><strong>自定义背景</strong><button id="clearWall" hidden>移除</button><button id="pickWall">'+icon('plus')+'添加图片</button></header>'+
  '<input type="file" hidden id="wallFile" accept="image/jpeg,image/png,image/webp,image/bmp">'+
  '<div id="wallOptions" hidden><div id="wallSample" title="按住拖动可调整图片位置"><img draggable="false" alt="背景预览"></div><div>'+
  '<label>尺寸<input type="range" id="wallScale" min="40" max="250" step="1"><output></output></label>'+
  '<label>亮度<input type="range" id="wallLight" min="10" max="100" step="1"><output></output></label>'+
  '<div class="wallButtons"><button id="wallFit">完整显示</button><button id="wallReset">重置位置</button></div></div></div>'+
  '<small id="wallNote" role="status">图片仅保存在本机</small></section>');
const wallFile=$('#wallFile'),sample=$('#wallSample');
const initialWall=()=>({scale:100,light:46,x:50,y:50,contain:false});
let wallModel=initialWall(),wallRevision=0;
function wallStore(op,url){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open(wallName,1);
    open.onupgradeneeded=()=>open.result.createObjectStore('picture');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('picture',op==='get'?'readonly':'readwrite'),store=tx.objectStore('picture');
      const action=op==='put'?store.put(url,'image'):store[op]('image');
      tx.oncomplete=()=>{db.close();resolve(action.result)};
      tx.onabort=()=>{db.close();reject(tx.error)};
    };
  });
}
function paintWall(save=false){
  const opt=wallModel;
  const has=wall.hasAttribute('src');
  wall.hidden=$('#wallOptions').hidden=$('#clearWall').hidden=!has;
  $('#pickWall').innerHTML=icon('plus')+(has?'更换图片':'添加图片');
  for(const pic of [sample.firstElementChild,wall]){
    pic.style.objectFit=opt.contain?'contain':'cover';
    pic.style.objectPosition=opt.x+'% '+opt.y+'%';
    pic.style.transformOrigin=opt.x+'% '+opt.y+'%';
    pic.style.transform='scale('+opt.scale/100+')';
    pic.style.opacity=String(opt.light/100);
  }
  for(const key of ['scale','light']){
    const slider=key==='scale'?$('#wallScale'):$('#wallLight');
    slider.value=opt[key];slider.nextElementSibling.textContent=opt[key]+'%';
  }
  $('#wallFit').textContent=opt.contain?'铺满背景':'完整显示';
  if(save)try{localStorage.setItem(wallName,JSON.stringify(opt))}catch{$('#wallNote').textContent='本次位置未能保存'}
}
function setWall(url){
  for(const img of [wall,sample.firstElementChild]){
    if(url)img.src=url;else img.removeAttribute('src');
  }
  paintWall();
  $('#wallNote').textContent=url?'拖动左侧预览调整位置，修改自动保存':'图片仅保存在本机';
}
wallStore('get').then(url=>{
  if(wallRevision||!url||!url.startsWith('data:image/jpeg;base64,'))return;
  try{
    const saved=JSON.parse(localStorage.getItem(wallName));
    if(saved&&saved.scale>=40&&saved.scale<=250&&saved.light>=10&&saved.light<=100&&
      saved.x>=0&&saved.x<=100&&saved.y>=0&&saved.y<=100)wallModel=saved;
  }catch{}
  setWall(url);
}).catch(()=>{});
$('#pickWall').onclick=()=>{nativeDialog=true;wallFile.value='';wallFile.click()};
wallFile.oncancel=()=>nativeDialog=false;
wallFile.onchange=async()=>{
  nativeDialog=false;
  const f=wallFile.files[0];if(!f)return;
  const rev=++wallRevision;
  let bitmap;
  try{
    if(f.size>24*1024*1024||!/^image\/(jpeg|png|bmp|webp)$/.test(f.type))throw Error();
    bitmap=await createImageBitmap(f);
    const scale=Math.min(1,1720/bitmap.width,1000/bitmap.height);
    const c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));
    const g=c.getContext('2d',{alpha:false});
    g.fillStyle='#090a0d';g.fillRect(0,0,c.width,c.height);g.drawImage(bitmap,0,0,c.width,c.height);
    bitmap.close();bitmap=null;
    const data=c.toDataURL('image/jpeg',.88);
    c.width=c.height=0;
    if(rev!==wallRevision)return;
    await wallStore('put',data);
    if(rev!==wallRevision)return;
    wallModel=initialWall();setWall(data);paintWall(true);
  }catch{$('#wallNote').textContent='无法保存，请选择 24 MB 内的 JPG、PNG、WebP 或 BMP 图片'}
  finally{bitmap?.close();wallFile.value=''}
};
$('#clearWall').onclick=async()=>{
  ++wallRevision;
  try{await wallStore('delete');setWall(null);localStorage.removeItem(wallName)}
  catch{$('#wallNote').textContent='移除失败，请重试'}
};
$('#wallScale').oninput=e=>{wallModel.scale=e.target.valueAsNumber;paintWall(true)};
$('#wallLight').oninput=e=>{wallModel.light=e.target.valueAsNumber;paintWall(true)};
$('#wallFit').onclick=()=>{wallModel.contain=!wallModel.contain;wallModel.scale=100;paintWall(true)};
$('#wallReset').onclick=()=>{wallModel=initialWall();paintWall(true)};
let wallDrag;
sample.onpointerdown=e=>{
  if(e.button!==0)return;
  sample.setPointerCapture(e.pointerId);
  wallDrag={left:e.clientX,top:e.clientY,...wallModel};
};
sample.onpointermove=e=>{
  if(!wallDrag)return;
  wallModel.x=clamp(wallDrag.x-(e.clientX-wallDrag.left)*100/sample.clientWidth,0,100);
  wallModel.y=clamp(wallDrag.y-(e.clientY-wallDrag.top)*100/sample.clientHeight,0,100);
  paintWall();
};
sample.onlostpointercapture=()=>{wallDrag=null;paintWall(true)};
