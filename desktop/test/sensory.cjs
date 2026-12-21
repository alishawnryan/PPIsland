'use strict';
const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const old=process.argv.includes('--baseline');
const root=path.resolve(__dirname,old?'../obj/v040/ui':'../out/ui');
const shotPath=name=>path.join(__dirname,'../obj',name+'.png');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM||undefined});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:568,height:500},offline:true});
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.chrome=window.chrome||{};
      const bus=window.chrome.webview=new EventTarget();
      window.emit=data=>bus.dispatchEvent(new MessageEvent('message',{data}));
      window.sent=[];bus.postMessage=m=>sent.push(m);
      window.trackFixture=(p,moving=true)=>emit({type:'sample',track:{name:'日落之前',artist:'音乐人',duration:200000,id:'220',provider:'netease'},
        raw:{title:'日落之前 - 音乐人',ratio:p,playing:moving,seekable:true}});
    });
    await page.goto(pathToFileURL(path.join(root,'index.html')).href);
    await page.waitForTimeout(440);
    await page.evaluate(()=>{
      trackFixture(.52);
      const m=sent.find(m=>m.type==='lyrics');
      if(m)emit({type:'reply',id:m.id,ok:true,body:JSON.stringify({code:200,lrc:{lyric:'[00:10.00]晚风在耳边轻轻唱\n[02:45.50]下一句'}})});
    });
    const hitState=()=>page.evaluate(()=>sent.filter(m=>m.type==='hitAreas').at(-1)?.rects??[]);
    const first=await hitState();
    const enter=await page.evaluate(async()=>{
      const dock=document.querySelector('#dock');
      const frame=()=>new Promise(requestAnimationFrame);
      await frame();
      dock.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
      let t=performance.now(),a=null,open=null;
      do{
        await frame();
        const nav=document.querySelector('#nav'),r=nav.getBoundingClientRect();
        const at=document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5);
        if(at?.closest('#nav'))a??=Math.round(performance.now()-t);
        if(+getComputedStyle(nav).opacity>=.86&&a!=null)open??=Math.round(performance.now()-t);
      }while(performance.now()-t<440&&!open);
      return {navReachable:a,navVisible:open};
    });
    await page.waitForTimeout(380);
    const expanded=await hitState();
    const motion=await page.evaluate(async()=>{
      const dock=document.querySelector('#dock'),frames=()=>new Promise(requestAnimationFrame);
      const s=()=>document.querySelector('.page.active').getBoundingClientRect().width/document.querySelector('#island').offsetWidth;
      const tab=id=>document.querySelector('#nav [data-value='+id+']');
      const go=id=>tab(id).dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
      await frames();let start=performance.now();go('mail');
      let half=null,large=null;
      do{
        await frames();const width=s();
        if(width>.5)half??=Math.round(performance.now()-start);
        if(width>.9)large??=Math.round(performance.now()-start);
      }while(performance.now()-start<420&&!large);
      const names=['todo','share','todo','search','mail','search','todo','share','todo','search','mail','music'];
      let peak=0,min=1,dropped=0;
      for(const name of names){
        go(name);
        if(dock.dataset.page!==name)dropped++;
        for(let i=0;i<3;i++)await frames();
        peak=Math.max(peak,document.querySelectorAll('.page.travelling').length);
        min=Math.min(min,s());
      }
      return {half,large,peak,dropped,minAfterThreeFrames:+min.toFixed(2)};
    });
    await page.waitForTimeout(400);
    const sample=async()=>page.evaluate(()=>{
      const light=document.querySelector('#reflectedLight'),wave=document.querySelector('#wave'),fill=document.querySelector('#playedTrack');
      const glow=document.querySelector('#flowLight');
      const r=wave.getBoundingClientRect();
      return {
        x:light?light.getBoundingClientRect().x:null,y:light?light.getBoundingClientRect().y:null,
        alpha:light?Number(getComputedStyle(light).opacity):0,
        progress:fill?(fill.getBoundingClientRect().right-r.left)/r.width:null,
        flow:glow?getComputedStyle(glow).transform:null, count:document.querySelectorAll('.page.travelling').length
      };
    });
    await page.mouse.move(95,110);
    await page.waitForTimeout(200);
    const left=await sample();
    await page.mouse.move(463,78,{steps:8});
    await page.waitForTimeout(175);
    const right=await sample();
    await page.screenshot({path:shotPath(old?'sensory-old':'sensory-playing'),omitBackground:true});
    await page.evaluate(()=>trackFixture(.53,false));
    await page.waitForTimeout(180);
    const frozen=await sample();
    await page.waitForTimeout(235);
    const paused=await sample();
    await page.evaluate(()=>{trackFixture(.7);emit({type:'motion',enabled:false})});
    await page.waitForTimeout(160);
    const reduced=await sample();
    await page.waitForTimeout(160);
    const still=await sample();
    await page.evaluate(()=>emit({type:'motion',enabled:true}));
    await page.mouse.move(552,416);
    await page.waitForTimeout(160);
    const end=await page.locator('#dock').getAttribute('data-mode');
    console.log(old?'0.4.0':'current',enter,motion,{end,left,right,paused,reduced});
    function test(ok,what){if(!ok)errors.push(what)}
    test(enter.navReachable!==null&&enter.navReachable<145,'menu not reachable within 145ms');
    test(motion.half!==null&&motion.half<=78,'incoming page remains tiny >78ms');
    test(motion.large!==null&&motion.large<155,'page does not reach 90% within 155ms');
    test(!motion.dropped&&motion.peak<=2&&!left.count,'old pages still being composited after a fast turn');
    test(motion.minAfterThreeFrames>.3,'page remains small on reversal');
    test(end==='compact','pointer exit waits more than 160ms to start closing');
    test(right.x-left.x>150&&right.y<left.y&&right.alpha>0&&right.alpha<=.24,'subtle moving background light missing');
    test(left.flow&&left.flow!==right.flow,'flow does not travel');
    test(Math.abs(left.progress-.52)<.02&&right.progress>left.progress,'progress does not interpolate');
    test(paused.flow===frozen.flow&&Math.abs(paused.progress-.53)<.002&&paused.progress===frozen.progress,'pause does not freeze actual time');
    test(still.flow===reduced.flow&&still.alpha===0,'reduced motion still animates');
    test(first.length===1&&first[0][3]===46,'compact hit area must leave the desktop clickable');
    test(expanded[0]?.[3]>210&&expanded[0]?.[0]>5,'menu hit area did not expand');
    await page.evaluate(()=>emit({type:'settings'}));
    await page.waitForTimeout(360);
    const panels=await hitState();
    const rect=await page.locator('#sizePanel').boundingBox();
    console.log('settings',rect,panels);
    const hostPanel=panels[1];
    test(hostPanel&&hostPanel[1]+hostPanel[3]>panels[0][1]+panels[0][3],'settings cannot be clicked outside the island');
    test(hostPanel&&Math.abs(hostPanel[1]-rect.y)<2&&Math.abs(hostPanel[2]-rect.width)<2,'settings hit area must follow the final layout after its opening animation');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
