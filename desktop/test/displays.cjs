'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const ui=path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html');
const sample=path.resolve(__dirname,'../../PP灵动岛-UI精修样稿.html');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM||undefined});
  const errors=[];
  try{
    for(const app of [true,false]){
      const page=await browser.newPage({viewport:{width:568,height:678},offline:true});
      page.setDefaultTimeout(2400);
      page.on('pageerror',e=>errors.push(String(e)));
      if(app)await page.addInitScript(()=>{
        window.chrome=window.chrome||{};
        const bus=window.chrome.webview=new EventTarget();
        window.emit=data=>bus.dispatchEvent(new MessageEvent('message',{data}));
        window.state={type:'displaySettings',pinned:'',current:'screen2',autoEdge:true,
          screens:[{id:'screen1',number:1,width:2560,height:1440,primary:true},
            {id:'screen2',number:2,width:1920,height:1080},
            {id:'screen3',number:3,width:1440,height:2560}]};
        window.sent=[];window.startupEnabled=false;
        bus.postMessage=m=>{
          sent.push(m);
          if(m.type==='startupStatus')emit({type:'startupState',enabled:startupEnabled});
          if(m.type==='setStartup'){
            if(!window.rejectStartup)startupEnabled=m.enabled;
            emit({type:'startupState',enabled:startupEnabled,note:window.rejectStartup?'未能更改开机自启':''});
          }
          if(m.type==='displayConfig')emit(state);
          if(m.type==='setDisplay'){
            if('pinned' in m)state.pinned=m.pinned;
            if('autoEdge' in m)state.autoEdge=m.autoEdge;
            state.current=state.pinned||'screen2';emit(state);
          }
        };
      });
      await page.goto(pathToFileURL(app?ui:sample).href);
      const wait=n=>page.waitForTimeout(n);
      await wait(460);
      if(app)await page.evaluate(()=>emit({type:'settings'}));else await page.keyboard.press(',');
      await wait(245);
      await page.locator('#sizeTitle [data-value=display]').click();
      const startup=page.getByRole('switch',{name:'开机自启',exact:true});
      assert.equal(await startup.getAttribute('aria-checked'),'false');
      await startup.click();
      assert.equal(await startup.getAttribute('aria-checked'),'true');
      await page.locator('#sizeTitle [data-value=keys]').click();
      await page.locator('#sizeTitle [data-value=display]').click();
      assert.equal(await startup.getAttribute('aria-checked'),'true');
      if(app){
        assert.deepEqual(await page.evaluate(()=>sent.filter(m=>m.type==='setStartup')),[{type:'setStartup',enabled:true}]);
        await page.evaluate(()=>{window.rejectStartup=true});
        await startup.click();
        assert.equal(await startup.getAttribute('aria-checked'),'true');
        assert.match(await page.textContent('#startupNote'),/未能更改/);
        await page.evaluate(()=>{window.rejectStartup=false});
      }
      await startup.press('Space');
      assert.equal(await startup.getAttribute('aria-checked'),'false');
      const on=async s=>assert.equal(await page.getAttribute(s,'aria-pressed'),'true');
      await on('#followCursor');
      await page.click('#pinScreen');
      await on('#pinScreen');
      if(app)assert.equal(await page.evaluate(()=>state.pinned),'screen2');
      assert.ok(await page.locator('#screenList button').count()>=2);
      await page.locator('#screenList button').first().click();
      await on('#screenList button:first-child');
      if(app){
        assert.equal(await page.evaluate(()=>state.pinned),'screen1');
        await wait(230);
        await page.screenshot({path:path.resolve(__dirname,'../obj/screen-settings.png'),omitBackground:true});
        await page.evaluate(()=>{state.screens.shift();state.current='screen2';emit(state)});
        assert.match(await page.textContent('#screenNote'),/断开|未连接/);
      }
      await page.click('#followCursor');await on('#followCursor');
      await page.click('#autoShrink');
      assert.equal(await page.getAttribute('#autoShrink','aria-checked'),'false');
      if(app)assert.deepEqual(await page.evaluate(()=>[state.pinned,state.autoEdge]),['',false]);
      for(const width of [568,480,395,360]){
        await page.setViewportSize({width,height:690});
        for(const tab of ['appearance','display','modules','themes','keys','network','updates']){
          await page.locator('#sizeTitle [data-value='+tab+']').click();
          const box=await page.evaluate(()=>{
            const panel=document.querySelector('#sizePanel'),close=panel.querySelector('[data-do=cancelSize]');
            return {fit:panel.scrollWidth<=panel.clientWidth+1,inside:close.getBoundingClientRect().right<=panel.getBoundingClientRect().right,
              bottom:panel.getBoundingClientRect().bottom,limit:innerHeight};
          });
          assert.ok(box.fit&&box.inside,tab+' overflow on '+width);
          if(tab==='display')assert.ok(box.bottom<=box.limit,'General settings cut off at '+width);
        }
      }
      if(app){
        await page.keyboard.press('Escape');
        await page.evaluate(()=>emit({type:'fullscreen',enabled:true}));
        await wait(180);
        assert.equal(await page.getAttribute('#dock','data-mode'),'edge');
        await page.evaluate(()=>emit({type:'search'}));await wait(290);
        assert.equal(await page.getAttribute('#dock','data-page'),'search');
        await page.evaluate(()=>emit({type:'fullscreen',enabled:true,reenter:true}));await wait(210);
        assert.equal(await page.getAttribute('#dock','data-mode'),'edge');
      }
      await page.close();
    }
    assert.deepEqual(errors,[]);
    console.log('Startup consent switch, readback, error handling, monitor selector, fallback, reactivation and offline preview passed.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
