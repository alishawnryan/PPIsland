'use strict';
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {execFileSync,spawn}=require('node:child_process'),{createInterface}=require('node:readline'),{once}=require('node:events');
module.exports=function authHost(){
  const app=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'pp-auth-test-'));
  const exe=path.join(dir,'Auth.exe'),otp=path.join(dir,'Otp.NET.dll');
  fs.copyFileSync(path.join(app,'out','Otp.NET.dll'),otp);
  execFileSync(path.join(process.env.WINDIR,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    ['/nologo','/utf8output','/codepage:65001','/r:System.Security.dll','/r:System.Web.Extensions.dll','/r:'+otp,
     '/out:'+exe,path.join(__dirname,'AuthenticatorCheck.cs'),'AuthCodes.cs'],{cwd:app,windowsHide:true,stdio:'inherit'});
  const child=spawn(exe,[],{cwd:dir,windowsHide:true,stdio:['pipe','pipe','inherit']});
  const lines=createInterface({input:child.stdout}),queue=[];
  lines.on('line',line=>queue.shift()(JSON.parse(line)));
  return {store:path.join(dir,'Authenticator'),
    send:msg=>new Promise(resolve=>{queue.push(resolve);child.stdin.write(JSON.stringify(msg)+'\n')}),
    async close(){
      if(child.exitCode==null){const done=once(child,'close');child.stdin.end();await done}
      fs.rmSync(dir,{recursive:true,force:true});
    }
  };
};
