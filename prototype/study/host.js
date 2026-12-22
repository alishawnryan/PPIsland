'use strict';
// In-memory view model. No Windows API calls, credentials, file contents or network requests.
const studyHost=new EventTarget();
const deliver=(type,values={})=>studyHost.dispatchEvent(new MessageEvent('message',{data:{type,...values}}));
const stubKeys={search:288,screenshot:339};
const studyNetwork={cloud:false,network:'',url:'',configured:false,nets:[{address:'192.168.1.8',label:'Wi-Fi · 192.168.1.8'}]};
const stubPrograms=apps.map(([name,alias],i)=>({id:'demo'+i,name,alias}));
const studyDisplays={pinned:'',current:'demo1',autoEdge:true,screens:[
  {id:'demo1',number:1,width:2560,height:1440,primary:true},
  {id:'demo2',number:2,width:1920,height:1080,primary:false}
]};
let activeTransfer=0,nextFileId=1,studyStartup=false;
function prepareFile(f){
  return {name:f.name,kind:f.name==='文字片段'?'text':'file',id:String(nextFileId++),size:f.size??(f.summary?.includes('MB')?Math.round(parseFloat(f.summary.split('·').pop())*1048576):Math.max(1,parseInt(f.summary,10)||1)*3)};
}
studyHost.postMessage=message=>{
  const {type,action,item,value}=message;
  switch(type){
    case 'startupStatus':case 'setStartup':
      if(type==='setStartup')studyStartup=message.enabled===true;
      deliver('startupState',{enabled:studyStartup,note:'仅供预览，不会更改 Windows 启动项。'});break;
    case 'displayConfig':case 'setDisplay':
      if(message.pinned!==undefined){studyDisplays.pinned=message.pinned;studyDisplays.current=message.pinned||'demo1'}
      if(typeof message.hideGame==='boolean')studyDisplays.hideGame=message.hideGame;
      if(typeof message.autoEdge==='boolean')studyDisplays.autoEdge=message.autoEdge;
      deliver('displaySettings',{...studyDisplays,note:'样稿使用模拟屏幕，实际位置可在桌面程序中设置。'});break;
    case 'updateStatus':case 'updateCheck':
      deliver('updateState',{current:'%%BUILD%%',state:type==='updateCheck'?'latest':'idle',message:'离线演示，实际检查和安装请使用桌面版。'});break;
    case 'updateWebsite':flash('演示模式不会跳转到 GitHub');break;
    case 'icons':break;
    case 'refreshApps':deliver('catalog',{apps:stubPrograms});flash('已刷新示例程序');break;
    case 'launchApp':flash('模拟启动 · '+programsById.get(item).name);deliver('launched');break;
    case 'chooseApp':{
      const picker=document.createElement('input');
      picker.type='file';picker.accept='.exe,.lnk';
      picker.onchange=()=>{
        const f=picker.files[0];if(!f)return;
        const name=f.name.replace(/\.(exe|lnk)$/i,'').slice(0,65);
        const app={id:'extra'+stubPrograms.length,name,alias:name};
        stubPrograms.push(app);deliver('chosenApp',{app});deliver('dialogClosed');
      };
      picker.oncancel=()=>deliver('dialogClosed');picker.click();break;
    }
    case 'homeWeather':deliver('weatherResult',{request:message.request,error:'离线样稿不读取位置，请在桌面版查询天气。'});break;
    case 'screenshot':flash('桌面版支持框选截图，样稿不会读取屏幕');deliver('pictureDone',{action:type});break;
    case 'pickFiles':$('#files').click();break;
    case 'removeFile':stageFiles(picks.filter(f=>f.id!==item));break;
    case 'share':{
      const token=++activeTransfer;
      setTimeout(()=>{
        if(token!==activeTransfer)return;
        deliver('shared',{link:'preview',seconds:900,cloud:studyNetwork.cloud});
        if(page==='share'&&mode==='open')draw();
      },reduce.matches?10:680);break;
    }
    case 'endShare':activeTransfer++;deliver('ended',{items:message.clear?[]:picks});break;
    case 'copyLink':flash('交互样稿只展示二维码，未生成下载链接');break;
    case 'setKey':{
      const conflict=value&&Object.keys(stubKeys).some(k=>k!==action&&stubKeys[k]===value);
      if(!conflict)stubKeys[action]=value;
      deliver('shortcuts',{keys:stubKeys,conflicts:[],note:conflict?'组合键已占用，请更换':'预览已更新，仅在本页生效'});break;
    }
    case 'transferConfig':deliver('transferSettings',studyNetwork);break;
    case 'forgetServer':
    case 'setTransfer':
      studyNetwork.cloud=type==='setTransfer'&&message.cloud;
      studyNetwork.network=message.network||'';studyNetwork.url=studyNetwork.cloud?'https://share.example.com':'';
      deliver('transferSettings',{...studyNetwork,note:'已更新预览，本页不会连接服务器'});break;
  }
};
