'use strict';
// Exercise actual saved order, automatic hover, tray, and explicit shortcuts
// with an isolated renderer and synthetic data only.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM});
  try{
    const p=await browser.newPage({viewport:{width:568,height:815},offline:true});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(2600);
    await p.addInitScript(()=>{
      window.chrome=window.chrome||{};window.log=[];
      const bus=window.chrome.webview=new EventTarget();bus.postMessage=m=>log.push(m);
      window.emit=m=>bus.dispatchEvent(new MessageEvent('message',{data:m}));
    });
    const send=(type,m={})=>p.evaluate(data=>emit(data),{type,...m});
    const wait=ms=>p.waitForTimeout(ms),state=()=>p.evaluate(()=>[dock.dataset.mode,dock.dataset.page]);
    const snapshot=(key,h=80)=>p.screenshot({path:path.resolve(__dirname,'../obj/compact51-'+key+'.png'),omitBackground:true,clip:{x:0,y:0,width:568,height:h}});
    await p.goto(pathToFileURL(path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html')).href);
    const order=['music','mail','search','todo','share','auth','memory','translate','home'];
    const setFirst=async(id,enabled=order,width=306)=>{
      await p.mouse.move(8,414);
      await p.evaluate(({id,enabled,order,width})=>{
        localStorage.setItem('pp-island.modules.v1',JSON.stringify({menu:{order:[id,...order.filter(k=>k!==id)],enabled}}));
        localStorage.setItem('pp-island.sizes.v1',JSON.stringify({custom:[],current:{width:536,height:258,radius:30,top:12,compact:{width,height:width===160?32:46,top:12,radius:16,stroke:0}}}));
      },{id,enabled,order,width});
      await p.reload();await wait(470);
      assert.deepEqual(errors,[]);
    };
    for(const id of ['home',...order.slice(0,-1)]){
      await setFirst(id);
      assert.deepEqual(await state(),['compact',id]);
      const mini=p.locator('#mini');
      assert.equal(await mini.getAttribute('data-primary'),id);
      assert.equal(await p.isVisible('#miniArt'),id==='music');
      if(id!=='music')assert.ok(await mini.locator('#compactSummary').isVisible());
      if(id==='home')assert.match(await mini.innerText(),/\d\d:\d\d/);
      if(id==='search'){await send('shortcuts',{keys:{search:288},conflicts:[]});assert.match(await mini.innerText(),/Alt/)}
      if(id==='share'){
        await send('screenshots',{items:[{id:'p',name:'PP-20260101-103001-123-a12345678901.png',size:200,kind:'file'}]});
        assert.ok(await p.evaluate(()=>log.some(m=>m.type==='pictureVisibility'&&m.preview)));
        const src=await p.evaluate(()=>{
          const c=document.createElement('canvas'),g=c.getContext('2d');
          const bg=g.createLinearGradient(0,0,300,150);bg.addColorStop(0,'#ef8843');bg.addColorStop(1,'#7160ba');
          g.fillStyle=bg;g.fillRect(0,0,300,150);return c.toDataURL();
        });
        await send('picture',{id:'p',src});
        assert.ok(await mini.locator('img').isVisible());
      }
      await snapshot(id);
      await p.mouse.move(284,26);await wait(290);
      assert.deepEqual(await state(),['open',id]);
      await p.hover('#nav [data-value='+(id==='music'?'todo':'music')+']');
      await p.mouse.move(6,415);await wait(380);
      assert.deepEqual(await state(),['compact',id]);
      await send('expand');await wait(290);
      assert.deepEqual(await state(),['open',id]);
      await send('collapse');await wait(290);
    }
    await setFirst('music',['mail','home']);
    assert.deepEqual(await state(),['compact','mail']);
    await send('music');await wait(300);assert.deepEqual(await state(),['open','music']);
    await send('collapse');await wait(300);assert.deepEqual(await state(),['compact','mail']);
    await setFirst('home',order,160);
    assert.equal(await p.locator('#mini').evaluate(el=>el.offsetWidth),160);
    await snapshot('small');
    await send('fullscreen',{enabled:true});await wait(350);assert.equal((await state())[0],'edge');
    await p.mouse.move(284,4);await wait(280);assert.deepEqual(await state(),['compact','home']);
    await p.mouse.move(4,470);await send('fullscreen',{enabled:false});await wait(300);
    await send('settings');await p.click('#sizeTitle [data-value=modules]');await p.click('[data-layout=summary]');
    await p.click('[data-module=clockTile]');await wait(280);await snapshot('settings',715);
    await p.keyboard.press('Escape');await p.mouse.move(2,456);
    await p.reload();await wait(500);
    assert.doesNotMatch(await p.innerText('#mini'),/\d\d:\d\d/);
    await p.mouse.move(284,26);await wait(320);
    assert.ok(await p.isVisible('#home [data-widget=clockTile]'));
    assert.deepEqual(errors,[]);
    console.log('Seven compact layouts, preferred entry, shortcuts, collapsed preview, hidden tabs and independent home layouts passed.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
