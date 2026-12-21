const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM});
 try{
  const p=await b.newPage({viewport:{width:568,height:820},offline:true});
  p.setDefaultTimeout(2600);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    window.chrome=window.chrome||{};const bridge=chrome.webview=new EventTarget();
    window.emit=data=>bridge.dispatchEvent(new MessageEvent('message',{data}));
    window.sent=[];bridge.postMessage=m=>sent.push(m);
  });
  const send=data=>p.evaluate(data=>emit(data),data),wait=ms=>p.waitForTimeout(ms);
  const snap=(name,height=710)=>p.screenshot({path:path.resolve(__dirname,'../obj/'+name+'.png'),clip:{x:0,y:0,width:568,height},omitBackground:true});
  const settings=async type=>{if(!await p.isVisible('#sizePanel')){await send({type:'settings'});await wait(240)}await p.click('#sizeTitle [data-value='+type+']');await wait(200)};
  const close=async()=>{await p.keyboard.press('Escape');await wait(350)};
  const drag=async(a,z)=>{
    const [r,t]=await Promise.all([a,z].map(v=>p.locator(v).boundingBox()));
    await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();
    await p.mouse.move(t.x+t.width/2,t.y+t.height/2,{steps:10});await p.mouse.up();await wait(260);
  };
  const nav=()=>p.evaluate(()=>Array.from(document.querySelectorAll('#nav button:not([hidden])'),b=>b.dataset.value));
  await p.goto(pathToFileURL(path.resolve(__dirname,'../out/ui/index.html')).href);
  await wait(450);assert.deepEqual(errors,[]);
  await p.mouse.click(284,188,{button:'right'});await wait(260);assert.ok(await p.isHidden('#sizePanel'));
  await settings('modules');await snap('menu50');
  await drag('[data-module=home]','[data-module=music]');assert.equal((await nav())[0],'home');
  await p.click('[data-module=music]');assert.ok(!(await nav()).includes('music'));
  await p.click('[data-module=music]');assert.equal((await nav())[1],'music');
  await p.click('[data-layout=home]');await wait(340);await snap('home50');
  await drag('[data-module=weatherTile]','[data-module=dateTile]');
  assert.equal(await p.getAttribute('#homeGrid button:nth-child(2)','data-widget'),'weatherTile');
  await p.click('[data-module=agendaTile]');assert.equal(await p.locator('.homeTile').count(),3);
  await p.click('[data-module=agendaTile]');await p.fill('#homeCity','上海');await p.click('#findCity');
  const msg=await p.evaluate(()=>sent.filter(m=>m.type==='homeWeather').at(-1));
  assert.ok(!msg.auto&&msg.explicit);
  await send({type:'weatherResult',request:msg.request,auto:false,query:'上海',label:'上海',condition:'多云',celsius:18.4,zone:'Asia/Shanghai'});
  assert.match(await p.textContent('[data-widget=weatherTile]'),/18°/);
  await close();await p.reload();await wait(390);await p.mouse.move(284,28);await wait(420);
  assert.equal((await nav())[0],'home');assert.ok(await p.isVisible('#home.active'));
  await drag('[data-widget=agendaTile]','[data-widget=clockTile]');assert.equal(await p.getAttribute('#homeGrid button:first-child','data-widget'),'agendaTile');
  await settings('themes');
  const png=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=840;c.height=405;const g=c.getContext('2d');
    const bg=g.createLinearGradient(15,300,640,120);bg.addColorStop(0,'#504cd2');bg.addColorStop(.65,'#053559');bg.addColorStop(1,'#e88d73');g.fillStyle=bg;g.fillRect(0,0,840,405);
    return c.toDataURL().split(',')[1];
  });
  await p.setInputFiles('#wallFile',{name:'测试.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await p.waitForSelector('#wallOptions');await p.focus('#wallScale');await p.keyboard.press('ArrowRight');
  await snap('wall50');await p.reload();await wait(520);
  assert.equal(await p.inputValue('#wallScale'),'101');assert.ok(await p.locator('#userBackdrop').evaluate(el=>el.naturalWidth===840));
  await settings('themes');await p.click('#clearWall');await p.waitForSelector('#wallOptions',{state:'hidden'});
  await send({type:'fullscreen',enabled:true});await wait(250);await settings('appearance');
  for(const shape of ['edge','compact','open']){
    await p.click('[data-shape='+shape+']');
    await p.focus('#slide-top');await p.keyboard.press('Home');
    for(let n=0;n<17;n++)await p.keyboard.press('ArrowRight');
    await wait(335);
    assert.equal(await p.locator('#dock').evaluate(el=>el.offsetTop),17,shape+' top preview');
    if(shape==='edge'){
      await p.focus('#transparency');await p.keyboard.press('PageUp');await wait(150);
      assert.ok(await p.locator('#island').evaluate(el=>+getComputedStyle(el).opacity<.94));
    }
  }
  await p.fill('#val-width','360');await p.fill('#val-height','222');
  await p.click('#sizeForm [type=submit]');await send({type:'fullscreen',enabled:false});await wait(380);await snap('compactHome50',255);
  assert.equal(await p.locator('#dock').evaluate(el=>el.offsetTop),17);
  await send({type:'fullscreen',enabled:true,hide:true});await wait(270);
  assert.ok(await p.evaluate(()=>document.body.classList.contains('gameHidden')&&sent.filter(m=>m.type==='hitAreas').at(-1).rects.length===0));
  await send({type:'fullscreen',enabled:false,hide:false});await wait(330);
  assert.ok(await p.isVisible('#dock'));assert.deepEqual(errors,[]);
  console.log('Menu and widget reorder, city, theme image, reload, transparent hit areas, live top preview, opacity and game mode passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
