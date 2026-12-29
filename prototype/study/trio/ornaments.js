// The music page has a small, passive illustration in the space to the right of the lyrics.
// Keep it out of short player views, small windows and detail views.
(()=>{
  const stage=document.createElement('div');
  stage.id='trackEtching';stage.setAttribute('aria-hidden','true');
  const svg=(key,art)=>'<svg data-sketch="'+key+'" viewBox="0 0 220 84" fill="none" stroke="none" focusable="false">'+art+'</svg>';
  const water=Array.from({length:9},(_,i)=>
    '<path d="M-3 '+(60+i*2)+' Q42 '+(56-i)+' 78 '+(65+i*.8)+' T146 '+(57-i*.9)+' T233 '+(52+i*2)+'" stroke-width=".75" stroke-opacity="'+(.4-i*.035)+'"/>').join('');
  const bubbles=[[86,26,5],[122,39,9],[163,20,3]].map(([x,y,r],i)=>
    '<g class="floatMark" style="--delay:-'+(2*i+.3)+'s"><circle cx="'+x+'" cy="'+y+'" r="'+r+'" stroke-opacity=".5" fill="url(#trioGlass)"/>'+
    '<path d="M'+(x-r*.58)+' '+(y-r*.33)+' q'+(r*.18)+' '+(-r*.34)+' '+(r*.47)+' '+(-r*.35)+'" stroke-linecap="round"/></g>').join('');
  const peaks=(points,fog,a)=>{
    let d='M0 84',i=0;
    for(const [x,y] of points){
      if(!i){d+='L'+x+' '+y;i++;continue}
      const [x0,y0]=points[i-1];i++;
      for(let j=x0+1;j<=x;j++){
        const k=(j-x0)/(x-x0),s=y0+k*(y-y0)+Math.sin(j*1.65)*1.12+Math.cos(j*3.21)*.47+Math.cos(j*.64)*.99;
        d+='L'+j+' '+s.toFixed(1);
      }
    }
    return '<path d="'+d+'L220 84Z" fill="url(#'+fog+')" opacity="'+a+'"/>';
  };
  stage.innerHTML=svg('lagoon','<defs><linearGradient id="trioGlass" x2="0.4" y2="1"><stop stop-color="#e2fff6" stop-opacity=".45"/><stop offset=".48" stop-color="#75e0cf" stop-opacity=".03"/><stop offset="1" stop-color="#65edd9" stop-opacity=".21"/></linearGradient></defs><g stroke="#9dfbe8">'+water+bubbles+'</g>')+
    svg('index','<path d="M1 61C41 83 102 70 94 48S60 69 111 59Q131 55 149 36" stroke="#975a37" stroke-linecap="round" stroke-width="1.2" stroke-dasharray="3 4"/>'+
    '<g class="paperGlide" stroke-linejoin="round" stroke="#925336" stroke-width=".9"><path d="m144 31 42-18-15 37-9-14-9 6 2-8Z" fill="#f5a474"/><path d="m144 31 42-18-31 21Z" fill="#ffdfac"/><path d="m153 42 2-8 31-21-24 23Z" fill="#fff2ca"/><path d="m162 36 9 14 15-37Z" fill="#e38660"/></g>')+
    svg('ink','<defs><linearGradient id="trioMist" x2="0" y2="1"><stop stop-color="#fffaf3" stop-opacity=".75"/><stop offset="1" stop-color="#d9d8db" stop-opacity="0"/></linearGradient></defs>'+
    '<circle cx="137" cy="31" r="11.5" fill="#e3614a" opacity=".88"/>'+
    peaks([[0,73],[23,68],[57,48],[68,55],[91,20],[96,29],[103,25],[123,49],[139,38],[150,52],[162,43],[220,73]],'trioMist',.46)+
    peaks([[0,75],[46,63],[67,68],[81,53],[95,65],[123,49],[134,53],[168,31],[172,36],[181,29],[206,63],[220,69]],'trioMist',.54)+
    '<path d="M48 36q6-1 8 3 1-5 7-6m-1-5q5 0 7 3 2-5 6-5" stroke="#fcf6ee" stroke-opacity=".66" stroke-width="1.1"/>');
  document.getElementById('music').prepend(stage);
  if(desktop){
    // Make room for longer lines without timing measurements on the playback tick.
    const words=$('#line .words'),line=$('#line');
    const fit=new ResizeObserver(entries=>{
      for(const entry of entries){
        if(entry.target===line)containerWidth=entry.contentRect.width;
        if(entry.target===words)wordsWidth=entry.contentRect.width;
      }
      stage.classList.toggle('quiet',wordsWidth>containerWidth*.57);
    });
    let containerWidth=0,wordsWidth=0;
    fit.observe(line);fit.observe(words);
  }
})();
