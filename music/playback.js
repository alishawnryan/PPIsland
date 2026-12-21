'use strict';
// Shared by the browser preview service and the Windows application.
const {Clock,lineAt,compact}=typeof module==='undefined'?Timeline:require('./timeline.js');
class PlaybackFeed{
  constructor(fetcher){
    this.fetch=fetcher;
    this.clock=new Clock();
    this.cache=new Map();
    this.epoch=0;
    this.cues=[];
  }
  load(track,now){
    const generation=this.epoch,key=this.key;
    this.retry=Infinity;
    this.fetch(track).then(result=>{
      if(generation!==this.epoch)return;
      if(!result.length){this.retry=now+30000;return}
      this.cues=result;
      if(this.cache.size>=16)this.cache.delete(this.cache.keys().next().value);
      this.cache.set(key,result);
    }).catch(()=>{if(generation===this.epoch)this.retry=now+10000});
  }
  accept(track,raw,now=performance.now()){
    // Preserve on-screen captions when a local track cannot be resolved. No
    // title searches, guesswork or network requests for this fallback.
    if(!track&&raw?.title&&raw.title.includes(' - ')){
      const i=raw.title.lastIndexOf(' - ');
      track={provider:'caption',name:raw.title.slice(0,i),artist:raw.title.slice(i+3),id:raw.title,duration:null};
    }
    const key=track?[track.provider,track.id,track.duration].join(':'):null;
    if(this.key!==key){
      this.key=key;this.epoch++;this.clock=new Clock();
      this.cues=this.cache.get(key)||[];
      this.retry=0;
      this.anchor=null;
      this.lastRatio=null;
      this.audibleAt=-Infinity;
    }
    if(!track||!raw)return null;
    if(track.provider==='caption'){
      return {track,key,position:null,playing:raw.playing===true,index:-1,matches:null,
        fallback:raw.line?.trim().slice(0,600)||'',measured:false,estimated:false,minimized:!!raw.minimized,
        relative:!raw.minimized&&Number.isFinite(raw.ratio)?Math.max(0,Math.min(1,raw.ratio)):null};
    }
    if(!this.cues.length && now>=this.retry)this.load(track,now);
    const ms=Number.isFinite(raw.ratio)&&raw.ratio>=0&&raw.ratio<=1?Math.round(raw.ratio*track.duration):null;
    let playing=raw.playing===true,position,estimated=false;
    if(raw.minimized&&raw.seekable&&ms!==null&&typeof raw.playing==='boolean'){
      // A background CEF surface may keep reporting the same pixel until it
      // repaints. An actual change (including backwards seek) always wins.
      const a=this.anchor;
      if(!a||ms!==this.lastRatio){
        position=ms;this.lastRatio=ms;
        this.anchor={ms,time:now,running:playing};
      }else{
        position=Math.min(track.duration,Math.round(a.ms+(a.running?Math.max(0,now-a.time):0)));
        estimated=position!==ms;
        if(playing!==a.running)this.anchor={ms:position,time:now,running:playing};
      }
    }else if(raw.minimized){
      // Chromium can keep reporting a frozen fill width while the app is minimized.
      if(raw.audible===true)this.audibleAt=now;
      playing=raw.audible===true||(raw.playing!==false&&now-this.audibleAt<1250);
      const a=this.anchor;
      position=a?Math.min(track.duration,Math.round(a.ms+(a.running?Math.max(0,now-a.time):0))):null;
      if(a&&playing!==a.running)this.anchor={ms:position,time:now,running:playing};
      estimated=position!==null;
    }else{
      this.lastRatio=ms;
      position=this.clock.observe(now,key,ms,playing);
      this.anchor=position===null?null:{ms:position,time:now,running:playing};
      if(playing)this.audibleAt=now;
    }
    const index=lineAt(this.cues,position);
    const direct=typeof raw.line==='string'?raw.line.trim().slice(0,600):'';
    const matches=direct&&index>=0?compact(direct)===compact(this.cues[index].text):null;
    const fallback=(!this.cues.length||position===null)?direct:'';
    return {track,key,position,playing,index,matches,fallback,minimized:!!raw.minimized,estimated,
      seekable:!!raw.seekable,measured:(!raw.minimized||!!raw.seekable&&!estimated)&&ms!==null};
  }
}

if(typeof module!=='undefined'&&module.exports)module.exports={PlaybackFeed};
