function scatter(){
  const surface=$('#stars'), width=innerWidth, height=innerHeight;
  const dpr=Math.min(devicePixelRatio||1,2);
  surface.width=Math.round(width*dpr);surface.height=Math.round(height*dpr);
  let seed=839;
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647};
  const pen=surface.getContext('2d');
  pen.scale(dpr,dpr);
  for(let i=0;i<Math.floor(width*height/1850);i++){
    const x=width*random(),h=random(),y=height*h*.52;
    const r=.15+.8*random()**3;
    pen.fillStyle='rgba(253,251,255,'+(.15+.82*random())*(1-h*h)+')';
    pen.beginPath();pen.arc(x,y,r,0,Math.PI*2);pen.fill();
    if(i%38===0){
      pen.fillRect(x-2.8,y-.29,5.6,.58);pen.fillRect(x-.29,y-3.7,.58,7.4);
    }
  }
}
if(!document.body.hasAttribute('data-desktop')){
  scatter();
  window.addEventListener('resize',scatter,{passive:true});
}
function drawWave(){
  const bars=Array.from({length:87},(_,i)=>{
    const t=i/86,amp=Math.pow(Math.sin(t*Math.PI),.46);
    const variation=Math.sin(.63*i+.4)*Math.sin(.29*i+1.4);
    const h=3+amp*(Math.abs(variation)*16+5*Math.cos(i*3.82)**2+2*Math.cos(i*.96)**2);
    return `<rect x="${i*3.6}" y="${(14-h/2).toFixed(1)}" rx="1.12" width="2.22" height="${h.toFixed(1)}"/>`;
  }).join('');
  const wave=`<svg viewBox="0 0 312 28" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>`;
  $('#wave').innerHTML=wave+wave;
}
drawWave();
