'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {DesktopLink}=require('../link.js');
const raw={title:'风 - 山',playing:true,ratio:.25};
const track={provider:'netease',id:'123',name:'风',artist:'山',duration:120000};
function connect(){
  const out=[],rendered=[];
  let now=0;
  const link=new DesktopLink(m=>out.push(m),(state,cues)=>rendered.push({state,cues}),()=>now);
  return {link,out,rendered,at:t=>now=t};
}
test('桌面版用真实进度定位歌词，同一首只请求一次，暂停后时间冻结',async()=>{
  const {link,out,rendered,at}=connect();
  link.receive({type:'sample',raw,track});
  assert.equal(out.length,1);
  assert.equal(out[0].type,'lyrics');
  assert.equal(out[0].trackId,'123');
  link.receive({type:'reply',id:out[0].id,ok:true,body:JSON.stringify({code:200,lrc:{lyric:'[00:10.00]风\n[00:29.99]山'}})});
  await new Promise(setImmediate);
  at(250);link.receive({type:'sample',raw:{...raw,playing:false},track});
  assert.equal(rendered.at(-1).state.position,30000);
  assert.equal(rendered.at(-1).cues[rendered.at(-1).state.index].text,'山');
  assert.equal(rendered.at(-1).state.playing,false);
  assert.equal(out.length,1);
  at(5000);link.check();assert.equal(rendered.at(-1).state,null);
  link.close();
});
test('红心只操作状态已知、匹配当前播放栏的歌曲，不接受过期命令',async()=>{
  const {link,out,at}=connect();
  link.receive({type:'sample',track,raw});
  const key=link.current.key;
  await assert.rejects(link.heart(key,'old',true),/409/);
  link.receive({type:'sample',track,raw:{...raw,liked:false,heartToken:'one'}});
  assert.equal(link.current.liked,false);
  await assert.rejects(link.heart(key,'one',false),/409/);
  await assert.rejects(link.heart('wrong','one',true),/409/);
  await assert.rejects(link.heart(key,'old',true),/409/);
  assert.equal(out.filter(m=>m.type==='control').length,0);
  const first=link.heart(key,'one',true);
  const like=out.at(-1);
  assert.deepEqual(like,{type:'control',action:'like',heartToken:'one',title:raw.title,id:like.id});
  link.receive({type:'reply',ok:false,id:like.id});
  await assert.rejects(first,/503/);
  assert.equal(link.current.liked,false);
  link.receive({type:'sample',track,raw:{...raw,liked:true,heartToken:'two'}});
  await assert.rejects(link.heart(key,'one',false),/409/);
  const second=link.heart(key,'two',false);
  const unlike=out.at(-1);
  assert.equal(unlike.action,'unlike');
  link.receive({type:'reply',ok:true,id:unlike.id});
  await second;
  at(3300);await assert.rejects(link.heart(key,'two',false),/409/);
  link.close();
});
test('过期歌曲不能控制，下一首等播放器回应后才确认，断线时清空',async()=>{
  const {link,out,rendered,at}=connect();
  link.receive({type:'sample',track,raw});
  const {key}=rendered.at(-1).state;
  await assert.rejects(link.control('prev','stale'));
  await assert.rejects(link.control('bogus',key));
  for(const action of ['play','pause','prev','next']){
    const pending=link.control(action,key);
    const m=out.at(-1);
    assert.equal(m.type,'control');assert.equal(m.action,action);
    assert.equal(m.title,raw.title);
    link.receive({type:'reply',id:m.id,ok:true});
    await pending;
  }
  at(200);link.receive({type:'sample',raw:null});
  assert.ok(rendered.at(-1).state);
  at(1200);link.receive({type:'sample',raw:null});
  assert.equal(rendered.at(-1).state,null);
  await assert.rejects(link.control('play',key));
  link.close();
});
test('网易云换歌后不会显示上一首延迟返回的歌词',async()=>{
  const {link,out,rendered}=connect();
  link.receive({type:'sample',track,raw});
  link.receive({type:'sample',track:{...track,id:'456'},raw});
  link.receive({type:'reply',id:out[0].id,ok:true,body:JSON.stringify({code:200,lrc:{lyric:'[00:01]旧歌'}})});
  await new Promise(setImmediate);
  link.receive({type:'sample',track:{...track,id:'456'},raw});
  assert.equal(rendered.at(-1).state.track.id,'456');
  assert.deepEqual(rendered.at(-1).cues,[]);
  link.close();
});
test('拖动只提交有效进度，绑定歌名，拒绝越界、非数字和过期请求',async()=>{
  const {link,out,rendered}=connect();
  link.receive({type:'sample',raw:{...raw,seekable:true},track});
  const key=rendered.at(-1).state.key;
  for(const bad of [NaN,undefined,Infinity,'0.5',-0.1,1.01])await assert.rejects(link.control('seek',key,bad));
  await assert.rejects(link.control('seek','old',.22));
  for(const ratio of [0,.65,1]){
    const p=link.control('seek',key,ratio),m=out.at(-1);
    assert.equal(m.ratio,ratio);assert.equal(m.title,raw.title);
    link.receive({type:'reply',id:m.id,ok:true});await p;
  }
  link.close();
});
test('从托盘启动能直接显示进度，冻结时续算，回拖后重新定位',()=>{
  const {link,rendered,at}=connect();
  const sample=(time,ratio,playing)=>{at(time);link.receive({type:'sample',raw:{...raw,ratio,minimized:true,hidden:true,playing,seekable:true},track});return rendered.at(-1).state};
  assert.equal(sample(0,.25,false).position,30000);
  assert.equal(sample(20,.25,true).playing,true);
  assert.equal(sample(5020,.25,true).position,35000);
  assert.equal(sample(5030,.7,true).position,84000);
  assert.equal(sample(6000,.1,false).position,12000);
  assert.equal(sample(8000,.1,false).position,12000);
  link.close();
});
