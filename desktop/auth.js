'use strict';
const lockAuth=(()=>{
  const panel=$('#auth');
  panel.innerHTML=`<header><h2>${icon('auth')}2FA</h2>
    <div class="authModes">
      <button id="authLocal" data-mode="quick">快速生成</button><button id="authSaved" data-mode="saved">已保存</button><button id="authMail" data-mode="mail">邮件码</button>
    </div><button id="authAdd" data-mode="create" aria-label="用邮箱标识新建密钥">${icon('plus')}<span>新建<span>密钥</span></span></button></header>
    <div id="authMain" class="scroller">
      <div id="authForm">
        <input id="authSecret" type="password" spellcheck="false" autocomplete="off" maxlength="2048" placeholder="粘贴 2FA 密钥或 otpauth 链接" aria-label="2FA 密钥">
        <input id="authEmail" type="email" autocomplete="off" maxlength="254" aria-label="邮箱地址">
        <input id="authFilter" type="search" autocomplete="off" maxlength="254" placeholder="按名称或邮箱查找" aria-label="查找已保存密钥">
        <button id="authLookup"></button><button id="authClear" aria-label="清除密钥">清除</button>
      </div>
      <div id="authTitle" hidden><button id="authBack">‹ 返回</button><b></b><span></span></div>
      <div id="authResult" hidden>
        <button id="authCode" title="点击复制验证码" aria-label="复制验证码"><span id="authNumber"><strong id="authDigits"></strong><span id="authClock"></span></span><small>点击复制验证码</small></button>
        <div id="authActions"><button id="authView" aria-label="查看密钥">${icon('eye')}<span><span>查看</span>密钥</span></button><button id="authQr" title="含完整密钥，仅供自己的验证器扫码导入">${icon('qr')}二维码</button>
          <button id="authSave">保存</button><button id="authDelete">删除</button></div>
      </div>
      <div id="authExpose" hidden><p>点击复制密钥 · 请勿分享 · 15 秒后隐藏</p><div><button id="authPlain" title="复制密钥"></button><button id="authHide">隐藏</button></div></div>
      <div id="authEdit" hidden><input id="authLabel" autocomplete="off" maxlength="80" placeholder="为密钥命名" aria-label="密钥名称"><span>删除后无法恢复，已备份密钥吗？</span>
        <button id="authCancel">取消</button><button id="authConfirm"></button></div>
      <div id="authResults" class="scroller" aria-live="polite"></div>
    </div>`;
  const secret=$('#authSecret'),email=$('#authEmail'),filter=$('#authFilter'),label=$('#authLabel');
  const form=$('#authForm'),title=$('#authTitle'),result=$('#authResult'),results=$('#authResults'),edit=$('#authEdit');
  const action=$('#authLookup'),expose=$('#authExpose'),plain=$('#authPlain'),digits=$('#authDigits'),clock=$('#authClock');
  const active=()=>page==='auth'&&mode==='open'&&sizePanel.hidden;
  let tab='quick',seq=0,pending='',record=null,rows=[],editMode='',deadline=0;
  let debounce,timer,privacyTimer,waitTimer;
  const note=text=>{
    const p=document.createElement('p');p.textContent=text;results.replaceChildren(p);
  };
  function cover(){
    clearTimeout(privacyTimer);
    plain.textContent='';expose.hidden=true;
    if(document.querySelector('#qrZoom[data-owner="auth"]'))closeZoom();
  }
  function reset(){
    const release=record||['authQuick','authCreate','authOpen'].includes(pending);
    clearTimeout(waitTimer);clearTimeout(debounce);clearInterval(timer);
    seq++;pending='';record=null;deadline=0;editMode='';rows=[];
    if(release)nativeSend('authLock');
    cover();
    form.hidden=false;title.hidden=result.hidden=edit.hidden=$('#authClear').hidden=true;
    results.hidden=false;action.disabled=false;
    results.replaceChildren();digits.replaceChildren();clock.textContent='';
    title.querySelector('b').textContent=title.querySelector('span').textContent=label.value='';
    $('#authConfirm').disabled=false;
  }
  function markTab(next){
    tab=next;
    panel.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===tab)));
  }
  function select(next){
    reset();markTab(next);
    secret.value=email.value=filter.value='';
    secret.hidden=tab!=='quick';email.hidden=tab!=='create'&&tab!=='mail';filter.hidden=tab!=='saved';
    email.placeholder=tab==='mail'?'输入已连接的邮箱地址':'输入邮箱，作为账号标识';
    action.hidden=tab==='saved';action.textContent=tab==='create'?'生成密钥':tab==='mail'?'查看验证码':'生成';
    if(tab==='saved'){ask('authList');return}
    if(tab==='mail')note('查询已连接邮箱近 10 分钟的验证邮件，保留未读状态。');
    else if(tab==='create')note('每次随机生成新密钥。仅适用于能录入此密钥的服务，不会开启邮箱的两步验证。');
    else note(desktop?'本机计算 · 无需邮箱 · 仅在点击保存后留存':'离线样稿仅使用示例数据，请输入 demo 体验。');
  }
  function lock(){
    if(panel.contains(document.activeElement))document.activeElement.blur();
    select('quick');
  }
  function tick(){
    const now=Date.now();
    if(!active()||now>=deadline){
      lock();if(active())note('已清除本次显示，请重新输入或从已保存中选择。');return;
    }
    if(!record||tab==='mail')return;
    const left=record.expires-now;
    if(left<=0){
      digits.replaceChildren();$('#authCode').disabled=true;clock.textContent='…';
      if(!pending)ask('authRefresh');return;
    }
    const seconds=Math.ceil(left/1000);
    if(clock.textContent!==String(seconds))clock.textContent=String(seconds);
    clock.classList.toggle('ending',seconds<=5);
    clock.style.setProperty('--left',Math.min(1,left/(record.period*1000))+'turn');
  }
  function start(until){
    deadline=until;clearInterval(timer);timer=setInterval(tick,250);tick();
  }
  function ask(type,data={}){
    if(!active())return;
    clearTimeout(debounce);clearTimeout(waitTimer);
    pending=type;
    const request=String(++seq);
    action.disabled=true;$('#authConfirm').disabled=true;
    waitTimer=setTimeout(()=>{lock();note('本次请求已超时，请重新操作。')},type==='authMail'?30000:5000);
    if(record)data.session=record.session;
    nativeSend(type,{request,...data});
  }
  function run(){
    clearTimeout(debounce);
    if(tab==='quick'){
      if(!secret.value.trim()){secret.focus();return}
      ask('authQuick',{secret:secret.value.trim()});
    }else if(tab==='create'||tab==='mail'){
      if(!email.value.trim()||!email.validity.valid){note('请填写完整邮箱地址。');email.focus();return}
      if(tab==='mail')note('正在查询近期验证邮件…');
      ask(tab==='mail'?'authMail':'authCreate',{address:email.value.trim()});
    }
  }
  function renderList(){
    results.replaceChildren();
    const search=filter.value.trim().toLowerCase();
    for(const row of rows){
      if(!(row.label+' '+row.address).toLowerCase().includes(search))continue;
      const b=document.createElement('button');b.className='authRecord';
      const name=document.createElement('b'),address=document.createElement('span');
      name.textContent=row.label;address.textContent=row.address;
      b.append(name,address);b.onclick=()=>ask('authOpen',{item:row.id});results.append(b);
    }
    if(!results.childElementCount)note(search?'没有匹配的记录。':'还没有保存的密钥。生成验证码后点「保存」即可。');
  }
  function showCode(data){
    record=data;
    results.hidden=true;form.hidden=tab!=='quick';title.hidden=!form.hidden;
    if(!title.hidden){
      title.querySelector('b').textContent=data.label;
      title.querySelector('span').textContent=data.address;
    }
    action.hidden=true;$('#authClear').hidden=form.hidden;
    $('#authSave').hidden=data.saved;$('#authDelete').hidden=!data.saved;
    $('#authCode').disabled=false;
    if(digits.textContent!==data.code){
      const a=document.createElement('span'),b=document.createElement('span');
      a.textContent=data.code.slice(0,data.code.length/2);b.textContent=data.code.slice(data.code.length/2);
      digits.replaceChildren(a,b);
    }
    result.hidden=!edit.hidden||!expose.hidden;
    start(data.deadline);
  }
  async function copy(value,what){
    if(!value)return;
    try{await navigator.clipboard.writeText(value);flash(what+'已复制')}
    catch{
      const aux=document.createElement('textarea');aux.value=value;aux.readOnly=true;
      aux.style.cssText='position:fixed;left:-10000px;top:0';panel.append(aux);aux.select();
      try{flash(document.execCommand('copy')?what+'已复制':'复制失败，请重试')}finally{aux.remove()}
    }
  }
  function mailCode(row){
    const b=document.createElement('button');b.className='authMailCode';
    const name=document.createElement('span'),code=document.createElement('strong'),time=document.createElement('small');
    name.textContent=row.label;code.textContent=row.code;time.textContent=stampMail(row.stamp);
    b.append(name,code,time);b.onclick=()=>{if(Date.now()<deadline)copy(row.code,'验证码')};
    results.replaceChildren(b);start(Math.min(Date.now()+45000,row.expires));
  }
  function showQr(uri){
    try{
      const qr=qrcode(0,'M');qr.addData(uri);qr.make();
      qrZoom.dataset.owner='auth';
      qrZoom.innerHTML=qr.createSvgTag({cellSize:4,margin:16,scalable:true})+'<span>用验证器扫码 · 含密钥，请勿分享 · 点击收起</span>';
      qrZoom.querySelector('svg').setAttribute('shape-rendering','crispEdges');
      qrZoom.hidden=false;privacyTimer=setTimeout(cover,20000);
    }catch{flash('无法生成二维码，请用密钥手动导入')}
  }
  function editRecord(kind){
    cover();editMode=kind;const removing=kind==='delete';
    result.hidden=true;edit.hidden=false;label.hidden=removing;
    edit.querySelector('span').hidden=!removing;
    $('#authConfirm').textContent=removing?'确认删除':'确认保存';
    $('#authConfirm').classList.toggle('danger',removing);
    if(!removing){
      label.value=record.label==='动态验证码'?'':record.label;
      label.focus();label.select();
    }
  }
  function confirm(){
    if(editMode==='delete')ask('authDelete');
    if(editMode==='save')ask('authSave',{label:label.value.trim()});
  }
  bridge.addEventListener('message',({data:m})=>{
    if(m.type!=='authResult'||m.request!==String(seq)||!pending||!active())return;
    const op=pending;pending='';clearTimeout(waitTimer);
    action.disabled=false;$('#authConfirm').disabled=false;
    if(m.error){
      if(op==='authRefresh'){lock();note(m.message);return}
      if(record){flash(m.message);return}
      note(m.message||'无法生成，请检查后重试。');return;
    }
    if(op==='authList'){rows=m.items;renderList();return}
    if(op==='authDelete'){select('saved');flash('已从本机删除');return}
    if(op==='authMail'){if(m.items?.length)mailCode(m.items[0]);else note(m.message||'未找到验证码。');return}
    if(op==='authReveal'){
      cover();result.hidden=true;expose.hidden=false;plain.textContent=m.secret;
      privacyTimer=setTimeout(()=>{cover();result.hidden=false},15000);return;
    }
    if(op==='authQr'){cover();showQr(m.uri);return}
    if(op==='authSave'){
      edit.hidden=true;editMode='';label.value='';secret.value='';
      markTab('saved');
      flash('密钥已保存到本机');
    }
    if(m.deadline<=Date.now()){lock();return}
    showCode(m);
  });
  panel.querySelector('header').onclick=e=>{
    const b=e.target.closest('[data-mode]');if(b)select(b.dataset.mode);
  };
  secret.oninput=()=>{
    reset();action.hidden=false;
    if(!secret.value.trim()){select('quick');return}
    start(Date.now()+60000);
    note('输入完整密钥后自动生成。');
    debounce=setTimeout(run,260);
  };
  email.oninput=()=>{reset();action.hidden=false;start(Date.now()+60000);
    note(tab==='mail'?'只查询已连接的邮箱。':'邮箱仅用作标识。请将新密钥同时配置到支持它的服务。')};
  filter.oninput=renderList;
  action.onclick=run;
  $('#authClear').onclick=()=>{select('quick');secret.focus()};
  $('#authBack').onclick=()=>select(tab);
  $('#authCode').onclick=()=>{if(record&&Date.now()<record.expires&&Date.now()<deadline)copy(record.code,'验证码');else tick()};
  $('#authView').onclick=()=>ask('authReveal');
  $('#authQr').onclick=()=>ask('authQr');
  plain.onclick=()=>copy(plain.textContent,'密钥');
  $('#authHide').onclick=()=>{cover();result.hidden=false};
  $('#authSave').onclick=()=>editRecord('save');
  $('#authDelete').onclick=()=>editRecord('delete');
  $('#authConfirm').onclick=confirm;
  $('#authCancel').onclick=()=>{edit.hidden=true;editMode='';label.value='';result.hidden=false};
  panel.addEventListener('focusin',e=>{if(e.target.matches('input')){editing=true;pausedHover()}});
  panel.addEventListener('focusout',e=>{if(e.target.matches('input'))editing=false});
  panel.addEventListener('keydown',e=>{
    if(e.key!=='Enter'||e.isComposing||!e.target.matches('input'))return;
    e.preventDefault();
    if(e.target===label){if(!pending)confirm()}
    else if(e.target!==filter&&!record&&!pending)run();
  });
  window.addEventListener('blur',()=>{if(page==='auth')lock()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&page==='auth')lock()});
  new MutationObserver(()=>{
    if((dock.dataset.page!=='auth'||dock.dataset.mode!=='open')&&(deadline||record||pending||rows.length))lock();
  }).observe(dock,{attributes:true,attributeFilter:['data-mode','data-page']});
  select('quick');
  return lock;
})();
