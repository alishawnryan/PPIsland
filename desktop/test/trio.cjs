'use strict';
// Desktop entry point and host events, isolated from the user's Windows profile.
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM||undefined});
  const failures=[];
  try{
    for(const width of [650,380]){
      const p=await browser.newPage({viewport:{width,height:759},offline:true});
      p.setDefaultTimeout(3600);
      p.on('pageerror',e=>failures.push(e.message));
      p.on('request',r=>{if(/^https?:/.test(r.url()))failures.push('External URL')});
      await p.addInitScript(()=>{
        window.chrome=window.chrome||{};
        window.sent=[];
        const channel=window.chrome.webview=new EventTarget();
        channel.postMessage=m=>{if(m.type==='hitAreas')window.hit=m;sent.push(m)};
        window.emit=data=>channel.dispatchEvent(new MessageEvent('message',{data}));
      });
      const wait=n=>p.waitForTimeout(n);
      const click=q=>p.locator(q).first().click();
      const settings=async()=>{await p.evaluate(()=>emit({type:'settings'}));await click('#sizeTitle [data-value=themes]')};
      const choose=id=>click('#skinChoices [data-style-choice='+id+']');
      const motion=()=>p.getAttribute('#nav','data-motion');
      const open=async()=>{
        await p.mouse.move(4,706);
        await p.goto(pathToFileURL(path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html')).href);
        await wait(440);assert.deepEqual(failures,[]);
      };
      const point=async name=>{
        const rect=await p.locator('#nav [data-value='+name+']').boundingBox();
        return [rect.x+rect.width/2,rect.y+rect.height/2];
      };
      const pages=['music','mail','search','todo','share','auth','memory','translate','home'];
      const stable=async name=>{
        await p.waitForFunction(name=>page===name&&panelEffects.size===0,name);
        assert.deepEqual(await p.evaluate(()=>$$('.page.active').map(e=>e.id)),[name]);
        assert.equal(await p.locator('.travelling').count(),0);
      };
      const base='pp-island.theme.v1';
      await open();
      await p.evaluate(({k,width})=>{
        localStorage.setItem(k,'rose');localStorage.setItem(k+'.navigation.v1','beam');
        localStorage.setItem('pp-island.sizes.v1',JSON.stringify({current:{width:width<400?360:600,height:width<400?222:298,top:12},custom:[]}));
      },{k:base,width});
      await open();await settings();
      assert.equal(await p.locator('#skinChoices button').count(),8);
      const shapes=[];
      for(const name of ['lagoon','index','ink']){
        await choose(name);assert.equal(await motion(),name);
        await open();
        assert.equal(await p.getAttribute('body','data-skin'),name);
        assert.equal(await motion(),name);
        assert.equal(await p.isVisible('#moonOrb.watching'),true);
        const gaze=async x=>{
          await p.evaluate(x=>emit({type:'gaze',x,y:1}),x);await wait(90);
          return p.locator('#moonOrb .gaze').evaluate(e=>e.style.transform);
        };
        assert.notEqual(await gaze(-21),await gaze(21));
        await p.mouse.move(width/2,27);await wait(390);
        await p.evaluate(()=>emit({type:'sample',raw:{title:'示例曲 - 歌手',heartToken:'song-1',liked:false,playing:true,ratio:.4},
          track:{id:'1',name:'示例曲',artist:'歌手',duration:150000,provider:'netease'}}));
        await wait(130);
        assert.equal(await p.isVisible('#music #songLike'),true);
        assert.equal(await p.getAttribute('#music #play svg','data-symbol'),'pause');
        assert.equal(await p.getAttribute('#music .byline svg path','d'),'M6 18 18 6M7 6h11v11');
        shapes.push(await p.evaluate(()=>[getComputedStyle(area).background,getComputedStyle($('#play')).background,
          $('#nav [data-value=music] svg').innerHTML,$('#art image').getAttribute('href').slice(-300)]));
        await click('#songLike');
        const like=await p.evaluate(()=>sent.find(m=>m.type==='control'&&m.action==='like'));
        assert.equal(like.heartToken,'song-1');
        await p.evaluate(id=>emit({type:'reply',id,ok:true}),like.id);
        assert.equal(await p.getAttribute('#songLike','aria-pressed'),'true');
        for(const field of pages.slice(1)){
          await p.mouse.move(...await point(field));await stable(field);
          assert.equal(await p.locator('#nav [aria-current=true]').getAttribute('data-value'),field);
        }
        const left=await point('music'),right=await point('home');
        await p.mouse.down();
        for(let i=0;i<5;i++)await p.mouse.move(...(i%2?right:left),{steps:6});
        await p.mouse.up();await stable('music');
        assert.equal(await p.evaluate(()=>$('#trackEtching').getBoundingClientRect().width>0),width>400);
        await p.mouse.move(4,708);await wait(520);await settings();
      }
      for(let i=0;i<4;i++)assert.equal(new Set(shapes.map(s=>s[i])).size,3);
      await click('#openNavThemes');await click('#navCards [data-nav-style=lagoon]');await click('#navBack');
      await choose('classic');assert.equal(await motion(),'beam');
      assert.equal(await p.getAttribute('body','data-theme'),'rose');
      await choose('index');assert.equal(await motion(),'index');
      await choose('ink');assert.equal(await motion(),'lagoon');
      await click('#followEyes');await choose('lagoon');await open();
      assert.equal(await p.isVisible('#moonOrb.watching'),false);
      assert.equal(await p.isVisible('#miniArt'),true);
      assert.deepEqual(await p.evaluate(k=>[localStorage.getItem(k),localStorage.getItem(k+'.navigation.v1'),localStorage.getItem(k+'.eyes')],base),['rose','beam','off']);
      await settings();await choose('liquid');await open();
      assert.equal(await motion(),'liquid');
      assert.equal(await p.isVisible('#moonOrb.watching'),false);
      await p.mouse.move(width/2,27);await wait(360);
      const glass=await p.evaluate(()=>({bottom:dock.getBoundingClientRect().bottom-nav.getBoundingClientRect().bottom,
        skin:body.dataset.skin,anim:getComputedStyle(nav.querySelector('[aria-current=true] svg')).animationName}));
      assert.equal(glass.skin,'liquid');assert.ok(glass.bottom>=5);assert.equal(glass.anim,'none');
      for(const name of ['search','share','home','search','music'])await p.mouse.move(...await point(name));
      await stable('music');
      await p.mouse.move(4,708);await wait(520);await settings();
      await choose('classic');assert.equal(await motion(),'beam');
      await choose('liquid');assert.equal(await motion(),'liquid');
      assert.deepEqual(failures,[]);
      await p.close();
      console.log('PASS desktop',width,'4 themes, motion, live player UI, rapid drag, eyes and stored preferences');
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
