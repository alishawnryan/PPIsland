'use strict';
// Presets are local to this profile. Preview and desktop use separate size stores.
const themeKey=sizeStorage.replace('.sizes.', '.theme.');
const themes=[
  {id:'default',name:'暮色',base:'#09090c',ink:'#ffac82',glow:'#ed8157',mist:'#be96f8'},
  {id:'glacier',name:'冰川',base:'#08101f',ink:'#9fdbff',glow:'#508cff',mist:'#7ef2ff'},
  {id:'jade',name:'海盐',base:'#061513',ink:'#82efd3',glow:'#19ba9c',mist:'#a6e691'},
  {id:'iris',name:'鸢尾',base:'#110d1e',ink:'#cabbff',glow:'#9265f9',mist:'#ffaceb'},
  {id:'rose',name:'蔷薇',base:'#1b0c14',ink:'#ffb2c9',glow:'#e7568f',mist:'#ffb790'},
  {id:'amber',name:'琥珀',base:'#181107',ink:'#ffda88',glow:'#f09b32',mist:'#ff763a'}
];
const themePanel=document.createElement('section');
themePanel.id='themePanel';themePanel.hidden=true;
themePanel.innerHTML='<div id="themeChoices" role="group" aria-label="主题配色"></div><div id="themeNote" role="status">选择后立即应用并自动保存</div>';
sizePanel.append(themePanel);
function paintPalette(node,theme){
  for(const key of ['base','ink','glow','mist'])node.style.setProperty('--theme-'+key,theme[key]);
}
function applyPalette(id,save=false){
  const theme=themes.find(t=>t.id===id)||themes[0];
  paintPalette(body,theme);
  body.dataset.theme=theme.id;
  body.classList.toggle('themed',theme!==themes[0]);
  for(const button of $('#themeChoices').children)
    button.setAttribute('aria-pressed',String(button.dataset.themeId===theme.id));
  if(save){
    try{
      localStorage.setItem(themeKey,theme.id);
      $('#themeNote').textContent='已保存「'+(theme===themes[0]&&body.dataset.skin==='moon'?'夜紫':theme.name)+'」，下次启动时自动使用';
    }catch{$('#themeNote').textContent='本次已应用，当前环境无法保存主题'}
  }
}
for(const theme of themes){
  const card=document.createElement('button');
  card.type='button';card.dataset.themeId=theme.id;
  paintPalette(card,theme);
  card.innerHTML='<span class="themeArt" aria-hidden="true"></span>'+
    '<span class="themeName">'+theme.name+(theme===themes[0]?'<small>默认</small>':'')+'</span>'+
    '<span class="themeTick">'+icon('check')+'</span>';
  card.addEventListener('click',()=>applyPalette(theme.id,true));
  $('#themeChoices').append(card);
}
let savedTheme;
try{savedTheme=localStorage.getItem(themeKey)}catch{}
applyPalette(savedTheme);

// Independent of the size presets and palette. The dialog stays opaque so
// even a very faint island can be adjusted again.
const transparencyKey=sizeStorage.replace('.sizes.', '.transparency.');
$('#sizeFields').insertAdjacentHTML('afterend',
  '<div id="transparencyRow"><label for="transparency">透明度</label>'+
  '<input id="transparency" type="range" min="0" max="90" value="0" step="1" aria-describedby="transparencyNote">'+
  '<output id="transparencyPercent" for="transparency">0%</output>'+
  '<small id="transparencyNote" role="status">自动保存</small>'+
  '<button type="button" id="resetTransparency" aria-label="重置透明度" title="重置透明度">'+icon('refresh')+'</button></div>');
const opacitySlider=$('#transparency'),opacityNote=$('#transparencyNote');
function setTransparency(value,persist){
  if(!Number.isInteger(value)||value<0||value>90)value=0;
  opacitySlider.value=String(value);
  opacitySlider.setAttribute('aria-valuetext',value+'%');
  opacitySlider.style.setProperty('--level',value/90*100+'%');
  $('#transparencyPercent').textContent=value+'%';
  dock.style.setProperty('--island-opacity',String((100-value)/100));
  area.style.setProperty('--island-opacity',String((100-value)/100));
  if(persist){
    try{localStorage.setItem(transparencyKey,String(value));opacityNote.textContent='已保存'}
    catch{opacityNote.textContent='未能保存'}
  }
}
let storedTransparency=0;
try{storedTransparency=Number(localStorage.getItem(transparencyKey))}catch{}
setTransparency(storedTransparency,false);
opacitySlider.addEventListener('input',()=>setTransparency(opacitySlider.valueAsNumber,true));
$('#resetTransparency').addEventListener('click',()=>setTransparency(0,true));
