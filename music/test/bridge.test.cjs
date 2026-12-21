const test=require('node:test'),assert=require('node:assert/strict');
const {listen}=require('../bridge.cjs');
test('本机联调需要随机路径，不向其他来源开放，样稿和歌词分开加载',async t=>{
  const hub=await listen({preview:'<body>demo</body>',watch:send=>{
    send({key:'provider:1',position:777,track:{name:'星'},playing:false},[{at:50,text:'光'}]);return ()=>{};
  }});
  t.after(()=>hub.close());
  const page=await fetch(hub.url);
  assert.match(await page.text(),/data-follow/);
  assert.equal(page.headers.get('cache-control'),'no-store');
  assert.equal((await fetch(new URL('/',hub.url))).status,404);
  const src=new URL('state',hub.url);
  assert.equal((await fetch(src,{headers:{Origin:'https://example.org'}})).status,403);
  assert.equal((await fetch(src,{method:'POST'})).status,405);
  const res=await fetch(src);
  assert.equal(res.headers.get('access-control-allow-origin'),null);
  const payload=await res.json();
  assert.equal(payload.state.position,777);assert.equal(payload.cues[0].at,50);
  const again=await (await fetch(src+'?v='+payload.v)).json();
  assert.equal(again.cues,undefined);
});
