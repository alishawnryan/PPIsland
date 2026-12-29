'use strict';
var islandLooks=(()=>{
  const ice={
    music:'<path d="M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4" stroke-width="2.2"/>',
    mail:'<rect x="2" y="4.5" width="20" height="15" rx="4.5"/><path d="m3.5 7 6.5 5q2 1.6 4 0l6.5-5"/>',
    search:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5M7 10q.3-2.6 3-3"/>',
    todo:'<circle cx="12" cy="12" r="9.4"/><path d="m7.8 12 3.1 3.2 5.5-6.2"/>',
    share:'<path d="m16 3 4.5 4.5L16 12M3.5 12V9q0-1.5 2-1.5h15M8 21l-4.5-4.5L8 12m12.5 0v3q0 1.5-2 1.5h-15"/>',
    memory:'<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M9 3v10l3-2 3 2V3"/>',
    translate:'<path d="M2 6h12M8 3v3m4 0q-1 8-10 12m2-9q2 5 7 7m1 5 5-12 5 12m-8-4h6"/>',
    auth:'<path d="m12 2 8 3v6q0 6.5-8 11-8-4.5-8-11V5Z"/><circle cx="12" cy="10" r="2.2"/><path d="M12 13v2"/>',
    home:'<path d="M3 11q0-1.8 1.6-3L10 3.8q2-1.7 4 0L19.4 8q1.6 1.2 1.6 3v6q0 4-4 4H7q-4 0-4-4Z"/><path d="M10 16h4"/>'
  };
  const warm={
    music:'<path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="5.6" cy="18" rx="3.4" ry="2.8"/><ellipse cx="17.6" cy="16" rx="3.4" ry="2.8"/>',
    mail:'<path d="M2 8.2 12 2l10 6.2V21H2ZM2 8.2l10 6.2 10-6.2M3 20l6-7m12 7-6-7"/>',
    search:'<circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 5 5" stroke-width="3"/>',
    todo:'<path d="M20 12v8H4V4h10"/><path d="m9 11 3 3L22 4" stroke-width="2.5"/>',
    share:'<path d="M3 7h18l-5-5M21 17H3l5 5" stroke-width="2.1"/>',
    memory:'<path d="M5 2h14v20l-7-5-7 5ZM9 7h6"/>',
    translate:'<path d="M3 4h10M8 2v2m4 0Q10 13 2 17m2-9 7 7m1 6 5-13 5 13m-8-4h6"/>',
    auth:'<rect x="4" y="10" width="16" height="12" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/>',
    home:'<path d="m2 11 10-9 10 9h-3v10h-5v-7h-4v7H5V11Z"/>'
  };
  const savedGlyphs=new Map();
  function remember(svg){
    if(!savedGlyphs.has(svg))savedGlyphs.set(svg,svg.cloneNode(true));
  }
  function skinControls(lens){
    const redraw=(selector,shape)=>{
      const svg=$(selector+' svg');
      if(!svg)return;
      remember(svg);
      svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');
      svg.setAttribute('stroke-width',lens?'1.7':'1.8');
      svg.setAttribute('stroke-linecap',lens?'round':'square');
      svg.innerHTML=shape;
    };
    redraw('#heart',lens?
      '<rect x="2" y="4" width="20" height="16" rx="6"/><path d="M6 10h4m3 0h5M8 14h8"/>':
      '<path d="M3 4h18v14h-8l-4 3v-3H3Z M7 9h10M7 13h6"/>');
    redraw('#music .controls button:last-child',following?
      '<path d="M3 7h5m4 0h9M3 17h10m4 0h4"/><circle cx="10" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>':
      lens?'<path d="M3 5h17M3 11h10M3 17h6M18 11v6"/><ellipse cx="15" cy="18" rx="3" ry="2.2"/>':
      '<path d="M3 6h18M3 12h9M3 18h8"/><path d="m16 11 6 4-6 4Z" fill="currentColor" stroke="none"/>');
    for(const direction of ['next','prev']){
      const skip=lens?'<path d="M5 5v14"/><path d="M19 5 8 12l11 7Z" fill="currentColor"/>':
        '<path d="M12 5 2 12l10 7ZM22 5l-10 7 10 7Z" fill="currentColor" stroke="none"/>';
      redraw('#music .controls [data-do='+direction+']',direction==='next'?'<g transform="translate(24 0) scale(-1 1)">'+skip+'</g>':skip);
    }
    redraw('#collapse',lens?'<path d="m4.5 15.5 7.5-7 7.5 7"/>':'<path d="M5 12h14" stroke-width="2.5"/>');
    redraw('#search header',lens?ice.search:warm.search);
    redraw('#auth h2',lens?ice.auth:warm.auth);
    redraw('#dockSettings',lens?
      '<path d="M10 2h4l1 3 3-.3 2 3-1.4 2.7 2.4 2v3.1l-3.1.9-.3 3-3 1.6-2.6-1.7L9.4 21l-3-1.6-.3-3L3 15.5v-3.1l2.4-2L4 7.7l2-3L9 5Z"/><circle cx="12" cy="12" r="3.4"/>':
      '<path d="m12 2 9 5v10l-9 5-9-5V7Z"/><circle cx="12" cy="12" r="3.7"/>');
  }
  // The beam widens from its own tab. The ice halo passes across the glass.
  const glint=document.createElement('i');
  glint.className='duoGlint';glint.setAttribute('aria-hidden','true');area.append(glint);
  let gleam,lastTab=page;
  new MutationObserver(()=>{
    if(lastTab===page)return;
    lastTab=page;
    gleam?.cancel();
    if(!body.dataset.duo||mode!=='open'||reduce.matches)return;
    const i=visibleModules.indexOf(page);
    if(i<0)return;
    const x=(i+.5)/visibleModules.length;
    glint.style.setProperty('--origin',100*x+'%');
    gleam=glint.animate(body.dataset.duo==='beam'?[
      {transform:'scale(.15,.05)',opacity:0},
      {transform:'scale(.66,.94)',opacity:.82,offset:.40},
      {transform:'scale(1.3,1.05)',opacity:0}
    ]:[{transform:'scale(.13)',opacity:.9},{transform:'scale(1.7)',opacity:0}],
    {duration:body.dataset.duo==='beam'?380:440,easing:'cubic-bezier(.19,.65,.3,1)'});
  }).observe(dock,{attributes:true,attributeFilter:['data-page']});
  const art={};
  const covers=[$('#art'),$('#miniArt')];
  const originals=covers.map(el=>el.innerHTML);
  let applied;
  function apply(){
    const glass=body.dataset.skin==='liquid',trio=body.dataset.trio;
    const id=glass?'liquid':body.dataset.duo||trio,lens=id==='lens';
    if(id===applied)return;
    gleam?.cancel();
    // Restore the baseline before entering a different glyph family.
    for(const [svg,original] of savedGlyphs)svg.replaceWith(original);
    savedGlyphs.clear();
    if(trio||applied&&typeof trioStyles!=='undefined'&&Object.hasOwn(trioStyles,applied)){
      finishPanelMotion();trioWake?.cancel();repaintTrioGlyphs();
    }
    if(trio){
      paintTrioPalette(id);
      // Only make the cover on first selection. The large sample wallpapers
      // never enter the desktop renderer.
      if(!art[id])art[id]=paintTrio(id,true).toDataURL('image/webp',.94);
    }else if(!id||glass){
      covers.forEach((el,i)=>el.innerHTML=originals[i]);
      if(glass)liquidIcons(remember);
      let palette;
      try{palette=localStorage.getItem(themeKey)}catch{}
      applyPalette(palette);
    }else{
      applyPalette(lens?'glacier':'amber');
      if(!art[id])art[id]=duoLandscape(lens,true).toDataURL();
      for(const key of Object.keys(ice)){
        const s=$('#nav [data-value="'+key+'"] svg');
        if(!s)continue;
        remember(s);
        s.innerHTML=(lens?ice:warm)[key];
        s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');
        s.setAttribute('stroke-width',lens?'1.8':'1.65');
        s.setAttribute('stroke-linecap',lens?'round':'square');
        s.setAttribute('stroke-linejoin',lens?'round':'bevel');
      }
      skinControls(lens);
    }
    if(id&&!glass){
      for(const b of covers){
        b.innerHTML='<svg viewBox="0 0 500 500" aria-hidden="true"><image width="500" height="500" href="'+art[id]+'"/></svg>';
      }
    }
    if(coverArt)coverArt.innerHTML=$('#art').innerHTML;
    if(!reduce.matches&&!sizePanel.hidden)area.animate([{opacity:.82,scale:.984},{opacity:1,scale:1}],{duration:285,easing:softOut});
    applied=id;
  }
  apply();
  return {apply};
})();
