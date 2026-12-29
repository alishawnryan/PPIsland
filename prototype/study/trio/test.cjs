'use strict';
// Run after node prototype/study/build.cjs --trio. No native bridge or network required.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const file=pathToFileURL(path.resolve(__dirname,'../../../PP灵动岛-浮岛书签墨滴-交互样稿.html')).href;
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM||undefined});
  const errors=[],network=[];
  async function open(width=1120,height=748,reducedMotion='no-preference'){
    const p=await browser.newPage({viewport:{width,height},offline:true,reducedMotion});
    p.setDefaultTimeout(3000);
    p.on('pageerror',err=>errors.push(err.message));
    p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url().slice(0,100))});
    await p.goto(file);await p.waitForSelector('#dock[data-mode=open]');
    return p;
  }
  try{
    const p=await open(),click=q=>p.locator(q).first().click(),wait=n=>p.waitForTimeout(n);
    const look=t=>click('#reviewTop button[data-look='+t+']');
    const mode=t=>p.waitForSelector('#dock[data-mode='+t+']',{state:'attached'});
    const shape=t=>click('#tryShape [data-form='+t+']');
    const item=t=>p.locator('#nav button[data-value='+t+']');
    const active=t=>p.waitForSelector('#dock[data-page='+t+'] #'+t+'.active',{state:'attached'});
    const select=async t=>{await item(t).hover();await active(t)};
    const liked=()=>p.getAttribute('#songLike','aria-pressed');
    const themes=['lagoon','index','ink'],parts=['mail','search','todo','share','auth','home','music'];
    await click('#songLike');assert.equal(await liked(),'true');
    await click('#music [data-do=next]');assert.equal(await liked(),'false');
    await click('#music [data-do=prev]');assert.equal(await liked(),'true');
    await click('#heart');assert.equal(await p.getAttribute('#dock','data-detail'),'lyrics');
    await click('#heart');await click('#play');assert.equal(await p.evaluate(()=>playing),false);
    await p.locator('#seek').click({position:{x:72,y:9}});
    const stamp=await p.textContent('#now'),captures=[];
    for(const t of themes){
      await look(t);await wait(300);
      assert.equal(await p.getAttribute('body','data-trio'),t);
      assert.equal(await p.getAttribute('#nav','data-motion'),t);
      assert.equal(await liked(),'true');assert.equal(await p.textContent('#now'),stamp);
      captures.push(await p.evaluate(()=>[getComputedStyle(area).background,getComputedStyle($('#play')).background,
        $('#nav [data-value=music] svg').innerHTML,$('#art').dataset.cover,
        getComputedStyle($('#music #wave')).background, getComputedStyle($('[data-bg='+body.dataset.trio+']')).opacity]));
      for(const part of parts){
        await select(part);await wait(309);
        assert.deepEqual(await p.evaluate(()=>$$('.page.active').map(e=>e.id)),[part]);
        assert.equal(await p.locator('.travelling').count(),0);
      }
      const a=await item('music').boundingBox(),z=await item('home').boundingBox();
      await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();
      for(let i=0;i<7;i++){
        const end=i%2?a:z;
        await p.mouse.move(end.x+end.width/2,end.y+end.height/2,{steps:5});
      }
      await active('home');await p.mouse.up();await wait(450);
      assert.deepEqual(await p.evaluate(()=>[page,panelEffects.size,$$('.travelling').length,$$('.page.active').length]),['home',0,0,1]);
      await p.mouse.move(7,66);await wait(260);
      assert.equal(await p.evaluate(()=>nav.hasAttribute('data-labels')),false);
      await look(themes[(themes.indexOf(t)+1)%3]);await active('home');
      await select('music');await wait(320);
      console.log('PASS',t,'7 tabs, drag and reverse, no residual animation, state retained');
    }
    for(let i=0;i<5;i++)assert.equal(new Set(captures.map(c=>c[i])).size,3,'material '+i);
    await look('index');await select('mail');await click('#inbox .letterRow');assert(await p.isVisible('#letter'));
    await select('search');await p.fill('#query','微信');assert.match(await p.innerText('#results'),/微信/);
    await select('todo');await click('#taskTime');assert(await p.isVisible('#schedule'));
    await p.keyboard.press('Escape');await p.fill('#taskText','查看主题样稿');await click('#addTodo .add');
    assert.match(await p.innerText('#tasks'),/查看主题样稿/);
    await select('share');await click('#pickStage .try');assert.match(await p.innerText('#fileBody'),/\.jpg/);
    await select('auth');await p.fill('#authSecret','demo');await p.waitForSelector('#authDigits span');
    await select('music');await wait(300);await shape('compact');await mode('compact');await wait(370);
    const eyes=async x=>{await p.mouse.move(x,445);await wait(130);return p.evaluate(()=>getComputedStyle($('#moonOrb .gaze')).transform)};
    for(const t of themes){
      await look(t);await mode('compact');
      assert(await p.isVisible('#moonOrb.watching'));
      assert.notEqual(await eyes(25),await eyes(1050));
    }
    await click('#showEyes');await look('index');
    assert.equal(await p.getAttribute('#showEyes','aria-checked'),'false');
    assert.equal(await p.locator('#moonOrb.watching').count(),0);
    await p.reload();await mode('open');assert.equal(await p.getAttribute('body','data-trio'),'index');
    assert.equal(await p.getAttribute('#showEyes','aria-checked'),'false');
    await click('#showEyes');await shape('compact');await wait(460);
    await p.mouse.move(560,356);await mode('open');await wait(380);
    await p.mouse.move(16,248);await mode('compact');
    await shape('edge');await wait(360);await mode('edge');await p.mouse.move(560,356);await wait(400);
    await mode('compact');await mode('open');await shape('open');
    await click('#dockSettings');await click('#sizeTitle [data-value=themes]');await click('#themePanel [data-look=ink]');
    await p.keyboard.press('Escape');await p.reload();await mode('open');
    assert.equal(await p.getAttribute('body','data-trio'),'ink');
    assert.equal(await p.getAttribute('#showEyes','aria-checked'),'true');
    console.log('PASS demo controls, eyes on/off, settings, reload, compact and edge');
    for(const [width,height,motion] of [[392,722,'no-preference'],[780,519,'reduce']]){
      const q=await open(width,height,motion);
      for(const t of themes){
        await q.click('#reviewTop button[data-look='+t+']');
        await q.hover('#nav [data-value=todo]');await q.waitForSelector('#todo.active');
        const boxes=await q.evaluate(()=>['#reviewTop','#dock','#reviewBase'].map(s=>{const r=$(s).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}));
        for(const r of boxes)assert(r[0]>=0&&r[2]<=width);
        assert(boxes[0][3]<boxes[1][1]&&boxes[1][3]<boxes[2][1]);
        if(motion==='reduce')assert.equal(await q.locator('.travelling').count(),0);
      }
      await q.close();
    }
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    console.log('PASS small windows, reduced motion, no page errors or external requests');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
