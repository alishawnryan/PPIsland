'use strict';
// Names are local. Only Intl knows civil-time offsets and DST. Never store
// offsets or derive tomorrow/yesterday by subtracting two displayed hours.
const WorldTime=(()=>{
  const limit=5,cache=new Map();
  const clean=value=>value.toLowerCase().normalize('NFKD').replace(/[\s_./'\u0300-\u036f-]+/g,'');
  const favorites=['America/New_York','Europe/London','Asia/Tokyo','Asia/Shanghai','America/Los_Angeles',
    'Asia/Singapore','Europe/Paris','Australia/Sydney','Asia/Dubai','Asia/Seoul','Asia/Hong_Kong','Asia/Bangkok',
    'America/Toronto','Europe/Berlin','Asia/Kolkata','Asia/Taipei','America/Chicago','Europe/Moscow','UTC'];
  // Multiple cities can share one time zone. Save a distinct city ID to
  // preserve the label a user chose, even if they later change home region.
  const extra=[
    ['UTC','ZZ','协调世界时','UTC','GMT 世界标准时间'],
    ['Beijing','CN','北京','Asia/Shanghai','北京时间'],
    ['Shenzhen','CN','深圳','Asia/Shanghai'],['Guangzhou','CN','广州','Asia/Shanghai'],
    ['Hangzhou','CN','杭州','Asia/Shanghai'],['Chengdu','CN','成都','Asia/Shanghai'],
    ['San_Francisco','US','旧金山','America/Los_Angeles','三藩市'],
    ['Seattle','US','西雅图','America/Los_Angeles'],['Las_Vegas','US','拉斯维加斯','America/Los_Angeles'],
    ['Boston','US','波士顿','America/New_York'],['Washington_DC','US','华盛顿','America/New_York','华盛顿特区'],
    ['Miami','US','迈阿密','America/New_York'],['Houston','US','休斯敦','America/Chicago','休斯顿'],
    ['Dallas','US','达拉斯','America/Chicago'],['Montreal','CA','蒙特利尔','America/Toronto'],
    ['New_Delhi','IN','新德里','Asia/Kolkata'],['Mumbai','IN','孟买','Asia/Kolkata'],
    ['Abu_Dhabi','AE','阿布扎比','Asia/Dubai'],['Manchester','GB','曼彻斯特','Europe/London'],
    ['Munich','DE','慕尼黑','Europe/Berlin'],['Frankfurt','DE','法兰克福','Europe/Berlin'],
    ['Osaka','JP','大阪','Asia/Tokyo'],['Hanoi','VN','河内','Asia/Ho_Chi_Minh'],
    ['Wellington','NZ','惠灵顿','Pacific/Auckland']
  ];
  let places,byId;
  function catalogue(){
    if(places)return places;
    const zh=new Intl.DisplayNames(['zh-CN'],{type:'region'}),en=new Intl.DisplayNames(['en'],{type:'region'});
    const list=clockCities.split('\n').map(row=>{
      const [id,country,city,alias]=row.split(' ');
      return {id,country,city,zone:id,alias};
    });
    for(const [id,country,city,zone,words] of extra)list.push({id,country,city,zone,words});
    const aliases={GB:'uk 英格兰',US:'usa',AE:'阿联酋',KR:'南韩',CN:'中国大陆'};
    for(const item of list){
      const {country,id,zone,city,words,alias}=item;
      item.region=country==='ZZ'?'UTC':zh.of(country);
      const area=id==='America/New_York'?'美东 纽约时间':id==='America/Los_Angeles'?'美西 洛杉矶时间':'';
      item.keys=[city,id,id.split('/').pop(),zone,alias,words,area,item.region,en.of(country),country,aliases[country]].filter(Boolean).map(clean);
      item.rank=favorites.includes(id)?favorites.indexOf(id):favorites.length;
    }
    places=list.sort((a,b)=>a.rank-b.rank);
    byId=new Map(places.map(p=>[p.id,p]));
    return places;
  }
  function search(text){
    const key=clean(text.trim());
    const all=catalogue();
    if(!key)return all;
    const result=[[],[],[]];
    for(const item of all){
      let score=3;
      for(const part of item.keys){
        if(part===key){score=0;break}
        if(part.startsWith(key))score=Math.min(score,1);
        else if(part.includes(key))score=Math.min(score,2);
      }
      if(score<3)result[score].push(item);
    }
    return result.flat();
  }
  const options={year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'};
  function formatter(item){
    if(cache.has(item.zone))return cache.get(item.zone);
    let fmt=null;
    for(const zone of [item.zone,item.alias]){
      if(!zone)continue;
      try{fmt=new Intl.DateTimeFormat('en-CA',{...options,timeZone:zone});break}catch{}
    }
    // Scrolling through the catalogue shouldn't retain hundreds of ICU objects.
    if(cache.size>=40)cache.delete(cache.keys().next().value);
    cache.set(item.zone,fmt);
    return fmt;
  }
  function restore(raw){
    if(!raw)return [];
    try{
      const ids=JSON.parse(raw);
      if(!Array.isArray(ids)||!ids.length)return [];
      catalogue();
      const result=[];
      for(const id of new Set(ids)){
        const item=byId.get(id);
        if(item&&formatter(item))result.push(item);
        if(result.length===limit)break;
      }
      return result;
    }catch{return []}
  }
  const ordinal=f=>Date.UTC(+f.year,parseInt(f.month,10)-1,+f.day)/86400000;
  function at(city,instant){
    const fmt=formatter(city);
    if(!fmt)return null;
    const f=Object.fromEntries(fmt.formatToParts(instant).map(p=>[p.type,p.value]));
    return {time:f.hour+':'+f.minute,ordinal:ordinal(f),date:f.month+'月'+f.day+'日'};
  }
  function difference(days){return ['前天','昨天','','明天','后天'][days+2]||''}
  return {limit,search,at,restore,ordinal,difference};
})();
