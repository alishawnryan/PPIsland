'use strict';
bindMail();
const sampleBoxes=[
  ['work','Gmail','demo@example.com'],['personal','Gmail','studio@example.com'],['notes','QQ','notes@example.com']
];
let arrival=47;
function sampleRows(account,box='inbox',end=0,fresh=false){
  const start=end||(box==='inbox'?arrival:box==='all'?58:3);
  const older=Math.max(0,start-30);
  const subjects=['关于秋季新品的拍摄计划','新一期周报已发布','本周设计评审邀请','文件已收到，谢谢分享','关于新版本的体验反馈'];
  const rows=Array.from({length:start-older},(_,i)=>{
    const uid=start-i;
    return {uid:String(uid),stamp:Date.now()-i*2104000,read:i>1,fresh:fresh&&i===0,
      from:['周舟','编辑部','工作室','小林','阿澄'][uid%5],address:'hello@example.com',
      title:(box==='junk'?'推广 · ':box==='trash'?'已删除 · ':'')+subjects[uid%5]};
  });
  deliver('mailInbox',{account,box,folder:box==='inbox'?'INBOX':foldersMail[box],validity:'1',older,append:!!end,rows,last:start,unread:2});
}
for(const [account,service,address] of sampleBoxes){deliver('mailAccount',{account,service,address});sampleRows(account)}
function sampleArrival(){arrival++;sampleRows(activeAccount,'inbox',0,true)}
const otherMessages=studyHost.postMessage;
let sampleKey={id:'sample',address:'demo@example.com',label:'示例账号'};
let demoStored=false,demoAddress='',demoLabel='',demoUntil=0;
studyHost.postMessage=m=>{
  const {account,box,folder,uid,validity,request}=m;
  if(m.type==='mailPage'){sampleRows(account,box,Number(m.end)||0);deliver('mailDone',{account,box});return}
  if(m.type==='mailSync'){sampleRows(activeAccount);return}
  if(m.type==='mailRead'){deliver('mailBody',{account,folder,uid,validity,body:'这是一封示例邮件，用来体验正文阅读和返回列表。'});return}
  if(m.type==='mailAll'||m.type==='mailSeen'){
    const a=accounts.get(account);a.unread=m.type==='mailAll'?0:Math.max(0,a.unread-1);
    deliver('mailFlag',{account,folder:folder||'INBOX',uid,validity,all:m.type==='mailAll'});return;
  }
  if(m.type==='authMail'){
    deliver('authResult',{request,message:'请输入 demo@example.com 查看示例。',items:m.address==='demo@example.com'?
      [{label:'示例验证邮件',code:'031762',expires:Date.now()+30000,stamp:Date.now()}]:[]});
    return;
  }
  if(m.type.startsWith('auth')){
    const result=data=>deliver('authResult',{request,...data});
    if(m.type==='authLock')return;
    if(m.type==='authList')return result({items:sampleKey?[sampleKey]:[]});
    if(m.type==='authQuick'&&m.secret!=='demo')return result({error:true,message:'仅限样稿，请输入 demo 体验。'});
    if(m.type==='authCreate'&&m.address!=='demo@example.com')return result({error:true,message:'请用 demo@example.com 体验。'});
    if(m.type==='authQr')return result({error:true,message:'请在桌面版中生成真实二维码。'});
    if(m.type==='authReveal')return result({secret:'DEMO · 虚构密钥'});
    if(m.type==='authDelete'){sampleKey=null;return result({removed:true})}
    if(['authOpen','authCreate','authQuick'].includes(m.type)){
      demoStored=m.type==='authOpen';
      demoAddress=demoStored?sampleKey.address:m.address||'';
      demoLabel=demoStored?sampleKey.label:'示例账号';demoUntil=Date.now()+60000;
    }
    if(m.type==='authSave'){
      demoStored=true;demoLabel=m.label||demoLabel;
      sampleKey={id:'sample',address:demoAddress,label:demoLabel};
    }
    result({label:demoLabel,address:demoAddress,code:'285316',saved:demoStored,period:30,session:'sample',
      expires:Date.now()+30000,deadline:demoUntil});
    return;
  }
  otherMessages(m);
};
