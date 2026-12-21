'use strict';
// Ink-cut coast. The two sizes share contours, so the art survives the capsule morph.
module.exports=()=>{
  let seed=123047;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const ridge=(points,noise)=>{
    let d='M0 '+points[0];
    for(let i=1;i<=120;i++){
      const x=i/120*(points.length-1),index=Math.floor(x);
      const y=points[index]+((points[index+1]||points[index])-points[index])*(x-index);
      d+='L'+2*i+' '+(y+(rand()-.5)*noise).toFixed(1);
    }
    return d+'V240H0Z';
  };
  const ripples=Array.from({length:128},(_,i)=>{
    const r=rand(),x=i%3?145+(rand()-.48)*(15+65*r):rand()*240;
    return 'M'+x.toFixed(1)+' '+(145+92*r).toFixed(1)+'h'+(rand()*17+2).toFixed(1);
  }).join('');
  return `<svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="sunset" x1="0.37" x2="0.5" y1="0" y2="1">
        <stop stop-color="#67394f"/><stop offset=".18" stop-color="#d85c58"/>
        <stop offset=".38" stop-color="#ff9865"/><stop offset=".6" stop-color="#ffd88b"/>
        <stop offset="1" stop-color="#773344"/>
      </linearGradient>
      <linearGradient id="water" x2="0.14" y2="1">
        <stop stop-color="#ffb172"/><stop offset=".4" stop-color="#f27258"/><stop offset="1" stop-color="#402843"/>
      </linearGradient>
      <radialGradient id="halo"><stop stop-color="#fffbc6"/><stop offset=".4" stop-color="#ffd581" stop-opacity=".63"/><stop offset="1" stop-color="#ff8668" stop-opacity="0"/></radialGradient>
      <filter id="dust" x="0%" y="0%" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".52" numOctaves="2" stitchTiles="stitch"/></filter>
      <path id="spark" d="M133 145L157 145 175 240 106 240Z"/>
    </defs>
    <path fill="url(#sunset)" d="M0 0H240V240H0z"/>
    <circle cx="146" cy="106" r="122" fill="url(#halo)"/>
    <circle cx="146" cy="106" r="43" fill="#fff2c5"/>
    <path fill="#ffd5ae" opacity=".36" d="M0 59l57 7-29 2 68 8-96-5Zm240-35-51 10 32-3-77 13 96-9ZM0 23l93 13-93-8Z"/>
    <path d="${ridge([105,112,108,119,120,130,124,127,112,116,102,95],4)}" fill="#d86455"/>
    <path d="${ridge([86,94,104,107,123,131,136,132,135,127,120],3)}" fill="#944354"/>
    <path d="${ridge([94,110,109,118,126,142,145,135,130,112,108,98],3)}" fill="#522e47"/>
    <path fill="url(#water)" d="M0 144h240v96H0Z"/>
    <use href="#spark" fill="#ffc679" opacity=".24"/>
    <path fill="none" stroke="#ffe29b" stroke-width="1.7" opacity=".69" d="${ripples}"/>
    <path d="M0 103l13 6 15 11 12 2 15 11 12 2 6 6 27 5-31 3-69 3Zm240 20-20 6-17 13-24 4 61 4Z" fill="#31243b"/>
    <path d="M0 119l18 15 23 9 5 6 42 10-47 1 53 9-39 8 75 17-61 1 24 3-27 1 88 24 17 17H0Z" fill="#1a1c30"/>
    <path d="M240 157l-37 9 21 1-39 9 55-2Zm0 36-35 3-7 4-27 3-22 6 55-1-16 4 52-3Z" fill="#352039"/>
    <g fill="#13182a"><path d="M128 184h33l-5 5h-23Zm16-32v30h-15Zm3 6 12 24h-12Z"/><path d="M133 191h24l-16 2 14 1-19 2 15 2-10 2Z" opacity=".72"/></g>
    <path stroke="#3e2330" fill="none" stroke-width="2" stroke-linecap="round" d="M63 71q6-2 10 4 2-6 9-7M86 58q5-1 7 2 3-5 7-4M42 83q4 0 6 3 2-4 6-4"/>
    <path d="M0 0H240V240H0Z" filter="url(#dust)" opacity=".19" style="mix-blend-mode:soft-light"/>
  </svg>`;
};
