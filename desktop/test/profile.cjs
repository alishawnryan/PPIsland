'use strict';
const path=require('node:path'),fs=require('node:fs'),{chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM,headless:true});
  try{
    const app=path.resolve(__dirname,process.env.PP_UI||'../out/ui'),previous=path.resolve(__dirname,'../obj/v044-check/app/ui');
    const page=await browser.newPage({viewport:{width:568,height:690}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(3000);
    let root=fs.existsSync(path.join(previous,'index.html'))?previous:null;
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.host!=='island.pp.local')return route.abort();
      const name=path.basename(url.pathname);
      if(!root)return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Pre-upgrade</title>'});
      return route.fulfill({path:path.join(root,name),headers:{'cache-control':'no-store'}});
    });
    await page.addInitScript(()=>{
      window.chrome=window.chrome||{};
      const bus=window.chrome.webview=new EventTarget();bus.postMessage=()=>{};
      window.emit=data=>bus.dispatchEvent(new MessageEvent('message',{data}));
    });
    await page.goto('https://island.pp.local/index.html');
    if(root)await page.waitForFunction(()=>document.querySelectorAll('#nav button').length===5);
    const size={width:360,height:222,radius:26,top:8};
    const prior={
      'pp-island.theme.v1':'glacier','pp-island.transparency.v1':'28','pp.pins.v1':'["program1","program2"]',
      'pp-island.sizes.v1':JSON.stringify({current:size,custom:[{...size,name:'小号'}]}),
      'pp.tasks.v1':'[{"id":11,"name":"收快递","done":false,"at":2044000000000,"custom":"test"}, {"future":true}]',
      'future.preference':'sentinel'
    };
    await page.evaluate(data=>{localStorage.clear();for(const [k,v] of Object.entries(data))localStorage.setItem(k,v)},prior);
    root=app;await page.reload();await page.waitForTimeout(510);
    const send=m=>page.evaluate(data=>emit(data),m);
    await send({type:'mailAccount',account:'m1',service:'QQ',address:'long-account-name@example.invalid'});
    await send({type:'mailInbox',account:'m1',validity:'8',unread:3000,last:117,rows:[{uid:'117',title:'今天的邮件',from:'同事',read:false,stamp:Date.now()}]});
    await send({type:'openInbox',account:'m1'});await page.waitForTimeout(320);
    const snap=name=>page.screenshot({path:path.resolve(__dirname,'../obj/'+name+'.png'),omitBackground:true});
    await snap('compactMail45');
    assert.equal(await page.getAttribute('body','data-theme'),'glacier');
    assert.equal(await page.inputValue('#transparency'),'28');
    assert.equal(await page.evaluate(()=>sizes.custom[0].name),'小号');
    assert.ok(await page.evaluate(()=>['#mail header','#providers','#nav'].every(s=>{const n=document.querySelector(s);return n.clientWidth+1>=n.scrollWidth})));
    await page.hover('#nav [data-value=todo]');await page.waitForTimeout(320);
    assert.match(await page.textContent('#tasks'),/收快递/);
    await page.hover('#nav [data-value=auth]');await page.waitForTimeout(290);
    await page.fill('#authSecret','SAMPLE-ONLY');
    await snap('compactBind45');
    await page.hover('#nav [data-value=music]');await page.waitForTimeout(230);
    assert.equal(await page.inputValue('#authSecret'),'');
    assert.deepEqual(await page.evaluate(()=>({...localStorage})),prior);
    await page.unroute('**/*');
    await page.context().setOffline(true);
    await page.goto(pathToFileURL(path.resolve(__dirname,'../../PP灵动岛-UI精修样稿.html')).href);
    await page.waitForTimeout(490);
    await page.hover('#nav [data-value=mail]');await page.waitForTimeout(285);
    await page.click('#mailSwitcher');
    assert.equal(await page.locator('.selectAccount').count(),3);
    await page.hover('#nav [data-value=auth]');await page.waitForTimeout(225);
    assert.ok(await page.isVisible('#authSecret'));
    await page.fill('#authSecret','demo');await page.click('#authLookup');
    assert.match(await page.textContent('#authDigits'),/285316/);
    await page.click('#authMail');await page.fill('#authEmail','demo@example.com');await page.click('#authLookup');
    assert.match(await page.textContent('#authResults'),/031762/);
    assert.deepEqual(errors,[]);
    console.log('Upgrade preferences, minimum size, secret clear on exit, offline mail and dynamic/email code demos passed.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
