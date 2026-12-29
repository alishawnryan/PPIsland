'use strict';
// Shared by the WebView, in-place picker and standalone motion comparison.
const navigationStyles=[
  ['native','跟随界面','随当前界面主题自动搭配导航'],
  ['lagoon','浮岛','底座向下让开，薄荷色圆钮轻轻浮起'],
  ['lens','冰镜','一片透镜沿着光带滑动，放大选中的图标'],
  ['index','书签','彩色纸签依次抽出，带出板块名称'],
  ['beam','追光','一束暖光从顶沿滑过，照亮当前板块'],
  ['ink','墨滴','墨滴随移动拉长，停下时收回圆形']
];
// Use compositor transforms for the shared selector. On reversal sample
// the running path, including its slope and the current length of the ink.
function createNavTrack(root){
  const layer=document.createElement('div');
  layer.className='navPaint';layer.setAttribute('aria-hidden','true');
  layer.innerHTML='<div class="navBase"><div class="navNotch">'+
    '<svg viewBox="0 0 100 50" preserveAspectRatio="none"><path d="M-1000 0H0C21 0 19 38 50 38S79 0 100 0H1100V60H-1000Z"/></svg>'+
    '</div></div><div class="navRunner"><i class="navJewel"></i></div>';
  root.prepend(layer);
  const runner=layer.lastElementChild,notch=layer.firstElementChild.firstElementChild;
  let path=null,previous=-1,signature='';
  function cancel(){
    if(!path)return;
    path.effect.cancel();path.cut?.cancel();path=null;
  }
  function reset(){cancel();signature='';previous=-1}
  function point(x,stretch){
    return 'translate3d('+(100*x).toFixed(3)+'%,0,0) scaleX('+stretch.toFixed(3)+')';
  }
  function select(index,style,slots,order,animate){
    const key=style+'|'+order;
    if(signature===key&&previous===index){
      if(!animate||reduce.matches)cancel();
      return;
    }
    const moving=signature===key&&previous>=0&&index>=0&&animate&&!reduce.matches&&style!=='index';
    const src=moving&&path?pose(path):null;
    cancel();
    layer.classList.toggle('noSelection',index<0);
    if(index>=0){
      const target=point(index,1);
      runner.style.transform=target;
      if(style==='lagoon')notch.style.transform=target;
      if(moving){
        const glass=style==='liquid',liquid=style==='ink'||glass,beam=style==='beam';
        const tr=spring(src?.size??previous,index,clamp(src?.speed||0,-.024,.024),
          glass ? .034 : liquid ? .028 : beam ? .035 : .040,liquid ? .019 : .024,glass ? 198 : liquid ? 244 : 189);
        const frames=tr.points.map(p=>{
          p.size=clamp(p.size,0,slots-1);
          const room=Math.min(p.size,slots-1-p.size);
          const spread=liquid?Math.min(glass?.6:1.5,Math.abs(p.speed)*(glass?16:25),room*1.65):0;
          p.stretch=1+spread*Math.min(1,p.t/30)+(src?.stretch-1||0)*Math.max(0,1-p.t/30);
          return {offset:p.offset,transform:point(p.size,p.stretch)};
        });
        path=tr;tr.effect=animatePath(runner,frames,tr);
        if(style==='lagoon')tr.cut=animatePath(notch,frames,tr);
        tr.effect.onfinish=()=>{if(path===tr)cancel()};
      }
    }
    signature=key;previous=index;
  }
  return {reset,select};
}
