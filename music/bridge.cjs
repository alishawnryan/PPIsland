'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const {monitor}=require('./feed.cjs');


const dimensions=require('../prototype/dimensions.js');
// Older standalone music previews exchange only four numbers per layout.
// Validate through the shared model, but round-trip their original wire format.
function readLayout(value){
  const sizes=dimensions.read(value);
  if(!sizes||value.current.display!==undefined)return sizes;
  const legacy=s=>Object.fromEntries(dimensions.fields.map(key=>[key,s[key]]));
  return {current:legacy(sizes.current),custom:sizes.custom.map(p=>({...legacy(p),name:p.name}))};
}
const configFile=path.join(__dirname,'sizes.json');
const localSizes={
  read(){try{return readLayout(JSON.parse(fs.readFileSync(configFile,'utf8')))}catch{return null}},
  write(value){
    const tmp=configFile+'.'+process.pid+'.tmp';
    fs.writeFileSync(tmp,JSON.stringify(value),'utf8');
    fs.renameSync(tmp,configFile);
  }
};
async function readJSON(req){
  let text='';
  req.setEncoding('utf8');
  for await(const chunk of req){text+=chunk;if(text.length>8192)throw Error('Oversize')}
  return JSON.parse(text);
}
async function listen({preview,watch=monitor,prefs=localSizes}){
  const prefix='/'+randomBytes(24).toString('hex')+'/';
  const page=Buffer.from(preview.replace('<body>','<body data-follow>'));
  let revision=0,latest=null,cues=[],time=0,lastRead=performance.now(),stop=null;
  let host,url;
  const publish=(state,next)=>{
    if(latest?.key!==state?.key||cues!==next)revision++;
    latest=state;cues=next;time=performance.now();
  };
  let busy=false;
  const server=http.createServer(async (req,res)=>{
    const json=data=>{res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))};
    const fail=code=>{res.writeHead(code);res.end()};
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy',"default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host)return fail(403);
    if(req.method==='POST'&&(req.url===prefix+'control'||req.url===prefix+'layout')){
      if(req.headers.origin!=='http://'+host||req.headers['x-pp-island']!=='1'||
        req.headers['content-type']!=='application/json')return fail(403);
      let args;
      try{args=await readJSON(req)}catch{return fail(400)}
      if(req.url===prefix+'layout'){
        const sizes=readLayout(args);
        if(!sizes)return fail(400);
        try{prefs.write(sizes);return json({ok:true})}catch{return fail(500)}
      }
      if(!['play','pause','prev','next','seek'].includes(args?.action))return fail(400);
      if(args.action==='seek'&&(!Number.isFinite(args.ratio)||args.ratio<0||args.ratio>1))return fail(400);
      if(args.action==='seek'&&!latest?.seekable)return fail(409);
      if(busy||!latest||performance.now()-time>3200||args.key!==latest.key||!stop?.control)return fail(409);
      busy=true;
      try{
        if(!await stop.control(args.action,args.ratio))return fail(503);
        return json({ok:true});
      }catch{return fail(503)}finally{busy=false}
    }
    if(req.method!=='GET')return fail(405);
    if(req.url===prefix+'layout')return json(prefs.read());
    if(req.url===prefix){
      lastRead=performance.now();
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      return res.end(page);
    }
    if(req.url.length>150||req.url.split('?')[0]!==prefix+'state')return fail(404);
    if(!stop)stop=watch(publish,true);
    const v=new URLSearchParams(req.url.split('?')[1]).get('v');
    lastRead=performance.now();
    const stale=lastRead-time>3200;
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify({state:stale?null:latest,v:stale?-1:revision,
      cues:stale?[]:v===String(revision)?undefined:cues}));
  });
  await new Promise((resolve,reject)=>{server.on('error',reject);server.listen(0,'127.0.0.1',resolve)});
  host='127.0.0.1:'+server.address().port;
  url='http://'+host+prefix;
  const close=()=>{
    clearInterval(expiry);
    if(stop){stop();stop=null}
    server.close();server.closeAllConnections();
  };
  const expiry=setInterval(()=>{
    const silent=performance.now()-lastRead;
    if(stop&&silent>16000){stop();stop=null;publish(null,[])}
    if(silent>120000)close();
  },4000);
  return {url,close};
}
module.exports={listen};
if(require.main===module){
  const file=path.join(__dirname,'..','PP灵动岛-交互样稿.html');
  const preview=fs.readFileSync(file,'utf8');
  if(!preview.includes("body.hasAttribute('data-follow')"))throw Error('Please update the offline preview.');
  listen({preview}).then(hub=>{
    console.log(hub.url);
    process.once('SIGINT',hub.close);
    process.once('SIGTERM',hub.close);
  });
}
