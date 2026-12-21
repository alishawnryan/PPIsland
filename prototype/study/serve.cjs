'use strict';
// Expose only the bundled study, on the loopback adapter.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const file=path.join(__dirname,'../../PP灵动岛-UI精修样稿.html');
const app=http.createServer((req,res)=>{
  if(req.url!=='/'||!['GET','HEAD'].includes(req.method)){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; connect-src 'none'"});
  fs.createReadStream(file).pipe(res);
});
app.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+app.address().port+'/'));
