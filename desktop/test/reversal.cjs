'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const ui=path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html');
const sample=path.resolve(__dirname,'../../PP灵动岛-UI精修样稿.html');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM||undefined});
  const errors=[];
  const test=(ok,note)=>{if(!ok)errors.push(note)};
  try{
    const p=await browser.newPage({viewport:{width:568,height:650},offline:true});
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.chrome=window.chrome||{};
      const bus=window.chrome.webview=new EventTarget();
      window.emit=data=>bus.dispatchEvent(new MessageEvent('message',{data}));
      window.masks=[];bus.postMessage=m=>{if(m.type==='hitAreas')masks.push(m.rects[0])};
    });
    await p.goto(pathToFileURL(ui).href);
    const wait=n=>p.waitForTimeout(n);
    const mode=()=>p.getAttribute('#dock','data-mode');
    const send=type=>p.evaluate(type=>emit({type}),type);
    await wait(500);await p.mouse.move(282,33);await wait(300);
    const compact=await p.evaluate(()=>masks[0]);
    await p.mouse.move(550,445);
    const point=await p.evaluate(async()=>{
      const el=document.querySelector('#dock'),frame=()=>new Promise(requestAnimationFrame);
      for(let i=0;el.dataset.mode==='open'&&i<20;i++)await frame();
      await frame();await frame();
      const at=document.elementFromPoint(284,97);
      return {mask:masks.at(-1),over:el.contains(at),clip:getComputedStyle(document.querySelector('#island')).clipPath};
    });
    console.log('mid fold',point);
    test(point.mask[3]>=98-point.mask[1]&&point.over,'visible returning edge lost Windows or DOM hit area');
    await p.mouse.move(284,78);
    await wait(280);
    test(await mode()==='open','pointer missed visible fold');
    await p.mouse.move(284,30);await wait(300);
    const jumps=await p.evaluate(async()=>{
      const frame=()=>new Promise(requestAnimationFrame);
      const el=document.querySelector('#dock'),box=document.querySelector('#island'),nav=document.querySelector('#nav');
      const tab=id=>nav.querySelector('[data-value='+id+']').dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
      const rect=id=>document.querySelector('#'+id).getBoundingClientRect();
      let jump=0,alpha=0,cover=0,peak=0;
      for(let k=0;k<12;k++){
        const target=k%2?'music':'mail',prior=k%2?'mail':'music';
        const a=rect(prior),b=rect(target);
        tab(target);
        if(k)for(const [r,id] of [[a,prior],[b,target]]){
          const next=rect(id);
          if(r.width>5&&r.width<box.offsetWidth-5)
            jump=Math.max(jump,Math.abs(next.width-r.width),Math.abs(next.x-r.x),Math.abs(next.y-r.y));
        }
        peak=Math.max(peak,document.querySelectorAll('.travelling').length);
        for(let i=0;i<2+k%3;i++)await frame();
      }
      for(let k=0;k<18;k++)await frame();
      for(let k=0;k<6;k++){
        emit({type:'leave'});
        for(let i=0;i<15&&el.dataset.mode==='open';i++)await frame();
        for(let i=0;i<2+k%3;i++)await frame();
        const old=document.querySelector('.coverFlight')?.getBoundingClientRect(),a=+getComputedStyle(nav).opacity;
        emit({type:'enter'});await Promise.resolve();
        const now=document.querySelector('.coverFlight')?.getBoundingClientRect();
        if(old&&now)cover=Math.max(cover,Math.abs(now.x-old.x),Math.abs(now.width-old.width));
        alpha=Math.max(alpha,Math.abs(+getComputedStyle(nav).opacity-a));
        for(let i=0;i<3;i++)await frame();
      }
      return {jump,alpha,cover,peak};
    });
    console.log('interruptions',jumps);
    test(jumps.peak<=2&&jumps.jump<2&&jumps.alpha<.04&&jumps.cover<2,'interrupted motion jumped');
    await wait(320);
    test(!await p.locator('.travelling,.coverFlight,.morphing').count(),'orphan animations');
    // Sample the first three 165 Hz frames even when CI only presents at 60 Hz.
    const widths=await p.evaluate(()=>{
      const values=[];
      for(const id of ['mail','search','mail','search','music']){
        document.querySelector('#nav [data-value='+id+']').dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
        for(const el of document.querySelectorAll('.page.travelling')){
          for(const a of el.getAnimations())if(a.effect.getKeyframes().some(f=>f.transform)){
            a.currentTime=3000/165;
          }
        }
        values.push(document.querySelector('.page.active').getBoundingClientRect().width/document.querySelector('#island').offsetWidth);
      }
      return values;
    });
    console.log('Three-frame widths at 165 Hz',widths.map(v=>v.toFixed(2)));
    test(widths.every(v=>v>.30),'delayed response on high refresh menu reversal');
    await wait(275);
    await send('search');await p.keyboard.type('note');await send('search');await wait(320);
    test(await mode()==='compact'&&await p.evaluate(()=>document.activeElement.id!=='query'),'shortcut failed to close focused search');
    test(await p.evaluate(()=>masks.at(-1)[3])===compact[3],'mask did not return to compact');
    await send('search');await p.keyboard.type('abc');await p.keyboard.press('Escape');await wait(320);
    test(await mode()==='compact'&&await p.inputValue('#query')==='','Escape did not dismiss and clear search');
    await send('search');await send('search');await send('search');await wait(300);
    test(await mode()==='open'&&await p.evaluate(()=>document.activeElement.id==='query'),'quick re-open lost search focus');
    await p.keyboard.press('Escape');await wait(285);
    await send('settings');await wait(270);
    const themes=p.locator('#sizeTitle [data-value=themes]');
    test(await themes.count()===1,'theme tab missing');
    if(await themes.count()){
      await themes.click();
      const cards=p.locator('#themePanel [data-theme-id]');
      const count=await cards.count(),colors=new Set();
      test(count>=5,'missing themes');
      for(let i=0;i<count;i++){
        await cards.nth(i).click();
        test(await cards.nth(i).getAttribute('aria-pressed')==='true','missing selected state');
        colors.add(await p.evaluate(()=>getComputedStyle(document.querySelector('#dock')).getPropertyValue('--accent')));
      }
      test(colors.size===count,'theme failed to change player accents');
      const id=await cards.last().getAttribute('data-theme-id');
      await wait(330);
      await p.screenshot({path:path.resolve(__dirname,'../obj/theme-panel.png'),omitBackground:true});
      test(await p.evaluate(()=>{const n=document.querySelector('#sizePanel');return n.scrollWidth===n.clientWidth&&n.scrollHeight<=n.clientHeight+1}),'settings overflow');
      await p.reload();await wait(500);
      test(await p.getAttribute('body','data-theme')===id,'theme did not persist');
      await send('settings');await themes.click();await cards.first().click();
      await p.reload();await wait(500);
      test(await p.getAttribute('body','data-theme')==='default','default not restored');
    }
    // Combining gestures must not flatten an incoming page or switch to music.
    await send('music');await wait(300);
    const crossing=await p.evaluate(async()=>{
      const next=()=>new Promise(requestAnimationFrame);
      const box=document.querySelector('#dock');
      const row=document.querySelector('#nav [data-value=mail]');
      const panel=document.querySelector('#mail');
      row.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
      await next();await next();
      const a=panel.getBoundingClientRect().width;
      emit({type:'collapse'});
      const b=panel.getBoundingClientRect().width;
      return {change:Math.abs(a-b),before:a,after:b};
    });
    console.log('combined fold',crossing);
    test(crossing.change<2,'closing during a panel transition reset the incoming scale');
    await wait(300);await send('music');await wait(300);
    await p.evaluate(()=>document.querySelector('#nav [data-value=todo]').dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'})));
    await send('leave');await p.waitForFunction(()=>document.getElementById('dock').dataset.mode==='compact');
    await send('enter');await wait(300);
    test(await p.getAttribute('#dock','data-page')==='todo','return to a folding task list unexpectedly showed music');
    await p.evaluate(()=>emit({type:'motion',enabled:false}));
    await send('leave');await wait(90);await send('enter');
    test(!await p.locator('.morphing,.travelling,.coverFlight').count(),'reduced motion ignored');
    await send('settings');await wait(120);
    for(const width of [480,414,360]){
      await p.setViewportSize({width,height:680});
      for(const tab of ['appearance','themes','keys','network']){
        await p.locator('#sizeTitle [data-value='+tab+']').click();
        const fit=await p.evaluate(()=>{
          const panel=document.querySelector('#sizePanel');
          return panel.scrollWidth<=panel.clientWidth+1&&panel.getBoundingClientRect().right<=innerWidth;
        });
        test(fit,'overflow at '+width+' on '+tab);
      }
    }
    await p.setViewportSize({width:1080,height:760});
    await p.goto(pathToFileURL(sample).href);await wait(500);
    await p.keyboard.press('Alt+Space');await p.keyboard.type('test');await p.keyboard.press('Alt+Space');await wait(300);
    test(await mode()==='compact','offline shortcut failed from input');
    await p.keyboard.press(',');await wait(240);
    await p.locator('#sizeTitle [data-value=keys]').click();
    await p.locator('[data-do=recordKey][data-value=search]').click();
    await p.keyboard.press('Control+Shift+K');
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');await wait(300);
    await p.keyboard.press('Alt+Space');await wait(260);
    test(await mode()==='compact','previous offline binding still opens search');
    await p.keyboard.press('Control+Shift+K');await p.keyboard.type('test');
    test(await p.inputValue('#query')==='test','custom binding did not focus query');
    await p.keyboard.press('Control+Shift+K');await wait(300);
    test(await mode()==='compact','custom binding did not close from focused query');
    await p.keyboard.press('Control+Shift+K');await p.keyboard.press('Escape');await wait(300);
    test(await mode()==='compact','offline Escape did not close');
    console.log('Search, themes, offline',errors);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
