function unfold() {
  openPage('music');
}
function closeOrBack(){
  if(drag||floating){releaseSample();endDrag();return}
  if(detail){detail='';draw();return}
  if(mode==='open'&&page==='mail'&&mailId!=null){mailId=null;renderInbox();return}
  rest();
}
function execute(action,val){
  if(desktop&&desktopAction(action,val))return;
  if(action==='sizes'){openSizes();return}
  if(action==='cancelSize'){closeSizes();return}
  if(action==='pinTasks'){setTaskPin(!taskPinned);return}
  if(action==='importLrc'){chooseCaptions();return}
  if(action==='resetLrc'&&following){override=null;applyCues();liveStatus();updateProgress();detail='';draw();return}
  if(following){
    if(action==='shift'){shiftCues(Number(val));return}
    if(action==='cover'||action==='playlist'){
      if(mode!=='open')unfold();else changeDetail(detail||'sources');return;
    }
    if(action==='verse'||action==='source'){detail='';draw();return}
    if(action==='songDemo'||action==='idle'){maxed=false;scene=action==='idle'?'idle':'music';rest();return}
    if(['play','prev','next'].includes(action)){sendTransport(action);return}
    if(action==='track'||action==='like')return;
  }
  switch(action){
    case 'collapse':rest();break;
    case 'unfold':unfold();break;
    case 'go':openPage(val);break;
    case 'play':togglePlaying();break;
    case 'prev':track(idx-1);break;
    case 'next':track(idx+1);break;
    case 'like':fav.has(idx)?fav.delete(idx):fav.add(idx);syncPlayer();break;
    case 'cover':if(mode!=='open')unfold();else changeDetail(detail||'list');break;
    case 'lyrics':changeDetail('lyrics');break;
    case 'sources':changeDetail('sources');break;
    case 'source':switchSource(val);break;
    case 'playlist':changeDetail('list');break;
    case 'track':track(+val);detail='';draw();break;
    case 'verse':jumpTo(currentSong().cues[+val].at/1000+.001);break;
    case 'filter':provider=val;renderInbox();$('#inbox').scrollTop=0;break;
    case 'readMail':readMail(+val);break;
    case 'read':mails.filter(m=>provider==='全部'||provider===m.service).forEach(m=>m.read=true);renderInbox();if(banner?.type==='mail')clearNotice();break;
    case 'mailBack':mailId=null;renderInbox();break;
    case 'launch':launch(+val);break;
    case 'toggleTodo':checkTask(+val);break;
    case 'viewNotice':
      if(banner?.type==='mail')readMail(banner.id);
      else if(banner){openPage('todo',{notice:banner.id})}
      break;
    case 'doneNotice':case 'snooze':if(banner?.type==='todo')checkTask(banner.id,action==='snooze');break;
    case 'pick':$('#files').click();break;
    case 'demoFile':receive(dropSample());break;
    case 'make':generate();break;
    case 'resetFile':clearFile();break;
    case 'cancelFile':clearFile('check');break;
    case 'finish':clearFile();rest();break;
    case 'idle':maxed=false;scene='idle';togglePlaying(false);rest();break;
    case 'songDemo':maxed=false;scene='music';togglePlaying(true);rest();break;
    case 'mailDemo':newMail();break;
    case 'searchDemo':openPage('search',{select:true});break;
    case 'reminder':triggerReminder();break;
    case 'fileDemo':if(fileMode==='pick')receive(dropSample());else openPage('share');break;
    case 'max':maxed=!maxed;rest();break;
    case 'wall':
      body.classList.toggle('paper2');
      $('#imgName').textContent=body.classList.contains('paper2')?'晨曦.jpg':'月光湖畔.jpg';break;
    case 'hide':clean=!clean;draw();break;
    case 'motion':
      reduce.matches=body.classList.toggle('reduced');
      trigger('motion').title=reduce.matches?'开启动效':'关闭动效';
      trigger('motion').setAttribute('aria-pressed',String(!reduce.matches));
      flash(reduce.matches?'预览动效已关闭':'预览动效已开启');break;
  }
}
function usePointer(){
  if(body.classList.contains('keys')){
    body.classList.remove('keys');
    for(const row of menuRows)if(row.dataset.labels==='keys')row.removeAttribute('data-labels');
  }
}
document.addEventListener('pointermove',usePointer,{passive:true});
document.addEventListener('pointerdown',e=>{
  usePointer();
  if(sizePanel.contains(e.target))return;
  if(!sizePanel.hidden&&!e.target.closest('[data-do=sizes]'))closeSizes();
  const insideDemo=e.target.closest('#demo,#showDemo');
  if(insideDemo&&e.target.closest('button')&&dock.contains(document.activeElement))e.preventDefault();
  if(!insideDemo&&!dock.contains(e.target)&&!e.target.closest('#windowBar button'))rest();
});
document.addEventListener('click',e=>{
  const act=e.target.closest('[data-do]');
  if(act){execute(act.dataset.do,act.dataset.value);return}
  if(mode==='edge'&&dock.contains(e.target))unfold();
  else if(mode==='notice'&&area.contains(e.target))execute('viewNotice');
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!calendarPanel.hidden){e.preventDefault();closeSchedule();taskText.focus();return}
  if(e.key==='Tab')body.classList.add('keys');
  if(e.isComposing||e.keyCode===229)return;
  if(!sizePanel.hidden){
    if(e.key==='Escape'){e.preventDefault();closeSizes()}
    return;
  }
  if(e.key==='Escape'){
    e.preventDefault();closeOrBack();return;
  }
  if(e.repeat||e.ctrlKey||e.metaKey)return;
  const editable=e.target.matches('input:not([type=range]),textarea,[contenteditable]');
  if((!desktop&&e.altKey&&e.code==='Space')||(!e.altKey&&e.key==='/'&&!editable)){
    e.preventDefault();
    if(page==='search'&&mode==='open')rest();else openPage('search',{select:true});
    return;
  }
  if(editable||e.altKey)return;
  if(e.key===','){e.preventDefault();openSizes();return}
  if(mode==='open'&&page==='search'&&viaHover&&e.key.length===1){
    const field=$('#query');field.focus({preventScroll:true});return;
  }
  if(!desktop&&e.key.toLowerCase()==='h'){e.preventDefault();execute('hide');return}
  if(e.key===' '&&page==='music'&&scene==='music'&&!e.target.closest('button,input')){
    e.preventDefault();togglePlaying();
  }
});
$('#miniArt').innerHTML=$('#art svg').outerHTML.replace(/id="([^"]+)"/g,'id="mini-$1"').replaceAll('url(#','url(#mini-');
if(desktop)mode='compact';
if(following)startFollow();else syncPlayer();
renderFiles();renderTasks();renderInbox();draw();tick();
if(!reduce.matches)dock.animate([{opacity:.1,transform:'translate(-50%,-12px) scale(.94)'},{opacity:1,transform:'translate(-50%,0)'}],{duration:420,easing:'cubic-bezier(.2,.9,.27,1.05)'});
