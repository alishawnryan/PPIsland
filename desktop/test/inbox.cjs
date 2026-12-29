'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM,headless:true});
  try{
    const v=await browser.newPage({viewport:{width:568,height:692},offline:true});
    v.setDefaultTimeout(2500);
    const errors=[];v.on('pageerror',e=>errors.push(e.message));
    await v.addInitScript(()=>{
      window.chrome=window.chrome||{};window.sent=[];
      const bus=window.chrome.webview=new EventTarget();
      bus.postMessage=m=>sent.push(m);
      window.emit=data=>bus.dispatchEvent(new MessageEvent('message',{data}));
      if(!sessionStorage.seeded){localStorage.setItem('pp.tasks.v1','[{"id":42,"name":"abc","at":1999999999999,"custom":123}, {"unknown":1}]');sessionStorage.seeded=1}
    });
    const send=data=>v.evaluate(m=>emit(m),data);
    const shot=name=>v.screenshot({path:path.resolve(__dirname,'../obj/'+name+'.png'),omitBackground:true});
    const last=type=>v.evaluate(t=>sent.filter(m=>m.type===t).at(-1),type);
    const open=async id=>{await v.mouse.move(284,28);await v.waitForTimeout(320);await v.hover('#nav [data-value='+id+']');await v.waitForTimeout(255)};
    await v.goto(pathToFileURL(path.resolve(__dirname,process.env.PP_UI||'../out/ui','index.html')).href);
    await v.waitForTimeout(470);
    const account=(account,address)=>send({type:'mailAccount',service:'Gmail',account,address});
    const epoch=Date.now()-75000;
    const row=(uid,from,read=false)=>({uid:String(uid),from,address:'from@example.invalid',title:'关于下周的项目进度安排',stamp:epoch+uid*1000,read});
    const first={type:'mailInbox',account:'a',validity:'5',last:70,unread:3,older:40,rows:Array.from({length:30},(_,i)=>row(70-i,'设计组 '+(70-i)))};
    await account('a','alice@example.invalid');await account('b','bob@example.invalid');
    await send(first);await send({...first,account:'b',rows:[row(70,'财务组')],older:0,unread:1});
    await open('mail');
    const tests=[
      ['Two addresses from one provider are isolated',async()=>{
        assert.equal(await v.locator('.letterRow').count(),30);
        assert.match(await v.textContent('#mail header'),/alice@example.invalid/);
        await shot('inbox45');
        await v.click('#mailSwitcher');await shot('accounts45');
        await v.click('[data-do=selectAccount][data-value=b]');
        assert.equal(await v.locator('.letterRow').count(),1);
        assert.match(await v.textContent('#inbox'),/财务组/);
        await v.click('#mailSwitcher');await v.click('[data-do=selectAccount][data-value=a]');
      }],
      ['A failed sync retains the list and retry targets only the selected mailbox',async()=>{
        await send({type:'mailError',account:'a',op:'mailSync',quiet:true,message:'邮箱同步中断'});
        assert.equal(await v.locator('.letterRow').count(),30);
        await v.click('.mailWarning');
        assert.equal((await last('mailSync')).account,'a');
        await send(first);
        assert.equal(await v.locator('.mailWarning').count(),0);
      }],
      ['Paging preserves older rows on poll and restores scroll',async()=>{
        await v.click('[data-do=mailOlder]');
        const msg=await last('mailPage');
        assert.equal(msg.account,'a');assert.equal(+msg.end,40);
        await send({...first,append:true,older:10,rows:[row(40,'上一页')]});
        await send(first);
        await v.locator('.letterRow').last().click();
        assert.equal((await last('mailRead')).uid,'40');
        await send({type:'mailBody',account:'a',validity:'5',uid:'40',body:'Older'});
        await v.click('[data-do=mailBack]');
        assert.ok(await v.locator('#inbox').evaluate(n=>n.scrollTop)>500);
      }],
      ['Folder identities and background arrivals',async()=>{
        for(const box of ['all','junk','trash']){
          await v.click('[data-do=mailFolder][data-value='+box+']');
          const msg=await last('mailPage');assert.equal(msg.box,box);
          await send({...first,folder:'Folder'+box,box,older:0,rows:[row(70,'folder '+box)]});
          await send({type:'mailDone',account:'a',box});
          await v.click('#mailSync');
          await send({type:'mailError',account:'a',op:'mailPage',box,quiet:true,message:'邮箱同步中断'});
          assert.match(await v.textContent('#inbox'),new RegExp('folder '+box));
          await v.click('.mailWarning');
          await send({...first,folder:'Folder'+box,box,older:0,rows:[row(70,'folder '+box)]});
          await send({type:'mailDone',account:'a',box});
          assert.equal(await v.locator('.mailWarning').count(),0);
          await v.locator('.letterRow').first().click();
          assert.equal((await last('mailRead')).folder,'Folder'+box);
          await send({type:'mailBody',account:'a',validity:'5',uid:'70',folder:'Folder'+box,body:'folder '+box});
          assert.match(await v.textContent('#letter'),new RegExp('folder '+box));
          assert.equal((await last('mailSeen')).folder,'Folder'+box);
          await v.click('[data-do=mailBack]');
        }
        await send({type:'fullscreen',enabled:true});
        await send({...first,account:'b',rows:[{...row(71,'发件人'),fresh:true}],last:71});
        await v.waitForTimeout(170);
        assert.equal(await v.getAttribute('#dock','data-mode'),'edge');
        await send({type:'openInbox',account:'b'});await v.waitForTimeout(270);
        assert.match(await v.textContent('#mail header'),/bob@example.invalid/);
        assert.match(await v.textContent('#inbox'),/发件人/);
        await send({type:'fullscreen',enabled:false});
      }],
      ['Personal records are not rewritten by upgrade or startup',async()=>{
        assert.equal(await v.evaluate(()=>localStorage.getItem('pp.tasks.v1')),'[{"id":42,"name":"abc","at":1999999999999,"custom":123}, {"unknown":1}]');
      }],
      ['Quick 2FA and email codes are separate and hide on exit',async()=>{
        await open('auth');
        await v.fill('#authSecret','JBSWY3DPEHPK3PXP');
        await v.waitForFunction(()=>sent.some(m=>m.type==='authQuick'));
        const msg=await last('authQuick');assert.equal(msg.address,undefined);
        await send({type:'authResult',request:msg.request,label:'示例账号',code:'012345',session:'one',period:30,deadline:Date.now()+60000,expires:Date.now()+25000});
        assert.match(await v.textContent('#auth'),/012\s?345/);await shot('codes45');
        await v.hover('#nav [data-value=music]');
        assert.doesNotMatch(await v.textContent('#auth'),/012\s?345/);
        await v.hover('#nav [data-value=auth]');await v.waitForTimeout(230);
        await v.click('#authMail');await v.fill('#authEmail','alice@example.invalid');await v.click('#authLookup');
        const req=await last('authMail');assert.equal(req.address,'alice@example.invalid');
        await send({type:'authResult',request:req.request,items:[{code:'012345',label:'test',expires:Date.now()+55000,stamp:Date.now()}]});
        assert.match(await v.textContent('#authResults'),/012345/);
        await v.click('#authLookup');const retry=await last('authMail');
        await v.fill('#authEmail','bob@example.invalid');
        await send({type:'authResult',request:retry.request,items:[{code:'123456',label:'test',expires:Date.now()+55000}]});
        assert.doesNotMatch(await v.textContent('#auth'),/123\s?456/);
        assert.doesNotMatch(await v.evaluate(()=>JSON.stringify(localStorage)),/012345|123456/);
      }],
      ['Visibility persists, never removes every entry',async()=>{
        await send({type:'settings'});await v.click('#sizeTitle [data-value=modules]');await v.waitForTimeout(230);await shot('modules45');
        for(const id of ['home','music','search','todo','mail','share','memory','translate','auth'])await v.click('#modulePanel [data-module='+id+']');
        assert.equal(await v.locator('#nav button:not([hidden])').count(),1);
        await v.reload();await v.waitForTimeout(520);await v.mouse.move(0,500);await v.mouse.move(284,28);await v.waitForTimeout(350);
        assert.equal(await v.locator('#nav button:not([hidden])').count(),1);
        assert.equal(await v.getAttribute('#dock','data-page'),'auth');
        await send({type:'settings'});await v.click('#sizeTitle [data-value=modules]');await v.click('#restoreModules');
        assert.equal(await v.locator('#nav button:not([hidden])').count(),9);
      }]
    ];
    for(const [name,f] of tests)try{await f();console.log('PASS',name)}catch(e){console.error('FAIL',name,e.message.slice(0,180));process.exitCode=1}
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
