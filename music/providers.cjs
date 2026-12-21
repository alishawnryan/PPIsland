'use strict';
const {neteaseLrc,qqLrc}=require('./timeline.js');
function providerURL({provider,id}){
  if(provider==='netease'&&/^\d{1,16}$/.test(id))
    return 'https://music.163.com/api/song/lyric?id='+id+'&lv=-1&tv=-1&kv=-1';
  if(provider==='qq'&&/^[A-Za-z0-9]{14}$/.test(id))
    return 'https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid='+id+'&format=json&g_tk=5381&platform=yqq&inCharset=utf8&outCharset=utf8&nobase64=0';
  throw Error('Invalid track ID');
}
async function fetchLyrics(track){
  const qq=track.provider==='qq';
  const r=await fetch(providerURL(track),{
    signal:AbortSignal.timeout(7000),redirect:'error',
    headers:{Referer:qq?'https://y.qq.com/':'https://music.163.com/'}
  });
  if(!r.ok)throw Error('HTTP '+r.status);
  const str=await r.text();
  if(str.length>2097152)throw Error('Unexpected reply');
  if(qq)return qqLrc(str);
  return neteaseLrc(JSON.parse(str));
}
module.exports={providerURL,fetchLyrics};
