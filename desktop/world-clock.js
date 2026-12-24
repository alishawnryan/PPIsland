'use strict';
// A subview of the home module. It never changes the native hit region, the
// compact summary, the user's home layout or the weather location.
function createWorldClock(){
  const key=moduleKey+'.world-clocks.v1';
  let chosen=[];
  try{chosen=WorldTime.restore(localStorage.getItem(key))}catch{}
  const homeHeader=homePage.querySelector('header');
  const panel=document.createElement('section');
  panel.id='worldClock';panel.hidden=true;
  panel.setAttribute('aria-label','世界时钟');
  panel.innerHTML='<header><h2>世界时钟</h2><span id="zoneCount" class="minor"></span>'+
    '<span role="status" id="zoneNote"></span><button class="plain" id="zoneDone">完成</button></header>'+
    '<div class="zoneBar"><label>'+icon('search')+
    '<input type="search" id="zoneQuery" aria-label="搜索城市、国家或时区" placeholder="搜索城市、国家或时区" autocomplete="off" maxlength="80" spellcheck="false"></label>'+
    '<span id="baseZone"></span></div><div class="scroller" id="zoneList" role="group" aria-label="可选城市"></div>';
  homePage.append(panel);
  const input=$('#zoneQuery'),list=$('#zoneList'),note=$('#zoneNote');
  const batch=14;
  let results=[],limit=0,primary,now,rendered='',baseLabel='';
  function reading(city){
    const value=WorldTime.at(city,now);
    if(!value)return null;
    const delta=value.ordinal-primary.ordinal;
    return {...value,relative:WorldTime.difference(delta),delta};
  }
  function tooltip(city,r){
    return [city.city,city.region,r.date,r.time,r.relative,city.zone].filter(Boolean).join(' · ');
  }
  function updateList(reset=false,append=false){
    if(panel.hidden)return;
    if(reset){
      limit=batch;list.scrollTop=0;
      const matches=WorldTime.search(input.value);
      results=input.value.trim()?matches:[...chosen,...matches.filter(city=>!chosen.includes(city))];
    }
    const full=chosen.length===WorldTime.limit;
    $('#zoneCount').textContent=chosen.length+' / '+WorldTime.limit;
    $('#baseZone').textContent=baseLabel+' '+primary.time;
    note.textContent=full?'已满，点已选城市移除':'';
    const start=append?limit:0;
    if(append)limit+=batch;
    const shown=results.slice(start,limit);
    const html=shown.map((city,i)=>{
      const r=reading(city),added=chosen.includes(city);
      if(!r)return '';
      const verb=added?'移除':'添加';
      const title=escapeHtml(verb+' '+tooltip(city,r));
      return '<button type="button" class="zoneChoice" data-city="'+city.id+'" data-index="'+(start+i)+
        '" aria-pressed="'+added+'" aria-label="'+escapeHtml(verb+' '+city.city+' '+city.region+' '+r.time)+
        '" title="'+title+'"'+(full&&!added?' disabled':'')+'>'+
        '<b>'+escapeHtml(city.city)+'</b><small>'+escapeHtml(city.region)+'</small>'+
        (r.relative?'<em>'+r.relative+'</em>':'')+'<time>'+r.time+'</time>'+
        '<i>'+icon(added?'check':'plus')+'</i></button>';
    }).join('');
    if(append){
      list.insertAdjacentHTML('beforeend',html);
      rendered+=html;return;
    }
    if(html===rendered&&list.childElementCount)return;
    const focused=list.contains(document.activeElement)?document.activeElement.dataset.city:null;
    const top=list.scrollTop;
    list.innerHTML=html||'<p>没有匹配的城市，试试国家名或英文名</p>';rendered=html;
    if(focused)Array.from(list.children).find(el=>el.dataset.city===focused)?.focus({preventScroll:true});
    list.scrollTop=top;
  }
  function toggle(city){
    if(!city||!reading(city))return;
    const added=chosen.includes(city);
    if(!added&&chosen.length>=WorldTime.limit)return;
    const next=added?chosen.filter(c=>c!==city):[...chosen,city];
    try{localStorage.setItem(key,JSON.stringify(next.map(c=>c.id)))}
    catch{note.textContent='未能保存，请重试';return}
    chosen=next;
    // Keep the list still while picking multiple cities from one country.
    // Once full, bring all saved cities into view so a slot is easy to free.
    if(chosen.length===WorldTime.limit){input.value='';updateList(true)}
    else if(!added&&input.value.trim()){input.focus({preventScroll:true});input.select()}
    renderHome(true);
  }
  function close(focus=false){
    if(panel.hidden)return;
    if(document.activeElement===input)input.blur();
    input.value='';panel.hidden=true;
    homeHeader.hidden=homeGrid.hidden=false;
    list.replaceChildren();rendered='';results=[];
    if(focus)homeGrid.querySelector('[data-widget=clockTile]')?.focus({preventScroll:true});
  }
  function open(){
    if(!sizePanel.hidden)closeSizes();
    homeHeader.hidden=homeGrid.hidden=true;
    renderHome(true);
    panel.hidden=false;input.value='';
    updateList(true);
    input.focus({preventScroll:true});
    if(!reduce.matches)panel.animate([{opacity:.4,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:155,easing:softOut});
  }
  $('#zoneDone').onclick=()=>close(true);
  input.onfocus=()=>{editing=true;pausedHover()};
  input.onblur=()=>{editing=false};
  input.oninput=()=>updateList(true);
  input.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229)return;
    if(e.key==='ArrowDown'||e.key==='Enter'){
      e.preventDefault();e.stopPropagation();
      const item=list.querySelector('button:not(:disabled)');
      if(e.key==='ArrowDown')item?.focus();
      else if(item&&input.value.trim()&&item.getAttribute('aria-pressed')==='false'){
        item.click();
      }
    }
  };
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||panel.hidden||!sizePanel.hidden||e.isComposing||e.keyCode===229)return;
    e.preventDefault();e.stopPropagation();
    if(input.value){input.value='';updateList(true);input.focus({preventScroll:true})}
    else close(true);
  },true);
  list.addEventListener('scroll',()=>{
    if(limit<results.length&&list.scrollTop+list.clientHeight>=list.scrollHeight-52){
      updateList(false,true);
    }
  },{passive:true});
  list.onclick=e=>{
    const row=e.target.closest('button[data-index]');
    if(!row||row.disabled)return;
    toggle(results[+row.dataset.index]);
  };
  const watch=new MutationObserver(()=>{
    if(page!=='home'||mode!=='open'||!sizePanel.hidden)close();
  });
  watch.observe(dock,{attributes:true,attributeFilter:['data-page','data-mode']});
  watch.observe(sizePanel,{attributes:true,attributeFilter:['hidden']});
  function render(instant,base,enabled){
    now=instant;primary=base;
    baseLabel=forecast?.zone&&!forecast.auto?forecast.label||forecast.zone.split('/').pop().replaceAll('_',' '):'本地';
    if(!enabled.includes('clockTile'))close();
    const wide=chosen.length>=2&&enabled.length>2&&(enabled[0]==='clockTile'||enabled.at(-1)==='clockTile');
    homeGrid.classList.toggle('wideClock',wide);
    if(!panel.hidden)updateList();
    if(!chosen.length||!enabled.includes('clockTile'))return '';
    const labels=[baseLabel+' '+primary.time];
    let cells='<div class="cityNow mainClock"><b>'+icon('clockTile')+escapeHtml(baseLabel)+'</b><time>'+base.time+'</time></div>';
    for(const city of chosen){
      const r=reading(city);
      if(!r)continue;
      labels.push(tooltip(city,r));
      cells+='<div class="cityNow" data-place="'+city.id+'" title="'+escapeHtml(tooltip(city,r))+'">'+
        '<b>'+escapeHtml(city.city)+'</b><time>'+r.time+(r.delta?'<sup>'+r.relative+'</sup>':'')+'</time></div>';
    }
    return '<button class="homeTile withZones" data-widget="clockTile" aria-label="管理时区，'+
      escapeHtml(labels.join('，'))+'" title="管理时区"><div class="clockStrip" style="--places:'+(chosen.length+1)+'">'+
      cells+'</div><i class="manageZones">'+icon(chosen.length===WorldTime.limit?'sliders':'plus')+'</i></button>';
  }
  return {open,render};
}
