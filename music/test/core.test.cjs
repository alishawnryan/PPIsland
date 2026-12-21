const assert = require('node:assert/strict');
const test = require('node:test');
const {parseLrc, lineAt, matchPlaying, neteaseLrc, qqLrc, Clock}=require('../timeline.js');
test('歌名相同也要核对歌手，物理曲目用平台 ID 区分',()=>{
  const song=(artist,id)=>({track:{name:'月',artists:[{name:artist}],id,duration:50220}});
  const list=[song('乙',4),song('甲',55)];
  assert.deepEqual(matchPlaying(list,'月 - 甲'),{name:'月',artist:'甲',id:'55',duration:50220,provider:'netease'});
  assert.equal(matchPlaying(list,'月 - 丙'),null);
  assert.equal(matchPlaying([...list,song('甲',6)],'月 - 甲'),null);
});
test('多个时间标记、毫秒偏移、重复与空行',()=>{
  const c=parseLrc('\ufeff[offset:+150]\n[00:12.345][00:06.50]海\n[00:01.0]光\n[00:18.02]\n[00:61.30]错');
  assert.deepEqual(c.map(x=>[x.at,x.text]),[[850,'光'],[6350,'海'],[12195,'海'],[17870,'']]);
  assert.equal(lineAt(c,849),-1);
  assert.equal(lineAt(c,6350),1);
  assert.equal(lineAt(c,21000),3);
  assert.equal(lineAt(c,1000),0);
});
test('网易云缺词、纯音乐和数据异常不会复用上一首',()=>{
  const lrc={lyric:'[00:01.111]雪'};
  assert.equal(neteaseLrc({code:200,lrc})[0].at,1111);
  for(const body of [{code:403,lrc},{code:200,nolyric:true,lrc},{code:200,uncollected:true},{code:200,lrc:{lyric:'fail'}}])
    assert.deepEqual(neteaseLrc(body),[]);
});
test('QQ 音乐支持明文、Base64、JSONP，并拒绝错误响应',()=>{
  const text='[ti:测试]\n[00:01.234]云 &amp; 雨\n[00:12.98]晴';
  const data={code:0,retcode:0,lyric:Buffer.from(text).toString('base64')};
  const expected=[{at:1234,text:'云 & 雨'},{at:12980,text:'晴'}];
  assert.deepEqual(qqLrc(JSON.stringify({...data,lyric:text})),expected);
  assert.deepEqual(qqLrc('MusicJsonCallback_lrc('+JSON.stringify(data)+');'),expected);
  assert.deepEqual(qqLrc(JSON.stringify({...data,retcode:-1})),[]);
  for(const bad of ['{}','malformed','x({});alert(1)','{"code":0,"lyric":"?!"}'])assert.deepEqual(qqLrc(bad),[]);
});
test('真实进度优先，暂停停表，跳转/切歌立即重定位，失联后不再假唱',()=>{
  const c=new Clock();
  const tick=(t,id,ms,playing)=>c.observe(t,id,ms,playing);
  assert.equal(tick(0,'A',1000,true),1000);
  assert.equal(tick(350,'A',null,true),1350);
  assert.equal(tick(400,'A',1400,false),1400);
  assert.equal(tick(9000,'A',null,false),1400);
  assert.equal(tick(9100,'A',48200,true),48200);
  assert.equal(tick(9400,'A',900,true),900);
  assert.equal(tick(15400,'A',null,true),null);
  assert.equal(tick(15500,'B',null,true),null);
});
