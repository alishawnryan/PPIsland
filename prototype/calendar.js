const calendarPanel=$('#schedule');
let reminderDate,pendingDate,monthView,manualTime=false;
function dayLabel(d){
  const now=new Date(),tomorrow=new Date(now);tomorrow.setDate(now.getDate()+1);
  if(d.toDateString()===now.toDateString())return '今天';
  if(d.toDateString()===tomorrow.toDateString())return '明天';
  return (d.getFullYear()===now.getFullYear()?'':d.getFullYear()+'/')+(d.getMonth()+1)+'/'+d.getDate();
}
function displayReminder(){
  taskTime.innerHTML=icon('calendar')+'<span>'+dayLabel(reminderDate)+' '+hhmm(reminderDate)+'</span>';
}
function resetReminder(){
  manualTime=false;
  reminderDate=new Date(inMinutes(15));reminderDate.setSeconds(0,0);displayReminder();
}
resetReminder();
function dateButton(cmd,content,label=''){
  return '<button type="button" data-date="'+cmd+'" '+(label?'aria-label="'+label+'"':'')+'>'+content+'</button>';
}
calendarPanel.innerHTML='<div id="dates"><div class="month">'+dateButton('prev',icon('left'),'上个月')+
  '<strong></strong>'+dateButton('next',icon('right'),'下个月')+'</div><div class="days"></div></div>'+
  '<div class="timeSide"><div class="quickDay">'+dateButton('today','今天')+dateButton('tomorrow','明天')+dateButton('soon','10 分钟后')+'</div>'+
  '<div class="digits">'+['时','分'].map((label,i)=>'<div>'+dateButton('up'+i,icon('up'),'增加'+label)+
    '<input inputmode="numeric" maxlength="2" aria-label="'+label+'">'+dateButton('down'+i,icon('down'),'减少'+label)+'</div>').join('<b>:</b>')+
  '</div><div class="finishTime">'+dateButton('discard','取消')+dateButton('apply','确定')+'</div></div>';
const dateInputs=$$('#schedule input');
function paintSchedule(){
  const year=monthView.getFullYear(),month=monthView.getMonth();
  $('#dates strong').textContent=year+' 年 '+(month+1)+' 月';
  const offset=(new Date(year,month,1).getDay()+6)%7;
  const today=new Date();today.setHours(0,0,0,0);
  const count=new Date(year,month+1,0).getDate();
  let grid=[...'一二三四五六日'].map(x=>'<small>'+x+'</small>').join('')+'<i></i>'.repeat(offset);
  for(let day=1;day<=count;day++){
    const d=new Date(year,month,day),on=d.toDateString()===pendingDate.toDateString();
    grid+='<button type="button" data-date="'+day+'" aria-pressed="'+on+'" class="'+(+d===+today?'today':'')+'" '+(d<today?'disabled':'')+'>'+day+'</button>';
  }
  $('#dates .days').innerHTML=grid;
  $('#dates [data-date=prev]').disabled=+monthView<=+new Date(today.getFullYear(),today.getMonth(),1);
  dateInputs[0].value=pad(pendingDate.getHours());dateInputs[1].value=pad(pendingDate.getMinutes());
  $('#schedule [data-date=apply]').disabled=+pendingDate+60000<=Date.now();
  $('#schedule [data-date=apply]').textContent=+pendingDate+60000<=Date.now()?'时间已过':'确定';
}
function setPending(d){
  pendingDate=d;pendingDate.setSeconds(0,0);monthView=new Date(d.getFullYear(),d.getMonth(),1);
  paintSchedule();
}
function openSchedule(){
  pausedHover();calendarPanel.hidden=false;taskTime.setAttribute('aria-expanded','true');
  setPending(+reminderDate<Date.now()-60000?new Date(inMinutes(15)):new Date(reminderDate));
  if(!reduce.matches)calendarPanel.animate([{opacity:0,transform:'scale(.92) translateY(-4px)'},{opacity:1,transform:'none'}],{duration:220,easing:'cubic-bezier(.16,.9,.24,1)'});
}
function closeSchedule(){
  calendarPanel.hidden=true;taskTime.setAttribute('aria-expanded','false');
}
taskTime.addEventListener('click',openSchedule);
function readTime(){
  const [h,m]=dateInputs.map((el,i)=>Math.min(i?59:23,Math.max(0,parseInt(el.value,10)||0)));
  pendingDate.setHours(h,m,0,0);
}
for(const el of dateInputs){
  el.onfocus=()=>el.select();
  el.oninput=()=>{el.value=el.value.replace(/\D/g,'');readTime();$('#schedule [data-date=apply]').disabled=false;$('#schedule [data-date=apply]').textContent='确定'};
  el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#schedule [data-date=apply]').click()}};
}
calendarPanel.addEventListener('click',e=>{
  const cmd=e.target.closest('[data-date]')?.dataset.date;if(!cmd)return;
  if(cmd==='discard'){closeSchedule();taskText.focus();return}
  readTime();
  if(cmd==='apply'){
    if(+pendingDate+60000<=Date.now()){paintSchedule();return}
    manualTime=true;reminderDate=new Date(pendingDate);displayReminder();closeSchedule();taskText.focus();return;
  }
  if(cmd==='prev'||cmd==='next'){monthView.setMonth(monthView.getMonth()+(cmd==='next'?1:-1));paintSchedule();return}
  if(cmd==='soon'){setPending(new Date(inMinutes(10)));return}
  if(cmd==='today'||cmd==='tomorrow'){
    const d=new Date();d.setDate(d.getDate()+(cmd==='tomorrow'?1:0));
    d.setHours(pendingDate.getHours(),pendingDate.getMinutes(),0,0);setPending(d);return;
  }
  if(/^\d+$/.test(cmd))pendingDate.setFullYear(monthView.getFullYear(),monthView.getMonth(),+cmd);
  else {
    const unit=cmd.endsWith('0')?60:1,delta=cmd.startsWith('up')?1:-1;
    pendingDate.setMinutes(pendingDate.getMinutes()+unit*delta);
    const now=new Date();now.setHours(0,0,0,0);if(pendingDate<now)pendingDate=now;
  }
  setPending(pendingDate);
});
