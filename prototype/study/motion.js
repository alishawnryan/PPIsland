const softOut='cubic-bezier(.2,.75,.25,1)';
const panels=$$('.page'),panelEffects=new Map();
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const geometry={};
const cacheNav=new ResizeObserver(()=>{
  geometry.w=area.offsetWidth;geometry.tall=area.offsetHeight;
  geometry.h=nav.offsetTop;
  geometry.g=nav.offsetLeft;
  geometry.menu=nav.offsetHeight;
  geometry.miniW=mini.offsetWidth;geometry.miniH=mini.offsetHeight;
  const small=$('#miniArt'),big=$('#art');
  const x=mini.offsetLeft+small.offsetLeft,y=small.offsetTop,w=small.offsetWidth;
  geometry.cover=w?{x,y,w,dx:big.offsetLeft-x,dy:big.offsetTop-y,dw:big.offsetWidth-w}:null;
  geometry.box=liveBox;
});
cacheNav.observe(area);cacheNav.observe(nav);
function releasePanel(track){
  if(panelEffects.get(track.el)!==track)return;
  panelEffects.delete(track.el);
  track.el.classList.remove('travelling');
  track.effect.cancel();
}
function finishPanelMotion(){for(const tr of panelEffects.values())releasePanel(tr)}
// Positions are fractions, velocity is in fractions per millisecond. Re-targeting
// preserves the slope as well as the pose. Damping bounds the small return swing.
function spring(from,to,velocity,decay,frequency,duration){
  const delta=from-to,b=(velocity+decay*delta)/frequency;
  // These are control points. The compositor interpolates on each display
  // refresh, independent of the sampling interval used to describe the curve.
  const count=Math.ceil(duration/9),points=[];
  for(let i=0;i<=count;i++){
    const offset=i/count,t=offset*duration,u=frequency*t;
    const c=Math.cos(u),s=Math.sin(u),e=Math.exp(-decay*t);
    const displacement=e*(delta*c+b*s);
    const value=to+displacement;
    const speed=e*frequency*(b*c-delta*s)-decay*displacement;
    points.push({offset,t,size:i===count?to:Math.max(0,value),speed:i===count||value<=0?0:speed});
  }
  return {points,duration,to};
}
// Use the same linear interpolation as the compositor between adjacent samples.
// Reading currentTime does not force layout on a pointer event.
function pose(track){
  const {points,effect,duration}=track;
  const n=points.length-1,r=clamp((effect.currentTime||0)/duration,0,1)*n;
  const i=Math.min(n-1,Math.floor(r)),p=points[i],q=points[i+1],f=r-i;
  const sample={};
  for(const key in p)sample[key]=p[key]+f*(q[key]-p[key]);
  return sample;
}
function animatePath(el,frames,tr){
  const effect=el.animate(frames,{duration:tr.duration,fill:'both'});
  if(document.timeline.currentTime!=null)effect.startTime=document.timeline.currentTime;
  return effect;
}
function samplePanel(el){
  const track=panelEffects.get(el);
  return track?pose(track):null;
}
// Same parabola for the tab artwork, the travelling highlight and the page origin.
function moonBend(slot,count){
  return count<2||slot<0?-.042:-.221+.235*(2*slot/(count-1)-1)**2;
}
function glide(el,opening,side,prior,pace){
  if(body.dataset.trio)return trioTransition(el,opening,side,prior,pace);
  const was=panelEffects.get(el),from=prior?.size??(opening ? .048:1);
  if(was)releasePanel(was);
  if(!opening&&from<.012)return;
  const w=geometry.w||area.offsetWidth,h=geometry.h||nav.offsetTop;
  const style=nav.dataset.motion,inset=geometry.g??nav.offsetLeft,orbit=!style&&body.dataset.skin==='moon';
  const slot=visibleModules.indexOf(el.id);
  const ice=body.dataset.duo==='lens',spot=body.dataset.duo==='beam';
  const bend=orbit?moonBend(slot,visibleModules.length):style==='lagoon'?-.2:style==='index'?-.1:0;
  const half=(geometry.menu||nav.offsetHeight)*(.5+bend)-1;
  const x=slot<0?0:inset+(w-2*inset)*(slot+.5)/visibleModules.length-w/2-(!orbit&&!style&&nav.hasAttribute('data-labels')&&!dock.classList.contains('narrow')?15:0);
  // Reverse without resetting position or velocity. Stronger acceleration
  // pulls a retreating page back into view during the first few refreshes.
  const v=prior?.speed??(opening ? .020:-.005);
  const back=opening&&prior&&v<=0;
  const decay=back ? .060 : (opening ? .040 : .041)+.005*pace;
  const tr=spring(from,opening?1:0,v,decay,back ? .030 : .022+.003*pace,opening?174:144);
  tr.el=el;
  const frames=[];
  for(const p of tr.points){
    const {size:s,offset,t}=p,k=Math.max(0,1-s);
    const u=Math.max(0,1-t/95),carry=u*u*(3-2*u);
    p.arc=side+((prior?.arc??side)-side)*carry;
    p.origin=x+((prior?.origin??x)-x)*carry;
    p.sx=s*(1-(orbit ? .73 : .44)*k*k);
    p.sy=orbit?s*(1+.5*k*k):s;
    const limit=Math.max(0,1-p.sx)*(w/2-6);
    p.tx=clamp(p.origin*(1-p.sx)+p.arc*w*(orbit ? .11 : .21)*s*k,-limit,limit);
    p.ty=k*(h/2+half*k**(orbit?3:5));
    if(ice){
      // A thin refraction rises from the glass lens and settles horizontally.
      p.sx=s*(1-.70*k*k)+.068*Math.sin(Math.PI*s);
      p.sy=s*(1-.49*k);
      p.tx=p.origin*(1-p.sx)+p.arc*w*.15*s*k;
      p.ty=(1-p.sy)*(h/2+half*k*k);
    }else if(spot){
      // A narrow column of light unfolds vertically first, then fans outward.
      p.sx=s*(1-.86*k);
      p.sy=s*(1+.79*k);
      p.tx=p.origin*(1-p.sx);
      p.ty=(1-p.sy)*(h/2+half*k);
    }
    // The previous frame may have landed between two non-linear path samples.
    if(!offset&&prior){p.tx=prior.tx;p.ty=prior.ty;p.sx=prior.sx;p.sy=prior.sy}
    frames.push({offset,transform:'translate3d('+p.tx.toFixed(2)+'px,'+p.ty.toFixed(2)+'px,0) scale('+p.sx.toFixed(4)+','+p.sy.toFixed(4)+')',
      opacity:clamp(spot?(s-.08)*1.6:ice?s*1.65:s*2.1,0,1)});
  }
  el.classList.add('travelling');
  tr.effect=animatePath(el,frames,tr);
  panelEffects.set(el,tr);
  tr.effect.onfinish=()=>releasePanel(tr);
}
function selectPanel(prev,dest,show){
  let old=samplePanel(prev);
  const next=samplePanel(dest);
  prev?.classList.remove('active');dest.classList.add('active');
  if(!prev||!show||drag||reduce.matches||lastShell!=='open')return finishPanelMotion();
  stopFlight();
  // Skipping across an icon in one frame must not erase a still-visible page.
  for(const tr of panelEffects.values()){
    if(tr.el===prev||tr.el===dest)continue;
    if(old&&old.size<.28&&pose(tr).size>old.size){
      releasePanel(panelEffects.get(prev));prev=tr.el;old=pose(tr);
    }else releasePanel(tr);
  }
  const side=1/(visibleModules.indexOf(dest.id)-visibleModules.indexOf(prev.id)||1);
  const pace=clamp((1-(old?.size??1))*1.75,0,1);
  glide(prev,false,-side,old,pace);
  glide(dest,true,side,next,pace);
}
let lastShell='',lastSection='',lastDetail='',flight=null,coverArt,shellTrack=null;
let resumeFold=false,refreshMask=()=>{};
const expanded=$('#expanded'),mini=$('#mini'),collapseButton=$('#collapse');
cacheNav.observe(mini);cacheNav.observe($('#miniArt'));cacheNav.observe($('#art'));
function stopFlight(){
  if(flight){flight.cancel();flight=null}
  coverArt?.remove();dock.classList.remove('flying');
}
function stopShell(reversing=false,keepCover=false){
  if(keepCover){flight.cancel();flight=null}else stopFlight();
  if(!shellTrack)return;
  for(const a of shellTrack.effects)a.cancel();
  shellTrack=null;
  if(!reversing){
    dock.classList.remove('morphing');
    refreshMask();
  }
}
function prepareCover(){
  if(!coverArt){
    coverArt=document.createElement('div');coverArt.className='coverFlight';
    coverArt.innerHTML=$('#art svg').outerHTML.replace(/id="([^"]+)"/g,'id="fly-$1"')
      .replaceAll('url(#','url(#fly-').replaceAll('href="#','href="#fly-');
    coverArt.setAttribute('aria-hidden','true');
  }
}
window.addEventListener('load',()=>{
  if(!reduce.matches&&visibleModules[0]==='music')prepareCover();
},{once:true});
function flyCover(tr){
  prepareCover();
  if(!tr.cover){
    const small=$('#miniArt'),big=$('#art');
    const x=mini.offsetLeft+small.offsetLeft,y=small.offsetTop,w=small.offsetWidth;
    tr.cover={x,y,w,dx:big.offsetLeft-x,dy:big.offsetTop-y,dw:big.offsetWidth-w};
  }
  const {x,y,w,dx,dy,dw}=tr.cover;
  if(!coverArt.isConnected)area.append(coverArt);
  dock.classList.add('flying');
  flight=animatePath(coverArt,tr.points.map(({offset,size:s})=>({offset,
    transform:'translate3d('+(x+dx*s)+'px,'+(y+dy*s)+'px,0) scale('+((w+dw*s)/96)+')',
    borderRadius:(33-13*s)+'px'})),tr);
}
function foldingBounds(){
  const tr=shellTrack;
  if(!tr||tr.to)return null;
  const p=pose(tr);
  return {width:tr.w-2*p.edge,height:tr.h-p.bottom,top:tr.top+p.shift};
}
function morphShell(opening){
  const last=shellTrack,prior=last?pose(last):null;
  const withCover=!body.hasAttribute('data-eyes')&&page==='music'&&visibleModules[0]==='music'&&!panelEffects.size&&(!shellTrack||!!flight);
  stopShell(!!last,withCover&&!!flight);
  const tr=shellTrack=spring(prior?.size??(opening?0:1),opening?1:0,
    prior?.speed??(opening ? .013:-.003),opening ? .035:.028,opening ? .019:.017,opening?204:205);
  dock.classList.add('morphing');
  const cached=geometry.box===liveBox&&geometry.miniW;
  const w=tr.w=cached?geometry.w:area.offsetWidth,h=tr.h=cached?geometry.tall:area.offsetHeight;
  // The same endpoints are valid throughout a return unless the host resized.
  const reuse=last&&w===last.w&&h===last.h&&liveBox.top===last.inset&&last.fullscreen===maxed;
  tr.inset=liveBox.top;tr.fullscreen=maxed;
  tr.top=maxed?2/devicePixelRatio:opening?liveBox.top:draft.compact.top;
  const travel=maxed?0:draft.compact.top-liveBox.top;
  tr.cover=reuse?last.cover:cached&&!detail?geometry.cover:null;
  const side=tr.side=reuse?last.side:(w-(cached?geometry.miniW:mini.offsetWidth))/2;
  const bottom=tr.bottom=reuse?last.bottom:h-(cached?geometry.miniH:mini.offsetHeight);
  const clip=[],show=[],hide=[];
  for(const p of tr.points){
    const {size:s,offset}=p,k=clamp(1-s,0,1);
    p.edge=!offset&&reuse?prior.edge:side*k;
    p.bottom=!offset&&reuse?prior.bottom:bottom*k;
    p.shift=travel*(k-(opening?0:1));
    const edge=p.edge.toFixed(2)+'px ';
    const frame={offset,clipPath:'inset(0px '+edge+p.bottom.toFixed(2)+'px '+edge+'round '+(draft.compact.radius*k+liveBox.radius*(1-k)).toFixed(2)+'px)'};
    if(travel)frame.translate='0 '+p.shift.toFixed(2)+'px';
    clip.push(frame);
    const fade=clamp((s-.13)/.59,0,1),text=clamp(1-s/.46,0,1);
    p.openAlpha=!offset&&prior?prior.openAlpha:fade*fade*(3-2*fade);
    p.miniAlpha=!offset&&prior?prior.miniAlpha:text*text*(3-2*text);
    show.push({offset,opacity:p.openAlpha});
    hide.push({offset,opacity:p.miniAlpha});
  }
  tr.effect=animatePath(area,clip,tr);
  tr.effects=[tr.effect,animatePath(expanded,show,tr),animatePath(nav,show,tr),
    animatePath(collapseButton,show,tr),animatePath($('#dockSettings'),show,tr),animatePath(mini,hide,tr)];
  if(withCover)flyCover(tr);
  refreshMask();
  tr.effect.onfinish=()=>{
    if(shellTrack!==tr)return;
    stopShell();
    if(!opening&&mode==='compact'&&(page!==visibleModules[0]||detail)){
      page=visibleModules[0];detail='';draw();
    }
  };
}
// A return during automatic collapse should also retain the current subview.
function reopenFold(){
  if(!resumeFold||!shellTrack||shellTrack.to||mode!=='compact')return false;
  mode='open';viaHover=true;draw();return true;
}
function dismissSearch(){
  if(mode!=='open'||page!=='search')return false;
  resetSearch();rest();return true;
}
function toggleSearch(){
  if(!dismissSearch())openPage('search',{select:true});
}
function updateShell(){
  const next=drag?'drag':mode;
  if(next!==lastShell){
    const opening=next==='open';
    if(!reduce.matches&&((opening&&lastShell==='compact')||(next==='compact'&&lastShell==='open')))
      morphShell(opening);
    else stopShell();
  }
  if(next==='open'&&lastShell==='open'&&detail!==lastDetail&&page==='music'&&lastSection==='music'&&!reduce.matches){
    const content=$(({lyrics:'#verses',list:'#playlist',sources:'#sources'})[detail]||'#line');
    content.animate([{opacity:.34,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:155,easing:softOut});
  }
  if(lastSection===''||detail!==lastDetail){
    $('#heart').setAttribute('aria-pressed',String(detail==='lyrics'));
    const extra=$('.controls [data-do=playlist],.controls [data-do=sources]');
    extra.setAttribute('aria-pressed',String(detail===(extra.dataset.do==='sources'?'sources':'list')));
  }
  if(lastShell!==next||lastSection!==page){
    if(next!=='open')darken();
    paintTrack(currentSong().duration);
  }
  lastShell=next;lastSection=page;lastDetail=detail;
}
