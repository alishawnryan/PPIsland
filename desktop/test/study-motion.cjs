'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM||undefined});
  try{
    const view=await browser.newPage({viewport:{width:1280,height:800},offline:true});
    const errors=[];view.on('pageerror',e=>errors.push(e.message));
    const snap=name=>view.screenshot({path:path.resolve(__dirname,'../obj/'+name+'.png'),clip:{x:342,y:0,width:596,height:305}});
    await view.goto(pathToFileURL(path.resolve(__dirname,'../../PP灵动岛-UI精修样稿.html')).href);
    await view.waitForTimeout(550);
    await view.mouse.move(640,31);
    await view.waitForTimeout(470);
    assert.deepEqual(errors,[]);
    assert.equal(await view.locator('#dock').getAttribute('data-mode'),'open');
    const sample=()=>view.evaluate(()=>{
      const glint=document.querySelector('#flowLight'),spot=document.querySelector('#reflectedLight');
      return {glint:glint?getComputedStyle(glint).transform:null,x:spot?.getBoundingClientRect().x};
    });
    await view.mouse.move(423,132);await view.waitForTimeout(250);
    const left=await sample();
    await view.mouse.move(852,80);await view.waitForTimeout(190);
    const right=await sample();
    await snap('preview-music');
    assert.ok(left.glint&&left.glint!==right.glint,'the offline preview must show moving light');
    assert.ok(right.x-left.x>270,'reflection must follow the pointer');
    await view.click('#play');
    await view.waitForTimeout(200);
    const paused=await sample();
    await view.waitForTimeout(180);assert.equal((await sample()).glint,paused.glint);
    for(const id of ['mail','search','todo','share','todo','search','mail','music','search']){
      const r=await view.locator('#nav [data-value='+id+']').boundingBox();
      await view.mouse.move(r.x+r.width/2,r.y+r.height/2);await view.waitForTimeout(44);
      assert.equal(await view.locator('#dock').getAttribute('data-page'),id);
    }
    await view.waitForTimeout(280);
    await view.mouse.move(833,82);await view.waitForTimeout(380);await snap('preview-search');
    assert.equal(await view.locator('.travelling').count(),0);
    assert.equal(await view.locator('#nav').getAttribute('data-labels'),null);
    assert.deepEqual(errors,[]);
    console.log('Offline preview playback, lighting, hover, menu labels and reversals passed');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
