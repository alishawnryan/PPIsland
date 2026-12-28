'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const html=path.resolve(__dirname,'../../PP灵动岛-冰镜与追光-交互样稿.html');
const sample=pathToFileURL(html).href,host='https://preview.pp.local/index.html';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM,headless:true});
  const errors=[];
  async function tab(width=1100,height=762){
    const p=await browser.newPage({viewport:{width,height}});
    p.setDefaultTimeout(3500);
    p.on('pageerror',e=>errors.push(e.message));
    return p;
  }
  try{
    const p=await tab();
    await p.goto(sample);
    const wait=n=>p.waitForTimeout(n);
    const mode=type=>p.waitForSelector('#dock[data-mode="'+type+'"]',{state:'attached'});
    const click=s=>p.locator(s).click();
    const pressed=()=>p.getAttribute('#songLike','aria-pressed');
    const select=look=>click('#duoTop [data-look='+look+']');
    const nav=id=>p.locator('#nav button[data-value='+id+']');
    await mode('open');
    assert.equal(await p.locator('#duoConnect').isVisible(),false);
    await click('#songLike');
    assert.equal(await pressed(),'true');
    await click('#music [data-do=next]');
    assert.equal(await pressed(),'false');
    await click('#music [data-do=prev]');
    assert.equal(await pressed(),'true');
    await click('#heart');assert.equal(await p.getAttribute('#dock','data-detail'),'lyrics');
    await click('#heart');await click('#play');
    assert.equal(await p.evaluate(()=>playing),false);
    const captures=[];
    for(const look of ['lens','beam']){
      await select(look);await wait(330);
      assert.equal(await p.getAttribute('#nav','data-motion'),look);
      assert.equal(await p.getAttribute('#dock','data-page'),'music');
      assert.equal(await pressed(),'true');
      captures.push(await p.evaluate(()=>[getComputedStyle(area).background,getComputedStyle($('#play')).background,$('#nav [data-value=music] svg').innerHTML,$('#heart svg').innerHTML]));
      for(const item of ['home','mail','search','todo','share','auth','music']){
        await nav(item).hover();
        await p.waitForSelector('#dock[data-page='+item+']',{state:'attached'});
        await wait(205);
        assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('.page.active'),e=>e.id)),[item]);
      }
      const a=await nav('music').boundingBox(),b=await nav('home').boundingBox();
      for(let i=0;i<5;i++){
        const dst=i%2?a:b;await p.mouse.move(dst.x+dst.width*.5,dst.y+dst.height*.5,{steps:5});
      }
      await wait(470);
      assert.equal(await p.getAttribute('#dock','data-page'),'home');
      assert.equal(await p.locator('.travelling').count(),0);
      await p.mouse.move(3,110);await wait(350);
      await mode('open');await select(look==='beam'?'lens':'beam');
      assert.equal(await p.getAttribute('#dock','data-page'),'home');
      await nav('music').hover();await wait(280);
    }
    for(let i=0;i<4;i++)assert.notEqual(captures[0][i],captures[1][i]);
    await click('[data-form=compact]');await wait(420);
    await mode('compact');await p.mouse.move(550,362);await wait(490);await mode('open');
    await p.mouse.move(15,252);await wait(480);await mode('compact');
    await click('[data-form=edge]');await wait(380);await mode('edge');
    await p.mouse.move(550,364);await wait(450);await mode('compact');
    await wait(2020);await mode('open');
    await click('[data-form=open]');
    await click('#dockSettings');await click('#sizeTitle [data-value=themes]');
    await click('#themePanel [data-look=beam]');
    assert.equal(await p.getAttribute('body','data-duo'),'beam');
    await p.keyboard.press('Escape');
    await p.reload();
    await p.waitForSelector('body[data-duo=beam]');
    await p.close();
    console.log('PASS seven panels per theme, controls, simulated favorites, keyboard, rapid reversals, compact, edge, settings, persistence');
    const live=await tab();
    await live.route(host,r=>r.fulfill({path:html,contentType:'text/html; charset=utf-8'}));
    await live.addInitScript(()=>{
      window.chrome=window.chrome||{};
      const channel=window.chrome.webview=new EventTarget();
      window.cmds=[];
      channel.postMessage=m=>window.cmds.push(m);
      window.emit=m=>channel.dispatchEvent(new MessageEvent('message',{data:m}));
      window.fake=(token,liked=false)=>{
        const title='示例歌曲 '+token+' - 测试歌手';
        window.emit({type:'sample',raw:{title,liked,heartToken:token,playing:false,ratio:.45},track:{id:token,name:title,artist:'演示',provider:'netease',duration:123000}});
      };
    });
    await live.goto(host);
    assert.equal(await live.evaluate(()=>cmds.some(m=>m.type==='connect')),false);
    await live.click('#duoConnect');
    await live.waitForFunction(()=>document.body.hasAttribute('data-follow')&&cmds.some(m=>m.type==='connect'));
    assert.equal(await live.isDisabled('#songLike'),true);
    await live.evaluate(()=>fake('one'));
    await live.click('#songLike');assert.equal(await live.isDisabled('#songLike'),true);
    assert.equal(await live.getAttribute('#songLike','aria-pressed'),'false');
    await live.evaluate(()=>document.getElementById('songLike').click());
    const cmds=()=>live.evaluate(()=>window.cmds.filter(m=>m.type==='control'));
    let actions=await cmds();
    assert.equal(actions.length,1);assert.equal(actions[0].action,'like');
    const reply=(id,ok)=>live.evaluate(d=>emit(d),{type:'reply',id,ok});
    await live.evaluate(()=>fake('two'));await reply(actions[0].id,true);
    assert.equal(await live.getAttribute('#songLike','aria-pressed'),'false');
    await live.click('#songLike');actions=await cmds();
    assert.equal(actions.at(-1).heartToken,'two');await reply(actions.at(-1).id,false);
    assert.equal(await live.getAttribute('#songLike','aria-pressed'),'false');
    await live.click('#songLike');await reply((await cmds()).at(-1).id,true);
    assert.equal(await live.getAttribute('#songLike','aria-pressed'),'true');
    await live.click('#songLike');
    const last=(await cmds()).at(-1);
    assert.equal(last.action,'unlike');await reply(last.id,true);
    assert.equal(await live.getAttribute('#songLike','aria-pressed'),'false');
    await live.evaluate(()=>fake('new',true));
    assert.equal(await live.getAttribute('#songLike','aria-pressed'),'true');
    await live.click('#duoConnect');await live.waitForSelector('body:not([data-follow])');
    assert.equal((await cmds()).length,0);
    await live.close();
    assert.deepEqual(errors,[]);
    console.log('PASS simulated NetEase ack, state changes, duplicate click, stale response, rejection, unlike and disconnect');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
