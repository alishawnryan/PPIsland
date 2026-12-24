'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const desktop=path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html');
const study=path.resolve(__dirname,'../../PP灵动岛-UI精修样稿.html');
const cities=[['美国','America/New_York'],['London','Europe/London'],['迪拜','Asia/Dubai'],['日本','Asia/Tokyo'],['悉尼','Australia/Sydney']];
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM});
  const errors=[];
  try{
    for(const form of ['desktop','small','study']){
      const app=form!=='study',small=form==='small';
      const v=await b.newPage({viewport:{width:app?568:1152,height:app?690:740},offline:true,timezoneId:'Asia/Shanghai'});
      v.setDefaultTimeout(3200);v.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
      await v.clock.setFixedTime(new Date('2026-07-01T17:26:00Z'));
      await v.addInitScript(({app,small})=>{
        if(app){
          window.chrome=window.chrome||{};
          const bus=window.chrome.webview=new EventTarget();
          bus.postMessage=()=>{};window.emit=m=>bus.dispatchEvent(new MessageEvent('message',{data:m}));
        }
        if(!small)localStorage.setItem((app?'pp-island.':'pp-island.study.')+'theme.v1.skin','moon');
        if(small)localStorage.setItem('pp-island.sizes.v1',JSON.stringify({current:{width:360,height:222,radius:24,top:10,compact:{width:180,height:35,radius:16,top:9}},custom:[]}));
      },{app,small});
      const tile='#homeGrid [data-widget=clockTile]',row=id=>'#zoneList [data-city="'+id+'"]';
      const go=async()=>{
        await v.mouse.move(0,640);
        await v.goto(pathToFileURL(app?desktop:study).href);
        await v.waitForTimeout(330);await v.evaluate(()=>openPage('home'));await v.waitForTimeout(400);
      };
      const shot=async id=>v.locator('#dock').screenshot({path:path.join(__dirname,'../obj/clock-'+form+'-'+id+'.png'),omitBackground:true});
      const times=()=>v.locator('.cityNow time').evaluateAll(els=>els.map(e=>e.firstChild.textContent));
      const layout=async()=>{
        assert.deepEqual(await v.locator('.cityNow[data-place]').evaluateAll(els=>els.map(e=>e.dataset.place)),cities.map(c=>c[1]));
        assert.deepEqual(await v.locator('.cityNow time').evaluateAll(els=>{
          const box=els[0].closest('button').getBoundingClientRect();
          return els.map(el=>{
            const r=el.getBoundingClientRect();
            return r.left>=box.left-1&&r.right<=box.right+1&&r.top>=box.top-1&&r.bottom<=box.bottom+1&&el.scrollWidth<=el.parentElement.clientWidth+1;
          });
        }),[true,true,true,true,true,true],form+' all clocks fit');
      };
      await go();
      assert.ok(await v.isVisible(tile+' .manageZones'));await shot('empty');
      await v.click(tile+' .manageZones');
      await v.fill('#zoneQuery','火星');assert.match(await v.innerText('#zoneList'),/没有匹配/);
      await v.keyboard.press('Escape');assert.equal(await v.inputValue('#zoneQuery'),'');
      await v.locator('#zoneList').evaluate(e=>e.scrollTop=e.scrollHeight);
      await v.waitForFunction(()=>document.querySelectorAll('#zoneList button').length>14);
      for(const [q,id] of cities){
        await v.fill('#zoneQuery',q);
        if(q==='London')await v.keyboard.press('Enter');
        else await v.click(row(id));
        assert.equal(await v.getAttribute(row(id),'aria-pressed'),'true',q);
      }
      assert.equal(await v.innerText('#zoneCount'),'5 / 5');
      assert.ok(await v.locator('#zoneList button:disabled').count()>0);
      await v.mouse.move(...await v.locator('#zoneCount').evaluate(el=>{const r=el.getBoundingClientRect();return [r.x+3,r.y+5]}));
      await shot('full');
      await v.click('#zoneDone');await v.waitForTimeout(200);await shot('main');
      await layout();assert.deepEqual(await times(),['01:26','13:26','18:26','21:26','02:26','03:26']);
      assert.equal(await v.locator('.cityNow sup').count(),3);
      await go();await layout();
      await v.clock.setFixedTime(new Date('2026-07-01T17:27:00Z'));await v.evaluate(()=>renderHome());
      assert.deepEqual(await times(),['01:27','13:27','18:27','21:27','02:27','03:27']);
      await v.focus(tile);await v.keyboard.press('Alt+ArrowRight');await v.waitForTimeout(120);
      assert.equal(await v.getAttribute('#homeGrid>:nth-child(2)','data-widget'),'clockTile');
      await shot('middle');await layout();
      await v.dragAndDrop(tile,'[data-widget=dateTile]');
      assert.equal(await v.getAttribute('#homeGrid>:first-child','data-widget'),'clockTile');
      assert.equal(await v.getAttribute('#dock','data-page'),'home');
      assert.ok(!await v.isVisible('#worldClock'));await layout();
      if(app){
        await v.evaluate(()=>emit({type:'weatherResult',request:0,auto:false,query:'巴黎',label:'巴黎',condition:'晴',celsius:24,zone:'Europe/Paris'}));
        assert.equal((await times())[0],'19:27');assert.equal(await v.locator('.cityNow sup').count(),2);
        assert.equal(await v.innerText('.mainClock b'),'巴黎');
        await shot('weather');
      }
      for(const count of [1,2,3,4]){
        await v.evaluate(n=>{
          const home={...layoutData.home,enabled:layoutData.home.order.slice(0,n)};
          applyModules({...layoutData,home});renderHome(true);
        },count);
        await layout();
      }
      await v.click(tile);await v.click(row('Europe/London'));
      assert.equal(await v.innerText('#zoneCount'),'4 / 5');
      await v.keyboard.press('Escape');assert.ok(!await v.isVisible('#worldClock'));
      await go();assert.equal(await v.locator('.cityNow[data-place]').count(),4);
      await v.click(tile);await v.evaluate(()=>openPage('todo'));
      assert.ok(!await v.isVisible('#worldClock'));
      await v.evaluate(()=>openPage('home'));assert.ok(await v.isVisible(tile));
      console.log(form+' world clocks: add, limit, live times, geometry, layout order, remove, reload and navigation OK');
      await v.close();
    }
    assert.deepEqual(errors,[]);
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
