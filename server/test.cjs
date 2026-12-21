'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createRelay}=require('./relay.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
async function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pp-relay-'));
  const key='test-only-'.repeat(5);
  let now=10000;
  const server=createRelay({key,dir,clock:()=>now});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await server.stop();fs.rmdirSync(dir)});
  const url='http://127.0.0.1:'+server.address().port;
  function req(p,method='GET',body,auth=true){
    return fetch(url+p,{method,body,headers:auth?{Authorization:'Bearer '+key}:{}});
  }
  return {req,expire:()=>{now+=901000;server.sweep()}};
}
test('部署自检只对正确上传密钥返回结果，不建立分享',async t=>{
  const {req}=await fixture(t);
  assert.equal((await req('/api/check','GET',undefined,false)).status,401);
  assert.deepEqual(await (await req('/api/check')).json(),{service:'pp-island',version:1});
});
test('发布前不可访问，手机扫码下载、回传、结束撤销',async t=>{
  const {req}=await fixture(t),file=Buffer.from('早安\0PP');
  const items=JSON.stringify([{name:'中文 资料.txt',size:file.length}]);
  assert.equal((await req('/api/shares','POST',items,false)).status,401);
  const {id}=await (await req('/api/shares','POST',items)).json();
  assert.match(id,/^[a-f0-9]{32}$/);
  const api='/api/'+id,link='/s/'+id+'/';
  assert.equal((await req(link)).status,404);
  assert.equal((await req(api+'/publish','POST')).status,409);
  assert.equal((await req(api+'/f/0','PUT',file)).status,200);
  assert.equal((await req(api+'/publish','POST')).status,200);
  assert.match(await(await req(link,'GET',undefined,false)).text(),/PP 灵动岛/);
  assert.deepEqual((await(await req(link+'manifest')).json()).items,JSON.parse(items));
  const download=await req(link+'f/0','GET',undefined,false);
  assert.match(download.headers.get('content-disposition'),/attachment.*UTF-8''/);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()),file);
  assert.equal((await req(link+'f/2')).status,404);
  assert.equal((await req(link+'in?name=phone.txt','POST','hello',false)).status,200);
  assert.equal((await req(api+'/in','GET',undefined,false)).status,401);
  const [received]=await(await req(api+'/in')).json();
  assert.equal(received.name,'phone.txt');
  assert.equal(await(await req(api+'/in/'+received.id)).text(),'hello');
  assert.equal((await req(api,'DELETE')).status,200);
  assert.equal((await req(link+'f/0')).status,404);
});
test('拒绝目录、超限和错误长度，过期后链接失效',async t=>{
  const {req,expire}=await fixture(t);
  for(const items of [[{name:'../x',size:0}],[{name:'x',size:9999999999}],Array(40).fill({name:'y',size:2})])
    assert.equal((await req('/api/shares','POST',JSON.stringify(items))).status,400);
  const {id}=await(await req('/api/shares','POST',JSON.stringify([{name:'a',size:2}]))).json();
  assert.equal((await req('/api/'+id+'/f/0','PUT','abc')).status,400);
  assert.equal((await req('/api/'+id+'/f/0','PUT','ok')).status,200);
  await req('/api/'+id+'/publish','POST');
  assert.equal((await req('/s/'+id+'/in?name=..%2Ffile','POST','x',false)).status,400);
  expire();
  assert.equal((await req('/s/'+id+'/manifest')).status,404);
});
test('仅接收模式不需要电脑上传，拒绝非法名，最多回传八份，密钥不随页面下发',async t=>{
  const {req}=await fixture(t);
  const {id}=await(await req('/api/shares','POST','[]')).json();
  const api='/api/'+id,link='/s/'+id+'/';
  assert.equal((await req(api+'/publish','POST')).status,200);
  assert.doesNotMatch(await(await req(link,'GET',undefined,false)).text(),/test-only-|PP_UPLOAD_TOKEN/);
  assert.deepEqual((await(await req(link+'manifest')).json()).items,[]);
  for(const name of ['con.txt','dir/f','令\u202e牌.txt','a.'])assert.equal((await req(link+'in?name='+encodeURIComponent(name),'POST','',false)).status,400);
  for(let i=0;i<8;i++)assert.ok((await req(link+'in?name='+i+'.txt','POST','',false)).ok);
  assert.equal((await req(link+'in?name=extra','POST','x',false)).status,413);
  const data=await(await req(api+'/in')).json();
  assert.equal(data.length,8);assert.equal(new Set(data.map(x=>x.id)).size,8);
  assert.equal((await req(api+'/in/'+data[0].id,'GET',undefined,false)).status,401);
  assert.equal((await req(api,'DELETE',undefined,false)).status,401);
});
