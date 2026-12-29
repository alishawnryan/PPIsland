'use strict';
// Run from the repository root after desktop/build.ps1, with Playwright available.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM,headless:true});
try{
const p=await browser.newPage({viewport:{width:976,height:728},offline:true});
const wait=ms=>p.waitForTimeout(ms);
p.setDefaultTimeout(3400);
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{
  window.chrome=window.chrome||{};window.messages=[];const c=window.chrome.webview=new EventTarget();
  c.postMessage=m=>{if(m.type==='hitAreas')window.mask=m;messages.push(m)};
  window.emit=data=>c.dispatchEvent(new MessageEvent('message',{data}));
});const shell=path.resolve('desktop/out/shell'), bundles=path.resolve('desktop/obj/plugins'),listing=JSON.parse(fs.readFileSync('plugins/catalog.json','utf8'));
const ids=listing.plugins.map(x=>x.id);
function compose(ext,active,first=false){
 const profile={active,first,legacy:!!global.simulateLegacy,problem:'',cards:listing.plugins.filter(a=>active.includes(a.id))};
 return fs.readFileSync(path.join(shell,'island.'+ext),'utf8').replace("/*@profile*/null",JSON.stringify(profile)).replace(/\/\*@slot:([a-z0-9-]+):([a-z0-9-]+\.(?:js|css))\*\/([\s\S]*?)\/\*@end\*\//g,(_,id,file,off)=>active.includes(id)?fs.readFileSync(path.join(bundles,id,file),'utf8'):off)
 .replace('/*@extensions*/',ext==='js'&&active.includes('focus')?'PPIsland.register("focus",{mount(panel){panel.textContent="ready"},settings(panel){panel.textContent="settings"}});':'');
}
const local=path.resolve('desktop/obj/shell-check')
fs.mkdirSync(local,{recursive:true})
fs.copyFileSync(path.join(shell,'index.html'),path.join(local,'index.html'))
async function launch(active,first=false){
 for(const ext of ['css','js'])fs.writeFileSync(path.join(local,'island.'+ext),compose(ext,active,first))
 await p.goto(pathToFileURL(path.join(local,'index.html')).href)
 await wait(230)
}
const client=await p.context().newCDPSession(p);
for(const active of [[],listing.defaults,ids,...ids.map(id=>[id])]){
 await launch(active,!active.length);
 if(!active.length)assert(await p.evaluate(()=>messages.some(a=>a.type==='storeOpen')));
 if(active.length!==1){
   await client.send('HeapProfiler.collectGarbage');
   const heap=await client.send('Runtime.getHeapUsage');
   console.log(active.length+' plugins, '+Buffer.byteLength(compose('js',active))+' bytes JS, '+Math.round(heap.usedSize/1024)+' KiB JS heap');
 }
 await p.evaluate(()=>{emit({type:'shortcuts',keys:{settings:0},conflicts:[]});emit({type:'motion',enabled:false});emit({type:'expand'})});
 await wait(170);
 const expected=active.length?active:['pluginHub'];
 assert.deepEqual(await p.evaluate(()=>visibleModules),expected);
 for(const id of expected){
   await p.evaluate(id=>openPage(id,{hover:true}),id);
   await wait(20);
 }
 await p.evaluate(()=>{emit({type:'settings'});settingsPage('modules')});
 const chips=await p.evaluate(()=>[...document.querySelectorAll('[data-plugin-config]')].map(a=>a.dataset.pluginConfig));
 assert.deepEqual([...chips].sort(),[...active].sort());
 for(const id of chips){
   await p.evaluate(id=>{emit({type:'settings'});settingsPage('modules');document.querySelector('[data-plugin-config="'+id+'"]').click()},id);
   await wait(22);
 }
 await p.evaluate(()=>emit({type:'settings'}));
 for(const item of ['display','keys','appearance','themes','updates'])await p.evaluate(key=>settingsPage(key),item);
 await p.keyboard.press('Escape');await p.evaluate(()=>emit({type:'collapse'}));
 assert.deepEqual(errors,[],active.join(',')+' '+errors.join());
}
console.log('PASS empty, default, full and individual plugin shells, plugin settings');
const old={menu:{order:['music','mail','home',...ids.filter(x=>!['music','mail','home'].includes(x))],enabled:['music','home']}};
await p.evaluate(old=>localStorage.setItem('pp-island.modules.v1',JSON.stringify(old)),old);
global.simulateLegacy=true;
await launch([],true);
assert.deepEqual(await p.evaluate(()=>messages.find(a=>a.type==='storeOpen').previous),old.menu.enabled);
global.simulateLegacy=false;
await launch(['home','music']);
assert.deepEqual(await p.evaluate(()=>visibleModules),old.menu.enabled);
assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('pp-island.modules.v1'))),old);
listing.plugins.push({id:'focus',name:'专注'});
await launch(['focus']);
await p.evaluate(()=>{emit({type:'settings'});settingsPage('modules')});
assert.equal(await p.locator('#focus').textContent(),'ready');
await p.click('[data-plugin-config="focus"]');
assert.equal(await p.locator('#focus').textContent(),'settings');
listing.plugins.pop();
console.log('PASS previous layout kept and new extension mounted');
await p.addInitScript(c=>{window.chrome=window.chrome||{};window.messages=[];const host=window.chrome.webview=new EventTarget();window.respond=data=>host.dispatchEvent(new MessageEvent('message',{data}));host.postMessage=m=>{messages.push(m);if(m.type==='storeReady')setTimeout(()=>respond({type:'storeList',cards:c.plugins,defaults:c.defaults,source:true,version:c.version,first:true,installed:[],previous:[],address:c.wishEmail}),1)}},listing);
await p.goto(pathToFileURL(path.resolve('desktop/plugins.html')).href);await p.waitForSelector('#list .card');await p.click('#preset');
assert.equal(await p.locator('.check[aria-checked=true]').count(),4);
await p.fill('#query','网易云');
assert.equal(await p.locator('.card').count(),1);
await p.fill('#query','');
await p.click('#wish');await p.click('#send');
assert.equal(await p.evaluate(()=>messages.some(m=>m.type==='wish')),false);
await p.fill('#name','日历');await p.fill('#detail','周视图');await p.click('#send');
assert.equal(await p.evaluate(()=>messages.at(-1).type),'wish');
await p.click('#dismiss');
await p.click('#all');
assert.equal(await p.evaluate(()=>messages.at(-1).type),'fetchAll');
await p.evaluate(()=>{respond({type:'fetched'});respond({type:'storeNote',busy:false,message:'完成'})});
assert.equal(await p.locator('.check[aria-checked=true]').count(),ids.length);
await p.click('#apply');
assert.deepEqual((await p.evaluate(()=>messages.at(-1).enabled)).sort(),ids.sort());
assert.deepEqual(errors,[]);
console.log('PASS marketplace, search, draft validation and fetch all');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
