const test=require('node:test'),assert=require('node:assert/strict');
const {listen}=require('../bridge.cjs');
function post(url,body,origin=new URL(url).origin){
  return fetch(url,{method:'POST',headers:{'Content-Type':'application/json','Origin':origin,'X-PP-Island':'1'},body:JSON.stringify(body)});
}
test('联调只允许同源对当前网易云歌曲执行明确的播放、暂停和切歌动作',async t=>{
  const calls=[];
  const hub=await listen({preview:'<body></body>',watch:send=>{
    send({key:'netease:22:56000',track:{name:'雪'},playing:false,seekable:true},[]);
    const stop=()=>{};
    stop.control=async (a,r)=>{calls.push(a==='seek'?[a,r]:a);return true};
    return stop;
  }});
  t.after(()=>hub.close());
  const url=new URL('control',hub.url);
  const req={key:'netease:22:56000',action:'play'};
  assert.equal((await post(url,req)).status,409);
  await fetch(new URL('state',hub.url));
  assert.equal((await post(url,req,'https://example.org')).status,403);
  assert.equal((await post(url,{...req,action:'other'})).status,400);
  assert.equal((await post(url,{...req,key:'netease:23:56000'})).status,409);
  assert.equal((await fetch(url,{method:'POST',body:'{}'})).status,403);
  assert.deepEqual(calls,[]);
  for(const action of ['play','pause','prev','next']){
    assert.equal((await post(url,{...req,action})).status,200);
  }
  assert.deepEqual(calls,['play','pause','prev','next']);
  for(const ratio of [-.1,1.1,'0.4',null]){
    assert.equal((await post(url,{...req,action:'seek',ratio})).status,400);
  }
  assert.equal((await post(url,{...req,action:'seek',ratio:.47})).status,200);
  assert.deepEqual(calls.at(-1),['seek',.47]);
});
test('联调尺寸预设能跨端口恢复，只允许合法、有限的尺寸与预设列表',async t=>{
  let saved=null;
  const prefs={read:()=>saved,write:value=>{saved=value}};
  const sizes={width:548,height:252,radius:28,top:12};
  const config={current:sizes,custom:[{...sizes,name:'办公'}]};
  const hub=await listen({preview:'<body></body>',prefs});
  t.after(()=>hub.close());
  const url=new URL('layout',hub.url);
  assert.equal((await post(url,{...config,current:{...sizes,width:0}})).status,400);
  assert.equal((await post(url,{...config,custom:[{name:'空'}]})).status,400);
  assert.equal((await post(url,config)).status,200);
  const hub2=await listen({preview:'<body></body>',prefs});
  t.after(()=>hub2.close());
  assert.deepEqual(await (await fetch(new URL('layout',hub2.url))).json(),config);
});
