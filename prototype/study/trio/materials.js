'use strict';
// Shared materials for the native renderer and the offline study. Only the
// palette in use is painted. It never overwrites the user's custom palette.
const trioStyles={
  lagoon:['浮岛','薄荷绿 · 气泡上浮','jade','#8df3d5','#0d3737','#53cfb2','#76c6ff'],
  index:['书签','暖色纸张 · 彩签抽出','amber','#f5ac7c','#3d3432','#df6e4f','#ffddb7'],
  ink:['墨滴','黑白水墨 · 墨迹洇开','iris','#e7e4eb','#18171d','#b3aabb','#b4948f']
};
const trioSigns={music:['#fcaa90','#a03b20'],mail:['#f5d17e','#835000'],search:['#8ed6bc','#155e51'],
  todo:['#9cc5f4','#23528b'],share:['#c8b0f2','#5a4295'],auth:['#f0aec7','#90365e'],home:['#b4b4ee','#454491']};
function paintTrioPalette(id){
  const [,,palette,ink,base,glow,mist]=trioStyles[id];
  syncTrioTab();
  applyPalette(palette);paintPalette(body,{base,ink,glow,mist});
}
function repaintTrioGlyphs(){
  for(const el of $$('svg[data-symbol]')){
    const name=el.dataset.symbol;
    if(el.closest('#navGallery'))continue;
    const tpl=document.createElement('template');tpl.innerHTML=icon(name);
    const svg=tpl.content.firstElementChild;
    for(const attr of ['stroke','stroke-width','stroke-linecap','stroke-linejoin','fill'])el.setAttribute(attr,svg.getAttribute(attr));
    el.innerHTML=svg.innerHTML;
  }
}
function syncTrioTab(){
  if(!body.dataset.trio)return;
  const [paper,accent]=trioSigns[page]||trioSigns.music;
  dock.style.setProperty('--current-paper',paper);
  dock.style.setProperty('--current-print',accent);
}
function installTrioMaterials(){
  for(const [name,[c,a]] of Object.entries(trioSigns)){
    for(const el of [$('#'+name),$('#nav [data-value="'+name+'"]')]){
      el.style.setProperty('--tab-color',c);el.style.setProperty('--tab-print',a);
    }
  }
  syncTrioTab();
  new MutationObserver(syncTrioTab).observe(dock,{attributes:true,attributeFilter:['data-page']});
  const flare=document.createElement('i');flare.id='trioWake';flare.setAttribute('aria-hidden','true');area.append(flare);
  // A static waveform masked by the live playback progress. No per-frame redraw.
  const ticks=Array.from({length:98},(_,i)=>{
    const y=2+Math.pow(Math.max(0,.48+.23*Math.sin(i*.91)+.14*Math.cos(i*2.4)+.16*Math.sin(i*.28)),1.26)*8;
    return 'M'+(i*5+2)+' '+(11-y).toFixed(1)+'v'+(2*y).toFixed(1);
  });
  const wave='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 490 22" preserveAspectRatio="none"><path d="'+ticks.join('')+'" fill="none" stroke="black" stroke-width="2.85" stroke-linecap="round"/></svg>';
  $('#wave').style.setProperty('--sound-mask','url("data:image/svg+xml,'+encodeURIComponent(wave)+'")');
}
