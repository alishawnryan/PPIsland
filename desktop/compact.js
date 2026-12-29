'use strict';
// This layer belongs to the first enabled menu item. The expanded view may
// still be animating a different page back into its tab while it fades in.
const summary=document.createElement('span');
summary.id='compactSummary';mini.append(summary);
let summaryKey='',rotation=0,rotateTimer=0,rotationGroup='';
const inlineValue=(key,text,more='')=>'<span class="compactPart" data-summary="'+key+'">'+icon(key)+
  '<strong>'+escapeHtml(text)+'</strong>'+(more?'<small>'+escapeHtml(more)+'</small>':'')+'</span>';
function homeLine(keys,small){
  const part=id=>{
    const [,text,detail]=homeValues[id];
    const more=(id==='weatherTile'&&forecast||id==='dateTile'&&keys.length===1)?detail:'';
    return inlineValue(id,text,more);
  };
  if(keys.length===1)return part(keys[0]);
  if(small)return part(keys[rotation%keys.length]);
  return part(keys[0])+part(keys[1+rotation%(keys.length-1)]);
}
function summaryLine(first,small){
  switch(first){
    case 'home':return homeLine(layoutData.summary.enabled,small);
    case 'mail':{
      const count=mailUnread();
      return inlineValue(first,count?count+' 封未读':accounts.size?'暂无未读':'收件箱',accounts.size?accounts.size+' 个邮箱':'添加邮箱');
    }
    case 'search':return inlineValue(first,'快捷搜索',occupied.includes('search')?'':bindings.search?keyCaption(bindings.search):'查找程序');
    case 'todo':{
      let next=null;
      for(const t of tasks)if(!t.done&&(!next||t.at<next.at))next=t;
      return inlineValue(first,next?.name||'暂无待办',next?when(next):'添加事项');
    }
    case 'share':{
      const newest=screenshots[0],image=thumbnails.get(newest?.id);
      if(fileMode==='code')return inlineValue(first,'正在分享',picks.length+' 个项目');
      if(picks.length)return inlineValue(first,'待分享',picks.length+' 个项目');
      if(!newest)return inlineValue(first,'文件互传','拖入文件');
      return (image?'<img alt="" draggable="false" src="'+escapeHtml(image)+'">':'')+
        inlineValue(first,'最近截图',screenshots.length+' 张');
    }
    case 'memory':return inlineValue(first,'记忆','本地收藏');
    case 'translate':return inlineValue(first,'翻译',bindings.translate&&!occupied.includes('translate')?keyCaption(bindings.translate):'自动识别');
    case 'auth':return inlineValue(first,'2FA','查看验证码');
    default:return '';
  }
}
var refreshSummary=()=>{
  const first=visibleModules[0],small=draft.compact.width<235;
  const group=first==='home'&&mode==='compact'?layoutData.summary.enabled.join('|')+small:'';
  if(group!==rotationGroup){
    clearTimeout(rotateTimer);rotateTimer=0;rotation=0;rotationGroup=group;
  }
  if(group&&!rotateTimer&&layoutData.summary.enabled.length>(small?1:2)){
    rotateTimer=setTimeout(()=>{rotateTimer=0;rotation++;refreshSummary()},5500);
  }
  // Do not empty the summary while it is fading out during expansion.
  if(first==='music'||(mode!=='compact'&&!shellTrack?.to)){
    if(summaryKey){summary.replaceChildren();summaryKey=''}
    return;
  }
  if(mode!=='compact')return;
  const html=summaryLine(first,small);
  if(html===summaryKey)return;
  summaryKey=html;summary.innerHTML=html;
  if(rotation&&!reduce.matches)summary.lastElementChild?.animate([
    {opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}
  ],{duration:205,easing:softOut});
};
const observeSummary=new MutationObserver(refreshSummary);
observeSummary.observe(dock,{attributes:true,attributeFilter:['data-mode']});
observeSummary.observe(mini,{attributes:true,attributeFilter:['data-primary']});
observeSummary.observe(document.documentElement,{attributes:true,attributeFilter:['style']});
new MutationObserver(()=>{
  homeMinute=-1;
  if(homeActive())renderHome();
  if(mode==='compact')refreshSummary();
}).observe($('#tasks'),{childList:true});
bridge.addEventListener('message',({data})=>{
  if(mode==='compact'&&/^(mail|shortcuts|picture$|screenshots|staged|transfer|shared|picked)/.test(data?.type))refreshSummary();
});
refreshSummary();
