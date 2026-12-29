'use strict';
let fallbackKey=false,recording='',bindings={},occupied=[],sharingSettings={cloud:false,url:'',configured:false,network:'',nets:[]};
const keyLabels={search:'快捷启动',screenshot:'框选截图',music:'音乐',todo:'待办',share:'文件互传',settings:'设置'};
if(Object.hasOwn(toolsList,'translate'))keyLabels.translate='翻译';
const settingsTabs=[['appearance','sliders','外观'],['display','monitor','通用'],['modules','modules','板块'],['themes','palette','主题'],['keys','keys','快捷键'],['network','share','互传'],['updates','refresh','更新']];
$('#sizeTitle').outerHTML='<div id="sizeTitle" role="group" aria-label="设置">'+settingsTabs.map(([key,glyph,label])=>
  '<button data-do="settingsPage" data-value="'+key+'">'+icon(glyph)+label+'</button>').join('')+'</div>';
$('#sizePanel [data-do=cancelSize]').setAttribute('aria-label','关闭设置');
sizePanel.insertAdjacentHTML('beforeend',
  '<section id="bindingPanel" hidden><div class="hintLine">点击右侧组合键，然后按下新按键<button data-do="defaultKey">恢复 Alt + 空格</button></div>'+
  '<div id="bindings" class="scroller"></div><div class="optionNote" id="bindingNote" role="status"></div></section>'+
  '<section id="networkPanel" hidden><div class="modeSelect"><button data-do="networkType" data-value="local">'+icon('wifi')+'同一 Wi-Fi</button>'+
  '<button data-do="networkType" data-value="cloud">'+icon('cloud')+'自有服务器</button></div>'+
  '<div id="localOptions"><p>仅在分享时开放本机端口。请使用可信网络，并允许专用网络访问。</p>'+
  '<div id="addresses" class="scroller"></div></div>'+
  '<div id="cloudOptions" hidden><p>文件暂存 15 分钟。密钥使用当前 Windows 账户加密保存在本机。</p>'+
  '<label>服务地址<input type="url" id="endpoint" maxlength="260" autocomplete="off" spellcheck="false" placeholder="https://share.example.com"></label>'+
  '<label>上传密钥<input type="password" id="apiKey" maxlength="256" autocomplete="off" placeholder="至少 32 位"></label></div>'+
  '<div class="optionFoot"><button class="plain" data-do="forgetServer">清除服务器配置</button><button class="pillAction" data-do="saveNetwork">保存设置</button></div>'+
  '<div class="optionNote" id="networkNote" role="status"></div></section>');
function settingsPage(key){
  stopRecording();sizePanel.dataset.section=key;
  for(const tab of $('#sizeTitle').children)tab.setAttribute('aria-pressed',String(tab.dataset.value===key));
  for(const el of [readout,$('#presets'),$('#sizeForm'),$('.sizeNote')])el.hidden=key!=='appearance';
  $('#shapePicker').hidden=key!=='appearance';
  $('#scopePicker').hidden=key!=='appearance'||sizeShape()!=='open';
  if(!sizePanel.hidden){
    applyDimensions(draft);
    if(key!=='appearance'&&mode!=='open')openPage(visibleModules[0]);
  }
  updatePanel.hidden=key!=='updates';
  if(key==='updates')nativeSend('updateStatus');
  modulePanel.hidden=key!=='modules';
  if(key==='modules'&&layoutMode==='home'&&!sizePanel.hidden)openPage('home');
  displayPanel.hidden=key!=='display';
  if(key==='display'){
    startupSwitch.disabled=true;
    nativeSend('startupStatus');nativeSend('displayConfig');
  }
  themePanel.hidden=key!=='themes';
  $('#bindingPanel').hidden=key!=='keys';$('#networkPanel').hidden=key!=='network';
  if(key==='keys')renderKeys();
  if(key==='network'){showNetwork();nativeSend('transferConfig')}
  if(key!=='network')$('#apiKey').value='';
  sizePanel.scrollTop=0;
}
const keyCaption=value=>{
  if(!value)return '未设置';
  const mods=value>>8,code=value&255;
  return [mods&2?'Ctrl':'',mods&1?'Alt':'',mods&4?'Shift':'',code===32?'空格':code>=112?'F'+(code-111):String.fromCharCode(code)].filter(Boolean).join(' + ');
};
function renderKeys(note=''){
  const names={...keyLabels};
  for(let i=0;i<6;i++){
    const item=programsById.get(pins[i]);
    if(item||bindings['slot'+(i+1)])names['slot'+(i+1)]='固定 '+(i+1)+' · '+(item?.name||'空位');
  }
  const box=$('#bindings'),scroll=box.scrollTop;
  box.innerHTML=Object.entries(names).map(([key,title])=>
    '<div class="binding">'+icon(key.startsWith('slot')?'pin':key==='settings'?'sliders':key)+'<span>'+escapeHtml(title)+'</span>'+
    '<button data-do="recordKey" data-value="'+key+'" class="keycap '+(occupied.includes(key)?'problem':'')+'" aria-pressed="'+(recording===key)+'">'+
    (recording===key?'请按组合键…':keyCaption(bindings[key])+(occupied.includes(key)?' · 被占用':''))+'</button>'+
    '<button class="icon clearKey" data-do="removeKey" title="清除快捷键" aria-label="清除快捷键" data-value="'+key+'" '+(bindings[key]?'':'disabled')+'>'+icon('close')+'</button></div>').join('');
  box.scrollTop=scroll;
  $('#bindingNote').textContent=note||(occupied.length?'快捷键被占用，请点选后重新设置':recording?'Ctrl 或 Alt 搭配字母、数字、空格、F1–F12，Esc 取消':fallbackKey?'Alt + 空格已被占用，当前用 Ctrl + Alt + 空格唤起。':'全局生效。固定程序的快捷键跟随按钮位置。');
}
function recordKey(key){recording=recording===key?'':key;nativeSend('recording',{active:!!recording});renderKeys()}
function stopRecording(){if(recording)nativeSend('recording',{active:false});recording='';$('#apiKey').value=''}
window.addEventListener('keydown',e=>{
  if(!recording||sizePanel.hidden)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(e.key==='Escape'){stopRecording();renderKeys();return}
  if(e.repeat||['Control','Shift','Alt','Meta'].includes(e.key))return;
  const mods=Number(e.altKey)+2*Number(e.ctrlKey)+4*Number(e.shiftKey),code=e.keyCode;
  if(e.metaKey||!(mods&3)||!(code===32||code>=65&&code<=90||code>=48&&code<=57||code>=112&&code<=123)){
    renderKeys('请用 Ctrl 或 Alt 搭配字母、数字、空格或 F1–F12');return;
  }
  const action=recording;recording='';nativeSend('setKey',{action,value:(mods<<8)+code});
},true);
window.addEventListener('blur',()=>{if(recording){stopRecording();renderKeys()}});
bridge.addEventListener('message',e=>{
  const m=e.data;
  if(m.type==='shortcuts'){
    fallbackKey=m.fallback;
    bindings=m.keys;occupied=m.conflicts;
    const snipKey=bindings.screenshot&&!occupied.includes('screenshot')?keyCaption(bindings.screenshot):'';
    $('#snipButton').title=snipKey?'框选截图  '+snipKey:'框选截图';recording='';renderKeys(m.note);
    if(!m.note&&occupied.length)flash('有快捷键被占用，请在设置中更换');
    else if(!m.note&&fallbackKey)flash('Alt + 空格已占用，按 Ctrl + Alt + 空格搜索');
  }
  if(m.type==='transferSettings'){
    sharingSettings=m;
    if(!m.note||/已保存|已清除/.test(m.note))showNetwork();
    $('#networkNote').textContent=m.note||'';
    renderShare();
  }
});
function networkForm(remote){
  for(const tab of $$('.modeSelect button'))tab.setAttribute('aria-pressed',String((tab.dataset.value==='cloud')===remote));
  $('#localOptions').hidden=remote;$('#cloudOptions').hidden=!remote;
  $('#networkNote').textContent='';
}
function showNetwork(){
  const {nets,url,configured,network,cloud}=sharingSettings;
  $('#endpoint').value=url;$('#apiKey').value='';
  $('#apiKey').placeholder=configured?'已保存，留空沿用原密钥':'输入服务器密钥';
  $('#addresses').innerHTML=[{address:'',label:'自动选择'+(nets.length?' · '+nets[0].address:' · 暂无可用网络')},...nets].map(net=>
    '<button data-address="'+escapeHtml(net.address)+'" aria-pressed="'+(network===net.address)+'">'+escapeHtml(net.label)+icon('check')+'</button>').join('');
  networkForm(cloud);
}
$('#addresses').onclick=e=>{
  const btn=e.target.closest('button');if(!btn)return;
  for(const row of $('#addresses').children)row.setAttribute('aria-pressed',String(row===btn));
};
function saveNetwork(){
  const cloud=!$('#cloudOptions').hidden,url=$('#endpoint').value.trim(),secret=$('#apiKey').value.trim();
  const network=$('#addresses [aria-pressed=true]')?.dataset.address||'';
  $('#networkNote').textContent=cloud?'正在验证服务器和上传密钥…':'正在保存…';
  nativeSend('setTransfer',{cloud,url,secret,network});
}
settingsPage('appearance');
