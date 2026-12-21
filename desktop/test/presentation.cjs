'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const ui=path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html');
const study=path.resolve(__dirname,'../../PP灵动岛-UI精修样稿.html');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM||undefined});
  const failures=[];
  const test=(ok,note)=>{if(!ok)failures.push(note)};
  try{
    for(const app of [true,false]){
      const p=await browser.newPage({viewport:app?{width:568,height:650}:{width:1080,height:820},offline:true});
      p.on('pageerror',e=>failures.push(e.message));p.setDefaultTimeout(2300);
      if(app)await p.addInitScript(()=>{
        window.chrome=window.chrome||{};
        const bus=window.chrome.webview=new EventTarget();
        window.emit=data=>bus.dispatchEvent(new MessageEvent('message',{data}));
        bus.postMessage=m=>{};
      });
      const wait=ms=>p.waitForTimeout(ms);
      const state=()=>p.getAttribute('#dock','data-mode');
      const alpha=()=>p.locator('#island').evaluate(n=>+getComputedStyle(n).opacity);
      const settings=async()=>{if(app)await p.evaluate(()=>emit({type:'settings'}));else await p.keyboard.press(',');await wait(250)};
      const full=enabled=>p.evaluate(enabled=>emit({type:'fullscreen',enabled}),enabled);
      await p.goto(pathToFileURL(app?ui:study).href);await wait(460);
      if(app){
        await p.mouse.move(284,36);await wait(300);
        await full(true);await wait(280);
        test(await state()==='edge','fullscreen with pointer over open island');
        await p.mouse.move(548,300);await wait(310);
        await full(false);await wait(280);
        test(await state()==='compact','exit fullscreen');
        await p.evaluate(()=>emit({type:'search'}));await p.keyboard.type('abc');
        await full(true);await wait(260);
        test(await state()==='edge','fullscreen from active search');
        await full(false);await wait(260);
      }
      await settings();
      const range=p.locator('#transparency');
      test(await range.count()===1,'missing transparency control '+(app?'app':'preview'));
      if(!await range.count()){await p.close();continue}
      await range.focus();await p.keyboard.press('Home');
      for(let j=0;j<3;j++)await p.keyboard.press('PageUp');
      const val=Number(await range.inputValue());
      await wait(180);
      test(val>0&&Math.abs(await alpha()-(1-val/100))<.01,'live island opacity');
      test(await p.locator('#sizePanel').evaluate(n=>+getComputedStyle(n).opacity===1&&n.scrollHeight<=n.clientHeight+1),'settings readability and height');
      await p.screenshot({path:path.resolve(__dirname,'../obj/opacity-'+(app?'desktop':'study')+'.png'),omitBackground:true});
      await p.keyboard.press('Escape');await p.keyboard.press('Escape');await wait(300);
      test(Math.abs(await alpha()-(1-val/100))<.01,'folded opacity');
      await p.reload();await wait(520);
      test(Math.abs(await alpha()-(1-val/100))<.01,'opacity lost on reload');
      if(app){
        await full(true);await wait(300);
        test(Math.abs(await alpha()-(1-val/100))<.01&&await state()==='edge','fullscreen edge opacity');
        await full(false);await wait(300);
        await p.evaluate(()=>emit({type:'music'}));await wait(250);
        test(Math.abs(await alpha()-(1-val/100))<.01,'opacity not restored');
        await p.evaluate(()=>{
          emit({type:'dropped',items:[{kind:'text',name:'文字片段',size:16,id:'a'}]});
          emit({type:'shared',seconds:900,link:'http://127.0.0.1:12345/example/'});
        });
        await wait(300);
        test(await alpha()===1&&await p.locator('#qrButton svg').count()===1,'QR contrast');
        test((await p.textContent('#fileDesc')).includes('复制文字'),'missing text sharing hint');
        await p.evaluate(()=>{emit({type:'ended',items:[]});emit({type:'music'})});
      }
      await settings();await p.locator('#resetTransparency').click();
      await p.reload();await wait(500);
      test(await alpha()===1,'opacity reset failed');
      if(!app){
        await p.evaluate(()=>document.documentElement.requestFullscreen());await wait(260);
        test(await state()==='edge','preview fullscreen was not recognized');
        const edge=await p.locator('#dock').boundingBox();
        test(Math.round(edge.height)===7&&Math.round(edge.y)===2,'wrong preview edge geometry');
        await p.mouse.move(edge.x+edge.width/2,4);await wait(320);
        test(await state()==='compact','touch the line for a preview');
        await p.mouse.move(8,300);await wait(250);
        test(await state()==='edge','preview did not shrink back');
        await p.evaluate(()=>document.exitFullscreen());await wait(300);
        test(await state()==='compact','preview stuck after fullscreen');
      }
      await p.close();
    }
    assert.deepEqual(failures,[]);
    console.log('Desktop and offline transparency, reset and active fullscreen transitions passed');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
