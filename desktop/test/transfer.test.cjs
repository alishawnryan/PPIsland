const {spawn,execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {once}=require('node:events'),assert=require('node:assert/strict'),test=require('node:test');
const {createInterface}=require('node:readline'),{createRelay}=require('../../server/relay.cjs');
const decode=require('../vendor/qr/dist/jsQR.js'),encode=require('../vendor/qr/qrcode.js');
function qrLink(url){
  const qr=encode(0,'M');qr.addData(url);qr.make();
  const n=qr.getModuleCount(),w=(n+8)*5,pixels=new Uint8ClampedArray(w*w*4).fill(255);
  for(let x=0;x<n;x++)for(let y=0;y<n;y++)if(qr.isDark(y,x)){
    for(let a=0;a<5;a++)for(let b=0;b<5;b++){
      const pos=4*((y*5+a+20)*w+x*5+b+20);pixels.fill(0,pos,pos+3);
    }
  }
  return decode(pixels,w,w).data;
}
const dir=path.resolve(__dirname,'..'),exe=path.join(dir,'obj','TransferCheck.exe');
test.before(()=>{
  fs.mkdirSync(path.join(dir,'obj'),{recursive:true});
  execFileSync(path.join(process.env.WINDIR,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    ['/nologo','/codepage:65001','/r:System.Net.Http.dll','/r:System.Web.Extensions.dll','/resource:..\\server\\mobile.html,phone.html','/out:'+exe,'test\\TransferCheck.cs','ShareSession.cs','RelayClient.cs'],{cwd:dir,windowsHide:true,stdio:'inherit'});
});
for(const remote of [false,true])test(remote?'桌面端 → 自有服务器 → 扫码下载 → 手机回传 → 撤销':'局域网 → 扫码下载 → 手机回传 → 撤销',{timeout:20000},async t=>{
  const args=[];
  if(remote){
    const directory=fs.mkdtempSync(path.join(os.tmpdir(),'pp-relay-')),key='test-only-'.repeat(4);
    const server=createRelay({key,dir:directory});server.listen(0,'127.0.0.1');
    await once(server,'listening');t.after(async()=>{await server.stop();fs.rmdirSync(directory)});
    args.push('http://127.0.0.1:'+server.address().port,key);
  }
  const child=spawn(exe,args,{windowsHide:true,stdio:['pipe','pipe','inherit']});
  t.after(()=>{if(child.exitCode==null)child.kill()});
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const done=once(child,'exit'),url=(await lines.next()).value;
  assert.ok(url);const link=qrLink(url);assert.equal(link,url);
  const mobile=await(await fetch(link)).text();
  assert.match(mobile,/PP 灵动岛/);
  assert.equal(mobile,fs.readFileSync(path.resolve(dir,'../server/mobile.html'),'utf8'));
  const meta=await(await fetch(link+'manifest')).json();
  assert.equal(meta.items[0].name,'星光 文档.bin');assert.ok(meta.seconds>880);
  const body=Buffer.from(await(await fetch(link+'f/0')).arrayBuffer());
  assert.deepEqual(body,Buffer.from(Array.from({length:65539},(_,i)=>i%251)));
  assert.equal(meta.items[1].kind,'text');
  assert.doesNotMatch(meta.items[1].name,/\.txt$/);
  const text=await fetch(link+'f/1');
  assert.match(text.headers.get('content-type'),/^text\/plain; charset=utf-8/i);
  assert.equal(text.headers.get('content-disposition'),null);
  assert.equal(await text.text(),'  山风🌙\n</textarea><b>保留原文</b> & 42  ');
  const doc=await fetch(link+'f/2');
  assert.notEqual(meta.items[2].kind,'text');
  assert.match(doc.headers.get('content-disposition'),/^attachment/);
  assert.equal(await doc.text(),'原始文件');
  assert.equal((await fetch(link+'f/3')).status,404);
  assert.equal((await fetch(link+'in?name=..%2Fhello',{method:'POST',body:'text'})).status,400);
  const sent=Buffer.from('测试手机返回\0binary');
  assert.ok((await fetch(link+'in?name='+encodeURIComponent('回传.txt'),{method:'POST',body:sent})).ok);
  child.stdin.write('receive\n');
  const row=JSON.parse((await lines.next()).value).items[0];
  assert.equal(row.name,'回传.txt');child.stdin.write(row.id+'\n');
  assert.deepEqual(Buffer.from((await lines.next()).value,'base64'),sent);
  assert.equal((await done)[0],0);
  assert.equal(await fetch(link).then(r=>r.status,()=>404),404);
});
