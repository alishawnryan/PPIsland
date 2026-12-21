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

function setFullscreen(enabled,reenter=false){
  const entering=enabled&&(!maxed||reenter);
  maxed=enabled;
  body.classList.toggle('fullscreen',maxed);
  dock.style.setProperty('--edge-y',(2/(window.devicePixelRatio||1))+'px');
  if(entering&&!drag&&!nativeDialog){
    // A stationary pointer or a focused editor must not leave an expanded
    // panel over the video. Keep drafts and any active share in memory.
    closeZoom();
    if(!sizePanel.hidden)closeSizes();
    rest(true);
  }else if(!maxed){
    cancelPeek();
    if(mode==='edge'||mode==='compact'||mode==='idle')rest(false);
  }
}
