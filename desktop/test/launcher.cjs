const assert=require('node:assert/strict'),{chromium}=require('playwright');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM||undefined});
 try{
  const p=await b.newPage({viewport:{width:568,height:500},offline:true});
  p.setDefaultTimeout(4000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    window.chrome=window.chrome||{};
    const bus=chrome.webview=new EventTarget();
    window.emit=data=>bus.dispatchEvent(new MessageEvent('message',{data}));
    window.sent=[];bus.postMessage=m=>sent.push(m);
  });
  await p.goto(pathToFileURL(path.resolve(__dirname,'../out/ui/index.html')).href);
  await p.evaluate(()=>{
    emit({type:'catalog',apps:Array.from({length:501},(_,i)=>({id:'id'+i,name:'App'+String(i).padStart(3,'0'),alias:'Quick'+i}))});
    emit({type:'search'});
  });
  await p.waitForTimeout(500);
  const large=await p.locator('#results .program').count();
  assert.ok(large>3&&large<42,'Opening search mounted '+large+' rows for a 3-row viewport');
  await p.click('#query');
  await p.keyboard.press('ArrowUp');
  await p.waitForTimeout(85);
  assert.equal(await p.textContent('#results .active > span:last-child'),'App500');
  const visible=()=>p.evaluate(()=>{
    const el=document.querySelector('#results .active'),box=document.querySelector('#results').getBoundingClientRect();
    const r=el.getBoundingClientRect();return r.bottom<=box.bottom+1&&r.top>=box.top-1;
  });
  assert.equal(await visible(),true);
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(()=>sent.filter(m=>m.type==='launchApp').at(-1)?.item),'id500');
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.textContent('#results .active > span:last-child'),'App000');
  assert.equal(await visible(),true);
  await p.evaluate(()=>{let box=document.getElementById('results');box.scrollTop=box.scrollHeight*.5});
  await p.waitForTimeout(150);
  await p.locator('#results [data-do=pinApp][data-value=id251]').click();
  await p.waitForTimeout(60);
  assert.equal(await p.textContent('#pinnedApps [data-do=launch] > span:last-child'),'App251');
  await p.fill('#query','App314');
  assert.equal(await p.locator('#results .program').count(),1);
  assert.equal(await p.textContent('#results [data-do=launch] > span:last-child'),'App314');
  await p.fill('#query','');
  await p.keyboard.press('ArrowUp');
  await p.waitForTimeout(70);assert.equal(await visible(),true);
  assert.equal(await p.textContent('#results .active > span:last-child'),'App500');
  await p.keyboard.press('Escape');await p.waitForTimeout(290);
  await p.evaluate(()=>emit({type:'search'}));
  await p.waitForTimeout(240);
  assert.equal(await p.textContent('#results .active > span:last-child'),'App251');
  assert.equal(await visible(),true);
  assert.deepEqual(errors,[]);
  console.log('501 apps: bounded viewport, wrap, keyboard launch, scroll, pin, search and clear passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
