'use strict';
const {monitor}=require('./feed.cjs');
const {fetchLyrics}=require('./providers.cjs');
if(process.argv[2]==='qq'){
  const id=process.argv[3]||'0039MnYb0qxYhV';
  fetchLyrics({provider:'qq',id}).then(lines=>{
    console.log({id,events:lines.length,nonempty:lines.filter(x=>x.text).length,first:lines[0]?.at,last:lines.at(-1)?.at});
    if(!lines.length||!lines.some(x=>x.at>0))process.exitCode=1;
  }).catch(e=>{console.error(e.message,e.cause?.code||'');process.exitCode=1});
}else{
  const begin=performance.now();
  let last='',prev=-1000;
  const stop=monitor((s,cues)=>{
    const t=Math.round(performance.now()-begin);
    const sig=s?[s.key,s.playing,s.index,s.matches,s.measured,s.minimized,cues.length].join('/'):'-';
    if(sig===last && (!s?.playing||t-prev<1800))return;
    last=sig;prev=t;
    console.log(t,s?s.key+(s.minimized?' minimized ':' visible ')+(s.playing?'play':'pause')+' '+s.position+'ms '+(s.measured?'measured':s.estimated?'estimated':'missing')+' '+cues.length+' cues index='+s.index+' start='+cues[s.index]?.at+' captionMatch='+s.matches:'waiting');
  });
  setTimeout(stop,Math.max(2,Math.min(120,+process.argv[2]||10))*1000);
}
