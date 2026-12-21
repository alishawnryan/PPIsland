'use strict';
// PP Island HTTPS relay. Run behind a TLS reverse proxy. No external npm packages.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const http=require('node:http'),{randomBytes,timingSafeEqual}=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const token=()=>randomBytes(16).toString('hex');
const page=fs.readFileSync(path.join(__dirname,'mobile.html'));
const ttl=15*60*1000,MB=1024*1024;
const nameOK=name=>typeof name==='string'&&name.length<=240&&name.trim()!==''&&!/[\\/:*?"<>|\x00-\x1f\x7f]/.test(name)&&!/[. \u202e]$|\u202e|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name);
function createRelay({dir,key,clock=Date.now}){
  if(typeof key!=='string'||key.length<32||key.length>256||!/^[\w.-]+$/.test(key))throw Error('Set PP_UPLOAD_TOKEN to a random 32–256 character secret.');
  const auth=Buffer.from('Bearer '+key);
  const shared=new Map();
  const files=new Set();
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  // A restart invalidates sessions. Only purge our own random spool files.
  for(const name of fs.readdirSync(dir))if(/^pp-[a-f0-9]{32}\.part$/.test(name))fs.unlinkSync(path.join(dir,name));
  function discard(file){
    if(!file||!files.has(file))return;
    try{fs.unlinkSync(file);files.delete(file)}catch(e){if(e.code==='ENOENT')files.delete(file)}
  }
  function revoke(s){
    shared.delete(s.id);
    for(const stream of s.streams)stream.destroy();
    for(const it of [...s.items,...s.inbox])discard(it.file);
  }
  function sweep(){
    for(const s of shared.values())if(clock()>=s.until)revoke(s);
    for(const f of files)if(![...shared.values()].some(s=>[...s.items,...s.inbox].some(i=>i.file===f)))discard(f);
  }
  const timer=setInterval(sweep,15000);timer.unref();
  // File names, including .txt, never opt a download into inline rendering.
  const meta=({name,size,kind})=>kind==='text'?{name,size,kind}:{name,size};
  async function handle(req,res){
    res.setHeader('Cache-Control','private,no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const fail=n=>{res.writeHead(n);res.end()};
    const json=obj=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(obj))};
    if(req.url.length>4096||!req.url.startsWith('/')||req.url.startsWith('//'))return fail(400);
    const url=new URL(req.url,'http://localhost'),p=url.pathname,method=req.method;
    const api=p.startsWith('/api/');
    const length=Number(req.headers['content-length']);
    if(api){
      const got=Buffer.from(req.headers.authorization||'');
      if(got.length!==auth.length||!timingSafeEqual(auth,got))return fail(401);
    }
    if(method==='GET'&&p==='/api/check')return json({service:'pp-island',version:1});
    if(method==='POST'&&p==='/api/shares'){
      if(!Number.isSafeInteger(length)||length<2||length>65536)return fail(400);
      let data='';
      req.setEncoding('utf8');for await(const part of req)data+=part;
      let items;try{items=JSON.parse(data)}catch{return fail(400)}
      if(!Array.isArray(items)||items.length>32||items.some(x=>!nameOK(x?.name)||!Number.isSafeInteger(x.size)||x.size<0||!['file','text',undefined].includes(x.kind)))return fail(400);
      const total=items.reduce((a,b)=>a+b.size,0);
      if(total>512*MB)return fail(400);
      sweep();
      if(shared.size>=16||[...shared.values()].reduce((n,s)=>n+s.total,0)+total>2048*MB)return fail(429);
      const id=token();
      shared.set(id,{id,total,items:items.map(meta),inbox:[],until:clock()+ttl,streams:new Set()});
      return json(items.some(i=>i.kind==='text')?{id,text:'inline'}:{id});
    }
    const match=p.match(/^\/(api|s)\/([0-9a-f]{32})(?:\/(.*))?$/);
    const s=match&&shared.get(match[2]);
    if(!s||clock()>=s.until||(!api&&!s.live))return fail(404);
    const route=match[3]||'';
    const item=route.match(/^f\/(\d{1,2})$/);
    const target=item&&s.items[Number(item[1])];
    async function store(row){
      if(!Number.isSafeInteger(length)||length!==row.size||row.file)return fail(400);
      row.file=path.join(dir,'pp-'+token()+'.part');files.add(row.file);
      const output=fs.createWriteStream(row.file,{flags:'wx',mode:0o600});
      s.streams.add(output);
      try{
        await pipeline(req,output);
        if(!shared.has(s.id)||output.bytesWritten!==row.size||clock()>=s.until)throw Error('cancelled');
        row.ready=true;return json({ok:true});
      }catch{
        discard(row.file);row.file=null;
        s.inbox=s.inbox.filter(x=>x!==row);if(!res.destroyed)fail(400);
      }finally{s.streams.delete(output)}
    }
    async function download(row){
      if(!row?.ready)return fail(404);
      if(row.kind!=='text')res.setHeader('Content-Disposition',"attachment; filename=\"download\"; filename*=UTF-8''"+encodeURIComponent(row.name).replace(/'/g,'%27'));
      res.setHeader('Content-Type',row.kind==='text'?'text/plain; charset=utf-8':'application/octet-stream');res.setHeader('Content-Length',row.size);
      if(method==='HEAD')return res.end();
      const input=fs.createReadStream(row.file);s.streams.add(input);
      try{await pipeline(input,res)}finally{s.streams.delete(input)}
    }
    if(api){
      if(method==='DELETE'&&!route){revoke(s);return json({ok:true})}
      if(method==='PUT'&&target&&!s.live)return store(target);
      if(method==='POST'&&route==='publish'){
        if(s.live||s.items.some(i=>!i.ready))return fail(409);
        s.live=true;s.until=clock()+ttl;return json({ok:true});
      }
      if(method==='GET'&&route==='in')return json(s.inbox.filter(i=>i.ready).map(i=>({...meta(i),id:i.id})));
      if(method==='GET'&&route.startsWith('in/'))return download(s.inbox.find(i=>i.id===route.slice(3)));
    }else{
      if(method==='GET'&&!route&&p.endsWith('/')){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(page)}
      if(method==='GET'&&route==='manifest')return json({items:s.items.map(meta),seconds:Math.floor((s.until-clock())/1000)});
      if((method==='GET'||method==='HEAD')&&target)return download(target);
      if(method==='POST'&&route==='in'){
        const name=url.searchParams.get('name');
        if(!nameOK(name)||!Number.isSafeInteger(length)||length<0)return fail(400);
        if(length>64*MB||s.inbox.length>=8||s.inbox.reduce((n,i)=>n+i.size,0)+length>128*MB)return fail(413);
        const row={id:token(),name,size:length};s.inbox.push(row);return store(row);
      }
    }
    return fail(404);
  }
  const server=http.createServer({maxHeaderSize:12288,requestTimeout:300000,headersTimeout:15000},(req,res)=>{
    handle(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end()});
  });
  server.sweep=sweep;
  server.stop=async()=>{
    clearInterval(timer);for(const room of shared.values())revoke(room);
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()});sweep();
  };
  return server;
}
module.exports={createRelay};
if(require.main===module){
  const app=createRelay({key:process.env.PP_UPLOAD_TOKEN,dir:process.env.PP_DATA||path.join(os.tmpdir(),'pp-island-relay')});
  app.listen(Number(process.env.PORT||8787),process.env.HOST||'127.0.0.1',()=>console.log('PP Island relay listening on '+app.address().port));
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.stop().then(()=>process.exit(0)));
}
