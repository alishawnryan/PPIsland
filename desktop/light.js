'use strict';
// Light is one small, pre-painted layer. Only its transform changes during a move.
const reflection=$('#reflectedLight');
let aimX=0,aimY=0,litX=0,litY=0,litAt=0,lightFrame=0,lit=false;
function darken(){
  lit=false;reflection.classList.remove('lit');
  cancelAnimationFrame(lightFrame);lightFrame=0;
}
function floatLight(now){
  lightFrame=0;
  if(!lit||mode!=='open'||reduce.matches||drag||!sizePanel.hidden)return darken();
  const blend=1-Math.exp(-Math.max(2,now-litAt)/34);
  litAt=now;litX+=(aimX-litX)*blend;litY+=(aimY-litY)*blend;
  reflection.style.transform='translate3d('+litX.toFixed(2)+'px,'+litY.toFixed(2)+'px,0)';
  if(Math.abs(aimX-litX)+Math.abs(aimY-litY)>.25)lightFrame=requestAnimationFrame(floatLight);
}
function aimLight(event){
  if(mode!=='open'||reduce.matches||drag||event.pointerType==='touch'||!sizePanel.hidden)return;
  const w=geometry.w,h=geometry.tall;
  if(!w||!h)return;
  const x=event.clientX-(innerWidth-w)*.5,y=event.clientY-(maxed?2/devicePixelRatio:liveBox.top);
  aimX=w*.5+(clamp(x,0,w)-w*.5)*.92;
  aimY=h*.5+(clamp(y,0,h)-h*.5)*.88;
  if(!lit){
    lit=true;litAt=performance.now();
    litX=aimX;litY=aimY;reflection.classList.add('lit');
  }
  if(!lightFrame)lightFrame=requestAnimationFrame(floatLight);
}
dock.addEventListener('pointermove',aimLight,{passive:true});
dock.addEventListener('pointerleave',darken);
window.addEventListener('blur',darken);

const played=$('#playedTrack'),compactTrack=$('.miniProgress'),progressRail=$('#wave');
let fillMotion=null,progressSnapshot='',progressKey='',progressAt=0,baseTime=0;
function paintTrack(duration){
  const now=performance.now();
  const seconds=Number.isFinite(elapsed)?elapsed:0;
  const ratio=duration>0?clamp(seconds/duration,0,1):0;
  const moving=playing&&!scrubbing&&(!following||!liveUnavailable&&!seekPending)&&!reduce.matches&&mode==='open'&&page==='music'&&ratio<1;
  const key=following?liveKey:String(idx);
  const snapshot=[key,seconds,duration,moving,scrubbing].join('/');
  if(snapshot===progressSnapshot)return;
  progressSnapshot=snapshot;
  const percent=(ratio*100).toFixed(4)+'%';
  // Scope the moving values to their consumers, never the entire island.
  compactTrack.style.setProperty('--progress',percent);
  progressRail.style.setProperty('--progress',percent);
  let start=seconds;
  if(moving&&fillMotion&&progressKey===key){
    // Smooth sub-frame sampling jitter. Never ease across seeks or song changes.
    const projected=baseTime+Math.min(1.2,(now-progressAt)*.001);
    if(Math.abs(seconds-projected)<.26)start=seconds*.35+projected*.65;
  }
  if(fillMotion){fillMotion.cancel();fillMotion=null}
  progressKey=key;progressAt=now;baseTime=start;
  played.style.transform='scaleX('+ratio+')';
  if(moving){
    const ahead=Math.min(1.2,duration-start);
    if(ahead>0)fillMotion=played.animate([
      {transform:'scaleX('+clamp(start/duration,0,1)+')'},
      {transform:'scaleX('+clamp((start+ahead)/duration,0,1)+')'}
    ],{duration:ahead*1000,easing:'linear',fill:'both'});
  }
}
