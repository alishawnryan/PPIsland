'use strict';
const {spawn,execFileSync}=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
const {once}=require('node:events'),assert=require('node:assert/strict'),test=require('node:test');
const net=require('node:net'),readline=require('node:readline');
const app=path.resolve(__dirname,'..'),dir=path.join(app,'obj','mail-check');
const timeout=process.env.PP_TEST_MAIL_HANDSHAKE==='1'?110000:25000;
test('本地 IMAP 分页、文件夹、来信 IDLE、正文和已读、邮箱验证码、动态码和加密存储',{timeout},async t=>{
  fs.mkdirSync(dir,{recursive:true});
  const deps=require('../mail-packages.json');
  for(const dep of deps)fs.copyFileSync(path.join(app,'out',dep.dll),path.join(dir,dep.dll));
  const exe=path.join(dir,'check.exe');
  fs.copyFileSync(path.join(app,'out','PPIsland.exe.config'),exe+'.config');
  const refs=deps.filter(d=>/^(Otp.NET|MailKit|MimeKit.Core|Microsoft.Identity.Client|Microsoft.IdentityModel.Abstractions|Microsoft.Bcl.AsyncInterfaces|System.Memory|System.Threading.Tasks.Extensions)$/.test(d.package)).map(d=>'/r:'+path.join(dir,d.dll));
  execFileSync(path.join(process.env.WINDIR,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    ['/nologo','/utf8output','/codepage:65001','/r:System.Security.dll','/r:System.Net.Http.dll','/r:System.Web.Extensions.dll',...refs,'/out:'+exe,path.join(__dirname,'MailCheck.cs'),'MailService.cs','MailFolders.cs','AuthCodes.cs'],{cwd:app,windowsHide:true,stdio:'inherit'});
  const commands=[];
  const server=net.createServer(socket=>{
    let read=false,idleTag,count=1;
    socket.on('error',()=>{});
    const write=s=>socket.write(s+'\r\n');
    write('* PREAUTH [CAPABILITY IMAP4rev1 IDLE] local test');
    readline.createInterface({input:socket}).on('line',line=>{
      const i=line.indexOf(' '),tag=line.slice(0,i),cmd=line.slice(i+1);
      commands.push(cmd);
      if(line==='DONE')return write(idleTag+' OK idle complete');
      if(cmd==='IDLE'){
        idleTag=tag;write('+ idling');
        return setTimeout(()=>{count=71;write('* 71 EXISTS')},90);
      }
      if(cmd.startsWith('CAPABILITY'))write('* CAPABILITY IMAP4rev1 IDLE');
      else if(cmd.startsWith('LIST')){
        write('* LIST (\\HasNoChildren) "/" "INBOX"');
        if(cmd.includes('*'))for(const name of ['Spam','Deleted Items','Sent','Projects'])write('* LIST (\\HasNoChildren) "/" "'+name+'"');
      }
      else if(cmd.startsWith('SELECT')){
        write('* FLAGS (\\Seen \\Answered)');
        write('* '+count+' EXISTS');write('* 0 RECENT');
        write('* OK [UIDVALIDITY 123] valid');
        write('* OK [UIDNEXT 43] next');
        return write(tag+' OK [READ-WRITE] selected');
      }else if(cmd.includes('SEARCH'))write(read?'* SEARCH':'* SEARCH 42');
      else if(cmd.includes('BODYSTRUCTURE'))write('* 1 FETCH (UID 42 BODYSTRUCTURE ("TEXT" "PLAIN" ("CHARSET" "UTF-8") NIL NIL "7BIT" 11 1))');
      else if(cmd.includes('BODY.PEEK')){
        const parts=Array.from(cmd.matchAll(/BODY\.PEEK\[([^\]]*)\]/g),m=>{
          const data=m[1]===''?'Content-Type: text/plain; charset=UTF-8\r\n\r\nIMAP sample':/MIME|HEADER/.test(m[1])?'Content-Type: text/plain; charset=UTF-8\r\n\r\n':'IMAP sample';
          return 'BODY['+m[1]+'] {'+data.length+'}\r\n'+data;
        });
        write('* 1 FETCH (UID 42 '+parts.join(' ')+')');
      }else if(count>1&&/^FETCH/.test(cmd)){
        const [,a,b]=cmd.match(/FETCH (\d+)(?::(\d+|\*))?/);
        const date=new Date().toUTCString().slice(5,-4).replace(/^(\d+) (\w+) /,'$1-$2-')+' +0000';
        for(let n=+a;n<=(b==='*'?count:+(b||a));n++){
          write('* '+n+' FETCH (UID '+(41+n)+' FLAGS () INTERNALDATE "'+date+'" ENVELOPE (NIL "'+(n===71?'Your verification code is 013569':'Report '+n)+'" (("Sender" NIL "example" "invalid")) NIL NIL NIL NIL NIL NIL "<id'+n+'@invalid>"))');
        }
      }else if(cmd.includes('FETCH')){
        write('* 1 FETCH (UID 42 FLAGS ('+(read?'\\Seen':'')+') INTERNALDATE "16-Dec-2026 11:00:00 +0800" ENVELOPE (NIL "Hello" (("Sender" NIL "example" "invalid")) NIL NIL NIL NIL NIL NIL "<id@invalid>"))');
      }else if(cmd.includes('STORE')&&cmd.includes('\\Seen'))read=true;
      else if(cmd==='LOGOUT')write('* BYE closing');
      else return write(tag+' BAD unexpected command');
      write(tag+' OK completed');
    });
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const child=spawn(exe,[String(server.address().port)],{windowsHide:true});
  t.after(()=>{if(child.exitCode===null)child.kill()});
  let logs='';for(const stream of [child.stdout,child.stderr])stream.on('data',d=>logs+=d.toString('utf8'));
  const [exit]=await once(child,'close');
  assert.equal(exit,0,logs+'\n'+commands.join('\n'));
  assert.match(logs,/OK/);
});
