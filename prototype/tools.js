const samples=[
 ['Gmail','林夏','周五的海边拍摄计划','我把集合时间调整到了下午四点半。先到灯塔附近踩点，日落前沿木栈道往西走，沿途都能拍到海面。'],
 ['Outlook','许远','共享文件夹已更新','昨日讨论的界面草图已经整理进共享文件夹。请看第二页的深色版本，我们明天下午再确认细节。'],
 ['QQ','陈雨','本周的照片整理好了','挑出了八张照片，其中两张是日落时的全景。等你选好喜欢的颜色，我再统一调整其他照片。'],
 ['Gmail','苏禾','周末一起去看展吗？','新开的摄影展在旧港口旁边，周末一直开放到晚上八点。我已经留好了两张票。'],
 ['QQ','乔木','收到你的音乐小样了','最后一段的海浪声很好听，留一点空隙再进入下一首应该会更自然。'],
 ['Outlook','周南','确认下周例会时间','下周一上午十点在三楼会议室碰面，我会带上新的打样。']
];
const createMail=(index,read,time,id=index)=>{
  const [service,from,title,content]=samples[index%samples.length];
  return {service,from,title,content,read,time,id};
};
let mailId=null,provider='全部',mails=[createMail(0,false,'10:24'),createMail(1,true,'09:36'),createMail(2,true,'昨天')];
const selectedMail=()=>mails.find(m=>m.id===mailId);
function renderInbox(){
  const mail=selectedMail();
  const subset=mails.filter(m=>provider==='全部'||provider===m.service);
  const count=subset.filter(m=>!m.read).length;
  $('#mail h2').textContent=mail?'邮件详情':'收件箱';
  $('#unread').textContent=mail?mail.service:count?count+' 封未读':'';
  $('[data-do="mailBack"]').hidden=!mail;
  $('#markRead').hidden=!!mail||!count;
  $('#inbox').hidden=$('#providers').hidden=!!mail;
  $('#letter').hidden=!mail;
  if(mail){
    $('#letter').innerHTML=`<div class="between"><span>${mail.from}</span><small>${mail.time}</small></div><h3>${mail.title}</h3><p>${mail.content}</p><small>${mail.from}</small>`;
  }else{
    $('#providers').innerHTML=['全部','Gmail','QQ','Outlook'].map(name=>`<button data-do="filter" data-value="${name}" aria-pressed="${name===provider}">${name}</button>`).join('');
    $('#inbox').innerHTML=subset.map(m=>`<button class="letterRow" data-do="readMail" data-value="${m.id}"><span class="avatar c${m.id%3}">${m.from[0]}</span>
        <span class="copy"><strong>${m.read?'':'<i class="dot"></i>'}${m.from}</strong><span>${m.title}</span></span>
        <span class="tail"><span>${m.time}</span><span>${m.service}</span></span></button>`).join('');
  }
  indicators();
}
function readMail(id){
  const mail=mails.find(m=>m.id===id);
  if(!mail)return;
  mail.read=true;
  if(provider!==mail.service)provider='全部';
  openPage('mail',{mailId:id});
}
function newMail(){
  const mail=createMail(mails.length,false,'刚刚',mails.length);
  mails.forEach(m=>{if(m.time==='刚刚')m.time=hhmm(new Date())});
  mails.unshift(mail);
  if(page==='mail'&&!mailId)renderInbox();
  notify('mail',mail);
}

const apps=[
 ['微信','wx weixin wechat','微','#09aa52'],
 ['Adobe Photoshop','ps adobe photoshop','Ps','#092c53','#59c4ff'],
 ['Visual Studio Code','vsc vs code vscode visual studio','</>','#137bbb'],
 ['网易云音乐','wyy wyyyy wangyiyun netease music','云','#e63740'],
 ['计算器','jsq jisuanqi calc calculator','±','#52687e'],
 ['Microsoft Edge','edge microsoft browser llq liulanqi','e','#057b9e'],
 ['QQ 音乐','qqmusic qqyy yinyue','♫','#0a996c'],
 ['资源管理器','explorer zyglq ziyuanguanliqi','文','#dc9324'],
 ['记事本','jsb jishiben notepad','记','#5a7696'],
 ['Microsoft Word','word wd microsoft','W','#1759b7'],
 ['Microsoft Excel','excel xls microsoft','X','#19714e'],
 ['Adobe Premiere Pro','pr premiere','Pr','#222247','#d0bfff'],
 ['Google Chrome','gugl guglq guge chrome google','G','#447ada'],
 ['设置','sz shezhi settings','设','#637385']
];
let results=[],cursor=0;
function renderResults(){
  if(desktop)return renderPrograms();
  const q=$('#query').value.toLowerCase().replace(/\s+/g,'');
  results=apps.filter(([name,tags])=>(name+' '+tags).toLowerCase().replace(/\s+/g,'').includes(q));
  cursor=0;
  dock.style.setProperty('--rows',Math.min(results.length||2,5));
  $('#resultTitle').textContent=q?'匹配的示例程序':'常用程序';
  $('#results').innerHTML=results.map(([name,tags,mark,bg,fg],i)=>`<button data-do="launch" data-value="${i}" class="${!i?'active':''}"><span class="app" style="background:${bg};color:${fg||'#fff'}">${escapeHtml(mark)}</span>${name}${icon('enter')}</button>`).join('')||'<p class="empty">未匹配到示例程序，试试「微信」或「ps」</p>';
  $('#results').scrollTop=0;
}
function moveSearch(dir){
  if(!results.length)return;
  cursor=(cursor+dir+results.length)%results.length;
  $$('#results [data-do=launch]').forEach((b,i)=>b.classList.toggle('active',i===cursor));
  const el=$('#results button.active');
  el.scrollIntoView({block:'nearest'});
}
function launch(n){
  if(!results[n])return;
  if(desktop)return launchProgram(results[n].id);
  flash('模拟启动  ·  '+results[n][0]);
  $('#query').value='';rest();
}
$('#query').addEventListener('input',renderResults);
$('#query').addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();moveSearch(e.key==='ArrowDown'?1:-1)}
  if(e.key==='Enter'){e.preventDefault();launch(cursor)}
});

const inMinutes=n=>Date.now()+n*60000;
let lastId=3;
const tasks=[
 {id:1,name:'整理本周拍摄素材',at:inMinutes(45),done:false,notified:true},
 {id:2,name:'确认下周会议时间',at:inMinutes(150),done:false,notified:true},
 {id:3,name:'给相机电池充电',at:inMinutes(-35),done:true,notified:true}
];
if(desktop){
  tasks.length=0;
  try{
    const stored=JSON.parse(localStorage.getItem('pp.tasks.v1'));
    if(Array.isArray(stored))for(const t of stored){
      if(Number.isSafeInteger(t?.id)&&t.id>0&&typeof t.name==='string'&&
         t.name.length<=90&&Number.isFinite(t.at)){
        lastId=Math.max(lastId,t.id);tasks.push(t);
      }
    }
  }catch{}
}
function when(task){
  const date=new Date(task.at);
  if(task.alert&&!task.done)return '到时间了';
  if(task.at<Date.now()&&!task.done)return '已过期';
  return (date.toDateString()===new Date().toDateString()?'':dayLabel(date)+' ')+hhmm(date);
}
function renderTasks(){
  if(desktop){
    try{localStorage.setItem('pp.tasks.v1',JSON.stringify(tasks))}
    catch{flash('待办只保留到本次退出，请检查本地存储')}
  }
  const todo=tasks.filter(x=>!x.done).length;
  $('#remaining').textContent=todo?todo+' 项未完成':'已全部完成';
  $('#tasks').innerHTML=tasks.slice().sort((a,b)=>Number(a.done)-Number(b.done)||Number(!!b.alert)-Number(!!a.alert)).map(t=>
    `<button class="taskRow ${t.done?'done':''} ${t.alert&&!t.done?'late':''}" data-do="toggleTodo" data-value="${t.id}" aria-pressed="${t.done}">
      <span class="checkbox">${t.done?icon('check'):''}</span><span class="name">${escapeHtml(t.name)}</span><time>${when(t)}</time></button>`).join('');
  indicators();
}
function cue(task){
  task.done=false;task.at=Date.now();task.alert=true;task.notified=true;
  renderTasks();notify('todo',task);
}
function triggerReminder(){
  let item=tasks.find(t=>t.simulated&&!t.done);
  if(!item){item={id:++lastId,name:'参加设计讨论会',simulated:true};tasks.unshift(item)}
  cue(item);
}
function checkTask(id,postpone=false){
  const t=tasks.find(x=>x.id===id);
  if(!t)return;
  if(postpone){t.at=inMinutes(10);t.notified=false;flash(desktop?'已推迟 10 分钟':'已推迟 10 分钟，本页打开时提醒')}
  else t.done=!t.done;
  t.alert=false;
  if(banner?.type==='todo'&&banner.id===id){if(mode==='notice')rest();else clearNotice()}
  renderTasks();
}
const taskText=$('#taskText'),taskTime=$('#taskTime');

$('#addTodo').addEventListener('submit',e=>{
  e.preventDefault();const name=taskText.value.trim();
  if(!name){taskText.focus();return}
  const at=new Date(reminderDate);
  if(+at+60000<=Date.now()){openSchedule();flash('请选择未来的提醒时间');return}
  const task={id:++lastId,name,at:+at,done:false,notified:false};
  tasks.unshift(task);taskText.value='';resetReminder();renderTasks();$('#tasks').scrollTop=0;
  if(+at<=Date.now())cue(task);else flash('已添加，'+when(task)+(desktop?' 在岛上提醒':' 在本页提醒'));
  taskText.focus();
});
setInterval(()=>{
  const next=tasks.find(t=>!t.done&&!t.notified&&t.at<=Date.now());
  if(next)cue(next);
},1000);
