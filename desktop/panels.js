const desktopTabs=Array.from(nav.querySelectorAll('button'));
function updateTabs(){
  const waiting={mail:mailUnread()>0,todo:tasks.some(x=>x.alert&&!x.done),share:fileMode!=='pick'};
  for(const el of desktopTabs){
    const key=el.dataset.value,on=mode==='open'&&page===key;
    if(el.getAttribute('aria-current')!==String(on))el.setAttribute('aria-current',String(on));
    const dot=el.querySelector('b'),off=on||!waiting[key];
    if(dot.hidden!==off)dot.hidden=off;
  }
  const hide=!['idle','compact'].includes(mode)||!visibleModules.some(k=>waiting[k]);
  if($('#dot').hidden!==hide)$('#dot').hidden=hide;
}
