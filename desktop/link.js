'use strict';
const DesktopLink=(()=>{
  const Feed=typeof module==='undefined'?PlaybackFeed:require('../music/playback.js').PlaybackFeed;
  const timeline=typeof module==='undefined'?Timeline:require('../music/timeline.js');
  return class DesktopLink{
    constructor(send,render,now=()=>performance.now()){
      this.send=send;this.render=render;this.now=now;this.serial=0;
      this.pending=new Map();
      this.seen=-Infinity;this.current=null;this.title='';
      this.feed=new Feed(async track=>{
        const body=await this.request({type:'lyrics',trackId:track.id},8600);
        return timeline.neteaseLrc(JSON.parse(body));
      });
    }
    request(data,timeout){
      const id=++this.serial;
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{this.pending.delete(id);reject(Error('timeout'))},timeout);
        this.pending.set(id,{resolve,reject,timer});
        try{this.send({...data,id})}
        catch(e){clearTimeout(timer);this.pending.delete(id);reject(e)}
      });
    }
    async control(action,key,ratio){
      if(!this.current||key!==this.current.key||this.now()-this.seen>3200||
        !['play','pause','prev','next','seek'].includes(action))throw Error('409');
      if(action==='seek'&&(!this.current.seekable||!Number.isFinite(ratio)||ratio<0||ratio>1))throw Error('409');
      return this.request({type:'control',action,title:this.title,ratio},4400);
    }
    async heart(key,token,want){
      const s=this.current;
      if(!s||s.key!==key||!token||token!==s.heartToken||this.now()-this.seen>3100||
        typeof want!=='boolean'||s.liked!==!want||!this.title)throw Error('409');
      return this.request({type:'control',action:want?'like':'unlike',title:this.title,heartToken:token},4200);
    }
    receive(data){
      if(data?.type==='reply'){
        const p=this.pending.get(data.id);
        if(!p)return;
        clearTimeout(p.timer);this.pending.delete(data.id);
        if(data.ok)p.resolve(data.body);else p.reject(Error(data.stale?'409':'503'));
        return;
      }
      if(data?.type!=='sample')return;
      const {raw,track}=data,now=this.now();
      if(!raw&&now-this.seen<850)return;
      if(raw)this.seen=now;
      this.title=raw?.title||'';
      const state=this.feed.accept(track,raw,now);
      if(!state&&!this.current)return;
      if(state&&typeof raw?.liked==='boolean'&&raw.heartToken){
        state.liked=raw.liked;state.heartToken=raw.heartToken;
      }
      this.current=state;
      this.render(state,this.feed.cues);
    }
    check(){
      if(this.current&&this.now()-this.seen>3200)this.receive({type:'sample',raw:null});
    }
    close(){
      for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error('closed'))}
      this.pending.clear();
    }
  };
})();
if(typeof module!=='undefined'&&module.exports)module.exports={DesktopLink};
