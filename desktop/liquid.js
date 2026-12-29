'use strict';
// Carry the actual pose and velocity across a reversal. The tab opens as a
// soft horizontal bead, stretching the surface before settling at full size.
function liquidGlide(el,opening,side,prior,pace){
  const current=panelEffects.get(el);
  if(current)releasePanel(current);
  const from=prior?.size??(opening?.047:1);
  if(!opening&&from<.012)return;
  const w=geometry.w||area.offsetWidth,h=geometry.h||nav.offsetTop;
  const inset=geometry.g??nav.offsetLeft,half=(geometry.menu||nav.offsetHeight)/2;
  const slot=visibleModules.indexOf(el.id);
  const x=slot<0?0:inset+(w-2*inset)*(slot+.5)/visibleModules.length-w/2;
  const v=prior?.speed??(opening?.018:-.006),returning=opening&&prior&&v<=0;
  const tr=spring(from,opening?1:0,v,(returning?.049:opening?.028:.035)+pace*.006,
    returning?.027:.020+pace*.004,opening?222:141);
  tr.el=el;
  const frames=tr.points.map(p=>{
    const s=p.size,k=1-s,carry=Math.max(0,1-p.t/78)**2;
    p.arc=side+((prior?.arc??side)-side)*carry;
    p.origin=x+((prior?.origin??x)-x)*carry;
    p.sx=s*(1+.56*k*k);
    p.sy=s*(1-.66*k);
    p.tx=p.origin*(1-p.sx)+p.arc*w*.08*s*k;
    p.ty=(1-p.sy)*(h/2+half*k*k);
    if(!p.offset&&prior){p.tx=prior.tx;p.ty=prior.ty;p.sx=prior.sx;p.sy=prior.sy}
    return {offset:p.offset,opacity:clamp((s-.02)*1.7,0,1),
      transform:'translate3d('+p.tx.toFixed(3)+'px,'+p.ty.toFixed(3)+'px,0) scale('+p.sx.toFixed(4)+','+p.sy.toFixed(4)+')'};
  });
  el.classList.add('travelling');
  tr.effect=animatePath(el,frames,tr);
  panelEffects.set(el,tr);
  tr.effect.onfinish=()=>releasePanel(tr);
}

(()=>{
  let installed=false;
  // An elliptical displacement map bends only the painted rail under the
  // selector. No desktop pixels are read. Text and icons stay outside the filter.
  function optics(){
    if(installed||body.dataset.skin!=='liquid')return;
    installed=true;
    if(!CSS.supports('backdrop-filter','url(#ppLens)'))return;
    const canvas=document.createElement('canvas'),w=canvas.width=120,h=canvas.height=72;
    const context=canvas.getContext('2d');
    if(!context)return;
    const field=context.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const dx=x-w/2-clamp(x-w/2,-(w-h)/2,(w-h)/2),dy=y-h/2;
      const d=Math.hypot(dx,dy),amount=d?112*(Math.min(1,2*d/h)**4)/d:0;
      const n=(y*w+x)*4;
      field.data[n]=128-dx*amount;field.data[n+1]=128-dy*amount;
      field.data[n+2]=128;field.data[n+3]=255;
    }
    context.putImageData(field,0,0);
    const filter=document.createElementNS('http://www.w3.org/2000/svg','svg');
    filter.setAttribute('width','0');filter.setAttribute('height','0');
    filter.style.position='absolute';filter.setAttribute('aria-hidden','true');
    filter.innerHTML='<defs><filter id="ppLens" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">'+
      '<feImage width="100%" height="100%" preserveAspectRatio="none" result="bend"/>'+
      '<feDisplacementMap in="SourceGraphic" in2="bend" scale="11" xChannelSelector="R" yChannelSelector="G"/></filter></defs>';
    filter.querySelector('feImage').setAttribute('href',canvas.toDataURL());
    body.append(filter);
    body.classList.add('hasLiquidLens');
  }
  const watch=new MutationObserver(optics);
  watch.observe(body,{attributes:true,attributeFilter:['data-skin']});
  optics();
})();

// Reuse the host's original glyph cache so switching to another family puts
// its stroke, path, and fill back exactly, including after a cold start.
function liquidIcons(remember){
  const glyphs={
    home:'<path d="M3 10.4c0-1 .5-1.7 1.2-2.3L10 3a3 3 0 0 1 4 0l5.8 5.1c.7.6 1.2 1.4 1.2 2.3V17a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M9 16.5h6"/>',
    music:'<path d="M9 16V5.7c0-.9.6-1.6 1.4-1.7l9-1.5c1.1-.2 1.6.5 1.6 1.5v10"/><path d="M9 9.5l12-2"/><ellipse cx="5.8" cy="17.7" rx="3.2" ry="2.8"/><ellipse cx="17.8" cy="15" rx="3.2" ry="2.8"/>',
    share:'<path d="M3 9a2 2 0 0 1 2-2h15m-4.5-4L20 7l-4.5 4M21 15a2 2 0 0 1-2 2H4m4.5 4L4 17l4.5-4"/>',
    search:'<circle cx="10.3" cy="10.3" r="7.6"/><path d="M6.4 10.1a4 4 0 0 1 3.8-3.9" opacity=".72"/><path d="m16 16 5.2 5.2" stroke-width="2.4"/>',
    mail:'<rect x="2" y="4" width="20" height="16" rx="4.6"/><path d="m3.3 6.7 6.8 5.4a3 3 0 0 0 3.8 0l6.8-5.4"/>',
    todo:'<rect x="3" y="3" width="18" height="18" rx="6"/><path d="m7.5 12.3 3 3 6.3-6.5" stroke-width="2.2"/>',
    memory:'<path d="M8 7a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v13l-6.5-4L8 20Z"/><path d="M4 7v10c0 2 0 3 1 4M12 8h5"/>',
    translate:'<path d="M2 6h13m-7-3v3m4 0c-.3 6-4 9.7-10 12m2-9c1 3.2 3.3 5.6 6.7 7.3M12 21l4.5-11a1 1 0 0 1 2 0L23 21m-8.7-4h6.3"/>',
    auth:'<path d="M12 2c3.2 2.2 5.7 2.4 8.6 3.2v6.3c0 4.9-4.1 8.8-8.6 10.5-4.5-1.7-8.6-5.6-8.6-10.5V5.2C6.3 4.4 8.8 4.2 12 2Z"/><circle cx="12" cy="10.4" r="2"/><path d="M12 12.7V15"/>'
  };
  for(const [id,shape] of Object.entries(glyphs)){
    const svg=nav.querySelector('[data-value="'+id+'"] svg');
    if(!svg)continue;
    remember(svg);
    svg.innerHTML=shape;
    svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');
    svg.setAttribute('stroke-linejoin','round');svg.setAttribute('stroke-linecap','round');
  }
}
