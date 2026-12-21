'use strict';
// The same timestamp parser is bundled into the file:// preview.
const Timeline=(()=>{
  const compact=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s/&、,·]+/g,'');
  function matchPlaying(list,title){
    if(!Array.isArray(list)||!title)return null;
    const matches=new Map();
    for(const row of list){
      const t=row?.track;
      if(!t?.name||!Array.isArray(t.artists)||!Number.isFinite(t.duration)||t.duration<=0||!/^\d+$/.test(t.id))continue;
      const artist=t.artists.map(a=>a?.name).filter(Boolean).join(' / ');
      if(!artist||compact(t.name+' - '+artist)!==compact(title))continue;
      matches.set(t.id,{provider:'netease',id:String(t.id),duration:t.duration,name:t.name,artist});
    }
    return matches.size===1?[...matches.values()][0]:null;
  }
  function unescapeText(str){
    return str.replace(/&(apos|quot|amp|lt|gt|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi,(s,k)=>{
      if(k[0]==='#'){
        const code=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1));
        return code<=0x10ffff?String.fromCodePoint(code):s;
      }
      return {quot:'"',apos:"'",amp:'&',lt:'<',gt:'>',nbsp:' '}[k.toLowerCase()];
    });
  }
  function parseLrc(raw){
    if(typeof raw!=='string'||raw.length>1048576)return [];
    const offset=Number(raw.match(/\[offset:\s*([+-]?\d{1,6})\s*\]/i)?.[1]||0);
    const entries=[];
    for(const row of raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/)){
      const stamp=/\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g;
      const times=[...row.matchAll(stamp)];
      if(!times.length)continue;
      const text=unescapeText(row.replace(stamp,'').replace(/<\d+:\d\d[.:]\d+>/g,'').trim());
      for(const [,min,sec,ms=''] of times){
        const at=Math.max(0,Number(min)*60000+Number(sec)*1000+Number(ms.padEnd(3,'0'))-offset);
        entries.push({at,text});
      }
    }
    if(!entries.some(e=>e.text))return [];
    return entries.sort((a,b)=>a.at-b.at);
  }
  function lineAt(lines,ms){
    if(!Number.isFinite(ms))return -1;
    let l=0,r=lines.length;
    while(l<r){const m=(l+r)>>>1;if(lines[m].at<=ms)l=m+1;else r=m}
    return l-1;
  }
  function neteaseLrc(data){
    if(data?.code!==200||data.nolyric||data.uncollected)return [];
    return parseLrc(data.lrc?.lyric);
  }
  function qqLrc(body){
    try{
      const data=JSON.parse(body.trim().replace(/^(?:MusicJsonCallback_lrc|jsonCallback)\s*\(([\s\S]*)\);?$/,'$1'));
      if(data.code!==0||Number(data.retcode||0)!==0||typeof data.lyric!=='string')return [];
      let raw=unescapeText(data.lyric);
      if(!raw.includes('[')){
        const bytes=Uint8Array.from(atob(raw.replace(/\s/g,'')),c=>c.charCodeAt(0));
        raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      }
      return parseLrc(raw);
    }catch{return []}
  }
  class Clock {
    observe(now,id,pos,running){
      if(this.id!==id){this.id=id;this.position=null;this.running=false}
      if(Number.isFinite(pos)&&pos>=0){
        this.position=pos;
        this.sample=now;
      }else if(this.position!==null){
        if(this.running)this.position+=Math.max(0,now-this.tick);
        if((this.running||running)&&now-this.sample>2500)this.position=null;
      }
      this.tick=now;
      this.running=running;
      return this.position;
    }
  }
  return {parseLrc,lineAt,matchPlaying,neteaseLrc,qqLrc,Clock,compact};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Timeline;
