'use strict';
// The same interaction must work with native messages and in the offline study.
const path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const desktop=path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html');
const study=path.resolve(__dirname,'../../PP灵动岛-UI精修样稿.html');
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM});
  const errors=[];
  try{
    for(const form of ['desktop','small','study']){
      const app=form!=='study',small=form==='small';
      const v=await b.newPage({viewport:{width:app?568:1152,height:app?690:740},offline:true,deviceScaleFactor:1});
      v.setDefaultTimeout(3000);v.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
      if(app)await v.addInitScript(small=>{
        window.chrome=window.chrome||{};
        const bus=window.chrome.webview=new EventTarget();
        bus.postMessage=m=>{if(m.type==='hitAreas')window.mask=m};window.emit=m=>bus.dispatchEvent(new MessageEvent('message',{data:m}));
        if(small)localStorage.setItem('pp-island.sizes.v1',JSON.stringify({current:{width:360,height:222,radius:24,top:10,compact:{width:180,height:35,radius:16,top:9}},custom:[]}));
      },small);
      const go=async()=>{await v.goto(pathToFileURL(app?desktop:study).href);await v.waitForTimeout(480)};
      const idle=ms=>v.waitForTimeout(ms),current=()=>v.getAttribute('#dock','data-page');
      const shot=async (id,sel='#dock')=>v.locator(sel).screenshot({path:path.join(__dirname,'../obj/moon-'+form+'-'+id+'.png'),omitBackground:true});
      const theme=async()=>{
        if(app)await v.evaluate(()=>emit({type:'settings'}));else await v.keyboard.press(',');
        await v.click('#sizeTitle [data-value=themes]');await idle(200);
      };
      await go();await theme();
      assert.equal(await v.locator('[data-style-choice=classic][aria-pressed=true]').count(),1,'classic remains the default');
      await v.click('[data-theme-id=glacier]');
      await v.click('[data-style-choice=moon]');await idle(300);
      assert.equal(await v.getAttribute('body','data-skin'),'moon');
      assert.ok(await v.locator('#sizePanel').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1&&el.scrollWidth<=el.clientWidth+1));
      await shot('settings','#sizePanel');
      await v.click('[data-theme-id=default]');await v.mouse.move(5,490);await go();
      assert.equal(await v.getAttribute('body','data-skin'),'moon');
      assert.equal(await v.locator('#moonPet').count(),0);
      assert.equal(await v.locator('#themeChoices [data-theme-id=default] .themeName').textContent(),'夜紫默认');
      if(!app){await v.evaluate(()=>rest(true));await idle(300)}
      assert.equal(await v.getAttribute('#dock','data-mode'),'compact');
      assert.ok(await v.isVisible('#moonOrb'));
      const eyes=()=>v.locator('#moonOrb .gaze').boundingBox();
      if(app)assert.ok(await v.evaluate(()=>mask.gaze&&mask.glow));
      const look=async left=>{
        if(app)await v.evaluate(x=>emit({type:'gaze',x,y:5}),left?-23:23);
        else await v.mouse.move(left?10:1120,138);
        await idle(170);return eyes();
      };
      const left=await look(true),right=await look(false);
      assert.ok(right.x-left.x>3,'pupils follow the pointer outside the island');
      await shot('compact');
      await v.mouse.move(app?284:576,26);await idle(340);
      const enabled=()=>v.evaluate(()=>Array.from(document.querySelectorAll('#nav button:not([hidden])'),b=>b.dataset.value));
      const order=await enabled();assert.equal(order.length,app?9:7);
      if(app)assert.ok(await v.evaluate(()=>!mask.gaze&&mask.glow));
      const navIcons=()=>v.evaluate(()=>Array.from(document.querySelectorAll('#nav button:not([hidden]) svg'),el=>{
        const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width];
      }));
      const positions=await navIcons();
      const bounds=await v.locator('#nav').boundingBox();
      assert.ok(bounds&&bounds.height>30);
      const x=i=>bounds.x+(i+.5)*bounds.width/order.length,y=bounds.y+bounds.height*.5;
      for(const [i,id] of order.entries()){
        await v.mouse.move(x(i),y);await idle(255);
        assert.equal(await current(),id);
        assert.equal(await v.locator('#nav [aria-current=true]').getAttribute('data-value'),id);
        if(!app&&id==='share')assert.equal(await v.locator('#pickStage .try').textContent(),'示例文件');
        assert.equal(await v.locator('#nav button[aria-current=true] svg').evaluate(el=>getComputedStyle(el).animationName),'none','legacy press cannot delay zoom');
        const icons=await navIcons();
        assert.ok(icons[i][2]>positions[i][2]*1.29,'hover clearly magnifies '+id+' '+icons[i][2]+' from '+positions[i][2]);
        assert.ok(icons[i][1]<positions[i][1]-2,'hover lifts '+id);
        assert.ok(icons.every((item,index)=>index===0||item[0]-icons[index-1][0]>(item[2]+icons[index-1][2])/2),'no overlapping tabs');
        await shot(id);
      }
      await v.mouse.move(5,450);await idle(340);
      await v.mouse.move(app?284:576,26);
      await idle(310);await v.mouse.move(x(0),y);await idle(260);
      assert.ok(positions[0][1]-positions[order.length>>1][1]>6&&positions.at(-1)[1]-positions[order.length>>1][1]>6,'icons follow a wheel '+JSON.stringify(positions));
      assert.ok(positions[1][1]>positions[2][1]&&positions[5][1]>positions[4][1],'adjacent slots stay curved');
      await v.mouse.down();
      for(const i of [1,3,6,4,2,0,5,2,4]){
        await v.mouse.move(x(i),y,{steps:2});
        assert.equal(await current(),order[i],'drag selects each destination');
      }
      await v.mouse.up();await idle(320);assert.equal(await current(),order[4]);
      assert.ok(await v.evaluate(()=>!panelEffects.size&&document.querySelectorAll('.page.active').length===1));
      await v.mouse.move(x(4),y-65);await idle(520);
      assert.ok(await v.evaluate(()=>Array.from(document.querySelectorAll('#nav button span')).every(s=>Number(getComputedStyle(s).opacity)<.01)));
      if(app){
        await v.evaluate(()=>{emit({type:'motion',enabled:false});emit({type:'collapse'})});await idle(100);
        assert.ok(await v.evaluate(()=>!mask.gaze&&document.getElementById('moonOrb').getAnimations({subtree:true}).length===0));
        await v.evaluate(()=>{const order=['home','todo','music'];applyModules(normalize(order),true);function normalize(order){return {...layoutData,menu:{order:[...order,'auth','share','search','mail','memory','translate'],enabled:order}}}});
        await idle(130);assert.ok(!await v.isVisible('#moonOrb'));
        await v.mouse.move(284,26);await idle(200);
        assert.equal(await current(),'home');
        assert.deepEqual(await enabled(),['home','todo','music']);
        await v.hover('#nav [data-value=todo]');assert.equal(await current(),'todo');
        await v.evaluate(()=>applyModules({...layoutData,menu:{...layoutData.menu,enabled:['mail']}},true));
        await idle(70);
        assert.equal(await current(),'mail');
        assert.equal(await v.locator('#nav button:not([hidden])').count(),1);
        assert.equal(await v.locator('#arcHalo').evaluate(el=>el.getAnimations().length),0);
        await v.evaluate(()=>emit({type:'motion',enabled:true}));
      }
      await theme();await v.click('[data-theme-id=jade]');await v.click('[data-style-choice=classic]');
      await go();assert.equal(await v.getAttribute('body','data-skin'),'classic');
      assert.equal(await v.getAttribute('body','data-theme'),'jade');
      assert.ok(!await v.isVisible('#moonOrb'));
      assert.deepEqual(errors,[]);
      console.log('PASS',form,'style persistence, orb gaze, hover zoom, arc, drag, rapid reversal, fade, restore');
      await v.close();
    }
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
