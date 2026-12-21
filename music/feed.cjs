'use strict';
const fs=require('node:fs'),path=require('node:path'),readline=require('node:readline');
const {spawn}=require('node:child_process');
const {matchPlaying}=require('./timeline.js');
const {PlaybackFeed}=require('./playback.js');
const {fetchLyrics}=require('./providers.cjs');
class Feed extends PlaybackFeed{
  constructor(fetcher=fetchLyrics){super(fetcher)}
}
function currentTrack(){
  const file=path.join(process.env.LOCALAPPDATA,'NetEase','CloudMusic','webdata','file','playingList');
  let stamp='',title='',track=null,checkAfter=0;
  return raw=>{
    if(!raw?.title)return null;
    if(title===raw.title&&performance.now()<checkAfter)return track;
    checkAfter=performance.now()+900;
    try{
      const info=fs.statSync(file);
      const version=info.mtimeMs+':'+info.size;
      if(version!==stamp||title!==raw.title){
        if(info.size>64*1024*1024)return null;
        const {list}=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
        track=matchPlaying(list,raw.title);
        stamp=version;title=raw.title;
      }
      return track;
    }catch{stamp='';track=null;return null}
  };
}
function monitor(callback,interactive=false){
  const reader=spawn(path.join(__dirname,'PlayerTransport.exe'),interactive?['--stream','--controls']:['--stream'],{windowsHide:true,stdio:[interactive?'pipe':'ignore','pipe','ignore']});
  const match=currentTrack(),feed=new Feed();
  const lines=readline.createInterface({input:reader.stdout});
  let lastValid=-Infinity,pending=null,serial=0;
  const finish=success=>{
    if(!pending)return;
    clearTimeout(pending.timer);pending.resolve(success);pending=null;
  };
  reader.stdin?.on('error',()=>finish(false));
  lines.on('line',text=>{
    let raw;
    try{raw=JSON.parse(text)}catch{return}
    if(raw?.ack){if(pending?.id===raw.ack)finish(raw.ok===true);return}
    const track=match(raw);
    if(!raw && performance.now()-lastValid<850)return;
    if(raw)lastValid=performance.now();
    const state=feed.accept(track,raw);
    callback(state,feed.cues);
  });
  reader.on('error',()=>callback(null,[]));
  reader.on('exit',()=>callback(null,[]));
  const stop=()=>{finish(false);lines.close();reader.kill()};
  if(interactive)stop.control=(action,ratio)=>new Promise(resolve=>{
    if(pending||!reader.stdin?.writable||!['play','pause','prev','next','seek'].includes(action))return resolve(false);
    if(action==='seek'){
      if(!Number.isFinite(ratio)||ratio<0||ratio>1)return resolve(false);
      action='seek:'+Math.round(ratio*1000000);
    }
    const id=String(++serial);
    pending={id,resolve,timer:setTimeout(()=>finish(false),4200)};
    reader.stdin.write(id+'|'+action+'\n');
  });
  return stop;
}
module.exports={Feed,currentTrack,monitor};
