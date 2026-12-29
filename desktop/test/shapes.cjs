'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM});
  try{
    const p=await b.newPage({viewport:{width:568,height:740},offline:true});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(2300);
    await p.addInitScript(()=>{
      window.chrome=window.chrome||{};
      const bus=window.chrome.webview=new EventTarget();window.messages=[];
      bus.postMessage=m=>messages.push(m);
      window.emit=m=>bus.dispatchEvent(new MessageEvent('message',{data:m}));
    });
    const send=m=>p.evaluate(m=>emit(m),m), wait=n=>p.waitForTimeout(n);
    const style=id=>p.click('[data-shape="'+id+'"]');
    const state=()=>p.getAttribute('#dock','data-mode');
    const dims=()=>p.locator('#dock').evaluate(d=>[d.offsetWidth,d.offsetHeight,d.offsetTop]);
    const fill=(key,n)=>p.fill('#val-'+key,String(n));
    const snap=name=>p.screenshot({path:path.resolve(__dirname,'../obj/'+name+'.png'),omitBackground:true});
    const apply=async()=>{await p.click('#sizeForm [type=submit]');await p.mouse.move(2,440);await wait(360)};
    const settings=async()=>{await send({type:'settings'});await wait(295)};
    const full=enabled=>send({type:'fullscreen',enabled});
    await p.goto(pathToFileURL(path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html')).href);await wait(460);
    assert.equal(await state(),'compact');
    await p.mouse.move(284,36);await wait(255);
    assert.ok(await p.isVisible('#dockSettings'),'gear missing');
    await p.click('#dockSettings');await wait(240);
    assert.equal(await p.locator('[data-shape]').count(),3);await snap('appearance48');
    await style('open');await wait(305);
    await p.screenshot({path:path.resolve(__dirname,'../obj/preview48.png'),clip:{x:0,y:0,width:568,height:696},omitBackground:true});
    await style('edge');await p.getByRole('button',{name:'宽屏',exact:true}).click();await wait(170);
    assert.equal(await p.inputValue('#val-width'),'120');
    assert.equal(await p.getAttribute('[data-shape=edge]','aria-pressed'),'true');
    await p.click('[data-do=resetSize]');
    await style('compact');await fill('width',248);await fill('height',39);await fill('top',6);
    await style('open');await fill('width',494);await fill('height',244);await fill('top',16);
    await p.click('[data-scope="todo"]');await fill('height',315);
    await style('edge');await fill('width',130);await fill('height',10);await fill('top',5);
    await p.focus('#val-stroke');await p.keyboard.press('ArrowRight');
    await p.fill('#sizeName','三态');await p.click('[data-do=savePreset]');await apply();
    assert.equal(await state(),'edge');assert.deepEqual(await dims(),[130,10,5]);
    await p.reload();await wait(480);assert.deepEqual(await dims(),[130,10,5]);
    assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('#dock')).getPropertyValue('--edge-stroke')),'2px');
    await p.mouse.move(284,7);await wait(285);assert.equal(await state(),'open');
    assert.deepEqual(await dims(),[494,244,16]);
    await p.hover('#nav [data-value=todo]');await wait(295);assert.deepEqual(await dims(),[494,315,16]);
    await p.mouse.move(2,440);await wait(350);assert.equal(await state(),'edge');
    await settings();await style('compact');await apply();
    assert.deepEqual(await dims(),[248,39,6]);
    await settings();await style('open');await apply();
    assert.equal(await state(),'open');await p.reload();await wait(480);
    assert.deepEqual(await dims(),[494,244,16]);
    await p.mouse.move(284,36);await p.mouse.move(2,430);await wait(300);assert.equal(await state(),'open');
    await p.click('#dockSettings');await wait(230);await full(true);await wait(180);
    assert.ok(await p.isHidden('#sizePanel'));assert.equal(await state(),'edge');assert.deepEqual(await dims(),[130,10,2]);
    await p.mouse.move(284,5);await wait(240);assert.equal(await state(),'compact');
    await wait(2080);assert.equal(await state(),'open');await p.mouse.move(1,440);await wait(330);assert.equal(await state(),'edge');
    await full(false);await wait(375);assert.equal(await state(),'open');
    await settings();await p.click('[data-do=resetSize]');await p.getByRole('button',{name:'三态',exact:true}).click();await apply();
    assert.deepEqual(await dims(),[130,10,5]);
    await settings();await style('open');await p.click('[data-scope="all"]');
    await fill('width',360);await fill('height',222);await apply();
    for(const id of ['music','mail','todo','search','share','auth','memory','translate','home']){
      await p.evaluate(id=>openPage(id),id);await wait(270);
      const faults=await p.evaluate(id=>{
        const gear=document.querySelector('#dockSettings'),r=gear.getBoundingClientRect(),problems=[];
        if(!gear.contains(document.elementFromPoint(r.x+12,r.y+12)))problems.push('gear');
        for(const el of document.querySelectorAll('#'+id+' header button, #'+id+' header input, #'+id+' .trackTop button')){
          const t=el.getBoundingClientRect();
          if(t.width&&t.right>r.left&&t.top<r.bottom&&t.bottom>r.top)problems.push(el.id||el.className);
        }
        return problems;
      },id);
      await snap('min48-'+id);assert.deepEqual(faults,[],id+' gear overlaps '+faults);
    }
    assert.deepEqual(errors,[]);console.log('Gear across nine modules, three independent layouts, module overrides, presets, reload, fullscreen and dwell passed.');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
