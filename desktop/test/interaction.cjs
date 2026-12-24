'use strict';
// Run against the local app bundle after building. No user profile, accounts or external URLs.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const folder=path.resolve(__dirname,'..','obj');
async function run(browser,prior){
  const file=path.resolve(__dirname,prior?'../obj/v040/ui':'../out/ui','index.html');
  const view=await browser.newPage({viewport:{width:568,height:500},offline:true});
  view.setDefaultTimeout(3500);
  view.on('pageerror',e=>{console.error(e);process.exitCode=1});
  const moon=!prior&&process.argv.includes('--moon');
  await view.addInitScript(moon=>{
    if(moon)localStorage.setItem('pp-island.theme.v1.skin','moon');
    window.chrome=window.chrome||{};window.sent=[];
    const bus=window.chrome.webview=new EventTarget();
    bus.postMessage=m=>sent.push(m);
    window.emit=m=>bus.dispatchEvent(new MessageEvent('message',{data:m}));
  },moon);
  const send=data=>view.evaluate(m=>emit(m),data);
  const shot=name=>view.screenshot({path:path.join(folder,name+'.png')});
  const move=async id=>{
    const r=await view.locator('#nav [data-value='+id+']').boundingBox();
    await view.mouse.move(r.x+r.width/2,r.y+r.height/2);
  };
  const state=async state=>view.waitForFunction(s=>document.getElementById('dock').dataset.mode===s,state);
  try{
    await view.goto(pathToFileURL(file).href);
    if(moon)assert.equal(await view.getAttribute('body','data-skin'),'moon');
    await send({type:'catalog',apps:Array.from({length:161},(_,i)=>({name:'应用 '+i,alias:'App'+i,id:'id'+i,icon:''}))});
    await view.waitForTimeout(470);
    await view.mouse.move(284,28);await state('open');await view.waitForTimeout(500);
    const profiler=await view.context().newCDPSession(view);
    await profiler.send('Performance.enable');
    const readStats=async()=>Object.fromEntries((await profiler.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
    const before=await readStats();
    const report=await view.evaluate(async()=>{
      const times=[],frames=[],labels=['mail','search','todo','share','todo','search','mail','music'];
      let before=0;
      for(let i=0;i<96;i++){
        for(let n=0;n<3;n++){
          const now=await new Promise(requestAnimationFrame);
          if(before)frames.push(now-before);before=now;
        }
        const el=document.querySelector('#nav [data-value='+labels[i%8]+']');
        const t=performance.now();el.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
        times.push(performance.now()-t);
        if(document.getElementById('dock').dataset.page!==labels[i%8])throw Error('missed '+labels[i%8]);
      }
      times.sort((a,b)=>a-b);frames.sort((a,b)=>a-b);
      return {switches:times.length,handlerTotalMs:+times.reduce((a,b)=>a+b).toFixed(2),p95Ms:+times[90].toFixed(2),frameP95Ms:+frames[Math.floor(frames.length*.95)].toFixed(2)};
    });
    await view.waitForTimeout(410);
    const after=await readStats();
    for(const k of ['LayoutCount','RecalcStyleCount','ScriptDuration','TaskDuration','LayoutDuration','RecalcStyleDuration']){
      const duration=k.endsWith('Duration');
      report[k+(duration?'Ms':'')]=Math.round((after[k]-before[k])*(duration?1000:1));
    }
    console.log(prior?'0.4.0':moon?'moon':'classic',report);
    if(prior)return;
    assert.equal(await view.locator('.page.travelling').count(),0);
    assert.equal(await view.locator('.page.active').getAttribute('id'),'music');
    await view.locator('#play').click();
    assert.equal(await view.evaluate(()=>sent.at(-1).type),'control');
    await view.locator('.byline').click();
    assert.equal(await view.evaluate(()=>sent.at(-1).type),'openPlayer');
    await move('mail');await view.waitForTimeout(400);
    await view.click('#mail [data-do=mailAdd]');
    await view.click('#mailChoices [data-value=QQ]');
    await view.fill('#mailAddress','test@qq.com');await view.fill('#mailSecret','example-code');
    await shot('mail-form');
    await view.click('[data-do=mailConnect]');
    assert.equal(await view.evaluate(()=>sent.at(-1).type),'mailConnect');
    assert.equal(await view.inputValue('#mailSecret'),'');
    await send({type:'mailAccount',service:'QQ',account:'abc',address:'test@qq.com'});
    const inbox={type:'mailInbox',account:'abc',validity:'5',last:7,unread:2,rows:[{uid:'7',from:'小林',address:'test@invalid',title:'已收到今天的设计稿',read:false,stamp:Date.now()},{uid:'6',from:'<input>',title:'<script>bad()</script>',stamp:Date.now()-1000,read:false}]};
    await send(inbox);
    assert.equal(await view.locator('#inbox input,#inbox script').count(),0);
    assert.match(await view.textContent('#unread'),/2/);
    await shot('mail-list');
    await view.locator('.letterRow').first().click();
    assert.equal(await view.evaluate(()=>sent.at(-1).type),'mailRead');
    await send({type:'mailBody',account:'abc',uid:'7',validity:'5',body:'你好\n<img src=x> 收件箱'});
    assert.equal(await view.evaluate(()=>sent.at(-1).type),'mailSeen');
    assert.equal(await view.locator('#letter img').count(),0);
    assert.match(await view.textContent('#letter p'),/收件箱/);
    inbox.rows[0].read=true;inbox.unread=1;await send(inbox);
    await view.click('[data-do=mailBack]');
    assert.match(await view.textContent('#unread'),/1/);
    await view.click('#markRead');await view.click('#markRead');
    assert.equal(await view.evaluate(()=>sent.at(-1).type),'mailAll');
    await view.mouse.move(4,422);
    await state('compact');await view.waitForTimeout(500);
    inbox.rows.unshift({uid:'8',from:'<input>',title:'新邮件提醒',read:false,fresh:true,stamp:Date.now()});
    inbox.unread=2;inbox.last=8;await send(inbox);
    await state('notice');
    assert.equal(await view.locator('#noticeSlot input').count(),0);
    assert.match(await view.textContent('#noticeSlot'),/新邮件提醒/);
    await send({type:'collapse'});await state('compact');
    await send({type:'fullscreen',enabled:true});await state('edge');await view.waitForTimeout(420);
    const edge=await view.locator('#dock').boundingBox();
    assert.equal(Math.round(edge.y),2);
    await view.mouse.move(284,4);await state('compact');
    await view.waitForTimeout(1080);await state('compact');
    await view.mouse.move(400,315);await state('edge');await view.waitForTimeout(1200);
    await state('edge');await view.mouse.move(284,4);await state('compact');
    await view.waitForTimeout(1850);
    assert.equal(await view.locator('#dock').getAttribute('data-mode'),'compact');
    await state('open');await view.waitForTimeout(380);
    assert.equal(await view.locator('#dock').getAttribute('data-page'),'music');
    await shot('music-preview');
    console.log('Background action, mail, escaping, pointer, fullscreen and cancel/re-enter passed');
  }catch(e){await shot('failed-ui');throw e}finally{await view.close()}
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM||undefined});
  try{if(process.argv.includes('--compare'))await run(browser,true);await run(browser,false)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
