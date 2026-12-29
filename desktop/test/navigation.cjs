'use strict';
const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const desktop=path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html');
const html=name=>pathToFileURL(path.resolve(__dirname,'../../PP灵动岛-'+name+'.html')).href;
const themes=['lagoon','lens','index','beam','ink'];
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM});
  const errors=[];
  const create=async(width,height)=>{
    const v=await b.newPage({offline:true,viewport:{width,height}});
    v.setDefaultTimeout(3100);v.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    return v;
  };
  try{
    for(const form of ['desktop','small','study']){
      const app=form!=='study',small=form==='small',v=await create(app?568:1152,app?690:780);
      const wait=ms=>v.waitForTimeout(ms),data=()=>v.getAttribute('#dock','data-page');
      await v.addInitScript(({small,app})=>{
        if(app){
          window.chrome=window.chrome||{};
          const bus=window.chrome.webview=new EventTarget();
          bus.postMessage=()=>{};window.emit=m=>bus.dispatchEvent(new MessageEvent('message',{data:m}));
        }
        const key=app?'pp-island.':'pp-island.study.';
        if(small)localStorage.setItem(key+'sizes.v1',JSON.stringify({current:{width:360,height:222,radius:24,top:10,compact:{width:180,height:35,radius:16,top:9}},custom:[]}));
        else localStorage.setItem(key+'theme.v1.skin','moon');
        if(!localStorage.getItem(key+'theme.v1.navigation.v1'))localStorage.setItem(key+'theme.v1.navigation.v1','unknown');
      },{small,app});
      const go=async()=>{
        await v.mouse.move(0,630);await v.goto(app?pathToFileURL(desktop).href:html('UI精修样稿'));await wait(410);
      };
      const setup=async()=>{
        if(app)await v.evaluate(()=>emit({type:'settings'}));else await v.keyboard.press(',');
        await v.click('#sizeTitle [data-value=themes]');await wait(185);
      };
      const fits=async()=>{
        const bounds=await v.locator('#sizePanel').evaluate(el=>[el.getBoundingClientRect().bottom<=innerHeight+.5,el.scrollWidth<=el.clientWidth+1,el.scrollHeight<=el.clientHeight+1]);
        assert.deepEqual(bounds,[true,true,true],form+' settings fit');
      };
      const choose=async id=>{
        await v.click('[data-nav-style="'+id+'"]');
        assert.equal(await v.getAttribute('#nav','data-motion'),id==='native'?null:id);
        assert.equal(await v.getAttribute('#navCards [aria-pressed=true]','data-nav-style'),id);
      };
      await go();
      assert.equal(await v.getAttribute('#nav','data-motion'),null);
      await setup();await fits();
      if(small)await v.click('[data-theme-id=jade]');
      const palette=await v.getAttribute('body','data-theme'),skin=await v.getAttribute('body','data-skin');
      for(const kind of themes){
        await v.click('#openNavThemes');await fits();
        const original=await data();
        await choose(kind);
        await v.hover('#navSample [data-value=mail]');await wait(150);
        assert.equal(await data(),original);
        assert.equal(await v.getAttribute('#navSample [aria-current=true]','data-value'),'mail');
        await v.keyboard.press('Escape');assert.ok(await v.isVisible('#openNavThemes'));
        await v.keyboard.press('Escape');await v.evaluate(()=>openPage('home'));await wait(320);
        const bar=await v.locator('#nav').boundingBox(),count=await v.locator('#nav button:not([hidden])').count();
        assert.equal(count,app?9:7);
        const x=i=>bar.x+bar.width*(.5+i)/count,y=bar.y+.5*bar.height;
        const move=i=>v.mouse.move(x(i),y);
        for(const i of [...Array.from({length:count},(_,i)=>i),3,2,1,0,1,3])await move(i);
        await wait(320);
        assert.equal(await data(),'todo',kind+' hover');
        const selected=v.locator('#nav [aria-current=true]');
        const icon=await selected.locator('svg').boundingBox();
        assert.ok(icon&&icon.width>15&&icon.y+icon.height<=bar.y+bar.height+1,kind+' icon');
        assert.equal(await selected.locator('svg').evaluate(el=>getComputedStyle(el).animationName),'none');
        assert.equal(await selected.locator('svg').evaluate(el=>getComputedStyle(el).opacity),'1',kind+' visible glyph');
        assert.equal(await selected.locator('span').evaluate(el=>getComputedStyle(el).opacity),'1',kind+' visible label');
        const center=await selected.boundingBox();
        assert.ok(Math.abs(center.x+center.width/2-x(3))<1,'stationary hit area');
        await v.mouse.down();await move(6);await move(4);await move(1);await move(4);await v.mouse.up();await wait(315);
        assert.equal(await data(),'share',kind+' drag remains at last tab');
        assert.equal(await v.locator('#nav .navPaint').evaluate(el=>el.getAnimations({subtree:true}).length),0);
        await v.mouse.move(x(4),y-45);await wait(325);
        assert.ok(await v.locator('#nav button span').evaluateAll(els=>els.every(el=>getComputedStyle(el).opacity==='0')));
        await setup();
      }
      await go();
      assert.equal(await v.getAttribute('body','data-theme'),palette);
      assert.equal(await v.getAttribute('body','data-skin'),skin);
      assert.equal(await v.getAttribute('#nav','data-motion'),'ink');
      await v.evaluate(()=>{
        const order=['todo','music','home',...visibleModules.filter(x=>!['home','music','todo'].includes(x))];
        applyModules({...layoutData,menu:{order,enabled:order.slice(0,3)}},true,'menu');
        openPage('home');
      });await wait(320);
      await v.hover('#nav button[data-value=music]');await wait(310);
      assert.equal(await data(),'music');
      const track=v.locator('#nav .navRunner');
      const mid=await track.boundingBox(),bar=await v.locator('#nav').boundingBox();
      assert.ok(Math.abs(mid.x+mid.width/2-bar.x-bar.width/2)<1);
      await v.mouse.move(bar.x+15,bar.y-25);
      await v.evaluate(()=>{
        applyModules({...layoutData,menu:{...layoutData.menu,enabled:['home']}},true,'menu');
        openPage('search');
      });await wait(200);
      assert.equal(await data(),'search');
      assert.ok(await v.isHidden('#nav .navRunner'));
      await v.evaluate(()=>openPage('home'));await wait(260);
      assert.ok(await v.isVisible('#nav .navRunner'));
      await setup();await v.click('#openNavThemes');await choose('native');await v.click('#navBack');
      await go();assert.equal(await v.getAttribute('#nav','data-motion'),null);
      assert.equal(await v.getAttribute('body','data-theme'),palette);
      await v.close();
      console.log('PASS',form,'5 modes, preview isolation, rapid reversal, hover, drag, label fade, persistence, hidden/reordered tabs, restore');
    }
    const demo=await create(906,746);
    await demo.goto(html('导航动效预览'));
    assert.equal(await demo.locator('.navDemo button').count(),35);
    await demo.hover('.navDemo[data-motion=lagoon] [data-value=mail]');
    assert.equal(await demo.locator('.navDemo [aria-current=true][data-value=mail]').count(),5);
    await demo.click('#link');await demo.hover('.navDemo[data-motion=ink] [data-value=share]');
    assert.equal(await demo.locator('.navDemo [aria-current=true][data-value=share]').count(),1);
    await demo.click('#play');await demo.waitForTimeout(1220);await demo.click('#play');
    assert.equal(await demo.getAttribute('#play','aria-pressed'),'false');
    await demo.emulateMedia({reducedMotion:'reduce'});await demo.setViewportSize({width:360,height:820});
    await demo.hover('.navDemo[data-motion=lens] [data-value=home]');
    assert.ok(await demo.evaluate(()=>document.body.scrollWidth<=innerWidth&&!document.querySelector('.navDemo').getAnimations({subtree:true}).length));
    assert.deepEqual(errors,[]);
    console.log('PASS offline comparison, linked and isolated previews, autoplay, narrow display, reduced motion');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
