'use strict';
const accounts=new Map(),services=['Gmail','QQ','Outlook'];
let mailId=null,mails=[],mailView='list',connectService='Gmail';
let mailSequence=0,mailBusy=false,mailConfirm=null,mailVersion=0,mailDrawn='',mailStatus='';
const selectedMail=()=>mails.find(m=>m.id===mailId);
const mailUnread=(subset=[...accounts.values()])=>subset.reduce((n,a)=>n+(a.unread||0),0);
const hintForMail=()=>({
  Gmail:'开启两步验证后，填写 Google 应用专用密码。',
  QQ:'在 QQ 邮箱设置开启 IMAP，填写生成的授权码。',
  Outlook:'填写微软桌面应用的客户端 ID，连接后在浏览器登录。'
})[connectService];
function stampMail(stamp){
  const d=new Date(stamp);
  return d.toDateString()===new Date().toDateString()?hhmm(d):(d.getMonth()+1)+'/'+d.getDate();
}
function mailBadge(service){
  return '<span class="avatar"><img alt="'+service+'" src="'+logoURL(musicSourceIcons[service])+'"></span>';
}
function mailDetail(m){return {account:m.account,folder:m.folder,box:m.box,uid:m.uid,validity:m.validity}}
function clearMailFields(){
  if($('#mailSecret'))$('#mailSecret').value='';
}
function mailForm(){
  return '<div class="filters" id="mailChoices">'+services.map(s=>'<button data-do="mailChoose" data-value="'+s+'" aria-pressed="'+(s===connectService)+'">'+s+'</button>').join('')+'</div>'+
   '<div class="mailInputs"><input id="mailAddress" type="email" autocomplete="off" maxlength="254" placeholder="邮箱地址" aria-label="邮箱地址">'+
   '<input id="mailSecret" type="'+(connectService==='Outlook'?'text':'password')+'" autocomplete="new-password" maxlength="256" placeholder="'+({QQ:'IMAP 授权码',Gmail:'应用专用密码',Outlook:'客户端 ID'})[connectService]+'" aria-label="授权信息">'+
   '<button data-do="mailConnect" class="plain">连接</button></div><p id="mailHint"></p>';
}
function formStatus(){
  if(!$('#mailHint'))return;
  $('#mailHint').textContent=mailBusy?(connectService==='Outlook'?'请在浏览器中完成微软登录…':'正在验证邮箱…'):mailStatus||hintForMail();
  $('#mailHint').classList.toggle('bad',!!mailStatus);
  $$('#mailManage input,#mailManage button').forEach(b=>b.disabled=mailBusy);
}
const foldersMail={inbox:'收件箱',all:'所有邮件',junk:'垃圾邮件',trash:'已删除'};
let activeAccount='',activeBox='inbox';
const accountMailKey='pp.mail.selected.v1';
let preferredAccount='';
try{preferredAccount=localStorage.getItem(accountMailKey)||''}catch{}
const currentAccount=()=>accounts.get(activeAccount);
const viewsFor=(account,box)=>account.views[box]??={busy:false,loaded:false,note:'',offset:0,scroll:0,pages:new Map()};
const currentBox=()=>currentAccount()&&viewsFor(currentAccount(),activeBox);
const sourceMail=(x,m)=>x.account===m.account&&x.folder===(m.folder||'INBOX')&&x.validity===m.validity;
function chooseAccount(key,remember=false){
  if(!accounts.has(key))return;
  activeAccount=key;activeBox='inbox';mailId=null;mailView='list';
  if(remember){
    preferredAccount=key;
    try{localStorage.setItem(accountMailKey,key)}catch{}
  }
}
function fetchFolder(more=false){
  const state=currentBox();
  if(!state||state.busy)return;
  const request={box:activeBox,account:activeAccount};
  if(more){
    const next=[...state.pages.values()].filter(p=>p.older).sort((a,b)=>b.oldest-a.oldest)[0];
    if(!next)return;
    Object.assign(request,{end:String(next.older),validity:next.validity,folder:next.folder});
  }else if(activeBox==='inbox'){
    state.busy=true;state.note='';nativeSend('mailSync',{account:activeAccount});return;
  }else{
    // Avoid a blank mailbox on transient disconnects. Replace the old view
    // once the first new folder page has actually arrived.
    state.replacing=true;
  }
  state.busy=true;state.note='';nativeSend('mailPage',request);
}
$('#mail h2').insertAdjacentHTML('afterend','<button id="mailSwitcher" data-do="switchAccount" aria-label="切换邮箱"></button>');
const inboxNode=$('#inbox');
inboxNode.addEventListener('scroll',rememberMailScroll);
function accountPicker(){
  return [...accounts.values()].map(a=>'<button class="accountRow selectAccount" data-do="selectAccount" data-value="'+a.account+
    '" aria-pressed="'+(activeAccount===a.account)+'">'+mailBadge(a.service)+'<span class="copy"><strong>'+escapeHtml(a.address)+
    '</strong><small>'+escapeHtml(a.error||a.service)+'</small></span><span class="accountUnread">'+(a.unread||'')+'</span>'+
    (a.account===activeAccount?icon('check'):'')+'</button>').join('');
}
function inboxRows(a,state){
  if(!a)return '<button data-do="mailAdd" class="mailAdd">＋ 添加邮箱</button>';
  const rows=mails.filter(m=>m.account===a.account&&m.box===activeBox);
  const note=state.busy?'':state.note||(activeBox==='inbox'?a.error:'');
  const warning=note?'<button data-do="mailSync" class="mailWarning">'+escapeHtml(note)+' · 重试</button>':'';
  const limit=60;
  if(state.offset>=rows.length)state.offset=Math.max(0,Math.floor((rows.length-1)/limit)*limit);
  const more=[...state.pages.values()].some(p=>p.older>0);
  const buttons=(act,text)=>'<button class="mailPager" data-do="'+act+'">'+text+'</button>';
  return warning+(state.offset?buttons('mailPrev','查看较新的邮件'):'')+rows.slice(state.offset,state.offset+limit).map(m=>
    '<button class="letterRow" data-do="readMail" data-value="'+m.id+'">'+mailBadge(m.service)+
    '<span class="copy"><strong>'+(m.read?'':'<i class="dot"></i>')+escapeHtml(m.from)+'</strong><span>'+escapeHtml(m.title)+'</span></span>'+
    '<span class="tail"><span>'+stampMail(m.stamp)+'</span><small>'+escapeHtml(activeBox==='all'?m.folder:'')+'</small></span></button>').join('')+
    (state.offset+limit<rows.length?buttons('mailNext','下一页 · 更早邮件'):
      state.busy||!rows.length&&!state.loaded&&!note?'<p class="mailEmpty">正在同步…</p>':
      more?buttons('mailOlder','加载更早的邮件'):!rows.length&&!note?'<p class="mailEmpty">暂无邮件</p>':'');
}
function renderInbox(){
  const current=selectedMail(),manage=mailView!=='list',adding=mailView==='add',picker=mailView==='selector';
  const sig=[mailId,activeAccount,activeBox,mailView,connectService,mailVersion].join('|');
  if(sig===mailDrawn)return;
  mailDrawn=sig;
  const a=currentAccount(),state=currentBox(),list=!current&&!manage,count=activeBox==='inbox'?a?.unread:0;
  $('#mail h2').textContent=current?'邮件详情':adding?'添加邮箱':picker?'切换邮箱':manage?'邮箱管理':'收件箱';
  $('#mail h2').hidden=list&&!!a;
  const sw=$('#mailSwitcher');
  sw.hidden=!list||!a;
  if(!sw.hidden){
    sw.innerHTML=mailBadge(a.service)+'<span>'+escapeHtml(a.address)+'</span>'+icon('right');
    sw.title=a.address+' · 切换邮箱';
  }
  $('#unread').textContent=current?current.service:list&&count?count+' 未读':'';
  $('[data-do=mailBack]').hidden=list;
  $('#markRead').hidden=!list||!count;
  $('#markRead').textContent='全部已读';
  $('#markRead').title='仅标记当前邮箱的收件箱';
  $('#mailConfig').hidden=!list&&!picker;
  $('#mailSync').hidden=!list||!a;
  $('#inbox').hidden=!list;
  $('#providers').hidden=!list||!a;
  $('#letter').hidden=!current;
  const box=$('#mailManage');
  box.hidden=!manage;
  if(manage){
    if(picker){
      delete box.dataset.form;
      box.innerHTML=accountPicker();
    }else if(adding){
      if(box.dataset.form!==connectService){
        const email=$('#mailAddress')?.value||'';
        box.innerHTML=mailForm();box.dataset.form=connectService;
        $('#mailAddress').value=email;
      }
      formStatus();
    }else{
      delete box.dataset.form;
      box.innerHTML='<button data-do="mailAdd" class="mailAdd">＋ 添加邮箱</button>'+[...accounts.values()].map(a=>
       '<div class="accountRow">'+mailBadge(a.service)+'<span class="copy"><strong>'+escapeHtml(a.address)+'</strong><small>'+escapeHtml(a.error||a.service+' · '+(a.unread||0)+' 封未读')+'</small></span><button class="plain" data-do="mailRemove" data-value="'+a.account+'">移除</button></div>').join('');
    }
  }else{
    if(box.childElementCount){box.replaceChildren();delete box.dataset.form}
    if(current){
      const c=current,letter=$('#letter'),y=letter.scrollTop;
      letter.innerHTML='<div class="between"><span>'+escapeHtml(c.from)+'</span><small>'+new Date(c.stamp).toLocaleString('zh-CN')+'</small></div><small>'+escapeHtml(c.address||'')+' → '+escapeHtml(accounts.get(c.account).address)+'</small><h3>'+escapeHtml(c.title)+'</h3><p></p>';
      $('#letter p').textContent=c.failed?'暂时无法读取此邮件':c.body??'正在读取正文…';
      if(c.failed)letter.insertAdjacentHTML('beforeend','<button class="plain" data-do="readMail" data-value="'+c.id+'">重新读取</button>');
      else if(!c.read&&c.body!=null)letter.insertAdjacentHTML('beforeend','<button class="plain" data-do="mailSeen">标记已读</button>');
      letter.scrollTop=y;
    }else{
      $('#letter').replaceChildren();
      $('#providers').innerHTML=Object.entries(foldersMail).map(([id,label])=>'<button data-do="mailFolder" data-value="'+id+'" aria-pressed="'+(id===activeBox)+'">'+label+'</button>').join('');
      inboxNode.innerHTML=inboxRows(a,state);
      inboxNode.scrollTop=state?.scroll||0;
    }
  }
  indicators();
}
function rememberMailScroll(){
  if(mailView==='list'&&!mailId&&currentBox()&&!inboxNode.hidden&&inboxNode.clientHeight)currentBox().scroll=inboxNode.scrollTop;
}
function readMail(id){
  rememberMailScroll();
  const m=mails.find(x=>x.id===id);
  if(!m){flash('邮件列表已更新');return}
  activeAccount=m.account;activeBox=m.box;
  mailView='list';mailStatus='';m.failed=false;mailVersion++;
  openPage('mail',{mailId:id});
  $('#letter').scrollTop=0;
  if(m.body==null)nativeSend('mailRead',mailDetail(m));
  else if(!m.read)nativeSend('mailSeen',mailDetail(m));
}
function confirmMail(key,button,label){
  if(mailConfirm?.key===key&&mailConfirm.button===button&&button.isConnected){mailConfirm=null;return true}
  const c=mailConfirm={key,button},before=button.textContent;
  button.textContent=label;
  setTimeout(()=>{if(mailConfirm===c){button.textContent=before;mailConfirm=null}},3500);
  return false;
}
function mailAction(action,val){
  if(page==='mail')rememberMailScroll();
  switch(action){
    case 'switchAccount':mailView='selector';break;
    case 'selectAccount':chooseAccount(val,true);break;
    case 'mailFolder':activeBox=val;if(!currentBox().loaded)fetchFolder();break;
    case 'mailPrev':case 'mailNext':{
      const state=currentBox();state.offset+=action==='mailNext'?60:-60;state.scroll=0;break;
    }
    case 'mailOlder':fetchFolder(true);break;
    case 'mailDemo':case 'mailSync':fetchFolder();flash('正在同步邮件');break;
    case 'mailConfig':mailStatus='';mailView=accounts.size?'accounts':'add';break;
    case 'mailAdd':mailView='add';connectService='Gmail';mailStatus='';break;
    case 'mailChoose':if(!mailBusy){connectService=val;mailStatus=''}break;
    case 'mailConnect':{
      if(mailBusy)return true;
      const address=$('#mailAddress').value.trim(),credential=$('#mailSecret').value.trim();
      if(!address||!$('#mailAddress').validity.valid||!credential){mailStatus='请填写邮箱地址和授权信息';formStatus();return true}
      mailBusy=true;mailStatus='';$('#mailSecret').value='';editing=false;formStatus();
      nativeSend('mailConnect',{provider:connectService,address,credential});return true;
    }
    case 'mailRemove':{
      const el=$('#mailManage [data-value="'+val+'"]');
      if(el&&confirmMail(val,el,'确认移除'))nativeSend(action,{account:val});return true;
    }
    case 'mailBack':editing=false;mailId=null;mailStatus='';mailView=mailView==='add'&&accounts.size?'accounts':'list';break;
    case 'mailSeen':if(selectedMail())nativeSend(action,mailDetail(selectedMail()));return true;
    case 'read':
      if(activeBox==='inbox'&&currentAccount()&&confirmMail(activeAccount,$('#markRead'),'确认已读')){
        const a=currentAccount();
        if(a.unread&&a.last)nativeSend('mailAll',{account:a.account,validity:a.validity,uid:String(a.last)});
      }
      return true;
    default:return false;
  }
  mailVersion++;renderInbox();return true;
}
function bindMail(){
  const panel=$('#mailManage');
  panel.addEventListener('focusin',()=>{editing=true;pausedHover()});
  panel.addEventListener('focusout',()=>{editing=false});
  panel.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();mailAction('mailConnect')}});
  bridge.addEventListener('message',({data:m})=>{
    if(m.type==='openInbox'){
      if(!accounts.has(m.account))return;
      chooseAccount(m.account);
      if(!sizePanel.hidden)closeSizes();
      currentBox().offset=currentBox().scroll=0;mailVersion++;
      openPage('mail');return;
    }
    if(!m.type.startsWith('mail'))return;
    rememberMailScroll();
    const a=accounts.get(m.account),box=m.box||'inbox',folder=m.folder||'INBOX';
    let fresh;
    if(m.type==='mailAccount'){
      accounts.set(m.account,{...m,unread:0,views:{}});
      if(!activeAccount||m.account===preferredAccount)chooseAccount(m.account);
      if(mailBusy){mailBusy=false;editing=false;chooseAccount(m.account,true);flash('邮箱已连接')}
    }else if(m.type==='mailRemoved'){
      accounts.delete(m.account);mails=mails.filter(x=>x.account!==m.account);mailId=null;
      if(activeAccount===m.account){activeAccount='';chooseAccount(accounts.keys().next().value,true)}
      if(!accounts.size)mailView='list';
      if(banner?.type==='mail')clearNotice();
    }else if(m.type==='mailInbox'&&a){
      const state=viewsFor(a,box);
      if(state.replacing&&!m.append){
        state.replacing=false;state.pages.clear();state.offset=state.scroll=0;
        mails=mails.filter(x=>x.account!==m.account||x.box!==box);
      }
      const prev=state.pages.get(folder);
      const identity=x=>x.account===m.account&&x.box===box&&x.folder===folder;
      const old=new Map(mails.filter(x=>identity(x)&&x.validity===m.validity).map(x=>[x.uid,x]));
      const batch=m.rows.map(x=>({...old.get(x.uid),...x,service:a.service,account:m.account,box,folder,validity:m.validity,
        title:x.title||'（无主题）',id:old.get(x.uid)?.id??++mailSequence}));
      const live=box==='inbox'&&!m.append;
      const same=prev?.validity===m.validity;
      const extended=same&&(prev.extended||m.append);
      if(live){
        fresh=batch.find(x=>x.fresh);
        Object.assign(a,{validity:m.validity,last:m.last,unread:m.unread,error:''});
      }
      const floor=Number(batch.at(-1)?.uid||0);
      const keep=new Set(batch.map(x=>x.uid));
      mails=mails.filter(x=>{
        if(!identity(x))return true;
        if(!same||keep.has(x.uid))return false;
        return m.append||extended&&floor>0&&Number(x.uid)<floor||x.id===mailId;
      }).concat(batch).sort((x,y)=>y.stamp-x.stamp);
      state.loaded=true;state.note='';
      if(live||m.append)state.busy=false;
      if(!extended||m.append)state.pages.set(folder,{folder,validity:m.validity,older:m.older||0,extended,oldest:batch.at(-1)?.stamp||0});
      if(!selectedMail())mailId=null;
    }else if(m.type==='mailDone'&&a){
      Object.assign(viewsFor(a,box),{busy:false,replacing:false,loaded:true,note:m.note||''});
    }else if(m.type==='mailFlag'&&a){
      for(const x of mails)if(sourceMail(x,m)&&(m.all?Number(x.uid)<=Number(m.uid):x.uid===m.uid))x.read=true;
    }else if(m.type==='mailBody'&&a){
      const item=selectedMail();
      if(!item||!sourceMail(item,m)||item.uid!==m.uid||page!=='mail'||mode!=='open')return;
      item.body=m.body||'（正文为空）';
      if(!item.read)nativeSend('mailSeen',mailDetail(item));
    }else if(m.type==='mailError'){
      if(m.connect){mailBusy=false;mailStatus=m.message}
      const item=selectedMail();
      if(a&&m.op==='mailPage')Object.assign(viewsFor(a,box),{busy:false,replacing:false,note:m.message});
      else if(a){
        if(m.op==='mailSync')viewsFor(a,'inbox').busy=false;
        a.error=m.message;
      }
      if(item&&item.account===m.account&&item.folder===folder&&item.uid===m.uid&&item.body==null){item.failed=true;item.body=undefined}
      if(!m.quiet&&(mailView!=='add'||page!=='mail'))flash(m.message);
    }else return;
    mailVersion++;renderInbox();
    if(fresh&&!maxed&&!editing&&!drag&&sizePanel.hidden&&page!=='auth'){
      notify('mail',{...fresh,service:escapeHtml(a.address),from:escapeHtml(fresh.from),
        title:/(验证码|安全码|校验码|verification|sign.in|passcode|\botp\b)/i.test(fresh.title)?'收到一封验证邮件':fresh.title});
    }
  });
}
