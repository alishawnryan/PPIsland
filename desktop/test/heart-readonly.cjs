// Optional local smoke check. Never send a command without an explicit
// validate-only flag both in the command line and in the reader's reply.
'use strict';
const {spawn}=require('node:child_process'),path=require('node:path'),readline=require('node:readline');
const worker=spawn(path.resolve(__dirname,'../out/PlayerTransport.exe'),['--stream','--controls','--validate-controls'],{windowsHide:true});
let checked=false,complete=false,verified=false;
const stop=(ok,reason)=>{
  if(complete)return;
  complete=true;
  clearTimeout(expiry);worker.stdin.end();
  console.log(reason);process.exitCode=ok?0:1;
};
const expiry=setTimeout(()=>stop(false,'No recognized NetEase heart on this device'),10000);
worker.once('exit',()=>{if(!complete)stop(false,'Reader exited early')});
readline.createInterface({input:worker.stdout}).on('line',line=>{
  if(complete)return;
  const data=JSON.parse(line);
  if(data?.ack){
    if(data.ack==='1')verified=data.ok===true;
    if(data.ack==='2')stop(verified&&data.ok===false,'validate only: current action '+verified+', stale action '+data.ok);
    return;
  }
  if(!data||checked)return;
  if(data.validateOnly!==true)return stop(false,'Validation was not enabled');
  if(typeof data.liked!=='boolean'||!/^[a-f0-9]{32}$/.test(data.heartToken))return;
  const action=data.liked?'unlike':'like';
  checked=true;
  worker.stdin.write('1|'+action+':'+data.heartToken+'\n2|'+action+':stale\n');
});
