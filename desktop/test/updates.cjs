'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM});
 try{
  for(const demo of [false,true]){
   const v=await browser.newPage({viewport:{width:568,height:690},offline:true});
   const errors=[];v.on('pageerror',e=>errors.push(e.message));v.setDefaultTimeout(2200);
   const send=data=>v.evaluate(m=>emit(m),data);
   const last=()=>v.evaluate(()=>sent.filter(a=>a.type.startsWith('update')).at(-1)?.type);
   if(!demo)await v.addInitScript(()=>{
    window.sent=[];window.chrome=window.chrome||{};
    const bus=window.chrome.webview=new EventTarget();
    bus.postMessage=m=>sent.push(m);
    window.emit=data=>bus.dispatchEvent(new MessageEvent('message',{data}));
   });
   await v.goto(pathToFileURL(demo?path.resolve(__dirname,'../../PP灵动岛-UI精修样稿.html'):path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html')).href);
   await v.waitForTimeout(460);
   if(!demo)await send({type:'settings'});else await v.keyboard.press(',');
   const tab='#sizeTitle [data-value=updates]';
   assert.equal(await v.locator(tab).count(),1,'Missing update settings');
   await v.click(tab);
   if(!demo){
    assert.equal(await last(),'updateStatus');
    const stage=(state,more={})=>send({type:'updateState',state,current:'0.4.6',...more});
    await stage('idle');
    await v.click('#updatePrimary');assert.equal(await last(),'updateCheck');
    await stage('checking');assert.ok(await v.isDisabled('#updatePrimary'));
    await stage('latest');assert.match(await v.textContent('#updatePanel'),/最新/);
    const offer={version:'0.4.7',notes:'示例版本说明\n<img src=x> 仅供测试',length:3145728};
    await stage('available',offer);assert.equal(await v.locator('#updatePanel img').count(),0);
    assert.match(await v.textContent('#updatePanel'),/0\.4\.7/);
    await v.click('#updatePrimary');assert.equal(await last(),'updateDownload');
    await stage('downloading',{...offer,percent:36});await v.click('#updateCancel');
    assert.equal(await last(),'updateCancel');
    await stage('error',{message:'下载文件校验失败'});assert.match(await v.textContent('#updatePanel'),/校验失败/);
    await v.click('#updatePrimary');assert.equal(await last(),'updateCheck');
    await stage('ready',offer);await v.click('#updatePrimary');assert.equal(await last(),'updateInstall');
    await stage('latest');await v.waitForTimeout(170);
    await v.screenshot({path:path.resolve(__dirname,'../obj/update-settings.png'),clip:{x:0,y:0,width:568,height:558},omitBackground:true});
   }else{
    await v.click('#updatePrimary');
    await v.waitForFunction(()=>document.querySelector('#updatePanel').textContent.includes('演示'));
   }
   for(const width of [568,480,396,360]){
    await v.setViewportSize({width,height:690});
    assert.ok(await v.evaluate(()=>{const p=document.querySelector('#sizePanel');return p.clientWidth>=p.scrollWidth-1&&p.getBoundingClientRect().right+1>=p.querySelector('[data-do=cancelSize]').getBoundingClientRect().right}),'settings overflow '+width);
   }
   assert.deepEqual(errors,[]);await v.close();
  }
  console.log('Update controls, no automatic download, retry, progress, install, offline preview, four widths passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
