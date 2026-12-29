// Use the same reversible timeline as the desktop panels. All the geometry
// is slot-relative; the previous pose survives a mid-flight direction change.
let trioWake;
function trioTransition(el,opening,side,prior,pace){
  const old=panelEffects.get(el);
  if(old)releasePanel(old);
  const start=prior?.size??(opening?0:1);
  if(!opening&&start<.012)return;
  const w=geometry.w||area.offsetWidth,h=geometry.h||nav.offsetTop;
  const gap=geometry.g??nav.offsetLeft,menu=geometry.menu||nav.offsetHeight;
  const kind=body.dataset.trio,water=kind==='lagoon',paper=kind==='index';
  const count=visibleModules.length,slot=visibleModules.indexOf(el.id);
  const x=slot<0?0:gap+(w-2*gap)*(slot+.5)/count;
  const half=menu*(water?.24:paper?.33:.48);
  const speed=prior?.speed??(opening?.012:-.004);
  const back=opening&&prior&&speed<=0;
  const decay=back?.047:(opening?(water?.023:paper?.030:.027):.037)+.008*pace;
  const duration=opening?(water?268:paper?231:248):151;
  const tr=spring(start,opening?1:0,speed,decay,back?.029:(water?.023:paper?.018:.016)+.006*pace,
    Math.round(duration*(1-.22*pace)));
  tr.el=el;
  const frames=[];
  const reach=Math.hypot(Math.max(x,w-x),h+half)+14;
  const dir=slot<0?0:clamp((slot-(count-1)/2)*.55,-1,1);
  for(const p of tr.points){
    const s=p.size,k=clamp(1-s,0,1),z=clamp(s,0,1);
    const fade=clamp((s-.03)*(opening?1.42:1.17),0,1);
    p.alpha=fade*fade*(3-2*fade);
    p.rx=0;p.rz=0;p.cx=x;p.cy=h+half;p.radius=reach;
    if(water){
      // Buoyant rise. A little squash on takeoff, followed by a soft landing.
      p.sx=.10+.90*s+.085*Math.sin(Math.PI*s);
      p.sy=.04+.96*s-.10*Math.sin(2*Math.PI*s);
      p.tx=(x-w*.5)*k*k+side*22*z*k;
      p.ty=(h*.5+half)*(1-s)-h*.124*Math.sin(Math.PI*s);
    }else if(paper){
      // A coloured tab lifts a page, unfolding it around the binding.
      p.sx=1-.85*k*k;p.sy=.062+.938*s;
      p.tx=(x-w*.5)*.84*k*k;
      p.ty=(h*.48+half)*k+12*k*z;
      p.rx=-38*k;p.rz=-dir*5.5*k+side*1.65*k*z;
    }else{
      // The letters are already close to their resting size; the ink edge
      // travels much farther than the content inside it.
      p.sx=1-.087*k;p.sy=1-.19*k;p.tx=(x-w*.5)*.089*k;p.ty=30*k;
      p.radius=reach*(1-(1-z)**1.35)+4;p.cy=h+half*(.9-.4*z);
      p.alpha=clamp(s*(opening?2.9:1.38),0,1);
    }
    if(!p.offset&&prior){
      for(const name of ['sx','sy','tx','ty','rx','rz','cx','cy','radius','alpha'])p[name]=prior[name];
    }
    const transform='perspective(860px) translate3d('+p.tx.toFixed(3)+'px,'+p.ty.toFixed(3)+'px,0) rotateX('+p.rx.toFixed(3)+'deg) rotate('+p.rz.toFixed(3)+'deg) scale('+p.sx.toFixed(4)+','+p.sy.toFixed(4)+')';
    const frame={offset:p.offset,opacity:p.alpha,transform};
    if(!water&&!paper)frame.clipPath='circle('+p.radius.toFixed(2)+'px at '+p.cx+'px '+p.cy+'px)';
    frames.push(frame);
  }
  el.classList.add('travelling');
  tr.effect=animatePath(el,frames,tr);
  panelEffects.set(el,tr);
  tr.effect.onfinish=()=>releasePanel(tr);
  if(!opening)return;
  const wake=$('#trioWake');if(!wake)return;
  trioWake?.cancel();
  wake.style.left=x+'px';wake.style.bottom=(menu-half)+'px';
  wake.style.setProperty('--tint',el.style.getPropertyValue('--tab-color'));
  const a=water?[
    {transform:'scale(.11,.085)',opacity:.8},{transform:'scale(.72,.31)',opacity:.32,offset:.52},{transform:'scale(1.4,.52)',opacity:0}
  ]:paper?[
    {transform:'scale(.36,.08)',opacity:.85},{transform:'scale(1.45,1.75)',opacity:.36,offset:.48},{transform:'scale(3.6,2.5)',opacity:0}
  ]:[
    {transform:'scale(.10)',opacity:.82},{transform:'scale(1.55)',opacity:.36,offset:.55},{transform:'scale(3.5)',opacity:0}
  ];
  trioWake=wake.animate(a,{duration:water?490:paper?237:396,easing:'cubic-bezier(.18,.65,.29,1)'});
}
