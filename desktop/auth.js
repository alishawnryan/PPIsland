'use strict';
const authPanel=$('#auth');
authPanel.innerHTML='<header><h2>'+icon('auth')+'2FA</h2><div class="authModes"><button id="authLocal" aria-pressed="true">动态码</button>'+
  '<button id="authMail" aria-pressed="false">邮件码</button></div><button id="authAdd">'+icon('plus')+'绑定</button></header>'+
  '<div id="authMain"><div class="authSearch"><input type="email" spellcheck="false" autocomplete="off" maxlength="254" id="authEmail" placeholder="输入邮箱地址" aria-label="查询邮箱">'+
  '<button id="authLookup">查看验证码</button></div>'+
  '<div id="authBinding" hidden><input type="text" id="authLabel" maxlength="40" autocomplete="off" placeholder="服务名称" aria-label="服务名称">'+
  '<input type="password" autocomplete="new-password" id="authSecret" maxlength="1024" placeholder="Base32 密钥或 otpauth 链接" aria-label="动态码密钥"></div>'+
  '<div id="authResults" class="scroller" aria-live="polite"></div></div>';
const authEmail=$('#authEmail'),authSecret=$('#authSecret'),authLabel=$('#authLabel'),authResults=$('#authResults');
let authMode='authLookup',authRequest=0,authTimer=0,authDeadline=0,removeId='';
function authNote(text){authResults.replaceChildren();const p=document.createElement('p');p.textContent=text;authResults.append(p)}
function authClear(){
  clearInterval(authTimer);authTimer=0;authRequest++;removeId='';
  authResults.replaceChildren();$('#authLookup').disabled=false;
}
function authSwitch(next){
  authClear();authMode=next;authSecret.value=authLabel.value='';
  const mailMode=next==='authMail',binding=next==='authBind';
  $('#authLocal').setAttribute('aria-pressed',String(!mailMode));
  $('#authMail').setAttribute('aria-pressed',String(mailMode));
  $('#authBinding').hidden=!binding;
  $('#authAdd').hidden=mailMode||!desktop;
  $('#authAdd').innerHTML=binding?'取消':icon('plus')+'绑定';
  $('#authLookup').textContent=binding?'保存绑定':'查看验证码';
  authEmail.placeholder=mailMode?'输入已连接的邮箱地址':'输入邮箱地址';
  authNote(
    binding?'密钥仅保存在当前 Windows 账户。请另存恢复码。':
    mailMode?'只查询此邮箱近 10 分钟的验证邮件，保持原有已读状态。':'首次使用，请点右上角「绑定」添加动态码密钥。');
}
function lockAuth(){
  authEmail.value='';authDeadline=0;authSwitch('authLookup');
  if(authPanel.contains(document.activeElement))document.activeElement.blur();
}
function authRun(action=authMode,item='',repeat=false){
  if(page!=='auth'||mode!=='open')return;
  const address=authEmail.value.trim();
  if(!address||!authEmail.validity.valid){authNote('请填写完整邮箱地址');authEmail.focus();return}
  const binding=action==='authBind',secret=authSecret.value.trim();
  if(binding&&!secret){authNote('请填写动态码密钥');authSecret.focus();return}
  if(!repeat)authDeadline=Date.now()+45000;
  authClear();
  const request=String(authRequest);
  authNote(binding?'正在保存…':action==='authMail'?'正在检查近期验证邮件…':'正在读取…');
  $('#authLookup').disabled=true;
  const data={request,address};
  if(binding){data.secret=secret;data.label=authLabel.value.trim();authSecret.value=''}
  if(item)data.item=item;
  authTimer=setTimeout(()=>{authClear();authNote('本次查询已结束，请重新查询。')},Math.min(45000,Math.max(1000,authDeadline-Date.now())));
  nativeSend(action,data);
}
$('#authLookup').onclick=()=>authRun();
$('#authLocal').onclick=()=>authSwitch('authLookup');
$('#authMail').onclick=()=>authSwitch('authMail');
$('#authAdd').onclick=()=>authSwitch(authMode==='authBind'?'authLookup':'authBind');
authEmail.addEventListener('input',()=>{authClear();if(!authEmail.value)authSwitch(authMode)});
authPanel.addEventListener('focusin',e=>{if(e.target.matches('input')){editing=true;pausedHover()}});
authPanel.addEventListener('focusout',e=>{if(e.target.matches('input'))editing=false});
authPanel.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.matches('input')){e.preventDefault();authRun()}});
window.addEventListener('blur',()=>{if(page==='auth')lockAuth()});
authResults.onclick=async e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.dataset.remove){
    if(removeId===b.dataset.remove){authRun('authRemove',removeId);return}
    removeId=b.dataset.remove;b.textContent='确认删除';
    setTimeout(()=>{if(b.isConnected){b.textContent='移除';if(removeId===b.dataset.remove)removeId=''}},3200);
    return;
  }
  const el=b.querySelector('strong');if(!el)return;
  try{
    await navigator.clipboard.writeText(el.textContent);
    flash('验证码已复制');
  }catch{
    const range=document.createRange();range.selectNodeContents(el);
    window.getSelection().removeAllRanges();window.getSelection().addRange(range);
    if(document.execCommand('copy')){window.getSelection().removeAllRanges();flash('验证码已复制')}
    else flash('请按 Ctrl + C 复制');
  }
};
bridge.addEventListener('message',({data:m})=>{
  if(m.type!=='authResult'||m.request!==String(authRequest)||page!=='auth'||mode!=='open'||Date.now()>authDeadline)return;
  clearTimeout(authTimer);
  if(authMode==='authBind'&&!m.error)authSwitch('authLookup');
  $('#authLookup').disabled=false;
  if(!m.items?.length){authNote(m.message||'未找到验证码');return}
  const email=authMode==='authMail';
  authResults.replaceChildren();
  for(const row of m.items){
    const wrap=document.createElement('div');wrap.className='authResult';
    const code=document.createElement('button');code.title='点击复制验证码';
    const label=document.createElement('span'),digits=document.createElement('strong'),time=document.createElement('small');
    digits.textContent=row.code;label.textContent=row.label;label.title=row.label;
    time.dataset.until=row.expires;
    if(email)time.textContent=stampMail(row.stamp)+' 收到';
    code.append(label,digits,time);wrap.append(code);
    if(row.id&&desktop){const del=document.createElement('button');del.dataset.remove=row.id;del.textContent='移除';wrap.append(del)}
    authResults.append(wrap);
  }
  function countdown(){
    const now=Date.now();
    if(now>=authDeadline||page!=='auth'||mode!=='open'){authClear();authNote('已隐藏验证码，请重新查询。');return}
    for(const e of authResults.querySelectorAll('[data-until]')){
      const seconds=Math.ceil((Number(e.dataset.until)-now)/1000);
      if(seconds<=0){
        if(email){authClear();authNote('邮件已超过 10 分钟，请重新获取。')}
        else authRun('authLookup','',true);
        return;
      }
      if(!email)e.textContent=seconds+' 秒';
    }
  }
  authTimer=setInterval(countdown,400);countdown();
});
authSwitch('authLookup');
