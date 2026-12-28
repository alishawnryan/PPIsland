// Draw the landscapes once, away from the animation loop. The two faces share
// a horizon but have independent palettes, light, terrain and cover artwork.
function duoLandscape(ice,cover=false){
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
  const w=canvas.width=cover?500:2048,h=canvas.height=cover?500:1280;
  let seed=ice?307:113;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const grad=(a,b,c,d,stops)=>{
    const brush=g.createLinearGradient(a,b,c,d);
    stops.forEach(([t,col])=>brush.addColorStop(t,col));return brush;
  };
  const fill=(brush,x=0,y=0,ww=w,hh=h)=>{g.fillStyle=brush;g.fillRect(x,y,ww,hh)};
  const glow=(x,y,rx,ry,col)=>{
    g.save();g.translate(x,y);g.scale(rx,ry);
    const a=g.createRadialGradient(0,0,0,0,0,1);
    a.addColorStop(0,col);a.addColorStop(1,col.slice(0,7)+'00');
    fill(a,-1,-1,2,2);g.restore();
  };
  const at=cover?.69:.735,water=Math.floor(h*at);
  const x=(cover?.55:ice?.163:.848)*w,y=(cover?.344:ice?.298:.40)*h;
  const r=(cover?ice?.084:.148:ice?.033:.061)*h;
  fill(grad(0,0,0,water,ice?[[0,'#081630'],[.44,'#194677'],[.82,'#649ecd'],[1,'#e1f3ff']]:
    [[0,'#130f1b'],[.43,'#42222c'],[.79,'#b95733'],[1,'#ffc278']]));
  glow(x,y,h*.62,h*.65,ice?'#66cbff68':'#ff702d83');
  glow(x,water*.89,h*.58,h*.58,ice?'#5addff5e':'#ff981aa2');
  glow(w*.48,h*.06,w*.54,h*.66,ice?'#030d2888':'#05091a9a');
  for(let i=0;i<(cover?124:620);i++){
    const sx=w*random(),sy=water*random(),a=random()**4*(1-sy/water);
    g.globalAlpha=a;fill('#ffffff',sx,sy,random()*1.6+.7,1.8);
    if(a>.72)glow(sx,sy,6,6,'#ffffffa0');
  }
  g.globalAlpha=1;
  if(ice){
    // Multiple fine paths along the edge of the aurora.
    g.save();g.scale(w,h);g.globalCompositeOperation='screen';
    for(let i=0;i<210;i++){
      const k=i/210;
      g.beginPath();g.moveTo(-.08,.51-k*.38);
      g.bezierCurveTo(.15,.12-k*.25,.27,.65-k*.5,.70,.08-k*.14);
      g.quadraticCurveTo(.95,-.24-k*.3,1.09,.46-k*.25);
      g.strokeStyle=grad(0,0,1,.12,[[0,'#8bffe1'],[.25,'#61eaff'],[.55,'#3c88fd'],[.77,'#d39fff'],[1,'#aceaff']]);
      g.lineWidth=.002;g.globalAlpha=.21*(1-k)**4*(.24+.76*Math.min(1,k*25));g.stroke();
    }
    g.restore();
  }else{
    g.save();g.translate(x,y);g.rotate(.53);
    for(const [at,wide] of [[-.13,.08],[-.04,.27],[.09,.044],[.24,.025]]){
      const a=(at-wide/2)*h,b=(at+wide/2)*h;
      fill(grad(a,0,b,0,[[0,'#ffb45600'],[.45,'#ffb45613'],[1,'#ffb45603']]),a,-h,b-a,h*2);
    }g.restore();
  }
  glow(x,y,r*4,r*4,ice?'#acf7ff73':'#ffb02dd9');
  glow(x,y,r*1.8,r*1.8,ice?'#c1ecff9a':'#ffc125aa');
  g.fillStyle=grad(x,y-r,x,y+r,[[0,'#fffef1'],[1,ice?'#bde9ff':'#ffbe54']]);
  g.beginPath();g.arc(x,y,r,0,7);g.fill();
  for(let i=0;i<52;i++){
    const k=random();
    glow(w*random(),h*(.31+.39*k),w*(.015+.18*random()),h*(.00045+random()*.006),ice?'#f1e8ff1c':'#ffe09b24');
  }
  const low=ice?['#6588b4','#426795','#244874','#102d53','#081a36']:['#c86332','#91432b','#612428','#371525','#200e1a'];
  for(let layer=0;layer<5;layer++){
    const points=Array.from({length:w+1},(_,i)=>{
      const z=i/w,e=Math.abs(z-(ice?.53:.46))*2;
      const hills=ice?.058*Math.sin(z*15+layer*2)+.022*Math.sin(34*z-layer)+.009*Math.cos(80*z+layer):
        .052*Math.sin(10*z+layer*1.19)+.018*Math.cos(22*z-1.3*layer);
      return water-h*(.067-.031*layer+e*(.187-.006*layer)+hills);
    });
    if(ice)for(let n=8;n<w;n*=2){
      const span=Math.ceil(w/n);let v=random()-.5;
      for(let j=0;j<w;j+=span){
        const next=random()-.5;
        for(let k=0;k<span&&k+j<=w;k++)points[k+j]+=(v+(next-v)*k/span)*h*.12*(8/n)**.78;
        v=next;
      }
    }
    g.beginPath();g.moveTo(0,water);
    for(let i=0;i<=w;i++)g.lineTo(i,points[i]);
    g.lineTo(w,water);g.closePath();
    g.fillStyle=grad(0,h*.40,0,water,[[.03,low[layer]],[1,layer<2?(ice?'#c5e5ed':'#ffb960'):low[layer]]]);g.fill();
    g.save();g.clip();
    if(ice){
      for(let i=0;i<w;i+=2){
        const slope=(points[Math.min(w,i+8)]-points[i])/8;
        if(Math.abs(slope)<.23||slope*(x-i)<0)continue;
        const d=random()*.012*h+Math.min(.04,Math.abs(slope)*.02)*h;
        g.globalAlpha=(layer>2?.08:.34)*random();g.fillStyle='#dfefff';
        g.beginPath();g.moveTo(i,points[i]-2);g.lineTo(i+5,points[i]);g.lineTo(i-d*.7,points[i]+d);g.fill();
      }
    }
    g.globalAlpha=1;
    glow(x,y,h*.46,h*.46,ice?'#adcaff47':'#ff9c4055');g.restore();
    if(!ice){g.strokeStyle='#ffb24a5e';g.lineWidth=1.35;g.stroke()}
  }
  g.save();g.translate(0,water*1.69);g.scale(1,-.69);
  g.drawImage(canvas,0,0,w,water,0,0,w,water);g.restore();
  fill(grad(0,water,0,h,[[0,ice?'#447eab54':'#eb73333b'],[.55,ice?'#0c2348c8':'#240f22cd'],[1,ice?'#06122b':'#130d19']]),0,water,w,h-water);
  for(let i=0;i<(cover?670:4000);i++){
    const z=random(),sy=water+(h-water)*z,dx=(random()-.5)*(r*2+h*.36*z);
    g.globalAlpha=(1-z)*random()*.56;
    if(i%3)fill(ice?'#9acceb':'#ffad65',w*random(),sy,w*random()*.032,.7);
    else fill(ice?'#ebffff':'#ffe3a0',x+dx,sy,r*.49*random(),1.2);
  }
  g.globalAlpha=1;
  if(!cover){
    fill(grad(0,0,0,h,[[0,'#02081977'],[.48,'#080e1b17'],[.83,'#070f1d4a'],[1,'#08091087']]));
  }
  const pix=g.getImageData(0,0,w,h);
  for(let i=0;i<pix.data.length;i+=4){
    const n=(random()-.5)*(cover?14:9);
    pix.data[i]+=n;pix.data[i+1]+=n;pix.data[i+2]+=n;
  }
  g.putImageData(pix,0,0);return canvas;
}
