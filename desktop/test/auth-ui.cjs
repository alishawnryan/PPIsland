'use strict';
// Offline WebView bridge driving the real Windows authenticator in an isolated folder.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const host=require('./auth-host.cjs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM,headless:true});
  const auth=host();
  try{
    for(const small of [false,true]){
      const p=await browser.newPage({viewport:{width:568,height:690},offline:true});
      p.setDefaultTimeout(3500);
      const errors=[],network=[];
      p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
      await p.exposeFunction('localAuth',msg=>auth.send(msg));
      await p.addInitScript({path:path.join(__dirname,'../vendor/qr/dist/jsQR.js')});
      await p.addInitScript(small=>{
        if(small)localStorage.setItem('pp-island.sizes.v1',JSON.stringify({current:{width:360,height:222,radius:26,top:8},custom:[]}));
        window.chrome=window.chrome||{};
        const bus=window.chrome.webview=new EventTarget();
        bus.postMessage=async m=>{
          if(!m.type.startsWith('auth'))return;
          const data=await localAuth(m);
          if(m.type==='authRefresh'&&data.code)window.refreshed=data.code;
          if(data.type)bus.dispatchEvent(new MessageEvent('message',{data}));
        };
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copied=value}});
      },small);
      const snap=async name=>{
        await p.waitForTimeout(240);
        await p.locator('#dock').screenshot({path:path.join(__dirname,'../obj/auth54-'+(small?'small-':'')+name+'.png'),omitBackground:true});
        assert.deepEqual(await p.evaluate(()=>['#auth header','#authMain','#authActions'].filter(s=>{
          const n=document.querySelector(s);return n&&n.clientWidth>0&&n.scrollWidth>n.clientWidth+1;
        })),[]);
      };
      const open=async()=>{await p.hover('#nav [data-value=auth]');await p.waitForTimeout(300)};
      const seed='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
      await p.goto(pathToFileURL(path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html')).href);
      await p.waitForTimeout(510);await p.mouse.move(284,28);await p.waitForTimeout(350);
      await open();
      assert.ok(await p.isVisible('#authSecret'),'first view must allow a secret without an email');
      await snap('quick');
      await p.fill('#authSecret',seed);
      await p.waitForFunction(()=>/^\d{6}$/.test(document.querySelector('#authDigits')?.textContent));
      await snap('code');
      await p.click('#authCode');
      assert.match(await p.evaluate(()=>window.copied),/^\d{6}$/);
      await p.click('#authSave');await p.fill('#authLabel','工作台');await p.click('#authConfirm');
      await p.waitForSelector('#authDelete:visible');
      await p.click('#authSaved');await p.waitForSelector('.authRecord');
      assert.doesNotMatch(await p.textContent('#auth'),new RegExp(seed));
      await snap('saved');
      await p.click('.authRecord');await p.click('#authView');await p.waitForSelector('#authPlain:visible');
      assert.equal(await p.textContent('#authPlain'),seed);await snap('reveal');
      await p.click('#authHide');assert.equal(await p.textContent('#authPlain'),'');
      await p.click('#authQr');await p.waitForSelector('#qrZoom svg');
      const uri=await p.evaluate(async()=>{
        const svg=document.querySelector('#qrZoom svg');
        const img=new Image(),size=Math.round(svg.getBoundingClientRect().width);
        img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
        await img.decode();
        const c=document.createElement('canvas');c.width=c.height=size;
        const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,size,size);ctx.drawImage(img,0,0,size,size);
        return jsQR(ctx.getImageData(0,0,size,size).data,size,size)?.data;
      });
      assert.equal(new URL(uri).searchParams.get('secret'),seed);
      assert.equal(new URL(uri).host,'totp');
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('#qrZoom svg').count(),0);
      await p.click('#authDelete');await p.waitForSelector('#authConfirm');
      assert.equal(require('node:fs').readdirSync(auth.store).length,1);
      await p.click('#authConfirm');await p.waitForFunction(()=>document.querySelector('#authResults').textContent.includes('还没有'));
      await p.click('#authAdd');await snap('create');
      await p.fill('#authEmail','test+1@example.invalid');await p.click('#authLookup');
      await p.click('#authView');await p.waitForSelector('#authPlain:visible');
      assert.match(await p.textContent('#authPlain'),/^[A-Z2-7]{32}$/);
      await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
      assert.equal(await p.textContent('#authPlain'),'');
      await p.fill('#authSecret','otpauth://totp/Test:work?secret='+seed+'&digits=8&period=15&algorithm=SHA256');
      await p.waitForSelector('#authQr:visible');await snap('eight');
      assert.match(await p.textContent('#authDigits'),/^\d{8}$/);
      if(small){
        await p.evaluate(()=>{window.refreshed=''});
        await p.waitForFunction(()=>window.refreshed&&document.querySelector('#authDigits').textContent===window.refreshed,undefined,{timeout:18000});
        console.log('PASS real 15-second refresh for 8-digit SHA256 code');
      }
      await p.click('#authQr');
      await p.waitForSelector('#qrZoom svg');await p.click('#qrZoom');
      await p.hover('#nav [data-value=music]');await p.waitForTimeout(250);
      assert.equal(await p.inputValue('#authSecret'),'');
      assert.equal(await p.textContent('#authDigits'),'');
      assert.equal(await p.locator('#qrZoom svg').count(),0);
      assert.ok(!JSON.stringify(await p.evaluate(()=>({...localStorage,...sessionStorage}))).includes(seed));
      assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
      console.log('PASS',small?'minimum':'default','quick / save / list / reveal / QR decode / delete / create / lock / offline');
      await p.close();
    }
  }finally{await auth.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
