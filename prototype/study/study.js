'use strict';
const palette=[
  {accent:'#ffac82',bleed:'#ea834f',hue:0},
  {accent:'#8bceff',bleed:'#579ad7',hue:197},
  {accent:'#c1e2a3',bleed:'#96ba74',hue:79}
];
albums.forEach((record,i)=>Object.assign(record,palette[i]));
elapsed=73.65;sessions[0].position=elapsed;
let artIndex=-1;
function updateArtwork(song,n){
  if(artIndex===n)return;
  if(!reduce.matches&&artIndex!==-1){
    $('#art').animate([{scale:.88,opacity:.45},{scale:1.025,offset:.65},{scale:1,opacity:1}],{duration:330,easing:softOut});
    $('.meta').animate([{opacity:0,transform:'translateX(10px)'},{opacity:1,transform:'none'}],{duration:320,easing:softOut});
  }
  artIndex=n;
}
$('#art').title='播放列表';
$('#heart').title='同步歌词';
$('#codeStage [data-do="copyLink"]').hidden=true;
$('#apiKey').disabled=true;$('#endpoint').readOnly=true;
$('#cloudOptions p').textContent='此处展示自有服务器的配置样式。预览使用虚拟地址，不读取密钥。';
$('#localOptions p').textContent='在同一个局域网内扫码收发。预览中只显示文件名和大小。';
$('#pickStage .dropzone small').textContent='也可以粘贴图片或文字';
$('#files').addEventListener('change',()=>nativeDialog=false);
$('#files').addEventListener('cancel',()=>nativeDialog=false);
$('#pickStage [data-do="make"]').insertAdjacentHTML('afterend','<button class="plain try" data-do="demoFile">'+icon('file')+'示例文件</button>');
const bottomActions=document.createElement('div');bottomActions.className='shareBar';
bottomActions.append($('#pickStage [data-do=make]'),$('#pickStage .try'));$('#pickStage').append(bottomActions);
const launchArt=[
  '<rect width="32" height="32" rx="8" fill="#14c86f"/><path fill="white" d="M6 21l1.1-3a7 7 0 0 1-2.5-5.1c0-4 3.9-7.2 8.5-7.2 4.8 0 8.8 3.4 8.6 7.2-5-.8-9 2.6-9 6.5l.1.8c-1.1.1-2.6-.2-3.6-.6Z"/><path fill="white" d="M24.8 24.2l.9 2.5-3.1-1.6-1.6.2c-4 0-7.1-2.6-7.1-5.9 0-3.1 3.1-5.7 7.1-5.7 3.8 0 6.9 2.6 6.9 5.7q0 2.9-3.1 4.8Z"/><g fill="#118949"><circle cx="10" cy="11.4" r="1"/><circle cx="16" cy="11.4" r="1"/><circle cx="18.6" cy="18.4" r=".8"/><circle cx="23.4" cy="18.4" r=".8"/></g>',
  '<rect width="32" height="32" rx="7" fill="#062445"/><text x="5" y="23" fill="#51bafa" font-size="19" font-weight="600" font-family="Segoe UI">Ps</text>',
  '<path fill="#069be5" d="M2 10 6 6l15 11V1l9 4v22l-9 4Z"/><path fill="#0873bf" d="M2 22 21 1l9 4L6 26Z"/><path fill="#40b6f3" d="M21 1l9 4v22l-9 4Z"/>',
  '<rect width="32" height="32" rx="9" fill="#f14244"/><path d="M20 7q-4-2-4 3l2 8c.8 5-6 5-6 1 0-4 9-8 12-3 4 8-10 15-16 7-5-6-1-13 4-14" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round"/>',
  '<rect width="32" height="32" rx="7" fill="#3b4854"/><rect x="5" y="5" width="22" height="5" rx="2" fill="#dae9f4"/><path d="M6 16h3m5 0h3M6 23h3m5 0h3" stroke-width="3" stroke-linecap="round" stroke="white"/><rect x="21" y="14" width="6" height="11" rx="2" fill="#ffb26d"/>'
];
apps.forEach(([name,alias,text,bg],n)=>{
  const id='demo'+n;
  const mark=launchArt[n]||'<rect width="32" height="32" rx="8" fill="'+bg+'"/><text x="16" y="22" fill="#fff" text-anchor="middle" font-size="17" font-family="Segoe UI,Microsoft YaHei" font-weight="600">'+escapeHtml(text)+'</text>';
  knownIcons.set(id,logoURL(mark));iconsRequested.add(id);
});
try{if(!localStorage.getItem('pp.study.pins.v1'))pins=['demo0','demo2','demo3']}catch{pins=['demo0','demo2','demo3']}
deliver('catalog',{apps:stubPrograms});deliver('shortcuts',{keys:stubKeys,conflicts:[]});
deliver('transferSettings',studyNetwork);
const updateStudyNetwork=showNetwork;
showNetwork=()=>{
  updateStudyNetwork();$('#apiKey').placeholder='仅展示样式，无需密钥';$('#endpoint').value='https://share.example.com';
};
function menuMore(on){
  $('#moreMenu').hidden=!on;
  $('#moreDemo').setAttribute('aria-expanded',String(on));
}
for(const [i,button] of $$('#moreMenu button').entries())button.insertAdjacentHTML('beforeend','<span>'+['全屏模拟','切换壁纸','交互动效'][i]+'</span>');
for(const button of $$('#triggers button'))if(!button.title)button.title=button.textContent.trim();
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#moreMenu,#moreDemo'))menuMore(false);
},true);
window.addEventListener('contextmenu',e=>{
  if(!dock.contains(e.target)||e.target.closest('input'))return;
  e.preventDefault();openSizes();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('#moreMenu').hidden){e.preventDefault();e.stopImmediatePropagation();menuMore(false);return}
  if(!sizePanel.hidden||e.isComposing||e.repeat)return;
  if(!e.altKey&&!e.ctrlKey)return;
  const code=e.keyCode+256*(Number(e.altKey)+Number(e.ctrlKey)*2+Number(e.shiftKey)*4);
  const target=Object.keys(stubKeys).find(k=>stubKeys[k]===code);
  if(!target||target!=='search'&&e.target.closest('input:not([type=range])'))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(target==='search')toggleSearch();
  else if(target==='screenshot')nativeSend('screenshot');
  else if(target==='settings')openSizes();
  else if(target.startsWith('slot'))launchProgram(pins[Number(target.slice(-1))-1]);
  else openPage(target,{select:true});
},true);
// A real F11 or video fullscreen also works in the offline preview.
let browserFull=false;
const fullDisplay=matchMedia('(display-mode: fullscreen)');
function followWindow(){
  const now=!!document.fullscreenElement||fullDisplay.matches;
  if(browserFull===now)return;
  browserFull=now;setFullscreen(now);
}
document.addEventListener('fullscreenchange',followWindow);
fullDisplay.addEventListener('change',followWindow);
window.addEventListener('load',followWindow);
function studyAction(action,val){
  if(action==='mailDemo'){sampleArrival();return true}
  if(['mailRemove','mailAdd','mailConfig'].includes(action)){flash('样稿使用模拟账号，真实邮箱请在桌面版管理');return true}
  if(action==='moreDemo'){menuMore($('#moreMenu').hidden);return true}
  if(['wall','motion','max','hide'].includes(action))menuMore(false);
  if(action==='max'){setFullscreen(!maxed);return true}
  if(action==='idle'&&maxed)setFullscreen(false);
  if(action==='songDemo'){
    if(maxed){maxed=false;body.classList.remove('fullscreen')}
    if(!playing)togglePlaying(true);
    if(page==='music'&&mode==='open')rest(false);else openPage('music');return true;
  }
  if(action==='networkSettings'&&['code','busy'].includes(fileMode))return true;
  if(action==='viewNotice'||action==='go')closeSchedule();
  if(action==='savePreset'||action==='resetSize')return false;
  return false;
}
if(matchMedia('(prefers-reduced-motion:reduce)').matches){
  reduce.matches=true;body.classList.add('reduced');trigger('motion').setAttribute('aria-pressed','false');
}
