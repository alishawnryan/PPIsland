'use strict';
// Actual desktop renderer, isolated profile. Only synthetic player events.
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM});
  try{
    const p=await browser.newPage({viewport:{width:600,height:765},offline:true});
    p.setDefaultTimeout(3400);
    const failures=[];
    p.on('pageerror',e=>failures.push(e.message));
    await p.addInitScript(()=>{
      window.chrome=window.chrome||{};window.messages=[];
      const channel=window.chrome.webview=new EventTarget();
      channel.postMessage=m=>{if(m.type==='hitAreas')window.mask=m;messages.push(m)};
      window.emit=data=>channel.dispatchEvent(new MessageEvent('message',{data}));
    });
    const wait=n=>p.waitForTimeout(n);
    const go=async()=>{
      await p.mouse.move(2,744);
      await p.goto(pathToFileURL(path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html')).href);
      await wait(400);
      assert.deepEqual(failures,[]);
    };
    const settings=async()=>{
      await p.evaluate(()=>emit({type:'settings'}));
      await p.click('#sizeTitle [data-value=themes]');await wait(150);
    };
    const skin=id=>p.click('[data-style-choice='+id+']');
    const shot=async(sel,name)=>p.locator(sel).screenshot({path:path.resolve(__dirname,'../obj/looks-'+name+'.png'),omitBackground:true});
    const current=()=>p.evaluate(()=>[document.body.dataset.skin,document.body.dataset.theme,nav.dataset.motion||'native',document.body.hasAttribute('data-eyes')]);
    const checkOrb=async(on,glow=false)=>{
      await wait(150);
      assert.equal(await p.isVisible('#moonOrb'),on);
      assert.deepEqual(await p.evaluate(()=>[mask.gaze,mask.glow]),[on,glow]);
      if(!on)return;
      const eye=x=>p.evaluate(n=>emit({type:'gaze',x:n,y:6}),x);
      await eye(-22);await wait(120);
      const first=await p.locator('#moonOrb .gaze').boundingBox();
      await eye(22);await wait(120);
      const second=await p.locator('#moonOrb .gaze').boundingBox();
      assert.ok(second.x-first.x>3);
    };
    await go();
    await p.evaluate(()=>{
      localStorage.setItem('pp-island.theme.v1','jade');
      localStorage.setItem('pp-island.theme.v1.navigation.v1','ink');
      localStorage.setItem('pp-island.theme.v1.skin','classic');
    });
    await go();
    assert.deepEqual(await current(),['classic','jade','ink',false]);
    await checkOrb(false);
    await settings();await skin('lens');
    assert.deepEqual(await current(),['lens','glacier','lens',true]);
    await shot('#sizePanel','settings');
    await go();await checkOrb(true);await shot('#dock','ice');
    await settings();await p.click('#followEyes');await skin('beam');
    assert.deepEqual(await current(),['beam','amber','beam',false]);
    await go();await checkOrb(false);
    assert.equal(await p.isVisible('#miniArt'),true);
    await settings();await p.click('#followEyes');
    for(const id of ['classic','moon','lagoon','index','ink','lens','beam']){
      await skin(id);
      assert.equal(await p.getAttribute('#followEyes','aria-checked'),'true');
    }
    await go();await checkOrb(true);
    await shot('#dock','beam');
    await p.mouse.move(300,27);await wait(400);
    assert.equal(await p.evaluate(()=>mask.gaze),false);
    await p.evaluate(()=>emit({type:'sample',raw:{title:'示例 - 演示歌手',heartToken:'exact',liked:false,playing:true,ratio:.4},track:{id:'100',provider:'netease',name:'示例',artist:'演示歌手',duration:185000}}));
    await shot('#dock','music');
    await p.click('#songLike');
    const command=await p.evaluate(()=>messages.find(m=>m.type==='control'));
    assert.deepEqual([command.action,command.heartToken,command.title],['like','exact','示例 - 演示歌手']);
    await p.evaluate(id=>emit({type:'reply',id,ok:true}),command.id);
    assert.equal(await p.getAttribute('#songLike','aria-pressed'),'true');
    assert.equal(await p.getAttribute('#heart','data-do'),'lyrics');
    await p.mouse.move(5,704);
    await settings();await skin('classic');await go();
    assert.deepEqual(await current(),['classic','jade','ink',true]);
    await checkOrb(true);
    const items=['music','mail','search','todo','share','auth','memory','translate','home'];
    for(const id of items.slice(1)){
      await p.evaluate(({id,items})=>{
        const order=[id,...items.filter(k=>k!==id)];
        localStorage.setItem('pp-island.modules.v1',JSON.stringify({menu:{order,enabled:order}}));
        localStorage.setItem('pp-island.sizes.v1',JSON.stringify({custom:[],current:{width:360,height:222,radius:24,top:12,compact:{width:160,height:32,top:12,radius:16}}}));
      },{id,items});
      await go();await checkOrb(true);
      assert.equal(await p.getAttribute('#mini','data-primary'),id);
      const [orb,summary,mini]=await Promise.all(['#moonOrb','#compactSummary','#mini'].map(s=>p.locator(s).boundingBox()));
      assert.ok(summary.x>=orb.x+orb.width-1&&summary.width>65&&summary.x+summary.width<=mini.x+mini.width+1,id+' summary has its own space');
      if(id==='home')await shot('#dock','home');
    }
    await p.evaluate(()=>emit({type:'motion',enabled:false}));await wait(220);
    assert.equal(await p.evaluate(()=>mask.gaze),false);
    assert.equal(await p.isVisible('#moonOrb'),true);
    assert.deepEqual(failures,[]);
    console.log('PASS 7 skins, 9 compact summaries, eye toggle and gaze, legacy settings, motion off, NetEase heart and lyrics');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
