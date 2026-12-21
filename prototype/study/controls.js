'use strict';
$('#share .dropzone').insertAdjacentHTML('afterbegin',
  '<span class="folderArt"><i></i><b></b><em>'+icon('upload')+'</em></span>');
const logoURL=svg=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'+svg+'</svg>').replaceAll("'",'%27');
const musicSourceIcons={
  Gmail:'<path d="M4 24V8l12 9L28 8v16" stroke="#d54d41" stroke-width="5" fill="none"/><path d="M4 15v10" stroke="#4685ee" stroke-width="5"/><path d="M28 15v10" stroke="#32a650" stroke-width="5"/><path d="m24 11 4-3v7" stroke="#fbb928" stroke-width="5" fill="none"/>',
  Outlook:'<rect x="9" y="3" width="20" height="22" fill="#1d8ceb" rx="2"/><path fill="#6ccaff" d="M8 13h23v14H8Z"/><path fill="#147ddd" d="M7 14l24 14H7Z"/><rect x="1" y="8" width="16" height="18" rx="2" fill="#095bbd"/><ellipse cx="9" cy="17" rx="4" ry="5.4" stroke="white" stroke-width="2.4" fill="none"/>',
  QQ:'<rect x="3" y="7" width="26" height="19" fill="#ffb430" rx="5"/><path stroke="white" d="m4 9 10 9q2 1 4 0l10-9" stroke-width="2.4" fill="none"/>'
};
const baseInbox=renderInbox;
renderInbox=()=>{
  baseInbox();
  for(const avatar of $$('#inbox .avatar')){
    const service=avatar.parentNode.querySelector('.tail span:last-child').textContent;
    avatar.innerHTML='<img alt="" src="'+logoURL(musicSourceIcons[service])+'">';
  }
  if(!$('#letter').hidden&&!reduce.matches)$('#letter').animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:220,easing:softOut});
};
document.addEventListener('pointerdown',e=>{
  const node=e.target.closest('#dock button,#sizePanel button,#demo button');
  if(!node||node.disabled||reduce.matches||node.closest('#nav'))return;
  node.animate([{scale:'1'},{scale:'.925',offset:.3},{scale:'1.025',offset:.76},{scale:'1'}],{duration:280,easing:softOut});
},{passive:true});
const oldTasks=renderTasks;
renderTasks=()=>{
  oldTasks();
  for(const row of $$('.taskRow:not(.done) time'))row.insertAdjacentHTML('afterbegin',icon('bell'));
};
const beforeToggle=checkTask;
checkTask=(id,delay)=>{
  beforeToggle(id,delay);
  const el=$('#tasks [data-value="'+id+'"] .checkbox');
  if(el&&!reduce.matches)el.animate([{scale:.7},{scale:1.18,offset:.56},{scale:1}],{duration:340,easing:softOut});
};
