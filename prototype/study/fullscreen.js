function restingShape(lock){
  if(maxed)return 'edge';
  if(scene!=='music')return 'idle';
  const value=sizes.current.display;
  return lock&&value==='open'?'compact':value;
}
function hoverBridge(){
  if(maxed)return 2;
  const y=sizes.current.display==='edge'?draft.edge.top:draft.compact.top;
  return Math.max(0,liveBox.top-y);
}
let peekTimer;
function cancelPeek(){clearTimeout(peekTimer);peekTimer=0}
function peekEdge(){
  if(!maxed||mode!=='edge'&&!(mode==='compact'&&peekTimer))return false;
  if(peekTimer)return true;
  mode='compact';draw();
  peekTimer=setTimeout(()=>{
    peekTimer=0;
    if(maxed&&mode==='compact'&&hovered&&sizePanel.hidden&&!drag)openPage(visibleModules[0],{hover:true});
  },2000);
  return true;
}
function leaveEdge(){
  cancelPeek();
  if(maxed&&mode==='compact'&&!drag&&sizePanel.hidden){rest(false);return true}
  return false;
}

function setFullscreen(enabled,reenter=false,hide=false){
  body.classList.toggle('gameHidden',!!hide);
  const entering=enabled&&(!maxed||reenter);
  maxed=enabled;
  body.classList.toggle('fullscreen',maxed);
  dock.style.setProperty('--full-y',(2/(window.devicePixelRatio||1))+'px');
  if(entering){
    // A stationary pointer or a focused editor must not leave an expanded
    // panel over the video. Keep drafts and any active share in memory.
    closeZoom();hideNames();darken();
    if(!sizePanel.hidden)closeSizes();
    rest(true);
  }else if(!maxed&&sizePanel.hidden){
    cancelPeek();
    if(mode==='edge'||mode==='compact'||mode==='idle'){
      if(sizes.current.display==='open')openPage(visibleModules[0],{hover:true});
      else rest(false);
    }
  }
}
