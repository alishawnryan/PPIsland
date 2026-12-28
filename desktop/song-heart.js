// Keep captions and the NetEase play-bar heart separate. Live state is never stored in the demo favorites.
const songHeart=(()=>{
  const button=document.createElement('button');
  button.id='songLike';button.type='button';button.className='icon';
  button.innerHTML=icon('heart');
  $('#music .meta').after(button);
  let track=null,pending=null,last='';
  function sync(state=track){
    track=state;
    const known=!following||Boolean(state?.heartToken&&state.key===liveKey&&typeof state.liked==='boolean');
    const liked=following?known&&state.liked:fav.has(idx);
    const busy=!!pending;
    const label=!following?(liked?'取消喜欢':'喜欢这首歌')+' · 仅演示':
      busy?'等待网易云确认':!known?liveKey?'暂时无法读取网易云红心，请检查客户端':'等待网易云播放':
      (liked?'取消喜欢':'喜欢这首歌')+' · 网易云音乐';
    const signature=label+known+liked+busy;
    if(signature===last)return;
    last=signature;
    button.disabled=!known||busy;
    button.title=label;button.setAttribute('aria-label',label);
    if(known)button.setAttribute('aria-pressed',String(liked));
    else button.removeAttribute('aria-pressed');
    button.setAttribute('aria-busy',String(busy));
  }
  function pop(){
    if(!reduce.matches)button.querySelector('svg').animate([
      {transform:'scale(.76)'},{transform:'scale(1.24)',offset:.36},{transform:'scale(1)'}
    ],{duration:310,easing:'cubic-bezier(.2,.7,.26,1)'});
  }
  button.addEventListener('click',async()=>{
    if(button.disabled||pending)return;
    if(!following){
      const want=!fav.has(idx);
      if(want)fav.add(idx);else fav.delete(idx);
      sync();pop();flash(want?'模拟喜欢 · 未修改网易云':'已取消模拟喜欢');return;
    }
    if(!track?.heartToken||track.key!==liveKey||typeof track.liked!=='boolean')return;
    const {key,heartToken}=track,want=!track.liked;
    pending=heartToken;sync();
    try{
      await desktopLink.heart(key,heartToken,want);
      if(track?.heartToken!==heartToken||key!==liveKey)return;
      // The native acknowledgement requires the requested state on the same player bar.
      track.liked=want;
      pop();flash(want?'已在网易云点喜欢':'已在网易云取消喜欢');
    }catch(e){
      if(track?.heartToken===heartToken)flash(e.message==='409'?'歌曲状态已变化，请重试':'网易云未确认，请检查登录和红心状态');
    }finally{pending=null;sync()}
  });
  sync();
  return {sync};
})();
