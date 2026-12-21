'use strict';
// Exercise the phone UI with real local relay sessions. Clipboard APIs are
// isolated so these tests never read or overwrite the system clipboard.
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createRelay}=require(process.env.PP_RELAY||'../../server/relay.cjs');
(async()=>{
  const key='test-'.repeat(10),dir=fs.mkdtempSync(path.join(os.tmpdir(),'pp-phone-'));
  const server=createRelay({dir,key});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const root='http://127.0.0.1:'+server.address().port;
  async function api(name,method,body){
    const res=await fetch(root+'/api/'+name,{method,body,headers:{Authorization:'Bearer '+key}});
    assert.equal(res.status,200);return res.json();
  }
  async function publish(items){
    const entries=items.map(({name,kind,value})=>({name,kind,size:Buffer.byteLength(value)}));
    const {id,text}=await api('shares','POST',JSON.stringify(entries));
    assert.equal(text,'inline');
    for(let n=0;n<items.length;n++)await api(id+'/f/'+n,'PUT',items[n].value);
    await api(id+'/publish','POST');
    return root+'/s/'+id+'/';
  }
  const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM||undefined});
  try{
    const sample={name:'文字片段',kind:'text',value:'今晚 7 点，江边见 🌙\n带上相机和三脚架。'};
    const tricky={...sample,value:'  <img src=x> </textarea>  \n保留  空格   & 1234  '};
    const raw={name:'文字片段-112233.txt',kind:'file',value:'original attachment'};
    const link=await publish([sample]),mixed=await publish([tricky,raw,sample]);
    const errors=[];
    for(const mode of ['api','selection','manual']){
      const page=await browser.newPage({viewport:{width:mode==='selection'?320:390,height:800},isMobile:true,hasTouch:true});
      page.setDefaultTimeout(3200);
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(mode=>{
        window.copies=[];
        Object.defineProperty(navigator,'clipboard',{value:mode==='selection'?undefined:{writeText:async text=>{
          if(mode==='manual')throw Error('denied');
          copies.push(text);
        }}});
        document.execCommand=command=>{
          if(command!=='copy'||mode!=='selection')return false;
          const f=document.activeElement;
          copies.push(f.value.slice(f.selectionStart,f.selectionEnd));return true;
        };
      },mode);
      await page.goto(link);
      await page.getByText('复制全文',{exact:true}).waitFor();
      assert.equal(await page.locator('ul a').count(),0);
      assert.equal(await page.locator('textarea').inputValue(),sample.value);
      if(mode==='api')await page.screenshot({path:path.resolve(__dirname,'../obj/phone-copy.png')});
      await page.locator('.copy').tap();
      if(mode==='manual'){
        await page.locator('.snippet small').waitFor();
        assert.match(await page.textContent('.snippet small'),/长按/);
        assert.equal(await page.locator('textarea').evaluate(f=>f.selectionEnd-f.selectionStart),sample.value.length);
      }else assert.deepEqual(await page.evaluate(()=>copies),[sample.value]);
      await page.goto(mixed);
      await page.locator('.copy:enabled').nth(1).waitFor();
      assert.equal(await page.locator('ul a').count(),1);
      assert.equal(await page.getAttribute('ul a','download'),raw.name);
      assert.equal(await page.locator('textarea').first().inputValue(),tricky.value);
      assert.equal(await page.locator('img').count(),0);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(mode!=='manual'){
        await page.locator('.copy').first().tap();
        await page.locator('.copy').last().tap();
        assert.deepEqual(await page.evaluate(()=>copies),[tricky.value,sample.value]);
      }
      await page.close();
    }
    assert.deepEqual(errors,[]);
    console.log('Phone view: text and mixed, API, LAN selection and manual fallback, escaping and real .txt attachment passed');
  }finally{await browser.close();await server.stop();fs.rmdirSync(dir)}
})().catch(e=>{console.error(e);process.exitCode=1});
