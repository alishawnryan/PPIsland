'use strict';
// Original landscape and paper studies. All coordinates below are local canvas
// coordinates; only the rasterized stills are embedded in the portable HTML.
function paintTrio(id,cover,variant=0){
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
  const W=canvas.width=cover?480:2048,H=canvas.height=cover?480:1280,pi=Math.PI;
  let seed=(cover?17:79)+variant*23;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const TAU=2*pi,range=(a,b)=>a+(b-a)*rand();
  const brushed=(brush,list)=>{
    for(const [at,color] of list)brush.addColorStop(at,color);
    return brush;
  };
  function line(a,b,c,d,list){return brushed(g.createLinearGradient(a,b,c,d),list)}
  function wash(x,y,r,list){return brushed(g.createRadialGradient(x,y,0,x,y,r),list)}
  function fill(color,x=0,y=0,w=W,h=H){g.fillStyle=color;g.fillRect(x,y,w,h)}
  const disc=(x,y,r,c,ry=r)=>{
    g.beginPath();g.ellipse(x,y,r,ry,0,0,TAU);g.fillStyle=c;g.fill();
  };
  function glow(x,y,w,h,c){
    g.save();g.translate(x,y);g.scale(w,h);
    fill(wash(0,0,1,[[0,c],[1,c.slice(0,7)+'00']]),-1,-1,2,2);
    g.restore();
  }
  function path(d,c,stroke=0){
    const p=new Path2D(d);
    if(stroke){g.lineWidth=stroke;g.strokeStyle=c;g.stroke(p)}
    else {g.fillStyle=c;g.fill(p)}
  }
  function local(x,y,angle,scale,fn){
    g.save();g.translate(x,y);g.rotate(angle);g.scale(scale,scale);fn();g.restore();
  }
  function shade(blur,dy,col,fn){
    g.save();g.shadowColor=col;g.shadowOffsetY=dy;g.shadowBlur=blur;fn();g.restore();
  }
  function birds(x,y,s,n,color){
    for(let i=0;i<n;i++){
      local(x+range(-4,4)*s,y+range(-1.35,1.35)*s,range(-.38,.32),s*(.45+.55*rand())/20,
        ()=>path('M-16 -7Q-5 -7 0 -1Q5 -6 16 -5Q5 -4 0 3Q-5 -4 -16 -7',color));
    }
  }
  function grain(strength,fibres=false){
    const raw=g.getImageData(0,0,W,H),px=raw.data;
    for(let i=0;i<px.length;i+=4){
      const d=(rand()+rand()-1)*strength;
      px[i]+=d;px[i+1]+=d;px[i+2]+=d;
    }
    g.putImageData(raw,0,0);
    if(fibres)for(let i=0;i<W*H*.018;i++){
      const x=rand()*W,y=rand()*H;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+range(-4,4),y+range(-2,2));
      g.strokeStyle=rand()>.52?'#5b483316':'#ffffff4f';g.lineWidth=range(.3,1.1);g.stroke();
    }
  }
  function glass(x,y,r,tilt){
    local(x,y,tilt,r/100,()=>{
      disc(0,0,100,wash(21,-17,134,[[0,'#031d2308'],[.47,'#0532342f'],[.68,'#4ab99b3c'],[.82,'#89ffd28a'],[.9,'#dcf6ff44'],[1,'#21a3950a']]));
      g.beginPath();g.arc(0,0,99,0,TAU);g.clip();
      fill(line(-51,-95,40,87,[[0,'#91f7e5c7'],[.09,'#6cefc61b'],[.35,'#093d3b25'],[.69,'#050b262c'],[1,'#a9ffdf77']]),-100,-100,200,200);
      for(const [k,c] of [[0,'#ffffd79d'],[8,'#a0ffe222'],[15,'#8cb8ff55']]){
        local(0,k,.05,1,()=>path('M-98 20C-68 68 -32 84 6 85Q64 87 98 22Q53 117 -5 101Q-73 94 -98 20',c));
      }
      glow(11,68,80,33,'#83ffb954');glow(-57,-72,72,58,'#e1ffff66');
      path('M-67 -51Q-43 -94 10 -89C-48 -104 -96 -44 -67 -51','#eeffffb8');
      path('M-91 -11Q-84 -48 -77 -40C-73 -36 -85 -20 -91 -11','#edffff88');
      path('M50 79Q85 53 93 26Q89 62 50 79','#fffcbdcf');
      g.lineWidth=1.8;g.strokeStyle=line(-82,-73,56,100,[[0,'#ebfff9ef'],[.45,'#00deb46b'],[.65,'#b9ebe644'],[1,'#ffecaada']]);
      g.beginPath();g.arc(0,0,98,0,TAU);g.stroke();
      glow(-47,-76,21,17,'#ffffffea');disc(-48,-76,4,'#fff',2.8);disc(-63,-64,1.6,'#fff');
    });
  }
  function lagoonStage(){
    fill(line(0,0,260,H,[[0,'#0c4d52'],[.36,'#07605c'],[.76,'#02363d'],[1,'#011b24']]));
    glow(540,70,1220,848,'#52ffd5a8');glow(1630,1000,970,688,'#0e8c858a');
    // Water surface refraction: successive shallow ripples, then light shafts.
    g.save();g.globalCompositeOperation='screen';
    for(let i=0;i<110;i++){
      const xx=range(-200,2200),width=range(6,175),h=range(360,1300);
      g.beginPath();g.moveTo(xx,0);g.lineTo(xx+width,0);
      g.lineTo(xx*1.9-420+width*1.6,h);g.lineTo(xx*1.9-420,h);g.closePath();
      g.fillStyle=line(xx,0,xx,h,[[0,'#c9ffe6'],[1,'#a8ffed00']]);
      g.globalAlpha=rand()*.021;g.fill();
    }
    g.restore();
    for(let i=0;i<4000;i++){
      const y=rand()**2*180-30,x=rand()*W;
      const a=range(-.6,.6),w=range(3,125);
      g.globalAlpha=rand()*.084*Math.max(0,1-y/150)*(.35+.65*Math.exp(-(((x-580)/680)**2)));
      g.fillStyle='#e6ffde';g.beginPath();g.ellipse(x,y,w,w*range(.014,.093),a*.13,0,TAU);g.fill();
    }
    g.globalAlpha=1;
    for(let i=0;i<1530;i++){
      const x=W*rand(),y=H*rand(),n=rand()**5;
      g.globalAlpha=.49*n;disc(x,y,.45+rand()*1.8,'#e0fff9');
      if(n>.89)glow(x,y,10,10,'#90fffaa0');
    }
    g.globalAlpha=1;
    // Thin illuminated currents crossing below the island.
    for(let i=0;i<166;i++){
      const t=i/165;
      g.beginPath();g.moveTo(-40,812+500*t);
      g.bezierCurveTo(620,1080+250*t,1180,1370-335*t,2120,528+620*t);
      g.strokeStyle=line(0,900,W,960,[[0,'#8ceecb'],[.41,'#54d6bd'],[.65,'#75e6f4'],[1,'#9bfacb']]);
      g.globalAlpha=(.068+.47*Math.exp(-t*39))*(.54+rand()*.46);g.lineWidth=i<2?1.7:1;g.stroke();
    }
    g.globalAlpha=1;
    for(const orb of [[235,570,102,-.28],[298,410,34,.24],[216,365,12,.05],[400,910,20,-.87],[1770,423,58,.34],[1836,325,15,-.2],[1734,974,118,.32],[1580,862,24,.4],[1655,739,9,-.3],[80,805,10,-.68],[1792,221,6,.33],[2045,689,26,.3]])glass(...orb);
    fill(line(0,0,0,H,[[0,'#002a3270'],[.29,'#001b230a'],[.7,'#00151c00'],[1,'#00151c68']]));
    grain(7);
  }
  function palm(x,y,s,a){
    local(x,y,a,s,()=>{
      path('M-7 3Q4 -68 -14 -131Q12 -72 7 3Z','#092b35');
      for(let i=-4;i<=4;i++)local(-12,-126,i*.49,range(.73,1.1),()=>{
        path('M0 0Q5 -55 57 -66Q28 -56 10 -20L7 -28Q3 -8 0 0','#0d3e39');
        for(let k=0;k<20;k++){
          const t=k/20,q=10*t+47*t*t,b=-110*t+44*t*t;
          path('M'+q+' '+b+'q12 -7 14 -2l-5 -4Z','#103b35');
        }
      });
    });
  }
  function lagoonCover(){
    const sx=[302,173,244][variant];
    fill(line(0,0,0,480,[[0,'#064a6a'],[.46,'#60cfcb'],[.63,'#ebf3b6'],[.64,'#68e5d8'],[.86,'#0f9ea6'],[1,'#075d75']]));
    glow(sx,223,212,245,'#fffbb5ac');disc(sx,219,70,'#fffbd3');
    for(let i=0;i<65;i++)glow(rand()*W,range(110,300),range(9,90),range(1,5),'#e5fffba4');
    for(let i=0;i<950;i++){
      const x=rand()*W,y=range(304,480);g.globalAlpha=rand()*.72;
      fill(Math.abs(x-sx)<range(8,94)?'#fff0aa':rand()<.45?'#18a9ab':'#bbfff7',x,y,range(3,70),range(.6,2));
    }
    g.globalAlpha=1;
    disc(238,344,180,'#feebac',9);disc(232,339,145,'#bdb46b',12);
    for(let i=0;i<130;i++){
      const x=range(103,357),d=1-Math.abs(x-230)/130;
      disc(x,333-rand()*33*d,rand()*18+4,['#022e38','#064c44','#08654c','#298258'][i%4],6+rand()*10);
    }
    palm(165,323,.89,-.25);palm(225,316,1.03,.19);palm(322,331,.62,.44);
    for(let i=0;i<18;i++)disc(range(108,364),range(326,337),rand()*19+3,'#032e31',8);
    birds(350,118,16,6,'#052c3e');grain(17);
  }
  function paperStage(){
    fill(line(0,0,W,H,[[0,'#edddc6'],[.44,'#f7efe0'],[1,'#dcc6a5']]));
    const sheet=(x,y,a,w,h,c,work)=>{
      local(x,y,a,1,()=>{
        shade(35,16,'#41291038',()=>shade(4,3,'#492d1640',()=>fill(c,0,0,w,h)));
        fill('#ffffff65',0,0,w,2);
        g.beginPath();g.rect(0,0,w,h);g.clip();work?.(w,h);
      });
    };
    function grid(w,h,step){
      for(let x=0;x<w;x+=step)fill('#734b3022',x,0,1.2,h);
      for(let y=0;y<h;y+=step)fill('#734b3022',0,y,w,1.2);
    }
    function clip(x,y,a){
      local(x,y,a,1,()=>{
        const shape='M0 23V175a25 25 0 0 1-50 0V30a35 35 0 0 1 70 0V213a45 45 0 0 1-90 0V62';
        shade(5,6,'#341d1360',()=>path(shape,'#725235',8));
        path(shape,line(-75,0,27,0,[[0,'#f9d8a5'],[.5,'#a86931'],[.8,'#eec593'],[1,'#b2754e']]),6);
        path(shape,'#ffecb6',2);
      });
    }
    sheet(-450,234,-.34,845,1190,'#f2bb6c');
    sheet(-340,396,-.27,836,1190,'#ed967f',()=>{
      for(let i=0;i<32;i++)disc(824,30+i*39,8,'#ffedcc');
    });
    sheet(-540,625,-.27,920,1070,'#ffefd9',(w,h)=>{
      grid(w,h,32);
      disc(428,593,366,'#264f5d');disc(469,591,303,'#cf7250');
      for(let i=0;i<8;i++)path('M718 '+(97+22*i)+'q-46 -29-92 0t-92 0','#a64b38',4);
    });
    clip(301,478,-.08);
    sheet(1554,-497,.35,838,804,'#a0c6b2');
    sheet(1600,-448,.25,896,790,'#f7efdc',()=>{
      for(let i=0;i<60;i++)fill('#aa7d5f40',40,75+i*38,840,1.5);
      fill('#d06c5b61',74,0,1.4,790);
    });
    sheet(1490,863,-.23,900,700,'#ada4cb');
    sheet(1554,898,-.23,900,700,'#7fa5b9');
    sheet(1621,870,-.23,610,847,'#efe3c8',(w,h)=>{
      fill('#224551',25,25,w-50,h-50);
      disc(280,280,157,'#ffa474');disc(237,334,119,'#ef664b');
      for(let k=0;k<24;k++)path('M-30 '+(285+12*k)+'q175 -105 314 0t345 0','#f7c597',3);
    });
    local(1750,839,-.51,1,()=>{
      fill('#f9cf78ce',-75,-25,260,67);
      for(let i=0;i<13;i++)fill('#ebba7260',-71+i*19,-25,7,67);
    });
    // Letterpress dot grid and edge shadows leave enough breathing room around the widget.
    for(let x=640;x<=1430;x+=30)for(let y=214;y<1025;y+=30)disc(x,y,1.7,'#83644333');
    fill(line(302,0,1728,H,[[0,'#8465480d'],[.38,'#fff6e22e'],[.80,'#946c3506'],[1,'#7f4e2710']]));
    grain(13,true);
  }
  function paperCover(){
    const palette=[['#f3d5a4','#fb784e','#c7563a','#245659','#0a3945'],
      ['#c2dedf','#ffeea3','#82b1b6','#49718d','#24304d'],['#f4d1af','#ed9e78','#ab638a','#674968','#292d46']][variant];
    const [base,sun,p1,p2,p3]=palette;
    fill(base);
    const cx=[296,169,241][variant];
    disc(cx,196,118,sun);
    for(let i=0;i<8;i++)fill(base,0,193+13*i,W,1.2+i*.43);
    path('M0 197Q87 184 210 291T480 206V480H0Z',p1);
    path('M0 414Q60 366 175 333C303 297 370 177 480 191V480H0Z',p2);
    path('M0 254C95 244 135 327 224 353S345 362 480 321V480H0Z',p3);
    for(let i=0;i<8;i++){
      const y=340+13*i;
      path('M-10 '+y+' Q87 '+(y-72)+' 209 '+(y+2)+' T510 '+(y-14),base,3);
    }
    birds(101,122,18,6,'#172438');
    grain(25,true);
  }
  function noiseLine(count,roughness){
    const a=new Float32Array(count+1);
    for(let s=256;s>=1;s/=2){
      for(let x=0,v=range(-1,1);x<count;x+=s){
        const end=range(-1,1);
        for(let j=0;j<s&&j+x<=count;j++)a[x+j]+=(v+(end-v)*j/s)*Math.pow(s,roughness);
        v=end;
      }
    }
    return a;
  }
  function pine(x,y,s,alpha){
    g.save();g.globalAlpha=alpha;
    g.translate(x,y);g.scale(s,s);g.fillStyle='#171c24';
    g.rotate(range(-.11,.11));
    g.fillRect(-.9,-61,1.8,62);
    for(let n=1;n<23;n++){
      const width=2+n*.55,r=rand(),y=-64+n*2.6;
      g.beginPath();g.moveTo(0,y-5);g.lineTo(width*range(.55,1),y+r*8);
      g.lineTo(-width*range(.45,1),y+range(1,10));g.closePath();g.fill();
    }
    g.restore();
  }
  function ink(){
    const small=cover,scale=W/2048;
    fill(line(0,0,W*.3,H,[[0,'#ede9e3'],[.47,'#e7e6e5'],[.75,'#e4e1da'],[1,'#b2b4b9']]));
    const sx=W*(small?[.65,.35,.52][variant]:.858),sy=H*(small?.32:.286);
    const r=small?72:67;
    glow(sx,sy,2*r,1.98*r,'#fcb19647');
    disc(sx,sy,r,line(sx,sy-r,sx,sy+r,[[0,'#a63228'],[.74,'#de5e45'],[1,'#e58769']]));
    if(!small){
      // A partial wash ring, broken bristle lines along the outer edge.
      for(let i=0;i<165;i++){
        const r=range(748,890),a=range(-3.6,-2.5),end=range(-1.6,-.32);
        g.beginPath();g.ellipse(1060,857,r,r*.82,-.1,a,end);
        g.strokeStyle=rand()<.55?'#212a3607':'#52525906';g.lineWidth=range(.45,2.9);g.stroke();
      }
    }
    for(let n=0;n<6;n++){
      const rough=noiseLine(W,.59),bottom=.56+.11*n;
      const peak=(z,loc,spread)=>Math.exp(-((z-loc)**2)/spread);
      const p=x=>{
        const z=x/W;
        const t=(small?.50:.453)+.093*n;
        const u=small?.21*Math.cos(z*6+n*1.32)+.08*Math.sin(z*4+n):
          .26*peak(z,.086+.047*Math.sin(n*2.2),.005+.001*n)+.24*peak(z,.942+.071*Math.sin(n*1.49),.009)+.04*Math.cos(z*24+n);
        return H*(t-u*(small?.72:1)+.018*Math.sin(26*z+n)+.015*Math.sin(43*z-2*n))+rough[x]*(small?.9:2.45);
      };
      const shades=['#aeb1b5','#93999f','#727783','#535766','#343c46','#141923'];
      const c=shades[n];
      g.beginPath();g.moveTo(0,H);
      for(let x=0;x<W;x++)g.lineTo(x,p(x));
      g.lineTo(W,H);g.closePath();
      g.fillStyle=line(0,H*(bottom-.29),0,H*bottom,[[0,c],[.45,c+'af'],[1,n===5?c:'#e2e0dd']]);g.fill();
      g.save();g.clip();
      for(let j=0;j<(small?650:3800);j++){
        const x=Math.floor(W*rand()),y=p(x),h=range(7,160)*(small?.33:1);
        const dx=h*range(-.32,.08),w=range(2,16)*(small?.4:1);
        path('M'+x+' '+(y-8)+'l'+w+' 3 '+dx+' '+h+'Z',rand()<.63?c+'33':'#fffffb22');
      }
      g.restore();
      if(n>1)for(let j=0;j<(small?56:465);j++){
        const x=Math.floor(rand()*W),y=p(x);
        if(n===5||rand()<.15)pine(x,y+2,range(.07,.31)*(n-1)*(small?.34:1),.07+.126*n);
      }
      if(n<5)for(let i=0;i<(small?5:18);i++){
        const x=rand()*W,y=H*range(bottom-.19,bottom+.022);
        glow(x,y,W*range(.10,.36),range(18,120)*(small?.5:1),'#fffdf8be');
      }
    }
    if(!small){
      glow(1024,940,895,437,'#f0eeeaf0');glow(995,1259,560,344,'#f2f0edc7');
      birds(397,288,30,9,'#363638');birds(1521,380,17,4,'#565153');
      for(const x of [36,130,165,250,1862,1894,1930,2013])pine(x,range(1220,1310),range(1.48,3.79),.89);
    }else{
      birds(152,102,17,6,'#2c2726');
      for(const x of [20,68,83,374,404,447])pine(x,500,range(1.4,3.4),.96);
    }
    grain(small?23:14,true);
  }
  if(id==='lagoon')cover?lagoonCover():lagoonStage();
  if(id==='index')cover?paperCover():paperStage();
  if(id==='ink')ink();
  return canvas;
}
